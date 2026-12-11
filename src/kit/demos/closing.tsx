/**
 * Kit demo for the closing delivery: the whole ClosingScene in a pinned
 * entry, so scrolling runs its timeline (the carton rolls along the dock
 * into the truck, the doors close, the truck drives off into the night).
 *
 * The kit lists demos by AssetId; the scene is not a single asset, so this
 * module registers a kit-only 'closing' entry for the info panel.
 */
import type { Demo } from '../KitApp';
import { ASSETS, type AssetId, type AssetSpec, type CameraName } from '../../three/core';
import ClosingScene from '../../three/scenes/ClosingScene';
import { CLOSING_CAMERA } from '../../three/scenes/closing/camera';

const ID = 'closing' as AssetId;
(ASSETS as Record<string, AssetSpec>)[ID] ??= {
  label: 'Closing delivery scene',
  size: [12, 7, 80],
  glb: null,
  parts: ['truck', 'carton', 'pallet'],
};

export const closingDemos: Demo[] = [
  {
    id: ID,
    name: 'Closing delivery (scene)',
    camera: CLOSING_CAMERA as unknown as CameraName,
    background: 'transparent',
    floor: 0,
    shadow: false,
    still: 0.55,
    note: 'Scroll: the signature carton rolls along the dock into the lit PREMPAN truck, the rear doors swing shut, the truck pulls away down the road and recedes to two tail-lamp points in the night.',
    scene: <ClosingScene />,
  },
];
