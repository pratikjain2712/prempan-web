/**
 * Business models: one small vignette ("island") per model, in the same
 * night world as the other scenes (wet concrete, sodium lamps, warm light
 * through an opening, haze). Choosing a model glides the camera to that
 * model's hero object:
 *
 *   0 B2B fulfilment        a large wrapped pallet of cartons in front of a
 *                           lit dock door; the forklift edges its forks in
 *   1 Ecommerce fulfilment  the signature carton on a conveyor, just out of
 *                           the scanner arch, its dispatch label to camera
 *   2 Quick commerce        a compact pick shelf of tote bins with one lit
 *                           location; a dispatch bench with the insulated
 *                           delivery bag and the picked tote
 *   3 C&F and distribution  stacked, wrapped pallets beside the PREMPAN
 *                           truck, its rear doors open on a lit trailer
 *
 * Renders inside a HeroObjectScene:
 *   <HeroObjectScene camera={MODELS_CAMERA} lighting="sodiumNight" drift={0}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <BusinessModelsScene model={active} phase={phase} />
 *   </HeroObjectScene>
 *
 * `phase` (a ref, read every frame) is the progress through the current
 * model's scroll band: the B2B hero pallet is loaded layer by layer, wrapped
 * and picked up by the forklift; the C&F pallet is loaded, wrapped and rides
 * the tail lift into the trailer (models/build.ts; exact in reverse). An
 * island being left holds its state while it fades.
 *
 * The page passes the selected model; a change starts a time-based glide
 * (models/transition.ts, about 1.25 s, eased): the incoming island is set
 * down beside the outgoing one, the camera glides across while the old one
 * sinks into the haze and the new one rises out of it. State lives in refs,
 * so quick clicks stay continuous. Reduced motion switches instantly and
 * holds still. Only the active island, and the outgoing one during a glide,
 * are drawn.
 *
 * Every shared object is mounted as it is and then merged into a few meshes
 * of the warehousing scene's night material (warehouse/bake.ts), lit by the
 * island's own night-light uniforms in the island's local frame
 * (models/light.ts): about 10-13 draw calls per island on desktop.
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { NIGHT_GLSL, OUT_GLSL } from '../objects/Shutter';
import { Forklift } from '../objects/Forklift';
import { Pallet, stretchFilmMaterial } from '../objects/Pallet';
import { PrempanTruck } from '../objects/PrempanTruck';
import { Conveyor, CONVEYOR } from '../objects/Conveyor';
import { BarcodeScanner, poseScanner } from '../objects/BarcodeScanner';
import { PickShelf, PickTote } from '../objects/PickShelf';
import { DeliveryBag } from '../objects/DeliveryBag';
import { createCartonInstances, CARTON } from '../objects/SignatureCarton';
import { bakeItems, describe, gather, type Item } from './warehouse/bake';
import { propMaterial } from './warehouse/shaders';
import { B2B, CNF, ECOM, ISLANDS, QCOM } from './models/layout';
import { fade, islandLight, localise, type IslandLight } from './models/light';
import { buildIslandSet, dispatchTableItems, type IslandSet } from './models/set';
import { AO_N } from './models/floor';
import { ModelDirector, MODELS_DEBUG } from './models/transition';
import { carryPose, LIFT, liftPlateItems, liftPostItems, palletSlots, placeCarton, rollItems, rollPosition, spiralUniforms, SPIRAL_GLSL, stages, type Slot } from './models/build';

export { MODELS_CAMERA } from './models/camera';

const N = ISLANDS.length;
const LOW = QUALITY === 'low';

/** Scale of the picked item (the signature carton, shrunk to a small pack). */
const PICK_ITEM = 0.36;
/** Ecommerce: where the hero carton starts (before the arch) and stops (downstream). */
const ECOM_RUN = { from: -1.25, to: 0.95 };
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);
const _m2 = new THREE.Matrix4();

/* ------------------------------------------------------------ cartons */

type Place = { x: number; y?: number; z: number; yaw: number };
function onPallet(p: Place, layers: number): THREE.Matrix4[] {
  const base = new THREE.Matrix4().compose(_v.set(p.x, p.y ?? 0, p.z), _q.setFromAxisAngle(_y, p.yaw), _s);
  return palletSlots(layers).map((s) => base.clone().multiply(_m.compose(_v.set(s.x, s.y, s.z), _q.setFromAxisAngle(_y, s.ry), _s.set(0.994, 1, 0.994))));
}

