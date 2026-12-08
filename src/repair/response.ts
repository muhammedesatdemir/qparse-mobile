/** The Worker's success body, re-validated on the device before anything is written. */
import type { OptionLabel, ParsedOption } from '../core/parser/types';

export interface RepairedQuestion {
  number: number;
  text: string;
  options: ParsedOption[];
}

export interface RepairedKeyEntry {
  number: number;
  answer: OptionLabel | null;
  cancelled: boolean;
}

export interface RepairResult {
  questions: RepairedQuestion[];
  answerKey: RepairedKeyEntry[];
}

const LABELS: readonly OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isNumber = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 999;
const isLabel = (value: unknown): value is OptionLabel => LABELS.includes(value as OptionLabel);

/** A question is usable only with a stem and two or more non-empty options labelled A, B, C... in order. */
function readQuestion(value: unknown): RepairedQuestion | null {
  const { number, text, options } = record(value);
  if (!isNumber(number) || typeof text !== 'string' || !text.trim()) return null;
  const read = list(options).map((option, i): ParsedOption | null => {
    const { label, text: body } = record(option);
    return label === LABELS[i] && typeof body === 'string' && body.trim() ? { label: label as OptionLabel, text: body.trim() } : null;
  });
  if (read.length < 2 || read.some((option) => option === null)) return null;
  return { number, text: text.trim(), options: read as ParsedOption[] };
}

function readKeyEntry(value: unknown): RepairedKeyEntry | null {
  const { number, answer, cancelled } = record(value);
  if (!isNumber(number)) return null;
  const entry = { number, answer: isLabel(answer) ? answer : null, cancelled: cancelled === true };
  return entry.answer || entry.cancelled ? entry : null;
}

/** First occurrence of a number wins. */
function unique<T extends { number: number }>(items: (T | null)[]): T[] {
  const seen = new Map<number, T>();
  for (const item of items) if (item && !seen.has(item.number)) seen.set(item.number, item);
  return [...seen.values()];
}

/** `null` when the body holds nothing usable. Unusable entries are dropped one by one. */
export function parseRepairResult(body: unknown): RepairResult | null {
  const result = {
    questions: unique(list(record(body).questions).map(readQuestion)),
    answerKey: unique(list(record(body).answerKey).map(readKeyEntry)),
  };
  return result.questions.length > 0 || result.answerKey.length > 0 ? result : null;
}
