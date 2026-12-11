/*
 * The journey's minimal environment, in the hero's night world: wet concrete
 * (lamp pools, reflections, painted outbound lane), a dark backdrop with warm
 * in-scatter around the lamps, light cones in the haze, the dock wall with
 * its open door and the warm light beyond it, a few motes of dust, and the
 * scanner's small status screen.
 *
 * The custom materials light themselves from shared uniforms (lamps, door,
 * follow key) set once per frame; fog fades everything into the page's
 * night colour exactly as three's FogExp2 does for the standard materials.
 * Low quality compiles cheaper variants (LOW define) and has no dust.
 */
import * as THREE from 'three';
import { mergeGeometries as mergeG } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRAND } from '../../core/palette';
import { surfaceMaterial } from '../../objects/machineParts';
import { SET } from './layout';
import type { JourneyState } from './timeline';

/** Fog density shared with the scene's FogExp2. */
export const FOG_DENSITY = 0.085;
/** The page's night colour as raw output values (fog mixes after tone mapping). */
export const NIGHT_OUT = new THREE.Color().setRGB(8 / 255, 13 / 255, 24 / 255, THREE.LinearSRGBColorSpace);

const NL = SET.lamps.length;
const D = SET.dock;

export type SetUniforms = Record<string, THREE.IUniform>;

export function setUniforms(): SetUniforms {
  return {
    uLampPos: { value: SET.lamps.map((l) => new THREE.Vector3(...l)) },
    uLampI: { value: SET.lamps.map(() => 1) },
    uLampCol: { value: new THREE.Color('#ff8f3a') },
    uAmb: { value: new THREE.Color('#141d2c') },
    uDoorI: { value: 0 },
    uDoorCol: { value: new THREE.Color('#ff9a3c') },
    uDoor: { value: new THREE.Vector3(D.x, D.doorHalfW, D.doorH) },
    uKeyPos: { value: new THREE.Vector3() },
    uKeyI: { value: 1 },
    uNight: { value: NIGHT_OUT.clone() },
    uFogDen: { value: FOG_DENSITY },
    uTime: { value: 0 },
  };
}

const COMMON = /* glsl */ `
uniform vec3 uLampPos[${NL}];
uniform float uLampI[${NL}];
uniform vec3 uLampCol;
uniform vec3 uAmb;
uniform float uDoorI;
uniform vec3 uDoorCol;
uniform vec3 uDoor; // plane x, half width, height
uniform vec3 uKeyPos;
uniform float uKeyI;
uniform vec3 uNight;
uniform float uFogDen;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fogKeep(float d){ return exp(-uFogDen * uFogDen * d * d); }
// display-referred ramp for glowing haze: black, deep red-orange, Sodium, Ember
vec3 heat(float t){
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.03, 0.012, 0.01);
  vec3 c1 = vec3(0.42, 0.11, 0.02);
  vec3 c2 = vec3(1.0, 0.478, 0.102);
  vec3 c3 = vec3(1.0, 0.694, 0.361);
  if (t < 0.3) return mix(c0, c1, t / 0.3);
  if (t < 0.62) return mix(c1, c2, (t - 0.3) / 0.32);
  return mix(c2, c3, (t - 0.62) / 0.38);
}
`;

const VERT = /* glsl */ `
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const low = (isLow: boolean): Record<string, string> => (isLow ? { LOW: '' } : {});

/* ------------------------------------------------------------ floor */

/** Footprints that darken the floor around them (cx, cz, half x, half z). */
const AO_RECTS = [
  new THREE.Vector4(SET.inbound.x, 0, SET.inbound.length / 2, 0.4),
  new THREE.Vector4(SET.scanner.x, 0, 0.12, 0.62),
  new THREE.Vector4((SET.rack.x0 + SET.rack.x1) / 2, -0.24, (SET.rack.x1 - SET.rack.x0) / 2 + 0.05, 0.5),
  new THREE.Vector4(SET.packing.x, 0, 0.62, 0.4),
  new THREE.Vector4(SET.outbound.x, 0, SET.outbound.length / 2, 0.4),
];

function floorMaterial(U: SetUniforms, isLow: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uRects: { value: AO_RECTS } },
    vertexShader: VERT,
    fragmentShader:
      COMMON +
      /* glsl */ `
