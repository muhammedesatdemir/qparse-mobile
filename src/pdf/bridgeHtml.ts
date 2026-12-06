import { PDFJS_MAIN_SCRIPT, PDFJS_WORKER_SCRIPT } from './generated/pdfjsSources';

/**
 * Page-side glue (plain ES2017, runs inside the WebView).
 * RN -> page: `qslice.chunk(index, total, expectedBytes, base64)`; page -> RN: JSON via `ReactNativeWebView.postMessage`:
 * `ready`, `page`, `done`, `error`.
 */
export const BRIDGE_SCRIPT = `
(function () {
  var parts = [];
  var received = 0;

  function post(message) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }

  function fail(error) {
    var name = error && error.name;
    var code = name === 'PasswordException' ? 'password'
      : name === 'InvalidPDFException' || name === 'MissingPDFException' || name === 'FormatError' ? 'invalid'
      : 'unknown';
    post({ type: 'error', code: code, message: String((error && error.message) || error) });
  }

  function join(chunks) {
    var size = 0;
    chunks.forEach(function (chunk) { size += chunk.length; });
    var bytes = new Uint8Array(size);
    var offset = 0;
    chunks.forEach(function (chunk) { bytes.set(chunk, offset); offset += chunk.length; });
    return bytes;
  }

  async function extract(chunks, expectedBytes) {
    var pdfjs = globalThis.__pdfjsLib;
    if (!pdfjs || !globalThis.pdfjsWorker) throw new Error('pdf.js did not load.');

    var data = join(chunks);
    if (data.length !== expectedBytes) {
      throw new Error('PDF transfer was incomplete (' + data.length + ' of ' + expectedBytes + ' bytes).');
    }
    var task = pdfjs.getDocument({
      data: data,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0
    });
    var pdf = await task.promise;
    for (var n = 1; n <= pdf.numPages; n++) {
      var page = await pdf.getPage(n);
      var viewport = page.getViewport({ scale: 1 });
      var content = await page.getTextContent();
      var items = [];
      content.items.forEach(function (item) {
        if (typeof item.str !== 'string') return;
        items.push({
          str: item.str,
          transform: Array.from(item.transform),
          width: item.width,
          height: item.height,
          fontName: item.fontName,
          hasEOL: item.hasEOL
        });
      });
      post({
        type: 'page',
        page: {
          pageNumber: n,
          viewport: { width: viewport.width, height: viewport.height, transform: Array.from(viewport.transform) },
          items: items
        }
      });
      page.cleanup();
    }
    post({ type: 'done', pageCount: pdf.numPages });
    task.destroy();
  }

  window.qslice = {
    chunk: function (index, total, expectedBytes, base64) {
      try {
        var binary = atob(base64);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        parts[index] = bytes;
        received++;
        if (received === total) extract(parts, expectedBytes).catch(fail);
      } catch (error) {
        fail(error);
      }
    }
  };
  window.addEventListener('error', function (event) { fail(event.error || event.message); });
  post({ type: 'ready' });
})();
`;

/**
 * Self-contained bridge page. Everything is inline: no external URLs, no CDN, no web worker.
 * The CSP forbids any network access, frames, and every script source except inline code.
 */
export function buildBridgeHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'">
</head>
<body>
<script>${PDFJS_WORKER_SCRIPT}</script>
<script>${PDFJS_MAIN_SCRIPT}</script>
<script>${BRIDGE_SCRIPT}</script>
</body>
</html>`;
}
