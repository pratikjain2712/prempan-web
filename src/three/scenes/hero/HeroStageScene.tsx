/**
 * Hero scene (v5): a wide establishing shot of a working godown at night.
 *
 *   foreground  a roller conveyor across the front with a steady line of
 *               PREMPAN cartons riding along it; on a short spur toward the
 *               camera, the signature carton
 *   middle      selective racking with loaded pallets on both sides of the
 *               main aisle; a forklift carrying a pallet crosses the aisle
 *   background  the lit loading dock at the end of the aisle, the PREMPAN
 *               truck backed in with its doors open and a load inside
 *
 * Same night world as the warehousing scene (sodium high-bays, warm light
 * through the dock door, cool ambient, haze): the shared objects are mounted
 * as they are and merged into a few meshes of the warehousing night material
 * (warehouse/bake.ts); cartons are one instanced set. Every material here is
 * compiled for four lamps (godown.ts withLamps).
 *
 * Renders inside a HeroObjectScene (range 'pin'); the camera is placed here
 * every frame from scroll progress (stage.ts keys, landscape and portrait
 * blended by aspect; on wide views a view offset keeps the subject right of
 * the headline). The carton line and the forklift run on the clock in slow
 * loops; under reduced motion everything holds one still frame.
 *
 * Budget (measured with renderer.info): desktop 18 draw calls, ~63k
 * triangles (set 7, static bake 4, forklift 2, cartons 5); phones 16 draw
 * calls, ~31k triangles (no haze or spill, one rack run a side, a shorter
 * conveyor, coarser slimming). Detail too small to read from here is
 * dropped while baking (godown.ts slim); conveyor rollers away from the
 * signature carton are plain cylinders.
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../../core/SceneContext';
import { QUALITY } from '../../core/quality';
import { BRAND } from '../../core/palette';
import { nightLight } from '../../objects/Shutter';
import { preToneMapped, SHUTTER } from '../../objects/shutterParts';
import { Conveyor, CONVEYOR } from '../../objects/Conveyor';
import { createCartonInstances, CARTON } from '../../objects/SignatureCarton';
import { Pallet, PALLET } from '../../objects/Pallet';
import { Forklift, poseForklift } from '../../objects/Forklift';
import { StorageRackSegment, rackLevels } from '../../objects/StorageRackSegment';
import { PrempanTruck, poseTruck } from '../../objects/PrempanTruck';
import { loaderReady } from '../intro';
import { coneMaterial, glowMaterial, hazeMaterial, spillGlowMaterial, wallMaterial } from './shaders';
import { spillGeometry } from './geometry';
import { propMaterial, yardMaterial, type WarehouseLight } from '../warehouse/shaders';
import { hazeGeometry, yardGeometry } from '../warehouse/geometry';
import { bakeItems, describe, gather, type Item } from '../warehouse/bake';
import { spline } from '../warehouse/timeline';
import {
  AO_N,
  DOOR,
  LAMPS,
  LAMP_AXIS,
  YARD_LAMP,
  YARD_Y,
  coneGeometry,
  dockItems,
  farRoller,
  floorGeometry,
  floorMaterial,
  glowGeometry,
  lampItems,
  slim,
  wallGeometry,
  withLamps,
} from './godown';
import { GODOWN, LAND, PORT, SHIFT } from './stage';

const LOW = QUALITY === 'low';
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);

/* ------------------------------------------------------------ layout */

const G = GODOWN;
/** Rack bays: [x, z, yaw] (left runs face +x, right runs face -x). Phones: one run a side, one bay fewer. */
const BAYS: [number, number, number][] = [];
for (const s of [-1, 1])
  for (const z of [...G.far, ...G.near]) {
    if (LOW && z === G.far[1]) continue;
    BAYS.push([s * G.rackX, z, (-s * Math.PI) / 2]);
    // desktop: a second run each side, beyond a narrow aisle, so the floor reads as a big godown
    if (!LOW) BAYS.push([s * G.outerX, z, (-s * Math.PI) / 2]);
  }
