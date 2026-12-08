import type { RepairFlow } from '../repair/useRepairFlow';
import { AdWaitModal } from './AdWaitModal';
import { RepairConfirmSheet } from './RepairConfirmSheet';
import { RepairProgressModal } from './RepairProgressModal';

/** The modals of a repair flow. Render once per screen. */
export function RepairFlowHost({ flow }: { flow: RepairFlow }) {
  return (
    <>
      <RepairConfirmSheet pending={flow.pending} onConfirm={flow.confirm} onCancel={flow.cancel} />
      <AdWaitModal visible={flow.adLoading} onCancel={flow.cancelAd} />
      <RepairProgressModal stage={flow.stage} />
    </>
  );
}
