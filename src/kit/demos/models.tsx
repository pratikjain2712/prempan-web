/**
 * Kit demos for the business-model vignettes: the whole BusinessModelsScene
 * (sized like the homepage's view) with a model selector, plus the two new
 * quick-commerce objects on their own.
 *
 * Test hooks: ?model=N picks the first model (?phase=v its band phase);
 * window.__setModel(n) changes it (as the page's tabs do);
 * window.__setPhase(v) sets the band phase 0..1 (as the page's scroll does); window.__bmDebug.forceK = 0..1 holds a glide in
 * progress at that point (null to let it run).
 */
import * as THREE from 'three';
import { useRef, useSyncExternalStore } from 'react';
import type { Demo } from '../KitApp';
import { ASSETS, type AssetId, type AssetSpec, type CameraName } from '../../three/core';
import { useScrub } from '../../three/core/SceneContext';
import BusinessModelsScene from '../../three/scenes/BusinessModelsScene';
import { MODELS_CAMERA } from '../../three/scenes/models/camera';
import { MODELS_DEBUG } from '../../three/scenes/models/transition';
import { PickShelf, PickTote, setShelfHighlight } from '../../three/objects/PickShelf';
import { DeliveryBag, poseDeliveryBag } from '../../three/objects/DeliveryBag';

const NAMES = ['B2B fulfilment', 'Ecommerce fulfilment', 'Quick commerce', 'C&F and distribution'];

let current = Math.max(0, Math.min(3, Number(new URLSearchParams(location.search).get('model') ?? 0) || 0));
const listeners = new Set<() => void>();
function setModel(n: number) {
  current = Math.max(0, Math.min(3, Math.round(n)));
  listeners.forEach((l) => l());
}
/** The page's band phase (progress through the current model's band). */
const phase = { current: Math.max(0, Math.min(1, Number(new URLSearchParams(location.search).get('phase') ?? 1))) };
const phaseListeners = new Set<() => void>();
function setPhase(v: number) {
  phase.current = Math.max(0, Math.min(1, Number(v) || 0));
  phaseListeners.forEach((l) => l());
}
const usePhase = () => useSyncExternalStore((l) => (phaseListeners.add(l), () => phaseListeners.delete(l)), () => phase.current);
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const useModel = () => useSyncExternalStore(subscribe, () => current);

declare global {
  interface Window {
    __setModel?: (n: number) => void;
    __setPhase?: (v: number) => void;
    __bmDebug?: typeof MODELS_DEBUG;
  }
}
window.__setModel = setModel;
window.__setPhase = setPhase;
window.__bmDebug = MODELS_DEBUG;

function ModelsScene() {
  return <BusinessModelsScene model={useModel()} phase={phase} />;
}

function ModelsControl() {
  const m = useModel();
  const p = usePhase();
  return (
    <div className="kit-models">
      <div role="tablist" aria-label="Business model">
        {NAMES.map((n, i) => (
          <button key={n} type="button" role="tab" aria-selected={i === m} onClick={() => setModel(i)}>
            {n}
          </button>
        ))}
      </div>
      <label>
        Band phase {p.toFixed(2)}
        <input type="range" min={0} max={1} step={0.005} value={p} onChange={(e) => setPhase(Number(e.target.value))} />
      </label>
    </div>
  );
}

const ID = 'models' as AssetId;
(ASSETS as Record<string, AssetSpec>)[ID] ??= {
  label: 'Business models scene',
  size: [10, 6, 8],
  glb: null,
  parts: ['b2b', 'ecommerce', 'quick commerce', 'c&f'],
};

/** The lit location walks along the shelf. */
function ShelfScene() {
  const g = useRef<THREE.Group>(null);
  useScrub((p) => setShelfHighlight(g.current, Math.min(11, Math.floor(p * 12))));
  return (
    <group rotation-y={-0.35}>
      <PickShelf ref={g} position={[-0.2, 0, -0.3]} />
      <PickTote position={[0.75, 0, 0.55]} rotation-y={0.3} />
    </group>
  );
}

function BagScene() {
  const g = useRef<THREE.Group>(null);
  useScrub((p) => {
    poseDeliveryBag(g.current, { open: Math.min(1, Math.max(0, (p - 0.2) / 0.5)) });
    if (g.current) g.current.rotation.y = -0.6 + p * 0.5;
  });
  return <DeliveryBag ref={g} scale={2} />;
}

export const modelDemos: Demo[] = [
  {
    id: ID,
    name: 'Business models (scene)',
    // HeroObjectScene takes a preset object too; the scene drives the camera itself
    camera: MODELS_CAMERA as unknown as CameraName,
    background: 'transparent',
    floor: 0,
    shadow: false,
    note: 'Choose a model and the camera glides to its vignette (about 1.25 s); the slider is the page\'s band phase (scroll through the model\'s band): B2B and C&F build, wrap and move their pallet with it. B2B: wrapped pallet, forklift, dock door. Ecommerce: signature carton, conveyor, scanner. Quick commerce: pick shelf with a lit location, dispatch bag. C&F: stacked pallets beside the open truck.',
    controls: <ModelsControl />,
    scene: <ModelsScene />,
  },
  {
    id: 'pickShelf',
    name: 'Pick shelf with tote bins',
    camera: 'machine',
    floor: 3.5,
    note: 'Scroll: the lit pick location walks along the shelves, bottom to top.',
    scene: <ShelfScene />,
  },
  {
    id: 'deliveryBag',
    name: 'Insulated delivery bag',
    camera: 'object',
    floor: 3,
    note: 'Scroll: the lid opens (shown at twice its size).',
    scene: <BagScene />,
  },
];
