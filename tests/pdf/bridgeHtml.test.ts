import { describe, expect, it } from 'vitest';
import { BRIDGE_SCRIPT, buildBridgeHtml } from '../../src/pdf/bridgeHtml';

describe('bridge page', () => {
  const html = buildBridgeHtml();
  // Markup outside the inline script bodies (pdf.js itself legitimately contains URL strings).
  const markup = html.replace(/<script>[\s\S]*?<\/script>/g, '<script></script>');

  it('is fully self-contained: no external resources of any kind', () => {
    expect(markup).not.toMatch(/https?:|\/\/|\bsrc\s*=|\bhref\s*=|<link|<iframe|<img/i);
    expect(markup.match(/<script>/g)).toHaveLength(3);
    expect(BRIDGE_SCRIPT).not.toMatch(/https?:|importScripts|new Worker|fetch\(|XMLHttpRequest/);
  });

  it('locks the page down with a restrictive CSP', () => {
    expect(markup).toContain("default-src 'none'; script-src 'unsafe-inline'");
  });

  it('embeds pdf.js and its worker, which self-registers on the main thread', () => {
    expect(html).toContain('globalThis.__pdfjsLib={getDocument:');
    expect(html).toContain('globalThis.pdfjsWorker=');
    expect(html).not.toContain('import.meta');
  });
});
