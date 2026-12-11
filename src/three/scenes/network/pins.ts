/*
 * Location pins, all in ONE mesh: per location a flat ring on the surface
 * and a soft vertical beam (two crossed quads). A pin "lands": the beam drops
 * in from above, a ripple runs out from the contact point, then a calm ring
 * stays with a slow breathing pulse (clock; frozen under reduced motion).
 * Only confirmed locations get pins (the hub, plus each city in CITIES).
 *
 * Per-pin highlight (aHi) is updated from the page's `highlight` prop.
 */
import * as THREE from 'three';
import { GLOW_OUT, SRGB, glslVec3, glowBlending } from '../../network/space';
import type { Vec3 } from './layout';

export type Pin = { at: Vec3; land: number; dur: number; hub: boolean };

/** Map-local sizes. */
const RING = 0.16;
const BEAM_H = 0.2;
const BEAM_W = 0.012;

export function buildPins(pins: Pin[]) {
  const pos: number[] = [];
  const uv: number[] = [];
  const part: number[] = [];
  const time: number[] = [];
  const kind: number[] = [];
  const index: number[] = [];
  let v = 0;
  const quad = (corners: number[][], uvs: number[][], p: Pin, pt: number) => {
    for (let i = 0; i < 4; i++) {
      pos.push(p.at[0] + corners[i][0], p.at[1] + corners[i][1], p.at[2] + corners[i][2]);
      uv.push(uvs[i][0], uvs[i][1]);
      part.push(pt);
      time.push(p.land, p.dur);
      kind.push(p.hub ? 1 : 0);
    }
    index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    v += 4;
  };
  for (const p of pins) {
    const s = p.hub ? 1 : 0.75;
    const r = RING * s;
    quad(
      [
        [-r, 0.001, -r],
        [r, 0.001, -r],
        [r, 0.001, r],
        [-r, 0.001, r],
      ],
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ],
      p,
      0,
    );
    const h = BEAM_H * s;
    const w = BEAM_W * s * 2.5;
    for (const [dx, dz] of [
      [w, 0],
      [0, w],
    ]) {
      quad(
        [
          [-dx, 0, -dz],
          [dx, 0, dz],
          [dx, h, dz],
          [-dx, h, -dz],
        ],
        [
          [-1, 0],
          [1, 0],
          [1, 1],
          [-1, 1],
        ],
        p,
        1,
      );
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('aTime', new THREE.Float32BufferAttribute(time, 2));
  g.setAttribute('aHub', new THREE.Float32BufferAttribute(kind, 1));
  const hi = new THREE.Float32BufferAttribute(new Float32Array(part.length), 1);
  hi.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aHi', hi);
  g.setIndex(index);

  const material = new THREE.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uTime: { value: 0 }, uPulse: { value: 1 }, uDim: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec2 aUv;
      attribute float aPart, aHub, aHi;
      attribute vec2 aTime;
      uniform float uProgress;
      varying vec2 vUv;
      varying float vPart, vLand, vRipple, vHub, vHi;
      void main() {
        float k = clamp((uProgress - aTime.x) / aTime.y, 0.0, 1.0);
        float land = k * k * (3.0 - 2.0 * k);
        vec3 p = position;
        // the beam drops in from above
        p.y += aPart * (1.0 - land) * 0.35;
        // a highlighted beam stands a little taller
        p.y += aPart * aUv.y * 0.35 * aHi * ${(BEAM_H * 0.5).toFixed(3)};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        vUv = aUv; vPart = aPart; vLand = land; vHub = aHub; vHi = aHi;
        vRipple = clamp((uProgress - aTime.x - aTime.y * 0.7) / 0.06, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${GLOW_OUT}
      uniform float uTime, uPulse, uDim;
      varying vec2 vUv;
      varying float vPart, vLand, vRipple, vHub, vHi;
      void main() {
        vec3 sod = ${glslVec3(SRGB.sodium)};
        vec3 emb = ${glslVec3(SRGB.ember)};
        vec3 c;
        float boost = 1.0 + 0.9 * vHi;
        if (vPart < 0.5) {
          float d = length(vUv);
          if (d > 1.0) discard;
          float steady = exp(-pow((d - 0.28) / 0.035, 2.0)) * 0.55;
          float disc = exp(-d * d / 0.03) * 0.35;
          float rr = 0.3 + 0.7 * vRipple;
          float ripple = exp(-pow((d - rr) / 0.05, 2.0)) * (1.0 - vRipple) * step(0.001, vRipple) * 0.8;
          float ph = fract(uTime * (0.3 + 0.5 * vHi));
          float breathe = exp(-pow((d - (0.3 + 0.6 * ph)) / 0.04, 2.0)) * (1.0 - ph) * 0.35 * uPulse * (0.5 + vHi);
          c = (sod * (steady + ripple + breathe) * boost + emb * disc * boost) * vLand;
          c += sod * ripple * (1.0 - vLand);
        } else {
          float x = vUv.x;
          float core = exp(-x * x * 18.0);
          float soft = exp(-x * x * 3.0) * 0.35;
          float up = pow(1.0 - vUv.y, 1.6);
          c = mix(sod, vec3(1.0, 0.9, 0.78), core * 0.5) * (core + soft) * up * vLand * 0.75 * boost;
        }
        gl_FragColor = glowOut(c * uDim);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  glowBlending(material);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'netPins';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  /** 8 vertices... per pin: 4 ring + 8 beam. */
  const perPin = 12;
  const setHi = (i: number, v: number) => {
    (hi.array as Float32Array).fill(v, i * perPin, (i + 1) * perPin);
    hi.needsUpdate = true;
  };
  return { mesh, material, setHi };
}