uniform vec4 uRects[${AO_RECTS.length}];
varying vec3 vWP;
float lane(vec3 P){
  // painted outbound lane: two worn Sodium lines from the bench to the dock
  float inX = step(2.55, P.x) * step(P.x, uDoor.x - 0.05);
  float l = 0.0;
  for (int s = -1; s <= 1; s += 2) {
    float d = abs(P.z - float(s) * 0.74);
    float aa = fwidth(P.z) * 1.2;
    l = max(l, 1.0 - smoothstep(0.035 - aa, 0.035 + aa, d));
  }
  // hatched box in front of the door
  vec2 q = vec2(P.x - (uDoor.x - 0.95), P.z);
  float box = step(abs(q.x), 0.4) * step(abs(q.y), uDoor.y * 0.75);
  float hatch = step(0.5, fract((q.x + q.y) * 3.2)) * box * (1.0 - step(abs(q.x), 0.36) * step(abs(q.y), uDoor.y * 0.75 - 0.04));
  return max(l * inX, hatch);
}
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
  vec3 alb = vec3(0.16, 0.16, 0.165) * (0.7 + 0.35 * n1 + 0.15 * n2 + 0.08 * n3);
  // saw-cut joints
  vec2 jq = P.xz / vec2(3.6, 3.2) + vec2(0.5, 0.25);
  vec2 jc = abs(fract(jq) - 0.5);
  vec2 jw = fwidth(jq);
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.4 * joint;
  // paint, worn
  float paint = lane(P) * (0.55 + 0.45 * smoothstep(0.25, 0.6, n2 + 0.3 * n3));
  alb = mix(alb, vec3(0.62, 0.22, 0.04), paint * 0.85);
  // puddles
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  wet = mix(0.4, 1.0, wet) * (1.0 - 0.5 * paint);
  alb *= mix(1.0, 0.55, wet);
  // light
  vec3 lit = uAmb;
  for (int i = 0; i < ${NL}; i++) {
    vec3 d = uLampPos[i] - P;
    float d2 = dot(d, d);
    float ndl = d.y * inversesqrt(d2);
    float cone = smoothstep(0.8, 0.975, ndl);
    lit += uLampCol * uLampI[i] * 2.2 * ndl * cone / (1.0 + 0.22 * d2);
  }
  // pool of the follow key around the carton's station
  vec2 kq = (P.xz - uKeyPos.xz) / vec2(1.1, 0.9);
  lit += vec3(1.0, 0.72, 0.48) * uKeyI * 0.55 * exp(-dot(kq, kq) * 1.4);
  // warm spill through the door
  vec3 Q = vec3(uDoor.x, clamp(P.y, 0.0, uDoor.z), clamp(P.z, -uDoor.y, uDoor.y));
  vec3 dq = Q - P;
  float dd = length(dq);
  float behind = uDoor.x - P.x;
  float spread = 1.0 - smoothstep(uDoor.y * 0.7, uDoor.y * 1.1 + behind * 0.45, abs(P.z));
  lit += uDoorCol * uDoorI * (2.4 * spread * exp(-behind * 0.42) + 0.6 / (1.0 + 0.2 * dd * dd)) * step(0.0, behind);
  // contact darkening around the machines
  float ao = 1.0;
  for (int i = 0; i < ${AO_RECTS.length}; i++) {
    vec2 q = abs(P.xz - uRects[i].xy) - uRects[i].zw;
    float e = max(q.x, q.y);
    ao *= mix(0.45, 1.0, smoothstep(-0.12, 0.45, e));
  }
  vec3 c = alb * lit * ao;
  // reflections in the wet floor: lamps and the lit doorway
  float rough = mix(0.09, 0.02, wet);
  #ifdef LOW
  vec3 Nr = vec3(0.0, 1.0, 0.0);
  #else
  vec2 pn = vec2(vnoise(P.xz * vec2(14.0, 5.0)) - 0.5, vnoise(P.xz * vec2(5.0, 14.0) + 17.0) - 0.5) * rough;
  vec3 Nr = normalize(vec3(pn.x, 1.0, pn.y));
  #endif
  vec3 R = reflect(V, Nr);
  float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-V, Nr), 0.0), 4.0);
  vec3 refl = vec3(0.0);
  for (int i = 0; i < ${NL}; i++) {
    vec3 Ld = normalize(uLampPos[i] - P);
    vec3 dv = Ld - R;
    float e = dot(dv, dv) * 900.0;
    #ifdef LOW
    refl += uLampCol * uLampI[i] * exp(-e * 0.3) * 1.4;
    #else
    refl += uLampCol * uLampI[i] * (exp(-e) * 5.0 + exp(-e * 0.05) * 0.25);
    #endif
  }
  if (R.x > 0.001) {
    float tt = (uDoor.x - P.x) / R.x;
    vec3 H = P + R * tt;
    float blur = 0.04 + tt * (0.02 + rough * 0.5);
    float inDoor = (1.0 - smoothstep(uDoor.y - blur, uDoor.y + blur, abs(H.z))) * smoothstep(-blur, blur, H.y) * (1.0 - smoothstep(uDoor.z - blur, uDoor.z + blur, H.y));
    refl += uDoorCol * (0.15 + uDoorI * 2.2) * inDoor * step(0.0, tt);
  }
  c += refl * fres * wet * ao;
  gl_FragColor = vec4(c, 1.0);
  ${OUT}
  gl_FragColor.rgb = mix(uNight, gl_FragColor.rgb, fogKeep(dist));
}`,
    defines: low(isLow),
  });
}

/* ------------------------------------------------------------ backdrop */

/** Inside of a big cylinder: night, warm in-scatter around the lamps and the door. */
function backdropMaterial(U: SetUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: VERT,
    fragmentShader:
      COMMON +
      /* glsl */ `
