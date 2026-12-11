/*
 * Camera framings of the business-model vignettes, as plain data (no
 * three.js import), so the page can import MODELS_CAMERA without pulling the
 * lazily loaded scene into the main bundle:
 *   import { MODELS_CAMERA } from '../three/scenes/models/camera';
 *
 * Each model is a small island in its own local frame (metres; see
 * layout.ts). MODEL_POSES[i].wide is framed for a landscape view about
 * 1.2 : 1 (desktop: the right ~58 % of the screen, 78vh tall); narrower
 * views widen the vertical field of view so the width stays the same, and
 * blend toward `narrow` (phones: a near-square box above the tabs), which
 * centres the hero a little more. The hero sits slightly right of centre,
 * lit by one warm key, falling off into haze.
 *
 * BusinessModelsScene drives the camera itself every frame (glide between
 * islands, idle drift); MODELS_CAMERA is the matching CameraRig preset
 * (model 0) for HeroObjectScene.
 */
import type { CameraPose, CameraPreset } from '../../core/presets';

export type ModelPose = { wide: CameraPose; narrow: CameraPose };

export const MODEL_POSES: ModelPose[] = [
  // 0 B2B fulfilment: the wrapped pallet in front of the lit dock door, forklift edging in
  {
    wide: { position: [4.7, 2.05, 7.4], target: [0.15, 1.0, 1.9], fov: 32 },
    narrow: { position: [4.9, 2.15, 7.9], target: [0.45, 1.0, 1.9], fov: 32 },
  },
  // 1 Ecommerce fulfilment: the signature carton just out of the scanner arch, label to camera
  {
    wide: { position: [2.55, 1.95, 5.6], target: [-0.05, 0.95, 1.45], fov: 30 },
    narrow: { position: [2.7, 2.0, 5.9], target: [0.2, 0.95, 1.45], fov: 30 },
  },
  // 2 Quick commerce: pick shelf with the lit location, the dispatch bench with the bag
  {
    wide: { position: [2.55, 1.8, 5.05], target: [-0.05, 0.92, 1.35], fov: 31 },
    narrow: { position: [2.7, 1.9, 5.45], target: [0.25, 0.92, 1.4], fov: 31 },
  },
  // 3 C&F and distribution: stacked pallets beside the truck's open rear
  {
    wide: { position: [6.4, 2.2, 7.6], target: [0.7, 1.25, 0.3], fov: 33 },
    narrow: { position: [6.7, 2.3, 8.3], target: [1.0, 1.25, 0.3], fov: 33 },
  },
];

/** Aspect (width / height) the wide poses are framed for, and where the narrow pose takes over fully. */
export const WIDE_ASPECT = 1.2;
export const NARROW_ASPECT = 0.9;

/** Seconds for a model change (eased); with reduced motion the change is instant. */
export const TRANSITION_S = 1.25;

/** CameraRig preset for HeroObjectScene (model 0; the scene places the camera itself). */
export const MODELS_CAMERA: CameraPreset = {
  from: MODEL_POSES[0].wide,
  to: MODEL_POSES[0].wide,
  portrait: { from: MODEL_POSES[0].narrow, to: MODEL_POSES[0].narrow },
};
