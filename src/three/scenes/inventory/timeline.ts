/*
 * The inventory timeline as pure functions of section progress p (0..1 over
 * the pinned section), so reverse scrolling is exact. Beats come from
 * demo.ts (INV_BEATS, PANEL_BEATS):
 *
 *   carton  the carton glides out of the dark, through the scanner arch, and
 *           stops in front of it, label to camera (the curtain reads it on
 *           the way through)
 *   scan    a light line sweeps the label twice, the status lamp turns white,
 *           a thin line of light rises out of the label
 *   emerge  the arch retracts into the floor; six panels travel up out of
 *           the scan point as lines of light and unfold into glass panels
 *           (thin sodium edge first, then the glass)
 *   reveal  (end of emerge into the tour) titles, then rows one by one, then
 *           the small bars and step tracks grow
 *   tour    the camera visits each panel in turn; the one in focus is
 *           brighter and lifts a little toward the camera
 *   toMap   the carton leaves; panels tilt flat, sink to the floor and break
 *           into dots while the India dot map ripples out from Pune and the
 *           camera rises to look down on it
 */
import { INV_BEATS, PANELS, PANEL_BEATS, panelAt } from './demo';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
const outCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

export type PanelState = {
  /** 0..1 travel from the scan point to the slot. */
  travel: number;
  /** 0..1 horizontal unfold (a line of light growing) then 0..1 vertical. */
  ux: number;
  uy: number;
  /** 0..1 content reveal (titles, rows, bars). */
  reveal: number;
  /** 0..1 emphasis (tour focus or the page's focus prop). */
  focus: number;
  /** 0..1 tilt flat and sink toward the map. */
  settle: number;
  /** 0..1 break into dots and fade. */
  dissolve: number;
};

export type InvState = {
  /** Carton travel 0..1 (eased), and its exit toward +x during toMap. */
  carton: number;
  cartonExit: number;
  /** The curtain is on while the carton passes and while it is read. */
  curtain: number;
  /** Label sweep line position 0..1 and its intensity. */
  sweep: number;
  sweepI: number;
  /** The read is complete (lamp turns white, label glows). */
  done: number;
  /** The arch retracts 0..1 into the floor. */
  retract: number;
  /** Threads of light from the label up to the panels. */
  threads: number;
  panels: PanelState[];
  /** Panel in focus during the tour, -1 outside it. */
  active: number;
  /** India map reveal 0..1. */
  map: number;
  /** Warm light pooled at the scan point. */
  glow: number;
};

const [c0, c1] = INV_BEATS.carton;
const [s0, s1] = INV_BEATS.scan;
const [e0, e1] = INV_BEATS.emerge;
const [t0, t1] = INV_BEATS.tour;
const [m0] = INV_BEATS.toMap;

/** Where along its path the carton crosses the arch (fraction of travel). */
export const CROSS_AT = 0.72;

export function invState(p: number, focusProp = -1): InvState {
  const carton = outCubic(win(p, c0, c1 + 0.01));
  const cartonExit = smooth(win(p, m0, m0 + 0.09));
  // curtain: on as the carton approaches and crosses, steady through the read, off after
  const pass = win(p, c0 + (c1 - c0) * 0.35, c1);
  const curtain = Math.min(1, pass * 3) * (1 - smooth(win(p, s1 - 0.01, s1 + 0.03)));
  // two passes of a sweep line across the label
  const sw = win(p, s0 + 0.01, s1 - 0.025);
  const sweep = sw < 0.5 ? sw * 2 : 2 - sw * 2;
  const sweepI = smooth(win(p, s0, s0 + 0.012)) * (1 - smooth(win(p, s1 - 0.03, s1 - 0.012)));
  const done = smooth(win(p, s1 - 0.03, s1 - 0.015));
  const retract = smooth(win(p, e0 - 0.005, e0 + 0.07));
  const threads = smooth(win(p, s1 - 0.02, e0 + 0.03)) * (1 - smooth(win(p, e1 - 0.02, e1 + 0.04)));

  const active = p >= t0 && p < t1 + 0.005 ? panelAt(p) : -1;
  const panels: PanelState[] = PANELS.map((pn, i) => {
    // emerge: staggered, centre-out
    const order = [1, 0, 2, 4, 3, 5][i] ?? i;
    const a = e0 + 0.008 + order * 0.011;
    const travel = smooth(win(p, a, a + 0.06));
    const ux = smooth(win(p, a + 0.03, a + 0.06));
    const uy = smooth(win(p, a + 0.055, a + 0.085));
    const reveal = win(p, a + 0.05, a + 0.05 + 0.075);
    // focus: the panel's own tour window, eased in and out
    const [fa, fb] = PANEL_BEATS[pn.id];
    const w = fb - fa;
    let focus = smooth(win(p, fa - w * 0.05, fa + w * 0.3)) * (1 - smooth(win(p, fb - w * 0.2, fb + w * 0.08)));
    if (i === PANELS.length - 1) focus = smooth(win(p, fa - w * 0.05, fa + w * 0.3)) * (1 - smooth(win(p, m0 + 0.01, m0 + 0.05)));
    if (focusProp >= 0) focus = Math.max(focus, i === focusProp ? 1 : 0);
    // toMap: staggered so the cluster folds down from the top row
    const st = m0 + 0.005 + (i < 3 ? 0 : 0.012) + Math.abs(i % 3 - 1) * 0.006;
    const settle = smooth(win(p, st, st + 0.075));
    const dissolve = win(p, st + 0.045, st + 0.11);
    return { travel, ux, uy, reveal, focus, settle, dissolve };
  });

  const map = win(p, m0 + 0.015, 1);
  const glow = smooth(win(p, s0 - 0.01, s0 + 0.03)) * (1 - 0.6 * smooth(win(p, e1, t0 + 0.05))) * (1 - smooth(win(p, m0, m0 + 0.06)));
  return { carton, cartonExit, curtain, sweep, sweepI, done, retract, threads, panels, active, map, glow };
}
