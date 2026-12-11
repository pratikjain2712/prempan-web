/*
 * Geometry of the hero bay around the shutter (world metres, origin at the
 * floor in the middle of the opening, wall face z = 0, street is +z):
 * wall segment, apron, plinth, eave, two sodium wall-packs, a pair of
 * bollards, the light cones, the warm void behind the door and the haze.
 * Repeated parts are merged; everything is built once per scene.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHUTTER, box, cylY, tag } from '../../objects/shutterParts';

export const BAY = {
  wallX0: -14,
  wallX1: 10,
  wallTop: 7.0,
  lampX: 2.08,
  lampY: 3.66,
  lampZ: 0.3,
  /** Downlight axis: down and a little out from the wall. */
  lampAxis: new THREE.Vector3(0, -1, 0.34).normalize(),
  coneLen: 3.6,
  voidHalfW: SHUTTER.halfW + 3.5,
  voidH: SHUTTER.doorH + 3.5,
  voidDepth: 12,
  /** Where the glimpse sits: conveyor centre and yaw. */
  glimpse: { x: -0.8, z: -3.4, yaw: 0.06 },
} as const;

const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  return g;
};

export function wallGeometry() {
  const g = new THREE.PlaneGeometry(BAY.wallX1 - BAY.wallX0, BAY.wallTop);
  g.translate((BAY.wallX0 + BAY.wallX1) / 2, BAY.wallTop / 2, 0);
  return g;
}

export function floorGeometry() {
  const g = new THREE.PlaneGeometry(BAY.wallX1 - BAY.wallX0, 18);
  g.rotateX(-Math.PI / 2);
  g.translate((BAY.wallX0 + BAY.wallX1) / 2, 0, 9);
  return g;
}

/** Plinth, eave, wall-packs with conduit, bollards, a small switch box. */
export function solidsGeometry(low: boolean) {
  const { halfW, doorH } = SHUTTER;
  const { wallX0, wallX1, wallTop, lampX, lampY, lampZ } = BAY;
  const p: THREE.BufferGeometry[] = [];
  const concrete = '#6c685f';
  // concrete plinth either side of the opening
  const xa = halfW + 0.2;
  p.push(box((wallX0 - xa) / 2, 0.22, 0.05, -xa - wallX0, 0.44, 0.14, concrete));
  p.push(box((wallX1 + xa) / 2, 0.22, 0.05, wallX1 - xa, 0.44, 0.14, concrete));
  p.push(box((wallX0 - xa) / 2, 0.445, 0.07, -xa - wallX0, 0.012, 0.1, '#58554e'));
  p.push(box((wallX1 + xa) / 2, 0.445, 0.07, wallX1 - xa, 0.012, 0.1, '#58554e'));
  // threshold angle
  p.push(box(0, 0.006, 0.02, halfW * 2 + 0.2, 0.012, 0.06, '#3c434c'));
  // eave fascia and gutter
  p.push(box((wallX0 + wallX1) / 2, wallTop - 0.12, 0.16, wallX1 - wallX0, 0.3, 0.32, '#171c23'));
  p.push(box((wallX0 + wallX1) / 2, wallTop + 0.05, 0.3, wallX1 - wallX0, 0.08, 0.1, '#2c333c'));
  // jamb flashing either side of the guides (where cladding meets the opening)
  for (const s of [-1, 1]) p.push(box(s * (halfW + 0.16), doorH / 2 + 0.2, 0.012, 0.06, doorH + 0.4, 0.024, '#2a3139'));
  // wall-packs: housing, visor, lens (emissive), back plate, conduit up to the eave
  for (const s of [-1, 1]) {
    const x = s * lampX;
    p.push(box(x, lampY + 0.12, lampZ - 0.04, 0.4, 0.22, 0.3, '#1c2128'));
    p.push(box(x, lampY + 0.25, lampZ - 0.06, 0.44, 0.035, 0.36, '#2d343d'));
    p.push(box(x, lampY + 0.005, lampZ - 0.03, 0.32, 0.025, 0.2, [3.4, 1.15, 0.28], 1));
    p.push(box(x, lampY + 0.12, 0.05, 0.22, 0.32, 0.1, '#232930'));
    p.push(box(x, (lampY + 0.28 + wallTop - 0.27) / 2, 0.035, 0.04, wallTop - 0.27 - lampY - 0.28, 0.04, '#2a3038'));
  }
  // bollards: yellow steel posts with black bands, set in the apron
  for (const s of [-1, 1]) {
    const x = s * (halfW + 0.62);
    const z = 0.85;
    const seg = low ? 10 : 18;
    p.push(cylY(x, 0.52, z, 0.1, 1.04, '#b48a20', seg));
    p.push(cylY(x, 1.055, z, 0.07, 0.03, '#8c6a18', seg, 0.1));
    p.push(cylY(x, 0.8, z, 0.102, 0.11, '#121418', seg));
    p.push(cylY(x, 0.55, z, 0.102, 0.11, '#121418', seg));
    p.push(cylY(x, 0.012, z, 0.16, 0.024, '#3a3f46', seg));
  }
  if (!low) {
    // isolator box to the right of the bay
    p.push(box(halfW + 1.35, 1.5, 0.08, 0.34, 0.46, 0.14, '#3d4651'));
    p.push(box(halfW + 1.35, 1.75, 0.09, 0.38, 0.03, 0.18, '#2a3038'));
    p.push(box(halfW + 1.47, 1.46, 0.16, 0.04, 0.12, 0.03, [0.55, 0.12, 0.06]));
    p.push(box(halfW + 1.35, (1.27 + 0.44) / 2, 0.04, 0.04, 1.27 - 0.44, 0.04, '#2a3038'));
  }
  return merge(p);
}

