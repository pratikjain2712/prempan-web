/*
 * Materials of the hero stage: a clean dark concrete floor with a warm pool
 * of light and a soft reflection of the carton, and an out-of-focus backdrop
 * of pallet racking and high-bay lamps. Both are single draw calls, drawn
 * display-referred (no tone mapping) so the colours stay as authored.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec3 vW;
varying vec2 vL;
void main(){
  vL = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const c = (hex: string) => new THREE.Color(hex);

export type FloorUniforms = {
  uPool: { value: THREE.Vector2 };
  uCam: { value: THREE.Vector2 };
  uAxis: { value: THREE.Vector2 };
};

/**
 * Floor plane in xz (rotate the mesh -90 deg about x). uPool: carton
 * position (xz); uCam: camera position (xz), the reflection streaks toward
 * it; uAxis: unit vector along the conveyor (its soft contact shadow).
 */
export function stageFloorMaterial(low: boolean) {
  const uniforms = {
    uPool: { value: new THREE.Vector2() },
    uCam: { value: new THREE.Vector2(0, 3) },
    uAxis: { value: new THREE.Vector2(1, 0) },
    uBase: { value: c('#283040') },
    uLit: { value: c('#7a5a3e') },
    uWarm: { value: c('#ff9a4a') },
    uKraft: { value: c('#b8875a') },
    uNight: { value: c('#080d18') },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    defines: low ? { LOW: '' } : {},
    fragmentShader: /* glsl */ `
uniform vec2 uPool, uCam, uAxis;
uniform vec3 uBase, uLit, uWarm, uKraft, uNight;
varying vec3 vW;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float sbox(vec2 p, vec2 b, float soft){ vec2 d = abs(p) - b; float e = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); return 1.0 - smoothstep(-soft, soft, e); }
void main(){
  vec2 p = vW.xz;
  vec2 d = p - uPool;
  float r2 = dot(d, d);
  // light: a broad warm pool under the carton, a softer wider spill
  float pool = exp(-r2 / 4.5);
  float wide = exp(-r2 / 30.0);
  // concrete: low-frequency trowel mottling, saw-cut joints every 4 m
  float m = vn(p * 0.9) * 0.6 + vn(p * 3.1) * 0.4;
  vec3 base = uBase * (0.82 + 0.3 * m);
  vec2 j = abs(fract(p / 4.0 + 0.5) - 0.5) * 4.0;
  float fw = max(fwidth(p.x), fwidth(p.y));
  float joint = 1.0 - smoothstep(0.0, 0.012 + fw, min(j.x, j.y));
  base *= 1.0 - 0.35 * joint * (1.0 - smoothstep(0.03, 0.12, fw));
  vec3 col = base * (0.55 + 0.9 * wide) + uLit * pool * (0.75 + 0.3 * m);
  // soft contact shadow of the conveyor frame and the carton
  vec2 ax = vec2(dot(d, uAxis), dot(d, vec2(-uAxis.y, uAxis.x)));
  float sh = sbox(ax - vec2(-0.1, 0.0), vec2(1.55, 0.36), 0.38);
  col *= 1.0 - 0.45 * sh;
  // reflection of the lit carton and the sodium key: streaks toward the camera
  vec2 toCam = normalize(uCam - uPool);
  vec2 rq = vec2(dot(d, toCam), dot(d, vec2(-toCam.y, toCam.x)));
  float refl = exp(-pow(max(rq.x, 0.0) - 0.35, 2.0) / 0.55 - rq.y * rq.y / 0.06) * step(-0.2, rq.x);
  #ifndef LOW
  refl *= 0.75 + 0.5 * vn(vec2(rq.x * 2.0, rq.y * 14.0));
  #endif
  col += uKraft * refl * 0.16 + uWarm * pool * 0.05;
  // fade into the night at the edges of the set
  float fade = smoothstep(17.0, 3.0, length(p - uPool * 0.5));
  // and toward the racks at the back, which stand in their own shade
  fade *= 0.35 + 0.65 * smoothstep(-7.6, -2.5, p.y);
  col = mix(uNight, col, fade);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
    toneMapped: false,
  }) as THREE.ShaderMaterial & { uniforms: FloorUniforms };
}

/**
 * Backdrop plane (local xy in metres, y = 0 at the floor): two rows of
 * pallet racking with orange beams and kraft loads, and the high-bay lamps
 * above, all deliberately soft as if out of focus. uBlur: softness (m).
 */
export function stageBackdropMaterial(low: boolean) {
  const uniforms = {
    uBlur: { value: 0.16 },
    uNight: { value: c('#080d18') },
    uSteel: { value: c('#121d30') },
    uUpright: { value: c('#2f4d72') },
    uBeam: { value: c('#ff7a1a') },
    uKraft: { value: c('#9a7650') },
    uLamp: { value: c('#ffc27a') },
    uWarm: { value: c('#ff8a2a') },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    defines: low ? { LOW: '' } : {},
    fragmentShader: /* glsl */ `
uniform float uBlur;
uniform vec3 uNight, uSteel, uUpright, uBeam, uKraft, uLamp, uWarm;
varying vec2 vL;
float h1(float n){ return fract(sin(n * 91.7) * 43758.5453); }
float band(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) - smoothstep(b - s, b + s, x); }
void main(){
  vec2 q = vL;
  float s = uBlur;
  // light falls off away from the middle of the set and toward the roof
  float lx = exp(-q.x * q.x / 70.0);
  float ly = smoothstep(9.5, 1.0, q.y);
  vec3 col = mix(uNight, uSteel, 0.85 * lx * ly);
  // racking: bays 2.8 m wide, uprights, three beam levels, loaded pallets
  const float BAY = 2.8;
  float bay = floor(q.x / BAY + 0.5);
  float x = q.x - bay * BAY;
  float upr = band(x, -0.07, 0.07, s);
  float rack = 0.0;
  vec3 rc = vec3(0.0);
  float levels[4];
  levels[0] = 0.0; levels[1] = 1.55; levels[2] = 3.05; levels[3] = 4.55;
  for (int i = 0; i < 4; i++) {
    float y0 = levels[i];
    float beam = band(q.y, y0 + 0.02, y0 + 0.16, s * 0.8) * band(x, -1.35, 1.35, s) * step(0.5, float(i));
    rc += uBeam * beam * 0.55;
    // loads: one or two pallets of cartons per level, some empty
    float occ = step(0.28, h1(bay * 7.0 + float(i) * 3.1));
    float two = step(0.5, h1(bay * 3.3 + float(i) * 1.7));
    float lh = 0.75 + 0.35 * h1(bay * 5.1 + float(i));
    float top = y0 + 0.17 + lh;
    float ld = band(q.y, y0 + 0.2, top, s) * (two > 0.5 ? (band(x, -1.2, -0.12, s) + band(x, 0.12, 1.2, s)) : band(x, -0.62, 0.62, s));
    // carton rows: faint horizontal seams
    float seam = 0.85 + 0.15 * smoothstep(0.0, 0.08, abs(fract((q.y - y0) / 0.4) - 0.5));
    rc += uKraft * ld * occ * seam * 0.5;
    rack = max(rack, max(beam, ld * occ));
  }
  rc += uUpright * upr * step(q.y, 6.0) * 0.6;
  rack = max(rack, upr * step(q.y, 6.0));
  float shade = lx * smoothstep(7.5, 2.0, q.y);
  col = mix(col, rc + col * 0.4, clamp(rack, 0.0, 1.0) * shade);
  // high-bay lamps: soft warm discs and their halos under the roof
  float lampX = q.x - (floor(q.x / 5.6 + 0.5)) * 5.6;
  vec2 lq = vec2(lampX, q.y - 7.4);
  float lamp = exp(-dot(lq, lq) / 0.05) + 0.22 * exp(-dot(lq, lq) / 0.9);
  col += uLamp * lamp * exp(-q.x * q.x / 160.0) * 0.8;
  // the light coming down from them: a faint warm wash low on the racks
  col += uWarm * 0.035 * lx * exp(-pow(q.y - 1.2, 2.0) / 6.0);
  // the racks stand in their own shade at the floor line, so the floor runs into them without a seam
  col *= 0.5 + 0.5 * smoothstep(-0.1, 1.3, q.y);
  // fade top and sides to night
  float edge = smoothstep(15.0, 9.0, abs(q.x)) * smoothstep(10.0, 8.6, q.y);
  col = mix(uNight, col, edge);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
    toneMapped: false,
    depthWrite: false,
  });
}