const LEVELS = 3;
/** Main conveyor ends (phones frame a narrower view). */
const CONV_X: [number, number] = LOW ? [-6.5, 6.5] : G.conveyorX;
const LINE_SPACING = 1.15;
const LINE_SPEED = 0.42; // m/s
const LINE_X0 = CONV_X[0] + 0.4;
const LINE_SPAN = Math.floor((CONV_X[1] - CONV_X[0] - 0.8) / LINE_SPACING) * LINE_SPACING;
const LINE_N = Math.round(LINE_SPAN / LINE_SPACING);
/** Forklift loop: crosses from one side to the other, waits out of sight, crosses back. */
const FORK = { period: 15, cross: 11, x0: -11.5, x1: 11.5, slow: 0.55, lift: 0.08, tilt: 0.5 };
/** Pallets staged on the dock floor, and one inside the truck: [x, z, yaw]. */
const STAGED: [number, number, number][] = [
  [-0.75, 1.75, 0.04],
  [0.85, 2.9, -0.06],
];
/** Truck: backed to the door at a slight angle, so its side and cab show through the opening. */
const TRUCK = { x: G.truckX, z: G.truckZ, yaw: Math.PI - G.truckAngle };
/** The pallet inside the container (truck space: container floor, near the open rear). */
const TRUCK_LOAD = new THREE.Matrix4()
  .compose(new THREE.Vector3(TRUCK.x, YARD_Y, TRUCK.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), TRUCK.yaw), new THREE.Vector3(1, 1, 1))
  .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 1.12, -2.6));

/** Five-per-layer interlocked load (as Pallet.tsx stacks it): local [x, y, z, yaw]. */
function palletLoad(layers: number) {
  const out: [number, number, number, number][] = [];
  for (let l = 0; l < layers; l++) {
    const flip = l % 2 ? -1 : 1;
    const y = PALLET.h + l * CARTON.h;
    for (const x of [-0.4, 0, 0.4]) out.push([x, y, -0.2 * flip, (Math.PI / 2) * flip]);
    for (const x of [-0.3, 0.3]) out.push([x, y, 0.3 * flip, flip > 0 ? 0 : Math.PI]);
  }
  return out;
}
const LOAD2 = palletLoad(2);

/** Which rack slots carry a loaded pallet (fixed pattern, mostly full). */
function rackSlots() {
  const ys = rackLevels(LEVELS);
  const out: { m: THREE.Matrix4; layers: number }[] = [];
  let k = 0;
  for (const [x, z, yaw] of BAYS) {
    const bay = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
    for (let l = 0; l < LEVELS; l++)
      for (const px of [-0.62, 0.62]) {
        k++;
        // a few gaps, so the racks read as working stock rather than a wall
        if ((k * 7) % 11 === 3 || (k * 5) % 13 === 6) continue;
        const m = bay.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(px, ys[l], 0));
        out.push({ m, layers: l === LEVELS - 1 ? 2 : (k % 3 === 0 ? 1 : 2) });
      }
  }
  return out;
}

/* ------------------------------------------------------------ the set */

function buildSet(exposure: number) {
  const L = nightLight() as WarehouseLight;
  L.uLampPos.value = LAMPS.map((l) => new THREE.Vector3(...l.pos));
  L.uLampI.value = LAMPS.map((l) => l.i);
  L.uLampCol.value = LAMPS.map((l) => new THREE.Color(l.col));
  L.uLampAxis.value.set(...LAMP_AXIS).normalize();
  L.uHalfW.value = DOOR.halfW;
  L.uDoorH.value = DOOR.h;
  L.uOpenH.value = DOOR.h;
  L.uSpillI.value = 2.2;
  L.uSpillRefl.value = 0.9;
  L.uAmb.value.set('#22324a');
  L.uFogDen.value = 0.026;
  L.uFogCol.value.copy(preToneMapped(BRAND.night, exposure));
  L.uYardPos = { value: new THREE.Vector3(...YARD_LAMP) };
  L.uYardCol = { value: new THREE.Color('#ff9a3c').multiplyScalar(4.2) };
  L.uBeacon = { value: 1 };

  const root = new THREE.Group();
  root.name = 'godownSet';
  const owned: { dispose(): void }[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, name = '') => {
    const o = new THREE.Mesh(g, m);
    o.renderOrder = order;
    o.name = name;
    owned.push(g, m);
    root.add(o);
    return o;
  };
  mesh(wallGeometry(), wallMaterial(L, LOW), 0, 'wall');
  const floor = floorMaterial(L);
  mesh(floorGeometry(), floor, 0, 'floor');
  const yard = yardMaterial(L, { x: TRUCK.x, z: TRUCK.z, yaw: TRUCK.yaw });
  yard.uniforms.uI.value = 0.95;
  mesh(yardGeometry(), yard, -1, 'yard');
  if (!LOW) {
    const haze = hazeMaterial();
    haze.uniforms.uA.value = 0.1;
    mesh(hazeGeometry(), haze, 3, 'haze');
    const spill = spillGlowMaterial(L, 'floor');
    spill.uniforms.uI.value = 0.2;
    spill.uniforms.uReach.value = 1.6;
    mesh(spillGeometry(), spill, 2, 'spill').scale.x = DOOR.halfW / SHUTTER.halfW;
  }
  const cones = coneMaterial(L);
  cones.uniforms.uI.value = 0.045;
  mesh(coneGeometry(), cones, 4, 'cones');
  mesh(glowGeometry(), glowMaterial(L), 5, 'glows');
  return { root, L, floor, dispose: () => owned.forEach((o) => o.dispose()) };
}