/**
 * The island's cartons in the night material: `full` cartons first (the
 * full rounded board), the rest as plain boxes; all with print, tape and
 * label. 5 draw calls (4 without boxes).
 */
function nightCartons(L: IslandLight, extra: Record<string, THREE.IUniform>, full: THREE.Matrix4[], plain: THREE.Matrix4[], bare = false) {
  const n = full.length + plain.length;
  const inst = createCartonInstances(Math.max(1, n), { plain: bare });
  const made: THREE.Material[] = [];
  inst.group.children.forEach((c) => {
    const m = c as THREE.InstancedMesh;
    const src = m.material as THREE.MeshStandardMaterial;
    const d = describe(src);
    const mat = localise(
      d.map
        ? propMaterial(L, extra, { map: d.map, tint: d.color, opacity: src.opacity, surf: d.surf }, {
            transparent: src.transparent,
            depthWrite: src.depthWrite,
            polygonOffset: src.polygonOffset,
            polygonOffsetFactor: src.polygonOffsetFactor,
            polygonOffsetUnits: src.polygonOffsetUnits,
            side: src.side,
          })
        : propMaterial(L, extra),
      L,
    );
    m.material = mat;
    m.castShadow = false;
    m.receiveShadow = false;
    made.push(mat);
  });
  const all = [...full, ...plain];
  all.forEach((m, i) => inst.set(i, m));
  inst.setCount(n);
  inst.commit();
  const boards = inst.group.getObjectByName('cartonBoards') as THREE.InstancedMesh;
  boards.count = full.length;
  boards.visible = full.length > 0;
  let box: THREE.InstancedMesh | null = null;
  let boxG: THREE.BufferGeometry | null = null;
  if (plain.length) {
    boxG = new THREE.BoxGeometry(CARTON.w, CARTON.h - 0.004, CARTON.d);
    boxG.translate(0, (CARTON.h - 0.004) / 2, 0);
    box = new THREE.InstancedMesh(boxG, boards.material as THREE.Material, plain.length);
    box.name = 'cartonBoxes';
    box.frustumCulled = false;
    plain.forEach((m, i) => box!.setMatrixAt(i, m));
    inst.group.add(box);
  }
  return {
    group: inst.group,
    /** Move carton i (full cartons first, then the plain ones; cheap; call commit after). */
    set: (i: number, m: THREE.Matrix4) => {
      inst.set(i, m);
      if (box && i >= full.length) box.setMatrixAt(i - full.length, m);
    },
    commit: () => {
      inst.commit();
      if (box) box.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      inst.dispose();
      box?.dispose();
      boxG?.dispose();
      made.forEach((m) => m.dispose());
    },
  };
}

/* ------------------------------------------------------------ stretch film */

