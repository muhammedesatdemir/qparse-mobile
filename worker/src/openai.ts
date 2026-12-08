import type { RepairPage } from './request';
import { INSTRUCTIONS, REPAIR_SCHEMA } from './schema';

export const MODEL = 'gpt-6-luna';
const ENDPOINT = 'https://api.openai.com/v1/responses';
/**
 * Upper bound of the bill for one request. A transcription is long: dozens of questions need several thousand
 * tokens, and a cut-off answer is useless, so the cap leaves room for six dense pages.
 */
export const MAX_OUTPUT_TOKENS = 16_000;
/** The whole upstream call, body included. */
export const UPSTREAM_TIMEOUT_MS = 45_000;

/** Responses API request. `store: false` keeps OpenAI from saving it as retrievable application state. */
export function buildOpenAiRequest(pages: RepairPage[]) {
  const content = pages.flatMap((page, i) => [
    { type: 'input_text', text: `Page ${i + 1}: ${page.kind === 'answerKey' ? 'answer key page' : 'question page'}` },
    { type: 'input_image', image_url: `data:image/jpeg;base64,${page.image}`, detail: 'high' },
  ]);
  return {
    model: MODEL,
    store: false,
    // Plain transcription: no reasoning tokens, so the answer arrives within the timeout.
    reasoning: { effort: 'none' },
    max_output_tokens: MAX_OUTPUT_TOKENS,
    instructions: INSTRUCTIONS,
    input: [{ role: 'user', content }],
    text: { format: { type: 'json_schema', name: 'qslice_repair', strict: true, schema: REPAIR_SCHEMA } },
  };
}

interface ResponsesBody {
  status?: string;
  output?: { type?: string; content?: { type?: string; text?: string }[] }[];
}

/** The JSON object the model returned, or `null` for refusals, truncated or malformed output. */
export function readOutput(body: unknown): { questions: unknown[]; answerKey: unknown[] } | null {
  const { status, output } = (body ?? {}) as ResponsesBody;
  if (status !== 'completed' || !Array.isArray(output)) return null;
  const text = output
    .filter((item) => item.type === 'message')
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === 'output_text')
    .map((part) => part.text ?? '')
    .join('');
  try {
    const parsed = JSON.parse(text) as { questions?: unknown; answerKey?: unknown };
    if (!Array.isArray(parsed.questions) || !Array.isArray(parsed.answerKey)) return null;
    return { questions: parsed.questions, answerKey: parsed.answerKey };
  } catch {
    return null;
  }
}

export function callOpenAi(apiKey: string, pages: RepairPage[], fetchImpl: typeof fetch, signal: AbortSignal): Promise<Response> {
  return fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildOpenAiRequest(pages)),
    signal,
  });
}
