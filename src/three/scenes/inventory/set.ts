/*
 * The few supporting pieces of the inventory scene, each one draw call:
 *
 *   backdrop  the night behind everything (one screen quad) with a faint
 *             warm haze behind the dashboard; makes additive glows safe on
 *             the transparent page canvas
 *   floor     dark polished floor that fades into the night: a very faint
 *             grid, a warm pool where the carton is read, a soft contact
 *             shadow, and (desktop) blurred reflections of the six glass
 *             panels, ray-traced against their rectangles in the shader
 *   threads   thin lines of light from the label up to each panel while
 *             they emerge
 *   reader    the light line that sweeps the label, with corner brackets
 *   map       the India dot map, built from the network section's own dot
 *             field, halo and marker modules (same data, same shaders)
 */
import * as THREE from 'three';
import { QUALITY } from '../../core/quality';
import { BRAND } from '../../core/palette';
import { CITIES } from '../../../cities';
import { buildDots } from '../../network/dots';
import { buildHalo, buildMarkers, type Marker } from '../../network/markers';
import { INDIA_H, INDIA_W, S, lonLatToWorld } from '../../network/space';
import { LABEL, MAP, PANEL } from './layout';

const HI = QUALITY === 'high';
const N = 6;

const srgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/* ------------------------------------------------------------ backdrop */

export function buildBackdrop() {
  const g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: srgb(BRAND.night) },
      uSteel: { value: srgb(BRAND.steel) },
      uSodium: { value: srgb(BRAND.sodium) },
      uHaze: { value: new THREE.Vector4(0.3, 0.1, 0.5, 0) },
      uAspect: { value: 1 },
    },
    vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform vec3 uNight, uSteel, uSodium;
