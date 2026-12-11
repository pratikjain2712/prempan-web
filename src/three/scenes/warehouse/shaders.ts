/*
 * Materials of the warehousing scene. Everything reads one set of the shared
 * night-light uniforms (nightLight() + NIGHT_GLSL from the opening scene):
 * two sodium lamps (a high-bay over the rack aisle and a wall-pack by the
 * dock door) and the warm light through the open dock door, plus a cool
 * ambient and distance haze; so the forklift, racks and carton are lit
 * exactly like the shutter bay. The wall, light cones, glows, door beam,
 * dust and haze reuse the opening scene's materials as they are.
 *
 *  - propMaterial: lit solids (vertex colour + per-vertex surface: spec,
 *    gloss, metal, emissive), optionally textured, instanced or not. The
 *    shared objects are merged into a few meshes of this material.
 *  - floorMaterial: wet sealed concrete with saw cuts, worn yellow lane
 *    paint, contact shading under the forklift, pallet and racks, and
 *    reflections of the lamps and of the lit door.
 *  - yardMaterial: the night yard beyond the door, warm sodium haze and wet
 *    asphalt (seen from inside it is the light source of the door).
 * Low quality compiles cheaper variants (LOW define).
 */
import * as THREE from 'three';
import { NIGHT_GLSL, OUT_GLSL, type NightLight } from '../../objects/Shutter';
import { QUALITY } from '../../core/quality';
import { YARD_Y } from './layout';

export type WarehouseLight = NightLight;
const LOW = QUALITY === 'low';
const defs = (extra: Record<string, string> = {}): Record<string, string> => ({ ...(LOW ? { LOW: '' } : {}), ...extra });

/** Same display-referred ramp the opening scene uses for its warm haze. */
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

/* ------------------------------------------------------------ props */

const PROP_VERT = /* glsl */ `
uniform mat3 uMapM;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
#ifndef USE_MAP
attribute vec3 color;
attribute vec4 surf;
varying vec3 vCol;
varying vec4 vSurf;
#endif
void main(){
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  n = mat3(instanceMatrix) * n;
  #endif
  vec4 wp = modelMatrix * p;
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vUv = (uMapM * vec3(uv, 1.0)).xy;
  #ifndef USE_MAP
  vCol = color;
  vSurf = surf;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const PROP_FRAG = /* glsl */ `
uniform vec3 uYardPos;
uniform vec3 uYardCol;
uniform float uBeacon;
#ifdef USE_MAP
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uOpacity;
uniform vec4 uSurf;
#else
varying vec3 vCol;
varying vec4 vSurf;
#endif
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;

// what a glossy surface sees: navy dark, the lamps, the bright door
vec3 envLight(vec3 R, vec3 P){
  vec3 e = mix(uAmb * 0.25, uAmb * 0.9, smoothstep(-0.3, 0.6, R.y));
  #ifndef LOW
  vec3 D = normalize(vec3(clamp(P.x, -uHalfW * 0.7, uHalfW * 0.7), uDoorH * 0.45, -0.6) - P);
  e += uSpillCol * uSpillI * 0.18 * pow(max(dot(R, D), 0.0), 10.0) * step(0.0, P.z);
  for (int i = 0; i < 2; i++) {
    vec3 Ld = normalize(uLampPos[i] - P);
    e += uLampCol[i] * uLampI[i] * 0.12 * pow(max(dot(R, Ld), 0.0), 60.0);
  }
  #endif
  return e;
}

