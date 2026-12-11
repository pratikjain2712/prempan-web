/**
 * PREMPAN roller shutter: ~46 ribbed, painted steel laths (75 mm pitch) with
 * a worn off-white stencil PREMPAN, bay number 07, rust runs and seams; a
 * heavy bottom rail with rubber seal and pull handles; side guide channels;
 * a hood box over the coil with end plates and bearing bosses; and a floor
 * hasp with a brass padlock.
 *
 * Opening is physical: the curtain runs up the guides and wraps onto the
 * coil inside the hood (vertex shader), so the visible curtain shortens and
 * its slats travel up into the hood; nothing slides through the housing.
 *
 * Size: 3.4 m wide x 3.42 m high (3.1 x 2.9 m clear opening). Origin: floor
 * at the centre of the opening, the wall face at z = 0, front is +z.
 * Draw calls: 5 (curtain, bottom rail, padlock, hasp, hood + guides).
 *
 * Named parts: curtain (slats + rail group), lock (hasp + padlock), hood.
 * Props: open 0..1 (rolled up), unlock 0..1 (padlock pops, hasp drops, the
 * curtain jolts up ~1 cm), light (shared NightLight uniforms; when omitted the
 * shutter lights itself with two default wall-packs).
 * Per frame: poseShutter(group, { open, unlock }).
 *
 * Materials are small custom shaders lit analytically (see shutterParts.ts),
 * so the bay looks the same whatever light rig the scene has.
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useAssetModel } from '../core/useAssetModel';
import { QUALITY } from '../core/quality';
import {
  CURTAIN_LEN,
  LIT_VERT,
  NIGHT_GLSL,
  OUT_GLSL,
  SHUTTER,
  SLATS,
  box,
  cylX,
  cylY,
  extrudeX,
  metalMaterial,
  nightLight,
  shutterLift,
  shutterTexture,
  tag,
  type NightLight,
} from './shutterParts';

export { SHUTTER, shutterLift, nightLight, type NightLight } from './shutterParts';

const HI = QUALITY === 'high';
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const { halfW, zc, rail, curtainHalfW, coil, hood } = SHUTTER;

/* ------------------------------------------------------------ curtain */

/** Lath profile: depth (m, +z out) at f = 0..1 up one lath. Curl bead, groove, then a convex face. */
function lathZ(f: number) {
  if (f < 0.1) return 0.0035 * Math.pow(Math.sin((Math.PI * f) / 0.1), 0.7);
  if (f < 0.19) return -0.0065 * Math.sin((Math.PI * (f - 0.1)) / 0.09);
  return 0.0105 * Math.pow(Math.sin((Math.PI * (f - 0.19)) / 0.81), 0.6);
}

