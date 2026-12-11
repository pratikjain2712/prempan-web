/*
 * Shared pieces of the roller shutter and the hero bay it sits in:
 *
 *  - SHUTTER: dimensions (metres). Origin is the floor at the centre of the
 *    opening, the wall face is z = 0, +z faces the street.
 *  - nightLight(): one uniform object for the analytic night lighting (two
 *    sodium wall-packs, the warm spill out of the opening, a cool ambient and
 *    distance haze). Every custom material of the shutter and of the hero bay
 *    reads the same objects, so updating them once per frame lights it all.
 *  - NIGHT_GLSL: the lighting functions those materials share.
 *  - shutterTexture(): painted slats with worn PREMPAN stencil, bay 07,
 *    rust runs and slat seams (drawn in code, ported from v2 and reworked).
 *
 * No three.js lights and no shadow maps: the materials light themselves, so
 * the scene's light rig does not change the bay.
 */
import * as THREE from 'three';

/* ------------------------------------------------------------ dimensions */

const halfW = 1.55; // clear opening half width
const doorH = 2.9; // clear opening height (lintel)
const zc = 0.075; // curtain plane
const rc = 0.2; // coil radius where the curtain meets it
const rail = 0.09; // bottom rail height
const Cy = doorH + 0.07 + rc; // coil centre
const Cz = zc + rc;
export const SHUTTER = {
  halfW,
  doorH,
  zc,
  rc,
  rail,
  /** Curtain half width (edges run inside the guides). */
  curtainHalfW: halfW + 0.05,
  coil: { y: Cy, z: Cz },
  /** Hood box: bottom, top, front. */
  hood: { bottom: Cy - rc - 0.06, top: Cy + rc + 0.05, front: Cz + rc + 0.05 },
  /** Highest the bottom rail goes (its bottom edge). */
  maxLift: Cy - rc - 0.06 - rail - 0.025,
  /** Slat pitch target (75 mm laths). */
  pitch: 0.075,
} as const;

/** Curtain length from the top of the bottom rail, including what is already on the coil. */
export const CURTAIN_LEN = Cy + 0.42 - rail;
export const SLATS = Math.round(CURTAIN_LEN / SHUTTER.pitch);

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Height of the bottom edge of the curtain for a pose. `unlock` gives a small
 * jolt: once the lock lets go the curtain kicks up ~2 cm and settles at ~1 cm,
 * which is what lets a line of light out under the rail.
 */
export function shutterLift(open: number, unlock: number) {
  const u = clamp01(unlock);
  const settle = 0.009 * smooth(0.55, 0.85, u);
  const g = (u - 0.68) / 0.07;
  const bump = 0.011 * Math.exp(-g * g) * (u > 0.5 ? 1 : 0);
  const base = settle + bump;
  const o = clamp01(open);
  return base + o * (SHUTTER.maxLift - base);
}

/* ------------------------------------------------------------ lighting */

export type NightLight = Record<string, THREE.IUniform>;

/** Fresh lighting uniforms, set to "lamps on, shutter closed". */
export function nightLight(): NightLight {
  return {
    uLampPos: { value: [new THREE.Vector3(-2.2, 3.62, 0.3), new THREE.Vector3(2.2, 3.62, 0.3)] },
    uLampI: { value: [4.2, 4.2] },
    uLampCol: { value: [new THREE.Color('#ff8a2a'), new THREE.Color('#ff8a2a')] },
    uLampAxis: { value: new THREE.Vector3(0, -1, 0.34).normalize() },
    uSpillCol: { value: new THREE.Color('#ff9a3c') },
    uSpillI: { value: 0 },
    uSpillRefl: { value: 0 },
    uOpenH: { value: 0 },
    uHalfW: { value: halfW },
    uDoorH: { value: doorH },
    uAmb: { value: new THREE.Color('#1a2638') },
    uFogCol: { value: new THREE.Color('#05080f') },
    uFogDen: { value: 0.045 },
  };
}

