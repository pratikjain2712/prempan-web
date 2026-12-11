/*
 * Materials of the hero bay around the shutter: corrugated wall, wet
 * concrete apron (with analytic reflections of the lamps, the curtain and
 * the lit opening), lamp cones and glows, the warm void behind the shutter,
 * haze, dust and a night sky. All read the shared NightLight uniforms.
 * Low quality compiles cheaper variants (LOW define): one noise octave,
 * no rough reflection normals.
 */
import * as THREE from 'three';
import { LIT_VERT, NIGHT_GLSL, OUT_GLSL, type NightLight } from '../../objects/Shutter';

type U = Record<string, THREE.IUniform>;

/**
 * Display-referred colour ramp for glowing haze: black, deep red-orange,
 * Sodium #FF7A1A at 0.62, Ember #FFB15C at 1. Saturated all the way, where
 * scaling Ember down in linear light would turn beige.
 */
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
const low = (isLow: boolean): Record<string, string> => (isLow ? { LOW: '' } : {});

function lit(uniforms: U, frag: string, isLow: boolean, extra: Partial<THREE.ShaderMaterialParameters> = {}, defines: Record<string, string> = {}) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: LIT_VERT,
    fragmentShader: NIGHT_GLSL + frag,
    defines: { ...low(isLow), ...defines },
    ...extra,
  });
}

/** Corrugated steel cladding; the profile is a normal function of world x, faded where it would alias. */
export function wallMaterial(L: NightLight, isLow: boolean) {
  return lit(
    { ...L, uAlb: { value: new THREE.Color('#3b4350') } },
    /* glsl */ `
uniform vec3 uAlb;
varying vec3 vWP;
void main(){
  vec3 P = vWP;
  if (abs(P.x) < uHalfW + 0.01 && P.y < uDoorH + 0.01) discard;
  float x = P.x / 0.19 + 0.1;
  float f = fract(x);
  float fw = fwidth(x);
  float aa = clamp(fw, 0.015, 0.2);
  float rise = smoothstep(0.08 - aa, 0.08 + aa, f) - smoothstep(0.26 - aa, 0.26 + aa, f);
  float fall = smoothstep(0.56 - aa, 0.56 + aa, f) - smoothstep(0.74 - aa, 0.74 + aa, f);
  float crest = smoothstep(0.26 - aa, 0.26 + aa, f) - smoothstep(0.56 - aa, 0.56 + aa, f);
  float fade = 1.0 - smoothstep(0.22, 0.55, fw);
  float slope = (rise - fall) * 1.4 * fade;
  vec3 N = normalize(vec3(-slope, 0.0, 1.0));
  vec3 V = normalize(cameraPosition - P);
  #ifdef LOW
  float streak = vnoise(vec2(P.x * 3.1, P.y * 0.22));
  #else
  float streak = vnoise(vec2(P.x * 3.1, P.y * 0.22)) * 0.6 + vnoise(vec2(P.x * 13.0, P.y * 0.5)) * 0.4;
  #endif
  vec3 alb = uAlb * (0.62 + 0.5 * streak);
  alb *= mix(1.0, 0.86, (1.0 - crest) * fade);
  alb *= mix(0.5, 1.0, smoothstep(0.0, 1.6, P.y));
  // panel laps every 1.14 m (6 ribs)
  float lap = abs(fract(P.x / 1.14) - 0.5);
  alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.012 + fwidth(P.x / 1.14), lap - 0.488)) * fade;
  // the cladding stops a little way out each side: let it fall away into the night
  alb *= 1.0 - smoothstep(6.0, 11.0, abs(P.x + 1.0));
  vec3 lit = uAmb * (0.7 + 0.3 * N.z) + lampLight(P, N, V, 0.6, 10.0) + spillLight(P, N);
  float bx = max(abs(P.x) - uHalfW, 0.0);
  lit += uSpillCol * uSpillI * 0.05 * exp(-bx * 0.9) * exp(-P.y * 0.8);
  vec3 c = alb * lit;
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT_GLSL}
}`,
    isLow,
  );
}

