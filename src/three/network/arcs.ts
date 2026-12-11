/*
 * Route arcs from the head office to every other city. All arcs are ONE mesh
 * of screen-space ribbons: each vertex carries its arc's endpoints, lift and
 * timing plus its own 't' along the arc; the vertex shader evaluates the
 * parabola, so scroll progress draws the arcs on with no CPU work. The
 * travelling heads are one Points draw that uses the same arc function.
 */
import * as THREE from 'three';
import { GLOW_OUT, SRGB, glslVec3, glowBlending } from './space';

export interface ArcSpec {
  to: THREE.Vector3;
  /** Progress at which the arc starts drawing and how long it takes. */
  start: number;
  dur: number;
}

const ARC_GLSL = /* glsl */ `
  vec3 arcPos(vec3 a, vec3 b, float h, float t) {
    vec3 p = mix(a, b, t);
    p.y += h * 4.0 * t * (1.0 - t);
    return p;
  }
  float arcU(vec2 timing, float progress) {
    return clamp((progress - timing.x) / timing.y, 0.0, 1.0);
  }
`;

export const arcHeight = (from: THREE.Vector3, to: THREE.Vector3) => 0.05 + 0.2 * from.distanceTo(to);

export function buildArcs(from: THREE.Vector3, arcs: ArcSpec[], segments: number) {
  const nV = (segments + 1) * 2;
  const A: number[] = [];
  const B: number[] = [];
  const H: number[] = [];
  const T: number[] = [];
  const side: number[] = [];
  const timing: number[] = [];
  const index: number[] = [];
  arcs.forEach((arc, k) => {
    const h = arcHeight(from, arc.to);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      for (const s of [-1, 1]) {
        A.push(from.x, from.y, from.z);
        B.push(arc.to.x, arc.to.y, arc.to.z);
        H.push(h);
        T.push(t);
        side.push(s);
        timing.push(arc.start, arc.dur);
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
  g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aTiming', new THREE.Float32BufferAttribute(timing, 2));
  g.setAttribute('aFocus', new THREE.Float32BufferAttribute(new Float32Array(A.length / 3).fill(1), 1));
  g.setIndex(index);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uRes: { value: new THREE.Vector2(800, 600) },
      uWidth: { value: 1.1 },
      uHeads: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aB;
      attribute float aH, aT, aSide;
      attribute vec2 aTiming;
      attribute float aFocus;
      uniform float uProgress, uWidth, uHeads;
      uniform vec2 uRes;
      varying float vT, vU, vSide, vHead, vFocus;
      ${ARC_GLSL}
      void main() {
        mat4 m = projectionMatrix * modelViewMatrix;
        vec4 c0 = m * vec4(arcPos(position, aB, aH, aT), 1.0);
        vec4 c1 = m * vec4(arcPos(position, aB, aH, min(aT + 0.01, 1.0)), 1.0);
        vec4 cm = m * vec4(arcPos(position, aB, aH, max(aT - 0.01, 0.0)), 1.0);
        vec2 dir = normalize((c1.xy / c1.w - cm.xy / cm.w) * uRes);
        vec2 n = vec2(-dir.y, dir.x);
        float u = arcU(aTiming, uProgress);
        float live = step(0.0001, u) * (1.0 - smoothstep(0.9, 1.0, u)) * uHeads;
        float head = exp(-pow((aT - u) / 0.045, 2.0)) * live;
        // Half-width in CSS px; +1px of feather so the soft edge has room.
        float w = uWidth * (1.0 + 0.8 * head) + 1.0;
        c0.xy += n * aSide * w * 2.0 / uRes * c0.w;
        gl_Position = c0;
        vT = aT; vU = u; vSide = aSide * w; vHead = head; vFocus = aFocus;
      }`,
    fragmentShader: /* glsl */ `
      ${GLOW_OUT}
      uniform float uWidth;
      varying float vT, vU, vSide, vHead, vFocus;
      void main() {
        if (vT > vU || vU <= 0.0) discard;
        // vSide is the distance from the centre line in CSS px.
        float edge = 1.0 - smoothstep(uWidth * (1.0 + 0.8 * vHead) - 0.6, uWidth * (1.0 + 0.8 * vHead) + 0.9, abs(vSide));
        // Arcs fan out of Pune: soften their roots so the hub is not a blob.
        float root = smoothstep(0.0, 0.12, vT);
        // A brighter wake just behind the head while drawing, settling to a calm line.
        float wake = exp(-(vU - vT) * 7.0) * (1.0 - step(1.0, vU) * 0.0);
        float a = (0.3 + 0.4 * wake * (1.0 - smoothstep(0.85, 1.0, vU))) * root + vHead * 0.65;
        vec3 col = mix(${glslVec3(SRGB.sodium)}, ${glslVec3(SRGB.ember)}, 0.25 + 0.5 * wake);
        col = mix(col, vec3(1.0, 0.9, 0.76), vHead * 0.8);
        gl_FragColor = glowOut(col * a * edge * mix(0.18, 1.0, vFocus));
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    // Ribbon winding flips with screen direction; never cull.
    side: THREE.DoubleSide,
  });
  glowBlending(material);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, material, vertices: A.length / 3, perArc: nV };
}

/** One soft bright point per arc, riding the arc once while it draws. */
export function buildHeads(from: THREE.Vector3, arcs: ArcSpec[], worldSize: number) {
  const A: number[] = [];
  const B: number[] = [];
  const H: number[] = [];
  const timing: number[] = [];
  for (const arc of arcs) {
    A.push(from.x, from.y, from.z);
    B.push(arc.to.x, arc.to.y, arc.to.z);
    H.push(arcHeight(from, arc.to));
    timing.push(arc.start, arc.dur);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
  g.setAttribute('aTiming', new THREE.Float32BufferAttribute(timing, 2));
  g.setAttribute('aFocus', new THREE.Float32BufferAttribute(new Float32Array(arcs.length).fill(1), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uSize: { value: worldSize }, uHalfH: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute vec3 aB;
      attribute float aH;
      attribute vec2 aTiming;
      attribute float aFocus;
      uniform float uProgress, uSize, uHalfH;
      varying float vA;
      ${ARC_GLSL}
      void main() {
        float u = arcU(aTiming, uProgress);
        vec4 mv = modelViewMatrix * vec4(arcPos(position, aB, aH, u), 1.0);
        gl_Position = projectionMatrix * mv;
        vA = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.88, 1.0, u)) * mix(0.25, 1.0, aFocus);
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
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, material };
}
