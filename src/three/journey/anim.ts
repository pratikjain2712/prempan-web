import * as THREE from 'three';

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Local 0..1 of `p` inside [a, b]. */
export const sub = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
export const in2 = (t: number) => t * t;
export const outBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return t <= 0 ? 0 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export interface CamKey {
  p: number;
  target: THREE.Vector3;
  dir: THREE.Vector3;
  /** Radius of the subject that must fit the short side of the frame. */
  r: number;
}

export const key = (p: number, t: [number, number, number], d: [number, number, number], r: number): CamKey => ({
  p,
  target: new THREE.Vector3(...t),
  dir: new THREE.Vector3(...d).normalize(),
  r,
});

/** Eased piecewise interpolation between camera keys (holds outside the ends). */
export function sampleCam(keys: CamKey[], p: number, target: THREE.Vector3, dir: THREE.Vector3) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = inOut(sub(p, a.p, b.p));
  target.lerpVectors(a.target, b.target, t);
  dir.lerpVectors(a.dir, b.dir, t).normalize();
  return lerp(a.r, b.r, t);
}

/** Piecewise-linear scalar keys. */
export function sampleScalar(keys: [number, number][], p: number) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [p0, v0] = keys[i];
    const [p1, v1] = keys[i + 1];
    if (p <= p1) return lerp(v0, v1, sub(p, p0, p1));
  }
  return keys[keys.length - 1][1];
}
