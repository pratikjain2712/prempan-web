/*
 * Camera framings of the hero, as plain data (no three.js import), so the
 * page can import HERO_CAMERA without pulling the lazily loaded scene into
 * the main bundle:  import { HERO_CAMERA } from '../three/scenes/hero/camera';
 *
 * Four poses per orientation: A at p = 0, B after the approach (p = 0.25),
 * C after the slow creep while the shutter opens (p = 0.7), D at p = 1.
 */
import type { CameraPose, CameraPreset } from '../../core/presets';

export type Path = { A: CameraPose; B: CameraPose; C: CameraPose; D: CameraPose };

/** Desktop / landscape: shutter centre-right, headline over dark wall on the left. */
export const LAND: Path = {
  A: { position: [4.4, 1.0, 11.6], target: [-1.75, 2.05, 0], fov: 34 },
  B: { position: [2.75, 1.2, 8.9], target: [-1.75, 1.85, 0], fov: 34 },
  C: { position: [2.55, 1.24, 8.4], target: [-1.7, 1.82, 0], fov: 34 },
  D: { position: [1.4, 1.42, 5.3], target: [-2.5, 1.62, -1.2], fov: 37 },
};

/** Portrait phones: shutter in the lower half, headline over wall and sky above. */
export const PORT: Path = {
  A: { position: [1.8, 0.95, 13.8], target: [-0.05, 3.95, 0], fov: 50 },
  B: { position: [1.0, 1.05, 10.2], target: [0.05, 3.55, 0], fov: 50 },
  C: { position: [0.95, 1.08, 9.8], target: [0.05, 3.5, 0], fov: 50 },
  D: { position: [0.5, 1.25, 7.4], target: [0.15, 2.95, -1], fov: 50 },
};

/** The equivalent CameraRig preset (start and end framings). HeroShutterScene drives the camera itself. */
export const HERO_CAMERA: CameraPreset = {
  from: LAND.A,
  to: LAND.D,
  portrait: { from: PORT.A, to: PORT.D },
};
