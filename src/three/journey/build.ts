/*
 * Procedural set pieces for the journey moment. Repeated parts are instanced,
 * static multi-part objects are merged into one vertex-coloured mesh.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './textures';

/* ---------- world layout (metres-ish) ---------- */
export const CARTON = { w: 0.56, h: 0.4, d: 0.42 };
export const ROLLER_TOP = 0.62;
export const CONVEYOR = { x0: -2.7, x1: 1.65, halfZ: 0.38 };
export const SCAN_X = 0.25;
export const SCAN_TOP = 1.58;
export const RACK = { bays: 9, x0: -4.5, bay: 1.0, front: -2.6, back: -3.6, levels: [0.12, 1.02, 1.92, 2.82, 3.72], height: 4.3 };
export const TARGET_BAY = 5; // x centre 1.0
export const TARGET_LEVEL = 1;
export const BENCH = { x: 3.4, z: 0.4, top: 0.88, w: 1.6, d: 0.8 };
export const TRUCK = { x: 6.8, rear: -1.0, len: 5.0, halfW: 1.15, floor: 1.15, roof: 3.45 };

export const deckTop = (level: number) => RACK.levels[level] + 0.045;

type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number];

/** All static steel (conveyor frame, scanner arch, rack, bench) as one InstancedMesh. */
export function buildStructure(): THREE.InstancedMesh {
  const boxes: Box[] = [];
  const STEEL = 0x2a3a52;
  const STEEL_D = 0x1b2638;
  const BEAM = 0x34445c;
  // Conveyor: rails + legs
  const { x0, x1, halfZ } = CONVEYOR;
  for (const s of [-1, 1]) {
    boxes.push([x0, x1, ROLLER_TOP - 0.1, ROLLER_TOP - 0.005, s * halfZ - 0.03, s * halfZ + 0.03, BEAM]);
    for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1])
      boxes.push([x - 0.03, x + 0.03, 0, ROLLER_TOP - 0.1, s * halfZ - 0.025, s * halfZ + 0.025, STEEL_D]);
  }
  // Scanner arch
  for (const s of [-1, 1]) boxes.push([SCAN_X - 0.04, SCAN_X + 0.04, ROLLER_TOP - 0.1, SCAN_TOP + 0.1, s * 0.5 - 0.04, s * 0.5 + 0.04, STEEL]);
  boxes.push([SCAN_X - 0.09, SCAN_X + 0.09, SCAN_TOP, SCAN_TOP + 0.12, -0.54, 0.54, STEEL]);
  // Rack: uprights, beams, decks
  const { bays, bay, front, back, levels, height } = RACK;
  for (let i = 0; i <= bays; i++) {
    const x = RACK.x0 + i * bay;
    for (const z of [front, back]) boxes.push([x - 0.035, x + 0.035, 0, height, z - 0.035, z + 0.035, STEEL]);
  }
  for (let b = 0; b < bays; b++) {
    const xa = RACK.x0 + b * bay + 0.035;
    const xb = xa + bay - 0.07;
    for (const y of levels) {
      for (const z of [front, back]) boxes.push([xa, xb, y - 0.045, y + 0.045, z - 0.025, z + 0.025, BEAM]);
      boxes.push([xa, xb, y + 0.035, y + 0.045, back, front, STEEL_D]);
    }
  }
  // Pack bench
  const B = BENCH;
  boxes.push([B.x - B.w / 2, B.x + B.w / 2, B.top - 0.05, B.top, B.z - B.d / 2, B.z + B.d / 2, 0x3a4454]);
  boxes.push([B.x - B.w / 2 + 0.05, B.x + B.w / 2 - 0.05, 0.25, 0.28, B.z - B.d / 2 + 0.05, B.z + B.d / 2 - 0.05, STEEL_D]);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = B.x + sx * (B.w / 2 - 0.06);
      const z = B.z + sz * (B.d / 2 - 0.06);
      boxes.push([x - 0.025, x + 0.025, 0, B.top - 0.05, z - 0.025, z + 0.025, STEEL_D]);
    }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, boxes.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  boxes.forEach((b, i) => {
    m.makeScale(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
    m.setPosition((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(b[6]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function buildRollers(low: boolean): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(0.035, 0.035, CONVEYOR.halfZ * 2 - 0.08, low ? 8 : 12, 1);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0x4d5868 });
  const step = 0.12;
  const n = Math.floor((CONVEYOR.x1 - CONVEYOR.x0 - 0.1) / step);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation(CONVEYOR.x0 + 0.08 + i * step, ROLLER_TOP - 0.035, 0);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/** Neighbouring cartons in the rack (and a few already in the truck). */
export function buildNeighbours(geo: THREE.BufferGeometry, mat: THREE.Material, low: boolean) {
  const r = rng(11);
  const mats: THREE.Matrix4[] = [];
  const tints: number[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const depths = low ? [(RACK.front + RACK.back) / 2] : [RACK.front - 0.26, RACK.back + 0.26];
  for (let b = 0; b < RACK.bays; b++)
    for (let l = 0; l < RACK.levels.length; l++) {
      if (b === TARGET_BAY && l === TARGET_LEVEL) continue;
      const cx = RACK.x0 + (b + 0.5) * RACK.bay;
      for (const ox of [-0.24, 0.24])
        for (const z of depths) {
          if (r() > 0.8) continue;
          let y = deckTop(l);
          const stacks = !low && l < 4 && r() < 0.35 ? 2 : 1;
          for (let k = 0; k < stacks; k++) {
            const w = 0.4 + r() * 0.05;
            const h = (stacks === 2 ? 0.3 : 0.32) + r() * 0.08;
            const d = low ? 0.62 + r() * 0.1 : 0.4 + r() * 0.05;
            s.set(w, h, d);
            e.set(0, (r() - 0.5) * 0.08, 0);
            q.setFromEuler(e);
            p.set(cx + ox + (r() - 0.5) * 0.03, y + h / 2, z + (r() - 0.5) * 0.04);
            mats.push(m.compose(p, q, s).clone());
            tints.push(0.32 + r() * 0.3);
            y += h + 0.002;
          }
        }
    }
  const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
  const c = new THREE.Color();
  mats.forEach((mm, i) => {
    mesh.setMatrixAt(i, mm);
    const t = tints[i];
    mesh.setColorAt(i, c.setRGB(t, t * 0.97, t * 0.93));
  });
  return mesh;
}

/* ---------- truck ---------- */
function colored(g: THREE.BufferGeometry, hex: number) {
  const col = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!g.index) throw new Error('expected indexed');
  return g;
}
function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return colored(g, hex);
}
function wheel(x: number, y: number, z: number, r: number, w: number, hex: number, seg: number) {
  const g = new THREE.CylinderGeometry(r, r, w, seg, 1);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return colored(g, hex);
}

export interface Truck {
  group: THREE.Group;
  doorL: THREE.Object3D;
  doorR: THREE.Object3D;
  tail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  tailPos: THREE.Vector3[];
}

export function buildTruck(doorTex: THREE.Texture, low: boolean): Truck {
  const T = TRUCK;
  const xl = T.x - T.halfW;
  const xr = T.x + T.halfW;
  const zr = T.rear;
  const zf = T.rear - T.len;
  const BODY = 0x33455f;
  const BODY_L = 0x3a4a62;
  const INNER = 0x141c28;
  const CHASSIS = 0x0b0f16;
  const TYRE = 0x07090d;
  const seg = low ? 12 : 20;
  const parts: THREE.BufferGeometry[] = [
    // shell
    box(xl, xl + 0.05, 1.05, T.roof, zf, zr, BODY),
    box(xr - 0.05, xr, 1.05, T.roof, zf, zr, BODY),
    box(xl, xr, T.roof - 0.05, T.roof, zf, zr, BODY),
    box(xl, xr, 1.0, T.floor, zf, zr, CHASSIS),
    box(xl, xr, 1.05, T.roof, zf - 0.05, zf, BODY),
    // dark liner so the open box reads as a deep interior
    box(xl + 0.05, xl + 0.07, T.floor, T.roof - 0.05, zf, zr - 0.1, INNER),
    box(xr - 0.07, xr - 0.05, T.floor, T.roof - 0.05, zf, zr - 0.1, INNER),
    box(xl + 0.05, xr - 0.05, T.roof - 0.07, T.roof - 0.05, zf, zr - 0.1, INNER),
    box(xl + 0.05, xr - 0.05, T.floor, T.roof - 0.05, zf, zf + 0.02, INNER),
    box(xl + 0.07, xr - 0.07, T.floor - 0.01, T.floor + 0.005, zf, zr - 0.05, 0x1d1a17),
    // rear frame
    box(xl - 0.02, xl + 0.12, 1.0, T.roof + 0.02, zr - 0.08, zr + 0.04, BODY_L),
    box(xr - 0.12, xr + 0.02, 1.0, T.roof + 0.02, zr - 0.08, zr + 0.04, BODY_L),
    box(xl - 0.02, xr + 0.02, T.roof - 0.16, T.roof + 0.04, zr - 0.08, zr + 0.04, BODY_L),
    box(xl - 0.02, xr + 0.02, 0.98, T.floor, zr - 0.08, zr + 0.05, 0x39475c),
    // roof marker strip
    box(xl + 0.3, xr - 0.3, T.roof + 0.04, T.roof + 0.06, zr - 0.06, zr + 0.02, 0x39475c),
    // chassis
    box(T.x - 0.75, T.x - 0.55, 0.72, 1.0, zf - 2.2, zr - 0.1, CHASSIS),
    box(T.x + 0.55, T.x + 0.75, 0.72, 1.0, zf - 2.2, zr - 0.1, CHASSIS),
    box(xl + 0.12, xr - 0.12, 0.38, 0.52, zr - 0.06, zr + 0.06, 0x2c394d),
    box(T.x - 0.7, T.x - 0.6, 0.45, 0.98, zr - 0.04, zr + 0.04, CHASSIS),
    box(T.x + 0.6, T.x + 0.7, 0.45, 0.98, zr - 0.04, zr + 0.04, CHASSIS),
    // plate
    box(T.x - 0.26, T.x + 0.26, 0.6, 0.74, zr + 0.06, zr + 0.08, 0x8a95a5),
    // mudflaps
    box(xl + 0.05, xl + 0.6, 0.18, 0.75, -2.55, -2.52, CHASSIS),
    box(xr - 0.6, xr - 0.05, 0.18, 0.75, -2.55, -2.52, CHASSIS),
    // cab (mostly lost in fog)
    box(xl + 0.08, xr - 0.08, 0.9, 3.0, zf - 2.1, zf - 0.15, 0x141e2d),
  ];
  for (const z of [-3.0, -4.15, zf - 1.3]) {
    const dual = z > zf;
    for (const s of [-1, 1]) {
      const xo = T.x + s * (T.halfW - 0.2);
      parts.push(wheel(xo, 0.48, z, 0.48, 0.3, TYRE, seg));
      parts.push(wheel(xo + s * 0.02, 0.48, z, 0.22, 0.31, 0x3a4658, seg));
      if (dual) parts.push(wheel(xo - s * 0.32, 0.48, z, 0.48, 0.28, TYRE, seg));
    }
  }
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  const body = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const group = new THREE.Group();
  group.add(body);

  // Doors: hinge pivots at outer edges, textured outer face, interior swatch elsewhere.
  const doorW = T.halfW - 0.12;
  const doorH = T.roof - 0.16 - T.floor;
  const doorMat = new THREE.MeshLambertMaterial({ map: doorTex });
  const makeDoor = (u0: number, u1: number, side: -1 | 1) => {
    const g = new THREE.BoxGeometry(doorW, doorH, 0.04);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      if (i >= 16 && i < 20) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
      else uv.setXY(i, 0.5, 0.5);
    }
    // pivot at the outer edge
    g.translate((-side * doorW) / 2, doorH / 2, 0.02);
    const pivot = new THREE.Object3D();
    pivot.position.set(T.x + side * (T.halfW - 0.1), T.floor, zr + 0.04);
    const mesh = new THREE.Mesh(g, doorMat);
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  };
  const doorL = makeDoor(0, 0.49, -1);
  const doorR = makeDoor(0.51, 1, 1);

  // Tail lights and indicators: one vertex-coloured basic mesh, brightness via material.color.
  const tparts = [
    box(xl + 0.14, xl + 0.4, 0.78, 0.92, zr + 0.04, zr + 0.08, 0xff2a14),
    box(xr - 0.4, xr - 0.14, 0.78, 0.92, zr + 0.04, zr + 0.08, 0xff2a14),
    box(xl + 0.14, xl + 0.4, 0.66, 0.76, zr + 0.04, zr + 0.08, 0xff8a1e),
    box(xr - 0.4, xr - 0.14, 0.66, 0.76, zr + 0.04, zr + 0.08, 0xff8a1e),
  ];
  const tgeo = mergeGeometries(tparts)!;
  tparts.forEach((p) => p.dispose());
  const tail = new THREE.Mesh(tgeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  group.add(tail);
  return {
    group,
    doorL,
    doorR,
    tail,
    tailPos: [new THREE.Vector3(xl + 0.27, 0.85, zr + 0.12), new THREE.Vector3(xr - 0.27, 0.85, zr + 0.12)],
  };
}

/* ---------- the sodium thread ---------- */
export function threadCurve() {
  const pts = [
    [-7, 0],
    [-0.6, 0],
    [1.0, 0],
    [0.95, -2.15],
    [1.9, -1.85],
    [3.4, 0.4],
    [5.4, 0.55],
    [6.8, -0.3],
    [6.8, -9],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
}

/**
 * Flat floor ribbon sampled at uniform curve t (so t maps linearly to control
 * points); uv.y runs across the width for an alpha falloff. drawRange reveals it.
 */
export function ribbon(curve: THREE.Curve<THREE.Vector3>, samples: number, width: number, y: number) {
  const pos = new Float32Array(samples * 2 * 3);
  const uv = new Float32Array(samples * 2 * 2);
  const idx: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const p = curve.getPoint(t);
    curve.getPoint(Math.min(1, t + 0.001), b);
    curve.getPoint(Math.max(0, t - 0.001), a);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * width * 0.5;
    const nz = (dx / len) * width * 0.5;
    pos.set([p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz], i * 6);
    uv.set([t, 0, t, 1], i * 4);
    if (i < samples - 1) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