/* ------------------------------------------------------------ helpers */

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);
const a3 = [0, 0, 0];
const f1 = [0];
const lp = new THREE.Vector3();
const lt = new THREE.Vector3();
const pp = new THREE.Vector3();
const pt = new THREE.Vector3();

function framing(keys: typeof LAND, p: number, pos: THREE.Vector3, tgt: THREE.Vector3) {
  spline(keys, p, (k) => k.position, a3);
  pos.set(a3[0], a3[1], a3[2]);
  spline(keys, p, (k) => k.target, a3);
  tgt.set(a3[0], a3[1], a3[2]);
  return spline(keys, p, (k) => k.fov, f1)[0];
}

function hide(list: THREE.Object3D[]) {
  list.forEach((o) => (o.visible = false));
  return () => list.forEach((o) => (o.visible = true));
}

/**
 * Forklift x and heading at time t (seconds): it runs in briskly behind the
 * racks, slows to about 1 m/s across the main aisle (centred there at t = 0,
 * the still frame), runs out the other side, waits, and comes back.
 */
function forkAt(t: number) {
  const T = t + FORK.cross / 2;
  const cyc = Math.floor(T / FORK.period);
  const u = clamp01((T - cyc * FORK.period) / FORK.cross);
  const dir = cyc % 2 === 0 ? 1 : -1;
  const e = u + (FORK.slow * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
  return { x: dir * (FORK.x0 + (FORK.x1 - FORK.x0) * e), yaw: (dir * Math.PI) / 2 };
}

export function HeroStageScene() {
  const { progress, reduced } = useScene();
  const gl = useThree((s) => s.gl);
  const set = useMemo(() => buildSet(gl.toneMappingExposure || 1), [gl]);
  useEffect(() => () => set.dispose(), [set]);
  const extra = useMemo(() => ({ uYardPos: set.L.uYardPos, uYardCol: set.L.uYardCol, uBeacon: set.L.uBeacon }), [set]);

  const world = useRef<THREE.Group>(null!);
  const statics = useRef<THREE.Group>(null!);
  const forklift = useRef<THREE.Group>(null!);
  const palletRef = useRef<THREE.Group>(null!);
  const truck = useRef<THREE.Group>(null!);
  const frames = useRef(0);
  const view = useRef({ w: 0, h: 0, shift: NaN });
  const holdLocal = useRef(new THREE.Matrix4());

  const slots = useMemo(rackSlots, []);
  // cartons: hero, the line, the forklift's load (moving, detailed) then the still stock (plain boxes)
  const cartons = useMemo(() => {
    const iLine = 1;
    const iFork = iLine + LINE_N;
    const iStill = iFork + LOAD2.length;
    const still: THREE.Matrix4[] = [];
    const place = (base: THREE.Matrix4, load: [number, number, number, number][]) => {
      for (const [x, y, z, ry] of load) still.push(base.clone().multiply(_m.compose(_v.set(x, y, z), _q.setFromAxisAngle(_y, ry), _s)));
    };
    for (const [x, z, yaw] of STAGED) place(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), LOAD2);
    place(TRUCK_LOAD, LOAD2);
    const iRack = iStill + still.length;
    for (const s of slots)
      for (let k = 0; k < s.layers; k++)
        for (const ox of [-0.3, 0.3]) for (const oz of [-0.2, 0.2]) still.push(s.m.clone().multiply(_m.makeTranslation(ox, PALLET.h + k * CARTON.h, oz)));
    const n = iStill + still.length;
    const inst = createCartonInstances(n);
    const made: THREE.Material[] = [];
    inst.group.children.forEach((c) => {
      const m = c as THREE.InstancedMesh;
      const src = m.material as THREE.MeshStandardMaterial;
      const d = describe(src);
      const mat = d.map
        ? propMaterial(set.L, extra, { map: d.map, tint: d.color, opacity: src.opacity, surf: d.surf }, {
            transparent: src.transparent,
            depthWrite: src.depthWrite,
            polygonOffset: src.polygonOffset,
            polygonOffsetFactor: src.polygonOffsetFactor,
            polygonOffsetUnits: src.polygonOffsetUnits,
            side: src.side,
          })
        : propMaterial(set.L, extra);
      m.material = mat;
      m.castShadow = false;
      m.receiveShadow = false;
      made.push(mat);
    });
    // the signature carton (instance 0) at the end of the spur
    inst.set(0, _m.compose(_v.set(G.hero.x, CONVEYOR.top, G.hero.z), _q.setFromAxisAngle(_y, G.hero.yaw), _s));
    still.forEach((m, k) => inst.set(iStill + k, m));
    inst.setCount(n);
    inst.commit();
    // only the signature carton keeps the full rounded board; the rest are plain boxes
    const boards = inst.group.getObjectByName('cartonBoards') as THREE.InstancedMesh;
    boards.count = 1;
    const boxG = new THREE.BoxGeometry(CARTON.w, CARTON.h - 0.004, CARTON.d);
    boxG.translate(0, (CARTON.h - 0.004) / 2, 0);
    const box = new THREE.InstancedMesh(boxG, boards.material as THREE.Material, n - 1);
    box.name = 'cartonBoxes';
    box.frustumCulled = false;
    box.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let k = 1; k < n; k++) {
      boards.getMatrixAt(k, _m);
      box.setMatrixAt(k - 1, _m);
    }
    inst.group.add(box);
    // print, tape and label only where they can be read: the moving cartons and the dock stock
    for (const name of ['cartonPrint', 'cartonTape', 'cartonLabels']) {
      const m = inst.group.getObjectByName(name) as THREE.InstancedMesh | undefined;
      if (m) m.count = iRack;
    }
    const setOne = (k: number, m: THREE.Matrix4) => {
      inst.set(k, m);
      box.setMatrixAt(k - 1, m);
    };
    const commit = () => {
      inst.commit();
      box.instanceMatrix.needsUpdate = true;
    };
    return { inst, iLine, iFork, setOne, commit, dispose: () => (inst.dispose(), box.dispose(), boxG.dispose(), made.forEach((m) => m.dispose())) };
  }, [set, extra, slots]);
  useEffect(() => () => cartons.dispose(), [cartons]);

  // merge the shared objects into the night material once they have mounted
  useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const add = (parent: THREE.Object3D, meshes: THREE.Object3D[]) => {
      meshes.forEach((m) => parent.add(m));
      undo.push(() => meshes.forEach((m) => parent.remove(m)));
    };
    poseTruck(truck.current, { doors: 1, lights: 0.5 });

    const cache = new Map<string, THREE.BufferGeometry>();
    const slimmed: THREE.BufferGeometry[] = [];
    undo.push(() => slimmed.forEach((g) => g.dispose()));

    // one pallet, gathered once and placed wherever a pallet stands
    const pal = gather(palletRef.current, palletRef.current);
    undo.push(hide(pal.sources));
    const palletAt = (m: THREE.Matrix4, minW: number): Item[] =>
      slim(pal.items, { minW, minArea: 2e-4 }, cache, slimmed).map((it) => ({ ...it, matrix: m.clone().multiply(it.matrix) }));

    // statics: racks (without their lit tags), truck, conveyors, staged and racked pallets, dock surround, lamps
    const items: Item[] = [...dockItems(), ...lampItems()];
    const sources: THREE.Mesh[] = [];
    const hero = new THREE.Vector3(G.hero.x, 0, G.hero.z);
    for (const r of statics.current.children) {
      const g = gather(r, world.current, (o) => o.name === 'tagGlow');
      sources.push(...g.sources);
      if (r === truck.current) {
        // only what can be seen through the door: drop the running gear below the dock
        items.push(...slim(g.items, { minW: 0.012, minArea: 3e-4, keep: (c) => c.y > -0.3 }, cache, slimmed));
      } else if (r.userData.kind === 'conveyor') {
        // rollers away from the signature carton become plain cylinders
        const rollers = (r.getObjectByName('rollers') as THREE.InstancedMesh | undefined)?.geometry;
        const near = r.userData.near as number;
        const its = g.items.map((it) => {
          if (it.geometry !== rollers) return it;
          _v.setFromMatrixPosition(it.matrix);
          return _v.distanceTo(hero) > near ? { ...it, geometry: farRoller() } : it;
        });
        items.push(...slim(its, { minW: 0.004, minArea: 1e-4 }, cache, slimmed));
      } else items.push(...slim(g.items, { minW: LOW ? 0.016 : 0.012, minArea: 2e-4 }, cache, slimmed));
    }
    for (const s of slots) items.push(...palletAt(s.m, 0.02));
    for (const [x, z, yaw] of STAGED) items.push(...palletAt(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), 0.006));
    items.push(...palletAt(TRUCK_LOAD, 0.02));
    const sb = bakeItems(items, set.L, extra, 'static');
    add(world.current, sb.meshes);
    undo.push(hide(sources), sb.dispose);

    // forklift (with the pallet on its forks): one rigid merged mesh, posed once
    const f = forklift.current;
    f.position.set(0, 0, 0);
    f.rotation.set(0, 0, 0);
    poseForklift(f, { lift: FORK.lift, tilt: FORK.tilt, wheelSpin: 0 });
    f.updateWorldMatrix(true, true);
    const forks = f.getObjectByName('forks');
    if (forks) holdLocal.current.copy(forks.matrixWorld).multiply(_m.makeTranslation(0, -0.05, 0.6));
    const fg = gather(f, f);
    const fItems = fg.items.map((it) => it);
    fg.sources.forEach((src) => {
      if (src.name !== 'beacon') return;
      fItems.forEach((it) => {
        if (it.geometry === src.geometry) {
          it.surf = [0, 1, 0, 2];
          it.color = new THREE.Color(BRAND.sodium).multiplyScalar(1.4);
        }
      });
    });
    const fb = bakeItems([...slim(fItems, { minW: 0.008, minArea: 1e-4 }, cache, slimmed), ...palletAt(holdLocal.current, 0.01)], set.L, extra, 'forklift');
    add(f, fb.meshes);
    undo.push(hide(fg.sources), fb.dispose);

    // every material in the scene: four lamps
    world.current.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach(withLamps);
    });
    return () => undo.reverse().forEach((u) => u());
  }, [set, extra, slots]);

  useFrame((frame) => {
    if (frame.scene.fog) frame.scene.fog = null;
    const p = reduced ? 0 : clamp01(progress.current);
    const t = reduced ? 0 : frame.clock.elapsedTime;

    // the carton line rides left to right and wraps at the upstream end
    const shift = (t * LINE_SPEED) % LINE_SPACING;
    for (let i = 0; i < LINE_N; i++) {
      const x = LINE_X0 + ((i * LINE_SPACING + shift + LINE_SPAN) % LINE_SPAN);
      cartons.setOne(cartons.iLine + i, _m.compose(_v.set(x, CONVEYOR.top, G.conveyorZ + ((i * 37) % 5 - 2) * 0.012), _q.setFromAxisAngle(_y, ((i * 13) % 7 - 3) * 0.008), _s));
    }

    // forklift crossing the aisle with its pallet
    const fs = forkAt(t);
    const f = forklift.current;
    f.position.set(fs.x, 0, G.crossZ);
    f.rotation.y = fs.yaw;
    f.updateMatrix();
    const blink = reduced ? 1 : 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.5), 3);
    set.L.uBeacon.value = 0.25 + 0.75 * blink;
    _m2.multiplyMatrices(f.matrix, holdLocal.current);
    for (let i = 0; i < LOAD2.length; i++) {
      const [x, y, z, ry] = LOAD2[i];
      cartons.setOne(cartons.iFork + i, _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(_y, ry), _s).premultiply(_m2));
    }
    cartons.commit();

    // contact shading: rack runs, forklift, conveyor, spur
    const ao = set.floor.uniforms.uAO.value as THREE.Vector4[];
    const ak = set.floor.uniforms.uAOk.value as THREE.Vector2[];
    const runs: [number, number, number][] = [
      [-1, G.far[0], G.far[G.far.length - 1]],
      [1, G.far[0], G.far[G.far.length - 1]],
      [-1, G.near[0], G.near[G.near.length - 1]],
      [1, G.near[0], G.near[G.near.length - 1]],
    ];
    runs.forEach(([s, z0, z1], i) => {
      ao[i].set(s * G.rackX, (z0 + z1) / 2, 0.5, (z1 - z0) / 2 + 1.3);
      ak[i].set(0, 0.55);
    });
    ao[4].set(fs.x, G.crossZ, 0.62, 1.5);
    ak[4].set(fs.yaw, 0.6);
    ao[5].set((CONV_X[0] + CONV_X[1]) / 2, G.conveyorZ, (CONV_X[1] - CONV_X[0]) / 2, 0.36);
    ak[5].set(0, 0.45);
    ao[6].set(G.spur.x, G.conveyorZ + 0.4 + G.spur.len / 2, 0.36, G.spur.len / 2);
    ak[6].set(0, 0.45);
    void AO_N;

    // camera: landscape and portrait paths blended across tablet aspects
    const cam = frame.camera as THREE.PerspectiveCamera;
    const W = frame.size.width;
    const H = frame.size.height;
    const aspect = W / Math.max(1, H);
    const fl = framing(LAND, p, lp, lt);
    const fp = framing(PORT, p, pp, pt);
    const k = smooth(clamp01((aspect - 0.75) / (1.3 - 0.75)));
    cam.position.lerpVectors(pp, lp, k);
    lt.lerpVectors(pt, lt, k);
    if (t) {
      cam.position.x += Math.sin(t * 0.21) * 0.03;
      cam.position.y += Math.sin(t * 0.17 + 1) * 0.015;
    }
    cam.lookAt(lt);
    cam.updateMatrixWorld();
    const fov = THREE.MathUtils.lerp(fp, fl, k);
    const sh = SHIFT * k;
    const v = view.current;
    if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4 || v.w !== W || v.h !== H || Math.abs(v.shift - sh) > 1e-4) {
      cam.fov = fov;
      cam.aspect = aspect;
      if (sh) cam.setViewOffset(W, H, -sh * W, 0, W, H);
      else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      v.w = W;
      v.h = H;
      v.shift = sh;
    }

    // tell the page loader the hero is drawn (after a couple of real frames)
    if (frames.current < 3 && ++frames.current === 3) loaderReady('scene');
  });

  const convLen = CONV_X[1] - CONV_X[0];
  return (
    <group ref={world} name="godown">
      <primitive object={set.root} />
      <group ref={statics} name="statics">
        {BAYS.map(([x, z, yaw], i) => (
          <StorageRackSegment key={i} position={[x, 0, z]} rotation-y={yaw} levels={LEVELS} code="A-12" filled={0} />
        ))}
        <PrempanTruck ref={truck} position={[TRUCK.x, YARD_Y, TRUCK.z]} rotation-y={TRUCK.yaw} doors={1} lights={0.5} />
        <Conveyor length={convLen} position={[(CONV_X[0] + CONV_X[1]) / 2, 0, G.conveyorZ]} glow userData={{ kind: 'conveyor', near: LOW ? 1.6 : 2.6 }} />
        <Conveyor length={G.spur.len} position={[G.spur.x, 0, G.conveyorZ + 0.4 + G.spur.len / 2]} rotation-y={-Math.PI / 2} userData={{ kind: 'conveyor', near: 9 }} />
      </group>
      <group ref={palletRef}>
        <Pallet layers={0} />
      </group>
      <Forklift ref={forklift} />
      <primitive object={cartons.inst.group} />
    </group>
  );
}

