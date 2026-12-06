import type { AttemptAnswer, AttemptStyle, StoredQuestion } from '../storage';

export type QuestionStatus = 'blank' | 'answered' | 'correct' | 'wrong' | 'cancelled';

/**
 * Whether a question's result may be shown. Practice reveals right after answering;
 * exam hides everything until the attempt is finished (or the user reviews).
 */
export function isRevealed(style: AttemptStyle, answered: boolean, showAll: boolean): boolean {
  return showAll || (style === 'practice' && answered);
}

export function questionStatus(question: StoredQuestion, answer: AttemptAnswer | undefined, revealed: boolean): QuestionStatus {
  if (question.isCancelled) return 'cancelled';
  if (!answer) return 'blank';
  if (!revealed || question.correctOption === null) return 'answered';
  return answer.isCorrect ? 'correct' : 'wrong';
}

export function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
