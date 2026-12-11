/*
 * Map space for the network moment. The India outline (src/ui/indiaPath.ts,
 * DataMeet India, CC BY 4.0) lives in SVG units (~0.1 deg each); the map is
 * laid flat on the XZ plane, centred on the origin, north = -Z, east = +X.
 */
import * as THREE from 'three';
import { INDIA_W, INDIA_H, INDIA_PATH, project } from '../../ui/indiaPath';

/** World units per SVG unit (the map is ~2.7 x 3.0 world units). */
export const S = 0.01;

export function svgToWorld(sx: number, sy: number, out = new THREE.Vector3()) {
  return out.set((sx - INDIA_W / 2) * S, 0, (sy - INDIA_H / 2) * S);
}

export function lonLatToWorld(lon: number, lat: number, out = new THREE.Vector3()) {
  const [sx, sy] = project(lon, lat);
  return svgToWorld(sx, sy, out);
}

/** Brand colours as raw sRGB triplets (our ShaderMaterials write sRGB directly). */
export const SRGB = {
  fog: [0x9b / 255, 0xa8 / 255, 0xb8 / 255],
  sodium: [1, 0x7a / 255, 0x1a / 255],
  ember: [1, 0xb1 / 255, 0x5c / 255],
  paper: [0xf5 / 255, 0xf7 / 255, 0xfa / 255],
} as const;

export const glslVec3 = (c: readonly number[]) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`;

export { INDIA_W, INDIA_H, INDIA_PATH };

/**
 * Additive glow that also writes a sensible alpha. The page canvas is
 * transparent; plain AdditiveBlending would write alpha 1 under every sprite
 * quad and show dark squares over the page background. Shaders using this
 * output vec4(premultipliedGlow, max component).
 */
export function glowBlending(m: THREE.ShaderMaterial) {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}

/** GLSL: write an additive colour with alpha = its max channel. */
export const GLOW_OUT = `vec4 glowOut(vec3 c) { c = max(c, 0.0); return vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0)); }`;