varying vec3 vWP;
void main(){
  vec3 C = cameraPosition;
  vec3 V = normalize(vWP - C);
  float g = 0.0;
  for (int i = 0; i < ${NL}; i++) {
    vec3 w = uLampPos[i] - C;
    float along = dot(w, V);
    float d2 = dot(w, w) - along * along;
    g += uLampI[i] * step(0.0, along) * (exp(-d2 * 1.6) * 0.14 + exp(-d2 * 0.18) * 0.05) * fogKeep(along * 0.6);
  }
  vec3 dc = vec3(uDoor.x, uDoor.z * 0.45, 0.0) - C;
  float da = dot(dc, V);
  float dd2 = dot(dc, dc) - da * da;
  float door = uDoorI * step(0.0, da) * (exp(-dd2 * 0.25) * 0.4 + exp(-dd2 * 0.04) * 0.12);
  // faint haze band near the floor, far away
  float band = exp(-abs(V.y + 0.04) * 14.0) * 0.012;
  vec3 col = uNight + heat(0.5 + 0.2 * g) * (g * 0.32) + heat(0.75) * door + vec3(0.05, 0.06, 0.08) * band;
  gl_FragColor = vec4(col, 1.0);
}`,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  });
}

/* ------------------------------------------------------------ light cones */

function coneGeometry(isLow: boolean) {
  const list: THREE.BufferGeometry[] = [];
  SET.lamps.forEach((l, i) => {
    const h = l[1] - 0.05;
    const g = new THREE.CylinderGeometry(0.12, 1.15, h, isLow ? 14 : 24, 1, true).toNonIndexed();
    g.translate(l[0], l[1] - 0.05 - h / 2, l[2]);
    g.setAttribute('lamp', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1));
    list.push(g);
  });
  return mergeList(list);
}

function coneMaterial(U: SetUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uI: { value: 1 } },
    vertexShader: /* glsl */ `
