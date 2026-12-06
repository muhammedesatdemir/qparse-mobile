import type { Translate } from './index';

/**
 * User-facing text for an unexpected error. Raw messages are English developer text, so release builds
 * show only the translated generic message; debug builds append the detail.
 */
export function unexpectedErrorMessage(error: unknown, t: Translate): string {
  const detail = error instanceof Error ? error.message : String(error);
  return __DEV__ ? `${t('unknownError')}\n\n[dev] ${detail}` : t('unknownError');
}
