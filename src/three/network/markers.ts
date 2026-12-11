/*
 * City markers (head office, warehouses, service cities) in ONE Points draw,
 * plus a soft additive halo sprite on the head office (tiny generated texture).
 */
import * as THREE from 'three';
import type { CityKind } from '../../cities';
import { GLOW_OUT, SRGB, glowBlending } from './space';

export interface Marker {
  at: THREE.Vector3;
  kind: CityKind;
  /** Progress at which the city's arc lands (the marker brightens then). */
  arrive: number;
  /** Progress at which the dim marker first appears (follows the dot reveal). */
  show: number;
}

const LOOK: Record<CityKind, { size: number; color: readonly number[] }> = {
  hq: { size: 0.09, color: SRGB.sodium },
  warehouse: { size: 0.066, color: SRGB.sodium },
  service: { size: 0.05, color: SRGB.ember },
};

export function buildMarkers(markers: Marker[]) {
  const pos: number[] = [];
  const col: number[] = [];
  const size: number[] = [];
  const time: number[] = [];
  for (const m of markers) {
    const look = LOOK[m.kind];
    pos.push(m.at.x, m.at.y + 0.002, m.at.z);
    col.push(...look.color);
    size.push(look.size);
    time.push(m.show, m.arrive);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aTime', new THREE.Float32BufferAttribute(time, 2));
  g.setAttribute('aFocus', new THREE.Float32BufferAttribute(new Float32Array(markers.length).fill(1), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uProgress: { value: 0 }, uHalfH: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute vec2 aTime;
      attribute float aFocus;
      uniform float uProgress, uHalfH;
      varying vec3 vColor;
      varying float vShow, vLit, vFocus;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vShow = smoothstep(aTime.x, aTime.x + 0.04, uProgress);
        vLit = smoothstep(aTime.y - 0.01, aTime.y + 0.025, uProgress);
        // A small swell as the route lands, then settle.
        float pop = 1.0 + 0.45 * exp(-pow((uProgress - aTime.y - 0.02) / 0.025, 2.0));
        float px = aSize * projectionMatrix[1][1] * uHalfH / -mv.z;
        gl_PointSize = max(3.0, px * (0.75 + 0.25 * vLit) * pop);
        gl_PointSize *= mix(0.7, 1.0, aFocus);
        vColor = aColor;
        vFocus = aFocus;
      }`,
    fragmentShader: /* glsl */ `
      ${GLOW_OUT}
      varying vec3 vColor;
      varying float vShow, vLit, vFocus;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.3, 0.12, d);
        float glow = exp(-d * d * 9.0);
        float dim = 0.35 * core;
        float lit = core * 1.0 + glow * 0.55;
        vec3 c = mix(vColor, vec3(1.0, 0.92, 0.8), core * 0.45 * vLit);
        gl_FragColor = glowOut(c * mix(dim, lit, vLit) * vShow * mix(0.22, 1.0, vFocus));
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  glowBlending(material);
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return { points, material };
}

export function buildHalo(at: THREE.Vector3) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map,
    color: 0xff7a1a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.copy(at);
  sprite.position.y += 0.01;
  sprite.renderOrder = 1;
  return { sprite, material, map };
}
