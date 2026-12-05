import { KEY_HEADING_RE, parseAnswerKey } from './answerKey';
import type { AnswerKey } from './answerKey';
import { splitColumns } from './columns';
import { filterPageItems } from './filters';
import { buildLines } from './lines';
import { parseQuestions } from './questionParser';
import type { ParsedExam, ParsedQuestion, RawPage, RawTextItem } from './types';

export * from './types';

function applyKey(question: ParsedQuestion, key: AnswerKey): ParsedQuestion {
  const { number, options } = question;
  if (key.cancelled.has(number)) {
    return { ...question, correctOption: null, isCancelled: true };
  }

  const updated = key.updated.get(number);
  const answer = updated ?? key.answers.get(number) ?? null;
  const warnings = [...question.warnings];
  if (!answer) {
    warnings.push(`Question ${number} has no answer key entry.`);
  } else if (!options.some((option) => option.label === answer)) {
    warnings.push(`Question ${number}: correct option ${answer} is not among the parsed options.`);
  }
  return { ...question, correctOption: answer, isUpdated: updated !== undefined, warnings };
}

/** Never throws on bad layout; problems are reported through `warnings`. */
export function parseExam(pages: RawPage[]): ParsedExam {
  const warnings: string[] = [];
  const bodyLines: string[] = [];
  const keyRegions: RawTextItem[][] = [];
  let inKeySection = false;

  for (const page of pages) {
    const items = filterPageItems(page);
    let body = items;

    if (inKeySection) {
      body = [];
      keyRegions.push(items);
    } else {
      const heading = items.find((item) => KEY_HEADING_RE.test(item.str));
      if (heading) {
        inKeySection = true;
        body = items.filter((item) => item.y > heading.y);
        keyRegions.push(items.filter((item) => item.y <= heading.y));
      }
    }
    for (const group of splitColumns(body, page.width)) bodyLines.push(...buildLines(group));
  }

  const { questions: parsed, preamble } = parseQuestions(bodyLines);
  if (parsed.length === 0) warnings.push('No questions were found.');

  let questions = parsed;
  let hasAnswerKey = false;
  if (keyRegions.length === 0) {
    warnings.push('Answer key not found; correct options are unknown.');
  } else {
    const { key, warnings: keyWarnings } = parseAnswerKey(keyRegions);
    warnings.push(...keyWarnings);
    hasAnswerKey = key.answers.size > 0;
    if (!hasAnswerKey) warnings.push('Answer key heading found, but no answers could be read.');

    questions = parsed.map((question) => applyKey(question, key));
    const known = new Set(parsed.map((question) => question.number));
    const referenced = [...key.answers.keys(), ...key.updated.keys(), ...key.cancelled];
    for (const number of new Set(referenced)) {
      if (!known.has(number)) warnings.push(`Answer key refers to question ${number}, which was not parsed.`);
    }
  }

  return {
    title: preamble[0] ?? null,
    questions,
    metadata: { pageCount: pages.length, questionCount: questions.length, hasAnswerKey },
    warnings,
  };
}
