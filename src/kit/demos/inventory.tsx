/**
 * Kit demo for the inventory visibility section: the whole InventoryScene in
 * a pinned entry laid out like the homepage (scene full-bleed, copy over a
 * dark left side on desktop, over the top on phones), so scrolling runs the
 * full timeline: carton, scan, panels emerge, the tour of six panels, the
 * dissolve into the India map.
 *
 * Test hooks: ?focus=N (or window.__invFocus(n)) sets the `focus` prop, as
 * the page does under reduced motion when a panel is chosen.
 */
import { useSyncExternalStore } from 'react';
import type { Demo } from '../KitApp';
import { ASSETS, type AssetId, type AssetSpec, type CameraName } from '../../three/core';
import InventoryScene from '../../three/scenes/InventoryScene';
import { INVENTORY_CAMERA } from '../../three/scenes/inventory/camera';
import { PANELS } from '../../three/scenes/inventory/demo';

let focus = Number(new URLSearchParams(location.search).get('focus') ?? -1);
if (!Number.isFinite(focus)) focus = -1;
const listeners = new Set<() => void>();
function setFocus(n: number) {
  focus = Math.max(-1, Math.min(PANELS.length - 1, Math.round(n)));
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const useFocus = () => useSyncExternalStore(subscribe, () => focus);

declare global {
  interface Window {
    __invFocus?: (n: number) => void;
  }
}
window.__invFocus = setFocus;

function Scene() {
  return <InventoryScene focus={useFocus()} />;
}

function FocusControl() {
  const f = useFocus();
  return (
    <div className="kit-models" role="group" aria-label="Focus a panel (focus prop)">
      <button type="button" aria-pressed={f === -1} onClick={() => setFocus(-1)}>
        none
      </button>
      {PANELS.map((p, i) => (
        <button key={p.id} type="button" aria-pressed={f === i} onClick={() => setFocus(i)}>
          {p.name}
        </button>
      ))}
    </div>
  );
}

const ID = 'inventory' as AssetId;
(ASSETS as Record<string, AssetSpec>)[ID] ??= {
  label: 'Inventory visibility scene',
  size: [6, 2.6, 8],
  glb: null,
  parts: ['carton', 'scanner', '6 panels', 'india dots'],
};

export const inventoryDemos: Demo[] = [
  {
    id: ID,
    name: 'Inventory visibility (scene)',
    // HeroObjectScene takes a preset object too; the scene drives the camera itself
    camera: INVENTORY_CAMERA as unknown as CameraName,
    lighting: 'studioDark',
    background: 'transparent',
    floor: 0,
    shadow: false,
    note: 'Scroll: the carton glides through the scanner arch and stops, its label is read, six glass panels rise out of the scan and unfold, their rows and small graphics appear, the camera visits each panel, then the panels settle onto the floor and break into the India dot map. Demonstration data from scenes/inventory/demo.ts. The buttons set the focus prop.',
    controls: <FocusControl />,
    scene: <Scene />,
  },
];
