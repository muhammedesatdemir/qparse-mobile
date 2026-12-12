package expo.modules.qsliceocr

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.math.min
import kotlin.math.roundToInt

/** About 240 DPI (PDF points are 1/72 inch): an A4 page becomes roughly 1960 x 2780 px. */
private const val RENDER_SCALE = 3.3f

/** Longest bitmap side in pixels; keeps memory bounded (about 22 MB per page bitmap). */
private const val MAX_BITMAP_SIDE = 2800f

/** Pixels darker than this count as ink when looking for the column gutter. */
private const val INK_LEVEL = 128

/**
 * Renders pages one at a time. ML Kit reads every page; Tesseract only re-reads the table of an answer key
 * page (digits and A-E). Every bitmap is recycled right after use.
 */
internal class PageOcr(private val context: Context) : AutoCloseable {
  private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

  /** Started on first key page. `null` means Tesseract could not start and ML Kit text is used alone. */
  private var tessEngine: TesseractOcr? = null
  private var tessStarted = false
  private val tess: TesseractOcr?
    get() {
      if (!tessStarted) {
        tessStarted = true
        tessEngine = TesseractOcr.create(context)
      }
      return tessEngine
    }

  /** Returns raw pixel boxes (top-left origin) plus the page and bitmap sizes needed to convert them. */
  fun recognize(pdf: OpenPdf, pageNumber: Int): Map<String, Any> {
    pdf.renderer.openPage(pageNumber - 1).use { page ->
      val scale = min(RENDER_SCALE, MAX_BITMAP_SIDE / maxOf(page.width, page.height))
      val width = (page.width * scale).roundToInt().coerceAtLeast(1)
      val height = (page.height * scale).roundToInt().coerceAtLeast(1)
      val notes = mutableListOf<String>()
      var pieces: List<OcrPiece> = emptyList()
      var region: PixelRegion? = null

      val prepared = renderClean(page, width, height, notes)
      try {
        val boxes = readPage(prepared, notes)
        region = findKeyRegion(boxes, width, height)
        pieces = boxes
        notes.add("engine=mlkit")
      } finally {
        prepared.recycle()
      }

      // At most one extra pass per page, and only on answer key pages (battery and heat).
      region?.let { keyRegion ->
        readKeyZoomed(page, keyRegion, scale, pieces, notes)?.let { pieces = mergeKeyPasses(pieces, it, keyRegion) }
      }
      // The backing field: the lazy getter would start the engine on a page that never needed it.
      tessEngine?.clear()

      return mapOf(
        "pageNumber" to pageNumber,
        "pageWidth" to page.width,
        "pageHeight" to page.height,
        "bitmapWidth" to width,
        "bitmapHeight" to height,
        "lines" to pieces.map { it.toMap() },
        "engine" to notes.joinToString("; "),
      )
    }
  }

