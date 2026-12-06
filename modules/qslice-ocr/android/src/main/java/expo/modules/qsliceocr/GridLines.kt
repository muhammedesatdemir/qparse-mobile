package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Color

/** Gray pixels darker than this count as ink when looking for table lines (the input is already grayscale). */
private const val DARK_LUMA = 140

/** Table rules are at least this long in PDF points; letters and digits are far shorter. */
internal const val MIN_LINE_POINTS = 24f

/** A rule must also be this many text heights long, so a tall digit stem touching a cell border is never taken for one. */
internal const val MIN_LINE_TEXT_HEIGHTS = 3f

/** Shortest run, in bitmap pixels, that counts as a table rule. */
internal fun minRulePixels(pixelsPerPoint: Float, textHeightPixels: Float): Int =
  maxOf(MIN_LINE_POINTS * pixelsPerPoint, MIN_LINE_TEXT_HEIGHTS * textHeightPixels).toInt().coerceAtLeast(1)

/** Pixels erased on each side of a rule, to catch its anti-aliased edge. */
private const val EDGE_GROW = 1

/** Cell bits: `INK` is set from the bitmap and never changes; `ERASE` is added when a rule covers the cell. */
private const val INK = 1
private const val ERASE = 2

/**
 * Sets the `ERASE` bit on the pixels of long horizontal and vertical runs of `INK` cells.
 * A run shorter than `minRun` is text, not a rule, and stays. Pure function, so it is easy to reason about.
 */
internal fun markGridLines(cells: ByteArray, width: Int, height: Int, minRun: Int) {
  fun isInk(index: Int) = cells[index].toInt() and INK != 0
  fun mark(index: Int) { cells[index] = (cells[index].toInt() or ERASE).toByte() }

  // Horizontal rules: scan rows, grow the mark across the thickness of the rule.
  for (y in 0 until height) {
    var x = 0
    while (x < width) {
      if (!isInk(y * width + x)) { x++; continue }
      val start = x
      while (x < width && isInk(y * width + x)) x++
      if (x - start >= minRun) {
        for (yy in (y - EDGE_GROW).coerceAtLeast(0)..(y + EDGE_GROW).coerceAtMost(height - 1)) {
          for (xx in start until x) mark(yy * width + xx)
        }
      }
    }
  }
  // Vertical rules.
  for (x in 0 until width) {
    var y = 0
    while (y < height) {
      if (!isInk(y * width + x)) { y++; continue }
      val start = y
      while (y < height && isInk(y * width + x)) y++
      if (y - start >= minRun) {
        for (xx in (x - EDGE_GROW).coerceAtLeast(0)..(x + EDGE_GROW).coerceAtMost(width - 1)) {
          for (yy in start until y) mark(yy * width + xx)
        }
      }
    }
  }
}

/** Whitens the long table rules of a grayscale bitmap in place, so they cannot be read as `F`, `|` or a cell border. */
internal fun eraseGridLines(bitmap: Bitmap, minRun: Int) {
  val width = bitmap.width
  val height = bitmap.height
  val cells = ByteArray(width * height)
  val row = IntArray(width)
  for (y in 0 until height) {
    bitmap.getPixels(row, 0, width, 0, y, width, 1)
    for (x in 0 until width) if ((row[x] and 0xFF) < DARK_LUMA) cells[y * width + x] = INK.toByte()
  }
  markGridLines(cells, width, height, minRun)
  for (y in 0 until height) {
    var touched = false
    for (x in 0 until width) {
      if (cells[y * width + x].toInt() and ERASE != 0) {
        if (!touched) { bitmap.getPixels(row, 0, width, 0, y, width, 1); touched = true }
        row[x] = Color.WHITE
      }
    }
    if (touched) bitmap.setPixels(row, 0, width, 0, y, width, 1)
  }
}
