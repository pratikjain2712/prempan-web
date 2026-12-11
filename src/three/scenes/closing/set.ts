/*
 * The closing scene's minimal environment, in the same night world as the
 * other scenes (shared night-light uniforms, NIGHT_GLSL):
 *
 *   night     the page's navy behind everything (one screen quad)
 *   ground    one transparent mesh: the dock deck (wet concrete, a worn
 *             yellow edge line) and the road beyond (wet asphalt, worn
 *             edge lines), with lamp pools, the open truck's warm spill,
 *             headlamp light ahead of the truck, tail-lamp red on the wet,
 *             sharp lamp reflections, contact shading under the truck; it
 *             melts into the night at its rims
 *   statics   bake items (merged by the scene into one solid mesh): rubber
 *             dock bumpers, edge nosing, the roller track with its
 *             cantilevered end, the dock lamp on its pole, two street lamps
 *   cone      the dock lamp's cone in the haze (desktop)
 *   glows     one mesh of camera-facing glows: dock lamp, street lamps and
 *             the truck's two tail lamps (moved per frame; they keep a
 *             minimum size, so far off they are two small warm points)
 *   cargo     the inside of the truck's container glowing warm (truck-local)
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NIGHT_GLSL, OUT_GLSL, type NightLight } from '../../objects/Shutter';
import { QUALITY } from '../../core/quality';
import { surfFromRough, type Item, type Surf } from '../warehouse/bake';
import { bx, item } from '../models/set';
import { DOCK, DOCK_LAMP, DOCK_POLE, LAMP_AXIS, ROAD, STREET, streetHead, TRACK, TRUCK, type V3 } from './layout';

const LOW = QUALITY === 'low';
const defs = (): Record<string, string> => (LOW ? { LOW: '' } : {});

const PAINT = surfFromRough(0.5, 0.3);
const STEEL = surfFromRough(0.4, 0.8);
const RUBBER = surfFromRough(0.85, 0);
const LENS: Surf = [0, 1, 0, 1];
const LENS_COL: [number, number, number] = [1.5, 0.52, 0.13];

/** Same display-referred ramp the other scenes use for warm haze. */
const HEAT = /* glsl */ `
vec3 heat(float t){
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.03, 0.012, 0.01);
  vec3 c1 = vec3(0.42, 0.11, 0.02);
  vec3 c2 = vec3(1.0, 0.478, 0.102);
  vec3 c3 = vec3(1.0, 0.694, 0.361);
  if (t < 0.3) return mix(c0, c1, t / 0.3);
  if (t < 0.62) return mix(c1, c2, (t - 0.3) / 0.32);
  return mix(c2, c3, (t - 0.62) / 0.38);
}`;

const NIGHT_SRGB = new THREE.Color().setRGB(8 / 255, 13 / 255, 24 / 255, THREE.LinearSRGBColorSpace);

/* ------------------------------------------------------------ backdrop */

/** The page's night behind everything (additive glows add light over it, as in the other scenes). */
export function backdrop() {
  const g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uNight: { value: NIGHT_SRGB } },
    vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uNight; void main(){ gl_FragColor = vec4(uNight, 1.0); }`,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'night';
  return { mesh, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ ground */

function groundGeometry() {
  const road = new THREE.PlaneGeometry(DOCK.halfW * 2, -ROAD.far, 1, 1);
  road.rotateX(-Math.PI / 2);
  road.translate(0, 0, ROAD.far / 2);
  const deck = new THREE.PlaneGeometry(DOCK.halfW * 2, DOCK.depth, 1, 1);
  deck.rotateX(-Math.PI / 2);
  deck.translate(0, DOCK.y, DOCK.depth / 2);
  // the dock face, toward the road (seen only from low and to the side)
  const face = new THREE.PlaneGeometry(DOCK.halfW * 2, DOCK.y, 1, 1);
  face.rotateY(Math.PI);
  face.translate(0, DOCK.y / 2, 0);
  const g = mergeGeometries([road, deck, face], false)!;
  [road, deck, face].forEach((x) => x.dispose());
  g.deleteAttribute('uv');
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, ROAD.far / 2), -ROAD.far);
  return g;
}

export type GroundUniforms = {
  uStreet: THREE.IUniform<THREE.Vector3[]>;
  uStreetI: THREE.IUniform<number>;
  uStreetCol: THREE.IUniform<THREE.Color>;
  uTail: THREE.IUniform<THREE.Vector3[]>;
  uTailI: THREE.IUniform<number>;
  /** Truck: origin z, headlamp level, front z. */
  uTruck: THREE.IUniform<THREE.Vector3>;
};

export function groundMaterial(L: NightLight) {
  const u: GroundUniforms = {
    uStreet: { value: STREET.map((_, i) => new THREE.Vector3(...streetHead(i))) },
    uStreetI: { value: 1 },
    uStreetCol: { value: new THREE.Color('#ff8a2a').multiplyScalar(2.6) },
    uTail: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uTailI: { value: 0 },
    uTruck: { value: new THREE.Vector3(TRUCK.z, 0, TRUCK.z - TRUCK.front) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...L, ...u },
    vertexShader: /* glsl */ `