  /** The page as black text on white: rendered, then watermark and gray background removed. */
  private fun renderClean(page: PdfRenderer.Page, width: Int, height: Int, notes: MutableList<String>): Bitmap {
    val rendered = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    try {
      rendered.eraseColor(Color.WHITE) // PdfRenderer leaves transparent pixels where the page has no paint
      page.render(rendered, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      val levels = levelsFor(sampleHistogram(rendered))
      notes.add("white=${levels.white}")
      return applyLevels(rendered, levels)
    } finally {
      rendered.recycle()
    }
  }

  /** Two-column pages are recognized column by column; boxes come back in page pixels. */
  private fun readPage(prepared: Bitmap, notes: MutableList<String>): List<OcrPiece> {
    val band = findColumnBand(prepared.width, prepared.height, darkPixels(prepared))
    notes.add(if (band == null) "columns=1" else "columns=2")
    return readRegions(prepared.width, prepared.height, band).flatMap { region ->
      if (region.side == 0 && band == null) return@flatMap readBoxes(prepared, prepared.width / 2)
      val crop = Bitmap.createBitmap(prepared, region.left, region.top, region.right - region.left, region.bottom - region.top)
      try {
        // Inside one column there is no middle axis to split lines at.
        val axis = if (region.side == 0) crop.width / 2 else -1
        readBoxes(crop, axis)
          .map { it.copy(left = it.left + region.left, top = it.top + region.top, right = it.right + region.left, bottom = it.bottom + region.top) }
          .filter { keepsPiece(region, band, (it.left + it.right) / 2) }
      } finally {
        if (crop !== prepared) crop.recycle()
      }
    }
  }

  private fun darkPixels(bitmap: Bitmap): BooleanArray {
    val width = bitmap.width
    val dark = BooleanArray(width * bitmap.height)
    val row = IntArray(width)
    for (y in 0 until bitmap.height) {
      bitmap.getPixels(row, 0, width, 0, y, width, 1)
      // The bitmap is grayscale after the levels step, so one channel is the luminance.
      for (x in 0 until width) dark[y * width + x] = (row[x] and 0xFF) < INK_LEVEL
    }
    return dark
  }

  /** ML Kit line boxes (and column-split parts) of an already prepared bitmap. The bitmap stays the caller's. */
  private fun readBoxes(prepared: Bitmap, axisX: Int): List<OcrPiece> {
    if (prepared.width < 32 || prepared.height < 32) return emptyList()
    val text = Tasks.await(recognizer.process(InputImage.fromBitmap(prepared, 0)))
    return text.textBlocks.flatMap { it.lines }.flatMap { splitAtGaps(it, axisX) }
  }

  /**
   * Re-renders only the key table at a higher zoom with a white border, erases its grid lines and reads it
   * two ways: ML Kit alone, and whitelisted Tesseract on the whole table with its words grouped into rows.
   * The pass with the most valid cells is returned in first-pass pixel coordinates. `null` when the zoom
   * would not enlarge anything.
   */
  private fun readKeyZoomed(
    page: PdfRenderer.Page,
    region: PixelRegion,
    baseScale: Float,
    first: List<OcrPiece>,
    notes: MutableList<String>,
  ): List<OcrPiece>? {
    val leftPt = region.left / baseScale
    val topPt = region.top / baseScale
    val widthPt = region.width / baseScale
    val heightPt = region.height / baseScale
    val zoom = min(ZOOM_SCALE, (MAX_ZOOM_SIDE - 2 * ZOOM_MARGIN) / maxOf(widthPt, heightPt))
    if (zoom <= baseScale * 1.2f) return null

    val bitmap = Bitmap.createBitmap(
      (widthPt * zoom).roundToInt() + 2 * ZOOM_MARGIN,
      (heightPt * zoom).roundToInt() + 2 * ZOOM_MARGIN,
      Bitmap.Config.ARGB_8888,
    )
    try {
      bitmap.eraseColor(Color.WHITE)
      val transform = Matrix().apply {
        setScale(zoom, zoom)
        postTranslate(ZOOM_MARGIN - leftPt * zoom, ZOOM_MARGIN - topPt * zoom)
      }
      page.render(bitmap, null, transform, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      val prepared = applyLevels(bitmap, levelsFor(sampleHistogram(bitmap)))
      try {
        val textHeights = first.filter { region.contains(it) }.map { (it.bottom - it.top).toFloat() }.sorted()
        val textHeightPx = (textHeights.getOrElse(textHeights.size / 2) { 0f } / baseScale) * zoom
        eraseGridLines(prepared, minRulePixels(zoom, textHeightPx))
        val toBase = baseScale / zoom
        fun toPage(pieces: List<OcrPiece>) = pieces.map {
          it.copy(
            left = region.left + ((it.left - ZOOM_MARGIN) * toBase).roundToInt(),
            top = region.top + ((it.top - ZOOM_MARGIN) * toBase).roundToInt(),
            right = region.left + ((it.right - ZOOM_MARGIN) * toBase).roundToInt(),
            bottom = region.top + ((it.bottom - ZOOM_MARGIN) * toBase).roundToInt(),
          )
        }

        val boxes = readBoxes(prepared, prepared.width / 2)
        val passes = mutableListOf(KeyPass("mlkit-clean", toPage(boxes)))
        tess?.let { engine ->
          passes.add(KeyPass("tess-sparse", toPage(groupIntoRows(engine.readWords(prepared, KEY_WHITELIST)))))
        }
        val best = bestKeyPass(passes)
        val inside = validCellCount(first.filter { region.contains(it) })
        notes.add(
          "key: first=$inside " + passes.joinToString(" ") { "${it.name}=${validCellCount(it.pieces)}" } +
            " -> ${best?.name ?: "none"}",
        )
        best?.let { notes.add("key rows (${it.name}): ${describeRows(it.pieces)}") }
        return best?.pieces
      } finally {
        prepared.recycle()
      }
    } finally {
      bitmap.recycle()
    }
  }

  override fun close() {
    recognizer.close()
    tessEngine?.close()
  }
}
