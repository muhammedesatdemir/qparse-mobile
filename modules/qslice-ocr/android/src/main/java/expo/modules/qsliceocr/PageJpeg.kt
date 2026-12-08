package expo.modules.qsliceocr

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt

/** Renders one page (1-based) with its long side at `maxSide` pixels and returns it as a base64 JPEG. */
internal fun renderPageJpeg(pdf: OpenPdf, pageNumber: Int, maxSide: Int, quality: Int): String =
  pdf.renderer.openPage(pageNumber - 1).use { page ->
    val scale = maxSide.toFloat() / maxOf(page.width, page.height)
    val bitmap = Bitmap.createBitmap(
      (page.width * scale).roundToInt().coerceAtLeast(1),
      (page.height * scale).roundToInt().coerceAtLeast(1),
      Bitmap.Config.ARGB_8888,
    )
    try {
      bitmap.eraseColor(Color.WHITE) // JPEG has no transparency
      page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      val output = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)
      Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    } finally {
      bitmap.recycle()
    }
  }