varying vec3 vWP;
varying vec3 vN;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader:
      NIGHT_GLSL +
      /* glsl */ `
uniform vec3 uStreet[2];
uniform float uStreetI;
uniform vec3 uStreetCol;
uniform vec3 uTail[2];
uniform float uTailI;
uniform vec3 uTruck;
varying vec3 vWP;
varying vec3 vN;

float boxD(vec2 p, vec2 h){ vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }

// one wall-pack / pole lamp: diffuse with the shared downlight cone
vec3 oneLamp(vec3 P, vec3 N, int i){
  vec3 d = uLampPos[i] - P;
  float dist = length(d);
  vec3 L = d / dist;
  float cone = smoothstep(-0.38, 0.75, dot(-L, uLampAxis));
  return uLampCol[i] * uLampI[i] * max(dot(N, L), 0.0) * cone / (1.0 + 0.16 * dist * dist);
}

// sharp + broad reflection of a point light in the wet
vec3 glint(vec3 P, vec3 R, vec3 pos, vec3 col, float sharp){
  vec3 dv = normalize(pos - P) - R;
  float e = (dv.x * dv.x + dv.z * dv.z) * 900.0 * sharp + dv.y * dv.y * 60.0;
  #ifdef LOW
  return col * (exp(-e * 0.35) * 2.6 + exp(-e * 0.05) * 0.35);
  #else
  return col * (exp(-e) * 8.0 + exp(-e * 0.06) * 0.4);
  #endif
}

void main(){
  vec3 P = vWP;
  vec3 toP = P - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  bool face = vN.y < 0.5;
  bool deck = !face && P.y > 0.5;
  float n1 = vnoise(P.xz * 1.1);
  #ifdef LOW
  float n2 = 0.5, n3 = 0.5;
  #else
  float n2 = vnoise(P.xz * 6.0);
  float n3 = vnoise(P.xz * 23.0);
  #endif
  float aw = max(fwidth(P.z), fwidth(P.x)) * 0.7;
  float wear = smoothstep(0.25, 0.75, vnoise(P.xz * 3.3 + 5.0) * 0.7 + n3 * 0.3);
  vec3 alb;
  float wet;
  float alpha;
  if (deck || face) {
    // sealed dock concrete: saw cuts, a worn yellow line along the edge
    alb = vec3(0.16, 0.16, 0.165) * (0.7 + 0.35 * n1 + 0.15 * n2 + 0.08 * n3);
    vec2 jq = P.xz / 3.0 + vec2(0.5, 0.0);
    vec2 jc = abs(fract(jq) - 0.5);
    vec2 jw = fwidth(jq);
    float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
    alb *= 1.0 - 0.35 * joint * step(0.3, P.z);
    float line = (smoothstep(0.12 - aw, 0.12 + aw, P.z) - smoothstep(0.24 - aw, 0.24 + aw, P.z)) * (1.0 - step(abs(P.x - ${TRACK.x.toFixed(2)}), ${(TRACK.halfW + 0.06).toFixed(2)}));
    alb = mix(alb, vec3(0.62, 0.43, 0.06) * (0.75 + 0.3 * n2), line * (0.5 + 0.45 * wear));
    wet = mix(0.35, 0.9, smoothstep(0.42, 0.62, vnoise(P.xz * 0.5 + 3.1) * 0.7 + vnoise(P.xz * 1.7 + 9.0) * 0.3));
    if (face) { alb *= 0.7; wet = 0.0; }
    alpha = (1.0 - smoothstep(2.6, 5.6, abs(P.x))) * (1.0 - smoothstep(4.0, 7.6, P.z));
  } else {
    // wet asphalt; worn white edge lines; rougher verge outside them
    alb = vec3(0.085, 0.088, 0.095) * (0.72 + 0.3 * n1 + 0.2 * n2 + 0.22 * n3);
    float ex = abs(abs(P.x) - ${ROAD.halfW.toFixed(2)});
    float paint = 1.0 - smoothstep(0.05 - aw, 0.05 + aw * 2.0, ex);
    alb = mix(alb, vec3(0.6, 0.6, 0.58) * (0.75 + 0.3 * n2), paint * (0.45 + 0.45 * wear));
    float verge = smoothstep(${ROAD.halfW.toFixed(2)} + 0.1, ${ROAD.halfW.toFixed(2)} + 0.5, abs(P.x));
    alb *= 1.0 - 0.3 * verge;
    wet = mix(0.6, 1.0, smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3));
    wet *= 1.0 - 0.5 * verge;
    alpha = 1.0 - smoothstep(${ROAD.halfW.toFixed(2)} + 0.8, ${ROAD.halfW.toFixed(2)} + 4.2, abs(P.x));
  }
  alb *= mix(1.0, 0.55, wet);
  // contact shading under the truck and the track
  float ao = 1.0;
  if (!deck) {
    float sd = boxD(P.xz - vec2(0.0, uTruck.x), vec2(1.15, 3.65));
    ao *= 1.0 - 0.78 * (1.0 - smoothstep(-0.3, 0.75, sd));
  } else {
    float sd = boxD(P.xz - vec2(${TRACK.x.toFixed(2)}, ${((TRACK.z0 + 0.0) / 2).toFixed(2)}), vec2(${TRACK.halfW.toFixed(2)}, ${(TRACK.z0 / 2).toFixed(2)}));
    ao *= 1.0 - 0.45 * (1.0 - smoothstep(-0.05, 0.25, sd));
  }
  vec3 N = face ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 lit = uAmb * 0.9 + oneLamp(P, N, 0);
  if (deck) lit += oneLamp(P, N, 1) * 0.6 + spillLight(P, N) * 0.8;
  for (int i = 0; i < 2; i++) {
    vec3 d = uStreet[i] - P;
    float dd = dot(d, d);
    vec3 L = d * inversesqrt(dd);
    lit += uStreetCol * uStreetI * max(dot(N, L), 0.0) * smoothstep(0.25, 0.9, L.y) / (1.0 + 0.05 * dd);
  }
  if (!deck && !face) {
    // headlamps: a pool on the road ahead of the cab
    vec2 q = P.xz - vec2(0.0, uTruck.z);
    float ahead = -q.y;
    float wdt = 1.3 + 0.16 * max(ahead, 0.0);
    float pool = exp(-q.x * q.x / (wdt * wdt)) * smoothstep(-0.4, 1.4, ahead) * exp(-max(ahead, 0.0) / 11.0);
    lit += vec3(1.0, 0.86, 0.66) * 2.2 * uTruck.y * pool;
    // red of the tail lamps on the road just behind
    for (int i = 0; i < 2; i++) {
      vec2 t = P.xz - uTail[i].xz;
      lit += vec3(1.0, 0.12, 0.04) * uTailI * 0.9 * exp(-dot(t, t) * 2.2) * step(uTail[i].z - 0.1, P.z);
    }
  }
  vec3 c = alb * ao * lit;
  if (!face) {
    float rough = mix(0.09, 0.02, wet);
    #ifdef LOW
    vec3 Nr = N;
    #else
    vec2 pn = vec2(vnoise(P.xz * vec2(14.0, 5.0)) - 0.5, vnoise(P.xz * vec2(5.0, 14.0) + 17.0) - 0.5) * rough;
    vec3 Nr = normalize(vec3(pn.x, 1.0, pn.y));
    #endif
    vec3 R = reflect(V, Nr);
    float fres = 0.05 + 0.95 * pow(1.0 - max(dot(-V, Nr), 0.0), 4.0);
    vec3 refl = glint(P, R, uLampPos[0], uLampCol[0] * uLampI[0], 1.0);
    for (int i = 0; i < 2; i++) {
      refl += glint(P, R, uStreet[i], uStreetCol * uStreetI * 1.4, 1.0);
      if (!deck) refl += glint(P, R, uTail[i], vec3(1.0, 0.14, 0.04) * uTailI * 2.2, 2.5);
    }
    // the open, lit truck mirrored in the wet deck
    if (deck && R.z < -0.001) {
      float tt = -P.z / R.z;
      vec3 H = P + R * tt;
      float blur = 0.03 + tt * (0.02 + rough * 0.6);
      float mx = 1.0 - smoothstep(uHalfW - blur, uHalfW + blur, abs(H.x));
      float inDoor = mx * smoothstep(${DOCK.y.toFixed(2)} + 0.1 - blur, ${DOCK.y.toFixed(2)} + 0.1 + blur, H.y) * (1.0 - smoothstep(uOpenH - blur, uOpenH + blur, H.y));
      refl += uSpillCol * uSpillRefl * inDoor;
    }
    c += refl * fres * wet * mix(0.35, 1.0, ao);
  }
  gl_FragColor = vec4(fogged(c, dist), alpha);
  ${OUT_GLSL}
}`,
    defines: defs(),
    transparent: true,
    depthWrite: false,
  });
  return { material: m, u };
}

