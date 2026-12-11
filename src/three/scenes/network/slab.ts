/*
 * The raised map: India extruded as one thin slab from the DataMeet outline
 * (src/ui/indiaPath.ts, CC BY 4.0, unchanged: every subpath, islands
 * included, no simplification), in map-local units with its top at y = 0.
 * One mesh, one material, ~9k triangles:
 *
 *   top    dark navy satin, a broad soft sheen from a low key light, a warm
 *          pool around the hub that grows for the closing frame
 *   walls  a soft orange-lit rim, brightest at the top edge, falling to
 *          navy at the floor, plus the key light grazing the walls facing it
 *
 * Plus the outline as one LineSegments draw: a faint warm hairline along the
 * top edge so the coast reads at every angle.
 */
import * as THREE from 'three';
import { BRAND } from '../../core/palette';
import { INDIA_H, INDIA_PATH, INDIA_W } from '../../../ui/indiaPath';
import { SLAB_LOCAL } from './layout';

const S = 0.01;

const srgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** The outline's subpaths as arrays of map-local (x, z) points. */
function outline(): [number, number][][] {
  const out: [number, number][][] = [];
  for (const sub of INDIA_PATH.split('M').slice(1)) {
    const nums = sub.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    const pts: [number, number][] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push([(+nums[i] - INDIA_W / 2) * S, (+nums[i + 1] - INDIA_H / 2) * S]);
    if (pts.length >= 3) out.push(pts);
  }
  return out;
}

export function buildSlab(hub: THREE.Vector3) {
  const polys = outline();
  // Shapes in (x, -z) so that after rotating the extrusion up, plan z is world z.
  const shapes = polys.map((pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(shapes, { depth: SLAB_LOCAL, bevelEnabled: false, curveSegments: 1, steps: 1 });
  g.rotateX(-Math.PI / 2);
  // extrusion now runs y 0..SLAB_LOCAL; put the top at y = 0
  g.translate(0, -SLAB_LOCAL, 0);
  g.deleteAttribute('uv');
  g.computeBoundingSphere();

  const m = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: srgb(BRAND.night) },
      uSteel: { value: srgb(BRAND.steel) },
      uSodium: { value: srgb(BRAND.sodium) },
      uEmber: { value: srgb(BRAND.ember) },
      uKey: { value: new THREE.Vector3(-0.55, 0.42, 0.72).normalize() },
      uHub: { value: new THREE.Vector2(hub.x, hub.z) },
      uH: { value: SLAB_LOCAL },
      uOpacity: { value: 0 },
      uRim: { value: 0 },
      uWarm: { value: 0 },
      uDim: { value: 1 },
      uHi: { value: 0 },
    },
    vertexShader: /* glsl */ `
varying vec3 vW;
varying vec3 vN;
varying vec3 vL;
void main(){
  vL = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uNight, uSteel, uSodium, uEmber, uKey;
uniform vec2 uHub;
uniform float uH, uOpacity, uRim, uWarm, uDim, uHi;
varying vec3 vW;
varying vec3 vN;
varying vec3 vL;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uKey);
  float top = smoothstep(0.6, 0.9, N.y);
  float hubD = length(vL.xz - uHub);
  // top: dark navy satin with a broad soft sheen from the low key light
  vec3 H = normalize(L + V);
  float sheen = pow(max(dot(N, H), 0.0), 18.0);
  float spread = 0.55 + 0.45 * smoothstep(1.9, 0.0, length(vL.xz - vec2(-0.25, 0.1)));
  vec3 topC = mix(uNight, uSteel, 0.9) * (0.9 + 0.35 * spread) + vec3(0.55, 0.62, 0.74) * sheen * 0.05;
  topC += uSodium * (0.035 + 0.10 * uWarm + 0.05 * uHi) * exp(-hubD * hubD / (0.08 + 0.10 * uWarm));
  topC += uEmber * 0.05 * uWarm * exp(-hubD * hubD / 0.6);
  // walls: orange-lit rim at the top edge, falling to navy; the key light grazes the walls facing it
  float e = clamp(1.0 + vL.y / uH, 0.0, 1.0);
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  float face = max(dot(N, L), 0.0);
  vec3 wallC = mix(uNight * 0.8, uSteel * 1.25, face * 0.8);
  wallC += uSodium * uRim * (0.10 + 0.55 * pow(e, 3.0)) * (0.55 + 0.45 * fres);
  wallC += uEmber * uRim * 0.25 * pow(e, 12.0);
  wallC += uSodium * 0.12 * uWarm * exp(-hubD * hubD / 0.5) * e;
  vec3 c = mix(wallC, topC, top) * uDim;
  gl_FragColor = vec4(c, uOpacity);
}`,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'netSlab';
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;

  // top-edge hairline: every outline segment, one draw
  const lp: number[] = [];
  for (const pts of polys) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      lp.push(a[0], 0.0004, a[1], b[0], 0.0004, b[1]);
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lm = new THREE.LineBasicMaterial({ color: new THREE.Color(BRAND.ember), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const edge = new THREE.LineSegments(lg, lm);
  edge.name = 'netEdge';
  edge.renderOrder = -4;
  edge.frustumCulled = false;

  return {
    mesh,
    material: m,
    edge,
    edgeMaterial: lm,
    dispose() {
      g.dispose();
      m.dispose();
      lg.dispose();
      lm.dispose();
    },
  };
}
