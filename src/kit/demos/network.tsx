/**
 * Kit demo for the India network section: the whole NetworkScene in a pinned
 * entry laid out like the homepage. Scrolling runs the full timeline: the
 * inventory end frame, the raised map rising, routes drawing, pins landing,
 * the route tour and the settle toward the hub.
 *
 * Test hooks: ?hi=Name (or window.__netHi('Name' | null)) sets `highlight`.
 */
import { useSyncExternalStore } from 'react';
import type { Demo } from '../KitApp';
import { ASSETS, type AssetId, type AssetSpec, type CameraName } from '../../three/core';
import NetworkScene from '../../three/scenes/NetworkScene';
import { NETWORK_CAMERA } from '../../three/scenes/network/camera';
import { CITIES } from '../../cities';

let hi: string | null = new URLSearchParams(location.search).get('hi');
const listeners = new Set<() => void>();
function setHi(n: string | null) {
  hi = n;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const useHi = () => useSyncExternalStore(subscribe, () => hi);

declare global {
  interface Window {
    __netHi?: (n: string | null) => void;
  }
}
window.__netHi = setHi;

function Scene() {
  return <NetworkScene highlight={useHi()} />;
}

function HiControl() {
  const h = useHi();
  return (
    <div className="kit-models" role="group" aria-label="Highlight a location (highlight prop)">
      <button type="button" aria-pressed={h === null} onClick={() => setHi(null)}>
        none
      </button>
      {CITIES.map((c) => (
        <button key={c.name} type="button" aria-pressed={h === c.name} onClick={() => setHi(c.name)}>
          {c.name}
        </button>
      ))}
    </div>
  );
}

const ID = 'network' as AssetId;
(ASSETS as Record<string, AssetSpec>)[ID] ??= {
  label: 'India network scene',
  size: [5, 0.1, 5.6],
  glb: null,
  parts: ['raised map', 'india dots', 'routes', 'pins'],
};

export const networkDemos: Demo[] = [
  {
    id: ID,
    name: 'India network (scene)',
    camera: NETWORK_CAMERA as unknown as CameraName,
    lighting: 'studioDark',
    background: 'transparent',
    floor: 0,
    shadow: false,
    still: 0.7,
    note: 'Scroll: from the inventory end frame (dot map from above), the camera tilts to a 3/4 view as India rises as a thin raised slab, orange routes draw out of Pune, pins land, the camera travels a few routes, then settles low toward Pune. Only src/cities.ts locations are marked; with Pune alone the routes are abstract and fade out. The buttons set the highlight prop.',
    controls: <HiControl />,
    scene: <Scene />,
  },
];
