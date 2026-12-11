/*
 * Pallet build, scrubbed by the band phase (0..1, exact in reverse): the
 * signature cartons are set down layer by layer onto an empty pallet, then
 * stretch film climbs the stack in a spiral band behind a travelling film
 * roll. Used by the B2B hero pallet and by the C&F pallet that is then
 * loaded into the trailer.
 *
 * Pure functions of the phase, so scrolling back plays everything backwards.
 */
import * as THREE from 'three';
import { PALLET } from '../../objects/Pallet';
import { CARTON } from '../../objects/SignatureCarton';
import { surfFromRough, type Item } from '../warehouse/bake';
import { bx, item } from './set';

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** Phase windows of each island's build: load, wrap, then the forklift (B2B) or loading into the trailer (C&F). */
export const BUILD = {
  b2b: { load: [0.05, 0.55], wrap: [0.55, 0.85], fork: [0.85, 1] },
  cnf: { load: [0.05, 0.45], wrap: [0.45, 0.7], move: [0.7, 1] },
} as const;

/** Stretch film: Pallet.tsx's sleeve starts this high above the floor. */
export const FILM_BASE = 0.1;
/** Width of the film roll (m) and turns wound from the deck to the top (the last one a level turn round the top). */
const BAND_M = 0.5;
const TURNS = 5;

export type Slot = { x: number; y: number; z: number; ry: number };

/** Interlocked layers of five, as Pallet.tsx stacks them (pallet space, layer by layer). */
export function palletSlots(layers: number): Slot[] {
  const out: Slot[] = [];
  for (let l = 0; l < layers; l++) {
    const flip = l % 2 ? -1 : 1;
    const y = PALLET.h + l * CARTON.h + 0.0005;
    for (const x of [-0.4, 0, 0.4]) out.push({ x, y, z: -0.2 * flip, ry: (Math.PI / 2) * flip });
    for (const x of [-0.3, 0.3]) out.push({ x, y, z: 0.3 * flip, ry: flip > 0 ? 0 : Math.PI });
  }
  return out;
}

const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);
const _l = new THREE.Matrix4();

/**
 * Carton i of n at load progress `load` (0..1): each one grows in a little
 * above and in front of its place and settles down into it, about three on
 * the move at once, layer by layer. Writes frame * local into out.
 */
export function placeCarton(out: THREE.Matrix4, frame: THREE.Matrix4, s: Slot, i: number, n: number, load: number) {
  const c = clamp01((load * (n + 2) - i) / 3);
  if (c <= 0) return out.makeScale(0, 0, 0);
  const e = 1 - Math.pow(1 - c, 3);
  const g = smooth(c / 0.3);
  const r = 1 - e;
  _q.setFromAxisAngle(_y, s.ry + 0.22 * r);
  _p.set(s.x + 0.08 * r, s.y + 0.4 * r, s.z + 0.22 * r);
  const sc = 0.994 * (0.35 + 0.65 * g);
  _l.compose(_p, _q, _s.set(sc * g, g, sc * g));
  return out.multiplyMatrices(frame, _l);
}

/** Load progress, wrap progress and the last stage for an island's phase. */
export function stages(which: 'b2b' | 'cnf', p: number) {
  const B = BUILD[which];
  const last = which === 'b2b' ? BUILD.b2b.fork : BUILD.cnf.move;
  return { load: span(p, B.load[0], B.load[1]), wrap: smooth(span(p, B.wrap[0], B.wrap[1])), last: span(p, last[0], last[1]) };
}

/* ------------------------------------------------------------ film spiral */

/** Sleeve height (m) of a stack of `layers`. */
export const sleeveHeight = (layers: number) => PALLET.h + layers * CARTON.h + 0.006 - FILM_BASE;

/** Uniforms of the spiral wrap for a sleeve of this height; uWrap 0..1 is set per frame. */
export function spiralUniforms(layers: number, on: boolean) {
  return {
    uWrap: { value: 1 },
    uSpiral: { value: new THREE.Vector4(TURNS, BAND_M / sleeveHeight(layers), sleeveHeight(layers), on ? 1 : 0) },
  };
}

/**
 * GLSL for the film fragment shader: `spiral(loc)` returns (covered,
 * leading edge, second layer). loc is the sleeve's own position: x, z in
 * pallet space, y 0..1 up the sleeve. The roll has turned uWrap * TURNS
 * times; the band it lays climbs one rise per turn and makes a last level
 * turn round the top.
 */
