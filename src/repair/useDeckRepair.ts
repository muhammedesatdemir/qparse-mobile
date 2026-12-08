/** One deck's repair state plus the flow, for the screens that show a single deck. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { dismissRepairSuggestion, getDatabase } from '../storage';
import { readDeckRepair } from './deckStore';
import { NO_REPAIR } from './status';
import type { DeckRepair } from './status';
import { useRepairFlow } from './useRepairFlow';

export function useDeckRepair(deckId: number | undefined, onChanged: () => Promise<void>) {
  const [status, setStatus] = useState<DeckRepair>(NO_REPAIR);

  const refresh = useCallback(async () => {
    if (deckId !== undefined) setStatus(await readDeckRepair(deckId));
  }, [deckId]);

  useFocusEffect(
    useCallback(() => {
      refresh().catch((error: unknown) => console.warn('Smart repair is unavailable:', error));
    }, [refresh]),
  );

  const flow = useRepairFlow(
    useCallback(async () => {
      await onChanged();
      await refresh();
    }, [onChanged, refresh]),
  );

  return {
    status,
    flow,
    /** Present only while a repair can be started, so entry points can key off it. */
    start: status.offer && deckId !== undefined ? () => flow.request(deckId) : undefined,
    revert: () => {
      if (deckId !== undefined) flow.confirmRevert(deckId);
    },
    dismissSuggestion: () => {
      if (deckId === undefined) return;
      setStatus((current) => ({ ...current, suggest: false }));
      void getDatabase()
        .then((db) => dismissRepairSuggestion(db, deckId))
        .catch((error: unknown) => console.warn('Could not remember the closed hint:', error));
    },
  };
}
