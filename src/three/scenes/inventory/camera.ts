/*
 * Camera path of the inventory scene, as plain data and plain maths (no
 * three.js import), so the page can import INVENTORY_CAMERA without pulling
 * the lazily loaded scene into the main bundle:
 *   import { INVENTORY_CAMERA } from '../three/scenes/inventory/camera';
 *
 * Every key is a framing, not a raw position: look at point `c` from
 * direction (yaw, pitch) at distance `dist` (or at the distance that makes a
 * width `fit[0]` fill the fraction `fit[1]` of the view), with the subject
 * placed at screen offset (sx, sy) in normalised device units. Keys are
 * interpolated as framings (so moves are smooth orbits and dollies), then
 * solved for the live aspect. Two sets, blended by aspect like the other
 * scenes:
 *   LAND  desktop: the page copy covers the left ~40 %, so the subject sits
 *         centre-right (sx about +0.3 to +0.4)
 *   PORT  phones: the 3D has its own box above the copy (top ~52vh, its
 *         bottom faded by the scrim), so the subject sits a little above
 *         the box's centre and a panel fills nearly its full width
 */
import type { CameraPose, CameraPreset } from '../../core/presets';
import { INV_BEATS, PANELS, PANEL_BEATS } from './demo';
import { CARTON_PATH, CLUSTER, LABEL, MAP, PANEL, SLOTS, type Vec3 } from './layout';

export type Framing = {
  c: Vec3;
  /** Direction from the subject to the camera: yaw about y (0 = +z), pitch above the horizon (radians). */
  yaw: number;
  pitch: number;
  dist?: number;
  /** [width in metres, fraction of the view width it should fill]. */
  fit?: [number, number];
  sx: number;
  sy: number;
  fov: number;
};
export type Key = { p: number; land: Framing; port: Framing };

const D = Math.PI / 180;
const [CX, , CZ] = CARTON_PATH.to;

/** Tour framing of panel i: square on to the panel, a touch from below and the side. */
function panelFraming(i: number, k: 0 | 1): { land: Framing; port: Framing } {
  const s = SLOTS[i];
  const side = (i % 2 ? 1 : -1) * (5 - 2 * k) * D;
  return {
    land: { c: s.at, yaw: s.yaw + side, pitch: (-2 + 2 * k) * D, fit: [PANEL.w, 0.43 + 0.02 * k], sx: 0.36, sy: 0.02, fov: 30 },
    port: { c: s.at, yaw: s.yaw + side * 0.6, pitch: (-1 + 2 * k) * D, fit: [PANEL.w, 0.9 + 0.01 * k], sx: 0, sy: 0.06, fov: 40 },
  };
}

const tourKeys: Key[] = PANELS.flatMap((p, i) => {
  const [a, b] = PANEL_BEATS[p.id];
  const f0 = panelFraming(i, 0);
  const f1 = panelFraming(i, 1);
  return [
    { p: a + (b - a) * 0.18, ...f0 },
    { p: a + (b - a) * 0.84, ...f1 },
  ];
});

const [, scanEnd] = INV_BEATS.scan;
const [, emergeEnd] = INV_BEATS.emerge;
const [mapStart] = INV_BEATS.toMap;

export const KEYS: Key[] = [
  // the arch in the dark; the carton glides toward it
  {
    p: 0,
    land: { c: [0, 0.62, -1.1], yaw: 13 * D, pitch: 8 * D, dist: 6.4, sx: 0.3, sy: 0.02, fov: 32 },
    port: { c: [0, 1.05, -1.0], yaw: 10 * D, pitch: 10 * D, fit: [2.5, 0.95], sx: 0, sy: 0.04, fov: 42 },
  },
  // the carton has come through the arch and stops, label to camera
  {
    p: INV_BEATS.carton[1],
    land: { c: [CX, 0.5, CZ - 0.4], yaw: 18 * D, pitch: 9 * D, dist: 4.4, sx: 0.3, sy: -0.02, fov: 32 },
    port: { c: [CX, 0.6, CZ - 0.35], yaw: 14 * D, pitch: 11 * D, fit: [1.75, 0.95], sx: 0, sy: 0.04, fov: 42 },
  },
  // close on the label while it is read
  {
    p: scanEnd - 0.015,
    land: { c: [LABEL.at[0] - 0.05, LABEL.at[1] + 0.07, LABEL.at[2]], yaw: 11 * D, pitch: 9 * D, dist: 1.75, sx: 0.32, sy: 0, fov: 32 },
    port: { c: [LABEL.at[0] - 0.05, LABEL.at[1] + 0.08, LABEL.at[2]], yaw: 9 * D, pitch: 10 * D, fit: [0.8, 0.95], sx: 0, sy: 0.06, fov: 42 },
  },
  // pull back: the carton below, the lines of light rising out of it
  {
    p: INV_BEATS.emerge[0] + 0.035,
    land: { c: [0, 1.0, -0.9], yaw: 9 * D, pitch: 5 * D, fit: [3.6, 0.56], sx: 0.34, sy: 0.02, fov: 32 },
    port: { c: [0, 0.85, -0.9], yaw: 6 * D, pitch: 7 * D, fit: [3.5, 1.0], sx: 0, sy: 0.04, fov: 42 },
  },
  // the panels unfold into the dashboard
  {
    p: emergeEnd - 0.01,
    land: { c: [CLUSTER[0], CLUSTER[1] - 0.12, CLUSTER[2]], yaw: 6 * D, pitch: 7 * D, fit: [4.3, 0.56], sx: 0.36, sy: 0.04, fov: 32 },
    port: { c: [CLUSTER[0], CLUSTER[1] - 0.12, CLUSTER[2]], yaw: 4 * D, pitch: 9 * D, fit: [4.1, 1.02], sx: 0, sy: 0.06, fov: 42 },
  },
  ...tourKeys,
  // rise over the dashboard as it settles onto the floor and becomes the map
  {
    p: mapStart + (1 - mapStart) * 0.55,
    land: { c: [MAP.center[0], 0.2, MAP.center[2] + 0.4], yaw: 2 * D, pitch: 50 * D, fit: [5.2, 0.6], sx: 0.3, sy: 0.02, fov: 34 },
    port: { c: [MAP.center[0], 0.2, MAP.center[2] + 0.4], yaw: 1 * D, pitch: 52 * D, fit: [5.2, 1.0], sx: 0, sy: 0.04, fov: 42 },
  },
  // India seen from above
  {
    p: 1,
    land: { c: [MAP.center[0], 0, MAP.center[2] + 0.15], yaw: 0, pitch: 56 * D, fit: [MAP.w, 0.54], sx: 0.3, sy: 0, fov: 34 },
    port: { c: [MAP.center[0], 0, MAP.center[2] + 0.15], yaw: 0, pitch: 58 * D, fit: [MAP.w, 0.9], sx: 0, sy: -0.4, fov: 42 },
  },
];

