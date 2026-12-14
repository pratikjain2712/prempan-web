/*
 * The godown set of the hero establishing shot (see stage.ts for where
 * things stand): lamps, the shared night-light uniforms with four sodium
 * lamps, the floor, lamp cones and glows, and the procedural bits that are
 * merged into the static mesh (lamp housings, aisle paint posts...).
 *
 * The shared night shaders (NIGHT_GLSL, the warehousing props/yard, the
 * opening scene's wall, cones and glows) are written for two lamps. A long
 * aisle needs more pools of light to read, so every material of this scene
 * is compiled for LAMP_N lamps by withLamps() (a plain source rewrite of the
 * array sizes and loop bounds; the uniforms carry LAMP_N entries).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NIGHT_GLSL, OUT_GLSL, type NightLight } from '../../objects/Shutter';
import { QUALITY } from '../../core/quality';
import { surfFromRough, type Item, type Surf } from '../warehouse/bake';
import { GODOWN } from './stage';

const LOW = QUALITY === 'low';
export const LAMP_N = 4;

/**
 * Sodium lamps: high-bays over the near and far rack runs, one over the
 * conveyor (the foreground and the signature carton), and the wall-pack
 * right of the dock door (same spot as in the warehousing scene's dock).
 */
/** The dock door at the end of the aisle: a wide opening centred on x = 0 in the wall z = 0. */
export const DOOR = { halfW: 2.3, h: 3.4 } as const;
/** Yard level outside, relative to the godown floor (a dock height down). */
export const YARD_Y = -1.2;

export const LAMPS: { pos: [number, number, number]; i: number; kind: 'bay' | 'pack'; col: string; cone: boolean; fixture?: boolean }[] = [
  { pos: [0, 6.6, 13.0], i: 6.4, kind: 'bay', col: '#ff9038', cone: true },
  { pos: [0, 6.6, 5.6], i: 5.6, kind: 'bay', col: '#ff8a2a', cone: true },
  // above and in front of the conveyor, out of shot: the key on the signature carton's face (paler, so the kraft reads)
  { pos: [1.1, 7.6, 21.0], i: 8.8, kind: 'bay', col: '#ffb36e', cone: false, fixture: false },
  { pos: [DOOR.halfW + 0.55, 4.1, 0.3], i: 3.6, kind: 'pack', col: '#ff8a2a', cone: true },
];
export const LAMP_AXIS: [number, number, number] = [0, -1, 0.22];
/** Yard floodlight outside the door, right of the truck (lights its side). */
export const YARD_LAMP: [number, number, number] = [4.2, 5.2, -1.2];

/** Compile a night material for LAMP_N lamps (call before its first render). */
export function withLamps(m: THREE.Material) {
  const s = m as THREE.ShaderMaterial;
  if (!s.isShaderMaterial || s.userData.lamps) return;
  s.userData.lamps = LAMP_N;
  const fix = (src: string) =>
    src
      .replace(/lamp < 0\.5 \? uLampI\[0\] : uLampI\[1\]/g, 'uLampI[int(lamp + 0.5)]')
      .replace(/(uLamp(?:Pos|I|Col))\[2\]/g, `$1[${LAMP_N}]`)
      .replace(/i < 2;/g, `i < ${LAMP_N};`);
  s.vertexShader = fix(s.vertexShader);
  s.fragmentShader = fix(s.fragmentShader);
  s.needsUpdate = true;
}

/* ------------------------------------------------------------ floor */

/** Contact-shading boxes on the floor: rack runs (4), forklift, conveyor, spur. */
export const AO_N = 7;

/**
 * Sealed concrete with saw cuts, worn yellow aisle lines, a hatched cross
 * walk and the door hatch, contact shading under the racks, conveyor and
 * forklift, and reflections of the lamps and of the lit dock door.
 */
export function floorMaterial(L: NightLight) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...L,
      uAO: { value: Array.from({ length: AO_N }, () => new THREE.Vector4(0, -50, 0.1, 0.1)) },
      uAOk: { value: Array.from({ length: AO_N }, () => new THREE.Vector2(0, 0)) },
    },
    vertexShader: /* glsl */ `
varying vec3 vWP;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader:
      NIGHT_GLSL +
      /* glsl */ `
