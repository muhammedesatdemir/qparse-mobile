package expo.modules.qsliceocr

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

/** Renders pages one at a time and reads them with ML Kit. Every bitmap is recycled right after use. */
internal class PageOcr : AutoCloseable {
  private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

  /** Returns raw pixel boxes (top-left origin) plus the page and bitmap sizes needed to convert them. */
  fun recognize(pdf: OpenPdf, pageNumber: Int): Map<String, Any> {
    pdf.renderer.openPage(pageNumber - 1).use { page ->
      val scale = min(RENDER_SCALE, MAX_BITMAP_SIDE / maxOf(page.width, page.height))
      val width = (page.width * scale).roundToInt().coerceAtLeast(1)
      val height = (page.height * scale).roundToInt().coerceAtLeast(1)

      val rendered = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      var pieces = try {
        rendered.eraseColor(Color.WHITE) // PdfRenderer leaves transparent pixels where the page has no paint
        page.render(rendered, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        read(rendered, width / 2)
      } finally {
        rendered.recycle()
      }

      // At most one extra pass per page, and only on answer key pages (battery and heat).
      val region = findKeyRegion(pieces, width, height)
      if (region != null) {
        val zoomed = readZoomed(page, region, scale)
        if (zoomed != null) pieces = mergeKeyPasses(pieces, zoomed, region)
      }

      return mapOf(
        "pageNumber" to pageNumber,
        "pageWidth" to page.width,
        "pageHeight" to page.height,
        "bitmapWidth" to width,
        "bitmapHeight" to height,
        "lines" to pieces.map { it.toMap() },
      )
    }
  }

  /** Whitens pale gray with a per-page white point, then recognizes. The input bitmap stays the caller's. */
  private fun read(source: Bitmap, axisX: Int): List<OcrPiece> {
    val prepared = whitenLightGray(source, whitePointFromHistogram(sampleHistogram(source)))
    try {
      val text = Tasks.await(recognizer.process(InputImage.fromBitmap(prepared, 0)))
      return text.textBlocks.flatMap { it.lines }.flatMap { splitAtGaps(it, axisX) }
    } finally {
      prepared.recycle()
    }
  }

  /**
   * Re-renders only the key table at a higher zoom with a white border and reads it. The result is
   * mapped back to first-pass pixel coordinates. `null` when the zoom would not enlarge anything.
   */
  private fun readZoomed(page: PdfRenderer.Page, region: PixelRegion, baseScale: Float): List<OcrPiece>? {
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
      val toBase = baseScale / zoom
      return read(bitmap, bitmap.width / 2).map {
        it.copy(
          left = region.left + ((it.left - ZOOM_MARGIN) * toBase).roundToInt(),
          top = region.top + ((it.top - ZOOM_MARGIN) * toBase).roundToInt(),
          right = region.left + ((it.right - ZOOM_MARGIN) * toBase).roundToInt(),
          bottom = region.top + ((it.bottom - ZOOM_MARGIN) * toBase).roundToInt(),
        )
      }
    } finally {
      bitmap.recycle()
    }
  }

  override fun close() = recognizer.close()
}
