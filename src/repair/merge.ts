/**
 * Merges a repair result into stored questions. Conservative on purpose:
 * - a question the user edited by hand is never touched;
 * - a re-read with fewer options than before is taken as a cut-off read and its content ignored;
 * - questions absent from the result stay as they are;
 * - the answer changes only when the printed key says so.
 */
import type { OptionLabel, ParsedOption } from '../core/parser/types';
import type { StoredQuestion } from '../storage/decks';
import type { RepairPlan, RepairedFields } from '../storage/repairs';
import type { RepairResult, RepairedKeyEntry } from './response';

function answerFor(entry: RepairedKeyEntry | undefined, current: OptionLabel | null, options: ParsedOption[]): OptionLabel | null {
  const has = (label: OptionLabel | null) => label !== null && options.some((option) => option.label === label);
  if (entry && has(entry.answer)) return entry.answer;
  return has(current) ? current : null;
}

function resolve(base: RepairedFields, entry: RepairedKeyEntry | undefined): RepairedFields {
  const isCancelled = entry?.cancelled ? true : entry?.answer ? false : base.isCancelled;
  return { ...base, isCancelled, correctOption: isCancelled ? null : answerFor(entry, base.correctOption, base.options) };
}

const fingerprint = (q: RepairedFields) => JSON.stringify([q.text, q.options, q.correctOption, q.isCancelled]);

export function planRepair(existing: StoredQuestion[], result: RepairResult): RepairPlan {
  const read = new Map(result.questions.map((q) => [q.number, q]));
  const key = new Map(result.answerKey.map((entry) => [entry.number, entry]));
  const known = new Set(existing.map((q) => q.number));
  const plan: RepairPlan = { updates: [], additions: [] };

  for (const current of existing) {
    if (current.edited) continue;
    const next = read.get(current.number);
    const usable = next && next.options.length >= current.options.length ? next : undefined;
    const merged = resolve(
      {
        text: usable?.text ?? current.text,
        options: usable?.options ?? current.options,
        correctOption: current.correctOption,
        isCancelled: current.isCancelled,
      },
      key.get(current.number),
    );
    if (fingerprint(merged) !== fingerprint(current)) plan.updates.push({ id: current.id, ...merged });
  }

  // Questions the on-device reader lost altogether.
  for (const q of result.questions) {
    if (known.has(q.number)) continue;
    const fields = resolve({ text: q.text, options: q.options, correctOption: null, isCancelled: false }, key.get(q.number));
    plan.additions.push({ number: q.number, ...fields });
  }
  return plan;
}
