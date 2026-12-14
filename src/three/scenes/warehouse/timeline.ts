/*
 * The warehousing timeline as pure functions of scroll progress p (0..1 over
 * the pinned section), so scrolling back plays it backwards exactly. Beats
 * follow BEATS in hotspots.ts:
 *
 *   space         p 0.04-0.22  rack bays prominent; forklift enters from the right
 *   inventory     p 0.22-0.38  a rack location tag lights; forklift turns in to the pallet
 *   handling      p 0.38-0.60  forks lift the pallet, mast tilts back, it backs out
 *   distribution  p 0.60-0.78  it carries the load toward the dock door; camera tracks
 *   vas           p 0.78-1.00  it stops short of the door; camera settles on the carton
 *
 * Forklift path (origin, heading) is a chain of Hermite curves; distance
 * travelled (for the wheels) comes from arc-length tables built once.
 */
import * as THREE from 'three';
import { LAND, PORT, type Key } from './camera';
import { PICK } from './layout';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Rolls in already moving (off frame), slows to a stop at the pallet. */
const enterEase = (t: number) => 0.35 * t + 0.65 * smooth(t);

/** Fork heel to pallet centre along the heading, with the forks down (see Forklift.tsx sizes). */
export const LOAD_AHEAD = 1.04;

type V2 = [number, number];
const norm = (a: V2): V2 => {
  const l = Math.hypot(a[0], a[1]);
  return [a[0] / l, a[1] / l];
};

/* ------------------------------------------------------------ forklift path */

type Seg = { a: V2; b: V2; ta: V2; tb: V2; reverse: boolean; lut: number[] };

function herm(s: Seg, t: number, out: V2) {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  out[0] = h00 * s.a[0] + h10 * s.ta[0] + h01 * s.b[0] + h11 * s.tb[0];
  out[1] = h00 * s.a[1] + h10 * s.ta[1] + h01 * s.b[1] + h11 * s.tb[1];
  return out;
}
function hermD(s: Seg, t: number, out: V2) {
  const t2 = t * t;
  const d00 = 6 * t2 - 6 * t;
  const d10 = 3 * t2 - 4 * t + 1;
  const d01 = -6 * t2 + 6 * t;
  const d11 = 3 * t2 - 2 * t;
  out[0] = d00 * s.a[0] + d10 * s.ta[0] + d01 * s.b[0] + d11 * s.tb[0];
  out[1] = d00 * s.a[1] + d10 * s.ta[1] + d01 * s.b[1] + d11 * s.tb[1];
  return out;
}

