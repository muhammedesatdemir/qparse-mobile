import type { RepairFlow } from '../repair/useRepairFlow';
import { RepairConfirmSheet } from './RepairConfirmSheet';
import { RepairProgressModal } from './RepairProgressModal';

/** The two modals of a repair flow. Render once per screen. */
export function RepairFlowHost({ flow }: { flow: RepairFlow }) {
  return (
    <>
      <RepairConfirmSheet pending={flow.pending} onConfirm={flow.confirm} onCancel={flow.cancel} />
      <RepairProgressModal stage={flow.stage} />
    </>
  );
}
