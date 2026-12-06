package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfRenderer
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.math.min
import kotlin.math.roundToInt

/** About 190 DPI: PDF points are 1/72 inch. */
private const val RENDER_SCALE = 2.7f

/** Longest bitmap side in pixels; keeps memory bounded for oversized pages. */
private const val MAX_BITMAP_SIDE = 2400f

/**
 * Contrast curve applied before recognition: grays darker than BLACK_POINT stay black, grays lighter
 * than WHITE_POINT become white (pale diagonal watermarks vanish), values in between are stretched.
 */
private const val BLACK_POINT = 90f
private const val WHITE_POINT = 190f

/** A horizontal gap wider than this many line heights always splits a line in two. */
private const val SPLIT_GAP_FACTOR = 2.2f

/** A gap that spans the page's middle axis splits a line already beyond this many line heights (column gutter). */
private const val AXIS_GAP_FACTOR = 1.0f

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
      val prepared: Bitmap
      try {
        rendered.eraseColor(Color.WHITE) // PdfRenderer leaves transparent pixels where the page has no paint
        page.render(rendered, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        prepared = whitenLightGray(rendered)
      } finally {
        rendered.recycle()
      }

      try {
        val text = Tasks.await(recognizer.process(InputImage.fromBitmap(prepared, 0)))
        val lines = text.textBlocks.flatMap { it.lines }.flatMap { splitAtGaps(it, width / 2) }
        return mapOf(
          "pageNumber" to pageNumber,
          "pageWidth" to page.width,
          "pageHeight" to page.height,
          "bitmapWidth" to width,
          "bitmapHeight" to height,
          "lines" to lines,
        )
      } finally {
        prepared.recycle()
      }
    }
  }

  override fun close() = recognizer.close()
}

/** Grayscale plus a linear levels stretch, drawn through a `ColorMatrixColorFilter`. */
private fun whitenLightGray(source: Bitmap): Bitmap {
  val gain = 255f / (WHITE_POINT - BLACK_POINT)
  val offset = -BLACK_POINT * gain
  val matrix = ColorMatrix().apply { setSaturation(0f) }
  matrix.postConcat(
    ColorMatrix(
      floatArrayOf(
        gain, 0f, 0f, 0f, offset,
        0f, gain, 0f, 0f, offset,
        0f, 0f, gain, 0f, offset,
        0f, 0f, 0f, 1f, 0f,
      ),
    ),
  )
  val result = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
  val paint = Paint().apply { colorFilter = ColorMatrixColorFilter(matrix) }
  Canvas(result).drawBitmap(source, 0f, 0f, paint)
  return result
}

/**
 * ML Kit sometimes returns one wide line that runs across both columns of a two-column page.
 * Walk the words and cut the line wherever there is a big horizontal gap, so each column keeps its own box.
 */
private fun splitAtGaps(line: Text.Line, axisX: Int): List<Map<String, Any>> {
  val box = line.boundingBox ?: return emptyList()
  val words = line.elements.filter { it.boundingBox != null }
  if (words.size < 2) return listOf(piece(line.text, box, line.angle))

  val lineHeight = maxOf(box.height(), words.maxOf { it.boundingBox!!.height() }).toFloat()
  val parts = mutableListOf(mutableListOf(words.first()))
  for (i in 1 until words.size) {
    val previous = words[i - 1].boundingBox!!
    val next = words[i].boundingBox!!
    val gap = next.left - previous.right
    val spansAxis = previous.right < axisX && next.left > axisX
    if (gap > SPLIT_GAP_FACTOR * lineHeight || (spansAxis && gap > AXIS_GAP_FACTOR * lineHeight)) {
      parts.add(mutableListOf())
    }
    parts.last().add(words[i])
  }

  return parts.map { part ->
    val union = Rect(part.first().boundingBox!!)
    part.forEach { union.union(it.boundingBox!!) }
    piece(part.joinToString(" ") { it.text }, union, line.angle)
  }
}

private fun piece(text: String, box: Rect, angle: Float): Map<String, Any> = mapOf(
  "text" to text,
  "left" to box.left,
  "top" to box.top,
  "right" to box.right,
  "bottom" to box.bottom,
  "angle" to angle,
)
