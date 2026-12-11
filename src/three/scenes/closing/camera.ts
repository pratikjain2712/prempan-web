/*
 * Camera path of the closing scene, as plain data and plain maths (no
 * three.js import), so the page can import CLOSING_CAMERA without pulling
 * the lazily loaded scene into the main bundle:
 *   import { CLOSING_CAMERA } from '../three/scenes/closing/camera';
 *
 * Same framing language as the inventory scene: each key looks at point `c`
 * from direction (yaw, pitch) at distance `dist` (or the distance at which a
 * width `fit[0]` fills `fit[1]` of the view), the subject placed at screen
 * offset (sx, sy). Keys are interpolated as framings, then solved for the
 * live aspect. Two sets, blended by aspect:
 *   LAND  desktop: the copy sits bottom-left (scrim on the left), so the
 *         truck and carton sit right of centre and a little high
 *   PORT  phones: the copy covers the bottom ~40 %, so the subject sits in
 *         the upper half (sy about +0.25 to +0.3)
 *
 * While the truck drives off, every key's aim moves down the road by
 * follow(p): exactly the truck's travel at first, easing to a stop about
 * 14 m on, so the camera tracks it briefly and then lets it go.
 */
import type { CameraPose, CameraPreset } from '../../core/presets';
import { driveTravel } from './timeline';

type Vec3 = [number, number, number];
export type Framing = {
  c: Vec3;
  yaw: number;
  pitch: number;
  dist?: number;
  fit?: [number, number];
  sx: number;
  sy: number;
  fov: number;
};
export type Key = { p: number; land: Framing; port: Framing };

const D = Math.PI / 180;

export const KEYS: Key[] = [
  // the opening view: the whole PREMPAN truck at the dock in 3/4 rear view
  // (the open, lit box and the livery side, cab and wheels), the carton
  // waiting on the roller track in front of it
  {
    p: 0,
    land: { c: [0.3, 1.9, -1.6], yaw: 34 * D, pitch: 12 * D, dist: 13.5, sx: 0.28, sy: 0.1, fov: 32 },
    port: { c: [0.3, 1.85, -2.7], yaw: 38 * D, pitch: 12 * D, fit: [7.0, 0.95], sx: 0, sy: 0.3, fov: 44 },
  },
  // the carton rolls into view along the track toward the open, lit truck
  {
    p: 0.1,
    land: { c: [0.3, 1.75, 0.2], yaw: 34 * D, pitch: 14 * D, dist: 9.0, sx: 0.28, sy: 0.09, fov: 32 },
    port: { c: [0.35, 1.75, -1.4], yaw: 33 * D, pitch: 14 * D, fit: [5.6, 0.95], sx: 0, sy: 0.3, fov: 44 },
  },
  // the carton arrives under the lamp, the glowing truck behind it
  {
    p: 0.2,
    land: { c: [0.3, 1.55, 1.45], yaw: 34 * D, pitch: 18 * D, dist: 4.2, sx: 0.28, sy: 0.08, fov: 32 },
    port: { c: [0.3, 1.6, 1.3], yaw: 27 * D, pitch: 17 * D, fit: [2.5, 0.95], sx: 0, sy: 0.3, fov: 44 },
  },
  {
    p: 0.27,
    land: { c: [0.3, 1.55, 1.35], yaw: 27 * D, pitch: 16 * D, dist: 3.9, sx: 0.28, sy: 0.08, fov: 32 },
    port: { c: [0.3, 1.6, 1.2], yaw: 22 * D, pitch: 16 * D, fit: [2.4, 0.95], sx: 0, sy: 0.3, fov: 44 },
  },
  // it rolls into the truck: follow it to the open rear
  {
    p: 0.42,
    land: { c: [0.15, 2.0, -0.9], yaw: 24 * D, pitch: 13 * D, dist: 7.0, sx: 0.28, sy: 0.06, fov: 32 },
    port: { c: [0.15, 1.9, -0.9], yaw: 18 * D, pitch: 13 * D, fit: [3.3, 0.95], sx: 0, sy: 0.28, fov: 44 },
  },
  // the doors swing shut on the load
  {
    p: 0.55,
    land: { c: [0.0, 1.95, -2.6], yaw: 30 * D, pitch: 12 * D, dist: 8.6, sx: 0.28, sy: 0.1, fov: 32 },
    port: { c: [0.0, 2.0, -2.6], yaw: 22 * D, pitch: 12 * D, fit: [4.6, 0.95], sx: 0, sy: 0.28, fov: 44 },
  },
  {
    p: 0.64,
    land: { c: [0.0, 1.8, -2.9], yaw: 26 * D, pitch: 11 * D, dist: 9.6, sx: 0.27, sy: 0.1, fov: 32 },
    port: { c: [0.0, 1.9, -2.9], yaw: 18 * D, pitch: 11 * D, fit: [5.0, 0.95], sx: 0, sy: 0.27, fov: 44 },
  },
  // following it down the road
  {
    p: 0.76,
    land: { c: [0.0, 1.5, -6.5], yaw: 13 * D, pitch: 8 * D, dist: 13, sx: 0.24, sy: 0.08, fov: 32 },
    port: { c: [0.0, 1.6, -6.5], yaw: 9 * D, pitch: 9 * D, fit: [7, 0.95], sx: 0, sy: 0.26, fov: 44 },
  },
  // it goes on alone; the camera settles and looks after it
  {
    p: 0.88,
    land: { c: [0.0, 1.2, -22], yaw: 5 * D, pitch: 5 * D, dist: 30, sx: 0.22, sy: 0.07, fov: 32 },
    port: { c: [0.0, 1.2, -22], yaw: 3 * D, pitch: 7 * D, dist: 32, sx: 0, sy: 0.2, fov: 44 },
  },
  {
    p: 1,
    land: { c: [0.0, 1.0, -44], yaw: 3 * D, pitch: 3.6 * D, dist: 52, sx: 0.2, sy: 0.06, fov: 32 },
    port: { c: [0.0, 1.0, -44], yaw: 2 * D, pitch: 7 * D, dist: 54, sx: 0, sy: 0.18, fov: 44 },
  },
];

