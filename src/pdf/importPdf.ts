import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { parseExam } from '../core/parser';
import type { RawPage } from '../core/parser';
import { saveParsedExam } from '../storage/decks';
import type { DatabaseClient } from '../storage/client';
import { PdfExtractionError } from './adapter';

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

  const file = new File(asset.uri);
  try {
    const pages = await extract(await file.base64());
    const exam = parseExam(pages);
    if (exam.questions.length === 0) {
      throw new Error('No questions were detected. Check that this is a text-based, two-column exam PDF.');
    }
    const deckId = await saveParsedExam(db, exam, asset.name);

    const notes = [...exam.warnings];
    const cancelled = exam.questions.filter((q) => q.isCancelled).length;
    const flagged = exam.questions.filter((q) => q.warnings.length > 0).length;
    if (cancelled > 0) notes.push(`${cancelled} question(s) were cancelled in the answer key.`);
    if (flagged > 0) notes.push(`${flagged} question(s) have parse warnings; review them in the deck.`);
    return { deckId, title: exam.title ?? asset.name, questionCount: exam.questions.length, notes };
  } finally {
    if (file.exists) file.delete();
  }
}

/** Maps any import failure to a short message for an alert. */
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
  return error instanceof Error ? error.message : String(error);
}
