/*
 * Procedural geometry for the hero bay. Repeated parts are merged into a
 * handful of meshes with per-vertex colour + emissive flag.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Bay dimensions (metres). */
export const BAY = {
  halfW: 2.3,
  doorH: 4.4,
  wallTop: 7.2,
  lampX: 3.2,
  lampY: 5.18,
  lampZ: 0.3,
  shutterZ: 0.13,
  hoodR: 0.42,
  hoodZ: 0.2,
};

const tmpColor = new THREE.Color();

function tag(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | [number, number, number], emit = 0) {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const em = new Float32Array(n).fill(emit);
  const [r, gg, b] = Array.isArray(color) ? color : (tmpColor.set(color), [tmpColor.r, tmpColor.g, tmpColor.b]);
  for (let i = 0; i < n; i++) {
    col[i * 3] = r;
    col[i * 3 + 1] = gg;
    col[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('emit', new THREE.BufferAttribute(em, 1));
  return g;
}

export function box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation | [number, number, number], emit = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return tag(g, color, emit);
}

function cyl(x: number, y: number, z: number, r: number, h: number, color: THREE.ColorRepresentation, seg = 14) {
  const g = new THREE.CylinderGeometry(r, r, h, seg, 1);
  g.translate(x, y, z);
  return tag(g, color);
}

function plane(w: number, h: number, m: THREE.Matrix4, color: THREE.ColorRepresentation | [number, number, number], emit = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  g.applyMatrix4(m);
  return tag(g, color, emit);
}

const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((p) => p.toNonIndexed()), false)!;

/** Trims, plinth, guides, hood drum, lamp housings + lenses, bollards. */
export function solids(low: boolean) {
  const { halfW, doorH, wallTop, lampX, lampY, lampZ, hoodR, hoodZ } = BAY;
  const parts: THREE.BufferGeometry[] = [];
  const concrete = '#77736b';
  const steel = '#2f3640';
  // plinth either side of the opening
  const pl = 25 - (halfW + 0.2);
  parts.push(box(-(halfW + 0.2) - pl / 2, 0.27, 0.05, pl, 0.54, 0.16, concrete));
  parts.push(box(halfW + 0.2 + pl / 2, 0.27, 0.05, pl, 0.54, 0.16, concrete));
  // fascia / gutter at the eave
  parts.push(box(0, wallTop - 0.12, 0.16, 50, 0.3, 0.34, '#1c222a'));
  parts.push(box(0, wallTop + 0.05, 0.3, 50, 0.08, 0.1, '#3a424c'));
  // guide channels and jamb plates
  for (const s of [-1, 1]) {
    parts.push(box(s * (halfW + 0.08), (doorH + 0.05) / 2, 0.12, 0.16, doorH + 0.05, 0.22, steel));
    parts.push(box(s * (halfW + 0.24), (doorH + 0.05) / 2, 0.03, 0.18, doorH + 0.05, 0.06, '#4b5360'));
    // hood end plates
    parts.push(box(s * (halfW + 0.33), doorH + hoodR, hoodZ + 0.02, 0.05, hoodR * 2.1, 0.7, '#262c34'));
  }
  // threshold steel angle
  parts.push(box(0, 0.012, 0.18, halfW * 2 + 0.3, 0.025, 0.12, '#3c434c'));
  // hood drum
  const hood = new THREE.CylinderGeometry(hoodR, hoodR, halfW * 2 + 0.62, 28, 1);
  hood.rotateZ(Math.PI / 2);
  hood.scale(1, 1, 0.78);
  hood.translate(0, doorH + hoodR, hoodZ);
  parts.push(tag(hood, '#535c67'));
  // a seam band on the hood
  const band = new THREE.CylinderGeometry(hoodR + 0.006, hoodR + 0.006, 0.05, 28, 1, true);
  band.rotateZ(Math.PI / 2);
  band.scale(1, 1, 0.78);
  band.translate(-0.8, doorH + hoodR, hoodZ);
  parts.push(tag(band, '#2a3038'));
  // lamps: housing, lens, conduit
  for (const s of [-1, 1]) {
    const x = s * lampX;
    parts.push(box(x, lampY + 0.14, lampZ - 0.02, 0.44, 0.26, 0.34, '#1d2229'));
    parts.push(box(x, lampY + 0.29, lampZ - 0.05, 0.48, 0.04, 0.4, '#2c333c'));
    parts.push(box(x, lampY + 0.005, lampZ, 0.36, 0.03, 0.24, [3.2, 1.0, 0.22], 1));
    parts.push(box(x, (lampY + 0.3 + wallTop - 0.26) / 2, 0.035, 0.045, wallTop - 0.26 - lampY - 0.3, 0.045, '#2a3038'));
    parts.push(box(x, lampY + 0.14, 0.06, 0.2, 0.18, 0.12, '#262c34'));
  }
  if (!low) {
    // bollards
    for (const s of [-1, 1]) {
      const x = s * (halfW + 0.65);
      parts.push(cyl(x, 0.5, 0.85, 0.11, 1.0, '#b98d1e'));
      parts.push(cyl(x, 0.78, 0.85, 0.113, 0.12, '#15181c'));
      parts.push(cyl(x, 0.52, 0.85, 0.113, 0.12, '#15181c'));
      parts.push(cyl(x, 0.02, 0.85, 0.17, 0.04, '#3a3f46'));
    }
    // electrical box on the wall left of the bay
    parts.push(box(-(halfW + 1.25), 1.55, 0.09, 0.46, 0.6, 0.16, '#3d4651'));
    parts.push(box(-(halfW + 1.25), 1.85, 0.1, 0.5, 0.03, 0.2, '#2a3038'));
    parts.push(box(-(halfW + 1.25), 0.95 + (1.25 - 0.55) / 2 - 0.4, 0.04, 0.05, 0.6, 0.05, '#2a3038'));
  }
  return merge(parts);
}

