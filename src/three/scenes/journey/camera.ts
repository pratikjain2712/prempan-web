/*
 * Camera of the carton journey, as plain data (no three.js import), so the
 * page can import JOURNEY_CAMERA without pulling the lazily loaded scene
 * into the main bundle:
 *   import { JOURNEY_CAMERA } from '../three/scenes/journey/camera';
 *
 * JourneyScene places the camera itself every frame along JOURNEY_KEYS (a
 * smooth spline through these poses over scroll progress). The poses are
 * framed for a square view; narrower views widen the vertical field of view
 * so the width stays the same, wider views keep the height. JOURNEY_CAMERA
 * is the matching start / end preset for HeroObjectScene's CameraRig.
 */
import type { CameraPose, CameraPreset } from '../../core/presets';

export type JourneyKey = CameraPose & { p: number };

export const JOURNEY_KEYS: JourneyKey[] = [
  // receive: low three-quarter, the carton glides in out of the haze
  { p: 0.0, position: [-1.6, 1.65, 4.0], target: [-3.1, 0.98, -0.1], fov: 28 },
  { p: 0.14, position: [-0.7, 1.6, 3.9], target: [-2.0, 1.0, -0.1], fov: 28 },
  // scan: the arch frames the carton as the curtain reads it
  { p: 0.27, position: [0.25, 1.65, 3.7], target: [-1.15, 1.05, -0.05], fov: 28 },
  { p: 0.35, position: [1.0, 1.65, 3.9], target: [-0.3, 1.0, -0.15], fov: 28 },
  // store: the rack bay in three-quarter, the location lights up
  { p: 0.45, position: [2.2, 1.65, 3.8], target: [0.35, 1.0, -0.2], fov: 28 },
  // pick: toward the pick face
  { p: 0.555, position: [2.8, 1.5, 3.3], target: [1.0, 0.98, -0.1], fov: 28 },
  // pack: above and in front of the bench, then a slow orbit (beauty shot)
  { p: 0.64, position: [3.3, 2.1, 3.3], target: [1.95, 1.0, -0.05], fov: 28 },
  { p: 0.72, position: [3.0, 2.25, 2.6], target: [1.95, 1.0, -0.05], fov: 28 },
  { p: 0.8, position: [0.95, 1.95, 2.75], target: [2.0, 1.0, -0.05], fov: 28 },
  // dispatch: swing behind the carton, toward the warm door
  { p: 0.9, position: [1.1, 1.55, 2.0], target: [4.4, 1.05, -0.2], fov: 28 },
  { p: 1.0, position: [2.3, 1.5, 1.75], target: [5.2, 1.15, -0.1], fov: 28 },
];

const first = JOURNEY_KEYS[0];
const last = JOURNEY_KEYS[JOURNEY_KEYS.length - 1];

/** Start / end framing as a CameraRig preset (JourneyScene drives the camera itself). */
export const JOURNEY_CAMERA: CameraPreset = {
  from: { position: first.position, target: first.target, fov: first.fov },
  to: { position: last.position, target: last.target, fov: last.fov },
};
