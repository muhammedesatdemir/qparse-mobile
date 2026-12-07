package expo.modules.qsliceocr

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Synthetic histograms and pixel maps only. */
class PreprocessTest {
  /** Dark ink, smooth anti-aliasing, white paper. */
  private fun page(): IntArray {
    val histogram = IntArray(256) { 40 }
    histogram[0] = 2000
    histogram[255] = 60000
    return histogram
  }

  @Test
  fun cutsBelowAFlatWatermarkTone() {
    val histogram = page().also { it[131] = 1500 }
    assertEquals(131, flatWatermarkTone(histogram))
    assertTrue(levelsFor(histogram).white in 110..130)
  }

  @Test
  fun keepsDefaultLevelsWithoutASharpTone() {
    val smooth = page()
    for (k in 100..180) smooth[k] = 300
    assertNull(flatWatermarkTone(smooth))
    assertEquals(BLACK_POINT, levelsFor(smooth).black)
    assertTrue(levelsFor(smooth).white >= MIN_WHITE_POINT)
  }

  private val width = 500
  private val height = 800

  private fun BooleanArray.ink(xs: IntRange, ys: IntRange) {
    for (y in ys) for (x in xs) this[y * width + x] = true
  }

  /** A title across the middle, two columns of text lines and a rule between them. */
  private fun twoColumns(): BooleanArray = BooleanArray(width * height).apply {
    ink(100..400, 20..30)
    for (line in 0 until 30) {
      ink(30..220, (60 + line * 20)..(68 + line * 20))
      ink(280..470, (65 + line * 20)..(73 + line * 20))
    }
    ink(250..251, 50..760)
    ink(60..440, 770..780)
  }

  @Test
  fun findsTheColumnBandBetweenTitleAndFooter() {
    val band = findColumnBand(width, height, twoColumns())
    assertNotNull(band)
    assertTrue(band!!.split in 225..276)
    assertTrue(band.top in 31..60)
    assertTrue(band.bottom in 654..770)
  }

  @Test
  fun ignoresSingleColumnAndNearlyEmptyPages() {
    val single = BooleanArray(width * height)
    for (line in 0 until 30) single.ink(30..470, (60 + line * 20)..(68 + line * 20))
    assertNull(findColumnBand(width, height, single))

    val table = BooleanArray(width * height).apply { ink(60..230, 200..215); ink(270..440, 200..215) }
    assertNull(findColumnBand(width, height, table))
  }

  @Test
  fun readsFullWidthStripsAndBothColumns() {
    val band = ColumnBand(split = 250, top = 40, bottom = 760)
    val regions = readRegions(width, height, band)
    assertEquals(listOf(0, -1, 1, 0), regions.map { it.side })
    assertTrue(keepsPiece(regions[1], band, 249))
    assertTrue(!keepsPiece(regions[1], band, 251))
    assertTrue(keepsPiece(regions[2], band, 251))
    assertEquals(1, readRegions(width, height, null).size)
  }
}
