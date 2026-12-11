/*
 * Small hand-written shaders for the hero bay. Lighting is analytic and cheap:
 * two sodium wall-packs (downlight cones), an area-ish spill from the shutter
 * opening, a cool ambient, and exponential-squared fog. No three.js lights.
 */
import * as THREE from 'three';

export type U = Record<string, THREE.IUniform>;

/** Uniforms shared by every lit material (same objects, updated once per frame). */
export function sharedUniforms(): U {
  return {
    uLampPos: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uLampI: { value: [1, 1] },
    uLampCol: { value: new THREE.Color('#ff8a2a') },
    uLampAxis: { value: new THREE.Vector3(0, -1, 0.3).normalize() },
    uSpillCol: { value: new THREE.Color('#ff9a3c') },
    uSpillI: { value: 0 },
    uSpillRefl: { value: 0 },
    uOpenH: { value: 0.04 },
    uHalfW: { value: 2.3 },
    uDoorH: { value: 4.4 },
    uAmb: { value: new THREE.Color('#1a2638') },
    uFogCol: { value: new THREE.Color('#0b1322') },
    uFogDen: { value: 0.035 },
    uTime: { value: 0 },
  };
}

const COMMON = /* glsl */ `
uniform vec3 uLampPos[2];
uniform float uLampI[2];
uniform vec3 uLampCol;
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
varying vec3 vWP;
varying vec3 vN;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}

vec3 lampLight(vec3 P, vec3 N){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    float dist = length(d);
    vec3 L = d / dist;
    float ndl = max(dot(N, L), 0.0);
    float cone = smoothstep(-0.15, 0.75, dot(-L, uLampAxis));
    float att = 1.0 / (1.0 + 0.14 * dist * dist);
    sum += uLampCol * uLampI[i] * ndl * cone * att;
  }
  return sum;
}

vec3 spillLight(vec3 P, vec3 N){
  vec3 Q = vec3(clamp(P.x, -uHalfW, uHalfW), clamp(P.y, 0.0, uOpenH), -0.5);
  vec3 d = Q - P;
  float dist = length(d);
  vec3 L = d / dist;
  float ndl = max(dot(N, L), 0.0);
  float front = smoothstep(-0.05, 0.25, P.z);
  // light leaving the opening spreads less sideways than a bare point would
  float side = max(abs(P.x) - uHalfW, 0.0);
  float spread = exp(-side * side / (0.6 + P.z * 0.9));
  return uSpillCol * uSpillI * ndl * front * spread / (1.0 + 0.22 * dist * dist);
}

vec3 fogged(vec3 c, float dist){
  float f = 1.0 - exp(-uFogDen * uFogDen * dist * dist);
  return mix(c, uFogCol, f);
}
float fogKeep(float dist){ return exp(-uFogDen * uFogDen * dist * dist); }
`;

const VERT = /* glsl */ `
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

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

function mat(uniforms: U, frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}, defines: Record<string, string> = {}) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: COMMON + frag,
    defines,
    ...extra,
  });
}

/** Corrugated steel cladding: the profile is a normal function of world x, faded out where it would alias. */
export function wallMaterial(shared: U) {
  return mat(
    { ...shared, uAlb: { value: new THREE.Color('#3a4350') } },
    /* glsl */ `
uniform vec3 uAlb;
void main(){
  vec3 P = vWP;
  if (abs(P.x) < uHalfW + 0.02 && P.y < uDoorH + 0.02) discard;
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
  // albedo: cool steel with vertical weather streaks and a dirty base
  float streak = vnoise(vec2(P.x * 3.1, P.y * 0.22)) * 0.6 + vnoise(vec2(P.x * 13.0, P.y * 0.5)) * 0.4;
  vec3 alb = uAlb * (0.62 + 0.5 * streak);
  alb *= mix(1.0, 0.86, (1.0 - crest) * fade); // troughs hold grime
  alb *= mix(0.55, 1.0, smoothstep(0.0, 1.6, P.y));
  // panel lap every 1.14 m (6 ribs)
  float lap = abs(fract(P.x / 1.14) - 0.5);
  alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.012 + fwidth(P.x / 1.14), lap - 0.488)) * fade;
  vec3 lit = uAmb * (0.7 + 0.3 * N.z) + lampLight(P, N) + spillLight(P, N);
  // bounce from the lit apron onto the lower wall
  float bx = max(abs(P.x) - uHalfW, 0.0);
  lit += uSpillCol * uSpillI * 0.05 * exp(-bx * 0.9) * exp(-P.y * 0.8);
  vec3 c = alb * lit;
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT}
}`,
  );
}

/** Wet concrete apron: lamp pools, door spill, analytic reflections of the lamps and the lit opening. */
export function floorMaterial(shared: U) {
  return mat(
    { ...shared },
    /* glsl */ `
