/*
 * Procedural parts of the warehousing set (world metres, see layout.ts):
 * floor, dock door surround (rolled shutter hood, guides, leveller, dock
 * face, bollards, control box), the two sodium lamps, their light cones and
 * glows, dust motes and the yard backdrop. Solid parts are returned as bake
 * items (colour + surface per part) and end up in the one static mesh.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DOOR, LAMPS, YARD_Y, WALL } from './layout';
import { surfFromRough, type Item, type Surf } from './bake';
import { QUALITY } from '../../core/quality';

const LOW = QUALITY === 'low';
/** Never drawn: bake items carry their own colour and surface. */
const PLAIN = new THREE.MeshStandardMaterial();
const PLAIN2 = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
const I = new THREE.Matrix4();

const PAINT = surfFromRough(0.5, 0.3);
const STEEL = surfFromRough(0.4, 0.8);
const RUBBER = surfFromRough(0.85, 0);
const CONC = surfFromRough(0.95, 0);
const LENS: Surf = [0, 1, 0, 1];

function item(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | [number, number, number], surf: Surf): Item {
  const c = Array.isArray(color) ? new THREE.Color(color[0], color[1], color[2]) : new THREE.Color(color);
  return { geometry: g, matrix: I, material: PLAIN, color: c, surf };
}
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};
const cyl = (x: number, y: number, z: number, r: number, h: number, seg: number, r2 = r) => {
  const g = new THREE.CylinderGeometry(r, r2, h, seg, 1);
  g.translate(x, y, z);
  return g;
};

/** Dock surround and lamp housings, as bake items. */
export function dockItems(): Item[] {
  const { halfW, h } = DOOR;
  const it: Item[] = [];
  const seg = LOW ? 10 : 18;
  // dock face below the threshold (the yard is a dock height down) and its steel nosing
  it.push(item(box(0, YARD_Y / 2, -0.12, halfW * 2 + 0.6, -YARD_Y, 0.24), '#4a4740', CONC));
  it.push(item(box(0, -0.03, -0.02, halfW * 2 + 0.1, 0.06, 0.06), '#3a4048', STEEL));
  // dock bumpers
  for (const s of [-1, 1]) it.push(item(box(s * 1.05, -0.32, -0.3, 0.26, 0.46, 0.14), '#101113', RUBBER));
  // leveller plate with yellow toe guards
  it.push(item(box(0, 0.007, 0.95, 2.3, 0.014, 1.9), '#3b4149', STEEL));
  for (const s of [-1, 1]) it.push(item(box(s * 1.16, 0.03, 0.95, 0.03, 0.06, 1.9), '#b48a20', PAINT));
  // shutter: guides, rolled-up curtain in its hood (inside, above the opening)
  for (const s of [-1, 1]) {
    it.push(item(box(s * (halfW + 0.05), h / 2 + 0.25, 0.07, 0.1, h + 0.5, 0.12), '#2a3139', PAINT));
    it.push(item(box(s * (halfW + 0.16), h / 2, 0.012, 0.06, h + 0.2, 0.024), '#232930', PAINT));
  }
  const hood = new THREE.CylinderGeometry(0.3, 0.3, halfW * 2 + 0.3, LOW ? 12 : 24, 1);
  hood.rotateZ(Math.PI / 2);
  hood.translate(0, h + 0.34, 0.34);
  it.push(item(hood, '#2c333c', PAINT));
  for (const s of [-1, 1]) it.push(item(box(s * (halfW + 0.17), h + 0.34, 0.34, 0.03, 0.66, 0.66), '#232930', PAINT));
  // bottom rail of the rolled curtain peeping under the hood
  it.push(item(box(0, h + 0.03, 0.08, halfW * 2, 0.06, 0.05), '#39414b', PAINT));
  // bollards each side of the door, inside
  for (const s of [-1, 1]) {
    const x = s * (halfW + 0.4);
    const z = 0.55;
    it.push(item(cyl(x, 0.52, z, 0.1, 1.04, seg), '#b48a20', PAINT));
    it.push(item(cyl(x, 1.055, z, 0.07, 0.03, seg, 0.1), '#8c6a18', PAINT));
    it.push(item(cyl(x, 0.8, z, 0.102, 0.11, seg), '#121418', PAINT));
    it.push(item(cyl(x, 0.55, z, 0.102, 0.11, seg), '#121418', PAINT));
    it.push(item(cyl(x, 0.012, z, 0.16, 0.024, seg), '#3a3f46', STEEL));
  }
  // dock control box left of the door, with an amber pilot light
  it.push(item(box(-(halfW + 0.55), 1.45, 0.08, 0.36, 0.5, 0.14), '#3d4651', PAINT));
  it.push(item(box(-(halfW + 0.55), 1.72, 0.09, 0.4, 0.03, 0.18), '#2a3038', PAINT));
  it.push(item(box(-(halfW + 0.44), 1.58, 0.155, 0.05, 0.05, 0.02), [0.9, 0.35, 0.05], LENS));
  it.push(item(box(-(halfW + 0.55), 0.62, 0.04, 0.04, 1.2, 0.04), '#2a3038', PAINT));
  // wall-pack by the door: housing, visor, lens, back plate, conduit
  {
    const [x, y, z] = LAMPS.dock;
    it.push(item(box(x, y + 0.12, z - 0.04, 0.4, 0.22, 0.3), '#1c2128', PAINT));
    it.push(item(box(x, y + 0.25, z - 0.06, 0.44, 0.035, 0.36), '#2d343d', PAINT));
    it.push(item(box(x, y + 0.005, z - 0.03, 0.32, 0.025, 0.2), [1.5, 0.52, 0.13], LENS));
    it.push(item(box(x, y + 0.12, 0.05, 0.22, 0.32, 0.1), '#232930', PAINT));
    it.push(item(box(x, (y + 0.28 + WALL.top - 0.27) / 2, 0.035, 0.04, WALL.top - 0.27 - y - 0.28, 0.04), '#2a3038', PAINT));
  }
  // high-bay over the aisle: reflector, gear box, drop rod
  {
    const [x, y, z] = LAMPS.bay;
    const refl = new THREE.CylinderGeometry(0.16, 0.34, 0.3, LOW ? 14 : 28, 1, true);
    refl.translate(x, y + 0.17, z);
    it.push({ ...item(refl, '#2a3038', PAINT), material: PLAIN2 });
    it.push(item(cyl(x, y + 0.42, z, 0.15, 0.22, LOW ? 10 : 16), '#1c2128', PAINT));
    it.push(item(cyl(x, y + 0.03, z, 0.31, 0.02, LOW ? 14 : 28), [1.5, 0.52, 0.13], LENS));
    it.push(item(cyl(x, (y + 0.5 + 9) / 2, z, 0.012, 9 - y - 0.5, 6), '#20252c', PAINT));
  }
  return it;
}