/** Segment from pose a (heading ha) to pose b (heading hb); `k` scales the tangents. */
function seg(a: V2, ha: V2, b: V2, hb: V2, k: number, reverse = false): Seg {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * k;
  const sg = reverse ? -1 : 1;
  const s: Seg = { a, b, ta: [ha[0] * d * sg, ha[1] * d * sg], tb: [hb[0] * d * sg, hb[1] * d * sg], reverse, lut: [0] };
  const p0: V2 = [0, 0];
  const p1: V2 = [0, 0];
  herm(s, 0, p0);
  for (let i = 1; i <= 64; i++) {
    herm(s, i / 64, p1);
    s.lut.push(s.lut[i - 1] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
    p0[0] = p1[0];
    p0[1] = p1[1];
  }
  return s;
}
const lenAt = (s: Seg, t: number) => {
  const f = t * 64;
  const i = Math.min(63, Math.floor(f));
  return s.lut[i] + (s.lut[i + 1] - s.lut[i]) * (f - i);
};

const H_PICK: V2 = [Math.sin(PICK.yaw), Math.cos(PICK.yaw)];
export const P_PICK: V2 = [PICK.x - H_PICK[0] * LOAD_AHEAD, PICK.z - H_PICK[1] * LOAD_AHEAD];
const P_START: V2 = [13.6, 5.4];
const H_START: V2 = [-1, 0];
const P_BACK: V2 = [4.75, 5.05];
const H_BACK: V2 = norm([-0.75, -0.66]);
export const P_END: V2 = [1.55, 3.05];
export const H_END: V2 = norm([-0.55, -0.83]);

const ENTER = seg(P_START, H_START, P_PICK, H_PICK, 0.9);
const BACK = seg(P_PICK, H_PICK, P_BACK, H_BACK, 0.75, true);
const CARRY = seg(P_BACK, H_BACK, P_END, H_END, 0.8);
const SEGS = [ENTER, BACK, CARRY];
const DIST0 = [0, ENTER.lut[64], ENTER.lut[64] - BACK.lut[64]];

/** Scroll windows of the moves. */
export const T = {
  enter: [0.05, 0.36],
  lift: [0.4, 0.5],
  tilt: [0.45, 0.54],
  back: [0.53, 0.63],
  carry: [0.635, 0.84],
  highlight: [0.23, 0.29],
  highlightOff: [0.64, 0.7],
} as const;

export type ForkState = {
  x: number;
  z: number;
  yaw: number;
  /** Signed distance driven (m), for the wheels. */
  dist: number;
  lift: number;
  tilt: number;
  /** 0..1 how fast it is moving (beacon / work lights). */
  moving: number;
};

export type WarehouseState = {
  fork: ForkState;
  /** Location tag lit (0..1). */
  tag: number;
  /** The pallet rides on the forks from here on. */
  carried: boolean;
};

const tmp: V2 = [0, 0];
const tmpD: V2 = [0, 0];

function along(i: number, t: number, ease: number, f: ForkState) {
  const s = SEGS[i];
  herm(s, t, tmp);
  hermD(s, t, tmpD);
  f.x = tmp[0];
  f.z = tmp[1];
  let hx = tmpD[0];
  let hz = tmpD[1];
  if (s.reverse) {
    hx = -hx;
    hz = -hz;
  }
  f.yaw = Math.atan2(hx, hz);
  // wheels: forward distance minus what was reversed
  f.dist = DIST0[i] + (s.reverse ? -1 : 1) * lenAt(s, t);
  f.moving = Math.max(f.moving, ease);
}

export function warehouseState(p: number, out?: WarehouseState): WarehouseState {
  const st: WarehouseState = out ?? {
    fork: { x: 0, z: 0, yaw: 0, dist: 0, lift: 0, tilt: 0, moving: 0 },
    tag: 0,
    carried: false,
  };
  const f = st.fork;
  f.moving = 0;
  const e = win(p, T.enter[0], T.enter[1]);
  const b = win(p, T.back[0], T.back[1]);
  const c = win(p, T.carry[0], T.carry[1]);
  const busy = (w: number) => (w > 0 && w < 1 ? Math.sin(Math.PI * w) : 0);
  if (c > 0) along(2, smoother(c), busy(c), f);
  else if (b > 0) along(1, smooth(b), busy(b), f);
  else along(0, enterEase(e), busy(e), f);
  // lift to ~0.44 m; a little settle at the top
  const l = win(p, T.lift[0], T.lift[1]);
  f.lift = 0.22 * smoother(l);
  f.tilt = 0.7 * smooth(win(p, T.tilt[0], T.tilt[1]));
  st.carried = p >= T.lift[0];
  st.tag = smooth(win(p, T.highlight[0], T.highlight[1])) * (1 - smooth(win(p, T.highlightOff[0], T.highlightOff[1])));
  return st;
}

/* ------------------------------------------------------------ camera */

/** Non-uniform Catmull-Rom (Barry-Goldman) through keys at their p: C1 in p. */
export function spline(keys: Key[], p: number, pick: (k: Key) => [number, number, number] | number, out: number[]) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && p > keys[i + 1].p) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[i - 1];
  const k3 = keys[i + 2];
  const v = (k: Key) => {
    const x = pick(k);
    return typeof x === 'number' ? [x] : x;
  };
  const P1 = v(k1);
  const P2 = v(k2);
  const t1 = k1.p;
  const t2 = k2.p;
  const t0 = k0 ? k0.p : 2 * t1 - t2;
  const t3 = k3 ? k3.p : 2 * t2 - t1;
  const P0 = k0 ? v(k0) : P1.map((a, j) => 2 * a - P2[j]);
  const P3 = k3 ? v(k3) : P2.map((a, j) => 2 * a - P1[j]);
  const t = Math.min(t2, Math.max(t1, p));
  for (let j = 0; j < P1.length; j++) {
    const A1 = ((t1 - t) / (t1 - t0)) * P0[j] + ((t - t0) / (t1 - t0)) * P1[j];
    const A2 = ((t2 - t) / (t2 - t1)) * P1[j] + ((t - t1) / (t2 - t1)) * P2[j];
    const A3 = ((t3 - t) / (t3 - t2)) * P2[j] + ((t - t2) / (t3 - t2)) * P3[j];
    const B1 = ((t2 - t) / (t2 - t0)) * A1 + ((t - t0) / (t2 - t0)) * A2;
    const B2 = ((t3 - t) / (t3 - t1)) * A2 + ((t - t1) / (t3 - t1)) * A3;
    out[j] = ((t2 - t) / (t2 - t1)) * B1 + ((t - t1) / (t2 - t1)) * B2;
  }
  return out;
}

const a3 = [0, 0, 0];
const f1 = [0];
const lp = new THREE.Vector3();
const lt = new THREE.Vector3();
const pp = new THREE.Vector3();
const pt = new THREE.Vector3();

function framing(keys: Key[], p: number, pos: THREE.Vector3, tgt: THREE.Vector3) {
  spline(keys, p, (k) => k.position, a3);
  pos.set(a3[0], a3[1], a3[2]);
  spline(keys, p, (k) => k.target, a3);
  tgt.set(a3[0], a3[1], a3[2]);
  return spline(keys, p, (k) => k.fov, f1)[0];
}

/**
 * Place the camera for progress p and view aspect, landscape and portrait
 * paths blended across tablet aspects. `load` is the carried pallet's
 * centre: while it travels the aim leans toward it (camera tracks). `t`
 * adds a very slow handheld drift (0 under reduced motion).
 */
export function placeCamera(cam: THREE.PerspectiveCamera, p: number, aspect: number, load: THREE.Vector3 | null, t: number) {
  const fl = framing(LAND, p, lp, lt);
  const fp = framing(PORT, p, pp, pt);
  const k = smooth(clamp01((aspect - 0.62) / (1.25 - 0.62)));
  cam.position.lerpVectors(pp, lp, k);
  lt.lerpVectors(pt, lt, k);
  if (load) {
    // lean the aim with the load while it moves (keeps the frame purposeful)
    const w = 0.35 * smooth(win(p, 0.52, 0.62)) * (1 - smooth(win(p, 0.8, 0.92)));
    if (w > 0) {
      lp.copy(load);
      lp.y = lt.y;
      lp.x -= 1.6;
      lt.lerp(lp, w);
    }
  }
  if (t) {
    cam.position.x += Math.sin(t * 0.21) * 0.025;
    cam.position.y += Math.sin(t * 0.17 + 1) * 0.012;
  }
  cam.lookAt(lt);
  const fov = THREE.MathUtils.lerp(fp, fl, k);
  if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
    cam.fov = fov;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
}