void main(){
  vec3 P = vWP;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 toC = cameraPosition - P;
  float dist = length(toC);
  vec3 V = toC / dist;
  #ifdef USE_MAP
  vec4 tx = texture2D(uMap, vUv);
  vec3 alb = uTint * tx.rgb;
  float alpha = uOpacity * tx.a;
  vec4 S = uSurf;
  #else
  vec3 alb = vCol;
  float alpha = 1.0;
  vec4 S = vSurf;
  #endif
  if (S.w > 0.5) {
    // lamp lenses, tail lights, beacon
    vec3 e = alb * (S.w > 1.5 ? 1.3 * uBeacon : 0.75);
    gl_FragColor = vec4(fogged(e, dist), alpha);
    ${OUT_GLSL}
    return;
  }
  float spec = S.x, gloss = S.y, metal = S.z;
  #ifndef LOW
  #ifndef USE_MAP
  alb *= 0.86 + 0.24 * vnoise(P.xy * 9.0 + P.z * 4.0);
  #endif
  #endif
  vec3 dif = uAmb * (1.3 + 0.5 * N.y);
  vec3 spc = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    float dl = length(d);
    vec3 L = d / dl;
    float ndl = max(dot(N, L), 0.0);
    float cone = smoothstep(-0.38, 0.75, dot(-L, uLampAxis));
    vec3 c = uLampCol[i] * uLampI[i] * cone / (1.0 + 0.16 * dl * dl);
    dif += c * ndl;
    vec3 H = normalize(L + V);
    spc += c * ndl * pow(max(dot(N, H), 0.0), gloss) * (gloss + 8.0) / 40.0;
    // bounce off the lit floor and wall keeps faces turned away readable
    dif += c * 0.1 * (0.6 - 0.4 * N.y);
  }
  vec3 sp = spillLight(P, N);
  dif += sp;
  // the door light glints on edges facing it
  vec3 Dd = normalize(vec3(clamp(P.x, -uHalfW, uHalfW), min(P.y, uDoorH * 0.6), -0.4) - P);
  spc += sp * pow(max(dot(N, normalize(Dd + V)), 0.0), gloss) * (gloss + 8.0) / 60.0;
  // yard floodlight (things outside the door)
  float outside = 1.0 - smoothstep(-0.4, 0.2, P.z);
  if (outside > 0.0) {
    vec3 d = uYardPos - P;
    float dd = dot(d, d);
    vec3 L = d * inversesqrt(dd);
    float ndl = max(dot(N, L), 0.0);
    vec3 c = uYardCol * outside / (1.0 + 0.012 * dd);
    dif += c * (ndl * 0.9 + 0.12);
    vec3 H = normalize(L + V);
    spc += c * ndl * pow(max(dot(N, H), 0.0), gloss) * (gloss + 8.0) / 40.0;
  }
  float F = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 f0 = mix(vec3(0.04), alb, metal);
  vec3 R = reflect(-V, N);
  vec3 c = alb * dif * (1.0 - 0.8 * metal);
  c += spc * spec * mix(vec3(1.0), alb * 1.6, metal);
  c += envLight(R, P) * mix(vec3(F), f0 + (1.0 - f0) * F, metal) * (0.3 + spec);
  gl_FragColor = vec4(fogged(c, dist), alpha);
  ${OUT_GLSL}
}`;

export type PropTexture = {
  map: THREE.Texture;
  tint?: THREE.Color;
  opacity?: number;
  /** spec, gloss, metal, emissive */
  surf?: [number, number, number, number];
};

/** Lit solid (vertex colour + surf attribute), or a textured variant. */
export function propMaterial(L: WarehouseLight, extra: Record<string, THREE.IUniform>, tex?: PropTexture, params: Partial<THREE.ShaderMaterialParameters> = {}) {
  const uMapM = new THREE.Matrix3();
  if (tex) {
    tex.map.updateMatrix();
    uMapM.copy(tex.map.matrix);
  }
  return new THREE.ShaderMaterial({
    uniforms: {
      ...L,
      ...extra,
      uMapM: { value: uMapM },
      ...(tex
        ? {
            uMap: { value: tex.map },
            uTint: { value: tex.tint ?? new THREE.Color(1, 1, 1) },
            uOpacity: { value: tex.opacity ?? 1 },
            uSurf: { value: new THREE.Vector4(...(tex.surf ?? [0.1, 12, 0, 0])) },
          }
        : {}),
    },
    vertexShader: PROP_VERT,
    fragmentShader: NIGHT_GLSL + PROP_FRAG,
    defines: defs(tex ? { USE_MAP: '' } : {}),
    ...params,
  });
}

/* ------------------------------------------------------------ floor */

export const AO_N = 4;

/** Wet sealed concrete inside the warehouse (z >= 0). */
export function floorMaterial(L: WarehouseLight, pick: { x: number; z: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...L,
      // contact shading: centre x, z, half size x, z (local), and yaw + strength
      uAO: { value: Array.from({ length: AO_N }, () => new THREE.Vector4(0, -50, 0.1, 0.1)) },
      uAOk: { value: Array.from({ length: AO_N }, () => new THREE.Vector2(0, 0)) },
      uPick: { value: new THREE.Vector2(pick.x, pick.z) },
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
uniform vec2 uPick;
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
  vec3 alb = vec3(0.16, 0.16, 0.165) * (0.7 + 0.35 * n1 + 0.15 * n2 + 0.08 * n3);
  // saw-cut joints on a 4.5 m grid
  vec2 jq = P.xz / 4.5 + vec2(0.5, 0.0);
  vec2 jc = abs(fract(jq) - 0.5);
  vec2 jw = fwidth(jq);
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.4 * joint;
  // worn yellow floor paint: aisle line, staging box at the pick, door hatch
  float aw = max(fwidth(P.z), fwidth(P.x)) * 0.7;
  float paint = stripe(P.z, 1.74, 1.84, aw) * step(1.75, P.x);
  vec2 q = P.xz - uPick;
  float bx = boxD(q, vec2(0.78, 0.66));
  paint = max(paint, (1.0 - smoothstep(0.0, aw * 2.0, abs(bx) - 0.04)));
  float hatch = step(abs(P.x), uHalfW + 0.2) * stripe(P.z, 0.2, 0.62, aw);
  float hz = step(0.5, fract((P.x + P.z) * 2.2));
  float wear = smoothstep(0.25, 0.75, vnoise(P.xz * 3.3 + 5.0) * 0.7 + n3 * 0.3);
  vec3 yel = vec3(0.62, 0.43, 0.06);
  alb = mix(alb, yel * (0.75 + 0.3 * n2), paint * (0.55 + 0.45 * wear));
  alb = mix(alb, mix(vec3(0.035), yel * 0.9, hz), hatch * (0.6 + 0.4 * wear));
  // damp patches (sealed floor, a little wet near the door)
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  wet = mix(0.4, 1.0, wet);
  wet = max(wet, 0.85 * exp(-P.z * 0.35) * step(abs(P.x), uHalfW + 1.5));
  alb *= mix(1.0, 0.55, wet);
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
    // the lit door in the wall plane z = 0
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
    defines: defs(),
  });
}

/* ------------------------------------------------------------ yard */

/**
 * The yard beyond the door, seen from inside: a back-faced box whose walls
 * are warm sodium haze (brighter where the eye ray goes deeper and near the
 * floodlight) and whose bottom is wet asphalt a dock height down, with a soft
 * shadow under the truck.
 */
export function yardMaterial(L: WarehouseLight, truck: { x: number; z: number; yaw: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uYardPos: L.uYardPos,
      uI: { value: 1 },
      uTruck: { value: new THREE.Vector4(truck.x, truck.z, truck.yaw, 0) },
    },
    vertexShader: /* glsl */ `
