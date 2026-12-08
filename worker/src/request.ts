/** Validation of the `POST /repair` body: `{ pages: [{ kind, image }] }`, `image` being base64 JPEG. */
export const MAX_PAGES = 6;
/** A ~1300px JPEG at quality 78 is far below this; anything bigger did not come from the app. */
export const MAX_IMAGE_CHARS = 1_500_000;
/** Whole request. Six pages from the app are normally well under it. */
export const MAX_BODY_BYTES = 4.5 * 1024 * 1024;

export interface RepairPage {
  kind: 'questions' | 'answerKey';
  image: string;
}

export type BodyCheck = { ok: true; pages: RepairPage[] } | { ok: false; error: 'INVALID_REQUEST' | 'TOO_MANY_PAGES' };

/** `/9j/` is the base64 form of the JPEG magic bytes. */
const isJpegBase64 = (value: string): boolean => value.startsWith('/9j/') && /^[A-Za-z0-9+/]+={0,2}$/.test(value);

export function checkBody(body: unknown): BodyCheck {
  const pages = typeof body === 'object' && body !== null ? (body as { pages?: unknown }).pages : undefined;
  if (!Array.isArray(pages) || pages.length === 0) return { ok: false, error: 'INVALID_REQUEST' };
  if (pages.length > MAX_PAGES) return { ok: false, error: 'TOO_MANY_PAGES' };

  const checked: RepairPage[] = [];
  for (const page of pages as unknown[]) {
    const { kind, image } = (page ?? {}) as { kind?: unknown; image?: unknown };
    if (kind !== 'questions' && kind !== 'answerKey') return { ok: false, error: 'INVALID_REQUEST' };
    if (typeof image !== 'string' || image.length > MAX_IMAGE_CHARS || !isJpegBase64(image)) {
      return { ok: false, error: 'INVALID_REQUEST' };
    }
    checked.push({ kind, image });
  }
  return { ok: true, pages: checked };
}
