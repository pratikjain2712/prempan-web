/*
 * The hero stage (v5): a wide establishing shot of a working godown at
 * night. Plain data, no three.js import, so the page can import
 * HERO_STAGE_CAMERA / STAGE_STILL without pulling the lazily loaded scene
 * into the main bundle.
 *
 * World metres. Origin: floor level at the middle of the dock door at the
 * far end of the main aisle. The inside face of the dock wall is z = 0 and
 * the godown floor is +z (toward the camera); the yard outside (-z) is a
 * dock height lower, where the PREMPAN truck is backed in. Storage racks
 * line both sides of the aisle (a cross aisle in the middle, where the
 * forklift crosses); a roller conveyor with a line of cartons runs across
 * the front, and a short spur off it holds the signature carton.
 *
 * Camera keys (scroll progress p over the pinned hero): wide and high-ish
 * looking down the aisle at the lit dock, then down the aisle and low,
 * settling on the signature carton, which hands into the carton journey.
 */
import type { CameraPose, CameraPreset } from '../../core/presets';

export type Key = CameraPose & { p: number };

/** Where things stand (world metres; see above). */
export const GODOWN = {
  /** Rack centres across the aisle (left run at -x, right at +x); racks face the aisle. */
  rackX: 2.3,
  /** Desktop only: the next rack run out on each side. */
  outerX: 5.6,
  /** Bay centres along the aisle: far run (by the dock), near run (toward the camera). */
  far: [4.4, 7.1],
  near: [11.9, 14.6],
  /** Cross aisle centre (the forklift crosses here). */
  crossZ: 9.5,
  /** Main conveyor (runs along x) and the spur toward the camera that holds the signature carton. */
  conveyorZ: 17.6,
  conveyorX: [-12, 8.5] as [number, number],
  spur: { x: 1.25, len: 1.6 },
  /** The signature carton, at the end of the spur. */
  hero: { x: 1.25, z: 19.35, yaw: 0.2 },
  /** Truck backed up to the dock door (rear doors open): origin and how far it is turned off square. */
  truckX: 0.2,
  truckZ: -3.85,
  truckAngle: 0.3,
} as const;

/** Desktop / landscape: the subject sits right of the headline (view offset, see SHIFT). */
export const LAND: Key[] = [
  { p: 0.0, position: [0.2, 5.9, 31.5], target: [0.35, 1.45, 6.0], fov: 34 },
  { p: 0.45, position: [0.75, 3.9, 27.6], target: [0.6, 1.25, 10.0], fov: 33 },
  { p: 0.8, position: [1.75, 1.9, 23.0], target: [1.05, 1.02, 16.5], fov: 32 },
  { p: 1.0, position: [2.05, 1.38, 21.5], target: [1.3, 0.98, 19.0], fov: 32 },
];

/** Portrait phones: the scene is the top half of the screen. */
export const PORT: Key[] = [
  { p: 0.0, position: [0.25, 6.3, 33.0], target: [0.3, 1.35, 8.5], fov: 41 },
  { p: 0.45, position: [0.7, 4.1, 28.5], target: [0.6, 1.05, 11.5], fov: 42 },
  { p: 0.8, position: [1.6, 1.95, 23.3], target: [1.15, 0.95, 17.5], fov: 44 },
  { p: 1.0, position: [1.85, 1.5, 21.75], target: [1.28, 0.92, 19.2], fov: 44 },
];

/** Subject centre as a fraction of the view width right of the middle (landscape only). */
export const SHIFT = 0.17;

/** Progress shown under reduced motion (and in the poster): the establishing shot. */
export const STAGE_STILL = 0;

const pose = (k: Key): CameraPose => ({ position: k.position, target: k.target, fov: k.fov });

/** Rough start/end framings for the shared CameraRig (the scene drives the camera itself). */
export const HERO_STAGE_CAMERA: CameraPreset = {
  from: pose(LAND[0]),
  to: pose(LAND[LAND.length - 1]),
  portrait: { from: pose(PORT[0]), to: pose(PORT[PORT.length - 1]) },
};
