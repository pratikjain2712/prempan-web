/*
 * Camera framings of the warehousing scene, as plain data (no three.js
 * import), so the page can import WAREHOUSE_CAMERA without pulling the
 * lazily loaded scene into the main bundle:
 *   import { WAREHOUSE_CAMERA } from '../three/scenes/warehouse/camera';
 *
 * Each path is a list of keys at scroll progress p; the scene runs a smooth
 * (C1) spline through them and blends the landscape and portrait paths by
 * the view's aspect. While the forklift carries the pallet the scene also
 * pulls the aim toward the load (see timeline.ts), so the camera tracks it.
 *
 *   p 0.00  down the aisle along the wall: rack bays on the right, dock far off
 *   p 0.30  closer to the bay whose location lights up; forklift arriving
 *   p 0.50  beside the forklift as the forks lift the pallet
 *   p 0.72  following the load toward the dock door and the truck
 *   p 0.93  round the forklift's right side, the load in profile
 *   p 1.00  in front of the load: the signature carton, label and tape to camera
 */
import type { CameraPose, CameraPreset } from '../../core/presets';

export type Key = CameraPose & { p: number };

/** Desktop / landscape: action on the right, copy over dark floor on the left. */
export const LAND: Key[] = [
  { p: 0.0, position: [12.0, 1.85, 8.4], target: [1.2, 1.3, 1.3], fov: 34 },
  { p: 0.3, position: [10.0, 1.6, 7.6], target: [1.8, 1.0, 1.5], fov: 34 },
  { p: 0.45, position: [8.6, 1.35, 4.7], target: [2.2, 1.0, 2.0], fov: 34 },
  { p: 0.6, position: [5.6, 1.9, 10.6], target: [1.4, 1.1, 1.0], fov: 34 },
  { p: 0.72, position: [2.6, 1.9, 9.4], target: [-0.8, 1.1, 0.6], fov: 34 },
  { p: 0.84, position: [4.3, 1.95, 4.6], target: [0.5, 1.3, 1.5], fov: 34 },
  { p: 0.93, position: [2.9, 1.9, 1.55], target: [0.1, 1.45, 2.7], fov: 34 },
  { p: 1.0, position: [0.65, 1.88, 0.62], target: [1.35, 1.4, 3.7], fov: 34 },
];

/** Portrait phones: copy over the top ~45 %, action in the lower part. */
export const PORT: Key[] = [
  { p: 0.0, position: [13.0, 1.7, 9.2], target: [2.4, 2.6, 1.6], fov: 52 },
  { p: 0.3, position: [10.8, 1.5, 8.0], target: [2.9, 2.3, 1.9], fov: 52 },
  { p: 0.45, position: [9.6, 1.4, 5.6], target: [2.9, 2.2, 2.4], fov: 52 },
  { p: 0.6, position: [5.8, 1.8, 12.4], target: [2.2, 2.2, 1.6], fov: 52 },
  { p: 0.72, position: [3.0, 1.8, 10.6], target: [-0.2, 2.2, 1.0], fov: 52 },
  { p: 0.84, position: [5.0, 1.95, 5.8], target: [0.8, 2.3, 1.6], fov: 52 },
  { p: 0.93, position: [2.7, 2.35, 0.9], target: [0.8, 2.3, 2.9], fov: 52 },
  { p: 1.0, position: [1.0, 2.4, 0.3], target: [0.72, 2.1, 3.4], fov: 60 },
];
const pose = (k: Key): CameraPose => ({ position: k.position, target: k.target, fov: k.fov });

/** The equivalent CameraRig preset (start and end framings). WarehouseScene drives the camera itself. */
export const WAREHOUSE_CAMERA: CameraPreset = {
  from: pose(LAND[0]),
  to: pose(LAND[LAND.length - 1]),
  portrait: { from: pose(PORT[0]), to: pose(PORT[PORT.length - 1]) },
};
