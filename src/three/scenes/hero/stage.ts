/*
 * The hero stage (v4): the lit interior just behind the shutter, with the
 * signature carton on a roller conveyor. Plain data and pure functions, no
 * three.js import, so the page can import HERO_STAGE_CAMERA without pulling
 * the lazily loaded scene into the main bundle.
 *
 * The camera orbits the carton: azimuth (radians, 0 = straight at the front
 * face with the label, positive = toward the carton's right end), distance
 * and height in metres, all as functions of scroll progress p (0..1 over the
 * pinned hero). The carton glides a little along the rollers while the
 * camera pushes in and arcs round, ending close on the label and the
 * PREMPAN print, ready to hand over to the warehousing scene.
 */
import type { CameraPreset } from '../../core/presets';

export type Orbit = { az: number; dist: number; h: number; ty: number; fov: number };

/** Landscape (desktop): carton right of centre, the headline on the left. */
export const STAGE_LAND: { from: Orbit; to: Orbit; shift: number } = {
  from: { az: 0.6, dist: 3.35, h: 1.32, ty: 1.02, fov: 30 },
  to: { az: -0.22, dist: 2.65, h: 1.27, ty: 1.04, fov: 30 },
  /** Carton centre as a fraction of the view width away from the middle. */
  shift: 0.17,
};

/** Portrait (phones: the scene is the top half of the screen). */
export const STAGE_PORT: { from: Orbit; to: Orbit; shift: number } = {
  from: { az: 0.58, dist: 2.4, h: 1.58, ty: 0.94, fov: 36 },
  to: { az: -0.18, dist: 1.95, h: 1.42, ty: 0.98, fov: 36 },
  shift: 0,
};

/** How far the carton travels along the rollers over the hero (metres). */
export const STAGE_TRAVEL: [number, number] = [-0.35, 0.15];
/** Progress shown under reduced motion (and in the poster). */
export const STAGE_STILL = 0.35;

/** Rough start/end framings for the shared CameraRig (the scene drives the camera itself). */
export const HERO_STAGE_CAMERA: CameraPreset = {
  from: { position: [1.9, 1.62, 2.6], target: [0, 0.92, 0], fov: 30 },
  to: { position: [-0.47, 1.42, 2.3], target: [0, 0.98, 0], fov: 30 },
  portrait: { from: { position: [1.65, 1.7, 2.5], target: [0, 0.9, 0], fov: 36 } },
};
