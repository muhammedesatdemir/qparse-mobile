import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { parseExam } from '../core/parser';
import type { RawPage } from '../core/parser';
import { saveParsedExam } from '../storage/decks';
import type { DatabaseClient } from '../storage/client';
import type { MessageKey, Translate } from '../i18n';
import { PdfExtractionError } from './adapter';
import { MAX_PDF_MB, assertPdfSize } from './limits';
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
  deckId: number;
  title: string;
  questionCount: number;
}

/**
 * Pick a PDF -> read it -> extract text offline -> parse -> save as a deck.
 * Returns `null` if the user cancels the picker. The cached copy is always deleted.
 */
export async function importPdf(
  db: DatabaseClient,
  extract: (base64: string) => Promise<RawPage[]>,
  /** Called once a file has been chosen, before the slow reading and parsing starts. */
  onPicked?: () => void,
): Promise<ImportResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  onPicked?.();

  try {
    if (asset.size !== undefined) assertPdfSize(asset.size); // cheap check before reading anything
    const pages = await extract(await readFileAsBase64(asset.uri));
    const exam = parseExam(pages);
    if (exam.questions.length === 0) {
      throw new ImportError('errNoQuestions');
    }
    const deckId = await saveParsedExam(db, exam, asset.name);

    return { deckId, title: exam.title ?? asset.name, questionCount: exam.questions.length };
  } finally {
    removeCachedCopy(asset.uri);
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
