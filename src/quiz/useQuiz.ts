import { useCallback, useEffect, useState } from 'react';
import type { OptionLabel } from '../core/parser/types';
import {
  finishAttempt,
  getAttempt,
  getAttemptAnswers,
  getAttemptSummary,
  getDatabase,
  getDeckWithQuestions,
  recordAnswer,
} from '../storage';
import type { Attempt, AttemptAnswer, AttemptSummary, Deck, StoredQuestion } from '../storage';

export interface QuizData {
  attempt: Attempt;
  deck: Deck;
  questions: StoredQuestion[];
  answers: Map<number, AttemptAnswer>;
  summary: AttemptSummary;
}

/** Loads one attempt with its deck, answers and score, and exposes the mutations the quiz needs. */
export function useQuiz(attemptId: number) {
  const [data, setData] = useState<QuizData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const db = await getDatabase();
    const attempt = await getAttempt(db, attemptId);
    if (!attempt) throw new Error('This attempt no longer exists.');
    const loaded = await getDeckWithQuestions(db, attempt.deckId);
    if (!loaded) throw new Error('This deck no longer exists.');
    const answers = await getAttemptAnswers(db, attemptId);
    const summary = await getAttemptSummary(db, attemptId);
    setData({ attempt, deck: loaded.deck, questions: loaded.questions, answers: new Map(answers.map((a) => [a.questionId, a])), summary });
  }, [attemptId]);

  useEffect(() => {
    reload().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the attempt.'));
  }, [reload]);

  const answer = useCallback(
    async (questionId: number, option: OptionLabel) => {
      await recordAnswer(await getDatabase(), attemptId, questionId, option);
      await reload();
    },
    [attemptId, reload],
  );

  const finish = useCallback(async () => {
    await finishAttempt(await getDatabase(), attemptId);
    await reload();
  }, [attemptId, reload]);

  return { data, error, reload, answer, finish };
}
