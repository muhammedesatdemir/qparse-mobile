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
internal fun whitenLightGray(source: Bitmap, whitePoint: Int): Bitmap {
  val gain = 255f / (whitePoint - BLACK_POINT)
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