export function groundMesh(L: NightLight) {
  const { material, u } = groundMaterial(L);
  const mesh = new THREE.Mesh(groundGeometry(), material);
  mesh.name = 'ground';
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  return { mesh, u, dispose: () => (mesh.geometry.dispose(), material.dispose()) };
}

/* ------------------------------------------------------------ statics */

const cylY = (x: number, y0: number, y1: number, z: number, r: number, seg: number) => {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, true);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
};

/** Everything that never moves, as bake items (merged by the scene into one solid mesh). */
export function staticItems(): Item[] {
  const it: Item[] = [];
  const y = DOCK.y;
  // steel nosing along the dock edge
  it.push(item(bx(0, y - 0.04, 0.03, 9, 0.08, 0.06), '#3a414a', STEEL));
  // rubber bumpers on the face, on steel backing plates
  for (const x of DOCK.bumpers) {
    it.push(item(bx(x, 0.8, -0.015, 0.36, 0.5, 0.03), '#2a3038', STEEL));
    it.push(item(bx(x, 0.8, -0.085, 0.26, 0.42, 0.12), '#131518', RUBBER));
  }
  // the roller track: painted side rails, rollers, short feet on the deck
  const T = TRACK;
  const len = T.z0 - T.z1;
  const zc = (T.z0 + T.z1) / 2;
  for (const s of [-1, 1]) {
    it.push(item(bx(T.x + s * T.halfW, T.top - 0.03, zc, 0.04, 0.08, len), '#c25a16', PAINT));
    it.push(item(bx(T.x + s * (T.halfW + 0.03), T.top - 0.06, zc, 0.02, 0.03, len), '#2a3038', STEEL));
  }
  const seg = LOW ? 6 : 10;
  const n = Math.floor(len / T.pitch);
  const rollers: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) {
    const g = new THREE.CylinderGeometry(T.roller, T.roller, T.halfW * 2 - 0.05, seg, 1, true);
    g.rotateZ(Math.PI / 2);
    g.translate(T.x, T.top - T.roller, T.z1 + 0.04 + i * T.pitch);
    rollers.push(g);
  }
  const rg = mergeGeometries(rollers, false)!;
  rollers.forEach((g) => g.dispose());
  it.push(item(rg, '#8b939c', STEEL, true));
  for (const z of [4.3, 3.0, 1.7, 0.4])
    for (const s of [-1, 1]) it.push(item(bx(T.x + s * (T.halfW - 0.02), (y + T.top - 0.07) / 2, z, 0.05, T.top - 0.07 - y, 0.05), '#2a3038', STEEL));
  // dock lamp: pole, arm, head with its lens
  const [lx, ly, lz] = DOCK_LAMP;
  const top = ly + 0.28;
  it.push(item(cylY(DOCK_POLE.x, y, top + 0.05, DOCK_POLE.z, 0.06, LOW ? 8 : 12), '#262b33', PAINT, true));
  const arm = new THREE.Vector3(lx - DOCK_POLE.x, 0, lz - DOCK_POLE.z);
  const armG = new THREE.BoxGeometry(0.05, 0.05, arm.length());
  armG.rotateY(Math.atan2(arm.x, arm.z));
  armG.translate((lx + DOCK_POLE.x) / 2, top, (lz + DOCK_POLE.z) / 2);
  it.push(item(armG, '#262b33', PAINT));
  it.push(item(bx(lx, ly + 0.12, lz, 0.5, 0.16, 0.42), '#1c2128', PAINT));
  it.push(item(bx(lx, ly + 0.22, lz, 0.54, 0.03, 0.46), '#2d343d', PAINT));
  it.push(item(bx(lx, ly + 0.03, lz, 0.44, 0.02, 0.36), LENS_COL, LENS));
  // street lamps: poles, arms, heads
  STREET.forEach((s, i) => {
    const [hx, hy, hz] = streetHead(i);
    it.push(item(cylY(s.x, 0, s.h + 0.25, s.z, 0.09, LOW ? 8 : 12), '#262b33', PAINT, true));
    it.push(item(bx((s.x + hx) / 2, s.h + 0.22, s.z, Math.abs(hx - s.x) + 0.1, 0.06, 0.06), '#262b33', PAINT));
    it.push(item(bx(hx, hy + 0.1, hz, 0.6, 0.14, 0.28), '#1c2128', PAINT));
    it.push(item(bx(hx, hy + 0.02, hz, 0.52, 0.02, 0.22), LENS_COL, LENS));
  });
  return it;
}

