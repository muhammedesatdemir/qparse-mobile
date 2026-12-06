package expo.modules.qsliceocr

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File

private const val TAG = "QsliceOcr"
/** Key cells are digits and A-E only, so the English model is enough. */
private const val LANGUAGES = "eng"
private const val ASSET_DIR = "tessdata"

/** Bump when the bundled models change so the copy in `filesDir` is refreshed. */
private const val MODELS_VERSION = "tessdata_fast-eng-2"
private const val STAMP_FILE = ".models-version"

private val WHITESPACE = Regex("""\s+""")

/** Collapses line breaks and runs of spaces, and turns the table bar into a space. */
internal fun normalizeTessText(raw: String): String = raw.replace('|', ' ').replace(WHITESPACE, " ").trim()

/** Characters a key cell can hold: digits and capital answer letters. Lowercase would read `C` as `Cc` and add noise from small print. */
internal const val KEY_WHITELIST = "0123456789ABCDE"

/**
 * Local Tesseract engine (`eng`, `tessdata_fast`). One instance serves every page of a scan, and
 * [clear] frees the image and result buffers after each page. [close] releases the native engine.
 */
internal class TesseractOcr private constructor(private val api: TessBaseAPI) : AutoCloseable {

  /** Recognizes one bitmap. `whitelist` limits the characters; `null` allows everything. The bitmap stays the caller's. */
  fun read(bitmap: Bitmap, psm: Int, whitelist: String?): String {
    api.setPageSegMode(psm)
    api.setVariable(TessBaseAPI.VAR_CHAR_WHITELIST, whitelist ?: "")
    try {
      api.setImage(bitmap)
      return api.getUTF8Text().orEmpty()
    } finally {
      api.clear()
    }
  }

  /** Reads a sparse layout (a table) and returns one piece per word with its box in the bitmap's pixels. */
  fun readWords(bitmap: Bitmap, whitelist: String?): List<OcrPiece> {
    api.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SPARSE_TEXT)
    api.setVariable(TessBaseAPI.VAR_CHAR_WHITELIST, whitelist ?: "")
    try {
      api.setImage(bitmap)
      api.getUTF8Text() // runs the recognition; the iterator below reads its result
      val iterator = api.resultIterator ?: return emptyList()
      try {
        val pieces = mutableListOf<OcrPiece>()
        iterator.begin()
        do {
          val text = normalizeTessText(iterator.getUTF8Text(TessBaseAPI.PageIteratorLevel.RIL_WORD).orEmpty())
          val box = iterator.getBoundingRect(TessBaseAPI.PageIteratorLevel.RIL_WORD)
          if (text.isNotBlank() && box != null && box.width() > 0 && box.height() > 0) {
            pieces.add(OcrPiece(text, box.left, box.top, box.right, box.bottom, 0f))
          }
        } while (iterator.next(TessBaseAPI.PageIteratorLevel.RIL_WORD))
        return pieces
      } finally {
        iterator.delete()
      }
    } finally {
      api.clear()
    }
  }

  /** Drops the recognition state of the last page. */
  fun clear() = api.clear()

  override fun close() = api.recycle()

  companion object {
    /** `null` when the models cannot be copied or the engine cannot start; the caller then keeps ML Kit alone. */
    fun create(context: Context): TesseractOcr? {
      val api = TessBaseAPI()
      return try {
        val root = context.filesDir
        if (!installModels(context, root) || !api.init(root.absolutePath, LANGUAGES, TessBaseAPI.OEM_LSTM_ONLY)) {
          api.recycle()
          null
        } else {
          TesseractOcr(api)
        }
      } catch (e: Exception) {
        Log.w(TAG, "Tesseract unavailable: ${e.message}")
        api.recycle()
        null
      } catch (e: UnsatisfiedLinkError) {
        Log.w(TAG, "Tesseract library missing: ${e.message}")
        null
      }
    }

    /** Copies the traineddata files from the module assets to `filesDir/tessdata` once per [MODELS_VERSION]. */
    private fun installModels(context: Context, root: File): Boolean {
      val dir = File(root, ASSET_DIR).apply { mkdirs() }
      val stamp = File(dir, STAMP_FILE)
      val names = context.assets.list(ASSET_DIR)?.filter { it.endsWith(".traineddata") }.orEmpty()
      if (names.isEmpty()) return false
      val current = stamp.exists() && stamp.readText() == MODELS_VERSION && names.all { File(dir, it).length() > 0 }
      if (current) return true

      // A model dropped from the assets (the Turkish one) must not linger in the app files.
      dir.listFiles { file -> file.name.endsWith(".traineddata") && file.name !in names }?.forEach { it.delete() }
      for (name in names) {
        val target = File(dir, name)
        val partial = File(dir, "$name.part")
        context.assets.open("$ASSET_DIR/$name").use { input -> partial.outputStream().use { input.copyTo(it) } }
        if (!partial.renameTo(target)) {
          target.delete()
          if (!partial.renameTo(target)) return false
        }
      }
      stamp.writeText(MODELS_VERSION)
      return true
    }
  }
}
