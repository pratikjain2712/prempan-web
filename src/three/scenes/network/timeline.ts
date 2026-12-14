/*
 * The network timeline as pure functions of section progress p (0..1 over
 * the pinned section), so reverse scrolling is exact:
 *
 *   0     the inventory end frame: India's dot map from above, Pune lit
 *   map   the last dots settle; the camera pulls back and tilts to a 3/4
 *         view while the raised map surface rises under the dots
 *   routes orange routes draw out of Pune along their paths (ROUTES_AT)
 *   pins  the location pins land (the hub first, each city as its route lands)
 *   tour  the camera travels across the routes (2-3 gentle moves); light
 *         pulses run along the drawn routes (clock, still under reduced motion)
 *   settle the camera comes down low toward the hub, warm light gathers there
 *         and the rest of the map dims for the closing delivery section
 */
import { PIN_AT, ROUTES_AT } from './layout';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/** Dot reveal value where the inventory scene leaves it (inventory/set.ts MAP_T_END), and fully revealed. */
export const DOTS_FROM = 0.135;
const DOTS_TO = 0.2;

export type NetState = {
  /** uProgress for the dot field (ripple completes). */
  dots: number;
  /** Raised surface 0..1 (rises out of the floor and fades in). */
  rise: number;
  /** Progress fed to the route shaders (they carry their own start / duration in p). */
  routes: number;
  /** Travelling light pulses along drawn routes 0..1. */
  flow: number;
  /** Warm light gathering at the hub 0..1. */
  warm: number;
  /** Overall map brightness (dims a little for the hand-off). */
  dim: number;
  /** Edge rim intensity 0..1. */
  rim: number;
};

export function netState(p: number): NetState {
  const dots = DOTS_FROM + (DOTS_TO - DOTS_FROM) * smooth(win(p, 0, 0.1));
  const rise = smooth(win(p, 0.07, 0.27));
  const flow = smooth(win(p, ROUTES_AT[1] - 0.02, ROUTES_AT[1] + 0.08));
  const warm = smooth(win(p, 0.8, 0.97));
  const dim = 1 - 0.25 * smooth(win(p, 0.84, 1));
  const rim = smooth(win(p, 0.14, 0.3));
  return { dots, rise, routes: p, flow, warm, dim, rim };
}

/** 0..1 landing of a pin that lands at `at`. */
export const pinLand = (p: number, at = PIN_AT.hub) => smooth(win(p, at, at + PIN_AT.dur));
