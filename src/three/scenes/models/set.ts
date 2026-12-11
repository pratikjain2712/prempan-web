/*
 * The minimal environment of one business-model island, in the same night
 * world as the other scenes: the island's floor patch, its two sodium lamps
 * (fixtures, light cones in the haze, glows, a few motes of dust), and for
 * the dock island the corrugated wall with the open door and the warm void
 * beyond it (the opening scene's wall, void and door-beam materials as they
 * are). Fixtures and dock surround are returned as bake items so they merge
 * into the island's one solid mesh.
 *
 * Every material reads the island's IslandLight and is localise()d, so the
 * island can stand anywhere in the world.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { QUALITY } from '../../core/quality';
import { coneMaterial, dustMaterial, glowMaterial, spillGlowMaterial, voidMaterial, wallMaterial } from '../hero/shaders';
import { beamGeometry, voidGeometry } from '../hero/geometry';
import { surfFromRough, type Item, type Surf } from '../warehouse/bake';
import { floorGeometry, floorMaterial } from './floor';
import { localise, type IslandLight } from './light';
import type { IslandSpec, V3 } from './layout';

const LOW = QUALITY === 'low';
const PLAIN = new THREE.MeshStandardMaterial();
const PLAIN2 = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
const I = new THREE.Matrix4();
const PAINT = surfFromRough(0.5, 0.3);
const STEEL = surfFromRough(0.4, 0.8);
const RUBBER = surfFromRough(0.85, 0);
const LENS: Surf = [0, 1, 0, 1];

export function item(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | [number, number, number], surf: Surf, two = false): Item {
  const c = Array.isArray(color) ? new THREE.Color(color[0], color[1], color[2]) : new THREE.Color(color);
  return { geometry: g, matrix: I, material: two ? PLAIN2 : PLAIN, color: c, surf };
}
export const bx = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};
const cyl = (x: number, y: number, z: number, r: number, h: number, seg: number, r2 = r) => {
  const g = new THREE.CylinderGeometry(r, r2, h, seg, 1);
  g.translate(x, y, z);
  return g;
};
const LENS_COL: [number, number, number] = [1.5, 0.52, 0.13];

/** Lamp housings (high-bay, wall-pack, yard pole) as bake items. */
function fixtureItems(spec: IslandSpec): Item[] {
  const it: Item[] = [];
  const seg = LOW ? 12 : 24;
  spec.fixtures.forEach((kind, i) => {
    const [x, y, z] = spec.lamps[i];
    if (kind === 'bay') {
      const refl = new THREE.CylinderGeometry(0.16, 0.34, 0.3, seg, 1, true);
      refl.translate(x, y + 0.17, z);
      it.push(item(refl, '#2a3038', PAINT, true));
      it.push(item(cyl(x, y + 0.42, z, 0.15, 0.22, LOW ? 8 : 14), '#1c2128', PAINT));
      it.push(item(cyl(x, y + 0.03, z, 0.31, 0.02, seg), LENS_COL, LENS));
      it.push(item(cyl(x, (y + 0.5 + 9) / 2, z, 0.012, 9 - y - 0.5, 6), '#20252c', PAINT));
    } else if (kind === 'pack') {
      it.push(item(bx(x, y + 0.12, z - 0.04, 0.4, 0.22, 0.3), '#1c2128', PAINT));
      it.push(item(bx(x, y + 0.25, z - 0.06, 0.44, 0.035, 0.36), '#2d343d', PAINT));
      it.push(item(bx(x, y + 0.005, z - 0.03, 0.32, 0.025, 0.2), LENS_COL, LENS));
      it.push(item(bx(x, y + 0.12, z - 0.22, 0.22, 0.32, 0.06), '#232930', PAINT));
    } else if (kind === 'head') {
      // yard floodlight head (its mast is out of frame)
      it.push(item(bx(x, y + 0.34, z - 0.2, 0.06, 0.5, 0.06), '#3a4048', STEEL));
      it.push(item(bx(x, y + 0.14, z, 0.5, 0.16, 0.42), '#1c2128', PAINT));
      it.push(item(bx(x, y + 0.05, z, 0.44, 0.02, 0.36), LENS_COL, LENS));
    }
  });
  return it;
}