attribute float lamp;
uniform float uLampI[${NL}];
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying float vI;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  int k = int(lamp + 0.5);
  float li = 0.0;
  for (int i = 0; i < ${NL}; i++) if (i == k) li = uLampI[i];
  vI = li;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader:
      COMMON +
      /* glsl */ `
uniform float uI;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying float vI;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float t = 1.0 - vUv.y; // 0 at the lamp, 1 at the floor
  float edge = pow(abs(dot(normalize(vN), V)), 1.5);
  float a = pow(1.0 - t, 1.6) * smoothstep(0.0, 0.05, t) * edge * vI * uI * 0.05;
  a *= fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(pow(uLampCol, vec3(1.0 / 2.2)) * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/* ------------------------------------------------------------ dock */

function paint(g: THREE.BufferGeometry, hex: string) {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  const c = new THREE.Color(hex);
  const a = new Float32Array(n.getAttribute('position').count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
  n.clearGroups();
  return n;
}

function mergeList(list: THREE.BufferGeometry[]) {
  const out = mergeGeometries(list);
  list.forEach((g) => g.dispose());
  out.computeBoundingSphere();
  return out;
}

function mergeGeometries(list: THREE.BufferGeometry[]) {
  const g = mergeG(list, false);
  if (!g) throw new Error('journey set: merge failed');
  return g;
}

/** Dock wall with the open door, shutter hood, guides, bumpers, leveller plate; the scanner's screen housing. */
function solidsGeometry() {
  const L: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, p: [number, number, number], hex: string, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(...p);
    L.push(paint(g, hex));
  };
  const wall = '#1a1f27';
  const x = D.x + 0.1;
  const hw = D.doorHalfW;
  box(0.2, 5, 7, [x, 2.5, -hw - 3.5], wall);
  box(0.2, 5, 7, [x, 2.5, hw + 3.5], wall);
  box(0.2, 5 - D.doorH, hw * 2, [x, (5 + D.doorH) / 2, 0], wall);
  // corrugated cladding: ribs every 0.19 m catch the warm light from the door
  for (let z = -hw - 0.12; z > -hw - 5; z -= 0.19) box(0.03, 5, 0.05, [D.x - 0.015, 2.5, z], '#262d37');
  for (let z = hw + 0.12; z < hw + 5; z += 0.19) box(0.03, 5, 0.05, [D.x - 0.015, 2.5, z], '#262d37');
  // shutter guides and the hood above the opening (the shutter is rolled up)
  for (const s of [-1, 1]) box(0.14, D.doorH, 0.08, [D.x - 0.07, D.doorH / 2, s * (hw + 0.04)], '#3a424d');
  box(0.42, 0.46, hw * 2 + 0.3, [D.x - 0.21, D.doorH + 0.23, 0], '#323a45');
  box(0.02, 0.05, hw * 2 + 0.3, [D.x - 0.43, D.doorH + 0.1, 0], BRAND.sodium);
  // rubber dock bumpers
  for (const s of [-1, 1]) box(0.12, 0.42, 0.26, [D.x - 0.06, 0.42, s * (hw + 0.32)], '#121315');
  // leveller plate with a striped front edge
  box(0.55, 0.02, hw * 1.6, [D.x - 0.275, 0.01, 0], '#4c535c');
  for (let i = 0; i < 12; i++) {
    const zz = -hw * 0.8 + (i + 0.5) * ((hw * 1.6) / 12);
    box(0.06, 0.022, (hw * 1.6) / 12, [D.x - 0.55, 0.011, zz], i % 2 ? '#15171c' : BRAND.sodium);
  }
  // scanner status screen housing (on a short arm off the arch post)
  const h = SET.hmi;
  const hx = h.position;
  box(0.16, 0.115, 0.035, [hx[0], hx[1], hx[2] - 0.02], '#1a2230', h.yaw);
  box(0.03, 0.03, 0.08, [hx[0] - 0.04, hx[1], hx[2] - 0.07], '#1a2230');
  return mergeList(L);
}

/** The warm void beyond the door: no yard, no truck, only light in haze. */
function doorVoidMaterial(U: SetUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: VERT,
    fragmentShader:
      COMMON +
      /* glsl */ `
