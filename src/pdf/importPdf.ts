import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { findTextDefects, isLowConfidence, parseExamBlocks } from '../core/parser';
import type { ParsedExam, RawPage } from '../core/parser';
import { saveParsedExam } from '../storage/decks';
import { saveDeckSource } from '../storage/repairs';
import type { DatabaseClient } from '../storage/client';
import type { MessageKey, Translate } from '../i18n';
import { getPageCount, isOcrAvailable, recognizePages } from '../../modules/qslice-ocr';
import { PdfExtractionError } from './adapter';
import { MAX_PDF_MB, assertPdfSize } from './limits';
import { describeKeyPages, describeOcrEngines, describeOcrPages, describeParsed } from './ocrDiagnostics';
import { ocrPagesToRawPages } from './ocrAdapter';
import { repairWithOcr } from './ocrRepair';
import { shouldAskForRange } from './pageRange';
import { keepSource } from './sourceStore';
import { readFileAsBase64 } from './readFile';

/** Import failure with a translatable reason. */
export class ImportError extends Error {
  readonly key: MessageKey;

  constructor(key: MessageKey) {
    super(key);
    this.name = 'ImportError';
    this.key = key;
  }
}

export interface ImportResult {
  /** The first deck created. */
  deckId: number;
  deckCount: number;
}

/** What to import from a PDF that holds several tests. */
export type SectionChoice = 'first' | 'all';

export interface PageRange {
  /** 1-based, inclusive. */
  start: number;
  end: number;
}

/** UI callbacks for the import flow. All optional so the function stays usable without a screen. */
export interface ImportHooks {
  /** Called once a file has been chosen, before the slow reading and parsing starts. */
  onPicked?: () => void;
  /** Scanned PDFs only: asks which pages to scan. Resolve `null` when the user cancels. */
  choosePageRange?: (pageCount: number) => Promise<PageRange | null>;
  /** Progress of the on-device OCR (scanned PDFs, or pages with unreadable text). */
  onOcrProgress?: (current: number, total: number) => void;
  /** Only for a PDF with several tests: which of them to import. Resolve `null` when the user cancels. */
  chooseSections?: (count: number) => Promise<SectionChoice | null>;
}

/** Native OCR errors carry a `code`; map the ones the user can act on. */
function mapOcrError(error: unknown): unknown {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (code === 'ERR_PDF_PASSWORD') return new PdfExtractionError('password', 'The PDF is password-protected.');
  if (code === 'ERR_PDF_INVALID') return new PdfExtractionError('invalid', 'The PDF could not be opened.');
  return error;
}

/**
 * Digital PDFs go through pdf.js; unreadable parts of their text are re-read with OCR when available.
 * A PDF without a text layer is OCR'd as a whole.
 */
async function extractPages(
  asset: { uri: string },
  extract: (base64: string) => Promise<RawPage[]>,
  hooks: ImportHooks,
): Promise<{ pages: RawPage[]; scanned: boolean; defective?: boolean } | null> {
  try {
    const pages = await extract(await readFileAsBase64(asset.uri));
    if (!isOcrAvailable()) return { pages, scanned: false };
    const recognize = async (n: number) => ocrPagesToRawPages(await recognizePages(asset.uri, n, n))[0];
    // Judged before OCR patches the text: a page that needed patching is one worth a second look.
    const defective = findTextDefects(pages).length > 0;
    return { pages: await repairWithOcr(pages, recognize, hooks.onOcrProgress), scanned: false, defective };
  } catch (error) {
    const scanned = error instanceof PdfExtractionError && error.code === 'no-text';
    if (!scanned || !isOcrAvailable() || !hooks.choosePageRange) throw error;
  }

  try {
    const pageCount = await getPageCount(asset.uri);
    const range = shouldAskForRange(pageCount) && hooks.choosePageRange ? await hooks.choosePageRange(pageCount) : { start: 1, end: pageCount };
    if (!range) return null;
    console.log(`[import] no text layer; OCR of whole pages ${range.start}-${range.end}`);
    hooks.onOcrProgress?.(1, range.end - range.start + 1);
    const results = await recognizePages(asset.uri, range.start, range.end, (p) => hooks.onOcrProgress?.(p.current, p.total));
    const pages = ocrPagesToRawPages(results);
    if (__DEV__) for (const line of [...describeOcrEngines(results), ...describeOcrPages(pages), ...describeKeyPages(pages)]) console.log(`[ocr] ${line}`);
    return { pages, scanned: true };
  } catch (error) {
    throw mapOcrError(error);
  }
}

