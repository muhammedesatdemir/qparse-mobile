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

/** About 190 DPI: PDF points are 1/72 inch. */
private const val RENDER_SCALE = 2.7f

/** Longest bitmap side in pixels; keeps memory bounded for oversized pages. */
private const val MAX_BITMAP_SIDE = 2400f

/**
 * Renders pages one at a time. ML Kit finds the line boxes; Tesseract (`tur+eng`) re-reads each box so
 * Turkish letters survive, and reads answer key tables on its own. Every bitmap is recycled right after use.
 */
internal class PageOcr(private val context: Context) : AutoCloseable {
  private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

  /** Started on first use. `null` means Tesseract could not start and ML Kit text is used alone. */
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

      val rendered = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      try {
        rendered.eraseColor(Color.WHITE) // PdfRenderer leaves transparent pixels where the page has no paint
        page.render(rendered, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        val prepared = whitenLightGray(rendered, whitePointFromHistogram(sampleHistogram(rendered)))
        try {
          val boxes = readBoxes(prepared, width / 2)
          region = findKeyRegion(boxes, width, height)
          pieces = rereadBody(prepared, boxes, region, notes)
        } finally {
          prepared.recycle()
        }
      } finally {
        rendered.recycle()
      }

      // At most one extra pass per page, and only on answer key pages (battery and heat).
      region?.let { keyRegion ->
        readKeyZoomed(page, keyRegion, scale, pieces, notes)?.let { pieces = mergeKeyPasses(pieces, it, keyRegion) }
      }
      tess?.clear()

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

  /** ML Kit line boxes (and column-split parts) of an already prepared bitmap. The bitmap stays the caller's. */
  private fun readBoxes(prepared: Bitmap, axisX: Int): List<OcrPiece> {
    val text = Tasks.await(recognizer.process(InputImage.fromBitmap(prepared, 0)))
    return text.textBlocks.flatMap { it.lines }.flatMap { splitAtGaps(it, axisX) }
  }

  /** Re-reads every box outside the key table with Tesseract; ML Kit text stays where Tesseract is blank or implausible. */
  private fun rereadBody(prepared: Bitmap, boxes: List<OcrPiece>, region: PixelRegion?, notes: MutableList<String>): List<OcrPiece> {
    val engine = tess
    if (engine == null) {
      notes.add("engine=mlkit (tesseract unavailable)")
      return boxes
    }
    var tried = 0
    var replaced = 0
    val result = boxes.map { piece ->
      if (region?.contains(piece) == true) return@map piece
      tried++
      val (reread, changed) = rereadPiece(engine, prepared, piece, null)
      if (changed) replaced++
      reread
    }
    notes.add("engine=hybrid tess=$replaced/$tried")
    return result
  }

  /**
   * Re-renders only the key table at a higher zoom with a white border, erases its grid lines and reads it
   * three ways: ML Kit alone, ML Kit boxes re-read by whitelisted Tesseract, and Tesseract on the whole table.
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
      val prepared = whitenLightGray(bitmap, whitePointFromHistogram(sampleHistogram(bitmap)))
      try {
        eraseGridLines(prepared, zoom)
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
          passes.add(KeyPass("tess-cells", toPage(boxes.map { rereadPiece(engine, prepared, it, KEY_WHITELIST).first })))
          passes.add(KeyPass("tess-sparse", toPage(engine.readWords(prepared, KEY_WHITELIST))))
        }
        val best = bestKeyPass(passes)
        val inside = validCellCount(first.filter { region.contains(it) })
        notes.add(
          "key: first=$inside " + passes.joinToString(" ") { "${it.name}=${validCellCount(it.pieces)}" } +
            " -> ${best?.name ?: "none"}",
        )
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
