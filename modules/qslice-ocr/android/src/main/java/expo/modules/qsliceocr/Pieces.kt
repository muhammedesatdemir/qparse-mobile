package expo.modules.qsliceocr

import android.graphics.Rect
import com.google.mlkit.vision.text.Text

/** A recognized piece of a line, in bitmap pixels with a top-left origin. */
internal data class OcrPiece(
  val text: String,
  val left: Int,
  val top: Int,
  val right: Int,
  val bottom: Int,
  val angle: Float,
) {
  fun toMap(): Map<String, Any> = mapOf(
    "text" to text,
    "left" to left,
    "top" to top,
    "right" to right,
    "bottom" to bottom,
    "angle" to angle,
  )
}

/** A horizontal gap wider than this many line heights always splits a line in two. */
private const val SPLIT_GAP_FACTOR = 2.2f

/** A gap that spans the page's middle axis splits a line already beyond this many line heights (column gutter). */
private const val AXIS_GAP_FACTOR = 1.0f

private fun pieceOf(text: String, box: Rect, angle: Float) = OcrPiece(text, box.left, box.top, box.right, box.bottom, angle)

/**
 * ML Kit sometimes returns one wide line that runs across both columns of a two-column page.
 * Walk the words and cut the line wherever there is a big horizontal gap, so each column keeps its own box.
 */
internal fun splitAtGaps(line: Text.Line, axisX: Int): List<OcrPiece> {
  val box = line.boundingBox ?: return emptyList()
  val words = line.elements.filter { it.boundingBox != null }
  if (words.size < 2) return listOf(pieceOf(line.text, box, line.angle))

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
    pieceOf(part.joinToString(" ") { it.text }, union, line.angle)
  }
}