/**
 * Pick a PDF -> read it -> extract text offline -> parse -> save as a deck.
 * Returns `null` if the user cancels the picker. The cached copy is always deleted.
 */
export async function importPdf(
  db: DatabaseClient,
  extract: (base64: string) => Promise<RawPage[]>,
  hooks: ImportHooks = {},
): Promise<ImportResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  hooks.onPicked?.();

  try {
    if (asset.size !== undefined) assertPdfSize(asset.size); // cheap check before reading anything
    const extracted = await extractPages(asset, extract, hooks);
    if (!extracted) return null; // the user cancelled the page range
    const blocks = parseExamBlocks(extracted.pages);
    const [exam] = blocks;
    if (__DEV__ && extracted.scanned) console.log(`[ocr] ${describeParsed(exam)}`);
    if (exam.questions.length === 0) {
      throw new ImportError(extracted.scanned ? 'errOcrNoQuestions' : 'errNoQuestions');
    }
    const choice = blocks.length > 1 && hooks.chooseSections ? await hooks.chooseSections(blocks.length) : 'first';
    if (!choice) return null;
    const exams =
      choice === 'all'
        ? blocks.map((block, i) => ({ ...block, title: `${block.title ?? exam.title ?? asset.name} (${i + 1}/${blocks.length})` }))
        : [exam];

    const lowConfidence = isLowConfidence(exams, extracted.defective === true);
    let deckId = 0;
    // Saved last to first: the library lists the newest deck on top, so the first test ends up there.
    for (const block of [...exams].reverse()) {
      deckId = await saveParsedExam(db, block, asset.name);
      await rememberSource(db, deckId, asset.uri, block, lowConfidence);
    }
    return { deckId, deckCount: exams.length };
  } finally {
    removeCachedCopy(asset.uri);
  }
}

/** Keeps what Smart Repair needs later. Best effort: a deck without it simply offers no repair. */
async function rememberSource(db: DatabaseClient, deckId: number, uri: string, exam: ParsedExam, lowConfidence: boolean): Promise<void> {
  const pages = exam.metadata.sourcePages;
  if (!pages || pages.questions.length === 0) return;
  try {
    if (await keepSource(deckId, uri)) await saveDeckSource(db, deckId, pages, lowConfidence);
  } catch (error) {
    console.warn('Could not keep the PDF for later repair:', error);
  }
}

/** Best effort: the OS also clears the cache, so a failed delete must never mask the real result. */
function removeCachedCopy(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Not deletable from here (e.g. permission scope); nothing else to do.
  }
}

/** Maps any import failure to a short, translated, user-facing message. Raw details go to the log (and the alert in dev). */
export function importErrorMessage(error: unknown, t: Translate): string {
  if (error instanceof PdfExtractionError) {
    switch (error.code) {
      case 'password':
        return t('errPassword');
      case 'no-text':
        return t('errNoText');
      case 'invalid':
        return t('errInvalid');
      case 'timeout':
        return t('errTimeout');
      case 'file-too-large':
        return t('errTooLarge', { mb: MAX_PDF_MB });
    }
  }
  if (error instanceof ImportError) return t(error.key);

  const detail = error instanceof Error ? error.message : String(error);
  console.warn('PDF import failed:', error);
  return __DEV__ ? `${t('errGeneric')}\n\n[dev] ${detail}` : t('errGeneric');
}