/* ------------------------------------------------------------ solving */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Distance of a framing for this aspect. */
function distOf(f: Framing, aspect: number) {
  if (f.dist) return f.dist;
  const [w, frac] = f.fit ?? [1, 0.5];
  const tanH = Math.tan((f.fov * D) / 2) * aspect;
  return w / (frac * 2 * tanH);
}

/** Camera position and target for a framing (subject at its screen offset). */
export function solve(f: Framing, aspect: number, dist = distOf(f, aspect)): CameraPose {
  const cp = Math.cos(f.pitch);
  // unit vector subject -> camera
  const n: Vec3 = [Math.sin(f.yaw) * cp, Math.sin(f.pitch), Math.cos(f.yaw) * cp];
  // camera right and up
  const r: Vec3 = [Math.cos(f.yaw), 0, -Math.sin(f.yaw)];
  const u: Vec3 = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]];
  const tanV = Math.tan((f.fov * D) / 2);
  const tanH = tanV * aspect;
  // shifting camera and target together moves the subject on screen by -shift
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

function mix(a: Framing, b: Framing, t: number, aspect: number) {
  // ease along the arc: interpolate the framing, then solve
  const dist = lerp(distOf(a, aspect), distOf(b, aspect), t);
  const f: Framing = {
    c: [lerp(a.c[0], b.c[0], t), lerp(a.c[1], b.c[1], t), lerp(a.c[2], b.c[2], t)],
    yaw: lerp(a.yaw, b.yaw, t),
    pitch: lerp(a.pitch, b.pitch, t),
    sx: lerp(a.sx, b.sx, t),
    sy: lerp(a.sy, b.sy, t),
    fov: lerp(a.fov, b.fov, t),
  };
  return solve(f, aspect, dist);
}

/**
 * At ≤900px the copy sits below the view (styles.css), not beside it, so a
 * wide view there (portrait tablets) centres the subject instead of pushing
 * it right for copy on the left.
 */
const SPLIT = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;
export const centreLand = (f: Framing): Framing => (SPLIT?.matches ? { ...f, sx: 0 } : f);

/** Pose for orientation set `which` at progress p and view aspect. */
export function poseAt(p: number, aspect: number, which: 'land' | 'port'): CameraPose {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(clamp01((p - a.p) / Math.max(1e-6, b.p - a.p)));
  if (which === 'land') return mix(centreLand(a.land), centreLand(b.land), t, aspect);
  return mix(a[which], b[which], t, aspect);
}

/** How far toward the landscape set a view of this aspect is (phones 0, desktop 1). */
export const landWeight = (aspect: number) => smooth(clamp01((aspect - 0.7) / (1.25 - 0.7)));
/**
 * The same for this scene alone: on phones its view is the near-square box
 * above the copy (about 0.85-0.9), which takes the portrait set whole.
 * (The network scene keeps landWeight; its first key is this scene's last.)
 */
export const invLandWeight = (aspect: number) => smooth(clamp01((aspect - 0.95) / (1.3 - 0.95)));

/**
 * The blended camera pose for progress p and aspect (plain arrays). The
 * landscape set is solved at an aspect of at least 1.2 and the portrait set
 * at most 0.8, then blended, so tablets get a sensible in-between.
 */
export function inventoryPose(p: number, aspect: number): CameraPose {
  const k = invLandWeight(aspect);
  const L = poseAt(p, Math.max(aspect, 1.2), 'land');
  if (k >= 1) return L;
  const P = poseAt(p, Math.min(aspect, 0.95), 'port');
  if (k <= 0) return P;
  const m = (x: Vec3, y: Vec3): Vec3 => [lerp(y[0], x[0], k), lerp(y[1], x[1], k), lerp(y[2], x[2], k)];
  return { position: m(L.position, P.position), target: m(L.target, P.target), fov: lerp(P.fov, L.fov, k) };
}

/** CameraRig preset (start and end framings at the nominal aspects). InventoryScene drives the camera itself. */
export const INVENTORY_CAMERA: CameraPreset = {
  from: poseAt(0, 1.6, 'land'),
  to: poseAt(1, 1.6, 'land'),
  portrait: { from: poseAt(0, 0.46, 'port'), to: poseAt(1, 0.46, 'port') },
};