/** Wet concrete apron: lamp pools, door spill, drain, reflections of lamps, curtain and opening. */
export function floorMaterial(L: NightLight, isLow: boolean) {
  return lit(
    { ...L, uCurtain: { value: new THREE.Color('#2a313b') } },
    /* glsl */ `
uniform vec3 uCurtain;
varying vec3 vWP;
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
  vec2 jq = P.xz / vec2(3.6, 3.2) + vec2(0.5, 0.0);
  vec2 jc = abs(fract(jq) - 0.5);
  vec2 jw = fwidth(jq);
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.45 * joint * step(0.9, P.z);
  // trench drain across the bay mouth: steel grate with slots
  float drain = step(0.62, P.z) * step(P.z, 0.8) * step(abs(P.x), uHalfW + 0.3);
  float slots = step(0.5, fract(P.x / 0.035));
  alb = mix(alb, vec3(0.05, 0.055, 0.06) * (0.6 + 0.6 * slots), drain);
  // puddles
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  wet = mix(0.45, 1.0, wet);
  wet = max(wet, drain * 0.6);
  alb *= mix(1.0, 0.5, wet);
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 c = alb * (uAmb * 0.9 + lampLight(P, N, -V, 0.0, 1.0) + spillLight(P, N) * 0.8);
  // reflections
  float rough = mix(0.09, 0.018, wet);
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
    float e = dv.x * dv.x * 1800.0 + (dv.y * dv.y + dv.z * dv.z) * 60.0;
    #ifdef LOW
    // no rough normals on phones: a softer, dimmer streak instead
    refl += uLampCol[i] * uLampI[i] * (exp(-e * 0.35) * 2.6 + exp(-e * 0.05) * 0.35);
    #else
    refl += uLampCol[i] * uLampI[i] * (exp(-e) * 9.0 + exp(-e * 0.06) * 0.45);
    #endif
  }
  if (R.z < -0.001) {
    // what the wet floor sees on the wall plane: the opening below the curtain, the curtain, the wall
    float tt = -P.z / R.z;
    vec3 H = P + R * tt;
    float blur = 0.03 + tt * (0.02 + rough * 0.6);
    float mx = 1.0 - smoothstep(uHalfW - blur, uHalfW + blur, abs(H.x));
    float below = 1.0 - smoothstep(uOpenH - blur * 1.5, uOpenH + blur * 1.5, H.y);
    float inDoor = mx * smoothstep(-blur, blur, H.y) * (1.0 - smoothstep(uDoorH - blur, uDoorH + blur, H.y));
    float hot = 1.0 - smoothstep(0.0, uHalfW * 1.4, abs(H.x)) * 0.5;
    refl += uSpillCol * uSpillRefl * inDoor * below * hot;
    // dim lamp-lit curtain
    float lampsAvg = (uLampI[0] + uLampI[1]) * 0.5;
    refl += uCurtain * lampsAvg * 0.22 * inDoor * (1.0 - below);
  }
  c += refl * fres * wet;
  gl_FragColor = vec4(fogged(c, dist), 1.0);
  ${OUT_GLSL}
}`,
    isLow,
  );
}

/** Generic lit solids with vertex colours (+ emissive flag): lamps, bollards, plinth, fascia. */
export { metalMaterial as solidMaterial } from '../../objects/shutterParts';

