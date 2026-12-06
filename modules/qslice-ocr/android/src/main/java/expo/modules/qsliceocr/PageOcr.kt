package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.math.min
import kotlin.math.roundToInt

/** About 160 DPI: PDF points are 1/72 inch. */
private const val RENDER_SCALE = 2.2f

/** Longest bitmap side in pixels; keeps memory bounded for oversized pages. */
private const val MAX_BITMAP_SIDE = 3200f

/** Renders pages one at a time and reads them with ML Kit. Every bitmap is recycled right after use. */
internal class PageOcr : AutoCloseable {
  private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

  /** Returns raw pixel boxes (top-left origin) plus the page and bitmap sizes needed to convert them. */
  fun recognize(pdf: OpenPdf, pageNumber: Int): Map<String, Any> {
    pdf.renderer.openPage(pageNumber - 1).use { page ->
      val scale = min(RENDER_SCALE, MAX_BITMAP_SIDE / maxOf(page.width, page.height))
      val width = (page.width * scale).roundToInt().coerceAtLeast(1)
      val height = (page.height * scale).roundToInt().coerceAtLeast(1)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      try {
        bitmap.eraseColor(Color.WHITE) // PdfRenderer leaves transparent pixels where the page has no paint
        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        val text = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)))

        val lines = text.textBlocks.flatMap { it.lines }.mapNotNull { line ->
          val box = line.boundingBox ?: return@mapNotNull null
          mapOf(
            "text" to line.text,
            "left" to box.left,
            "top" to box.top,
            "right" to box.right,
            "bottom" to box.bottom,
            "angle" to line.angle,
          )
        }
        return mapOf(
          "pageNumber" to pageNumber,
          "pageWidth" to page.width,
          "pageHeight" to page.height,
          "bitmapWidth" to width,
          "bitmapHeight" to height,
          "lines" to lines,
        )
      } finally {
        bitmap.recycle()
      }
    }
  }

  override fun close() = recognizer.close()
}
