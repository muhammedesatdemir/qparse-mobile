import { requireOptionalNativeModule } from 'expo';
import type { OcrPageResult, OcrProgress } from './src/QsliceOcr.types';

export type { OcrErrorCode, OcrLine, OcrPageResult, OcrProgress } from './src/QsliceOcr.types';

interface NativeOcr {
  isAvailable(): boolean;
  getPageCount(uri: string): Promise<number>;
  recognizePages(uri: string, startPage: number, endPage: number): Promise<OcrPageResult[]>;
  /** Missing in builds made before Smart Repair. */
  renderJpegPages?(uri: string, pages: number[], maxSide: number, quality: number): Promise<string[]>;
  addListener(event: 'onOcrProgress', listener: (progress: OcrProgress) => void): { remove: () => void };
}

/** `null` on iOS, web and Expo Go, where the native module does not exist. Never throws. */
const native = requireOptionalNativeModule<NativeOcr>('QsliceOcr');

export function isOcrAvailable(): boolean {
  try {
    return native?.isAvailable() === true;
  } catch {
    return false;
  }
}

function requireNative(): NativeOcr {
  if (!native) throw new Error('On-device OCR is not available in this build.');
  return native;
}

export function getPageCount(uri: string): Promise<number> {
  return requireNative().getPageCount(uri);
}

/** Scans pages `startPage`..`endPage` (1-based, inclusive). */
export async function recognizePages(
  uri: string,
  startPage: number,
  endPage: number,
  onProgress?: (progress: OcrProgress) => void,
): Promise<OcrPageResult[]> {
  const module = requireNative();
  const subscription = onProgress ? module.addListener('onOcrProgress', onProgress) : null;
  try {
    return await module.recognizePages(uri, startPage, endPage);
  } finally {
    subscription?.remove();
  }
}

export function isPageImageAvailable(): boolean {
  return isOcrAvailable() && typeof native?.renderJpegPages === 'function';
}

/** Renders the given 1-based pages as base64 JPEGs, long side `maxSide` pixels. */
export function renderJpegPages(uri: string, pages: number[], maxSide: number, quality: number): Promise<string[]> {
  const module = requireNative();
  if (!module.renderJpegPages) throw new Error('Page rendering is not available in this build.');
  return module.renderJpegPages(uri, pages, maxSide, quality);
}