/** The dock surround for the door island: guides, rolled shutter hood, leveller, bumpers, bollards. */
function dockItems(spec: IslandSpec): Item[] {
  const { halfW, h } = spec.door;
  const it: Item[] = [];
  const seg = LOW ? 10 : 18;
  for (const s of [-1, 1]) {
    it.push(item(bx(s * (halfW + 0.05), h / 2 + 0.25, 0.07, 0.1, h + 0.5, 0.12), '#2a3139', PAINT));
    it.push(item(bx(s * (halfW + 0.16), h / 2, 0.012, 0.06, h + 0.2, 0.024), '#232930', PAINT));
  }
  const hood = new THREE.CylinderGeometry(0.3, 0.3, halfW * 2 + 0.3, LOW ? 12 : 24, 1);
  hood.rotateZ(Math.PI / 2);
  hood.translate(0, h + 0.34, 0.34);
  it.push(item(hood, '#2c333c', PAINT));
  for (const s of [-1, 1]) it.push(item(bx(s * (halfW + 0.17), h + 0.34, 0.34, 0.03, 0.66, 0.66), '#232930', PAINT));
  it.push(item(bx(0, h + 0.03, 0.08, halfW * 2, 0.06, 0.05), '#39414b', PAINT));
  // leveller plate with yellow toe guards, rubber bumpers
  it.push(item(bx(0, 0.007, 0.75, halfW * 1.5, 0.014, 1.5), '#3b4149', STEEL));
  for (const s of [-1, 1]) it.push(item(bx(s * halfW * 0.75, 0.03, 0.75, 0.03, 0.06, 1.5), '#b48a20', PAINT));
  // plinth along the wall foot, bollards each side of the door
  // plinth along the wall foot (the wall runs x -5.3 .. 4.3)
  for (const [a, b] of [
    [-5.3, -(halfW + 0.3)],
    [halfW + 0.3, 4.3],
  ])
    it.push(item(bx((a + b) / 2, 0.22, 0.06, b - a, 0.44, 0.12), '#5d5a53', PAINT));
  for (const s of [-1, 1]) {
    const x = s * (halfW + 0.45);
    it.push(item(cyl(x, 0.52, 0.5, 0.1, 1.04, seg), '#b48a20', PAINT));
    it.push(item(cyl(x, 0.8, 0.5, 0.102, 0.11, seg), '#121418', PAINT));
    it.push(item(cyl(x, 0.55, 0.5, 0.102, 0.11, seg), '#121418', PAINT));
  }
  // dock control box left of the door, amber pilot
  it.push(item(bx(-(halfW + 0.6), 1.45, 0.08, 0.36, 0.5, 0.14), '#3d4651', PAINT));
  it.push(item(bx(-(halfW + 0.49), 1.58, 0.155, 0.05, 0.05, 0.02), [0.9, 0.35, 0.05], LENS));
  return it;
}

/** Quick-commerce dispatch table: charcoal worktop, steel frame, orange front rail, carton blanks below. */
export function dispatchTableItems(at: { x: number; z: number; yaw: number; top: number; w: number; d: number }): Item[] {
  const { top, w, d } = at;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(at.x, 0, at.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw), new THREE.Vector3(1, 1, 1));
  const it: Item[] = [];
  const put = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, s: Surf) => it.push({ ...item(g, c, s), matrix: m });
  put(bx(0, top - 0.02, 0, w, 0.04, d), '#24272d', surfFromRough(0.8, 0));
  put(bx(0, top - 0.045, d / 2 - 0.012, w + 0.01, 0.03, 0.026), '#FF7A1A', PAINT);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) put(bx(sx * (w / 2 - 0.05), (top - 0.04) / 2, sz * (d / 2 - 0.05), 0.04, top - 0.04, 0.04), '#2a3038', STEEL);
  put(bx(0, 0.24, 0, w - 0.06, 0.02, d - 0.06), '#5c636c', STEEL);
  for (const sz of [-1, 1]) put(bx(0, top - 0.1, sz * (d / 2 - 0.05), w - 0.1, 0.04, 0.03), '#2a3038', STEEL);
  for (let k = 0; k < 5; k++) put(bx(-0.18 + (k % 2) * 0.01, 0.255 + k * 0.012, 0.02, 0.7, 0.01, 0.46), k % 2 ? '#9b8063' : '#a68a6a', surfFromRough(0.92, 0));
  put(bx(0, 0.006, 0, w + 0.1, 0.012, d + 0.1), '#15171b', RUBBER);
  return it;
}