/** How far the camera's aim has moved down the road with the truck (m). */
const FOLLOW_MAX = 14;
export function follow(p: number) {
  return FOLLOW_MAX * (1 - Math.exp(-driveTravel(p) / FOLLOW_MAX));
}

/* ------------------------------------------------------------ solving */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function distOf(f: Framing, aspect: number) {
  if (f.dist) return f.dist;
  const [w, frac] = f.fit ?? [1, 0.5];
  const tanH = Math.tan((f.fov * D) / 2) * aspect;
  return w / (frac * 2 * tanH);
}

/** Camera position and target for a framing (subject at its screen offset). */
export function solve(f: Framing, aspect: number, dist = distOf(f, aspect)): CameraPose {
  const cp = Math.cos(f.pitch);
  const n: Vec3 = [Math.sin(f.yaw) * cp, Math.sin(f.pitch), Math.cos(f.yaw) * cp];
  const r: Vec3 = [Math.cos(f.yaw), 0, -Math.sin(f.yaw)];
  const u: Vec3 = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]];
  const tanV = Math.tan((f.fov * D) / 2);
  const tanH = tanV * aspect;
  const kx = -f.sx * dist * tanH;
  const ky = -f.sy * dist * tanV;
  const s: Vec3 = [r[0] * kx + u[0] * ky, r[1] * kx + u[1] * ky, r[2] * kx + u[2] * ky];
  const target: Vec3 = [f.c[0] + s[0], f.c[1] + s[1], f.c[2] + s[2]];
  return {
    position: [target[0] + n[0] * dist, target[1] + n[1] * dist, target[2] + n[2] * dist],
    target,
    fov: f.fov,
  };
}

function mix(a: Framing, b: Framing, t: number, aspect: number, dz: number) {
  const dist = lerp(distOf(a, aspect), distOf(b, aspect), t);
  const f: Framing = {
    c: [lerp(a.c[0], b.c[0], t), lerp(a.c[1], b.c[1], t), lerp(a.c[2], b.c[2], t) - dz],
    yaw: lerp(a.yaw, b.yaw, t),
    pitch: lerp(a.pitch, b.pitch, t),
    sx: lerp(a.sx, b.sx, t),
    sy: lerp(a.sy, b.sy, t),
    fov: lerp(a.fov, b.fov, t),
  };
  return solve(f, aspect, dist);
}

/** Pose for orientation set `which` at progress p and view aspect. */
export function poseAt(p: number, aspect: number, which: 'land' | 'port'): CameraPose {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(clamp01((p - a.p) / Math.max(1e-6, b.p - a.p)));
  return mix(a[which], b[which], t, aspect, follow(p));
}

/** How far toward the landscape set a view of this aspect is (phones 0, desktop 1). */
export const landWeight = (aspect: number) => smooth(clamp01((aspect - 0.7) / (1.25 - 0.7)));

/** The blended camera pose for progress p and aspect. */
export function closingPose(p: number, aspect: number): CameraPose {
  const k = landWeight(aspect);
  const L = poseAt(p, Math.max(aspect, 1.2), 'land');
  if (k >= 1) return L;
  const P = poseAt(p, Math.min(aspect, 0.8), 'port');
  if (k <= 0) return P;
  const m = (x: Vec3, y: Vec3): Vec3 => [lerp(y[0], x[0], k), lerp(y[1], x[1], k), lerp(y[2], x[2], k)];
  return { position: m(L.position, P.position), target: m(L.target, P.target), fov: lerp(P.fov, L.fov, k) };
}

/** CameraRig preset (start and end framings at the nominal aspects). ClosingScene drives the camera itself. */
export const CLOSING_CAMERA: CameraPreset = {
  from: poseAt(0, 1.6, 'land'),
  to: poseAt(1, 1.6, 'land'),
  portrait: { from: poseAt(0, 0.46, 'port'), to: poseAt(1, 0.46, 'port') },
};