void main(){
  vec3 P = vWP;
  vec3 toP = P - cameraPosition;
  float dist = length(toP);
  vec3 V = toP / dist;
  float n1 = vnoise(P.xz * 1.1);
  float n2 = vnoise(P.xz * 6.0);
  float n3 = vnoise(P.xz * 23.0);
  vec3 alb = vec3(0.16, 0.16, 0.165) * (0.7 + 0.35 * n1 + 0.15 * n2 + 0.08 * n3);
  // saw-cut joints
  vec2 jc = abs(fract(P.xz / vec2(3.6, 3.2) + vec2(0.5, 0.0)) - 0.5);
  vec2 jw = fwidth(P.xz / vec2(3.6, 3.2));
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x - 0.0), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.45 * joint;
  // puddles
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  wet = mix(0.45, 1.0, wet);
  alb *= mix(1.0, 0.5, wet);
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 c = alb * (uAmb * 0.9 + lampLight(P, N) + spillLight(P, N));
  // reflections
  float rough = mix(0.09, 0.018, wet);
  vec2 pn = vec2(vnoise(P.xz * vec2(14.0, 5.0)) - 0.5, vnoise(P.xz * vec2(5.0, 14.0) + 17.0) - 0.5) * rough;
  vec3 Nr = normalize(vec3(pn.x, 1.0, pn.y));
  vec3 R = reflect(V, Nr);
  float fres = 0.06 + 0.94 * pow(1.0 - max(dot(-V, Nr), 0.0), 4.0);
  vec3 refl = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 Ld = normalize(uLampPos[i] - P);
    vec3 dv = Ld - R;
    float e = dv.x * dv.x * 1800.0 + (dv.y * dv.y + dv.z * dv.z) * 70.0;
    refl += uLampCol * uLampI[i] * (exp(-e) * 9.0 + exp(-e * 0.06) * 0.5);
  }
  if (R.z < -0.001) {
    float tt = (-0.5 - P.z) / R.z;
    vec3 H = P + R * tt;
    float blur = 0.04 + tt * (0.02 + rough * 0.6);
    float mx = 1.0 - smoothstep(uHalfW - blur, uHalfW + blur, abs(H.x));
    float my = (1.0 - smoothstep(uOpenH - blur * 2.0, uOpenH + blur * 2.0, H.y)) * smoothstep(-blur, blur, H.y);
    float hot = 1.0 - smoothstep(0.0, uHalfW * 1.4, abs(H.x)) * 0.5;
    refl += uSpillCol * uSpillRefl * mx * my * hot;
  }
  c += refl * fres * wet;
  gl_FragColor = vec4(fogged(c, dist), 1.0);
  ${OUT}
}`,
  );
}

/** Generic lit solid with vertex colours (+ emissive flag). Used for trims, hood, lamps, bollards. */
export function solidMaterial(shared: U) {
  return mat(
    { ...shared },
    /* glsl */ `
varying vec3 vCol;
varying float vEmit;
void main(){
  vec3 P = vWP;
  vec3 N = normalize(vN);
  float g = 0.85 + 0.3 * vnoise(P.xy * 9.0 + P.z * 3.0);
  vec3 c = vCol * g * (uAmb * (0.75 + 0.25 * N.y) + lampLight(P, N) + spillLight(P, N));
  c = mix(c, vCol, vEmit);
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT}
}`,
    {},
    { VCOL: '' },
  );
}

/** Roller shutter curtain: painted texture, ribbed normals from geometry, hidden once it rolls into the hood. */
export function shutterMaterial(shared: U, map: THREE.Texture) {
  return mat(
    { ...shared, uMap: { value: map }, uHide: { value: 4.45 } },
    /* glsl */ `
uniform sampler2D uMap;
uniform float uHide;
varying vec2 vUv;
void main(){
  vec3 P = vWP;
  if (P.y > uHide) discard;
  vec3 N = normalize(vN);
  vec3 alb = texture2D(uMap, vUv).rgb;
  vec3 lit = uAmb * 3.2 + lampLight(P, N) * 1.1;
  // soft wrap of the wall-packs across the curtain face (they sit just beyond its edges)
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    lit += uLampCol * uLampI[i] * 0.075 * (0.6 + 0.4 * N.y) / (1.0 + 0.32 * dot(d, d));
  }
  // faint bleed of interior light around the curtain edges and under it
  lit += uSpillCol * uSpillI * 0.03 * exp(-max(P.y - uOpenH, 0.0) * 4.0);
  vec3 c = alb * lit;
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT}
}`,
  );
}

/** Inside the godown: warm haze that swallows dark rack silhouettes. */
export function interiorMaterial(shared: U) {
  return mat(
    { ...shared, uHaze: { value: new THREE.Color('#ff8526') }, uHazeI: { value: 1.25 }, uGlow: { value: 1 }, uDense: { value: 0.07 } },
    /* glsl */ `