/** Clear stretch film in the night light: faint, with sharp lamp glints. */
function filmMaterial(L: IslandLight, spiral?: ReturnType<typeof spiralUniforms>) {
  const tex = (stretchFilmMaterial() as THREE.MeshStandardMaterial).alphaMap;
  return localise(
    new THREE.ShaderMaterial({
      uniforms: { ...L, ...(spiral ?? spiralUniforms(1, false)), uMap: { value: tex } },
      vertexShader: /* glsl */ `
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vLoc;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  vLoc = position;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
      fragmentShader:
        NIGHT_GLSL +
        SPIRAL_GLSL +
        /* glsl */ `
uniform sampler2D uMap;
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vLoc;
void main(){
  vec3 sp = spiral(vLoc);
  if (sp.x < 0.5) discard;
  sp.z *= 1.0 - smoothstep(0.8, 1.0, uWrap);
  vec3 P = vWP;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 toC = cameraPosition - P;
  float dist = length(toC);
  vec3 V = toC / dist;
  float s = texture2D(uMap, vUv).g;
  vec3 lit = uAmb * 1.4 + lampLight(P, N, V, 0.0, 1.0) * 0.35 + spillLight(P, N) * 0.4;
  vec3 spc = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 d = uLampPos[i] - P;
    float dl = length(d);
    vec3 L = d / dl;
    vec3 H = normalize(L + V);
    float cone = smoothstep(-0.38, 0.75, dot(-L, uLampAxis));
    spc += uLampCol[i] * uLampI[i] * cone * pow(max(dot(N, H), 0.0), 70.0) * 3.0 / (1.0 + 0.16 * dl * dl);
  }
  float F = 0.04 + 0.96 * pow(1.0 - abs(dot(N, V)), 5.0);
  vec3 c = vec3(0.8, 0.86, 0.92) * lit * (0.5 + s + 0.15 * sp.z) + spc * (0.4 + s);
  // the fresh edge of the band catches the light as it climbs
  c += (lit * 1.6 + vec3(0.5, 0.42, 0.32)) * sp.y;
  float a = clamp(0.16 + 0.42 * s + 0.08 * sp.z + 0.5 * F + dot(spc, vec3(0.3)) + 0.5 * sp.y, 0.0, 0.94);
  gl_FragColor = vec4(fogged(c, dist), a);
  ${OUT_GLSL}
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    L,
  );
}

/* ------------------------------------------------------------ backdrop */

/**
 * The page's night behind everything, drawn first as one screen quad. The
 * view's background is transparent, and the additive lamp cones, glows and
 * dust write alpha; over this opaque night they add light, as in the other
 * scenes, instead of punching dark holes into the page.
 */
function backdrop() {
  const g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uNight: { value: new THREE.Color().setRGB(8 / 255, 13 / 255, 24 / 255, THREE.LinearSRGBColorSpace) } },
    vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uNight; void main(){ gl_FragColor = vec4(uNight, 1.0); }`,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.name = 'night';
  return { mesh, dispose: () => (g.dispose(), m.dispose()) };
}

/* ------------------------------------------------------------ helpers */

/** Smallest triangle kept per island (m²). */
const MIN_AREA = [5e-5, 2.5e-5, 1.5e-5, 5e-5];

/**
 * All untextured parts of an island go into ONE double-sided solid mesh
 * (rather than one front-sided and one double-sided): the prop shader turns
 * back faces' normals round, and closed shapes hide their own back faces
 * anyway. Saves a draw call per island.
 */
const BOTH = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
function oneSided(it: Item): Item {
  const d = describe(it.material);
  if (d.map || (it.material as THREE.MeshStandardMaterial).vertexColors) return it;
  return { ...it, material: BOTH, color: it.color ?? d.color, surf: it.surf ?? d.surf };
}

function hide(list: THREE.Object3D[]) {
  list.forEach((o) => (o.visible = false));
  return () => list.forEach((o) => (o.visible = true));
}

type Runtime = {
  L: IslandLight;
  extra: Record<string, THREE.IUniform>;
  set: IslandSet;
  cartons: ReturnType<typeof nightCartons>;
};

function buildRuntime(i: number, exposure: number): Runtime {
  const spec = ISLANDS[i];
  const L = islandLight(spec, exposure);
  const extra = { uYardPos: L.uYardPos, uYardCol: L.uYardCol, uBeacon: L.uBeacon };
  const set = buildIslandSet(i, spec, L);
  let full: THREE.Matrix4[] = [];
  let plain: THREE.Matrix4[] = [];
  if (i === 0) plain = [...onPallet(B2B.hero, B2B.hero.layers), ...onPallet(B2B.back, B2B.back.layers)];
  if (i === 1) {
    const at = (x: number, ry: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, CONVEYOR.top, ECOM.conveyor.z), new THREE.Quaternion().setFromAxisAngle(_y, ry), new THREE.Vector3(1, 1, 1));
    full = [at(ECOM.hero.x, 0), at(ECOM.queue.x, 0.02)];
  }
  // quick commerce: one small signature carton, the item picked from the lit location into the tote
  if (i === 2) full = [new THREE.Matrix4().makeScale(PICK_ITEM, PICK_ITEM, PICK_ITEM)];
  if (i === 3) plain = [...onPallet(CNF.hero, CNF.hero.layers), ...onPallet(CNF.stack, CNF.stack.layers), ...onPallet({ ...CNF.inside, yaw: 0 }, CNF.inside.layers)];
  // phones: pallet loads without tape and labels (2 draw calls fewer; too small to read there)
  const cartons = nightCartons(L, extra, full, plain, LOW && full.length === 0);
  return { L, extra, set, cartons };
}

/** Floor contact shading per island: [x, z, half x, half z, yaw, strength]. */
const AO: number[][][] = [
  [
    [B2B.hero.x, B2B.hero.z, 0.62, 0.52, 0, 0.75],
    [B2B.back.x, B2B.back.z, 0.62, 0.52, B2B.back.yaw, 0.7],
    [0, 0, 0, 0, 0, 0], // forklift (set per frame)
  ],
  [
    [ECOM.conveyor.x, ECOM.conveyor.z, ECOM.conveyor.length / 2, 0.42, 0, 0.55],
    [ECOM.scanner.x, ECOM.conveyor.z, 0.14, 0.62, 0, 0.5],
  ],
  [
    [QCOM.shelf.x, QCOM.shelf.z, 0.76, 0.27, QCOM.shelf.yaw, 0.65],
    [QCOM.bench.x, QCOM.bench.z, 0.66, 0.44, QCOM.bench.yaw, 0.55],
  ],
  [
    [CNF.truck.x, CNF.truck.z, 1.2, 3.7, 0, 0.7],
    [CNF.hero.x, CNF.hero.z, 0.62, 0.52, CNF.hero.yaw, 0.75],
    [CNF.stack.x, CNF.stack.z, 0.62, 0.52, CNF.stack.yaw, 0.7],
  ],
];

/* ------------------------------------------------------------ scene */

/** Pallets built with the band phase: the B2B hero and the C&F pallet loaded into the trailer. */
const BUILT = [
  { island: 0, which: 'b2b' as const, layers: B2B.hero.layers },
  { island: 3, which: 'cnf' as const, layers: CNF.hero.layers },
];
/** Inside the picked tote on the dispatch bench, island 2's frame. */
const TOTE_IN = (() => {
  const { x, z, yaw, top } = QCOM.bench;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return new THREE.Vector3(x + c * QCOM.tote.x + sn * QCOM.tote.z, top + 0.05, z - sn * QCOM.tote.x + c * QCOM.tote.z);
})();
const SLOTS = BUILT.map((b) => palletSlots(b.layers));
const B2B_FRAME = new THREE.Matrix4().compose(new THREE.Vector3(B2B.hero.x, 0, B2B.hero.z), new THREE.Quaternion().setFromAxisAngle(_y, B2B.hero.yaw), new THREE.Vector3(1, 1, 1));
const _carry = { pos: new THREE.Vector3(), yaw: 0, plate: 0 };
const _r = new THREE.Vector3();

export type BusinessModelsProps = {
  /** Selected model 0..3; a change glides the camera to that model's vignette. */
  model: number;
  /**
   * Progress through the current model's scroll band, 0..1, read every frame
   * (1 with reduced motion; default 1). B2B: cartons are set down layer by
   * layer (0.05-0.55), the stack is wrapped (0.55-0.85), the forklift edges
   * in (0.85-1). C&F: load (0.05-0.45), wrap (0.45-0.7), the pallet rides the
   * tail lift into the trailer (0.7-1). Ecommerce: the carton runs through
   * the scanner arch and on downstream. Quick commerce: the lit location
   * pulses, the item is picked (0.2-0.75) and set in the tote. Exact in reverse.
   */
  phase?: MutableRefObject<number>;
};

export default function BusinessModelsScene({ model, phase }: BusinessModelsProps) {
  const { reduced } = useScene();
  const gl = useThree((s) => s.gl);
  const exposure = gl.toneMappingExposure || 1;
  const rt = useMemo(() => Array.from({ length: N }, (_, i) => buildRuntime(i, exposure)), [exposure]);
  useEffect(
    () => () =>
      rt.forEach((r) => {
        r.set.dispose();
        r.cartons.dispose();
      }),
    [rt],
  );

  const night = useMemo(backdrop, []);
  useEffect(() => () => night.dispose(), [night]);

  const director = useMemo(() => new ModelDirector(model), []); // eslint-disable-line react-hooks/exhaustive-deps
  const modelRef = useRef(model);
  modelRef.current = model;

  const islands = useRef<THREE.Group[]>([]);
  const sources = useRef<THREE.Group[]>([]);
  const forklift = useRef<THREE.Group>(null!);
  const forkHold = useRef<THREE.Group>(null!);
  const scanner = useRef<THREE.Group>(null!);
  const shelf = useRef<THREE.Group>(null!);
  const heroB2B = useRef<THREE.Group>(null!);
  const carry = useRef<THREE.Group>(null!);
  const carrySrc = useRef<THREE.Group>(null!);
  const plate = useRef<THREE.Group>(null!);
  const rolls = useRef<THREE.Group[]>([]);
  const spiralMats = useRef<(THREE.ShaderMaterial | null)[]>([null, null]);
  const heroFilms = useRef<(THREE.Mesh | null)[]>([null, null]);
  const phaseRef = useRef<MutableRefObject<number> | undefined>(phase);
  phaseRef.current = phase;
  const shown = useRef<number[]>(Array.from({ length: N }, () => 1));
  const builtKey = useRef<string[]>(['', '']);
  const live = useRef<{ halo: THREE.Mesh | null; haloMat: THREE.MeshBasicMaterial | null; sprite: THREE.Object3D | null }>({ halo: null, haloMat: null, sprite: null });

  // fill in the floor's contact shading (static parts)
  useMemo(() => {
    rt.forEach((r, i) => {
      const ao = r.set.floor.uniforms.uAO.value as THREE.Vector4[];
      const ak = r.set.floor.uniforms.uAOk.value as THREE.Vector2[];
      AO[i].slice(0, AO_N).forEach((a, k) => {
        ao[k].set(a[0], a[1], a[2], a[3]);
        ak[k].set(a[4], a[5]);
      });
    });
  }, [rt]);

  // merge every island's shared objects into its night material once they have mounted
  useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const add = (parent: THREE.Object3D, meshes: THREE.Object3D[]) => {
      meshes.forEach((m) => parent.add(m));
      undo.push(() => meshes.forEach((m) => parent.remove(m)));
    };
    const bake = (items: Item[], r: Runtime, name: string) => {
      const b = bakeItems(items.map(oneSided), r.L, r.extra, name);
      b.meshes.forEach((m) => localise(m.material as THREE.ShaderMaterial, r.L));
      undo.push(b.dispose);
      return b.meshes;
    };
    rt.forEach((r, i) => {
      const island = islands.current[i];
      const src = sources.current[i];
      // the forklift moves: its own merged mesh in its own group
      const stopNames = new Set(['film', 'cartons', 'beam', 'pickHalo']);
      const fork = i === 0 ? forkHold.current : null;
      if (fork) {
        const g = gather(forklift.current, fork);
        g.items.forEach((it, k) => {
          if (g.sources[k]?.name === 'beacon') {
            it.surf = [0, 1, 0, 2];
            it.color = new THREE.Color('#FF7A1A').multiplyScalar(1.4);
          }
        });
        add(fork, bake(g.items, r, 'forklift'));
        undo.push(hide(g.sources));
      }
      const g = gather(src, island, (o) => stopNames.has(o.name) || (i === 0 && o === forklift.current) || (i === 3 && o === carry.current));
      g.items.forEach((it, k) => {
        const s = g.sources[k];
        // the lit pick location pulses with the beacon uniform
        if (s?.name === 'pickLens') {
          it.surf = [0, 1, 0, 2];
          it.color = new THREE.Color('#FF7A1A').multiplyScalar(1.25);
        }
        // shed detail too small to see from these framings (bevel corners, roller grooves, nuts)
        it.minArea = MIN_AREA[i];
      });
      const items: Item[] = [...r.set.items, ...g.items, ...(i === 2 ? dispatchTableItems(QCOM.bench) : []), ...(i === 3 ? liftPostItems() : [])];
      add(island, bake(items, r, `island${i}`));
      undo.push(hide(g.sources));
      // the pallet built with the phase: C&F's moves (its own merged mesh in the carry group, with the tail-lift plate)
      const b = BUILT.findIndex((x) => x.island === i);
      if (i === 3) {
        const c = gather(carrySrc.current, carry.current, (o) => stopNames.has(o.name));
        add(carry.current, bake(c.items.map((it) => ({ ...it, minArea: MIN_AREA[i] })), r, 'carry'));
        undo.push(hide(c.sources));
        add(plate.current, bake(liftPlateItems(), r, 'liftPlate'));
      }
      if (b >= 0) {
        add(rolls.current[b], bake(rollItems(), r, 'filmRoll'));
        // its stretch film climbs in a spiral band
        const heroSrc = i === 0 ? heroB2B.current : carrySrc.current;
        const space = i === 0 ? island : carry.current;
        const f = heroSrc.getObjectByName('film') as THREE.Mesh;
        space.updateWorldMatrix(true, true);
        f.updateWorldMatrix(true, false);
        const sm = filmMaterial(r.L, spiralUniforms(BUILT[b].layers, true));
        const m = new THREE.Mesh(f.geometry, sm);
        m.matrixAutoUpdate = false;
        m.matrix.multiplyMatrices(new THREE.Matrix4().copy(space.matrixWorld).invert(), f.matrixWorld);
        m.renderOrder = 3;
        m.name = 'filmBuild';
        add(space, [m]);
        undo.push(hide([f]), () => sm.dispose());
        spiralMats.current[b] = sm;
        heroFilms.current[b] = m;
        builtKey.current[b] = '';
      }
      // stretch film: the other pallets' own film geometry in the night film material
      const films: THREE.Mesh[] = [];
      src.traverse((o) => {
        if (o.name === 'film' && (o as THREE.Mesh).isMesh && !(i === 0 && o.parent?.parent === heroB2B.current) && !(i === 3 && o.parent?.parent === carrySrc.current?.children[0])) films.push(o as THREE.Mesh);
        if (o.name === 'cartons') undo.push(hide([o]));
      });
      if (i === 3) carrySrc.current.traverse((o) => o.name === 'cartons' && undo.push(hide([o])));
      if (films.length) {
        island.updateWorldMatrix(true, true);
        const inv = new THREE.Matrix4().copy(island.matrixWorld).invert();
        const fm = filmMaterial(r.L);
        const made = films.map((f) => {
          const m = new THREE.Mesh(f.geometry, fm);
          m.matrixAutoUpdate = false;
          m.matrix.multiplyMatrices(inv, f.matrixWorld);
          m.renderOrder = 3;
          m.name = 'filmNight';
          return m;
        });
        add(island, made);
        undo.push(hide(films), () => fm.dispose());
      }
    });
    // live (unbaked) parts: the scanner's curtain and status halo, the pick halo
    const halo = shelf.current?.getObjectByName('pickHalo') as THREE.Mesh | undefined;
    live.current = {
      halo: halo ?? null,
      haloMat: (halo?.material as THREE.MeshBasicMaterial) ?? null,
      sprite: scanner.current?.getObjectByName('statusHalo') ?? null,
    };
    return () => undo.reverse().forEach((u) => u());
  }, [rt]);

  const arrive = useRef<number[]>(Array.from({ length: N }, () => 1));
  /** The lit pick location in island 2's frame, read once the shelf has mounted. */
  const pickFrom = useRef<THREE.Vector3 | null>(null);

  useFrame((state, dt) => {
    if (state.scene.fog) state.scene.fog = null;
    const aspect = state.size.width / Math.max(1, state.size.height);
    if (modelRef.current !== director.goal) director.go(modelRef.current, reduced);
    const fk = MODELS_DEBUG.forceK;
    if (typeof fk === 'number' && director.from >= 0) director.k = Math.max(0, Math.min(0.999, fk - 1 / 1e6));
    const pose = director.step(typeof fk === 'number' && director.from >= 0 ? 0 : dt, aspect, reduced);
    const t = reduced ? 0 : state.clock.elapsedTime;

    // camera (with a very small idle drift)
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.copy(pose.position);
    if (!reduced) {
      cam.position.x += Math.sin(t * 0.21) * 0.035;
      cam.position.y += Math.sin(t * 0.17 + 1) * 0.02;
    }
    cam.lookAt(pose.target);
    if (Math.abs(cam.fov - pose.fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
      cam.fov = pose.fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    const px = (gl.getPixelRatio() * state.size.height) / 18;
    for (let i = 0; i < N; i++) {
      const g = islands.current[i];
      if (!g) continue;
      const w = director.weight[i];
      const on = w > 0.002;
      g.visible = on;
      if (!on) continue;
      const r = rt[i];
      const o = director.origin[i];
      g.position.copy(o);
      r.L.uOrigin.value.copy(o);
      r.L.uCamLocal.value.copy(cam.position).sub(o);
      fade(r.L, ISLANDS[i], w);
      r.set.update(w, t, px, i === director.goal);
      // arrival moves run while an island is the goal; reduced motion holds the end pose
      if (i === director.goal) arrive.current[i] = reduced ? 1 : smooth((director.since - 0.15) / 1.9);
      const a = arrive.current[i];

      // the band phase as shown on this island: the goal follows the page (lightly
      // damped; set at once when it comes out of the haze); an island being left holds still
      if (i === director.goal) {
        const target = clamp01(phaseRef.current ? phaseRef.current.current : 1);
        const was = shown.current[i];
        shown.current[i] = reduced || w < 0.02 ? target : was + (target - was) * (1 - Math.exp(-Math.min(dt, 0.1) * 9));
        if (Math.abs(shown.current[i] - target) < 1e-4) shown.current[i] = target;
      }
      const ph = shown.current[i];
      const b = BUILT.findIndex((x) => x.island === i);
      let last = a;
      if (b >= 0) {
        const st = stages(BUILT[b].which, ph);
        if (phaseRef.current) last = st.last;
        const frame = _m2;
        if (b === 1) {
          // loaded into the trailer over the last stage: onto the tail lift, up, and in
          carryPose(st.last, CNF.hero, CNF.loaded.z, _carry);
          carry.current.position.copy(_carry.pos);
          carry.current.rotation.y = _carry.yaw;
          plate.current.position.set(0, _carry.plate, LIFT.z);
          carry.current.updateMatrix();
          frame.copy(carry.current.matrix);
          const ao = r.set.floor.uniforms.uAO.value as THREE.Vector4[];
          const ak = r.set.floor.uniforms.uAOk.value as THREE.Vector2[];
          ao[1].set(_carry.pos.x, _carry.pos.z, 0.62, 0.52);
          ak[1].set(_carry.yaw, 0.75 * (1 - smooth(_carry.pos.y / 0.4)) * smooth(st.load * 8 + 0.4));
        } else frame.copy(B2B_FRAME);
        const key = `${ph.toFixed(5)}`;
        if (key !== builtKey.current[b]) {
          builtKey.current[b] = key;
          const sl = SLOTS[b];
          sl.forEach((slot: Slot, k: number) => r.cartons.set(k, placeCarton(_m, frame, slot, k, sl.length, st.load)));
          r.cartons.commit();
          const sm = spiralMats.current[b];
          if (sm) sm.uniforms.uWrap.value = st.wrap;
          const film = heroFilms.current[b];
          if (film) film.visible = st.wrap > 1e-4;
          const roll = rolls.current[b];
          if (roll) {
            const on = st.wrap > 1e-4 && st.wrap < 0.9999;
            roll.visible = on;
            if (on) {
              rollPosition(BUILT[b].layers, st.wrap, _r);
              roll.position.copy(_r);
              const g = smooth(st.wrap / 0.03) * smooth((1 - st.wrap) / 0.03);
              roll.scale.setScalar(Math.max(1e-3, g));
            }
          }
        }
      }

      if (i === 0) {
        // forklift edges its forks in under the finished pallet; beacon blinks
        const f = forkHold.current;
        const back = (1 - last) * B2B.fork.approach;
        f.position.set(B2B.fork.x - Math.sin(B2B.fork.yaw) * back, 0, B2B.fork.z - Math.cos(B2B.fork.yaw) * back);
        f.rotation.y = B2B.fork.yaw;
        r.L.uBeacon.value = reduced ? 0.8 : 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.5), 3);
        const ao = r.set.floor.uniforms.uAO.value as THREE.Vector4[];
        const ak = r.set.floor.uniforms.uAOk.value as THREE.Vector2[];
        ao[2].set(f.position.x - 0.35, f.position.z, 1.05, 0.55);
        ak[2].set(0, 0.6);
      } else if (i === 1) {
        // the carton runs down the conveyor with the page: through the arch, read, and on downstream
        const run = phaseRef.current ? ph : a;
        const x = phaseRef.current ? ECOM_RUN.from + (ECOM_RUN.to - ECOM_RUN.from) * smooth(run) : ECOM.hero.from + (ECOM.hero.x - ECOM.hero.from) * a;
        r.cartons.set(0, _m.compose(_v.set(x, CONVEYOR.top, ECOM.conveyor.z), _q.identity(), _s.set(1, 1, 1)));
        r.cartons.commit();
        const under = clamp01(1 - Math.abs(x - ECOM.scanner.x) / 0.5);
        const idle = reduced ? 0.75 : 0.55 + 0.35 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2), 2);
        const scan = phaseRef.current ? 0.25 + 0.75 * smooth(under) : idle;
        const read = phaseRef.current ? x > ECOM.scanner.x + 0.25 : false;
        poseScanner(scanner.current, { scanning: scan * w, done: read, sweep: reduced ? 0 : Math.sin(t * 1.1) * 0.5 * under });
        const sp = live.current.sprite;
        if (sp) sp.visible = w > 0.6;
      } else if (i === 2) {
        // the lit location pulses, the item is lifted out, carried in an arc and set in the tote
        const run = phaseRef.current ? ph : 1;
        const g2 = islands.current[2];
        if (!pickFrom.current && shelf.current && g2) {
          const h = shelf.current.getObjectByName('pickHalo');
          if (h) {
            g2.updateWorldMatrix(true, true);
            pickFrom.current = g2.worldToLocal(h.getWorldPosition(new THREE.Vector3()));
          }
        }
        const from = pickFrom.current;
        const lift = smooth(clamp01((run - 0.2) / 0.55));
        const sc = PICK_ITEM * Math.max(1e-3, smooth(clamp01((run - 0.05) / 0.15)));
        if (from) {
          _v.lerpVectors(from, TOTE_IN, lift);
          _v.y += Math.sin(Math.PI * lift) * 0.32;
        } else _v.copy(TOTE_IN);
        _q.setFromAxisAngle(_y, QCOM.bench.yaw * lift);
        r.cartons.set(0, _m.compose(_v, _q, _s.set(sc, sc, sc)));
        r.cartons.commit();
        const beat = reduced ? 0.85 : 0.6 + 0.4 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6), 2);
        const pulse = beat * (1 - 0.7 * smooth(clamp01((run - 0.7) / 0.25)));
        r.L.uBeacon.value = pulse;
        if (live.current.haloMat) live.current.haloMat.opacity = 0.4 * pulse * w * w;
      }
    }
  });

  const setIsland = (i: number) => (g: THREE.Group | null) => {
    if (g) islands.current[i] = g;
  };
  const setSources = (i: number) => (g: THREE.Group | null) => {
    if (g) sources.current[i] = g;
  };
  const setRoll = (i: number) => (g: THREE.Group | null) => {
    if (g) rolls.current[i] = g;
  };

  return (
    <group name="businessModels">
      <primitive object={night.mesh} />
      {/* 0 B2B fulfilment */}
      <group ref={setIsland(0)} name="island-b2b">
        <primitive object={rt[0].set.root} />
        <primitive object={rt[0].cartons.group} />
        <group ref={forkHold} name="forkHold" />
        <group position={[B2B.hero.x, 0, B2B.hero.z]} rotation-y={B2B.hero.yaw}>
          <group ref={setRoll(0)} name="filmRoll" visible={false} />
        </group>
        <group ref={setSources(0)}>
          <Pallet ref={heroB2B} position={[B2B.hero.x, 0, B2B.hero.z]} rotation-y={B2B.hero.yaw} layers={B2B.hero.layers} wrapped={1} />
          <Pallet position={[B2B.back.x, 0, B2B.back.z]} rotation-y={B2B.back.yaw} layers={B2B.back.layers} wrapped={1} />
          <Forklift ref={forklift} lift={0.02} tilt={0} beacon={1} />
        </group>
      </group>
      {/* 1 Ecommerce fulfilment */}
      <group ref={setIsland(1)} name="island-ecom">
        <primitive object={rt[1].set.root} />
        <primitive object={rt[1].cartons.group} />
        <group ref={setSources(1)}>
          <Conveyor length={ECOM.conveyor.length} position={[ECOM.conveyor.x, 0, ECOM.conveyor.z]} glow />
          <BarcodeScanner ref={scanner} position={[ECOM.scanner.x, 0, ECOM.conveyor.z]} rotation-y={Math.PI / 2} scanning={0.8} />
        </group>
      </group>
      {/* 2 Quick commerce */}
      <group ref={setIsland(2)} name="island-qcom">
        <primitive object={rt[2].set.root} />
        <primitive object={rt[2].cartons.group} />
        <group ref={setSources(2)}>
          <PickShelf ref={shelf} position={[QCOM.shelf.x, 0, QCOM.shelf.z]} rotation-y={QCOM.shelf.yaw} highlight={QCOM.shelf.highlight} />
          <group position={[QCOM.bench.x, 0, QCOM.bench.z]} rotation-y={QCOM.bench.yaw}>
            <DeliveryBag position={[QCOM.bag.x, QCOM.bench.top, QCOM.bag.z]} rotation-y={QCOM.bag.yaw} open={0} />
            <PickTote position={[QCOM.tote.x, QCOM.bench.top, QCOM.tote.z]} rotation-y={QCOM.tote.yaw} />
          </group>
        </group>
      </group>
      {/* 3 C&F and distribution */}
      <group ref={setIsland(3)} name="island-cnf">
        <primitive object={rt[3].set.root} />
        <primitive object={rt[3].cartons.group} />
        <group ref={plate} name="liftPlate" position={[0, LIFT.t, LIFT.z]} />
        <group ref={carry} name="carry">
          <group ref={setRoll(1)} name="filmRoll" visible={false} />
          <group ref={carrySrc}>
            <Pallet layers={CNF.hero.layers} wrapped={1} />
          </group>
        </group>
        <group ref={setSources(3)}>
          <PrempanTruck position={[CNF.truck.x, 0, CNF.truck.z]} rotation-y={CNF.truck.yaw} doors={1} lights={0.55} />
          <Pallet position={[CNF.stack.x, 0, CNF.stack.z]} rotation-y={CNF.stack.yaw} layers={CNF.stack.layers} wrapped={1} />
          <Pallet position={[CNF.inside.x, CNF.inside.y, CNF.inside.z]} layers={CNF.inside.layers} wrapped={0} />
        </group>
      </group>
    </group>
  );
}
