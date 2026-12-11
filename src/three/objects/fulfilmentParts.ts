/**
 * Geometry and material helpers shared by the fulfilment-line objects
 * (signature carton, pallet, conveyor, scanner). Everything here is built
 * once per page and cached by the caller; quality decides segment counts.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { QUALITY } from '../core/quality';

export const HI = QUALITY === 'high';
export type Vec3 = [number, number, number];

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
/** 0..1 progress of `p` through the window [a, b]. */
export const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const num = (v: number | boolean | undefined, dflt = 0) => (v === undefined ? dflt : typeof v === 'boolean' ? (v ? 1 : 0) : v);

/** Same attribute layout (position, normal, uv) so merges never refuse. */
export function tidy(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  n.clearGroups();
  return n;
}

export function merge(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list.map(tidy), false);
  if (!g) throw new Error('fulfilmentParts: merge failed');
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

/** Move / rotate a geometry in place. */
export function place(g: THREE.BufferGeometry, p: Vec3 = [0, 0, 0], r: Vec3 = [0, 0, 0]) {
  _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  g.applyMatrix4(_m.compose(_v.set(p[0], p[1], p[2]), _q, _s));
  return g;
}

/** Bevelled box centred on `p`. Low quality gets a single chamfer. */
export function rbox(w: number, h: number, d: number, r: number, p: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], seg = HI ? 2 : 1) {
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return place(tidy(new RoundedBoxGeometry(w, h, d, seg, Math.max(rr, 1e-4))), p, rot);
}

export function cyl(rTop: number, rBot: number, h: number, radial: number, p: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], open = false) {
  return place(tidy(new THREE.CylinderGeometry(rTop, rBot, h, radial, 1, open)), p, rot);
}

/**
 * Flat quad facing `n`, centred on `c`, half sizes sw (along up x n, the
 * viewer's right) and sh (along up). UV rect [u0, v0, u1, v1].
 */
export function quad(c: Vec3, n: Vec3, up: Vec3, sw: number, sh: number, uv: [number, number, number, number] = [0, 0, 1, 1]) {
  const N = new THREE.Vector3(...n).normalize();
  const U = new THREE.Vector3(...up).normalize();
  const R = new THREE.Vector3().crossVectors(U, N).normalize();
  const C = new THREE.Vector3(...c);
  const a = C.clone().addScaledVector(R, -sw).addScaledVector(U, -sh);
  const b = C.clone().addScaledVector(R, sw).addScaledVector(U, -sh);
  const cc = C.clone().addScaledVector(R, sw).addScaledVector(U, sh);
  const d = C.clone().addScaledVector(R, -sw).addScaledVector(U, sh);
  const [u0, v0, u1, v1] = uv;
  const pos = [a, b, cc, a, cc, d].flatMap((v) => [v.x, v.y, v.z]);
  const uvs = [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [N.x, N.y, N.z]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/** Keep only the triangles for which `keep(a, b, c)` (vertex indices) is true. */
export function filterTriangles(g: THREE.BufferGeometry, keep: (pos: THREE.BufferAttribute, nor: THREE.BufferAttribute, i: number) => boolean) {
  const src = tidy(g);
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const nor = src.getAttribute('normal') as THREE.BufferAttribute;
  const uv = src.getAttribute('uv') as THREE.BufferAttribute;
  const P: number[] = [];
  const Nn: number[] = [];
  const U: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    if (!keep(pos, nor, i)) continue;
    for (let k = i; k < i + 3; k++) {
      P.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      Nn.push(nor.getX(k), nor.getY(k), nor.getZ(k));
      U.push(uv.getX(k), uv.getY(k));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return out;
}

type Std = THREE.MeshStandardMaterialParameters;
/** Same high/low pattern as core/materials.ts: Standard on desktop, Lambert on phones. */
export function surfaceMaterial(p: Std): THREE.Material {
  if (HI) return new THREE.MeshStandardMaterial(p);
  const { roughness: _r, metalness: _m2, envMapIntensity: _e2, ...rest } = p;
  return new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters);
}

/**
 * Code-drawn texture for this file family. Redrawn once web fonts are ready
 * so any lettering uses Manrope rather than the fallback.
 */
export function drawnTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const paint = () => {
    g.clearRect(0, 0, w, h);
    draw(g, w, h);
  };
  paint();
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = HI ? 4 : 1;
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  fonts?.ready.then(() => {
    paint();
    t.needsUpdate = true;
  });
  return t;
}

export function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Cache a value per module, built on first use (after the DOM exists). */
export function once<T>(make: () => T) {
  let v: T | undefined;
  return () => (v ??= make());
}
