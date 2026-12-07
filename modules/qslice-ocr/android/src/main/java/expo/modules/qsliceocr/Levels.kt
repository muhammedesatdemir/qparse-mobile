package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint

/** Grays darker than this stay black. */
internal const val BLACK_POINT = 80f

/** Safe range for the per-page white point; thin strokes and the dot of a dotted capital I survive below 235. */
internal const val MIN_WHITE_POINT = 215
internal const val MAX_WHITE_POINT = 235

/** White point used when a page has no pale-gray watermark mode. */
internal const val DEFAULT_WHITE_POINT = 230

/** Every Nth pixel in both directions feeds the histogram (about 1/64 of the page). */
private const val SAMPLE_STEP = 8

/** A pale-gray mode must hold at least this share of the samples to count as a watermark. */
private const val WATERMARK_MIN_SHARE = 0.01f

private const val HISTOGRAM_BINS = 256
private const val SMOOTH_RADIUS = 3
private const val INK_LIMIT = 110
private const val GRAY_LOW = 150
private const val PAPER_LOW = 236
private const val EDGE_BINS = 4
private const val DIP_RATIO = 2

/** A watermark printed in one flat tone: searched in this luminance range. */
private const val TONE_LOW = 90
private const val TONE_HIGH = 230
/** The tone must hold this share of the samples and stand this many times above its surroundings. */
private const val TONE_MIN_SHARE = 0.005f
private const val TONE_SPIKE_RATIO = 4f
/** The white point goes this far below the tone; black text keeps its anti-aliased core below it. */
private const val TONE_MARGIN = 10
private const val TONE_BLACK_POINT = 40f

/** Input luminance mapped to black and to white. */
internal data class Levels(val black: Float, val white: Int)

/**
 * The luminance of a single-tone watermark, or `null`. Such a mark is a sharp spike in the histogram;
 * anti-aliased text edges and scanner noise spread smoothly and never form one.
 */
internal fun flatWatermarkTone(histogram: IntArray): Int? {
  val total = histogram.sum()
  if (total == 0) return null
  var best: Int? = null
  var bestCount = 0
  for (tone in TONE_LOW..TONE_HIGH) {
    val own = histogram[tone - 1] + histogram[tone] + histogram[tone + 1]
    var around = 0
    for (k in 3..10) around += histogram[tone - k] + histogram[tone + k]
    val spike = own / 3f >= TONE_SPIKE_RATIO * maxOf(around / 16f, 1f)
    // Neighbouring windows can hold the same samples; the one centered on the peak wins.
    val higher = own > bestCount || (own == bestCount && histogram[tone] > histogram[best ?: tone])
    if (spike && own >= total * TONE_MIN_SHARE && higher) {
      best = tone
      bestCount = own
    }
  }
  return best
}

/** Cuts below a flat watermark tone when there is one, otherwise only pale gray is whitened. */
internal fun levelsFor(histogram: IntArray): Levels {
  val tone = flatWatermarkTone(histogram)
  return if (tone == null) {
    Levels(BLACK_POINT, whitePointFromHistogram(histogram))
  } else {
    Levels(TONE_BLACK_POINT, tone - TONE_MARGIN)
  }
}

/**
 * Picks the white point from a 256-bin luminance histogram. A page with a watermark shows three modes:
 * dark ink, pale gray and white paper. The cut goes at the valley between ink and the gray mode, nudged
 * toward the gray mode so its pixels turn white, then clamped to [MIN_WHITE_POINT, MAX_WHITE_POINT].
 * Without a distinct gray mode the default applies.
 */
internal fun whitePointFromHistogram(histogram: IntArray): Int {
  val total = histogram.sum()
  if (total == 0) return DEFAULT_WHITE_POINT
  val smooth = IntArray(HISTOGRAM_BINS) { bin ->
    var sum = 0
    for (k in -SMOOTH_RADIUS..SMOOTH_RADIUS) sum += histogram[(bin + k).coerceIn(0, HISTOGRAM_BINS - 1)]
    sum
  }

  val grayPeak = (GRAY_LOW until PAPER_LOW).maxByOrNull { smooth[it] } ?: return DEFAULT_WHITE_POINT
  // A peak on the very edge of the paper range is only the shoulder of the white mode.
  if (grayPeak >= PAPER_LOW - EDGE_BINS) return DEFAULT_WHITE_POINT
  val grayShare = smooth[grayPeak].toFloat() / (2 * SMOOTH_RADIUS + 1) / total
  if (grayShare < WATERMARK_MIN_SHARE) return DEFAULT_WHITE_POINT

  val valley = (INK_LIMIT until grayPeak).minByOrNull { smooth[it] } ?: return DEFAULT_WHITE_POINT
  // The dip between ink and the gray mode must be real, otherwise the gray is just anti-aliasing.
  if (smooth[valley] * DIP_RATIO > smooth[grayPeak]) return DEFAULT_WHITE_POINT
  return ((valley + grayPeak) / 2).coerceIn(MIN_WHITE_POINT, MAX_WHITE_POINT)
}

/** Luminance histogram of a sparse sample of the bitmap. */
internal fun sampleHistogram(bitmap: Bitmap): IntArray {
  val histogram = IntArray(HISTOGRAM_BINS)
  val row = IntArray(bitmap.width)
  var y = 0
  while (y < bitmap.height) {
    bitmap.getPixels(row, 0, bitmap.width, 0, y, bitmap.width, 1)
    var x = 0
    while (x < bitmap.width) {
      val pixel = row[x]
      val luma = (299 * ((pixel shr 16) and 0xFF) + 587 * ((pixel shr 8) and 0xFF) + 114 * (pixel and 0xFF)) / 1000
      histogram[luma]++
      x += SAMPLE_STEP
    }
    y += SAMPLE_STEP
  }
  return histogram
}

/** Grayscale plus a linear levels stretch (black point to white point), drawn through a `ColorMatrixColorFilter`. */
internal fun applyLevels(source: Bitmap, levels: Levels): Bitmap {
  val gain = 255f / (levels.white - levels.black)
  val offset = -levels.black * gain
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