varying vec3 vWP;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uYardPos;
uniform float uI;
uniform vec4 uTruck;
varying vec3 vWP;
${HEAT}
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
void main(){
  vec3 P = vWP;
  vec3 C = cameraPosition;
  float dist = length(P - C);
  vec3 dir = (P - C) / dist;
  // length of the eye ray past the door plane
  float d0 = dist * (-P.z) / max(C.z - P.z, 1e-3);
  float thick = 1.0 - exp(-d0 * 0.16);
  // the floodlight's halo in the haze
  vec3 toL = normalize(uYardPos - C);
  float halo = pow(max(dot(dir, toL), 0.0), 18.0);
  float lowGlow = 1.0 - smoothstep(${YARD_Y.toFixed(2)}, 6.0, P.y);
  float glow = thick * (0.28 + 0.3 * lowGlow) + halo * 0.35;
  if (P.y < ${(YARD_Y + 0.02).toFixed(2)}) {
    // wet asphalt: a pool of light under the floodlight, the truck's shadow
    vec2 q = P.xz - uYardPos.xz;
    float pool = exp(-dot(q, q) * 0.025);
    float n = vnoise(P.xz * 0.7) * 0.6 + vnoise(P.xz * 3.0) * 0.4;
    glow = (0.18 + 0.42 * pool) * (0.75 + 0.35 * n);
    vec2 t = P.xz - uTruck.xy;
    float cs = cos(uTruck.z), sn = sin(uTruck.z);
    vec2 lq = vec2(cs * t.x - sn * t.y, sn * t.x + cs * t.y);
    vec2 bq = abs(lq) - vec2(1.15, 3.6);
    float sd = length(max(bq, 0.0)) + min(max(bq.x, bq.y), 0.0);
    glow *= 0.35 + 0.65 * smoothstep(-0.3, 0.9, sd);
    glow = mix(glow, 0.5, thick * 0.55);
  }
  gl_FragColor = vec4(heat(glow * uI), 1.0);
}`,
    side: THREE.BackSide,
    toneMapped: false,
    depthWrite: true,
  });
}
