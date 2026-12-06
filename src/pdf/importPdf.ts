import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { parseExam } from '../core/parser';
import type { RawPage } from '../core/parser';
import { saveParsedExam } from '../storage/decks';
import type { DatabaseClient } from '../storage/client';
import { PdfExtractionError } from './adapter';
import { readFileAsBase64 } from './readFile';

/** An error whose message is safe and useful to show to the user as-is. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export interface ImportResult {
  deckId: number;
  title: string;
  questionCount: number;
  /** Short, user-facing notes about parse quality. Empty when everything looks clean. */
  notes: string[];
}

/**
 * Pick a PDF -> read it -> extract text offline -> parse -> save as a deck.
 * Returns `null` if the user cancels the picker. The cached copy is always deleted.
 */
export async function importPdf(
  db: DatabaseClient,
  extract: (base64: string) => Promise<RawPage[]>,
): Promise<ImportResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;

  try {
    const pages = await extract(await readFileAsBase64(asset.uri));
    const exam = parseExam(pages);
    if (exam.questions.length === 0) {
      throw new ImportError('No questions were detected. Check that this is a text-based, two-column exam PDF.');
    }
    const deckId = await saveParsedExam(db, exam, asset.name);

    const notes = [...exam.warnings];
    const cancelled = exam.questions.filter((q) => q.isCancelled).length;
    const flagged = exam.questions.filter((q) => q.warnings.length > 0).length;
    if (cancelled > 0) notes.push(`${cancelled} question(s) were cancelled in the answer key.`);
    if (flagged > 0) notes.push(`${flagged} question(s) have parse warnings; review them in the deck.`);
    return { deckId, title: exam.title ?? asset.name, questionCount: exam.questions.length, notes };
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

/** Maps any import failure to a short, user-facing message. Raw details go to the log (and the alert in dev). */
export function importErrorMessage(error: unknown): string {
  if (error instanceof PdfExtractionError) {
    switch (error.code) {
      case 'password':
        return 'This PDF is password-protected. Remove the password and try again.';
      case 'no-text':
        return 'This PDF has no text layer (it looks scanned). Scanned PDFs are not supported yet.';
      case 'invalid':
        return 'This file could not be read as a PDF. It may be corrupted.';
      case 'timeout':
        return 'Reading the PDF took too long. Try a smaller file.';
    }
  }
  if (error instanceof ImportError) return error.message;

  const detail = error instanceof Error ? error.message : String(error);
  console.warn('PDF import failed:', error);
  const message = 'The PDF could not be imported. Please try again or choose another file.';
  return __DEV__ ? `${message}

[dev] ${detail}` : message;
}
