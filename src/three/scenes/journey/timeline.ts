/*
 * The carton journey as pure functions of scroll progress p (0..1 over the
 * pinned section). Everything the scene shows comes from journeyState(p),
 * so scrolling back plays it backwards exactly. Stage ranges follow beats.ts:
 *
 *   receive  0.00-0.17  the carton glides in on the inbound conveyor
 *   scan     0.17-0.33  it passes the arch: curtain sweeps, lamp and screen confirm
 *   store    0.33-0.50  it rolls onto the flow-rack lane; its location lights up
 *   pick     0.50-0.64  pick light flashes, the carton is lifted out onto the bench
 *   pack     0.64-0.82  flaps open, void fill, flaps close, tape, label; beauty hold
 *   dispatch 0.82-1.00  onto the outbound conveyor toward the warm dock door
 */
import * as THREE from 'three';
import { JOURNEY_KEYS } from './camera';
import { LANE_PITCH, SET, TOP, laneY } from './layout';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
const inOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Monotone cubic (Fritsch-Carlson) through (t, v) keys: smooth velocity,
 * never overshoots, so a carton slows into a hold and a camera never swings
 * past a pose.
 */
export function pchip(ts: number[], vs: number[]) {
  const n = ts.length;
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (ts[i + 1] - ts[i - 1])) / ((2 * ts[i + 1] - ts[i] - ts[i - 1]) / d[i - 1] + (ts[i + 1] + ts[i] - 2 * ts[i - 1]) / d[i]);
  // flat ends: holds start and finish at rest
  m[0] = 0;
  m[n - 1] = 0;
  return (t: number) => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0;
    while (i < n - 2 && t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i];
    const s = (t - ts[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

/* ------------------------------------------------------------ carton path */

const ARCH = SET.scanner.x;
const PICK_X = SET.rack.x1 - 0.3 - 0.04; // front face 4 cm short of the end stop
const BENCH_X = SET.packing.x;
const OUT_END = 4.7;

/** x along the line up to the pick hold (inbound, scan, lane). */
const xIn = pchip([0, 0.15, 0.2, 0.3, 0.37, 0.455], [-3.35, -2.2, -1.86, -0.84, -0.3, PICK_X]);

export type CartonState = { x: number; y: number; z: number; yaw: number; pitch: number };

function cartonAt(p: number): CartonState {
  if (p < 0.535) {
    const x = xIn(p);
    const k = smooth((x + 0.78) / 0.62);
    const y = lerp(TOP, laneY(1, x), k);
    return { x, y, z: 0, yaw: 0, pitch: k * LANE_PITCH };
  }
  const lift = smooth(win(p, 0.535, 0.56));
  const out = inOut(win(p, 0.558, 0.586));
  const place = inOut(win(p, 0.584, 0.622));
  const y0 = laneY(1, PICK_X);
  const yUp = y0 + 0.1;
  if (p < 0.8) {
    let x = lerp(PICK_X, 1.34, out);
    let y = lerp(y0, yUp, lift);
    x = lerp(x, BENCH_X, place);
    y = lerp(y, TOP, place) + Math.sin(place * Math.PI) * 0.035;
    const pitch = (1 - lift) * LANE_PITCH;
    // a small, careful turn while it is carried
    const yaw = Math.sin(clamp01((p - 0.556) / 0.066) * Math.PI) * 0.06;
    return { x, y, z: 0, yaw, pitch };
  }
  const slide = inOut(win(p, 0.8, 0.836));
  const travel = inOut(win(p, 0.834, 0.97));
  const x = lerp(lerp(BENCH_X, 2.95, slide), OUT_END, travel);
  return { x, y: TOP, z: 0, yaw: 0, pitch: 0 };
}

/* ------------------------------------------------------------ state */

const KEY = pchip([0.08, 0.25, 0.41, 0.56, 0.72, 0.92], [1.0, 0.62, 0.95, 1.0, 1.25, 0.8]);

export type JourneyState = {
  stage: number;
  carton: CartonState;
  pose: { open: number; taped: number; labelled: number };
  /** Void fill: 0 above the carton (hidden) .. 1 settled inside; visible while > 0 and the flaps are up. */
  fill: number;
  fillVisible: boolean;
  /** Tape dispenser: weight of the "in use" pose (0 = resting) and tape length it follows. */
  gun: { k: number; t: number };
  scanner: { scanning: number; done: boolean; sweep: number };
  /** Screen tick on the scanner post 0..1. */
  hmi: number;
  rack: { location: number; pick: number; picked: number };
  station: { light: number; printing: number };
  door: number;
  /** Follow key on the carton, overhead lamp at the active station. */
  key: number;
  station_i: number;
  /** Per overhead lamp 0..1 (floor pools and cones). */
  lamps: number[];
  /** Belt travel for the roller animation (metres). */
  beltIn: number;
  beltOut: number;
};

export function journeyState(p: number): JourneyState {
  const c = cartonAt(p);
  const stage = p < 0.17 ? 0 : p < 0.33 ? 1 : p < 0.5 ? 2 : p < 0.64 ? 3 : p < 0.82 ? 4 : 5;

  // packing sequence
  const open = Math.min(smooth(win(p, 0.645, 0.664)), 1 - smooth(win(p, 0.676, 0.69))) * 0.92;
  const fill = smooth(win(p, 0.655, 0.675));
  const taped = smooth(win(p, 0.69, 0.706));
  const labelled = smooth(win(p, 0.705, 0.719));
  const gunK = Math.min(smooth(win(p, 0.681, 0.69)), 1 - smooth(win(p, 0.706, 0.716)));

  // scanner: the curtain is on while the carton is inside the arch
  const dx = c.x - ARCH;
  const inside = clamp01(1 - (Math.abs(dx) - 0.3) / 0.22);
  const scanWin = win(p, 0.165, 0.19) * (1 - win(p, 0.33, 0.36));
  const done = dx > 0.36 && p < 0.5;
  const scanning = done ? 0 : Math.max(0.1 * scanWin, inside * scanWin);
  const hmi = smooth((dx - 0.3) / 0.12) * (1 - win(p, 0.48, 0.52));

  // flow rack: location strip from the moment the carton is on its lane; pick light flashes
  const location = smooth(win(p, 0.4, 0.45)) * (1 - smooth(win(p, 0.6, 0.63)));
  const flash = p >= 0.5 && p < 0.535 ? 0.55 + 0.45 * Math.cos(((p - 0.5) / 0.035) * Math.PI * 4) : 0;
  const pick = p < 0.5 ? 0 : p < 0.535 ? flash : 1 - smooth(win(p, 0.556, 0.58));
  const picked = smooth(win(p, 0.556, 0.566)) * (1 - smooth(win(p, 0.585, 0.61)));

  const door = smooth(win(p, 0.79, 0.95));
  const light = smooth(win(p, 0.6, 0.64)) * (1 - 0.7 * smooth(win(p, 0.84, 0.9)));
  const printing = win(p, 0.69, 0.697) * (1 - win(p, 0.708, 0.716));

  // the follow key: calmer for the scan (the curtain reads), brightest for the packing beauty shot
  const key = KEY(p) * (1 - 0.25 * door);

  const lamps = SET.lamps.map((l) => {
    const d = (c.x - l[0]) / 1.35;
    return 0.22 + 0.78 * Math.exp(-d * d);
  });
  lamps[4] *= 0.75 + 0.25 * (1 - door);

  // the nearest lamp drives the station light; index as a float for smooth moves
  let si = 0;
  for (let i = 0; i < SET.lamps.length - 1; i++) {
    const a = SET.lamps[i][0];
    const b = SET.lamps[i + 1][0];
    if (c.x >= a) si = i + clamp01((c.x - a) / (b - a));
  }

  return {
    stage,
    carton: c,
    pose: { open, taped, labelled },
    fill,
    fillVisible: p > 0.652 && p < 0.69,
    gun: { k: gunK, t: taped },
    scanner: { scanning, done, sweep: Math.sin(dx * 16) },
    hmi,
    rack: { location, pick, picked },
    station: { light, printing },
    door,
    key,
    station_i: si,
    lamps,
    beltIn: Math.min(c.x, -0.5) + 3.35,
    beltOut: Math.max(c.x - 2.95, 0),
  };
}

/* ------------------------------------------------------------ camera */

const K = JOURNEY_KEYS;
const T = K.map((k) => k.p);
const curve = (pick: (k: (typeof K)[number]) => number) => pchip(T, K.map(pick));
const CAM = {
  px: curve((k) => k.position[0]),
  py: curve((k) => k.position[1]),
  pz: curve((k) => k.position[2]),
  tx: curve((k) => k.target[0]),
  ty: curve((k) => k.target[1]),
  tz: curve((k) => k.target[2]),
  fov: curve((k) => k.fov),
};

const _t = new THREE.Vector3();

/**
 * Place the camera for progress p and view aspect. Poses are framed for a
 * square view: narrower views widen the vertical field of view so the width
 * is kept. `t` adds a very slow handheld drift (0 under reduced motion).
 */
export function placeCamera(cam: THREE.PerspectiveCamera, p: number, aspect: number, t: number) {
  cam.position.set(CAM.px(p), CAM.py(p), CAM.pz(p));
  _t.set(CAM.tx(p), CAM.ty(p), CAM.tz(p));
  if (t) {
    cam.position.x += Math.sin(t * 0.21) * 0.012;
    cam.position.y += Math.sin(t * 0.17 + 1) * 0.008;
  }
  cam.lookAt(_t);
  const f = CAM.fov(p);
  const fov = aspect < 1 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(f) / 2) / aspect)) : f;
  if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
    cam.fov = fov;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
}
