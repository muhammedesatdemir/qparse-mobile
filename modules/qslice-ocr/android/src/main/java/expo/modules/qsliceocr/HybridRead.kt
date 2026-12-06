package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import com.googlecode.tesseract.android.TessBaseAPI
import kotlin.math.abs
import kotlin.math.roundToInt

/** White border around a line crop: at least this many pixels, or this share of the line height. */
private const val PAD_MIN = 6
private const val PAD_RATIO = 0.35f

/** Lines tilted this much stay with ML Kit; Tesseract expects upright lines. */
private const val MAX_TILT_DEGREES = 3f

/** ML Kit text shorter than this many characters is too little to cross-check, so it is kept. */
private const val MIN_HYBRID_CHARS = 3

/** Tesseract text must stay within this length ratio of the ML Kit text, otherwise it is probably noise. */
private const val MIN_LENGTH_RATIO = 0.6f
private const val MAX_LENGTH_RATIO = 1.5f

/** A box this much wider than tall is a single line; a compact box may hold several. */
private const val LINE_ASPECT = 2.5f

private val WHITESPACE = Regex("""\s+""")

/** Collapses line breaks and runs of spaces, and turns the table bar into a space. */
internal fun normalizeTessText(raw: String): String = raw.replace('|', ' ').replace(WHITESPACE, " ").trim()

private fun compactLength(text: String): Int = text.count { !it.isWhitespace() }

/** Picks between the ML Kit text and the Tesseract text of the same box. Tesseract wins only when it looks plausible. */
internal fun chooseHybridText(mlText: String, tessText: String): String {
  val tess = tessText.trim()
  val mlLength = compactLength(mlText)
  if (tess.isEmpty() || mlLength < MIN_HYBRID_CHARS) return mlText
  val ratio = compactLength(tess).toFloat() / mlLength
  return if (ratio in MIN_LENGTH_RATIO..MAX_LENGTH_RATIO) tess else mlText
}

/** A copy of the piece's box on a white canvas with padding on every side, or `null` for an empty box. */
internal fun cropWithPadding(source: Bitmap, piece: OcrPiece): Bitmap? {
  val box = Rect(
    piece.left.coerceIn(0, source.width), piece.top.coerceIn(0, source.height),
    piece.right.coerceIn(0, source.width), piece.bottom.coerceIn(0, source.height),
  )
  if (box.width() <= 0 || box.height() <= 0) return null
  val pad = maxOf(PAD_MIN, (box.height() * PAD_RATIO).roundToInt())
  val crop = Bitmap.createBitmap(box.width() + 2 * pad, box.height() + 2 * pad, Bitmap.Config.ARGB_8888)
  crop.eraseColor(Color.WHITE)
  Canvas(crop).drawBitmap(source, box, Rect(pad, pad, pad + box.width(), pad + box.height()), null)
  return crop
}

/** Reads one piece's box with Tesseract; the raw normalized text, or `null` when the box cannot be read. */
internal fun readPieceWithTess(tess: TesseractOcr, source: Bitmap, piece: OcrPiece, whitelist: String?): String? {
  val crop = cropWithPadding(source, piece) ?: return null
  try {
    val aspect = piece.let { (it.right - it.left).toFloat() / (it.bottom - it.top).coerceAtLeast(1) }
    val psm = when {
      whitelist != null && piece.text.trim().length == 1 -> TessBaseAPI.PageSegMode.PSM_SINGLE_CHAR
      aspect >= LINE_ASPECT -> TessBaseAPI.PageSegMode.PSM_SINGLE_LINE
      else -> TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK
    }
    return normalizeTessText(tess.read(crop, psm, whitelist))
  } finally {
    crop.recycle()
  }
}

/** The same piece with Tesseract text where it is plausible, plus whether the text was replaced. */
internal fun rereadPiece(tess: TesseractOcr, source: Bitmap, piece: OcrPiece, whitelist: String?): Pair<OcrPiece, Boolean> {
  if (abs(piece.angle) >= MAX_TILT_DEGREES) return piece to false
  val read = readPieceWithTess(tess, source, piece, whitelist) ?: return piece to false
  // Whitelisted reads feed the key scorer, which does its own validation; free-text reads need the sanity check.
  val chosen = if (whitelist != null) read.ifBlank { piece.text } else chooseHybridText(piece.text, read)
  return piece.copy(text = chosen) to (chosen != piece.text)
}
