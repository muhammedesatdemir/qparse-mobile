package expo.modules.qsliceocr

import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val PROGRESS_EVENT = "onOcrProgress"

/** On-device OCR for scanned PDFs: Android `PdfRenderer` renders a page, ML Kit finds the line boxes and local Tesseract reads the text. */
class QsliceOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("QsliceOcr")
    Events(PROGRESS_EVENT)

    Function("isAvailable") { true }

    AsyncFunction("getPageCount") Coroutine { uri: String ->
      withContext(Dispatchers.IO) { PdfPages.open(context(), uri).use { it.pageCount } }
    }

    // `startPage` / `endPage` are 1-based and inclusive.
    AsyncFunction("recognizePages") Coroutine { uri: String, startPage: Int, endPage: Int ->
      withContext(Dispatchers.IO) {
        PdfPages.open(context(), uri).use { pdf ->
          if (startPage < 1 || endPage < startPage || endPage > pdf.pageCount) {
            throw CodedException("ERR_OCR_RANGE", "Invalid page range $startPage-$endPage of ${pdf.pageCount}.", null)
          }
          val total = endPage - startPage + 1
          PageOcr(context()).use { ocr ->
            (startPage..endPage).map { pageNumber ->
              this@QsliceOcrModule.sendEvent(PROGRESS_EVENT, mapOf("current" to pageNumber - startPage + 1, "total" to total))
              ocr.recognize(pdf, pageNumber)
            }
          }
        }
      }
    }

    // Page images for Smart Repair. `pages` are 1-based page numbers.
    AsyncFunction("renderJpegPages") Coroutine { uri: String, pages: List<Int>, maxSide: Int, quality: Int ->
      withContext(Dispatchers.IO) {
        PdfPages.open(context(), uri).use { pdf ->
          if (pages.any { it < 1 || it > pdf.pageCount }) {
            throw CodedException("ERR_OCR_RANGE", "Invalid page in $pages of ${pdf.pageCount}.", null)
          }
          pages.map { renderPageJpeg(pdf, it, maxSide, quality) }
        }
      }
    }
  }

  private fun context() = appContext.reactContext
    ?: throw CodedException("ERR_OCR_CONTEXT", "The app context is not available.", null)
}

/** Opens `file://` and `content://` URIs alike through the content resolver. */
internal object PdfPages {
  fun open(context: android.content.Context, uri: String): OpenPdf {
    val descriptor: ParcelFileDescriptor = try {
      context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")
    } catch (e: java.io.FileNotFoundException) {
      null
    } ?: throw CodedException("ERR_PDF_INVALID", "The PDF could not be opened.", null)

    return try {
      OpenPdf(descriptor, android.graphics.pdf.PdfRenderer(descriptor))
    } catch (e: SecurityException) {
      descriptor.close()
      throw CodedException("ERR_PDF_PASSWORD", "The PDF is password-protected.", e)
    } catch (e: java.io.IOException) {
      descriptor.close()
      throw CodedException("ERR_PDF_INVALID", "The PDF is damaged or not a PDF.", e)
    }
  }
}

internal class OpenPdf(private val descriptor: ParcelFileDescriptor, val renderer: android.graphics.pdf.PdfRenderer) : AutoCloseable {
  val pageCount: Int get() = renderer.pageCount

  override fun close() {
    renderer.close()
    descriptor.close()
  }
}