/** Flat curtain in (x, s, depth) with lath normals; the vertex shader rolls it onto the coil. */
function curtainGeometry() {
  const rows = HI ? [0, 0.05, 0.1, 0.13, 0.16, 0.19, 0.3, 0.45, 0.6, 0.75, 0.9] : [0, 0.1, 0.145, 0.19, 0.4, 0.6, 0.8];
  const pitch = CURTAIN_LEN / SLATS;
  const x0 = -curtainHalfW;
  const x1 = curtainHalfW;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const push = (s: number, f: number) => {
    const e = 0.004;
    const dz = (lathZ(Math.min(1, f + e)) - lathZ(Math.max(0, f - e))) / ((Math.min(1, f + e) - Math.max(0, f - e)) * pitch);
    const z = lathZ(f);
    const l = Math.hypot(dz, 1);
    for (const x of [x0, x1]) {
      pos.push(x, s, z);
      nor.push(0, -dz / l, 1 / l);
      uv.push((x - x0) / (x1 - x0), s / CURTAIN_LEN);
    }
  };
  for (let i = 0; i < SLATS; i++) for (const f of rows) push(i * pitch + f * pitch, f);
  push(CURTAIN_LEN, 0);
  const n = pos.length / 6;
  for (let j = 0; j < n - 1; j++) {
    const a = j * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function curtainMaterial(light: NightLight, map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...light,
      uMap: { value: map },
      uBottom: { value: rail },
      uCoil: { value: new THREE.Vector3(SHUTTER.rc, coil.y, coil.z) },
      uZc: { value: zc },
    },
    vertexShader: /* glsl */ `
uniform float uBottom;
uniform vec3 uCoil; // radius, centre y, centre z
uniform float uZc;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
void main(){
  float s = position.y;
  float zp = position.z;
  float y = uBottom + s;
  vec3 p;
  vec3 n;
  if (y <= uCoil.y) {
    p = vec3(position.x, y, uZc + zp);
    n = normal;
  } else {
    // wrap onto the coil: the curtain meets it at the back, goes over the top
    float th = (y - uCoil.y) / uCoil.x;
    float r = uCoil.x - 0.012 * th / 6.2832 - zp;
    float sn = sin(th), cs = cos(th);
    p = vec3(position.x, uCoil.y + r * sn, uCoil.z - r * cs);
    n = vec3(0.0, normal.y * cs - normal.z * sn, normal.y * sn + normal.z * cs);
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader:
      NIGHT_GLSL +
      /* glsl */ `
uniform sampler2D uMap;
uniform float uBottom;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
void main(){
  vec3 P = vWP;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - P);
  vec3 alb = texture2D(uMap, vUv).rgb;
  // paint is semi-gloss where it is intact, matt where worn or lettered
  float lum = dot(alb, vec3(0.333));
  float gloss = 1.0 - smoothstep(0.35, 0.6, lum);
  vec3 lit = uAmb * 2.6 + lampLight(P, N, V, 2.2 * gloss, 16.0);
  // soft wrap of the wall-packs across the face (they sit just beyond its edges)
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    lit += uLampCol[i] * uLampI[i] * 0.06 * (0.6 + 0.4 * N.y) / (1.0 + 0.3 * dot(d, d));
  }
  // warm bleed from the opening just above the rail
  lit += uSpillCol * uSpillI * 0.04 * exp(-max(P.y - uOpenH, 0.0) * 5.0) * step(P.z, 0.2);
  vec3 c = alb * lit;
  gl_FragColor = vec4(fogged(c, length(P - cameraPosition)), 1.0);
  ${OUT_GLSL}
}`,
  });
}

/* ------------------------------------------------------------ rigid parts */

const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  return g;
};

const PAINT = '#2c333c';
const GALV = '#8f979f';
const BRASS: [number, number, number] = [0.55, 0.38, 0.12];

/** Bottom rail, rubber seal, pull handles and the staple the padlock hangs on. Local y = 0 is the rail bottom. */
function railGeometry() {
  const W = curtainHalfW * 2 - 0.01;
  const p: THREE.BufferGeometry[] = [];
  p.push(box(0, rail * 0.56, zc + 0.004, W, rail * 0.86, 0.024, PAINT));
  p.push(box(0, rail - 0.006, zc, W, 0.012, 0.034, '#56606c'));
  p.push(box(0, 0.017, zc + 0.01, W, 0.008, 0.062, '#232930'));
  p.push(box(0, 0.007, zc + 0.006, W, 0.014, 0.034, '#0c0d0f'));
  for (const x of [-0.78, 0.78]) {
    for (const dx of [-0.07, 0.07]) p.push(box(x + dx, 0.05, zc + 0.03, 0.012, 0.012, 0.03, GALV));
    p.push(cylX(x, 0.05, zc + 0.046, 0.0065, 0.16, GALV, HI ? 10 : 6));
  }
  // lock staple: plate and a horizontal loop sticking out
  p.push(box(0, 0.066, zc + 0.018, 0.07, 0.045, 0.006, '#39414b'));
  const loop = new THREE.TorusGeometry(0.013, 0.0032, 6, HI ? 12 : 6, Math.PI);
  loop.rotateX(Math.PI / 2);
  loop.scale(1, 1, 3.6);
  loop.translate(0, 0.07, zc + 0.021);
  p.push(tag(loop, GALV));
  return merge(p);
}

/** Padlock: origin where the shackle hangs on the staple loop. */
function padlockGeometry() {
  const p: THREE.BufferGeometry[] = [];
  const sh = new THREE.TorusGeometry(0.0105, 0.003, 6, HI ? 12 : 6, Math.PI);
  sh.translate(0, -0.004, 0);
  p.push(tag(sh, '#a6adb4'));
  for (const x of [-0.0105, 0.0105]) p.push(cylY(x, -0.011, 0, 0.003, 0.016, '#a6adb4', 6));
  p.push(box(0, -0.041, 0, 0.044, 0.046, 0.017, BRASS));
  p.push(box(0, -0.041, 0.0087, 0.036, 0.038, 0.001, [0.68, 0.5, 0.2]));
  p.push(box(0, -0.056, 0.0092, 0.004, 0.01, 0.001, '#0d0d0d'));
  return merge(p);
}

/** Hasp strap: origin at its hinge on the floor plate, standing up when locked. */
function haspGeometry() {
  const p: THREE.BufferGeometry[] = [];
  p.push(box(0, 0.052, 0, 0.042, 0.1, 0.005, '#3b434c'));
  p.push(box(0, 0.058, 0.0026, 0.012, 0.032, 0.001, '#0a0b0d'));
  p.push(cylX(0, 0, 0, 0.0065, 0.046, '#4a525c', 8));
  return merge(p);
}

/** Guides, hood box, end plates with bearings, lintel strip, floor hasp plate. */
function hoodGeometry() {
  const p: THREE.BufferGeometry[] = [];
  const gH = hood.bottom;
  const steel = '#3a424c';
  for (const s of [-1, 1]) {
    p.push(box(s * (halfW + 0.04), gH / 2, 0.004, 0.1, gH, 0.008, steel));
    p.push(box(s * (halfW + 0.087), gH / 2, (zc + 0.042) / 2, 0.007, gH, zc + 0.042, steel));
    p.push(box(s * (halfW + 0.04), gH / 2, zc + 0.039, 0.1, gH, 0.006, '#434c57'));
    p.push(box(s * (halfW - 0.006), gH / 2, zc + 0.03, 0.006, gH, 0.016, steel));
    // bell mouth at the top of the guide
    p.push(box(s * (halfW + 0.04), gH - 0.04, zc + 0.02, 0.11, 0.08, 0.075, '#2e353e'));
    // fixing bolts down the guide
    if (HI) for (let y = 0.3; y < gH - 0.2; y += 0.62) p.push(box(s * (halfW + 0.04), y, zc + 0.044, 0.018, 0.018, 0.006, '#5c6570'));
    // foot plate
    p.push(box(s * (halfW + 0.04), 0.004, 0.06, 0.14, 0.008, 0.13, '#2a3038'));
  }
  // hood box: one bent sheet, outward normals, seen from inside through the slot
  const yB = hood.bottom;
  const yT = hood.top;
  const zF = hood.front;
  const rb = 0.035;
  const rr = 0.17;
  const pts: [number, number][] = [
    [zc + 0.032, yB + 0.03],
    [zc + 0.032, yB],
  ];
  const arc = (cz: number, cy: number, r: number, a0: number, a1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cz + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  };
  arc(zF - rb, yB + rb, rb, -Math.PI / 2, 0, HI ? 4 : 2);
  arc(zF - rr, yT - rr, rr, 0, Math.PI / 2, HI ? 10 : 5);
  pts.push([0.0, yT]);
  const xh = curtainHalfW + 0.075;
  p.push(extrudeX(pts, -xh, xh, '#66707c'));
  // stiffening seam along the hood face
  p.push(box(0, yB + 0.18, zF + 0.002, xh * 2, 0.012, 0.006, '#4a525d'));
  p.push(box(0, yT - 0.06, zF - 0.06, xh * 2, 0.01, 0.01, '#7a8490'));
  // flashing on top
  p.push(box(0, yT + 0.008, zF / 2 - 0.01, xh * 2 + 0.06, 0.016, zF + 0.04, '#353c45'));
  // lintel strip behind the slot
  p.push(box(0, yB + 0.012, (zc - 0.01) / 2, curtainHalfW * 2 + 0.1, 0.024, zc - 0.01, '#20252c'));
  // end plates, bearing bosses, axle stubs and wall brackets
  for (const s of [-1, 1]) {
    const x = s * (xh + 0.004);
    p.push(box(x, (yB + yT) / 2, zF / 2, 0.008, yT - yB + 0.02, zF + 0.012, '#2c323a'));
    p.push(cylX(x + s * 0.02, coil.y, coil.z, 0.055, 0.032, '#262b32', HI ? 18 : 10));
    p.push(cylX(x + s * 0.05, coil.y, coil.z, 0.018, 0.04, '#7d868f', HI ? 10 : 6));
    p.push(box(x + s * 0.068, coil.y, coil.z, 0.012, 0.034, 0.034, '#59626c'));
    p.push(box(x + s * 0.012, coil.y, 0.025, 0.016, yT - yB - 0.1, 0.05, '#252b32'));
  }
  // floor hasp plate with anchor bolts
  p.push(box(0, 0.004, zc + 0.062, 0.1, 0.008, 0.06, '#2b3138'));
  for (const x of [-0.035, 0.035]) p.push(cylY(x, 0.009, zc + 0.075, 0.006, 0.004, '#5b636c', 6));
  return merge(p);
}

/* ------------------------------------------------------------ assembly */

type Built = {
  root: THREE.Group;
  light: NightLight;
  ownLight: boolean;
  set: (open: number, unlock: number) => void;
  dispose: () => void;
};

function buildShutter(shared: NightLight | undefined): Built {
  const light = shared ?? nightLight();
  const tex = shutterTexture(HI ? 1024 : 512, HI ? 8 : 2);
  const curtainGeo = curtainGeometry();
  const cMat = curtainMaterial(light, tex);
  const mMat = metalMaterial(light, { spec: 0.35, gloss: 14 });
  const hMat = metalMaterial(light, { spec: 0.3, gloss: 12, doubleSide: true });
  const bMat = metalMaterial(light, { spec: 1.4, gloss: 40 });
  const geos = [curtainGeo, railGeometry(), padlockGeometry(), haspGeometry(), hoodGeometry()];

  const root = new THREE.Group();
  root.name = 'shutterModel';

  const curtain = new THREE.Group();
  curtain.name = 'curtain';
  const slats = new THREE.Mesh(curtainGeo, cMat);
  slats.name = 'slats';
  slats.frustumCulled = false; // deformed on the GPU
  const railG = new THREE.Group();
  railG.name = 'rail';
  const railMesh = new THREE.Mesh(geos[1], mMat);
  railMesh.name = 'bottomRail';
  railG.add(railMesh);
  curtain.add(slats, railG);

  const lock = new THREE.Group();
  lock.name = 'lock';
  const padlock = new THREE.Mesh(geos[2], bMat);
  padlock.name = 'padlock';
  const hasp = new THREE.Mesh(geos[3], mMat);
  hasp.name = 'hasp';
  hasp.position.set(0, 0.012, zc + 0.054);
  lock.add(hasp, padlock);

  const hoodMesh = new THREE.Mesh(geos[4], hMat);
  hoodMesh.name = 'hood';
  root.add(curtain, lock, hoodMesh);

  const set = (open: number, unlock: number) => {
    const u = clamp01(unlock);
    const lift = shutterLift(open, u);
    cMat.uniforms.uBottom.value = lift + rail;
    railG.position.y = lift;
    // hasp: falls forward once the padlock is off, bounces once on the floor
    const fall = smooth(0.32, 0.56, u);
    const land = u > 0.56 ? Math.exp(-(u - 0.56) * 22) * Math.abs(Math.sin((u - 0.56) * 70)) * 0.12 : 0;
    hasp.rotation.x = 1.6 * fall * fall - land;
    // padlock: pops (drops on its shackle), then swings and settles hanging off the staple
    const pop = smooth(0.06, 0.18, u);
    const t = u - 0.18;
    const swing = t > 0 ? Math.exp(-t * 7) * Math.sin(t * 34) * 0.32 : 0;
    // the rail's jolt kicks it again
    const kick = (lift - shutterLift(0, 0.5)) * (1 - clamp01(open * 20)) * 9;
    padlock.position.set(0, lift + 0.07 - 0.007 * pop, zc + 0.066);
    padlock.rotation.set(0.12 * pop + kick * 0.5, 0, swing + 0.18 * pop + kick);
    if (!shared) {
      light.uOpenH.value = lift;
      const o = Math.sqrt(clamp01(open));
      light.uSpillI.value = (lift > 0.002 ? 0.6 : 0) + 7 * o;
    }
  };
  set(0, 0);

  return {
    root,
    light,
    ownLight: !shared,
    set,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of [cMat, mMat, hMat, bMat]) m.dispose();
      tex.dispose();
    },
  };
}

/** Pose a shutter (or a GLB with parts curtain / lock) for this frame. */
export function poseShutter(root: THREE.Object3D, pose: { open?: number; unlock?: number }) {
  const fn = root.userData.poseShutter as ((o: number, u: number) => void) | undefined;
  if (fn) return fn(pose.open ?? 0, pose.unlock ?? 0);
  // GLB fallback: lift the curtain part, turn the lock part
  const ud = root.userData as { __c?: THREE.Object3D | null; __l?: THREE.Object3D | null };
  if (ud.__c === undefined) ud.__c = root.getObjectByName('curtain') ?? null;
  if (ud.__l === undefined) ud.__l = root.getObjectByName('lock') ?? null;
  if (ud.__c) ud.__c.position.y = shutterLift(pose.open ?? 0, pose.unlock ?? 0);
  if (ud.__l) ud.__l.rotation.x = 1.6 * smooth(0.32, 0.56, pose.unlock ?? 0);
}

export type ShutterProps = JSX.IntrinsicElements['group'] & {
  /** 0 closed, 1 rolled up into the hood. */
  open?: number;
  /** 0 locked, 1 padlock off and hasp down (with a small jolt of the curtain). */
  unlock?: number;
  /** Shared lighting uniforms (the hero bay passes its own). */
  light?: NightLight;
};

const BuiltShutter = forwardRef<THREE.Group, ShutterProps>(function BuiltShutter({ open = 0, unlock = 0, light, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const model = useMemo(() => buildShutter(light), [light]);
  useEffect(() => () => model.dispose(), [model]);
  useLayoutEffect(() => {
    inner.current.userData.poseShutter = model.set;
    model.set(open, unlock);
  }, [model, open, unlock]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const Shutter = forwardRef<THREE.Group, ShutterProps>(function Shutter({ open, unlock, light, ...rest }, ref) {
  const glb = useAssetModel('shutter'); if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltShutter ref={ref} open={open} unlock={unlock} light={light} {...rest} />;
});

/** Shader sources for scenes that light other surfaces the same way. */
export { LIT_VERT, NIGHT_GLSL, OUT_GLSL };