/** Light at a point: two downlight wall-packs and the spill from the opening. */
export const NIGHT_GLSL = /* glsl */ `
uniform vec3 uLampPos[2];
uniform float uLampI[2];
uniform vec3 uLampCol[2];
uniform vec3 uLampAxis;
uniform vec3 uSpillCol;
uniform float uSpillI;
uniform float uSpillRefl;
uniform float uOpenH;
uniform float uHalfW;
uniform float uDoorH;
uniform vec3 uAmb;
uniform vec3 uFogCol;
uniform float uFogDen;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}

// diffuse + a broad sheen from the wall-packs; spec = strength of the sheen
vec3 lampLight(vec3 P, vec3 N, vec3 V, float spec, float gloss){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    float dist = length(d);
    vec3 L = d / dist;
    float ndl = max(dot(N, L), 0.0);
    float cone = smoothstep(-0.38, 0.75, dot(-L, uLampAxis));
    float att = 1.0 / (1.0 + 0.16 * dist * dist);
    vec3 H = normalize(L + V);
    float s = spec * pow(max(dot(N, H), 0.0), gloss) * ndl;
    sum += uLampCol[i] * uLampI[i] * (ndl + s) * cone * att;
  }
  return sum;
}

// warm light leaving the opening below the curtain (area light, nearest point)
vec3 spillLight(vec3 P, vec3 N){
  vec3 Q = vec3(clamp(P.x, -uHalfW, uHalfW), clamp(P.y, 0.0, uOpenH), -0.45);
  vec3 d = Q - P;
  float dist = length(d);
  vec3 L = d / max(dist, 1e-4);
  float ndl = max(dot(N, L), 0.0);
  float front = smoothstep(-0.05, 0.25, P.z);
  float side = max(abs(P.x) - uHalfW, 0.0);
  float spread = exp(-side * side / (0.5 + P.z * 0.8));
  return uSpillCol * uSpillI * ndl * front * spread / (1.0 + 0.22 * dist * dist);
}

float fogKeep(float dist){ return exp(-uFogDen * uFogDen * dist * dist); }
vec3 fogged(vec3 c, float dist){ return mix(uFogCol, c, fogKeep(dist)); }
`;

/** Vertex shader shared by the static lit materials (world position, normal, uv, optional colour). */
export const LIT_VERT = /* glsl */ `
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
#ifdef VCOL
attribute vec3 color;
attribute float emit;
varying vec3 vCol;
varying float vEmit;
#endif
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  #ifdef VCOL
  vCol = color; vEmit = emit;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const OUT_GLSL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/**
 * Painted steel with vertex colours (+ emissive flag): hood, guides, rail,
 * lock, lamps, bollards. `gloss` per material; a little grime noise.
 */
export function metalMaterial(light: NightLight, opts: { spec?: number; gloss?: number; doubleSide?: boolean } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...light, uSpec: { value: opts.spec ?? 0.6 }, uGloss: { value: opts.gloss ?? 18 } },
    vertexShader: LIT_VERT,
    fragmentShader:
      NIGHT_GLSL +
      /* glsl */ `
