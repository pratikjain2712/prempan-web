/*
 * Camera path of the network scene, as plain data and plain maths (no
 * three.js import), so the page can import NETWORK_CAMERA without pulling
 * the lazily loaded scene into the main bundle:
 *   import { NETWORK_CAMERA } from '../three/scenes/network/camera';
 *
 * Same framing model as the inventory scene (inventory/camera.ts): each key
 * looks at point `c` from (yaw, pitch) at a distance that fits a width, with
 * the subject at a screen offset, solved for the live aspect. The first key
 * IS the inventory scene's last key, so the hand-off is seamless.
 *   LAND  desktop: copy on the left ~35 %, the map sits right (sx ~ +0.3)
 *   PORT  phones: copy over the top ~45 %, the map sits low (sy ~ -0.4)
 */
import type { CameraPose, CameraPreset } from '../../core/presets';
import { KEYS as INV_KEYS, centreLand, landWeight, solve, type Framing, type Key } from '../inventory/camera';
import { HUB_WORLD, MAP, ROUTES, localToWorld, routePoint, tourRoute, type Vec3 } from './layout';

const D = Math.PI / 180;
const [MX, , MZ] = MAP.center;
const TOP = 0.08;

/** World point at fraction t along route i (falls back to the map centre). */
function along(i: number, t: number): Vec3 {
  const r = ROUTES[i];
  if (!r) return [MX, TOP, MZ];
  const q = routePoint(r, t);
  const w = localToWorld([q[0], 0, q[2]]);
  return [w[0], TOP, w[2]];
}
const NORTH = tourRoute('north');
const EAST = tourRoute('east');
const SOUTH = tourRoute('south');
const HUB: Vec3 = [HUB_WORLD[0], TOP, HUB_WORLD[2]];
const mid = (a: Vec3, b: Vec3, k = 0.5): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const CENTRE: Vec3 = [MX + 0.1, TOP, MZ + 0.15];

export const KEYS: Key[] = [
  // the inventory scene's last frame: India's dot map from above, Pune lit
  { ...INV_KEYS[INV_KEYS.length - 1], p: 0 },
  // pull back and tilt to a cinematic 3/4 view as the surface rises
  {
    p: 0.25,
    land: { c: CENTRE, yaw: -14 * D, pitch: 38 * D, fit: [MAP.w * 1.02, 0.55], sx: 0.3, sy: -0.02, fov: 34 },
    port: { c: CENTRE, yaw: -10 * D, pitch: 42 * D, fit: [MAP.w * 1.02, 0.98], sx: 0, sy: -0.4, fov: 42 },
  },
  // the routes draw out of Pune: closer, centred between the hub and the map
  {
    p: 0.48,
    land: { c: mid(HUB, CENTRE, 0.55), yaw: -4 * D, pitch: 33 * D, fit: [4.3, 0.56], sx: 0.3, sy: -0.03, fov: 34 },
    port: { c: mid(HUB, CENTRE, 0.55), yaw: -3 * D, pitch: 38 * D, fit: [4.9, 1.0], sx: 0, sy: -0.4, fov: 42 },
  },
  // travel 1: along the northbound route, low and close
  {
    p: 0.6,
    land: { c: along(NORTH, 0.5), yaw: 12 * D, pitch: 27 * D, fit: [3.3, 0.56], sx: 0.3, sy: -0.04, fov: 34 },
    port: { c: along(NORTH, 0.45), yaw: 8 * D, pitch: 32 * D, fit: [3.3, 1.0], sx: 0, sy: -0.4, fov: 42 },
  },
  // travel 2: swing across the network (the reduced-motion still sits here)
  {
    p: 0.71,
    land: { c: mid(HUB, CENTRE, 0.6), yaw: 16 * D, pitch: 33 * D, fit: [4.1, 0.56], sx: 0.3, sy: -0.03, fov: 34 },
    port: { c: mid(HUB, CENTRE, 0.6), yaw: 10 * D, pitch: 38 * D, fit: [4.9, 1.0], sx: 0, sy: -0.4, fov: 42 },
  },
  // travel 3: glide out along the eastbound route
  {
    p: 0.82,
    land: { c: along(EAST, 0.55), yaw: 26 * D, pitch: 26 * D, fit: [3.1, 0.56], sx: 0.3, sy: -0.04, fov: 34 },
    port: { c: along(EAST, 0.5), yaw: 16 * D, pitch: 31 * D, fit: [3.1, 1.0], sx: 0, sy: -0.4, fov: 42 },
  },
  // back along the southbound route toward the hub, lower
  {
    p: 0.91,
    land: { c: along(SOUTH, 0.3), yaw: -6 * D, pitch: 21 * D, fit: [2.4, 0.56], sx: 0.3, sy: -0.03, fov: 34 },
    port: { c: along(SOUTH, 0.3), yaw: -4 * D, pitch: 26 * D, fit: [2.4, 1.0], sx: 0, sy: -0.38, fov: 42 },
  },
  // low toward Pune in warm light, calm, for the closing delivery section
  {
    p: 1,
    land: { c: HUB, yaw: 2 * D, pitch: 15 * D, fit: [1.7, 0.56], sx: 0.28, sy: -0.02, fov: 34 },
    port: { c: HUB, yaw: 2 * D, pitch: 19 * D, fit: [1.7, 1.0], sx: 0, sy: -0.36, fov: 42 },
  },
];

/* ------------------------------------------------------------ solving */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function distOf(f: Framing, aspect: number) {
  if (f.dist) return f.dist;
  const [w, frac] = f.fit ?? [1, 0.5];
  return w / (frac * 2 * Math.tan((f.fov * D) / 2) * aspect);
}

function mix(a: Framing, b: Framing, t: number, aspect: number) {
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

export function poseAt(p: number, aspect: number, which: 'land' | 'port', bias?: Vec3): CameraPose {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(clamp01((p - a.p) / Math.max(1e-6, b.p - a.p)));
  const pick = (k: Key) => (which === 'land' ? centreLand(k.land) : k.port);
  if (!bias) return mix(pick(a), pick(b), t, aspect);
  const shift = (f: Framing): Framing => ({ ...f, c: [f.c[0] + bias[0], f.c[1] + bias[1], f.c[2] + bias[2]] });
  return mix(shift(pick(a)), shift(pick(b)), t, aspect);
}

/**
 * Blended pose for progress p and aspect; `bias` (world metres) nudges the
 * framed point (used to lean gently toward a highlighted location).
 */
export function networkPose(p: number, aspect: number, bias?: Vec3): CameraPose {
  const k = landWeight(aspect);
  const L = poseAt(p, Math.max(aspect, 1.2), 'land', bias);
  if (k >= 1) return L;
  const P = poseAt(p, Math.min(aspect, 0.8), 'port', bias);
  if (k <= 0) return P;
  const m = (x: Vec3, y: Vec3): Vec3 => [lerp(y[0], x[0], k), lerp(y[1], x[1], k), lerp(y[2], x[2], k)];
  return { position: m(L.position, P.position), target: m(L.target, P.target), fov: lerp(P.fov, L.fov, k) };
}

/** CameraRig preset (start and end framings at the nominal aspects). NetworkScene drives the camera itself. */
export const NETWORK_CAMERA: CameraPreset = {
  from: poseAt(0, 1.6, 'land'),
  to: poseAt(1, 1.6, 'land'),
  portrait: { from: poseAt(0, 0.46, 'port'), to: poseAt(1, 0.46, 'port') },
};
