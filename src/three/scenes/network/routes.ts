/*
 * Orange routes leaving the hub. ONE mesh of screen-space ribbons (as
 * src/three/network/arcs.ts, with the same alpha-correct glow blending for
 * the transparent page canvas): each vertex carries its route's end, plan
 * bend, lift and timing plus its own t along the route, and the vertex
 * shader evaluates the curve (a quadratic bend in plan, lifted off the
 * surface), so scroll progress draws them with no CPU work.
 *
 *   draw   a bright head runs out along the route, leaving a calm line
 *   flow   once drawn, a soft light pulse travels each route now and then
 *          (clock; frozen under reduced motion)
 *   fade   conceptual routes fade out along their far end into the map:
 *          no endpoint, no marker
 *
 * buildHeads: one soft point per route riding the drawing head (one draw).
 */
import * as THREE from 'three';
import { GLOW_OUT, SRGB, glslVec3, glowBlending } from '../../network/space';
import type { Route, Vec3 } from './layout';

const ROUTE_GLSL = /* glsl */ `
  vec3 routePos(vec3 a, vec3 b, float bend, float h, float t) {
    vec2 d = b.xz - a.xz;
    vec2 c = (a.xz + b.xz) * 0.5 + vec2(-d.y, d.x) * bend;
    float u = 1.0 - t;
    vec2 xz = u * u * a.xz + 2.0 * u * t * c + t * t * b.xz;
    return vec3(xz.x, mix(a.y, b.y, t) + h * 4.0 * t * u, xz.y);
  }
  float routeU(vec2 timing, float progress) {
    return clamp((progress - timing.x) / timing.y, 0.0, 1.0);
  }
`;

