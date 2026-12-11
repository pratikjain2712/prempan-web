/*
 * Carton journey beats, shared by the page (copy, stepper) and the lazily
 * loaded JourneyScene. Plain data, no three.js import.
 *
 * Six 3D stages over section progress 0..1. The copy has five steps: picking
 * and packing share one ("From order to fulfilment").
 */
export type StageId = 'receive' | 'scan' | 'store' | 'pick' | 'pack' | 'dispatch';

export const STAGES: { id: StageId; from: number; to: number }[] = [
  { id: 'receive', from: 0.0, to: 0.17 },
  { id: 'scan', from: 0.17, to: 0.33 },
  { id: 'store', from: 0.33, to: 0.5 },
  { id: 'pick', from: 0.5, to: 0.64 },
  { id: 'pack', from: 0.64, to: 0.82 },
  { id: 'dispatch', from: 0.82, to: 1.0 },
];

/** Copy step index (0..4) for each stage. */
export const STEP_OF_STAGE: Record<StageId, number> = { receive: 0, scan: 1, store: 2, pick: 3, pack: 3, dispatch: 4 };

/** Where each copy step starts, as section progress. */
export const STEP_START = [0.0, 0.17, 0.33, 0.5, 0.82];

export function stageAt(p: number) {
  for (let i = STAGES.length - 1; i >= 0; i--) if (p >= STAGES[i].from) return i;
  return 0;
}

export function stepAt(p: number) {
  return STEP_OF_STAGE[STAGES[stageAt(p)].id];
}