uniform vec4 uHaze;
uniform float uAspect;
varying vec2 vP;
void main(){
  vec3 c = mix(uNight, uSteel, 0.22 * smoothstep(-1.0, 0.6, vP.y) * smoothstep(1.4, 0.2, length(vP - vec2(0.35, 0.0))));
  vec2 q = (vP - uHaze.xy) * vec2(uAspect, 1.0);
  c += uSodium * uHaze.w * 0.11 * exp(-dot(q, q) / (uHaze.z * uHaze.z));
  gl_FragColor = vec4(c, 1.0);
}`,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'invNight';
  return { mesh, material: m, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ floor */

export function buildFloor() {
  const g = new THREE.PlaneGeometry(40, 40);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    defines: HI ? { HI: '' } : {},
    uniforms: {
      uNight: { value: srgb(BRAND.night) },
      uSteel: { value: srgb(BRAND.steel) },
      uSodium: { value: srgb(BRAND.sodium) },
      uEmber: { value: srgb(BRAND.ember) },
      uCentre: { value: new THREE.Vector2(0, -1.2) },
      uScan: { value: new THREE.Vector4(0, 0, 0.4, 0) },
      uCarton: { value: new THREE.Vector3(0, 0, 0) },
      uGrid: { value: 1 },
      uPC: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
      uPR: { value: Array.from({ length: N }, () => new THREE.Vector3(1, 0, 0)) },
      uPU: { value: Array.from({ length: N }, () => new THREE.Vector3(0, 1, 0)) },
      uPS: { value: Array.from({ length: N }, () => new THREE.Vector3(0.5, 0.3, 0)) },
    },
    vertexShader: /* glsl */ `
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
uniform vec3 uNight, uSteel, uSodium, uEmber, uCarton;
uniform vec2 uCentre;
uniform vec4 uScan;
uniform float uGrid;
uniform vec3 uPC[${N}];
uniform vec3 uPR[${N}];
uniform vec3 uPU[${N}];
uniform vec3 uPS[${N}];
varying vec3 vW;
void main(){
  vec2 xz = vW.xz;
  float r = length((xz - uCentre) * vec2(0.8, 1.0));
  float near = exp(-r * r / 22.0);
  vec3 c = mix(uNight, uSteel * 0.9, 0.55 * near);
  // faint half-metre grid, only near the centre
  vec2 gq = abs(fract(xz * 2.0 + 0.5) - 0.5) / fwidth(xz * 2.0);
  float gl = 1.0 - min(min(gq.x, gq.y), 1.0);
  c += vec3(0.42, 0.5, 0.62) * gl * 0.05 * near * uGrid;
  // warm pool where the carton is read
  float sd = length(xz - uScan.xy);
  c += uSodium * uScan.w * 0.22 * exp(-sd * sd / (uScan.z * uScan.z));
  // soft contact shadow under the carton (0.6 x 0.4 m)
  vec2 cq = max(abs(xz - uCarton.xy) - vec2(0.26, 0.16), 0.0);
  c *= 1.0 - 0.6 * uCarton.z * exp(-dot(cq, cq) / 0.012);
#ifdef HI
  vec3 V = normalize(vW - cameraPosition);
  vec3 R = vec3(V.x, -V.y, V.z);
  float fres = 0.25 + 0.75 * pow(1.0 - abs(V.y), 3.0);
  for (int i = 0; i < ${N}; i++) {
    float a = uPS[i].z;
    if (a < 0.002) continue;
    vec3 n = normalize(cross(uPR[i], uPU[i]));
    float den = dot(R, n);
    if (abs(den) < 1e-4) continue;
    float t = dot(uPC[i] - vW, n) / den;
    if (t <= 0.0) continue;
    vec3 h = vW + R * t - uPC[i];
    vec2 q = vec2(dot(h, uPR[i]), dot(h, uPU[i]));
    vec2 e = abs(q) - uPS[i].xy;
    float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
    float blur = 0.015 + t * 0.05;
    float body = 1.0 - smoothstep(-blur, blur, d);
    float edge = exp(-pow(d / (0.006 + t * 0.03), 2.0));
    c += (uSteel * 1.4 * body + uSodium * 0.55 * edge) * a * fres * 0.6;
  }
#endif
  // fade into the night behind (transparent at the rim, so there is no horizon line)
  float fade = smoothstep(16.0, 6.0, length(vW - cameraPosition)) * smoothstep(9.0, 4.0, r);
  gl_FragColor = vec4(c, fade);
}`,
    transparent: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'invFloor';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, material: m, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ threads */

const SEG = 18;

export function buildThreads() {
  const pos = new Float32Array(N * SEG * 2 * 3);
  const col = new Float32Array(N * SEG * 2 * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const lines = new THREE.LineSegments(g, m);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  lines.name = 'invThreads';
  const sod = new THREE.Color(BRAND.sodium);
  const emb = new THREE.Color(BRAND.ember);
  const a = new THREE.Color();
  const tmp = new THREE.Vector3();
  const curve = (from: THREE.Vector3, to: THREE.Vector3, t: number, out: THREE.Vector3) => {
    // rise straight up out of the label, then bend over to the panel
    const k = t * t * (3 - 2 * t);
    out.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * Math.pow(t, 0.6), from.z + (to.z - from.z) * k);
    return out;
  };
  /** ends[i] = current bottom centre of panel i; level[i] 0..1. */
  const update = (from: THREE.Vector3, ends: THREE.Vector3[], level: number[], time: number) => {
    let o = 0;
    for (let i = 0; i < N; i++) {
      const L = level[i];
      for (let s = 0; s < SEG; s++) {
        for (const e of [s, s + 1]) {
          const t = e / SEG;
          curve(from, ends[i], t, tmp);
          pos[o] = tmp.x;
          pos[o + 1] = tmp.y;
          pos[o + 2] = tmp.z;
          // a pulse runs up each thread
          const pulse = Math.exp(-Math.pow(((t - ((time * 0.35 + i * 0.17) % 1.4)) / 0.12), 2));
          const k = L * (0.25 + 0.55 * t + 0.9 * pulse);
          a.copy(sod).lerp(emb, t);
          col[o] = a.r * k;
          col[o + 1] = a.g * k;
          col[o + 2] = a.b * k;
          o += 3;
        }
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  };
  return { lines, update, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ label reader */

export function buildReader() {
  const w = LABEL.w + 0.06;
  const h = LABEL.h + 0.06;
  const g = new THREE.PlaneGeometry(w, h);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uSweep: { value: 0 },
      uI: { value: 0 },
      uDone: { value: 0 },
      uSodium: { value: srgb(BRAND.sodium) },
      uEmber: { value: srgb(BRAND.ember) },
      uPaper: { value: srgb(BRAND.paper) },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform float uSweep, uI, uDone;
uniform vec3 uSodium, uEmber, uPaper;
varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * vec2(${(LABEL.w + 0.06).toFixed(3)}, ${(LABEL.h + 0.06).toFixed(3)});
  vec2 b = vec2(${(LABEL.w / 2 + 0.014).toFixed(3)}, ${(LABEL.h / 2 + 0.014).toFixed(3)});
  // the sweep line across the label, with a faint wash behind it
  float onLabel = step(abs(p.x), ${(LABEL.w / 2).toFixed(3)}) * step(abs(p.y), ${(LABEL.h / 2).toFixed(3)});
  float x = mix(-b.x, b.x, uSweep);
  float line = exp(-pow((p.x - x) / 0.0025, 2.0)) * step(abs(p.y), b.y);
  float trail = exp(-abs(p.x - x) / 0.03) * onLabel * 0.25;
  vec3 c = (uSodium * 1.2 + uEmber * 0.5 * line) * (line + trail) * uI;
  // corner brackets (light up during the read, white when done)
  vec2 q = abs(p);
  float th = 0.0016;
  float arm = 0.022;
  float bx = step(abs(q.x - b.x), th) * step(b.y - arm, q.y) * step(q.y, b.y + th);
  float by = step(abs(q.y - b.y), th) * step(b.x - arm, q.x) * step(q.x, b.x + th);
  float br = max(bx, by);
  c += mix(uSodium, uPaper, uDone) * br * max(uI, uDone) * 0.9;
  // the label glows briefly when the read completes
  c += uEmber * onLabel * uDone * 0.08;
  c = max(c, 0.0);
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 6;
  mesh.name = 'invReader';
  return { mesh, material: m, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ map */

/** v2 / IndiaNetworkMap scale: fit the ~2.7 x 3.0 outline into MAP.w x MAP.d. */
export const MAP_SCALE = Math.min(MAP.w / (INDIA_W * S), MAP.d / (INDIA_H * S));
const revealAt = (d: number) => 0.005 + Math.min(d, 2.6) * 0.04;

/** The dot field reveals between timeline 0 and ~0.13; the hub lands at 0.06. Arcs (the next section) start at 0.1. */
export const MAP_T_END = 0.135;

export function buildMap() {
  const hubCity = CITIES.find((c) => c.kind === 'hq') ?? CITIES[0];
  const hq = lonLatToWorld(hubCity.lon, hubCity.lat);
  const spacing = HI ? 1.6 : 1.6 * Math.SQRT2;
  const dots = buildDots(spacing, hq, spacing * S * 0.58 * MAP_SCALE);
  const markers: Marker[] = [
    { at: hq, kind: 'hq', show: 0, arrive: 0.06 },
    ...CITIES.filter((c) => c !== hubCity).map((c) => {
      const at = lonLatToWorld(c.lon, c.lat);
      // no routes here: other cities stay as dim markers until the next section draws the arcs
      return { at, kind: c.kind === 'hq' ? ('warehouse' as const) : c.kind, show: revealAt(at.distanceTo(hq)), arrive: 9 };
    }),
  ];
  const marks = buildMarkers(markers);
  const aSize = marks.points.geometry.getAttribute('aSize') as THREE.BufferAttribute;
  for (let i = 0; i < aSize.count; i++) aSize.setX(i, aSize.getX(i) * MAP_SCALE);
  const halo = buildHalo(hq);
  const group = new THREE.Group();
  group.name = 'invMap';
  group.position.set(...MAP.center);
  group.scale.setScalar(MAP_SCALE);
  dots.points.renderOrder = 2;
  marks.points.renderOrder = 3;
  halo.sprite.renderOrder = 3;
  group.add(dots.points, halo.sprite, marks.points);
  // point sizes follow the live viewport of the view being drawn
  const vp = new THREE.Vector4();
  dots.points.onBeforeRender = (r) => {
    r.getCurrentViewport(vp);
    dots.material.uniforms.uHalfH.value = vp.w / 2;
    marks.material.uniforms.uHalfH.value = vp.w / 2;
  };
  const set = (k: number, t: number) => {
    const T = k * MAP_T_END;
    group.visible = k > 0.001;
    dots.material.uniforms.uProgress.value = T;
    dots.material.uniforms.uTime.value = t;
    marks.material.uniforms.uProgress.value = T;
    const glow = Math.min(1, Math.max(0, (T - 0.02) / 0.06));
    halo.material.opacity = 0.7 * glow * glow;
    halo.sprite.scale.setScalar(0.5 * (1 + 0.05 * Math.sin(t * 1.1)) * (0.7 + 0.3 * glow));
  };
  return {
    group,
    set,
    hub: hq.clone().multiplyScalar(MAP_SCALE).add(new THREE.Vector3(...MAP.center)),
    dispose() {
      dots.points.geometry.dispose();
      dots.material.dispose();
      marks.points.geometry.dispose();
      marks.material.dispose();
      halo.material.dispose();
      halo.map.dispose();
    },
  };
}

export const PANEL_HALF = new THREE.Vector2(PANEL.w / 2, PANEL.h / 2);