varying vec3 vWP;
void main(){
  vec3 P = vWP;
  vec3 C = cameraPosition;
  float inside = max(P.x - uDoor.x, 0.0);
  float d0 = length(P - C) * inside / max(P.x - C.x, 1e-3);
  float thick = 1.0 - exp(-d0 * 0.5);
  vec3 Q = C + (P - C) * ((uDoor.x + 2.2 - C.x) / max(P.x - C.x, 1e-3));
  float cz = Q.z / 2.0;
  float cy = (Q.y - 0.9) / 1.7;
  float core = exp(-(cz * cz * 1.5 + cy * cy * 1.4));
  float glow = thick * mix(0.16, 0.92, core) * (0.14 + 0.78 * uDoorI);
  // hotter low in the middle (yard lights beyond), falling off toward the head of the opening
  glow *= 0.75 + 0.35 * (1.0 - smoothstep(0.0, 3.2, Q.y));
  if (P.y < 0.02) glow *= 0.55;
  gl_FragColor = vec4(heat(glow), 1.0);
}`,
    side: THREE.BackSide,
    toneMapped: false,
  });
}

/** Light shaft in from the door: open frustum, additive. */
function beamGeometry() {
  const hw = D.doorHalfW;
  const len = 4.2;
  const x0 = D.x - 0.02;
  const x1 = D.x - len;
  const near = [
    [x0, 0, -hw],
    [x0, D.doorH, -hw],
    [x0, D.doorH, hw],
    [x0, 0, hw],
  ];
  const far = [
    [x1, 0, -hw - 1.1],
    [x1, D.doorH + 0.25, -hw - 1.1],
    [x1, D.doorH + 0.25, hw + 1.1],
    [x1, 0, hw + 1.1],
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  // three faces: left side, top, right side; uv.y = 0 at the door, 1 far
  for (const [a, b] of [
    [0, 1],
    [1, 2],
    [2, 3],
  ]) {
    const q = [near[a], near[b], far[b], far[a]];
    const quv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]);
      uv.push(...quv[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function beamMaterial(U: SetUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: VERT,
    fragmentShader:
      COMMON +
      /* glsl */ `
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float edge = pow(abs(dot(normalize(vN), V)), 1.1);
  float a = pow(1.0 - vUv.y, 2.0) * edge * uDoorI * 0.12 * (1.0 - smoothstep(0.0, 0.5, abs(vUv.x - 0.5) * 2.0 - 0.5));
  a *= fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(pow(uDoorCol, vec3(1.0 / 2.2)) * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/* ------------------------------------------------------------ dust */

function dustGeometry(n: number) {
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  let s = 77;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    pos.set([-4 + r() * 10.5, 0.4 + r() * 2.4, -0.9 + r() * 2.1], i * 3);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1, 1.5, 0), 8);
  return g;
}

function dustMaterial(U: SetUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uKeyPos: U.uKeyPos, uKeyI: U.uKeyI, uDoorI: U.uDoorI, uDoor: U.uDoor, uScale: { value: 1 }, uCol: { value: new THREE.Color(BRAND.ember) } },
    vertexShader: /* glsl */ `
attribute float seed;
uniform float uTime;
uniform float uScale;
uniform vec3 uKeyPos;
uniform float uKeyI;
uniform float uDoorI;
uniform vec3 uDoor;
varying float vA;
void main(){
  vec3 p = position;
  float ph = seed * 6.2831;
  p += vec3(sin(uTime * 0.13 + ph) * 0.12, sin(uTime * 0.09 + ph * 1.7) * 0.16, cos(uTime * 0.11 + ph) * 0.1);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vec3 k = p - (uKeyPos + vec3(0.0, 0.8, 0.0));
  float nearKey = exp(-dot(k, k) * 0.9) * uKeyI;
  float nearDoor = uDoorI * exp(-pow(uDoor.x - p.x, 2.0) * 0.25) * step(abs(p.z), uDoor.y + 0.5);
  vA = (0.25 + 0.6 * seed) * (nearKey + nearDoor) * (0.6 + 0.4 * sin(uTime * (0.4 + seed) + ph));
  gl_PointSize = uScale * (1.0 + seed * 1.3) / -mv.z;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uCol;
varying float vA;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vA;
  gl_FragColor = vec4(pow(uCol, vec3(1.0 / 2.2)) * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/* ------------------------------------------------------------ vignette */

function vignetteMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: { value: NIGHT_OUT.clone() } },
    vertexShader: /* glsl */ `