/** Additive light cone under a wall-pack; attribute `lamp` picks which lamp drives it. */
export function coneMaterial(L: NightLight) {
  return new THREE.ShaderMaterial({
    uniforms: { ...L, uI: { value: 0.075 } },
    vertexShader: /* glsl */ `
attribute float lamp;
uniform float uLampI[2];
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying float vI;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  vI = lamp < 0.5 ? uLampI[0] : uLampI[1];
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader:
      NIGHT_GLSL +
      /* glsl */ `
uniform float uI;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying float vI;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float t = 1.0 - vUv.y;
  float edge = pow(abs(dot(normalize(vN), V)), 1.6);
  float a = pow(1.0 - t, 1.5) * smoothstep(0.0, 0.06, t) * edge * uI * vI;
  a *= fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(uLampCol[0] * a, 1.0);
  ${OUT_GLSL}
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Lamp glows: camera-facing quads (core + halo per lamp) in one mesh.
 * Attributes: centre (vec3), corner (vec2), gsize, lamp, kind (0 core, 1 halo).
 */
export function glowMaterial(L: NightLight) {
  return new THREE.ShaderMaterial({
    uniforms: { ...L, uEmber: { value: new THREE.Color('#ffb15c') } },
    vertexShader: /* glsl */ `
attribute vec3 centre;
attribute vec2 corner;
attribute float gsize;
attribute float lamp;
attribute float kind;
uniform float uLampI[2];
varying vec2 vC;
varying float vI;
varying float vK;
void main(){
  vec4 mv = viewMatrix * modelMatrix * vec4(centre, 1.0);
  mv.xy += corner * gsize;
  vC = corner;
  float li = lamp < 0.5 ? uLampI[0] : uLampI[1];
  vI = li / 3.9;
  vK = kind;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uLampCol[2];
uniform vec3 uEmber;
varying vec2 vC;
varying float vI;
varying float vK;
void main(){
  float r2 = dot(vC, vC);
  // display-referred additive glow (no colour-space step: faint tails stay faint)
  float a = vK < 0.5 ? exp(-r2 * 10.0) * 0.9 + exp(-r2 * 45.0) * 0.9 : exp(-r2 * 5.0) * 0.22;
  a *= (1.0 - smoothstep(0.7, 1.0, r2)) * vI;
  vec3 col = pow(vK < 0.5 ? mix(uLampCol[0], uEmber, 0.65) : uLampCol[0], vec3(1.0 / 2.2));
  gl_FragColor = vec4(col * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/**
 * The warm void behind the shutter: no interior, just light. Bright Ember
 * deep in the centre, Sodium toward the edges, dim near the opening so the
 * frame of the door reads. A soft dark footprint under the conveyor.
 */
export function voidMaterial(L: NightLight, glimpse: { x: number; z: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...L,
      uI: { value: 1 },
      uEmber: { value: new THREE.Color('#ffb15c') },
      uSodium: { value: new THREE.Color('#ff7a1a') },
      uDepth: { value: 12 },
      uFoot: { value: new THREE.Vector4(glimpse.x, glimpse.z, 1.5, 0.5) },
    },
    vertexShader: LIT_VERT,
    fragmentShader: /* glsl */ `
uniform float uI;
uniform vec3 uEmber;
uniform vec3 uSodium;
uniform float uDepth;
uniform vec4 uFoot; // x, z, half length, half width of the conveyor footprint
varying vec3 vWP;
${HEAT}
void main(){
  vec3 P = vWP;
  // light in thick haze: brightness depends on how deep the eye ray goes, so
  // the box's edges dissolve; a hot core low in the middle, Sodium at the rim
  float dist = length(P - cameraPosition);
  // length of the eye ray inside the void (past the door plane z = 0)
  float d0 = dist * (-P.z) / max(cameraPosition.z - P.z, 1e-3);
  float depth = clamp(-P.z / uDepth, 0.0, 1.0);
  float thick = 1.0 - exp(-d0 * 0.42);
  // hot core low behind the glimpse, Sodium falling off toward the rim
  // the core sits behind the glimpse from wherever the camera is: measure it
  // where the eye ray crosses the glimpse's plane
  vec3 C = cameraPosition;
  vec3 Q = P.z < uFoot.y ? C + (P - C) * ((uFoot.y - C.z) / (P.z - C.z)) : P;
  float cx = (Q.x - uFoot.x - 0.15) / 2.3;
  float cy = (Q.y - 0.95) / 1.7;
  float core = exp(-(cx * cx * 2.0 + cy * cy * 1.6));
  // faint vertical light shafts in the haze
  float shafts = 0.85 + 0.15 * sin(P.x * 1.7 + 1.3) * sin(P.x * 0.6);
  float glow = thick * mix(0.42, 1.04, core) * shafts;
  // soft footprint under the conveyor
  if (P.y < 0.02) {
    // the floor just inside catches the light on its way out
    glow = max(glow, 0.5 * exp(P.z * 0.4));
    vec2 q = (P.xz - uFoot.xy) / uFoot.zw;
    glow *= 1.0 - 0.45 * exp(-dot(q, q) * 1.2);
  }
  gl_FragColor = vec4(heat(glow * uI), 1.0);
}`,
    side: THREE.BackSide,
    toneMapped: false,
  });
}

/** A vertical sheet of warm haze inside the void (between the opening and the glimpse). */
export function hazeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: 0.3 },
      uEmber: { value: new THREE.Color('#ffb15c') },
      uSodium: { value: new THREE.Color('#ff7a1a') },
    },
    vertexShader: LIT_VERT,
    fragmentShader: /* glsl */ `
uniform float uA;
varying vec2 vUv;
${HEAT}
void main(){
  float low = 1.0 - smoothstep(0.0, 0.5, vUv.y);
  float mid = exp(-pow((vUv.x - 0.53) * 3.0, 2.0));
  float a = uA * (0.5 + 0.6 * low) * (0.5 + 0.5 * mid);
  gl_FragColor = vec4(heat(0.68 + 0.27 * mid), clamp(a, 0.0, 1.0));
}`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

/** Additive warm gradient on the apron (floor) and haze shaft out of the opening (beam). */
export function spillGlowMaterial(L: NightLight, kind: 'floor' | 'beam' | 'leak') {
  return lit(
    { ...L, uI: { value: 0 }, uReach: { value: 1 } },
    /* glsl */ `
uniform float uI;
uniform float uReach;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
void main(){
  float across = abs(vUv.x - 0.5) * 2.0;
  float along = vUv.y;
  ${
    kind === 'floor'
      ? `float a = exp(-along * 8.0 / uReach) * (1.0 - smoothstep(0.35, 1.0, across));`
      : kind === 'beam'
        ? `vec3 V = normalize(cameraPosition - vWP);
  float edge = pow(abs(dot(normalize(vN), V)), 1.2);
  float a = pow(1.0 - along, 2.2) * edge * (1.0 - smoothstep(0.25, 1.0, across));`
        : `float a = 1.0 - smoothstep(0.6, 1.0, across);`
  }
  a *= uI * fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(uSpillCol * a, 1.0);
  ${kind === 'leak' ? '#include <colorspace_fragment>' : OUT_GLSL}
}`,
    false,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: kind !== 'leak' },
  );
}

/** Night sky above the roofline: deep navy, a faint warm city glow low down. */
export function skyMaterial(night: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: { value: night } },
    vertexShader: LIT_VERT,
    fragmentShader: /* glsl */ `
uniform vec3 uNight;
varying vec3 vWP;
void main(){
  float h = clamp((vWP.y - 6.5) / 30.0, 0.0, 1.0);
  vec3 glow = vec3(0.028, 0.02, 0.022);
  vec3 c = mix(uNight + glow, uNight, smoothstep(0.0, 0.45, h));
  gl_FragColor = vec4(c, 1.0);
  ${OUT_GLSL}
}`,
    depthWrite: false,
  });
}

/** Very little dust drifting in the lamp cones and the light out of the door. */
export function dustMaterial(L: NightLight) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uSpillI: L.uSpillI, uLampI: L.uLampI, uLampPos: L.uLampPos, uCol: { value: new THREE.Color('#ffb15c') } },
    vertexShader: /* glsl */ `
attribute float seed;
attribute float zone; // 0 lamp cones, 1 door light
uniform float uTime;
uniform float uScale;
uniform float uSpillI;
uniform float uLampI[2];
uniform vec3 uLampPos[2];
varying float vA;
void main(){
  vec3 p = position;
  float ph = seed * 6.2831;
  p += vec3(sin(uTime * 0.19 + ph) * 0.1, sin(uTime * 0.11 + ph * 1.7) * 0.14, cos(uTime * 0.15 + ph) * 0.09);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = min(distance(p, uLampPos[0]), distance(p, uLampPos[1]));
  float lamp = (uLampI[0] + uLampI[1]) / 5.8;
  float a = zone < 0.5 ? exp(-d * 0.5) * lamp : min(uSpillI / 9.0, 1.0) * 0.8;
  vA = (0.25 + 0.5 * seed) * a * (0.6 + 0.4 * sin(uTime * (0.5 + seed) + ph));
  gl_PointSize = uScale * (1.1 + seed * 1.4) / -mv.z;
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