uniform vec3 uHaze;
uniform float uHazeI;
uniform float uGlow;
uniform float uDense;
varying vec3 vCol;
varying float vEmit;
void main(){
  vec3 P = vWP;
  vec3 N = normalize(vN);
  float d = length(P - cameraPosition);
  float up = clamp(P.y / 6.0, 0.0, 1.0);
  vec3 lightIn = uHaze * (0.55 + 0.35 * max(N.y, 0.0)) * (1.15 - 0.6 * up);
  vec3 c = vCol * lightIn;
  float h = 1.0 - exp(-d * uDense);
  // haze is brightest low and far, where light pools
  vec3 haze = uHaze * uHazeI * (0.55 + 0.7 * (1.0 - up));
  c = mix(c, haze, h * 0.9);
  c += vCol * vEmit * 2.5;
  gl_FragColor = vec4(c * uGlow, 1.0);
  ${OUT}
}`,
    { side: THREE.DoubleSide },
    { VCOL: '' },
  );
}

/** Additive light cone under a wall-pack. */
export function coneMaterial(shared: U) {
  return mat(
    { ...shared, uI: { value: 0.085 } },
    /* glsl */ `
uniform float uI;
varying vec2 vUv;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float t = 1.0 - vUv.y;
  float edge = pow(abs(dot(normalize(vN), V)), 1.6);
  float a = pow(1.0 - t, 1.4) * smoothstep(0.0, 0.06, t) * edge * uI * (uLampI[0] + uLampI[1]) * 0.5;
  a *= fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(uLampCol * a, 1.0);
  ${OUT}
}`,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
  );
}

/** Additive gradient on the apron + haze shaft leaving the opening; uv.y = distance out, uv.x = across. */
export function spillGlowMaterial(shared: U, kind: 'floor' | 'beam') {
  return mat(
    { ...shared, uI: { value: 0 }, uReach: { value: 2 } },
    /* glsl */ `
uniform float uI;
uniform float uReach;
varying vec2 vUv;
void main(){
  float across = abs(vUv.x - 0.5) * 2.0;
  float along = vUv.y;
  ${
    kind === 'floor'
      ? `float a = exp(-along * 8.0 / uReach) * (1.0 - smoothstep(0.35, 1.0, across));`
      : `vec3 V = normalize(cameraPosition - vWP);
  float edge = pow(abs(dot(normalize(vN), V)), 1.2);
  float a = pow(1.0 - along, 2.0) * edge * (1.0 - smoothstep(0.25, 1.0, across));`
  }
  a *= uI * fogKeep(length(vWP - cameraPosition));
  gl_FragColor = vec4(uSpillCol * a, 1.0);
  ${OUT}
}`,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
  );
}

/** Night sky: deep navy with a faint warm city glow at the horizon. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: /* glsl */ `
varying vec3 vWP;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
varying vec3 vWP;
void main(){
  float h = clamp(vWP.y / 40.0, 0.0, 1.0);
  vec3 top = vec3(0.0035, 0.0055, 0.012);
  vec3 mid = vec3(0.012, 0.02, 0.038);
  vec3 low = vec3(0.05, 0.035, 0.03);
  vec3 c = mix(mid, top, smoothstep(0.05, 0.9, h));
  c = mix(low, c, smoothstep(0.0, 0.18, h));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    depthWrite: false,
  });
}

/** Full-frame warm glow the dolly ends in (screen-space, drawn last). */
export function fadeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uAspect: { value: 1 }, uDark: { value: 0 } },
    vertexShader: /* glsl */ `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform float uA;
uniform float uAspect;
uniform float uDark;
varying vec2 vP;
void main(){
  vec2 p = vP * vec2(uAspect, 1.0);
  float r = length(p) / length(vec2(uAspect, 1.0));
  vec3 core = vec3(1.0, 0.694, 0.361);   // Ember #FFB15C
  vec3 rim = vec3(1.0, 0.478, 0.102);    // Sodium #FF7A1A
  vec3 c = mix(core, rim, smoothstep(0.0, 1.0, r));
  // Eyes adjust: the warm flash settles into Night (#080D18) for the hand-off.
  c = mix(c, vec3(0.031, 0.051, 0.094), uDark * smoothstep(0.0, 0.9, r + uDark * 0.6));
  gl_FragColor = vec4(c, uA);
}`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}
