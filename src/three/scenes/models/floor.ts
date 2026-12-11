/*
 * Floor of a business-model island: the wet sealed concrete of the
 * warehousing and journey scenes (saw cuts, damp patches, lamp pools and
 * sharp lamp reflections, the warm opening mirrored in the wet), or wet
 * night asphalt for the yard. Worn yellow floor paint marks the hero's
 * staging box; contact shading under the objects. The patch is transparent
 * at its rim, so it melts into the page's night instead of ending.
 *
 * Reads the island's shared night-light uniforms (NIGHT_GLSL) in the
 * island's own frame (localise()). LOW compiles a cheaper variant.
 */
import * as THREE from 'three';
import { NIGHT_GLSL, OUT_GLSL } from '../../objects/Shutter';
import { QUALITY } from '../../core/quality';
import type { IslandSpec } from './layout';
import { localise, type IslandLight } from './light';

export const AO_N = 5;

export function floorGeometry(spec: IslandSpec) {
  const [cx, cz] = spec.floor.centre;
  const [rx, rz] = spec.floor.radii;
  const g = new THREE.PlaneGeometry(rx * 2, rz * 2, 1, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, 0, cz);
  return g;
}

export function floorMaterial(L: IslandLight, spec: IslandSpec) {
  const f = spec.floor;
  const defines: Record<string, string> = {};
  if (QUALITY === 'low') defines.LOW = '';
  if (f.asphalt) defines.ASPHALT = '';
  if (f.lanes) defines.LANES = '';
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...L,
      uCentre: { value: new THREE.Vector2(...f.centre) },
      uRadii: { value: new THREE.Vector2(...f.radii) },
      uMark: { value: new THREE.Vector4(...f.mark) },
      uMarkYaw: { value: f.markYaw },
      // how much each lamp shows in the wet: a cool rim lamp behind only faintly
      uLampRefl: { value: new THREE.Vector2(1, spec.fixtures[1] === 'none' ? 0.3 : 1) },
      // contact shading: centre x, z, half size x, z; yaw, strength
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
uniform vec2 uCentre;
uniform vec2 uRadii;
uniform vec4 uMark;
uniform float uMarkYaw;
uniform vec2 uLampRefl;
uniform vec4 uAO[${AO_N}];
uniform vec2 uAOk[${AO_N}];
varying vec3 vWP;

float boxD(vec2 p, vec2 h){ vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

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
  float aw = max(fwidth(P.z), fwidth(P.x)) * 0.7;
  #ifdef ASPHALT
  vec3 alb = vec3(0.085, 0.088, 0.095) * (0.72 + 0.3 * n1 + 0.2 * n2 + 0.22 * n3);
  float joint = 0.0;
  #else
  vec3 alb = vec3(0.16, 0.16, 0.165) * (0.7 + 0.35 * n1 + 0.15 * n2 + 0.08 * n3);
  // saw-cut joints on a 4.5 m grid
  vec2 jq = P.xz / 4.5 + vec2(0.5, 0.0);
  vec2 jc = abs(fract(jq) - 0.5);
  vec2 jw = fwidth(jq);
  float joint = max(1.0 - smoothstep(jw.x * 0.5, jw.x * 1.8, jc.x), 1.0 - smoothstep(jw.y * 0.5, jw.y * 1.8, jc.y));
  alb *= 1.0 - 0.4 * joint;
  #endif
  // worn paint: the hero's staging box (yellow on concrete, white bay lines on asphalt)
  float paint = 0.0;
  if (uMark.z > 0.0) {
    vec2 q = rot(P.xz - uMark.xy, uMarkYaw);
    float bx = boxD(q, uMark.zw);
    paint = 1.0 - smoothstep(0.0, aw * 2.0, abs(bx) - 0.035);
    #ifdef ASPHALT
    // open-ended parking bay: no line on the camera side
    paint *= step(q.y, uMark.w - 0.05);
    #endif
  }
  #ifdef LANES
  // two Sodium lane lines either side of the conveyor
  paint = max(paint, (1.0 - smoothstep(0.0, aw * 2.0, abs(abs(P.z - 1.45) - 0.78) - 0.03)) * step(-2.6, P.x) * step(P.x, 2.2));
  #endif
  float wear = smoothstep(0.25, 0.75, vnoise(P.xz * 3.3 + 5.0) * 0.7 + n3 * 0.3);
  #ifdef ASPHALT
  vec3 paintCol = vec3(0.62, 0.62, 0.6);
  #elif defined(LANES)
  vec3 paintCol = vec3(0.62, 0.22, 0.04);
  #else
  vec3 paintCol = vec3(0.62, 0.43, 0.06);
  #endif
  alb = mix(alb, paintCol * (0.75 + 0.3 * n2), paint * (0.5 + 0.45 * wear));
  // damp patches; the yard is wet all over
  float wet = smoothstep(0.42, 0.62, vnoise(P.xz * 0.33 + 3.1) * 0.7 + vnoise(P.xz * 1.3 + 9.0) * 0.3);
  #ifdef ASPHALT
  wet = mix(0.6, 1.0, wet);
  #else
  wet = mix(0.4, 1.0, wet);
  #endif
  alb *= mix(1.0, 0.55, wet);
  // contact shading
  float ao = 1.0;
  for (int i = 0; i < ${AO_N}; i++) {
    vec2 lq = rot(P.xz - uAO[i].xy, uAOk[i].x);
    float sd = boxD(lq, uAO[i].zw);
    ao *= 1.0 - uAOk[i].y * (1.0 - smoothstep(-0.2, 0.5, sd));
  }
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 c = alb * ao * (uAmb * 0.9 + lampLight(P, N, -V, 0.0, 1.0) + spillLight(P, N) * 0.8);
  // reflections of the lamps and the warm opening in the wet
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
    float rk = i == 0 ? uLampRefl.x : uLampRefl.y;
    #ifdef LOW
    refl += uLampCol[i] * uLampI[i] * rk * (exp(-e * 0.35) * 2.6 + exp(-e * 0.05) * 0.35);
    #else
    refl += uLampCol[i] * uLampI[i] * rk * (exp(-e) * 8.0 + exp(-e * 0.06) * 0.4);
    #endif
  }
  if (R.z < -0.001 && P.z > 0.0) {
    float tt = -P.z / R.z;
    vec3 H = P + R * tt;
    float blur = 0.03 + tt * (0.02 + rough * 0.6);
    float mx = 1.0 - smoothstep(uHalfW - blur, uHalfW + blur, abs(H.x));
    float inDoor = mx * smoothstep(-blur, blur, H.y) * (1.0 - smoothstep(uDoorH - blur, uDoorH + blur, H.y));
    float hot = 1.0 - smoothstep(0.0, uHalfW * 1.4, abs(H.x)) * 0.5;
    refl += uSpillCol * uSpillRefl * inDoor * hot;
  }
  c += refl * fres * wet * mix(0.35, 1.0, ao);
  // the patch melts into the night at its rim
  vec2 e = (P.xz - uCentre) / uRadii;
  float edge = 1.0 - smoothstep(0.45, 1.0, length(e));
  gl_FragColor = vec4(fogged(c, dist), edge);
  ${OUT_GLSL}
}`,
    defines,
    transparent: true,
    depthWrite: false,
  });
  return localise(m, L);
}
