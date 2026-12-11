/**
 * Kit demo for the warehousing section: the whole WarehouseScene in a pinned
 * entry, so scrolling runs its timeline (forklift enters, a rack location
 * lights, the forks lift the pallet, it carries the load toward the dock and
 * the truck, the camera settles on the signature carton).
 *
 * The kit lists demos by AssetId; the scene is not a single asset, so this
 * module registers a kit-only 'warehouse' entry for the info panel.
 */
import type { Demo } from '../KitApp';
import { ASSETS, type AssetId, type AssetSpec, type CameraName } from '../../three/core';
import WarehouseScene from '../../three/scenes/WarehouseScene';
import { WAREHOUSE_CAMERA } from '../../three/scenes/warehouse/camera';
import { HOTSPOTS } from '../../three/scenes/warehouse/hotspots';

// for the kit's test scripts: where the service markers would sit
(window as unknown as { __whHotspots?: typeof HOTSPOTS }).__whHotspots = HOTSPOTS;

const ID = 'warehouse' as AssetId;
(ASSETS as Record<string, AssetSpec>)[ID] ??= {
  label: 'Warehousing scene',
  size: [20, 7, 14],
  glb: null,
  parts: ['forklift', 'pallet', 'rack', 'truck', 'carton'],
};

export const warehouseDemos: Demo[] = [
  {
    id: ID,
    name: 'Warehousing scene',
    // HeroObjectScene takes a preset object too; the scene drives the camera itself
    camera: WAREHOUSE_CAMERA as unknown as CameraName,
    background: 'night',
    floor: 0,
    shadow: false,
    note: 'Scroll: the forklift drives in, a rack location lights up, the forks lift the pallet, it backs out and carries the load toward the open dock door (the PREMPAN truck waits in the yard) and the camera settles on the signature carton on top of the load.',
    scene: <WarehouseScene />,
  },
];
