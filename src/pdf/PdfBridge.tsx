import { useCallback, useRef, useState } from 'react';
import type { ComponentRef, ReactElement } from 'react';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';
import type { RawPage } from '../core/parser/types';
import { PdfExtractionError, toRawPages } from './adapter';
import type { PdfErrorCode, PdfJsPage } from './adapter';
import { base64ByteLength } from './base64';
import { buildBridgeHtml } from './bridgeHtml';

/** Base64 characters per injected chunk; a multiple of 4 so every chunk decodes on its own. */
const CHUNK_CHARS = 256 * 1024;
const TIMEOUT_MS = 120_000;

type BridgeMessage =
  | { type: 'ready' }
  | { type: 'page'; page: PdfJsPage }
  | { type: 'done'; pageCount: number }
  | { type: 'error'; code: PdfErrorCode; message: string };

interface Job {
  base64: string;
  resolve: (pages: RawPage[]) => void;
  reject: (error: Error) => void;
}

let cachedHtml: string | null = null;
const getHtml = (): string => (cachedHtml ??= buildBridgeHtml());

/**
 * Offline PDF text extraction. Render `bridge` somewhere in the screen, then call `extract(base64)`.
 * The hidden WebView exists only while a job runs and is unmounted afterwards.
 */
export function usePdfExtractor(): {
  extract: (base64: string) => Promise<RawPage[]>;
  bridge: ReactElement | null;
} {
  const [active, setActive] = useState(false);
  const job = useRef<Job | null>(null);
  const pages = useRef<PdfJsPage[]>([]);
  const webView = useRef<ComponentRef<typeof WebView>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((outcome: () => RawPage[]) => {
    const current = job.current;
    if (!current) return;
    job.current = null;
    if (timer.current) clearTimeout(timer.current);
    setActive(false);
    try {
      current.resolve(outcome());
    } catch (error) {
      current.reject(error instanceof Error ? error : new Error(String(error)));
    } finally {
      pages.current = [];
    }
  }, []);

  const fail = useCallback(
    (code: PdfErrorCode, message: string) =>
      finish(() => {
        throw new PdfExtractionError(code, message);
      }),
    [finish],
  );

  const extract = useCallback(
    (base64: string) =>
      new Promise<RawPage[]>((resolve, reject) => {
        if (job.current) {
          reject(new Error('Another PDF is already being read.'));
          return;
        }
        job.current = { base64, resolve, reject };
        pages.current = [];
        timer.current = setTimeout(() => fail('timeout', 'Reading the PDF took too long.'), TIMEOUT_MS);
        setActive(true);
      }),
    [fail],
  );

  const sendPdf = useCallback(() => {
    const view = webView.current;
    const current = job.current;
    if (!view || !current) return;
    const total = Math.ceil(current.base64.length / CHUNK_CHARS);
    const bytes = base64ByteLength(current.base64);
    for (let i = 0; i < total; i++) {
      const chunk = current.base64.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS);
      view.injectJavaScript(`window.qslice.chunk(${i},${total},${bytes},"${chunk}");true;`);
    }
  }, []);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let message: BridgeMessage;
      try {
        message = JSON.parse(event.nativeEvent.data) as BridgeMessage;
      } catch {
        return;
      }
      switch (message.type) {
        case 'ready':
          sendPdf();
          break;
        case 'page':
          pages.current.push(message.page);
          break;
        case 'done':
          finish(() => toRawPages(pages.current));
          break;
        case 'error':
          fail(message.code, message.message);
          break;
      }
    },
    [fail, finish, sendPdf],
  );

  const bridge = active ? (
    <WebView
      ref={webView}
      source={{ html: getHtml() }}
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
      pointerEvents="none"
      // Hardening: only our own inline page may load; nothing can navigate away or read files.
      originWhitelist={['about:*']}
      onShouldStartLoadWithRequest={(request) => request.url.startsWith('about:')}
      javaScriptEnabled
      domStorageEnabled={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      setSupportMultipleWindows={false}
      mixedContentMode="never"
      cacheEnabled={false}
      incognito
      onMessage={onMessage}
      onError={(event) => fail('unknown', event.nativeEvent.description)}
      onContentProcessDidTerminate={() => fail('unknown', 'The PDF reader process was terminated.')}
      onRenderProcessGone={() => fail('unknown', 'The PDF reader process was terminated.')}
    />
  ) : null;

  return { extract, bridge };
}