/** Ribbed shutter curtain: hard grooves between convex slats. */
export function shutterGeometry(width: number, height: number, slats: number, rail: number) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const x0 = -width / 2;
  const x1 = width / 2;
  const push = (y: number, z: number, ny: number, nz: number) => {
    const l = Math.hypot(ny, nz);
    for (const x of [x0, x1]) {
      pos.push(x, y, z);
      nor.push(0, ny / l, nz / l);
      uv.push((x - x0) / width, y / height);
    }
  };
  const strip = (rows: number) => {
    const base = pos.length / 3 - rows * 2;
    for (let j = 0; j < rows - 1; j++) {
      const a = base + j * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  // bottom rail: flat face + a chamfer on top
  push(0, 0.03, 0, 1);
  push(rail * 0.8, 0.03, 0, 1);
  push(rail * 0.8, 0.03, 0.6, 1);
  push(rail, 0.0, 0.6, 1);
  strip(4);
  const s = (height - rail) / slats;
  const K = 6;
  const A = 0.009;
  for (let i = 0; i < slats; i++) {
    const y0 = rail + i * s;
    for (let j = 0; j <= K; j++) {
      const f = j / K;
      const z = A * Math.pow(Math.sin(Math.PI * f), 0.4);
      const e = 1e-3;
      const fa = Math.max(0, f - e);
      const fb = Math.min(1, f + e);
      const dz = (A * Math.pow(Math.sin(Math.PI * fb), 0.4) - A * Math.pow(Math.sin(Math.PI * fa), 0.4)) / ((fb - fa) * s);
      push(y0 + f * s, z, -dz, 1);
    }
    strip(K + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Godown interior: room shell, rack silhouettes, stacked pallets, high-bay lamps. */
export function interior(low: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const D = 18;
  const HW = 8;
  const Hc = 6.6;
  const zc = -0.25 - D / 2;
  const wallC: [number, number, number] = [0.8, 0.52, 0.32];
  // floor, ceiling, sides, back
  parts.push(plane(HW * 2, D, m.makeRotationX(-Math.PI / 2).setPosition(0, 0, zc), [0.55, 0.4, 0.28]));
  parts.push(plane(HW * 2, D, m.makeRotationX(Math.PI / 2).setPosition(0, Hc, zc), [0.22, 0.15, 0.1]));
  parts.push(plane(D, Hc, m.makeRotationY(Math.PI / 2).setPosition(-HW, Hc / 2, zc), wallC));
  parts.push(plane(D, Hc, m.makeRotationY(-Math.PI / 2).setPosition(HW, Hc / 2, zc), wallC));
  parts.push(plane(HW * 2, Hc, m.identity().setPosition(0, Hc / 2, -0.25 - D), wallC));
  const dark: [number, number, number] = [0.09, 0.06, 0.045];
  const carton: [number, number, number] = [0.32, 0.2, 0.11];
  // racks either side of a central aisle
  const bays = low ? 5 : 6;
  for (const s of [-1, 1]) {
    const xc = s * 3.6;
    for (let b = 0; b <= bays; b++) {
      const z = -2.6 - b * 2.5;
      parts.push(box(xc - 0.55, 2.6, z, 0.08, 5.2, 0.08, dark));
      parts.push(box(xc + 0.55, 2.6, z, 0.08, 5.2, 0.08, dark));
    }
    for (const y of [0.15, 1.65, 3.15, 4.65]) {
      const len = bays * 2.5;
      parts.push(box(xc - 0.55, y, -2.6 - len / 2, 0.06, 0.12, len, [0.5, 0.2, 0.06]));
      parts.push(box(xc + 0.55, y, -2.6 - len / 2, 0.06, 0.12, len, [0.5, 0.2, 0.06]));
      if (y > 4) continue;
      for (let b = 0; b < bays; b++) {
        const z = -2.6 - b * 2.5 - 1.25;
        const seed = Math.sin((b + 1) * 12.9898 + y * 78.233 + s * 3.1) * 43758.5453;
        const r = seed - Math.floor(seed);
        if (r < 0.18) continue;
        const h = 0.7 + r * 0.55;
        parts.push(box(xc, y + 0.08 + h / 2, z - 0.5, 1.0, h, 1.0, carton));
        if (r > 0.45) parts.push(box(xc, y + 0.08 + h / 2, z + 0.62, 1.0, h * 0.85, 1.0, carton));
      }
    }
  }
  // pallets staged just inside the door
  parts.push(box(1.25, 0.07, -2.4, 1.2, 0.14, 1.0, [0.25, 0.15, 0.08]));
  parts.push(box(1.25, 0.7, -2.4, 1.1, 1.1, 0.95, carton));
  parts.push(box(1.2, 1.55, -2.4, 0.9, 0.6, 0.8, carton));
  parts.push(box(-1.6, 0.07, -4.2, 1.2, 0.14, 1.0, [0.25, 0.15, 0.08]));
  parts.push(box(-1.6, 0.55, -4.2, 1.1, 0.8, 0.95, carton));
  // high-bay lamps down the aisle
  for (let i = 0; i < 5; i++) {
    const z = -2.5 - i * 3.2;
    parts.push(box(0, Hc - 0.5, z, 0.9, 0.05, 0.3, [0.95, 0.42, 0.12], 1));
    parts.push(box(0, Hc - 0.25, z, 0.02, 0.5, 0.02, dark));
  }
  return merge(parts);
}

/** Open frustum from the opening outward (top + sides). uv.x across, uv.y along. */
export function beamGeometry(halfW: number, h: number, reach: number) {
  const g = new THREE.BufferGeometry();
  const z1 = reach;
  const spread = 1.3;
  const v = [
    // left side: near bottom, near top, far bottom, far top
    -halfW, 0, 0.1, -halfW, h, 0.1, -halfW - spread, 0, z1, -halfW - spread, h * 0.15, z1,
    // top
    -halfW, h, 0.1, halfW, h, 0.1, -halfW - spread, h * 0.15, z1, halfW + spread, h * 0.15, z1,
    // right
    halfW, h, 0.1, halfW, 0, 0.1, halfW + spread, h * 0.15, z1, halfW + spread, 0, z1,
  ];
  const uv = [0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1];
  const idx: number[] = [];
  for (let q = 0; q < 3; q++) {
    const a = q * 4;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
