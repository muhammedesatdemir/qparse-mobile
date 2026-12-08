/**
 * The repair a screen can start from any entry point: confirm sheet, ad, progress, outcome dialog and revert.
 * Render `<RepairFlowHost flow={flow} />` once on the screen.
 */
import { useCallback, useRef, useState } from 'react';
import { useDialog } from '../components/AppDialog';
import { useI18n } from '../i18n/LocaleProvider';
import { unexpectedErrorMessage } from '../i18n/errorMessage';
import { renderSourcePages } from '../pdf/sourceStore';
import { getDatabase, getRepairAccess, revertRepair, setRepairAccess } from '../storage';
import { localDay } from './access';
import type { RepairOffer } from './access';
import { showRewardedAd } from './ads';
import { requestRepair } from './client';
import { applyResult, readDeckRepair } from './deckStore';
import { singleFlight } from './lock';
import { isOnline } from './online';
import type { RepairScope } from './pages';
import { runSmartRepair } from './run';
import type { RepairStage } from './run';

export interface PendingRepair {
  deckId: number;
  offer: RepairOffer;
  scope: RepairScope;
}

export function useRepairFlow(onChanged: () => Promise<void>) {
  const { t } = useI18n();
  const dialog = useDialog();
  const [pending, setPending] = useState<PendingRepair | null>(null);
  const [stage, setStage] = useState<RepairStage | null>(null);
  const [adLoading, setAdLoading] = useState(false);
  const adAbort = useRef<AbortController | null>(null);

  const report = useCallback(
    (error: unknown) => dialog.error(t('repairFailedTitle'), unexpectedErrorMessage(error, t)),
    [dialog, t],
  );

  /** Opens the confirm sheet. Nothing is sent and no ad is requested before the user confirms. */
  const request = useCallback(
    (deckId: number) => {
      readDeckRepair(deckId)
        .then(({ offer, scope }) => {
          if (offer && scope) setPending({ deckId, offer, scope });
        })
        .catch(report);
    },
    [report],
  );

  const confirmRevert = useCallback(
    (deckId: number) => {
      const revert = () =>
        singleFlight(async () => {
          await revertRepair(await getDatabase(), deckId);
          await onChanged();
        });
      dialog.show({
        kind: 'warning',
        title: t('repairRevert'),
        message: t('repairRevertConfirm'),
        actions: [
          { label: t('cancel'), tone: 'secondary' },
          { label: t('repairRevert'), tone: 'primary', onPress: () => void revert().catch(report) },
        ],
      });
    },
    [dialog, t, onChanged, report],
  );

  const showDone = (deckId: number, scope: RepairScope, changed: number) => {
    const lines = [t(changed > 0 ? 'repairDone' : 'repairNoChange')];
    if (scope.nextPages > 0) lines.push(t('repairNext', { remaining: scope.nextPages }));
    if (scope.uncoveredPages > 0) lines.push(t('repairDoneUncovered', { remaining: scope.uncoveredPages }));
    else if (scope.nextPages === 0) lines.push(t('repairDoneEdit'));
    dialog.show({
      kind: scope.uncoveredPages > 0 ? 'warning' : 'info',
      title: t('repairTitle'),
      message: lines.join('\n\n'),
      actions:
        changed > 0
          ? [
              { label: t('repairRevert'), tone: 'secondary', onPress: () => confirmRevert(deckId) },
              { label: t('ok'), tone: 'primary' },
            ]
          : undefined,
    });
  };

  const run = async (deckId: number) => {
    // Read again inside the lock: pages repaired in the meantime must not be sent, or cost an ad, again.
    const { offer, scope } = await readDeckRepair(deckId);
    if (!offer || !scope) return;
    const db = await getDatabase();
    const controller = new AbortController();
    adAbort.current = controller;
    const outcome = await runSmartRepair({
      today: localDay(new Date()),
      readAccess: () => getRepairAccess(db),
      writeAccess: (state) => setRepairAccess(db, state),
      showAd: () => {
        setAdLoading(true);
        return showRewardedAd({ signal: controller.signal, onShowing: () => setAdLoading(false) });
      },
      signal: controller.signal,
      isOnline: () => isOnline(),
      renderPages: () => renderSourcePages(deckId, scope.picks),
      request: (pages) => requestRepair(pages),
      apply: (result) => applyResult(deckId, result, scope.questionPages),
      onStage: (next) => {
        setAdLoading(false);
        setStage(next);
      },
    });
    setAdLoading(false);
    setStage(null);
    if (outcome.status === 'cancelled') return;
    await onChanged();

    if (outcome.status === 'done') {
      showDone(deckId, scope, outcome.changed);
    } else if (outcome.status === 'offline') {
      dialog.show({ kind: 'warning', title: t('repairOfflineTitle'), message: t('repairOfflineBody') });
    } else if (outcome.status === 'busy') {
      dialog.show({ kind: 'warning', title: t('repairBusyTitle'), message: t('repairBusyBody') });
    } else if (outcome.status === 'failed') {
      dialog.show({ kind: 'warning', title: t('repairFailedTitle'), message: t('repairFailedBody') });
    } else if (outcome.status === 'no-ad') {
      dialog.show({ kind: 'info', title: t('repairNoAdTitle'), message: t('repairNoAdBody') });
    }
  };

  const confirm = () => {
    const deckId = pending?.deckId;
    setPending(null);
    if (deckId === undefined) return;
    void singleFlight(async () => {
      try {
        await run(deckId);
      } catch (error) {
        report(error);
      } finally {
        setAdLoading(false);
        setStage(null);
      }
    });
  };

  const cancelAd = () => {
    adAbort.current?.abort();
    setAdLoading(false);
  };

  return { pending, stage, adLoading, cancelAd, request, confirm, cancel: () => setPending(null), confirmRevert };
}

export type RepairFlow = ReturnType<typeof useRepairFlow>;