uniform vec4 uAO[${AO_N}];
uniform vec2 uAOk[${AO_N}];
varying vec3 vWP;

float boxD(vec2 p, vec2 h){ vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float stripe(float v, float a, float b, float w){ return smoothstep(a - w, a + w, v) - smoothstep(b - w, b + w, v); }

void main(){
  vec3 P = vWP;
  vec3 toP = P - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  float n1 = vnoise(P.xz * 1.1);
  #ifdef LOW
  float n2 = 0.5, n3 = 0.5;
  #else
  float n2 = vnoise(P.xz * 6.0);
  float n3 = vnoise(P.xz * 23.0);
  #endif
  vec3 alb = vec3(0.19, 0.19, 0.195) * (0.72 + 0.32 * n1 + 0.14 * n2 + 0.08 * n3);
  // saw-cut joints on a 4.5 m grid
  vec2 jq = P.xz / 4.5 + vec2(0.5, 0.0);
  vec2 jc = abs(fract(jq) - 0.5);
  vec2 jw = fwidth(jq);
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.35 * joint;
  // worn yellow paint: aisle edge lines, the cross-walk hatch, the door hatch
  float aw = max(fwidth(P.z), fwidth(P.x)) * 0.7;
  float ax = abs(P.x);
  float inCross = step(abs(P.z - ${GODOWN.crossZ.toFixed(2)}), 1.05);
  float lane = stripe(ax, 1.5, 1.6, aw) * step(0.7, P.z) * step(P.z, ${(GODOWN.conveyorZ - 0.9).toFixed(2)}) * (1.0 - inCross);
  float cross = stripe(abs(P.z - ${GODOWN.crossZ.toFixed(2)}), 0.95, 1.05, aw);
  float hz = step(0.5, fract((P.x + P.z) * 2.2));
  float hatch = step(ax, uHalfW + 0.2) * stripe(P.z, 0.2, 0.62, aw);
  float wear = smoothstep(0.25, 0.75, vnoise(P.xz * 3.3 + 5.0) * 0.7 + n3 * 0.3);
  vec3 yel = vec3(0.66, 0.46, 0.07);
  alb = mix(alb, yel * (0.75 + 0.3 * n2), max(lane, cross) * (0.6 + 0.4 * wear));
  alb = mix(alb, mix(vec3(0.035), yel * 0.9, hz), hatch * (0.6 + 0.4 * wear));
  // damp, sealed floor: glossier down the trafficked aisle and near the door
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  wet = mix(0.45, 1.0, wet);
  wet = max(wet, 0.8 * (1.0 - smoothstep(1.2, 1.9, ax)));
  alb *= mix(1.0, 0.6, wet);
  // contact shading
  float ao = 1.0;
  for (int i = 0; i < ${AO_N}; i++) {
    vec2 d = P.xz - uAO[i].xy;
    float cs = cos(uAOk[i].x), sn = sin(uAOk[i].x);
    vec2 lq = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
    float sd = boxD(lq, uAO[i].zw);
    ao *= 1.0 - uAOk[i].y * (1.0 - smoothstep(-0.25, 0.55, sd));
  }
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 c = alb * ao * (uAmb * 0.9 + lampLight(P, N, -V, 0.0, 1.0) + spillLight(P, N) * 0.8);
  // reflections
  float rough = mix(0.09, 0.02, wet);
  #ifdef LOW
  vec3 Nr = N;
  #else
  vec2 pn = vec2(vnoise(P.xz * vec2(14.0, 5.0)) - 0.5, vnoise(P.xz * vec2(5.0, 14.0) + 17.0) - 0.5) * rough;
  vec3 Nr = normalize(vec3(pn.x, 1.0, pn.y));
  #endif
  vec3 R = reflect(V, Nr);
  float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-V, Nr), 0.0), 4.0);
  vec3 refl = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 Ld = normalize(uLampPos[i] - P);
    vec3 dv = Ld - R;
    float e = (dv.x * dv.x + dv.z * dv.z) * 900.0 + dv.y * dv.y * 60.0;
    #ifdef LOW
    refl += uLampCol[i] * uLampI[i] * (exp(-e * 0.35) * 2.6 + exp(-e * 0.05) * 0.35);
    #else
    refl += uLampCol[i] * uLampI[i] * (exp(-e) * 8.0 + exp(-e * 0.06) * 0.4);
    #endif
  }
  if (R.z < -0.001) {
    // the lit dock door in the wall plane z = 0: a long warm streak down the aisle
    float tt = -P.z / R.z;
    vec3 H = P + R * tt;
    float blur = 0.03 + tt * (0.02 + rough * 0.6);
    float mx = 1.0 - smoothstep(uHalfW - blur, uHalfW + blur, abs(H.x));
    float inDoor = mx * smoothstep(-blur, blur, H.y) * (1.0 - smoothstep(uDoorH - blur, uDoorH + blur, H.y));
    float hot = 1.0 - smoothstep(0.0, uHalfW * 1.4, abs(H.x)) * 0.5;
    refl += uSpillCol * uSpillRefl * inDoor * hot;
  }
  c += refl * fres * wet * mix(0.35, 1.0, ao);
  gl_FragColor = vec4(fogged(c, dist), 1.0);
  ${OUT_GLSL}
}`,
    defines: LOW ? { LOW: '' } : {},
  });
  return m;
}

export function floorGeometry() {
  const g = new THREE.PlaneGeometry(56, 40);
  g.rotateX(-Math.PI / 2);
  g.translate(-1, 0, 20);
  return g;
}

/* ------------------------------------------------------------ lamps */

const PLAIN = new THREE.MeshStandardMaterial();
const PLAIN2 = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
const I = new THREE.Matrix4();
const PAINT = surfFromRough(0.5, 0.3);
const LENS: Surf = [0, 1, 0, 1];

function item(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | [number, number, number], surf: Surf, mat = PLAIN): Item {
  const c = Array.isArray(color) ? new THREE.Color(color[0], color[1], color[2]) : new THREE.Color(color);
  return { geometry: g, matrix: I, material: mat, color: c, surf };
}
const cyl = (x: number, y: number, z: number, r: number, h: number, seg: number, r2 = r) => {
  const g = new THREE.CylinderGeometry(r, r2, h, seg, 1);
  g.translate(x, y, z);
  return g;
};
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};

/** Dock surround (as in the warehousing scene, sized to this door): dock face, bumpers, leveller, shutter hood, bollards, control box, wall-pack. */
export function dockItems(): Item[] {
  const { halfW, h } = DOOR;
  const it: Item[] = [];
  const seg = LOW ? 10 : 18;
  const STEEL = surfFromRough(0.4, 0.8);
  const RUBBER = surfFromRough(0.85, 0);
  const CONC = surfFromRough(0.95, 0);
  it.push(item(box(0, YARD_Y / 2, -0.12, halfW * 2 + 0.6, -YARD_Y, 0.24), '#4a4740', CONC));
  it.push(item(box(0, -0.03, -0.02, halfW * 2 + 0.1, 0.06, 0.06), '#3a4048', STEEL));
  for (const s of [-1, 1]) it.push(item(box(s * 1.05, -0.32, -0.3, 0.26, 0.46, 0.14), '#101113', RUBBER));
  it.push(item(box(0, 0.007, 0.95, 2.3, 0.014, 1.9), '#3b4149', STEEL));
  for (const s of [-1, 1]) it.push(item(box(s * 1.16, 0.03, 0.95, 0.03, 0.06, 1.9), '#b48a20', PAINT));
  for (const s of [-1, 1]) {
    it.push(item(box(s * (halfW + 0.05), h / 2 + 0.25, 0.07, 0.1, h + 0.5, 0.12), '#2a3139', PAINT));
    it.push(item(box(s * (halfW + 0.16), h / 2, 0.012, 0.06, h + 0.2, 0.024), '#232930', PAINT));
  }
  const hood = new THREE.CylinderGeometry(0.32, 0.32, halfW * 2 + 0.3, LOW ? 12 : 24, 1);
  hood.rotateZ(Math.PI / 2);
  hood.translate(0, h + 0.36, 0.36);
  it.push(item(hood, '#2c333c', PAINT));
  for (const s of [-1, 1]) it.push(item(box(s * (halfW + 0.17), h + 0.36, 0.36, 0.03, 0.7, 0.7), '#232930', PAINT));
  it.push(item(box(0, h + 0.03, 0.08, halfW * 2, 0.06, 0.05), '#39414b', PAINT));
  for (const s of [-1, 1]) {
    const x = s * (halfW + 0.4);
    const z = 0.55;
    it.push(item(cyl(x, 0.52, z, 0.1, 1.04, seg), '#b48a20', PAINT));
    it.push(item(cyl(x, 1.055, z, 0.07, 0.03, seg, 0.1), '#8c6a18', PAINT));
    it.push(item(cyl(x, 0.8, z, 0.102, 0.11, seg), '#121418', PAINT));
    it.push(item(cyl(x, 0.55, z, 0.102, 0.11, seg), '#121418', PAINT));
  }
  it.push(item(box(-(halfW + 0.6), 1.45, 0.08, 0.36, 0.5, 0.14), '#3d4651', PAINT));
  it.push(item(box(-(halfW + 0.6), 1.72, 0.09, 0.4, 0.03, 0.18), '#2a3038', PAINT));
  it.push(item(box(-(halfW + 0.49), 1.58, 0.155, 0.05, 0.05, 0.02), [0.9, 0.35, 0.05], LENS));
  {
    const [x, y, z] = LAMPS[3].pos;
    it.push(item(box(x, y + 0.12, z - 0.04, 0.4, 0.22, 0.3), '#1c2128', PAINT));
    it.push(item(box(x, y + 0.25, z - 0.06, 0.44, 0.035, 0.36), '#2d343d', PAINT));
    it.push(item(box(x, y + 0.005, z - 0.03, 0.32, 0.025, 0.2), [1.5, 0.52, 0.13], LENS));
    it.push(item(box(x, y + 0.12, 0.05, 0.22, 0.32, 0.1), '#232930', PAINT));
  }
  return it;
}

/** The dock wall: tall and wide enough that nothing past it shows above or beside it. */
export function wallGeometry() {
  const g = new THREE.PlaneGeometry(44, 16);
  g.translate(-1, 8, 0);
  return g;
}

/* ------------------------------------------------------------ slimming */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _w = new THREE.Vector3();

export type SlimOpts = {
  /** Drop triangles narrower than this (m): wires, perforations, lips, chamfers. */
  minW?: number;
  minArea?: number;
  /** Keep a triangle only if its world centroid passes (parts hidden behind the wall...). */
  keep?: (c: THREE.Vector3) => boolean;
};

/**
 * Items with detail too small to see from this distance removed. Shared
 * source geometry is filtered once per option set (cached); with `keep` the
 * test is in world space, per item.
 */
export function slim(items: Item[], o: SlimOpts, cache: Map<string, THREE.BufferGeometry>, owned: THREE.BufferGeometry[]): Item[] {
  return items.map((it) => {
    const key = o.keep ? '' : `${it.geometry.uuid}|${o.minW ?? 0}|${o.minArea ?? 0}`;
    let g = key ? cache.get(key) : undefined;
    if (!g) {
      g = filterTris(it.geometry, it.matrix, o);
      if (g !== it.geometry) owned.push(g);
      if (key) cache.set(key, g);
    }
    return { ...it, geometry: g, minArea: 0 };
  });
}

function filterTris(src: THREE.BufferGeometry, m: THREE.Matrix4, o: SlimOpts) {
  const g = src.index ? src.toNonIndexed() : src;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const keep: number[] = [];
  const minW = o.minW ?? 0;
  const minA = o.minArea ?? 0;
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i);
    _b.fromBufferAttribute(pos, i + 1);
    _c.fromBufferAttribute(pos, i + 2);
    if (o.keep) {
      _w.copy(_a).add(_b).add(_c).multiplyScalar(1 / 3).applyMatrix4(m);
      if (!o.keep(_w)) continue;
    }
    const e = Math.max(_a.distanceTo(_b), _b.distanceTo(_c), _c.distanceTo(_a));
    const area = _w.subVectors(_b, _a).cross(_c.clone().sub(_a)).length() * 0.5;
    if (area < minA || (e > 0 && (2 * area) / e < minW)) continue;
    keep.push(i);
  }
  if (keep.length * 3 === pos.count) {
    if (g !== src) g.dispose();
    return src;
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    const s = a.itemSize;
    const arr = new Float32Array(keep.length * 3 * s);
    keep.forEach((i, k) => arr.set((a.array as Float32Array).subarray(i * s, (i + 3) * s), k * 3 * s));
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  if (g !== src) g.dispose();
  return out;
}

/** A plain roller (no chamfers or grooves) for conveyor stretches seen from afar. */
export const farRoller = (() => {
  let g: THREE.BufferGeometry | null = null;
  return () => {
    if (g) return g;
    g = new THREE.CylinderGeometry(0.024, 0.024, 0.732, LOW ? 6 : 8, 1, true);
    g.rotateX(Math.PI / 2);
    return g;
  };
})();

/** High-bay housings (reflector, gear box, drop rod) and the roof purlins they hang from, as bake items. */
export function lampItems(): Item[] {
  const it: Item[] = [];
  const seg = LOW ? 12 : 22;
  for (const l of LAMPS) {
    if (l.kind !== 'bay' || l.fixture === false) continue;
    const [x, y, z] = l.pos;
    const refl = new THREE.CylinderGeometry(0.16, 0.34, 0.3, seg, 1, true);
    refl.translate(x, y + 0.17, z);
    it.push(item(refl, '#2a3038', PAINT, PLAIN2));
    it.push(item(cyl(x, y + 0.42, z, 0.15, 0.22, 10), '#1c2128', PAINT));
    it.push(item(cyl(x, y + 0.03, z, 0.31, 0.02, seg), [1.5, 0.52, 0.13], LENS));
    it.push(item(cyl(x, (y + 0.5 + 8.6) / 2, z, 0.012, 8.6 - y - 0.5, 5), '#20252c', PAINT));
  }
  // dark roof purlins across the aisle, catching a little lamp light
  for (let z = 2.5; z < 22; z += 3.6) it.push(item(box(0, 8.5, z, 16, 0.22, 0.12), '#1a2028', PAINT));
  return it;
}

/** One open cone under each high-bay; attribute `lamp` (cone material of the opening scene). */
export function coneGeometry() {
  const axis = new THREE.Vector3(...LAMP_AXIS).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis);
  const parts: THREE.BufferGeometry[] = [];
  LAMPS.forEach((l, i) => {
    if (!l.cone) return;
    const len = l.kind === 'bay' ? 5.4 : 3.4;
    const g = new THREE.CylinderGeometry(l.kind === 'bay' ? 0.3 : 0.15, l.kind === 'bay' ? 1.9 : 1.25, len, 28, 1, true);
    g.applyQuaternion(q);
    const c = new THREE.Vector3(...l.pos).addScaledVector(axis, len / 2 + 0.02);
    g.translate(c.x, c.y, c.z);
    const n = g.getAttribute('position').count;
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(n).fill(i), 1));
    parts.push(g);
  });
  const g = mergeAll(parts);
  return g;
}

/** Camera-facing glow quads: core + halo per lamp (glow material of the opening scene). */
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
  LAMPS.forEach((l, i) => {
    if (l.fixture === false) return;
    const c = new THREE.Vector3(l.pos[0], l.pos[1] - 0.03, l.pos[2] + (l.kind === 'pack' ? 0.04 : 0));
    quad(c, l.kind === 'bay' ? 2.4 : 1.9, i, 1);
    quad(c, l.kind === 'bay' ? 0.66 : 0.5, i, 0);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('centre', new THREE.Float32BufferAttribute(centre, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('gsize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 10), 14);
  return g;
}

function mergeAll(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}