export function floorGeometry() {
  const g = new THREE.PlaneGeometry(WALL.x1 + 6 - WALL.x0, 28);
  g.rotateX(-Math.PI / 2);
  g.translate((WALL.x0 + WALL.x1 + 6) / 2, 0, 14);
  return g;
}

/** Back-faced box beyond the door (its near face is culled). */
export function yardGeometry() {
  const x0 = -16;
  const x1 = 12;
  const z0 = -22;
  const top = 10;
  const g = new THREE.BoxGeometry(x1 - x0, top - YARD_Y, -z0);
  g.translate((x0 + x1) / 2, (top + YARD_Y) / 2, z0 / 2 - 0.01);
  return g;
}

/** A vertical sheet of warm haze in the yard, just past the dock face. */
export function hazeGeometry() {
  const g = new THREE.PlaneGeometry(DOOR.halfW * 2 + 6, 6.5);
  g.translate(-0.6, YARD_Y + 3.25, -2.6);
  return g;
}

const LAMP_LIST = [LAMPS.bay, LAMPS.dock];
const AXIS = new THREE.Vector3(...LAMPS.axis).normalize();
const CONE_LEN = [5.6, 3.6];

/** One open cone under each lamp, attribute `lamp` 0 / 1 (opening-scene cone material). */
export function coneGeometry() {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), AXIS);
  const parts = LAMP_LIST.map((p, i) => {
    const r0 = i === 0 ? 0.3 : 0.15;
    const g = new THREE.CylinderGeometry(r0, i === 0 ? 1.7 : 1.25, CONE_LEN[i], 28, 1, true);
    g.applyQuaternion(q);
    const c = new THREE.Vector3(...p).addScaledVector(AXIS, CONE_LEN[i] / 2 + 0.02);
    g.translate(c.x, c.y, c.z);
    const n = g.getAttribute('position').count;
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(n).fill(i), 1));
    return g;
  });
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  return g;
}

/** Camera-facing glow quads: core + halo per lamp (opening-scene glow material). */
export function glowGeometry() {
  const centre: number[] = [];
  const corner: number[] = [];
  const size: number[] = [];
  const lamp: number[] = [];
  const kind: number[] = [];
  const idx: number[] = [];
  const quad = (c: THREE.Vector3, s: number, li: number, k: number) => {
    const base = centre.length / 3;
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centre.push(c.x, c.y, c.z);
      corner.push(cx, cy);
      size.push(s);
      lamp.push(li);
      kind.push(k);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  LAMP_LIST.forEach((p, i) => {
    const c = new THREE.Vector3(p[0], p[1] - 0.03, p[2] + (i === 1 ? 0.04 : 0));
    quad(c, i === 0 ? 2.3 : 1.9, i, 1);
    quad(c, i === 0 ? 0.62 : 0.5, i, 0);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('centre', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('gsize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1, 4, 1.5), 9);
  return g;
}

/** Dust: motes in the two lamp cones (zone 0) and in the door light (zone 1). */
export function dustGeometry(n: number) {
  const p = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const zone = new Float32Array(n);
  let s = 29;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const side = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(AXIS, side).normalize();
  for (let i = 0; i < n; i++) {
    seed[i] = r();
    if (i % 3 === 2) {
      zone[i] = 1;
      p.set([(r() - 0.5) * DOOR.halfW * 2.2, 0.2 + r() * 2.4, 0.3 + r() * 3.2], i * 3);
      continue;
    }
    const li = i % 2;
    const t = 0.1 + r() * 0.8;
    const rad = (0.2 + 1.3 * t) * Math.sqrt(r()) * 0.85;
    const a = r() * Math.PI * 2;
    const pt = new THREE.Vector3(...LAMP_LIST[li]).addScaledVector(AXIS, t * CONE_LEN[li]).addScaledVector(side, Math.cos(a) * rad).addScaledVector(up, Math.sin(a) * rad);
    p.set([pt.x, pt.y, pt.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('zone', new THREE.BufferAttribute(zone, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(2, 2, 2), 10);
  return g;
}