export function buildRoutes(from: Vec3, routes: Route[], segments: number) {
  const nV = (segments + 1) * 2;
  const A: number[] = [];
  const B: number[] = [];
  const P: number[] = []; // bend, lift, fade, seed
  const T: number[] = [];
  const side: number[] = [];
  const timing: number[] = [];
  const index: number[] = [];
  routes.forEach((r, k) => {
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      for (const s of [-1, 1]) {
        A.push(from[0], from[1], from[2]);
        B.push(r.to[0], r.to[1], r.to[2]);
        P.push(r.bend, r.lift, r.fade ? 1 : 0, (k * 0.618) % 1);
        T.push(t);
        side.push(s);
        timing.push(r.start, r.dur);
      }
      if (i < segments) {
        const o = k * nV + i * 2;
        index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 4));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aTiming', new THREE.Float32BufferAttribute(timing, 2));
  const hi = new THREE.Float32BufferAttribute(new Float32Array(T.length), 1);
  hi.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aHi', hi);
  g.setIndex(index);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uRes: { value: new THREE.Vector2(800, 600) },
      uWidth: { value: 1.2 },
      uTime: { value: 0 },
      uFlow: { value: 0 },
      uDim: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aB;
      attribute vec4 aP;
      attribute float aT, aSide, aHi;
      attribute vec2 aTiming;
      uniform float uProgress, uWidth;
      uniform vec2 uRes;
      varying float vT, vU, vSide, vHead, vFade, vSeed, vHi;
      ${ROUTE_GLSL}
      void main() {
        mat4 m = projectionMatrix * modelViewMatrix;
        vec4 c0 = m * vec4(routePos(position, aB, aP.x, aP.y, aT), 1.0);
        vec4 c1 = m * vec4(routePos(position, aB, aP.x, aP.y, min(aT + 0.01, 1.0)), 1.0);
        vec4 cm = m * vec4(routePos(position, aB, aP.x, aP.y, max(aT - 0.01, 0.0)), 1.0);
        vec2 dir = normalize((c1.xy / c1.w - cm.xy / cm.w) * uRes + 1e-6);
        vec2 n = vec2(-dir.y, dir.x);
        float u = routeU(aTiming, uProgress);
        float live = step(0.0001, u) * (1.0 - smoothstep(0.9, 1.0, u));
        float head = exp(-pow((aT - u) / 0.04, 2.0)) * live;
        // half-width in CSS px, with room for a soft glow either side
        float w = uWidth * (1.0 + 0.8 * head + 0.5 * aHi) + 3.0;
        c0.xy += n * aSide * w * 2.0 / uRes * c0.w;
        gl_Position = c0;
        vT = aT; vU = u; vSide = aSide * w; vHead = head; vFade = aP.z; vSeed = aP.w; vHi = aHi;
      }`,
    fragmentShader: /* glsl */ `
      ${GLOW_OUT}
      uniform float uWidth, uTime, uFlow, uDim;
      varying float vT, vU, vSide, vHead, vFade, vSeed, vHi;
      void main() {
        if (vT > vU || vU <= 0.0) discard;
        float hw = uWidth * (1.0 + 0.8 * vHead + 0.5 * vHi);
        float d = abs(vSide);
        float core = 1.0 - smoothstep(hw - 0.6, hw + 0.8, d);
        float glow = exp(-d * d / (hw * hw * 4.0)) * 0.28;
        // soft roots at the hub so it is not a blob; conceptual routes fade into the map
        float root = smoothstep(0.0, 0.1, vT);
        float tail = mix(1.0, 1.0 - smoothstep(0.38, 0.97, vT), vFade);
        float wake = exp(-(vU - vT) * 7.0) * (1.0 - smoothstep(0.85, 1.0, vU));
        // a light pulse travelling the drawn route now and then
        float ph = fract(uTime * 0.07 + vSeed);
        float pulse = exp(-pow((vT - ph * 1.3) / 0.05, 2.0)) * uFlow;
        float a = (0.42 + 0.45 * wake + 0.9 * pulse + 0.8 * vHi) * root * tail + vHead * 0.7;
        vec3 col = mix(${glslVec3(SRGB.sodium)}, ${glslVec3(SRGB.ember)}, 0.2 + 0.5 * wake + 0.6 * pulse);
        col = mix(col, vec3(1.0, 0.9, 0.76), vHead * 0.75 + vHi * 0.2);
        gl_FragColor = glowOut(col * a * (core + glow) * uDim);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  glowBlending(material);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'netRoutes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  const setHi = (i: number, v: number) => {
    (hi.array as Float32Array).fill(v, i * nV, (i + 1) * nV);
    hi.needsUpdate = true;
  };
  return { mesh, material, setHi };
}

/** One soft bright point per route, riding its drawing head. */
export function buildHeads(from: Vec3, routes: Route[], worldSize: number) {
  const A: number[] = [];
  const B: number[] = [];
  const P: number[] = [];
  const timing: number[] = [];
  for (const r of routes) {
    A.push(from[0], from[1], from[2]);
    B.push(r.to[0], r.to[1], r.to[2]);
    P.push(r.bend, r.lift, r.fade ? 1 : 0);
    timing.push(r.start, r.dur);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aTiming', new THREE.Float32BufferAttribute(timing, 2));
  const material = new THREE.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uSize: { value: worldSize }, uHalfH: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute vec3 aB;
      attribute vec3 aP;
      attribute vec2 aTiming;
      uniform float uProgress, uSize, uHalfH;
      varying float vA;
      ${ROUTE_GLSL}
      void main() {
        float u = routeU(aTiming, uProgress);
        vec4 mv = modelViewMatrix * vec4(routePos(position, aB, aP.x, aP.y, u), 1.0);
        gl_Position = projectionMatrix * mv;
        // conceptual heads dim out with their route's tail instead of arriving anywhere
        float end = mix(1.0 - smoothstep(0.88, 1.0, u), 1.0 - smoothstep(0.45, 0.9, u), aP.z);
        vA = smoothstep(0.0, 0.06, u) * end;
        gl_PointSize = max(2.0, uSize * projectionMatrix[1][1] * uHalfH / -mv.z) * step(0.001, vA);
      }`,
    fragmentShader: /* glsl */ `
      ${GLOW_OUT}
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.32, 0.0, d);
        float glow = exp(-d * d * 7.0) * 0.55;
        vec3 col = ${glslVec3(SRGB.ember)} * glow + vec3(1.0, 0.95, 0.88) * core;
        gl_FragColor = glowOut(col * vA);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  glowBlending(material);
  const points = new THREE.Points(g, material);
  points.name = 'netHeads';
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { points, material };
}