uniform float uSpec;
uniform float uGloss;
varying vec3 vWP;
varying vec3 vN;
varying vec3 vCol;
varying float vEmit;
void main(){
  vec3 P = vWP;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - P);
  float g = 0.82 + 0.3 * vnoise(P.xy * 11.0 + P.z * 5.0);
  vec3 lit = uAmb * (0.8 + 0.35 * N.y) + lampLight(P, N, V, uSpec * 6.0, uGloss) + spillLight(P, N);
  // bounce off the lamp-lit wall and apron (keeps faces turned from the lamps readable)
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    lit += uLampCol[i] * uLampI[i] * 0.05 * (0.7 + 0.3 * N.z) / (1.0 + 0.35 * dot(d, d));
  }
  vec3 c = vCol * g * lit;
  if (!gl_FrontFacing) c *= 0.15; // inside of the hood box
  // emissive parts are lamp lenses: they follow the nearer lamp's output
  float li = (P.x < 0.0 ? uLampI[0] : uLampI[1]) / 3.9;
  c = mix(c, vCol * pow(max(li, 0.0), 0.6), vEmit);
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT_GLSL}
}`,
    defines: { VCOL: '' },
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/* ------------------------------------------------------------ geometry helpers */

const tmpColor = new THREE.Color();
type RGB = THREE.ColorRepresentation | [number, number, number];

/** Non-indexed geometry with position, normal, uv, color, emit (what the lit materials read). */
export function tag(g: THREE.BufferGeometry, color: RGB, emit = 0) {
  const n0 = g.index ? g.toNonIndexed() : g;
  if (!n0.getAttribute('normal')) n0.computeVertexNormals();
  if (!n0.getAttribute('uv')) n0.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n0.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(n0.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n0.deleteAttribute(k);
  const n = n0.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  const em = new Float32Array(n).fill(emit);
  const [r, gg, b] = Array.isArray(color) ? color : (tmpColor.set(color), [tmpColor.r, tmpColor.g, tmpColor.b]);
  for (let i = 0; i < n; i++) col.set([r, gg, b], i * 3);
  n0.setAttribute('color', new THREE.BufferAttribute(col, 3));
  n0.setAttribute('emit', new THREE.BufferAttribute(em, 1));
  n0.clearGroups();
  return n0;
}

export function box(x: number, y: number, z: number, w: number, h: number, d: number, color: RGB, emit = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return tag(g, color, emit);
}

export function cylY(x: number, y: number, z: number, r: number, h: number, color: RGB, seg = 14, r2 = r) {
  const g = new THREE.CylinderGeometry(r, r2, h, seg, 1);
  g.translate(x, y, z);
  return tag(g, color);
}

/** Cylinder along x (axles, hinge knuckles, handle bars). */
export function cylX(x: number, y: number, z: number, r: number, len: number, color: RGB, seg = 12) {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return tag(g, color);
}

/** Cylinder along z (bosses on end plates are along x; this is for studs facing out). */
export function cylZ(x: number, y: number, z: number, r: number, len: number, color: RGB, seg = 12) {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return tag(g, color);
}

/**
 * Extrude a 2D profile in (z, y) along x from x0 to x1. Normals come from the
 * profile (smooth), so a rounded hood front reads as one curved sheet.
 */
export function extrudeX(pts: [number, number][], x0: number, x1: number, color: RGB, smoothNormals = true) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const n = pts.length;
  const normals = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dz = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dz, dy) || 1;
    // outward for a profile drawn clockwise seen from +x: (dy, -dz) in (z, y)
    return [dy / l, -dz / l] as [number, number];
  });
  for (let i = 0; i < n - 1; i++) {
    const [za, ya] = pts[i];
    const [zb, yb] = pts[i + 1];
    let na = normals[i];
    let nb = normals[i + 1];
    if (!smoothNormals) {
      const dz = zb - za;
      const dy = yb - ya;
      const l = Math.hypot(dz, dy) || 1;
      na = nb = [dy / l, -dz / l];
    }
    const quad = [
      [x0, ya, za, na],
      [x1, ya, za, na],
      [x1, yb, zb, nb],
      [x0, ya, za, na],
      [x1, yb, zb, nb],
      [x0, yb, zb, nb],
    ] as const;
    for (const [x, y, z, nn] of quad) {
      pos.push(x, y, z);
      nor.push(0, nn[1], nn[0]);
      uv.push(0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return tag(g, color);
}

/* ------------------------------------------------------------ stencil texture */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Op =
  | { k: 'rect'; x: number; y: number; w: number; h: number }
  | { k: 'rrect'; x: number; y: number; w: number; h: number; r: [number, number, number, number] }
  | { k: 'poly'; p: number[] }
  | { k: 'cut'; x: number; y: number; w: number; h: number }
  | { k: 'cutr'; x: number; y: number; w: number; h: number; r: [number, number, number, number] };

/* Stencil block glyphs in unit space: height 1, y down. Bridges are the cuts. */
const T = 0.2;
const G = 0.06;
const GLYPHS: Record<string, { w: number; ops: Op[] }> = {
  P: {
    w: 0.62,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rrect', x: 0, y: 0, w: 0.62, h: 0.58, r: [0, 0.22, 0.22, 0] },
      { k: 'cutr', x: T, y: T, w: 0.62 - 2 * T, h: 0.58 - 2 * T, r: [0, 0.06, 0.06, 0] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.58 },
    ],
  },
  R: {
    w: 0.66,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rrect', x: 0, y: 0, w: 0.64, h: 0.56, r: [0, 0.22, 0.22, 0] },
      { k: 'cutr', x: T, y: T, w: 0.64 - 2 * T, h: 0.56 - 2 * T, r: [0, 0.06, 0.06, 0] },
      { k: 'poly', p: [0.3, 0.5, 0.3 + T * 1.15, 0.5, 0.66, 1, 0.66 - T * 1.2, 1] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.62 },
    ],
  },
  E: {
    w: 0.56,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0, y: 0, w: 0.56, h: T },
      { k: 'rect', x: 0, y: 0.5 - T / 2, w: 0.48, h: T },
      { k: 'rect', x: 0, y: 1 - T, w: 0.56, h: T },
      { k: 'cut', x: T, y: 0, w: G, h: 1 },
    ],
  },
  M: {
    w: 0.88,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0.88 - T, y: 0, w: T, h: 1 },
      { k: 'poly', p: [0, 0, T * 1.05, 0, 0.44 + T * 0.55, 0.68, 0.44 - T * 0.55, 0.68] },
      { k: 'poly', p: [0.88, 0, 0.88 - T * 1.05, 0, 0.44 - T * 0.55, 0.68, 0.44 + T * 0.55, 0.68] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.8 },
      { k: 'cut', x: 0.88 - T - G, y: 0, w: G, h: 0.8 },
    ],
  },
  A: {
    w: 0.66,
    ops: [
      { k: 'rrect', x: 0, y: 0, w: 0.66, h: 1, r: [0.24, 0.24, 0, 0] },
      { k: 'cutr', x: T, y: T, w: 0.66 - 2 * T, h: 1.01 - T, r: [0.05, 0.05, 0, 0] },
      { k: 'rect', x: 0, y: 0.54, w: 0.66, h: T },
      { k: 'cut', x: 0.33 - G / 2, y: 0, w: G, h: 0.54 + T },
    ],
  },
  N: {
    w: 0.68,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0.68 - T, y: 0, w: T, h: 1 },
      { k: 'poly', p: [0, 0, T * 1.3, 0, 0.68, 1, 0.68 - T * 1.3, 1] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.6 },
      { k: 'cut', x: 0.68 - T - G, y: 0.4, w: G, h: 0.6 },
    ],
  },
  '0': {
    w: 0.6,
    ops: [
      { k: 'rrect', x: 0, y: 0, w: 0.6, h: 1, r: [0.24, 0.24, 0.24, 0.24] },
      { k: 'cutr', x: T, y: T, w: 0.6 - 2 * T, h: 1 - 2 * T, r: [0.06, 0.06, 0.06, 0.06] },
      { k: 'cut', x: 0.3 - G / 2, y: 0, w: G, h: T + 0.01 },
      { k: 'cut', x: 0.3 - G / 2, y: 1 - T - 0.01, w: G, h: T + 0.02 },
    ],
  },
  '7': {
    w: 0.56,
    ops: [
      { k: 'rect', x: 0, y: 0, w: 0.56, h: T },
      { k: 'poly', p: [0.56 - T * 1.2, T, 0.56, T, 0.26 + T * 0.6, 1, 0.26 - T * 0.6, 1] },
      { k: 'cut', x: 0, y: T, w: 0.56, h: G },
    ],
  },
};

function rrectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: [number, number, number, number]) {
  const [tl, tr, br, bl] = r;
  c.beginPath();
  c.moveTo(x + tl, y);
  c.lineTo(x + w - tr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + tr);
  c.lineTo(x + w, y + h - br);
  c.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  c.lineTo(x + bl, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - bl);
  c.lineTo(x, y + tl);
  c.quadraticCurveTo(x, y, x + tl, y);
  c.closePath();
}

function stencilText(c: CanvasRenderingContext2D, text: string, x0: number, y0: number, unit: number, track = 0.15) {
  let x = x0;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) {
      x += unit * 0.4;
      continue;
    }
    for (const op of g.ops) {
      const cut = op.k === 'cut' || op.k === 'cutr';
      c.globalCompositeOperation = cut ? 'destination-out' : 'source-over';
      if (op.k === 'rect' || op.k === 'cut') {
        c.fillRect(x + op.x * unit, y0 + op.y * unit, op.w * unit, op.h * unit);
      } else if (op.k === 'rrect' || op.k === 'cutr') {
        rrectPath(c, x + op.x * unit, y0 + op.y * unit, op.w * unit, op.h * unit, op.r.map((v) => v * unit) as [number, number, number, number]);
        c.fill();
      } else {
        c.beginPath();
        for (let i = 0; i < op.p.length; i += 2) {
          const px = x + op.p[i] * unit;
          const py = y0 + op.p[i + 1] * unit;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
        c.fill();
      }
    }
    x += (g.w + track) * unit;
  }
  c.globalCompositeOperation = 'source-over';
  return x - x0 - track * unit;
}

function measure(text: string, unit: number, track = 0.15) {
  let w = 0;
  for (const ch of text) w += ((GLYPHS[ch]?.w ?? 0.4) + track) * unit;
  return w - track * unit;
}

/**
 * Painted slats with a worn stencil PREMPAN, bay 07, rust and grime runs and
 * seams aligned with the slat geometry. UV v runs from the top of the bottom
 * rail (0) to the end of the curtain (1), u across the full curtain width.
 */
export function shutterTexture(size: number, anisotropy: number) {
  const W = size;
  const H = size;
  const width = SHUTTER.curtainHalfW * 2;
  const height = CURTAIN_LEN;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const r = rng(7);
  const my = H / height;
  const mx = W / width;
  const px = W / 1024;

  // base paint: deep steel blue-grey, a little lighter where the sun has had it
  const base = c.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#5b6572');
  base.addColorStop(0.55, '#4d5664');
  base.addColorStop(1, '#434b57');
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);

  // soft mottling
  for (let i = 0; i < 80; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (0.04 + r() * 0.18) * W;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.55;
    g.addColorStop(0, dark ? 'rgba(18,22,28,0.17)' : 'rgba(126,134,144,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // edge zones that rub in the guides are darker and greasier
  for (const side of [0, 1]) {
    const g = c.createLinearGradient(side ? W : 0, 0, side ? W - 0.09 * mx : 0.09 * mx, 0);
    g.addColorStop(0, 'rgba(10,12,16,0.55)');
    g.addColorStop(1, 'rgba(10,12,16,0)');
    c.fillStyle = g;
    c.fillRect(side ? W - 0.09 * mx : 0, 0, 0.09 * mx, H);
  }

  // stencil lettering on its own layer so wear only bites the paint
  const lay = document.createElement('canvas');
  lay.width = W;
  lay.height = H;
  const l = lay.getContext('2d')!;
  const unit = 0.4 * my;
  const text = 'PREMPAN';
  const tw = measure(text, unit, 0.17);
  const tx = (W - tw) / 2;
  const ty = H - 1.42 * my - unit / 2;
  l.fillStyle = '#ece5d4';
  l.save();
  l.filter = `blur(${Math.max(1, unit * 0.03)}px)`;
  l.globalAlpha = 0.4;
  stencilText(l, text, tx, ty, unit, 0.17);
  l.restore();
  stencilText(l, text, tx, ty, unit, 0.17);
  // bay number, upper right, with a painted keyline box
  const u2 = 0.2 * my;
  const bw = measure('07', u2);
  const bx = W - bw - 0.34 * mx;
  const by = H - 2.42 * my - u2 / 2;
  stencilText(l, '07', bx, by, u2);
  l.strokeStyle = '#ece5d4';
  l.lineWidth = Math.max(2, 0.012 * my);
  l.strokeRect(bx - u2 * 0.35, by - u2 * 0.3, bw + u2 * 0.7, u2 * 1.6);
  // small "KEEP CLEAR" style bar either side of the number is noise; keep it clean.

  // wear: speckle, chips and scuffed bands
  l.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W * 9; i++) {
    l.globalAlpha = 0.25 + r() * 0.6;
    l.fillRect(r() * W, r() * H, 1 + r() * (W / 700), 1 + r() * (W / 900));
  }
  for (let i = 0; i < 170; i++) {
    const x = r() * W;
    const y = r() * H;
    l.globalAlpha = 0.5 + r() * 0.5;
    const n = 3 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) {
      l.beginPath();
      l.arc(x + (r() - 0.5) * W * 0.012, y + (r() - 0.5) * W * 0.006, (0.4 + r() * 1.6) * px, 0, Math.PI * 2);
      l.fill();
    }
  }
  for (let i = 0; i < 26; i++) {
    const y = r() * H;
    const x = r() * W;
    const len = (0.05 + r() * 0.3) * W;
    const g = l.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, `rgba(0,0,0,${0.3 + r() * 0.4})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.globalAlpha = 1;
    l.fillStyle = g;
    l.fillRect(x, y, len, (0.6 + r() * 1.6) * px);
  }
  const slatH = (CURTAIN_LEN / SLATS) * my;
  // paint cracks along the slat seams
  l.globalAlpha = 0.75;
  l.fillStyle = '#000';
  for (let i = 1; i < SLATS; i++) l.fillRect(0, H - i * slatH - px, W, 2 * px);
  l.globalCompositeOperation = 'source-over';
  l.globalAlpha = 1;
  c.globalAlpha = 0.92;
  c.drawImage(lay, 0, 0);
  c.globalAlpha = 1;

  // slat seams: dark groove and a light lip under it (the geometry does the relief)
  for (let i = 0; i <= SLATS; i++) {
    const y = H - i * slatH;
    c.fillStyle = 'rgba(6,8,12,0.7)';
    c.fillRect(0, y - 1.5 * px, W, 3 * px);
    c.fillStyle = 'rgba(190,196,204,0.08)';
    c.fillRect(0, y - slatH * 0.16, W, 1.5 * px);
  }

  // rust and grime runs from the seams downward
  for (let i = 0; i < 110; i++) {
    const x = r() * W;
    const y = r() * H;
    const len = (0.02 + r() * 0.16) * H;
    const g = c.createLinearGradient(0, y, 0, y + len);
    const rust = r() < 0.5;
    g.addColorStop(0, rust ? `rgba(122,66,30,${0.22 + r() * 0.28})` : `rgba(12,14,18,${0.15 + r() * 0.25})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x, y, (1 + r() * 3) * px, len);
  }
  // a few heavier rust blooms low down, where water splashes
  for (let i = 0; i < 14; i++) {
    const x = r() * W;
    const y = H - r() * 0.5 * my;
    const rad = (6 + r() * 18) * px;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(110,58,24,0.45)');
    g.addColorStop(1, 'rgba(110,58,24,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // dirt splash near the bottom
  const dirt = c.createLinearGradient(0, H - 0.45 * my, 0, H);
  dirt.addColorStop(0, 'rgba(30,24,18,0)');
  dirt.addColorStop(1, 'rgba(30,24,18,0.5)');
  c.fillStyle = dirt;
  c.fillRect(0, H - 0.45 * my, W, 0.45 * my);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/* ------------------------------------------------------------ tone helpers */

/** three's ACES filmic curve (same as the renderer), for one linear RGB colour. */
function aces(c: [number, number, number], exposure: number): [number, number, number] {
  const k = exposure / 0.6;
  const [r, g, b] = c.map((v) => v * k);
  const i = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b];
  const f = i.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
  return [
    1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2],
    -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2],
    -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2],
  ];
}

/**
 * The linear colour that comes out of ACES as `target` (an sRGB hex), so
 * haze in tone-mapped shaders fades into exactly the page background.
 */
export function preToneMapped(target: string, exposure: number) {
  const t = new THREE.Color(target); // linear
  const want: [number, number, number] = [t.r, t.g, t.b];
  const x: [number, number, number] = [want[0] * 4, want[1] * 4, want[2] * 4];
  for (let it = 0; it < 60; it++) {
    const y = aces(x, exposure);
    for (let k = 0; k < 3; k++) x[k] = Math.max(0, x[k] + (want[k] - y[k]) * 2.5);
  }
  return new THREE.Color(x[0], x[1], x[2]);
}