/** Two open cones under the wall-packs, with a `lamp` attribute (0 / 1). */
export function coneGeometry() {
  const { lampX, lampY, lampZ, lampAxis, coneLen } = BAY;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), lampAxis);
  const parts = [-1, 1].map((s, i) => {
    const g = new THREE.CylinderGeometry(0.15, 1.25, coneLen, 28, 1, true);
    g.applyQuaternion(q);
    const c = new THREE.Vector3(s * lampX, lampY, lampZ).addScaledVector(lampAxis, coneLen / 2 + 0.02);
    g.translate(c.x, c.y, c.z);
    const n = g.getAttribute('position').count;
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(n).fill(i), 1));
    return g;
  });
  return merge(parts);
}

/** Camera-facing glow quads: core + halo per lamp. */
export function glowGeometry() {
  const { lampX, lampY, lampZ } = BAY;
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
  [-1, 1].forEach((s, i) => {
    const c = new THREE.Vector3(s * lampX, lampY - 0.03, lampZ + 0.04);
    quad(c, 1.9, i, 1);
    quad(c, 0.5, i, 0);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('centre', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('gsize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, lampY, lampZ), lampX + 3);
  return g;
}

/** The void behind the door: an open box (no front face), seen from inside. */
export function voidGeometry() {
  const { voidHalfW: w, voidH: h, voidDepth: d } = BAY;
  const g = new THREE.BoxGeometry(w * 2, h, d);
  g.translate(0, h / 2, -d / 2);
  // drop the front face (+z): BoxGeometry groups are px, nx, py, ny, pz, nz
  const idx = g.getIndex()!;
  const pz = g.groups[4];
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i++) if (i < pz.start || i >= pz.start + pz.count) keep.push(idx.getX(i));
  g.setIndex(keep);
  g.clearGroups();
  return g;
}

export function hazeGeometry(z: number) {
  const { voidHalfW: w, voidH: h } = BAY;
  const g = new THREE.PlaneGeometry(w * 2, h);
  g.translate(0, h / 2, z);
  return g;
}

/** Warm gradient on the apron, from the threshold outward (uv.y = distance out). */
export function spillGeometry() {
  const { halfW } = SHUTTER;
  const zr = 8;
  const g = new THREE.BufferGeometry();
  const v = [-halfW, 0.004, 0.03, halfW, 0.004, 0.03, -halfW - 2.8, 0.004, zr, halfW + 2.8, 0.004, zr];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  return g;
}

/** Open frustum of haze out of the opening (sides + top). uv.x across, uv.y outward. */
export function beamGeometry() {
  const { halfW, doorH: h } = SHUTTER;
  const z1 = 6;
  const spread = 1.2;
  const v = [
    -halfW, 0, 0.1, -halfW, h, 0.1, -halfW - spread, 0, z1, -halfW - spread, h * 0.15, z1,
    -halfW, h, 0.1, halfW, h, 0.1, -halfW - spread, h * 0.15, z1, halfW + spread, h * 0.15, z1,
    halfW, h, 0.1, halfW, 0, 0.1, halfW + spread, h * 0.15, z1, halfW + spread, 0, z1,
  ];
  const uv = [0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1];
  const idx: number[] = [];
  for (let q = 0; q < 3; q++) {
    const a = q * 4;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Thin strip just behind the bottom rail: the line of light when the lock lets go. */
export function leakGeometry() {
  const g = new THREE.PlaneGeometry(SHUTTER.halfW * 2, 0.03);
  g.translate(0, 0.015, SHUTTER.zc - 0.035);
  return g;
}

/** Dust: a few motes in the lamp cones (zone 0) and in the door light (zone 1). */
export function dustGeometry(n: number) {
  const { lampX, lampY, lampZ, lampAxis, coneLen } = BAY;
  const p = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const zone = new Float32Array(n);
  let s = 17;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const side = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(lampAxis, side).normalize();
  for (let i = 0; i < n; i++) {
    seed[i] = r();
    if (i % 3 === 2) {
      zone[i] = 1;
      p.set([(r() - 0.5) * SHUTTER.halfW * 2, 0.2 + r() * 2.4, 0.3 + r() * 2.2], i * 3);
      continue;
    }
    const lx = i % 2 ? lampX : -lampX;
    const t = 0.1 + r() * 0.8;
    const rad = (0.15 + 1.1 * t) * Math.sqrt(r()) * 0.85;
    const a = r() * Math.PI * 2;
    const pt = new THREE.Vector3(lx, lampY, lampZ).addScaledVector(lampAxis, t * coneLen).addScaledVector(side, Math.cos(a) * rad).addScaledVector(up, Math.sin(a) * rad);
    p.set([pt.x, pt.y, pt.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('zone', new THREE.BufferAttribute(zone, 1));
  return g;
}

export function skyGeometry() {
  const g = new THREE.PlaneGeometry(160, 60);
  g.translate(0, 26, -30);
  return tag(g, '#000');
}
