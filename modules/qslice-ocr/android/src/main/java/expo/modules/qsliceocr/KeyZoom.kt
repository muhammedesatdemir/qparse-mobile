package expo.modules.qsliceocr

import java.util.Locale
import kotlin.math.abs

/*
 * Answer key tables are small on a full page, so single-digit cells get lost. After the first pass a key
 * page is read once more, zoomed in on the table only. The pass with the most valid cells wins.
 */

/** Pixels per PDF point for the zoomed pass (the page pass uses 3.3). */
internal const val ZOOM_SCALE = 5f

/** Longest side of the zoomed bitmap, margin included. */
internal const val MAX_ZOOM_SIDE = 3200f

/** White border around the crop, in zoomed pixels; ML Kit reads edge characters better with room around them. */
internal const val ZOOM_MARGIN = 48

/**
 * Region padding as a share of the page size. Sideways it is wide: ML Kit can miss the first column's
 * numbers, and the crop must still reach the table border on both sides.
 */
private const val REGION_PAD_X = 0.04f
private const val REGION_PAD_Y = 0.015f

/** A page without a heading counts as a key grid when this many pieces are bare numbers or letters. */
private const val GRID_MIN_PIECES = 16
private const val GRID_MIN_SHARE = 0.6f

private const val MAX_QUESTION_NUMBER = 200

private val HEADING_RE = Regex("""cevap\s*anahtar|answer\s*key""", RegexOption.IGNORE_CASE)
private val NUMBER_RE = Regex("""^\d{1,3}[.):]?$""")
private val LETTERS_RE = Regex("""^[A-Ea-e]{1,5}$""")

/** Region of the page, in bitmap pixels. */
internal data class PixelRegion(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val width get() = right - left
  val height get() = bottom - top
  fun contains(piece: OcrPiece): Boolean {
    val cx = (piece.left + piece.right) / 2
    val cy = (piece.top + piece.bottom) / 2
    return cx in left..right && cy in top..bottom
  }
}

private fun tokens(text: String): List<String> = text.trim().split(Regex("""\s+""")).filter { it.isNotEmpty() }

private fun isNumberToken(token: String): Boolean =
  NUMBER_RE.matches(token) && (token.trimEnd('.', ')', ':').toIntOrNull() ?: Int.MAX_VALUE) in 1..MAX_QUESTION_NUMBER

/** Number of question-number and answer-letter cells in the pieces: the score of a reading pass. */
internal fun validCellCount(pieces: List<OcrPiece>): Int = pieces.sumOf { piece ->
  tokens(piece.text).sumOf { token ->
    when {
      isNumberToken(token) -> 1
      LETTERS_RE.matches(token) -> token.length
      else -> 0
    }
  }
}

private fun isCellPiece(piece: OcrPiece): Boolean {
  val parts = tokens(piece.text)
  return parts.isNotEmpty() && parts.all { isNumberToken(it) || LETTERS_RE.matches(it) }
}

/**
 * The table region of a key page, or `null` when the page does not look like one: either below a
 * "Cevap Anahtarı" / "Answer Key" heading, or the bounding box of a dense grid of bare cells.
 */
internal fun findKeyRegion(pieces: List<OcrPiece>, bitmapWidth: Int, bitmapHeight: Int): PixelRegion? {
  val heading = pieces.firstOrNull { HEADING_RE.containsMatchIn(it.text.lowercase(Locale.ROOT)) }
  val candidates = if (heading != null) {
    pieces.filter { it.top >= heading.bottom - (heading.bottom - heading.top) / 2 && it !== heading }
  } else {
    val cells = pieces.filter(::isCellPiece)
    if (cells.size < GRID_MIN_PIECES || cells.size.toFloat() / pieces.size < GRID_MIN_SHARE) return null
    cells
  }
  if (candidates.isEmpty()) return null

  val padX = (bitmapWidth * REGION_PAD_X).toInt()
  val padY = (bitmapHeight * REGION_PAD_Y).toInt()
  val region = PixelRegion(
    left = (candidates.minOf { it.left } - padX).coerceAtLeast(0),
    top = (candidates.minOf { it.top } - padY).coerceAtLeast(0),
    right = (candidates.maxOf { it.right } + padX).coerceAtMost(bitmapWidth),
    bottom = (candidates.maxOf { it.bottom } + padY).coerceAtMost(bitmapHeight),
  )
  return if (region.width > 0 && region.height > 0) region else null
}

/**
 * Merges the two passes. When the zoomed pass reads more cells it replaces the first pass inside the
 * region; otherwise the first pass is kept untouched. `zoomed` is already in first-pass pixel coordinates.
 */
internal fun mergeKeyPasses(first: List<OcrPiece>, zoomed: List<OcrPiece>, region: PixelRegion): List<OcrPiece> {
  val inside = first.filter { region.contains(it) }
  return if (validCellCount(zoomed) > validCellCount(inside)) first.filterNot { region.contains(it) } + zoomed else first
}

/** One way of reading the zoomed key table, in first-pass pixel coordinates. */
internal data class KeyPass(val name: String, val pieces: List<OcrPiece>)

/** The pass with the most valid cells; on a tie the earlier pass wins, so list the preferred reader first. */
internal fun bestKeyPass(passes: List<KeyPass>): KeyPass? = passes.maxByOrNull { validCellCount(it.pieces) }

/** Row height share within which two word centers count as the same table row. */
private const val ROW_TOLERANCE = 0.5f

/**
 * Groups loose words into horizontal rows by vertical center (tolerance: half the median word height),
 * orders each row left to right and snaps its words to the row's median top and bottom, so a row of
 * cells reads as one clean line even when single boxes sit a few pixels off. Rows come out top to bottom.
 */
internal fun groupIntoRows(words: List<OcrPiece>): List<OcrPiece> {
  if (words.isEmpty()) return words
  val tolerance = words.map { it.bottom - it.top }.sorted()[words.size / 2] * ROW_TOLERANCE
  val rows = mutableListOf<MutableList<OcrPiece>>()
  for (word in words.sortedBy { it.top + it.bottom }) {
    val center = (word.top + word.bottom) / 2f
    val row = rows.lastOrNull()?.takeIf { abs(center - it.map { w -> (w.top + w.bottom) / 2f }.average()) <= tolerance }
    if (row != null) row.add(word) else rows.add(mutableListOf(word))
  }
  return rows.flatMap { row ->
    val top = row.map { it.top }.sorted()[row.size / 2]
    val bottom = row.map { it.bottom }.sorted()[row.size / 2]
    row.sortedBy { it.left }.map { it.copy(top = top, bottom = bottom) }
  }
}

private const val ROWS_DUMP_CHARS = 700

/** The pieces as text rows, cells joined by spaces and rows by " / ", for the dev log. */
internal fun describeRows(pieces: List<OcrPiece>): String {
  val rows = mutableListOf<MutableList<String>>()
  var rowTop = Int.MIN_VALUE
  for (piece in groupIntoRows(pieces)) {
    if (rows.isEmpty() || piece.top != rowTop) rows.add(mutableListOf())
    rows.last().add(piece.text)
    rowTop = piece.top
  }
  return rows.joinToString(" / ") { it.joinToString(" ") }.take(ROWS_DUMP_CHARS)
}
