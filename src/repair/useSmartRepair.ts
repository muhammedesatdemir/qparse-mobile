/** Connects the repair rules to the device: storage, page rendering, ads, the Worker and dialogs. */
import { useCallback, useEffect, useState } from 'react';
import { useDialog } from '../components/AppDialog';
import { isWorkerConfigured } from '../config/aiRepair';
import { useI18n } from '../i18n/LocaleProvider';
import { unexpectedErrorMessage } from '../i18n/errorMessage';
import { hasSource, renderSourcePages } from '../pdf/sourceStore';
import { getDatabase, getDeckSource, getDeckWithQuestions, getRepairAccess, hasRepairBackup, applyRepair, revertRepair, setRepairAccess } from '../storage';
import { localDay, offerFor } from './access';
import type { RepairOffer } from './access';
import { showRewardedAd } from './ads';
import { requestRepair } from './client';
import { singleFlight } from './lock';
import { planRepair } from './merge';
import { pickRepairPages } from './pages';
import type { PagePick } from './pages';
import type { RepairResult } from './response';
import { runSmartRepair } from './run';
import type { RepairStage } from './run';

interface Availability {
  /** `null` when this deck cannot be repaired (no stored PDF, unsupported build or no Worker). */
  offer: RepairOffer | null;
  picks: PagePick[];
  truncated: boolean;
  canRevert: boolean;
}

async function readAvailability(deckId: number): Promise<Availability> {
  const db = await getDatabase();
  const canRevert = await hasRepairBackup(db, deckId);
  const source = isWorkerConfigured() && hasSource(deckId) ? await getDeckSource(db, deckId) : null;
  if (!source) return { offer: null, picks: [], truncated: false, canRevert };
  return { offer: offerFor(await getRepairAccess(db)), ...pickRepairPages(source), canRevert };
}

async function applyResult(deckId: number, result: RepairResult): Promise<number> {
  const db = await getDatabase();
  const loaded = await getDeckWithQuestions(db, deckId);
  if (!loaded) throw new Error('This deck no longer exists.');
  const plan = planRepair(loaded.questions, result);
  const changed = plan.updates.length + plan.additions.length;
  // An empty plan must not replace the backup of an earlier repair.
  if (changed > 0) await applyRepair(db, deckId, plan);
  return changed;
}

export function useSmartRepair(deckId: number, onChanged: () => Promise<void>) {
  const { t } = useI18n();
  const dialog = useDialog();
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [stage, setStage] = useState<RepairStage | null>(null);
  const [running, setRunning] = useState(false);

  const refresh = useCallback(async () => setAvailability(await readAvailability(deckId)), [deckId]);

  useEffect(() => {
    refresh().catch((error: unknown) => console.warn('Smart repair is unavailable:', error));
  }, [refresh]);

  const report = useCallback(
    (error: unknown) => dialog.error(t('repairFailedTitle'), unexpectedErrorMessage(error, t)),
    [dialog, t],
  );

  const revertNow = useCallback(async () => {
    await singleFlight(async () => {
      await revertRepair(await getDatabase(), deckId);
      await onChanged();
      await refresh();
    });
  }, [deckId, onChanged, refresh]);

  const confirmRevert = useCallback(
    () =>
      dialog.show({
        kind: 'warning',
        title: t('repairRevert'),
        message: t('repairRevertConfirm'),
        actions: [
          { label: t('cancel'), tone: 'secondary' },
          { label: t('repairRevert'), tone: 'primary', onPress: () => void revertNow().catch(report) },
        ],
      }),
    [dialog, t, revertNow, report],
  );

  const run = async (picks: PagePick[]) => {
    const db = await getDatabase();
    const outcome = await runSmartRepair({
      today: localDay(new Date()),
      readAccess: () => getRepairAccess(db),
      writeAccess: (state) => setRepairAccess(db, state),
      showAd: showRewardedAd,
      renderPages: () => renderSourcePages(deckId, picks),
      request: (pages) => requestRepair(pages),
      apply: (result) => applyResult(deckId, result),
      onStage: setStage,
    });
    setStage(null);
    await onChanged();
    await refresh();

    if (outcome.status === 'done') {
      dialog.show({
        kind: 'info',
        title: t('repairDoneTitle'),
        message: t(outcome.changed > 0 ? 'repairDone' : 'repairNoChange'),
        actions:
          outcome.changed > 0
            ? [
                { label: t('repairRevert'), tone: 'secondary', onPress: () => void revertNow().catch(report) },
                { label: t('ok'), tone: 'primary' },
              ]
            : undefined,
      });
    } else if (outcome.status === 'busy') {
      dialog.show({ kind: 'warning', title: t('repairBusyTitle'), message: t('repairBusyBody') });
    } else if (outcome.status === 'failed') {
      dialog.show({ kind: 'warning', title: t('repairFailedTitle'), message: t('repairFailedBody') });
    } else if (outcome.status === 'no-ad') {
      dialog.show({ kind: 'info', title: t('repairNoAdTitle'), message: t('repairNoAdBody') });
    }
  };

  const start = () => {
    const picks = availability?.picks ?? [];
    if (picks.length === 0) return;
    void singleFlight(async () => {
      setRunning(true);
      try {
        await run(picks);
      } catch (error) {
        report(error);
      } finally {
        setRunning(false);
        setStage(null);
      }
    });
  };

  return { availability, stage, running, start, confirmRevert };
}

export type SmartRepair = ReturnType<typeof useSmartRepair>;
