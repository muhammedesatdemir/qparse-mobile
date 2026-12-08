/** Storage side of a repair: reading what a deck offers and writing a result. */
import { isWorkerConfigured } from '../config/aiRepair';
import { hasSource } from '../pdf/sourceStore';
import { applyRepair, getDatabase, getDeckSource, getDeckWithQuestions, getRepairAccess, hasRepairBackup } from '../storage';
import { planRepair } from './merge';
import type { RepairResult } from './response';
import { describeDeckRepair } from './status';
import type { DeckRepair } from './status';

export async function readDeckRepair(deckId: number): Promise<DeckRepair> {
  const db = await getDatabase();
  return describeDeckRepair({
    source: await getDeckSource(db, deckId),
    available: isWorkerConfigured() && hasSource(deckId),
    access: await getRepairAccess(db),
    canRevert: await hasRepairBackup(db, deckId),
  });
}

/** Writes the result of a turn over `pages`. Returns the number of questions changed or added. */
export async function applyResult(deckId: number, result: RepairResult, pages: number[]): Promise<number> {
  const db = await getDatabase();
  const loaded = await getDeckWithQuestions(db, deckId);
  if (!loaded) throw new Error('This deck no longer exists.');
  const plan = planRepair(loaded.questions, result);
  await applyRepair(db, deckId, plan, pages);
  return plan.updates.length + plan.additions.length;
}
