import { requireOptionalNativeModule } from 'expo';
import type { OcrPageResult, OcrProgress } from './src/QsliceOcr.types';

export type { OcrErrorCode, OcrLine, OcrPageResult, OcrProgress } from './src/QsliceOcr.types';

interface NativeOcr {
  isAvailable(): boolean;
  getPageCount(uri: string): Promise<number>;
  recognizePages(uri: string, startPage: number, endPage: number): Promise<OcrPageResult[]>;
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