/** Light cones under the lamps (opening-scene cone material; attribute `lamp`). */
function coneGeometry(spec: IslandSpec) {
  const axis = new THREE.Vector3(...spec.lampAxis).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis);
  const parts: THREE.BufferGeometry[] = [];
  spec.lamps.forEach((p, i) => {
    const len = spec.cones[i];
    if (!len) return;
    const g = new THREE.CylinderGeometry(i === 0 ? 0.3 : 0.15, i === 0 ? 1.6 : 1.2, len, LOW ? 16 : 28, 1, true);
    g.applyQuaternion(q);
    const c = new THREE.Vector3(...p).addScaledVector(axis, len / 2 + 0.02);
    g.translate(c.x, c.y, c.z);
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1));
    parts.push(g);
  });
  const g = mergeGeometries(parts, false)!;
  parts.forEach((x) => x.dispose());
  g.computeBoundingSphere();
  return g;
}

/** Camera-facing glow quads: core + halo per lamp (opening-scene glow material). */
function glowGeometry(spec: IslandSpec) {
  const centre: number[] = [];
  const corner: number[] = [];
  const size: number[] = [];
  const lamp: number[] = [];
  const kind: number[] = [];
  const idx: number[] = [];
  const quad = (c: V3, s: number, li: number, k: number) => {
    const base = centre.length / 3;
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centre.push(c[0], c[1] - 0.03, c[2]);
      corner.push(cx, cy);
      size.push(s);
      lamp.push(li);
      kind.push(k);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  spec.lamps.forEach((p, i) => {
    if (spec.fixtures[i] === 'none') return;
    quad(p, i === 0 ? 1.5 : 1.2, i, 1);
    quad(p, i === 0 ? 0.46 : 0.38, i, 0);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('centre', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('gsize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...spec.lamps[0]), 8);
  return g;
}

/** Dust motes in the key lamp's cone (zone 0) and in front of the opening (zone 1). */
function dustGeometry(spec: IslandSpec, n: number) {
  const axis = new THREE.Vector3(...spec.lampAxis).normalize();
  const side = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(axis, side).normalize();
  const p = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const zone = new Float32Array(n);
  let s = 53;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    seed[i] = r();
    if (i % 4 === 3) {
      zone[i] = 1;
      p.set([(r() - 0.5) * spec.door.halfW * 2.2, 0.2 + r() * 2.2, 0.3 + r() * 2.6], i * 3);
      continue;
    }
    const li = i % 3 === 2 && spec.fixtures[1] !== 'none' ? 1 : 0;
    const len = spec.cones[li] || 3.2;
    const t = 0.1 + r() * 0.8;
    const rad = (0.2 + 1.2 * t) * Math.sqrt(r()) * 0.85;
    const a = r() * Math.PI * 2;
    const pt = new THREE.Vector3(...spec.lamps[li]).addScaledVector(axis, t * len).addScaledVector(side, Math.cos(a) * rad).addScaledVector(up, Math.sin(a) * rad);
    p.set([pt.x, pt.y, pt.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('zone', new THREE.BufferAttribute(zone, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...spec.lamps[0]), 8);
  return g;
}

/** Inside of the truck's container, glowing warm (an open, lit trailer at night). */
function trailerVoidGeometry() {
  const w = 2.2;
  const h = 1.86;
  const d = 4.7;
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, 1.15 + h / 2, -0.12 - d / 2);
  return g;
}

export type IslandSet = {
  root: THREE.Group;
  floor: THREE.ShaderMaterial;
  items: Item[];
  /** w: how present the island is; `lead`: it is the goal island (only that one gets dust). */
  update: (w: number, time: number, pxScale: number, lead: boolean) => void;
  dispose: () => void;
};

export function buildIslandSet(index: number, spec: IslandSpec, L: IslandLight): IslandSet {
  const root = new THREE.Group();
  root.name = `islandSet${index}`;
  const owned: { dispose(): void }[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial, order = 0, name = '') => {
    localise(m, L);
    const o = new THREE.Mesh(g, m);
    o.renderOrder = order;
    o.name = name;
    owned.push(g, m);
    root.add(o);
    return o;
  };
  const floor = floorMaterial(L, spec);
  mesh(floorGeometry(spec), floor, -5, 'floor');
  const items = fixtureItems(spec);

  let voidMat: THREE.ShaderMaterial | null = null;
  /** The void is unlit glow: as the island fades it must sink to the page's night, not to near-black red. */
  const nightFade = (m: THREE.ShaderMaterial) => {
    m.uniforms.uW = { value: 1 };
    m.uniforms.uNightOut = { value: new THREE.Color().setRGB(8 / 255, 13 / 255, 24 / 255, THREE.LinearSRGBColorSpace) };
    const a = 'gl_FragColor = vec4(heat(glow * uI), 1.0);';
    if (!m.fragmentShader.includes(a)) throw new Error('models: void shader changed');
    m.fragmentShader = 'uniform float uW;\nuniform vec3 uNightOut;\n' + m.fragmentShader.replace(a, 'gl_FragColor = vec4(mix(uNightOut, heat(glow * uI), uW), 1.0);');
    return m;
  };
  let beamMat: THREE.ShaderMaterial | null = null;
  let voidI = 1;
  if (index === 0) {
    // corrugated dock wall with the open door, the warm void beyond, a shaft of light through it
    const wallG = new THREE.PlaneGeometry(9.6, 6.5);
    wallG.translate(-0.5, 3.25, 0);
    mesh(wallG, wallMaterial(L, LOW), 0, 'wall');
    voidMat = nightFade(voidMaterial(L, { x: 0, z: -7 }));
    mesh(voidGeometry(), voidMat, 0, 'void');
    voidI = 0.52;
    if (!LOW) {
      beamMat = spillGlowMaterial(L, 'beam');
      const beam = mesh(beamGeometry(), beamMat, 2, 'beam');
      beam.scale.x = spec.door.halfW / 1.55;
    }
    items.push(...dockItems(spec));
  } else if (index === 3) {
    voidMat = nightFade(voidMaterial(L, { x: 0, z: -7 }));
    voidMat.side = THREE.BackSide;
    mesh(trailerVoidGeometry(), voidMat, 0, 'trailerLight');
    voidI = 0.5;
  }

  // cones (desktop), glows, dust (desktop)
  let cones: THREE.ShaderMaterial | null = null;
  if (!LOW && spec.cones.some((c) => c > 0)) {
    cones = coneMaterial(L);
    mesh(coneGeometry(spec), cones, 4, 'cones').frustumCulled = false;
  }
  const glows = glowMaterial(L);
  mesh(glowGeometry(spec), glows, 5, 'glows').frustumCulled = false;
  let dust: THREE.ShaderMaterial | null = null;
  let pts: THREE.Points | null = null;
  if (!LOW) {
    dust = dustMaterial(L);
    const g = dustGeometry(spec, 46);
    owned.push(g, dust);
    pts = new THREE.Points(g, dust);
    pts.renderOrder = 4;
    pts.frustumCulled = false;
    pts.name = 'dust';
    root.add(pts);
  }

  const update = (w: number, time: number, pxScale: number, lead: boolean) => {
    if (voidMat) {
      voidMat.uniforms.uI.value = voidI * Math.max(w, 0.35);
      voidMat.uniforms.uW.value = w;
    }
    if (pts) pts.visible = lead;
    if (beamMat) beamMat.uniforms.uI.value = 0.05 * w;
    if (cones) cones.uniforms.uI.value = 0.035 * w;
    if (dust) {
      dust.uniforms.uTime.value = time;
      dust.uniforms.uScale.value = pxScale * w;
    }
  };
  return { root, floor, items, update, dispose: () => owned.forEach((o) => o.dispose()) };
}
