/*
 * The hero timeline as pure functions: scroll progress p (0..1 over the
 * pinned hero) gives the shutter pose and the camera; the intro clock
 * (lampsOn() 0..1) gives the lamp strike. Reverse scrolling is exact.
 *
 *   p 0.00-0.25  camera approaches (wide low three-quarter -> closer, more frontal)
 *   p 0.20-0.32  unlock: padlock pops, hasp drops, curtain jolts, light line under the rail
 *   p 0.30-0.75  curtain rolls up into the hood, warm light spills out
 *   p 0.25-0.70  camera creeps a few centimetres (keeps the frame alive)
 *   p 0.70-1.00  camera moves toward the opening to reveal the glimpse (never inside)
 */
import * as THREE from 'three';
import { LAND, PORT, type Path } from './camera';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export type HeroState = { approach: number; creep: number; push: number; unlock: number; open: number };

export function heroState(p: number): HeroState {
  return {
    approach: inOut(win(p, 0, 0.25)),
    creep: win(p, 0.25, 0.7),
    push: smooth(win(p, 0.7, 1)),
    unlock: win(p, 0.2, 0.32),
    open: smooth(win(p, 0.3, 0.75)),
  };
}

/* ------------------------------------------------------------ lamps */

/** [start, end, level] flicker pulses (seconds after the strike begins). */
const PULSES: [number, number, number][][] = [
  [
    [0.02, 0.07, 0.75],
    [0.11, 0.15, 0.35],
    [0.22, 0.3, 0.9],
  ],
  [
    [0.04, 0.08, 0.5],
    [0.17, 0.26, 0.85],
  ],
];
const STRIKE = 1.7; // lampsOn() spans this many seconds
const DELAY = [0, 0.1];

/**
 * Lamp output 0..1 and warm-up (0 deep red-orange, 1 full sodium) for lamp
 * i at intro progress `on` (lampsOn()). Brief flicker, then a quick warm-up.
 */
export function lampStrike(on: number, i: 0 | 1) {
  if (on >= 1) return { level: 1, warm: 1 };
  const t = on * STRIKE - DELAY[i];
  if (t <= 0) return { level: 0, warm: 0 };
  let level = 0;
  for (const [a, b, l] of PULSES[i]) if (t >= a && t < b) level = l;
  const ramp = smooth(clamp01((t - 0.36) / (1.2 - DELAY[i])));
  if (t >= 0.36) level = 0.4 + 0.6 * ramp;
  return { level, warm: ramp };
}

/* ------------------------------------------------------------ camera */

const pA = new THREE.Vector3();
const pB = new THREE.Vector3();
const tA = new THREE.Vector3();
const tB = new THREE.Vector3();
const v = (a: [number, number, number], out: THREE.Vector3) => out.set(a[0], a[1], a[2]);

function along(path: Path, s: HeroState, pos: THREE.Vector3, tgt: THREE.Vector3) {
  const { A, B, C, D } = path;
  pos.lerpVectors(v(A.position, pA), v(B.position, pB), s.approach);
  pos.lerp(v(C.position, pB), s.creep);
  pos.lerp(v(D.position, pB), s.push);
  tgt.lerpVectors(v(A.target, tA), v(B.target, tB), s.approach);
  tgt.lerp(v(C.target, tB), s.creep);
  tgt.lerp(v(D.target, tB), s.push);
  let fov = THREE.MathUtils.lerp(A.fov, B.fov, s.approach);
  fov = THREE.MathUtils.lerp(fov, C.fov, s.creep);
  return THREE.MathUtils.lerp(fov, D.fov, s.push);
}

const lp = new THREE.Vector3();
const lt = new THREE.Vector3();
const pp = new THREE.Vector3();
const pt = new THREE.Vector3();

/**
 * Place the camera for this state and view aspect. Landscape and portrait
 * framings blend across tablet aspects. `t` adds a very slow handheld drift
 * (0 under reduced motion).
 */
export function placeCamera(cam: THREE.PerspectiveCamera, s: HeroState, aspect: number, t: number) {
  const fl = along(LAND, s, lp, lt);
  const fp = along(PORT, s, pp, pt);
  const k = smooth(clamp01((aspect - 0.62) / (1.25 - 0.62)));
  cam.position.lerpVectors(pp, lp, k);
  lt.lerpVectors(pt, lt, k);
  if (t) {
    cam.position.x += Math.sin(t * 0.21) * 0.03;
    cam.position.y += Math.sin(t * 0.17 + 1) * 0.015;
  }
  cam.lookAt(lt);
  const fov = THREE.MathUtils.lerp(fp, fl, k);
  if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
    cam.fov = fov;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
}
