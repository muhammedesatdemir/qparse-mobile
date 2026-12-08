/* One test block: its body lines plus the answer key chosen for it become questions with answers. */
import { findCompactKeyStart, parseAnswerKey } from './answerKey';
import type { AnswerKey } from './answerKey';
import type { KeyGroup } from './keyGroups';
import { parseQuestions } from './questionParser';
import type { ParsedQuestion } from './types';

/**
 * Answer priority: footnote update > key table > inline "Doğru cevap" line.
 * Cancelled questions have no answer.
 */
function applyKey(question: ParsedQuestion, key: AnswerKey): ParsedQuestion {
  const { number, options } = question;
  if (key.cancelled.has(number)) {
    return { ...question, correctOption: null, isCancelled: true };
  }

  const updated = key.updated.get(number);
  const fromKey = key.answers.get(number);
  const answer = updated ?? fromKey ?? question.correctOption;
  const warnings = [...question.warnings];
  if (!answer) {
    warnings.push(`Question ${number} has no answer key entry.`);
  } else if (!options.some((option) => option.label === answer)) {
    warnings.push(`Question ${number}: correct option ${answer} is not among the parsed options.`);
  }
  if (!updated && fromKey && question.correctOption && fromKey !== question.correctOption) {
    warnings.push(`Question ${number}: inline answer ${question.correctOption} differs from answer key ${fromKey}.`);
  }
  return { ...question, correctOption: answer ?? null, isUpdated: updated !== undefined, warnings };
}

export interface AssembledBlock {
  title: string | null;
  questions: ParsedQuestion[];
  hasAnswerKey: boolean;
  warnings: string[];
}

export function assembleBlock(bodyLines: string[], group: KeyGroup | undefined): AssembledBlock {
  const warnings: string[] = [];
  // A compact inline key (`1-A-(100001) ...`) may follow the last question without a heading.
  const compactStart = findCompactKeyStart(bodyLines);
  const questionLines = compactStart >= 0 ? bodyLines.slice(0, compactStart) : bodyLines;
  const compactLines = compactStart >= 0 ? bodyLines.slice(compactStart) : [];

  const { questions: parsed, preamble, warnings: numberWarnings } = parseQuestions(questionLines);
  warnings.push(...numberWarnings);
  if (parsed.length === 0) warnings.push('No questions were found.');

  let questions = parsed;
  const hasKeySource = group !== undefined || compactLines.length > 0;
  if (hasKeySource) {
    const { key, warnings: keyWarnings } = parseAnswerKey(group?.regions ?? [], compactLines);
    warnings.push(...keyWarnings);
    questions = parsed.map((question) => applyKey(question, key));

    const known = new Set(parsed.map((question) => question.number));
    const referenced = [...key.answers.keys(), ...key.updated.keys(), ...key.cancelled];
    for (const number of new Set(referenced)) {
      if (!known.has(number)) warnings.push(`Answer key refers to question ${number}, which was not parsed.`);
    }
  }

  const hasAnswerKey = questions.some((question) => question.correctOption !== null);
  if (!hasAnswerKey) {
    warnings.push(
      hasKeySource
        ? 'Answer key found, but no answers could be read.'
        : 'Answer key not found; correct options are unknown.',
    );
  }
  return { title: preamble[0] ?? null, questions, hasAnswerKey, warnings };
}
