// Local diagnostics: runs a PDF through the same stages as the app and prints structural stats.
// Usage: npm run inspect:pdf -- /path/to/local.pdf
// Output stays on your terminal; nothing is written or sent anywhere.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

// Let Node load the TypeScript sources, which use extensionless relative imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith('.')) return nextResolve(specifier, context);
    for (const suffix of ['', '.ts', '/index.ts']) {
      try {
        return nextResolve(specifier + suffix, context);
      } catch {
        // try the next candidate
      }
    }
    return nextResolve(specifier, context);
  },
});

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run inspect:pdf -- /path/to/local.pdf');
  process.exit(1);
}

const src = (path) => import(pathToFileURL(new URL(`../src/${path}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).href);
const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
const { toRawPages } = await src('pdf/adapter.ts');
const { cropMargins, dropRotated, filterPageItems } = await src('core/parser/filters.ts');
const { splitColumns } = await src('core/parser/columns.ts');
const { buildLines } = await src('core/parser/lines.ts');
const { parseExam } = await src('core/parser/index.ts');

// pdf.js reports problems (missing CMaps, broken fonts, recovery mode) as console warnings.
const warnings = new Map();
const originalLog = console.log;
console.log = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('Warning:')) {
    warnings.set(args[0], (warnings.get(args[0]) ?? 0) + 1);
  } else {
    originalLog(...args);
  }
};

const r = (n) => Math.round(n * 100) / 100;
const doc = await getDocument({
  data: new Uint8Array(readFileSync(file)),
  isEvalSupported: false,
  useSystemFonts: false,
  disableFontFace: true,
  verbosity: 1,
}).promise;

const pdfJsPages = [];
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  pdfJsPages.push({
    pageNumber: n,
    viewport: { width: viewport.width, height: viewport.height, transform: Array.from(viewport.transform) },
    items: content.items
      .filter((item) => typeof item.str === 'string')
      .map((item) => ({ str: item.str, transform: Array.from(item.transform), width: item.width, height: item.height })),
  });
}

console.log(`${file}: ${doc.numPages} page(s)`);
for (const p of pdfJsPages) {
  let adapted = [];
  let adapterNote = '';
  try {
    adapted = toRawPages([p])[0];
  } catch (error) {
    adapterNote = ` (adapter: ${error.code ?? error.message})`;
    adapted = { pageNumber: p.pageNumber, width: p.viewport.width, height: p.viewport.height, items: [] };
  }
  const nonEmpty = adapted.items.filter((i) => i.str.trim() !== '');
  const upright = dropRotated(nonEmpty);
  const cropped = cropMargins(upright, adapted.height);
  const kept = filterPageItems(adapted);
  const groups = splitColumns(kept, adapted.width);
  const lines = groups.flatMap(buildLines);

  console.log(`\n--- page ${p.pageNumber}${adapterNote}`);
  console.log(`size ${r(p.viewport.width)}x${r(p.viewport.height)}  viewport matrix [${p.viewport.transform.map(r)}]`);
  console.log(`items: pdf.js ${p.items.length} (non-empty ${p.items.filter((i) => i.str.trim()).length}) -> adapter ${adapted.items.length}`);
  for (const i of adapted.items.slice(0, 3)) {
    console.log(`  {x:${r(i.x)}, y:${r(i.y)}, w:${r(i.width)}, h:${r(i.height)}, tf:[${i.transform.map(r)}], strLen:${i.str.length}}`);
  }
  console.log(`filters: ${nonEmpty.length} -> rotation drops ${nonEmpty.length - upright.length} -> margin drops ${upright.length - cropped.length} -> kept ${kept.length}`);
  console.log(`columns: ${groups.length > 1 ? 'double' : 'single'} (${groups.length} group(s): ${groups.map((g) => g.length).join('/')})`);
  console.log(`lines: ${lines.length}`);
  lines.slice(0, 12).forEach((line, i) => console.log(`  ${String(i + 1).padStart(2)}| ${JSON.stringify(line.slice(0, 25))}`));
}

console.log(`\n=== pdf.js warnings (${warnings.size} unique)`);
for (const [text, count] of [...warnings].slice(0, 8)) console.log(`  ${count}x ${text.slice(0, 140)}`);

console.log('\n=== parseExam');
try {
  const exam = parseExam(toRawPages(pdfJsPages));
  const answered = exam.questions.filter((q) => q.correctOption !== null).length;
  const cancelled = exam.questions.filter((q) => q.isCancelled).length;
  console.log(`questions ${exam.questions.length}, answers ${answered}, cancelled ${cancelled}, hasAnswerKey ${exam.metadata.hasAnswerKey}`);
  const withWarnings = exam.questions.filter((q) => q.warnings.length);
  console.log(`exam warnings: ${JSON.stringify(exam.warnings)}`);
  console.log(`questions with warnings: ${withWarnings.length}${withWarnings[0] ? ` e.g. ${JSON.stringify(withWarnings[0].warnings)}` : ''}`);
} catch (error) {
  console.log(`parse failed: ${error.code ?? ''} ${error.message}`);
}