varying vec2 vQ;
void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform vec3 uNight;
varying vec2 vQ;
void main(){
  vec2 q = vQ * vec2(0.92, 1.0);
  float r = length(q);
  float a = smoothstep(0.62, 1.45, r) * 0.78 + smoothstep(0.55, 1.0, vQ.y) * 0.18;
  gl_FragColor = vec4(uNight, clamp(a, 0.0, 0.9));
}`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

/* ------------------------------------------------------------ status screen */

/** Two states side by side: standby (left), confirmed tick + OK (right). */
function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  const draw = () => {
    for (const [ox, on] of [
      [0, false],
      [128, true],
    ] as const) {
      g.fillStyle = '#0b1422';
      g.fillRect(ox, 0, 128, 96);
      g.strokeStyle = 'rgba(155,168,184,0.25)';
      g.lineWidth = 2;
      g.strokeRect(ox + 6, 6, 116, 84);
      if (!on) {
        g.fillStyle = 'rgba(155,168,184,0.45)';
        g.fillRect(ox + 40, 46, 48, 4);
      } else {
        g.strokeStyle = BRAND.ember;
        g.lineWidth = 9;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(ox + 26, 48);
        g.lineTo(ox + 42, 64);
        g.lineTo(ox + 70, 30);
        g.stroke();
        g.fillStyle = BRAND.paper;
        g.font = '600 26px Manrope, Inter, system-ui, sans-serif';
        g.textBaseline = 'middle';
        g.fillText('OK', ox + 78, 50);
      }
    }
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.ready.then(() => {
    draw();
    t.needsUpdate = true;
  });
  return t;
}

/* ------------------------------------------------------------ build */

export function buildSet(isLow: boolean) {
  const U = setUniforms();
  const root = new THREE.Group();
  root.name = 'journeySet';
  const owned: { dispose(): void }[] = [];
  const add = <T extends THREE.Object3D>(o: T, order = 0, name = '') => {
    o.renderOrder = order;
    o.name = name;
    root.add(o);
    return o;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, name = '') => {
    owned.push(g, m);
    return add(new THREE.Mesh(g, m), order, name);
  };

  const back = new THREE.CylinderGeometry(18, 18, 14, 32, 1, true);
  back.translate(1, 5, 0);
  const backdrop = mesh(back, backdropMaterial(U), -10, 'backdrop');
  backdrop.frustumCulled = false;
  const floorG = new THREE.PlaneGeometry(26, 18);
  floorG.rotateX(-Math.PI / 2);
  floorG.translate(1, 0, -2);
  mesh(floorG, floorMaterial(U, isLow), -5, 'floor');
  const solidsMat = surfaceMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
  const solids = mesh(solidsGeometry(), solidsMat, 0, 'solids');
  solids.receiveShadow = true;
  const voidG = new THREE.BoxGeometry(4.5, 4.2, 6.5);
  voidG.translate(D.x + 0.2 + 2.25, 2.1, 0);
  const doorVoid = mesh(voidG, doorVoidMaterial(U), 0, 'doorVoid');
  const beam = mesh(beamGeometry(), beamMaterial(U), 6, 'doorBeam');
  // light cones in the haze: desktop only (phones keep the floor pools and in-scatter)
  if (!isLow) mesh(coneGeometry(isLow), coneMaterial(U), 5, 'cones').frustumCulled = false;

  // cinematic vignette: one screen-space quad over the view (desktop)
  if (!isLow) mesh(new THREE.PlaneGeometry(2, 2), vignetteMaterial(), 100, 'vignette').frustumCulled = false;

  // scanner status screen
  const scrTex = screenTexture();
  scrTex.repeat.set(0.5, 1);
  const scrMat = new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false, color: new THREE.Color(1, 1, 1) });
  const scrG = new THREE.PlaneGeometry(0.13, 0.09);
  const screen = mesh(scrG, scrMat, 1, 'hmiScreen');
  screen.position.set(...SET.hmi.position);
  screen.rotation.y = SET.hmi.yaw;
  owned.push(scrTex);

  let dust: THREE.ShaderMaterial | null = null;
  if (!isLow) {
    dust = dustMaterial(U);
    const g = dustGeometry(90);
    owned.push(g, dust);
    add(new THREE.Points(g, dust), 4, 'dust').frustumCulled = false;
  }

  const update = (s: JourneyState, time: number, pxScale: number) => {
    for (let i = 0; i < NL; i++) U.uLampI.value[i] = s.lamps[i];
    U.uDoorI.value = s.door;
    U.uKeyPos.value.set(s.carton.x, 0, s.carton.z);
    U.uKeyI.value = s.key;
    U.uTime.value = time;
    const lit = s.door > 0.002;
    beam.visible = lit;
    doorVoid.visible = isLow ? s.door > 0.003 : s.stage >= 3;
    // screen: standby until the read is confirmed
    scrTex.offset.x = s.hmi > 0.5 ? 0.5 : 0;
    scrMat.color.setScalar(s.hmi > 0.5 ? 0.6 + 0.8 * s.hmi : 0.55);
    if (dust) dust.uniforms.uScale.value = pxScale;
  };

  return { root, U, update, dispose: () => owned.forEach((o) => o.dispose()) };
}