export const SPIRAL_GLSL = /* glsl */ `
uniform float uWrap;
uniform vec4 uSpiral;
float spiralTop(float phi, float tot, float band) {
  float climb = tot - 6.2831853;
  return band * 0.5 + clamp(phi / climb, 0.0, 1.0) * (1.0 - band) + band * 0.5;
}
vec3 spiral(vec3 loc) {
  if (uSpiral.w < 0.5) return vec3(1.0, 0.0, 0.0);
  float TAU = 6.2831853;
  float tot = uSpiral.x * TAU;
  float band = uSpiral.y;
  float thr = uWrap * tot;
  float d = mod(thr - atan(loc.z, loc.x), TAU);
  float phi = thr - d;
  float top = spiralTop(phi, tot, band);
  float cov = step(0.0, phi) * step(loc.y, top);
  float phi2 = phi - TAU;
  float dbl = step(0.0, phi2) * step(loc.y, spiralTop(phi2, tot, band));
  float edgeW = 0.022 / uSpiral.z;
  float edge = cov * (1.0 - smoothstep(0.0, edgeW, top - loc.y)) * step(top, 0.999) * (1.0 - step(0.999, uWrap));
  return vec3(cov, edge, dbl);
}`;

/** Where the film roll is (pallet space, centre of the roll) at wrap progress w. */
export function rollPosition(layers: number, w: number, out: THREE.Vector3) {
  const tot = TURNS * Math.PI * 2;
  const band = BAND_M / sleeveHeight(layers);
  const th = w * tot;
  const h = band * 0.5 + clamp01(th / (tot - Math.PI * 2)) * (1 - band);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const a = PALLET.w / 2 + 0.006;
  const b = PALLET.d / 2 + 0.006;
  const t = Math.min(a / Math.max(Math.abs(c), 1e-4), b / Math.max(Math.abs(s), 1e-4)) + 0.14;
  return out.set(c * t, FILM_BASE + h * sleeveHeight(layers), s * t);
}

/** A hand film roll: clear film on a kraft core (centred on its origin). */
export function rollItems(): Item[] {
  const film = new THREE.CylinderGeometry(0.05, 0.05, BAND_M - 0.02, 14, 1);
  const core = new THREE.CylinderGeometry(0.022, 0.022, BAND_M + 0.08, 8, 1);
  return [item(film, '#c9d3de', [0.9, 0.85, 0, 0]), item(core, '#a87a4a', surfFromRough(0.9, 0))];
}

/* ------------------------------------------------------------ C&F loading */

/** Tail lift at the trailer's rear: plate size and the trailer floor. */
export const LIFT = { w: 2.0, d: 1.12, t: 0.06, z: 0.76, floor: 1.12, post: 1.05 } as const;

/** The tail-lift plate (centred on x = 0, z = 0, top at y = 0). */
export function liftPlateItems(): Item[] {
  const steel = surfFromRough(0.45, 0.75);
  return [
    item(bx(0, -LIFT.t / 2, 0, LIFT.w, LIFT.t, LIFT.d), '#59626e', steel),
    // brand-orange lip along the outer edge
    item(bx(0, -LIFT.t / 2, LIFT.d / 2 - 0.02, LIFT.w, LIFT.t + 0.008, 0.04), '#FF7A1A', surfFromRough(0.5, 0.3)),
  ];
}

/** The lift's two guide posts beside the rear frame (static, island space). */
export function liftPostItems(): Item[] {
  const s = surfFromRough(0.55, 0.6);
  return [-1, 1].map((sx) => item(bx(sx * LIFT.post, LIFT.floor / 2, LIFT.z - LIFT.d / 2 + 0.06, 0.07, LIFT.floor, 0.07), '#2a323d', s));
}

/**
 * The C&F pallet's way into the trailer over the last stage (m 0..1): it
 * slides across onto the tail lift, rides it up to the trailer floor and is
 * pushed in. Returns the pallet's place (island space) and the plate height.
 */
export function carryPose(m: number, from: { x: number; z: number; yaw: number }, toZ: number, out: { pos: THREE.Vector3; yaw: number; plate: number }) {
  const a = smooth(m / 0.34);
  const b = smooth((m - 0.36) / 0.3);
  const c = smooth((m - 0.68) / 0.32);
  const plate = b * (LIFT.floor - LIFT.t) + LIFT.t;
  const x = from.x + (0 - from.x) * a;
  const z = from.z + (LIFT.z - from.z) * a + (toZ - LIFT.z) * c;
  // stepping up onto the plate as it crosses its edge (pallet half width 0.6)
  const on = smooth((LIFT.w / 2 + 0.6 - x) / 0.25);
  out.pos.set(x, b > 0 ? plate : LIFT.t * on, z);
  out.yaw = from.yaw * (1 - a);
  out.plate = plate;
  return out;
}
