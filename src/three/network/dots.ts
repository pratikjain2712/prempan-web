/*
 * India as a field of dots: rasterise the outline with Path2D on an offscreen
 * canvas, sample a hex grid, keep the points inside. One THREE.Points.
 */
import * as THREE from 'three';
import { INDIA_H, INDIA_PATH, INDIA_W, SRGB, glslVec3, svgToWorld } from './space';

export interface DotField {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  count: number;
  /** A sparse subset of dot positions, for camera framing. */
  framing: THREE.Vector3[];
}

/** Raster resolution: pixels per SVG unit. */
const R = 3;

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function buildDots(spacing: number, hq: THREE.Vector3, worldDotSize: number): DotField {
  const cw = Math.ceil(INDIA_W * R);
  const ch = Math.ceil(INDIA_H * R);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(R, R);
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D(INDIA_PATH));
  const img = ctx.getImageData(0, 0, cw, ch).data;
  const inside = (sx: number, sy: number) => {
    const px = Math.round(sx * R);
    const py = Math.round(sy * R);
    if (px < 0 || py < 0 || px >= cw || py >= ch) return false;
    return img[(py * cw + px) * 4 + 3] > 127;
  };

  const pos: number[] = [];
  const rand: number[] = [];
  const coast: number[] = [];
  const dist: number[] = [];
  const framing: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  const rowH = spacing * Math.sqrt(3) * 0.5;
  // Directions for the "near the edge" test.
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  let row = 0;
  for (let sy = spacing * 0.5; sy < INDIA_H; sy += rowH, row++) {
    const off = row % 2 ? spacing * 0.5 : 0;
    for (let sx = off + spacing * 0.25; sx < INDIA_W; sx += spacing) {
      if (!inside(sx, sy)) continue;
      let out = 0;
      for (const r of [1.6, 3.2, 5.5]) for (const [dx, dy] of dirs) if (!inside(sx + dx * r, sy + dy * r)) out += r < 2 ? 1.6 : r < 4 ? 1 : 0.6;
      svgToWorld(sx, sy, v);
      pos.push(v.x, v.y, v.z);
      rand.push(hash(sx, sy));
      coast.push(Math.min(1, out / 7));
      dist.push(v.distanceTo(hq));
      if (pos.length % 150 === 0) framing.push(v.clone());
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 1));
  g.setAttribute('aCoast', new THREE.Float32BufferAttribute(coast, 1));
  g.setAttribute('aDist', new THREE.Float32BufferAttribute(dist, 1));
  g.computeBoundingSphere();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: worldDotSize },
      uHalfH: { value: 400 },
    },
    vertexShader: /* glsl */ `
      attribute float aRand;
      attribute float aCoast;
      attribute float aDist;
      uniform float uProgress, uTime, uSize, uHalfH;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = uSize * projectionMatrix[1][1] * uHalfH / -mv.z;
        gl_PointSize = max(px, 1.5);
        // Reveal ripples outward from the head office between progress 0 and 0.15.
        float th = 0.005 + min(aDist, 2.6) * 0.04 + aRand * 0.012;
        float appear = smoothstep(th, th + 0.03, uProgress);
        float warm = exp(-pow(aDist / 0.42, 2.0));
        float shimmer = 0.93 + 0.07 * sin(uTime * 0.5 + aRand * 37.0);
        vColor = mix(${glslVec3(SRGB.fog)}, ${glslVec3(SRGB.ember)}, warm * 0.85);
        float a = 0.3 + 0.2 * aRand + 0.35 * aCoast + 0.3 * warm;
        // Keep the energy of sub-pixel dots instead of letting them shimmer.
        a *= min(1.0, px / 1.5);
        vAlpha = a * shimmer * appear;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float m = smoothstep(1.0, 0.35, d);
        if (m * vAlpha < 0.003) discard;
        gl_FragColor = vec4(vColor, vAlpha * m);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 0;
  return { points, material, count: rand.length, framing };
}
