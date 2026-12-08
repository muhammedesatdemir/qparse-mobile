/**
 * Private on-device copy of each imported PDF, kept so that Smart Repair can render its pages later.
 * It lives in the app sandbox (excluded from backups) and is deleted with its deck.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { PAGE_IMAGE_MAX_SIDE, PAGE_IMAGE_QUALITY } from '../config/aiRepair';
import { isPageImageAvailable, renderJpegPages } from '../../modules/qslice-ocr';
import type { PagePick } from '../repair/pages';
import type { PageImage } from '../repair/client';

const directory = () => new Directory(Paths.document, 'sources');
const sourceFile = (deckId: number) => new File(directory(), `deck-${deckId}.pdf`);

/** Copies the PDF if this build can render it later. */
export async function keepSource(deckId: number, uri: string): Promise<boolean> {
  if (!isPageImageAvailable()) return false;
  directory().create({ idempotent: true, intermediates: true });
  await new File(uri).copy(sourceFile(deckId), { overwrite: true });
  return true;
}

export function hasSource(deckId: number): boolean {
  return isPageImageAvailable() && sourceFile(deckId).exists;
}

export function deleteSource(deckId: number): void {
  try {
    const file = sourceFile(deckId);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('Could not delete the stored PDF:', error);
  }
}

export async function renderSourcePages(deckId: number, picks: PagePick[]): Promise<PageImage[]> {
  const images = await renderJpegPages(sourceFile(deckId).uri, picks.map((pick) => pick.page), PAGE_IMAGE_MAX_SIDE, PAGE_IMAGE_QUALITY);
  return picks.map((pick, i) => ({ kind: pick.kind, image: images[i] ?? '' }));
}
