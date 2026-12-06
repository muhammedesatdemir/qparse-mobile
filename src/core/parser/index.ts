import { KEY_HEADING_RE, findCompactKeyStart, looksLikeKeyGrid, parseAnswerKey } from './answerKey';
import type { AnswerKey } from './answerKey';
import { splitColumns } from './columns';
import { filterPageItems } from './filters';
import { buildLines } from './lines';
import { parseQuestions } from './questionParser';
import type { ParsedExam, ParsedQuestion, RawPage, RawTextItem } from './types';

export * from './types';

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
      } else if (looksLikeKeyGrid(items)) {
        // OCR may miss the heading; a page that is mostly bare numbers and letters is still the key.
        inKeySection = true;
        body = [];
        keyRegions.push(items);
      }
    }
    for (const group of splitColumns(body, page.width, page.height)) bodyLines.push(...buildLines(group));
  }

  // A compact inline key (`1-A-(100001) ...`) may follow the last question without a heading.
  const compactStart = findCompactKeyStart(bodyLines);
  const questionLines = compactStart >= 0 ? bodyLines.slice(0, compactStart) : bodyLines;
  const compactLines = compactStart >= 0 ? bodyLines.slice(compactStart) : [];

  const { questions: parsed, preamble } = parseQuestions(questionLines);
  if (parsed.length === 0) warnings.push('No questions were found.');

  let questions = parsed;
  const hasKeySource = keyRegions.length > 0 || compactLines.length > 0;
  if (hasKeySource) {
    const { key, warnings: keyWarnings } = parseAnswerKey(keyRegions, compactLines);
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

  return {
    title: preamble[0] ?? null,
    questions,
    metadata: { pageCount: pages.length, questionCount: questions.length, hasAnswerKey },
    warnings,
  };
}
