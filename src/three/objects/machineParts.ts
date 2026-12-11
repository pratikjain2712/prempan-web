/**
 * Small geometry toolkit shared by the truck, forklift and rack.
 *
 * Parts are added to a GeoBin under a material key with a transform; the bin
 * then merges everything that shares a key into one BufferGeometry, so each
 * material costs one draw call however many boxes and cylinders it holds.
 * Everything is built once per page (callers cache the result at module
 * level); quality decides segment counts.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { QUALITY } from '../core/quality';

export const HIGH = QUALITY === 'high';
/** Pick a segment count by quality. */
export const seg = (high: number, low: number) => (HIGH ? high : low);

export type V3 = [number, number, number];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Apply position / euler rotation / scale to a geometry in place. */
export function place(g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
  g.applyMatrix4(_m);
  return g;
}

/** Same attribute layout for everything so mergeGeometries never refuses. */
function normalise(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  n.clearGroups();
  n.morphAttributes = {};
  return n;
}

export class GeoBin<K extends string = string> {
  private bins = new Map<K, THREE.BufferGeometry[]>();

  add(k: K, g: THREE.BufferGeometry, p?: V3, r?: V3, s?: V3) {
    place(g, p, r, s);
    const list = this.bins.get(k) ?? [];
    list.push(normalise(g));
    this.bins.set(k, list);
    return this;
  }

  box(k: K, size: V3, p: V3, r?: V3) {
    return this.add(k, new THREE.BoxGeometry(size[0], size[1], size[2]), p, r);
  }

  /** Bevelled box; the radius is clamped so thin parts still build. */
  rbox(k: K, size: V3, radius: number, p: V3, r?: V3) {
    const rad = Math.min(radius, Math.min(size[0], size[1], size[2]) / 2 - 1e-4);
    return this.add(k, new RoundedBoxGeometry(size[0], size[1], size[2], seg(2, 1), rad), p, r);
  }

  /** Cylinder along Y unless rotated. */
  cyl(k: K, rTop: number, rBot: number, h: number, p: V3, r?: V3, n = seg(20, 10), open = false) {
    return this.add(k, new THREE.CylinderGeometry(rTop, rBot, h, n, 1, open), p, r);
  }

  /** A straight bar between two points (round or square section). */
  bar(k: K, a: V3, b: V3, thick: number, round = false) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = round ? new THREE.CylinderGeometry(thick / 2, thick / 2, len, seg(8, 5)) : new THREE.BoxGeometry(thick, len, thick);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q);
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const list = this.bins.get(k) ?? [];
    list.push(normalise(g));
    this.bins.set(k, list);
    return this;
  }

  /** One merged geometry per key. */
  build(): Partial<Record<K, THREE.BufferGeometry>> {
    const out: Partial<Record<K, THREE.BufferGeometry>> = {};
    for (const [k, list] of this.bins) {
      const g = mergeGeometries(list, false);
      if (!g) throw new Error(`merge failed for ${k}`);
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out[k] = g;
      list.forEach((x) => x.dispose());
    }
    this.bins.clear();
    return out;
  }
}

/**
 * A wheel as two lathed shells: tyre (rounded sidewalls, flat tread) and
 * rim (dished disc with hub). Axis is X, centred on the origin.
 */
export function wheelGeometries(radius: number, width: number, rimRatio = 0.58, dish = 0.35) {
  const n = seg(36, 18);
  const r = radius;
  const w = width / 2;
  const rr = r * rimRatio;
  // tyre cross-section (x = radial distance, y = axial), drawn outside-in
  const t: THREE.Vector2[] = [];
  const shoulder = Math.min(w * 0.55, r * 0.12);
  const arc = seg(6, 3);
  t.push(new THREE.Vector2(rr, -w * 0.82));
  t.push(new THREE.Vector2(r - shoulder, -w));
  for (let i = 1; i <= arc; i++) {
    const a = (i / arc) * (Math.PI / 2);
    t.push(new THREE.Vector2(r - shoulder + Math.sin(a) * shoulder, -w + shoulder - Math.cos(a) * shoulder));
  }
  for (let i = 0; i <= arc; i++) {
    const a = (i / arc) * (Math.PI / 2);
    t.push(new THREE.Vector2(r - shoulder + Math.cos(a) * shoulder, w - shoulder + Math.sin(a) * shoulder));
  }
  t.push(new THREE.Vector2(rr, w * 0.82));
  // inner lip so the tyre is closed when seen from the hub side
  t.push(new THREE.Vector2(rr * 0.98, w * 0.6));
  const tyre = new THREE.LatheGeometry(t, n);
  tyre.rotateZ(-Math.PI / 2);

  // rim: outer lip, dished face, hub boss (only the outer face is modelled)
  const d = width * dish;
  const m: THREE.Vector2[] = [
    new THREE.Vector2(rr * 0.98, -w * 0.6),
    new THREE.Vector2(rr * 1.02, w * 0.8),
    new THREE.Vector2(rr * 0.92, w * 0.78),
    new THREE.Vector2(rr * 0.86, w * 0.78 - d * 0.5),
    new THREE.Vector2(rr * 0.5, w * 0.78 - d * 0.7),
    new THREE.Vector2(rr * 0.42, w * 0.78 - d * 0.4),
    new THREE.Vector2(rr * 0.3, w * 0.78 - d * 0.25),
    new THREE.Vector2(rr * 0.26, w * 0.9 - d * 0.2),
    new THREE.Vector2(0.001, w * 0.9 - d * 0.2),
  ];
  const rim = new THREE.LatheGeometry(m, seg(28, 14));
  rim.rotateZ(-Math.PI / 2);
  // lathe winds so normals face outward for a +X axle after rotateZ(-90)
  return { tyre, rim };
}

/** Wheel nuts / studs ring, merged into the rim geometry's material bin. */
export function addNuts(bin: GeoBin, key: string, radius: number, count: number, x: number, size: number) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    bin.cyl(key, size, size, size * 1.6, [x, Math.cos(a) * radius, Math.sin(a) * radius], [0, 0, Math.PI / 2], 6);
  }
}

/** Material that follows the shared high/low pattern (Standard on high, Lambert on low). */
export function surfaceMaterial(p: THREE.MeshStandardMaterialParameters) {
  if (HIGH) return new THREE.MeshStandardMaterial(p);
  const { roughness: _r, metalness: _m, envMapIntensity: _e, ...rest } = p;
  return new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters);
}

/**
 * Copy the local transforms of `pivots` (empty groups the scenes animate)
 * into an instanced mesh, so many identical parts cost one draw call while
 * each stays individually movable by name.
 */
export function syncInstances(mesh: THREE.InstancedMesh, pivots: THREE.Object3D[], local?: THREE.Matrix4) {
  for (let i = 0; i < pivots.length; i++) {
    const o = pivots[i];
    o.updateMatrix();
    if (local) _m.multiplyMatrices(o.matrix, local);
    else _m.copy(o.matrix);
    mesh.setMatrixAt(i, _m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
