/*
 * The closing scene's timeline: everything is a pure function of scroll
 * progress p (0..1 over the pinned section), so scrolling back plays it
 * backwards exactly. Plain maths, no three.js.
 *
 *   p 0.00-0.05  a brief lift out of the night: the scene is already there
 *                (truck lit by the dock floodlight, the open box glowing
 *                warm, the carton on the track); the lamps come up full
 *   p 0.04-0.20  the signature carton rolls along the track to the lamp
 *   p 0.20-0.27  hero: it rests under the lamp, label to camera
 *   p 0.27-0.42  it rolls on, off the cantilevered end, into the truck,
 *                down beside the cartons already loaded
 *   p 0.42-0.49  the truck eases forward, clear of the dock
 *   p 0.45-0.60  the rear doors swing shut
 *   p 0.58-0.68  tail lamps come up full
 *   p 0.63-1.00  it drives off along the road; the camera follows briefly
 *   p 0.90-1.00  it recedes to two warm points; the road stays lit (no empty navy hold)
 */
import { BED, CARTON_PATH, TRACK, TRUCK } from './layout';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 2.6);

/** Wheel radius of the truck (PrempanTruck R). */
const WHEEL_R = 0.47;
/** Distance driven by the end of the section (m). */
const DRIVE = 70;

export const BEATS = {
  rise: [0, 0.05],
  enter: [0.04, 0.2],
  roll: [0.27, 0.42],
  creep: [0.42, 0.49],
  doors: [0.45, 0.6],
  tail: [0.58, 0.68],
  drive: [0.63, 1],
  settle: [0.9, 1],
} as const;

/** Distance driven down the road (after the pull-forward) at p. */
export function driveTravel(p: number) {
  const t = win(p, ...BEATS.drive);
  // pulls away gently, then holds its speed: t^2 up to t = 0.4, linear after (C1)
  const f = (t < 0.4 ? (t * t) / 0.8 : 0.2 + (t - 0.4)) / 0.8;
  return DRIVE * f;
}

/** How far the truck has moved forward (toward -z) at p. */
export function truckTravel(p: number) {
  return TRUCK.creep * smooth(win(p, ...BEATS.creep)) + driveTravel(p);
}

export type ClosingState = {
  /** Scene presence 0..1 (out of the night at the start). */
  rise: number;
  /** Settling into navy at the end 0..1. */
  settle: number;
  /** Signature carton: world position (docked frame, before the truck's travel) and whether it shows. */
  carton: { x: number; y: number; z: number; yaw: number; shown: boolean; loaded: boolean };
  truckZ: number;
  travel: number;
  doors: number;
  wheelSpin: number;
  /** Tail lamp level 0..1. */
  tail: number;
  /** Headlamp spill on the road 0..1. */
  head: number;
  /** Lamp intensities: dock lamp, cargo light, street lamps. */
  dockLamp: number;
  cargo: number;
  street: number;
  /** Dock floodlight / fill / rim level 0..1. */
  flood: number;
  /** Haze density. */
  fog: number;
  /** Soft warm halo in the haze at the open rear (strongest as the scene rises). */
  halo: number;
};

export function closingState(p: number, out?: ClosingState): ClosingState {
  const s =
    out ??
    ({
      carton: { x: 0, y: 0, z: 0, yaw: 0, shown: true, loaded: false },
    } as ClosingState);
  const rise = smooth(win(p, ...BEATS.rise));
  const settle = smooth(win(p, ...BEATS.settle));
  s.rise = rise;
  s.settle = settle;

  // carton: in along the track, rest, on into the truck
  const a = easeOut(win(p, ...BEATS.enter));
  const b = smooth(win(p, ...BEATS.roll));
  const { enter, hero, loaded } = CARTON_PATH;
  let z = enter + (hero - enter) * a + (loaded - hero) * b;
  // off the cantilevered end: down a hand's width onto the bed
  const drop = smooth(clamp01((TRACK.z1 - z) / (TRACK.z1 - loaded)));
  const y = TRACK.top + (BED - TRACK.top) * drop;
  // off the end it is pushed across to the left of the opening
  const x = TRACK.x + (CARTON_PATH.loadedX - TRACK.x) * drop;
  const travel = truckTravel(p);
  const doors = 1 - smooth(win(p, ...BEATS.doors));
  const isLoaded = b >= 1;
  z -= isLoaded ? travel : 0;
  s.carton.x = x;
  s.carton.yaw = CARTON_PATH.loadedYaw * drop;
  s.carton.y = y;
  s.carton.z = z;
  s.carton.loaded = isLoaded;
  // once the doors are shut it is out of sight (and out of the draw calls)
  s.carton.shown = doors > 0.004;

  s.travel = travel;
  s.truckZ = TRUCK.z - travel;
  s.doors = doors;
  s.wheelSpin = travel / WHEEL_R;
  const tail = smooth(win(p, ...BEATS.tail));
  s.tail = 0.28 + 0.72 * tail;
  s.head = tail;

  const lift = 0.7 + 0.3 * rise;
  s.dockLamp = lift * (1 - 0.4 * settle);
  s.flood = lift * (1 - 0.3 * settle);
  // the open truck glows from the very first frame (the hand-off from the map's warm light)
  // it stays lit until the doors are nearly shut
  s.cargo = (0.55 + 0.45 * smooth(win(p, 0, 0.1))) * (0.2 + 0.8 * smooth(clamp01(doors * 2.5)));
  s.street = lift * (1 - 0.3 * settle);
  const dark = 1 - rise;
  // a light haze only (it thickens again as the truck recedes into the night)
  s.fog = 0.022 + 0.012 * dark + 0.05 * settle * settle;
  s.halo = (0.12 + 0.35 * dark) * doors;
  return s;
}