/* ------------------------------------------------------------ dock lamp cone */

export function coneGeometry() {
  const axis = new THREE.Vector3(...LAMP_AXIS).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis);
  const len = DOCK_LAMP[1] - DOCK.y - 0.2;
  const g = new THREE.CylinderGeometry(0.22, 1.5, len, 28, 1, true);
  g.applyQuaternion(q);
  const c = new THREE.Vector3(...DOCK_LAMP).addScaledVector(axis, len / 2 + 0.02);
  g.translate(c.x, c.y, c.z);
  g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
  g.computeBoundingSphere();
  return g;
}

/* ------------------------------------------------------------ glows */

/** Glow groups: intensity per group comes from uGI. */
export const GLOW = { dock: 0, street: 1, tail: 2, cargo: 3 } as const;

export function glowMesh() {
  const centre: number[] = [];
  const corner: number[] = [];
  const size: number[] = [];
  const grp: number[] = [];
  const kind: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const quad = (c: V3, s: number, g: number, k: number, rgb: [number, number, number]) => {
    const base = centre.length / 3;
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centre.push(c[0], c[1], c[2]);
      corner.push(cx, cy);
      size.push(s);
      grp.push(g);
      kind.push(k);
      col.push(...rgb);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return base;
  };
  const SOD: [number, number, number] = [1.0, 0.54, 0.16];
  const EMB: [number, number, number] = [1.0, 0.75, 0.45];
  const RED: [number, number, number] = [1.0, 0.16, 0.06];
  const RED_CORE: [number, number, number] = [1.0, 0.42, 0.28];
  const [lx, ly, lz] = DOCK_LAMP;
  quad([lx, ly - 0.02, lz], 1.6, GLOW.dock, 1, SOD);
  quad([lx, ly - 0.02, lz], 0.48, GLOW.dock, 0, EMB);
  STREET.forEach((_, i) => {
    const [hx, hy, hz] = streetHead(i);
    quad([hx, hy - 0.02, hz], 2.6, GLOW.street, 1, SOD);
    quad([hx, hy - 0.02, hz], 0.7, GLOW.street, 0, EMB);
  });
  // moved per frame: the tail lamps (halo + core each), and a soft warm halo
  // in the haze at the open rear (the scene rises out of it, like the map's glow)
  const dynStart = centre.length / 3;
  for (let i = 0; i < 2; i++) {
    quad([0, 0, 0], 0.9, GLOW.tail, 1, RED);
    quad([0, 0, 0], 0.22, GLOW.tail, 0, RED_CORE);
  }
  quad([0, 0, 0], 4.2, GLOW.cargo, 1, [1.0, 0.5, 0.14]);
  const g = new THREE.BufferGeometry();
  const centreAttr = new THREE.Float32BufferAttribute(centre, 3);
  centreAttr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', centreAttr);
  g.setAttribute('centre', centreAttr);
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('gsize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('grp', new THREE.Float32BufferAttribute(grp, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('gcol', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uGI: { value: [1, 1, 0, 0] },
      // tail glows keep at least this angular size (radians), so they stay visible points
      uMinAng: { value: 0.004 },
      uFogDen: { value: 0.045 },
    },
    vertexShader: /* glsl */ `
attribute vec3 centre;
attribute vec2 corner;
attribute float gsize;
attribute float grp;
attribute float kind;
attribute vec3 gcol;
uniform float uGI[4];
uniform float uMinAng;
uniform float uFogDen;
varying vec2 vC;
varying float vI;
varying float vK;
varying vec3 vCol;
void main(){
  vec4 mv = viewMatrix * modelMatrix * vec4(centre, 1.0);
  float d = -mv.z;
  int g = int(grp + 0.5);
  float gi = g == 0 ? uGI[0] : (g == 1 ? uGI[1] : (g == 2 ? uGI[2] : uGI[3]));
  float s = gsize;
  float fog = exp(-uFogDen * uFogDen * d * d);
  if (g == 2) {
    // tail lamps: never smaller than a few pixels; the haze only softens them
    float m = uMinAng * d * (kind < 0.5 ? 1.0 : 3.2);
    s = max(s, m);
    fog = 0.35 + 0.65 * fog;
  } else if (g == 3) fog = 1.0;
  else fog = 0.25 + 0.75 * fog;
  mv.xy += corner * s;
  vC = corner;
  vI = gi * fog;
  vK = kind;
  vCol = gcol;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
varying vec2 vC;
varying float vI;
varying float vK;
varying vec3 vCol;
void main(){
  float r2 = dot(vC, vC);
  float a = vK < 0.5 ? exp(-r2 * 10.0) * 0.9 + exp(-r2 * 45.0) * 0.9 : exp(-r2 * 5.0) * 0.22;
  a *= (1.0 - smoothstep(0.7, 1.0, r2)) * vI;
  gl_FragColor = vec4(vCol * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'glows';
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  /** Move the tail glows to the lamps' world positions (a, b) and the warm halo to `c`. */
  const setDynamic = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const arr = centreAttr.array as Float32Array;
    [a, b].forEach((p, i) => {
      for (let k = 0; k < 8; k++) arr.set([p.x, p.y, p.z], (dynStart + i * 8 + k) * 3);
    });
    for (let k = 0; k < 4; k++) arr.set([c.x, c.y, c.z], (dynStart + 16 + k) * 3);
    centreAttr.needsUpdate = true;
  };
  return { mesh, material: m, setDynamic, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ cargo light */

/**
 * The inside of the container, glowing warm: an open box seen from inside
 * (back faces), in truck-local space. Hotter low and deep, Sodium toward
 * the walls; uI 0 sinks it to the page's night.
 */
export function cargoLight() {
  const w = 2.24;
  const h = 1.9;
  const z0 = TRUCK.rear + 0.09;
  const z1 = 1.36 - 0.08;
  const d = z1 - z0;
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, 1.16 + h / 2, (z0 + z1) / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 }, uNight: { value: NIGHT_SRGB } },
    vertexShader: /* glsl */ `
varying vec3 vL;
void main(){
  vL = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uI;
uniform vec3 uNight;
varying vec3 vL;
${HEAT}
void main(){
  float depth = clamp((vL.z - ${z0.toFixed(3)}) / ${d.toFixed(3)}, 0.0, 1.0);
  float hgt = clamp((vL.y - 1.16) / ${h.toFixed(3)}, 0.0, 1.0);
  float across = abs(vL.x) / ${(w / 2).toFixed(3)};
  // a lamp in the roof two metres in: hot core there, falling off to the walls and the far end
  float core = exp(-pow((vL.z - (${(TRUCK.rear + 1.6).toFixed(3)})) / 1.8, 2.0)) * (0.7 + 0.3 * hgt);
  float g = 0.5 + 0.42 * core - 0.16 * across * across - 0.12 * depth;
  // a lit interior, not a flat orange: warm white near the lamp, ribbed walls
  vec3 lit = mix(heat(g + 0.06), vec3(1.0, 0.86, 0.68) * (0.55 + 0.45 * core), 0.32);
  float rib = 0.9 + 0.1 * smoothstep(0.35, 0.5, abs(fract(vL.z * 2.6) - 0.5)) * step(0.5, across);
  float floorShade = mix(0.78, 1.0, smoothstep(0.0, 0.06, hgt));
  gl_FragColor = vec4(mix(uNight, lit * rib * floorShade, clamp(uI, 0.0, 1.0)), 1.0);
}`,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'cargoLight';
  return { mesh, material: m, dispose: () => (g.dispose(), m.dispose()) };
}
