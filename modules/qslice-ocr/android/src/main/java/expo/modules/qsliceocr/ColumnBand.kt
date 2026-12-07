package expo.modules.qsliceocr

/*
 * Finds the two-column body of a page from its cleaned pixels, so each column can be recognized on its own.
 * Pure Kotlin (no Android types) so it runs in JVM unit tests.
 */

/** The gutter at `split`, and the rows `top` until `bottom` where the page really has two columns. */
internal data class ColumnBand(val split: Int, val top: Int, val bottom: Int)

private const val SEARCH_FROM = 0.40f
private const val SEARCH_TO = 0.60f
/** Half width of the strip that must be empty, as a share of the page width. */
private const val GUTTER_HALF = 0.008f
private const val SEARCH_STEP = 4
/** A pixel column dark in this share of all rows is a vertical rule; it does not count as text. */
private const val RULE_SHARE = 0.4f
/** The empty strip must run over this share of the page height. */
private const val MIN_BAND_SHARE = 0.5f
/** Each column needs ink on this share of the band's rows; a lone key table does not make two columns. */
private const val MIN_SIDE_SHARE = 0.1f

/** `dark` is the page row by row, `width * height` entries. */
internal fun findColumnBand(width: Int, height: Int, dark: BooleanArray): ColumnBand? {
  if (width <= 0 || height <= 0 || dark.size < width * height) return null
  val rule = BooleanArray(width) { x -> (0 until height).count { y -> dark[y * width + x] } > height * RULE_SHARE }
  val half = maxOf(2, (width * GUTTER_HALF).toInt())

  fun inked(y: Int, from: Int, to: Int): Boolean {
    for (x in maxOf(0, from) until minOf(width, to)) if (!rule[x] && dark[y * width + x]) return true
    return false
  }

  var best = 0
  var bestTop = 0
  val bestSplits = mutableListOf<Int>()
  var x = (width * SEARCH_FROM).toInt()
  while (x <= (width * SEARCH_TO).toInt()) {
    var run = 0
    var longest = 0
    var longestTop = 0
    for (y in 0 until height) {
      run = if (inked(y, x - half, x + half + 1)) 0 else run + 1
      if (run > longest) {
        longest = run
        longestTop = y - run + 1
      }
    }
    if (longest > best) {
      best = longest
      bestTop = longestTop
      bestSplits.clear()
    }
    if (longest == best && longestTop == bestTop) bestSplits.add(x)
    x += SEARCH_STEP
  }
  if (best < height * MIN_BAND_SHARE || bestSplits.isEmpty()) return null

  // The middle of the equally good positions sits in the middle of the gutter.
  val split = bestSplits[bestSplits.size / 2]
  var top = bestTop
  var bottom = bestTop + best
  // Cut only through blank rows, so no text line is sliced at the band's edges.
  if (top > 0) while (top < bottom && inked(top, 0, width)) top++
  if (bottom < height) while (bottom > top && inked(bottom - 1, 0, width)) bottom--
  if (bottom - top < height * MIN_BAND_SHARE) return null

  val leftRows = (top until bottom).count { inked(it, 0, split - half) }
  val rightRows = (top until bottom).count { inked(it, split + half, width) }
  val needed = (bottom - top) * MIN_SIDE_SHARE
  return if (leftRows >= needed && rightRows >= needed) ColumnBand(split, top, bottom) else null
}

/** A rectangle to recognize on its own. `side` is -1 / 1 for the left / right column and 0 for full width. */
internal data class ReadRegion(val left: Int, val top: Int, val right: Int, val bottom: Int, val side: Int)

/** ML Kit rejects images smaller than 32 px on a side. */
private const val MIN_REGION_SIDE = 32

/** Full-width text above the band, the two columns (slightly overlapping), then full-width text below. */
internal fun readRegions(width: Int, height: Int, band: ColumnBand?): List<ReadRegion> {
  if (band == null) return listOf(ReadRegion(0, 0, width, height, 0))
  val pad = (width * GUTTER_HALF * 2).toInt()
  // A strip too thin to recognize stays with the columns.
  val top = if (band.top < MIN_REGION_SIDE) 0 else band.top
  val bottom = if (height - band.bottom < MIN_REGION_SIDE) height else band.bottom
  return listOf(
    ReadRegion(0, 0, width, top, 0),
    ReadRegion(0, top, minOf(width, band.split + pad), bottom, -1),
    ReadRegion(maxOf(0, band.split - pad), top, width, bottom, 1),
    ReadRegion(0, bottom, width, height, 0),
  ).filter { it.bottom > it.top && it.right > it.left }
}

/** In the overlap both crops see the same marks; each keeps only what is centered on its own side. */
internal fun keepsPiece(region: ReadRegion, band: ColumnBand?, centerX: Int): Boolean = when {
  band == null || region.side == 0 -> true
  region.side < 0 -> centerX < band.split
  else -> centerX >= band.split
}
