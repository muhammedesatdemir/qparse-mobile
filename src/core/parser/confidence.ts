/**
 * Did the on-device read leave traces of shifted or lost text? Evidence only: a clean exam answers `false`.
 * Unreadable text-layer runs are found separately by the quality gate (`findTextDefects`).
 */
import type { ParsedExam } from './types';

/** Parser warnings that mean a question or option was lost or misplaced. */
const DAMAGE_RE = /has \d+ of \d+ options|not among the parsed options|could not be read|was recovered/;
/** With a readable key, an entry missing for a single question points at a misread. */
const NO_ENTRY_RE = /has no answer key entry/;

export function hasReadingDamage(exam: ParsedExam): boolean {
  const warnings = [...exam.warnings, ...exam.questions.flatMap((question) => question.warnings)];
  return warnings.some((warning) => DAMAGE_RE.test(warning) || (exam.metadata.hasAnswerKey && NO_ENTRY_RE.test(warning)));
}
