/**
 * Warehousing scene: the forklift picks a pallet of PREMPAN cartons from the
 * floor in front of a rack bay, carries it toward the open dock door (the
 * PREMPAN truck waits in the yard beyond) and the camera settles on the
 * signature carton on top of the load, where the fulfilment section picks
 * up. Same night world as the opening scene: corrugated wall, wet concrete,
 * sodium lamps with their cones and glows, warm light through a door, haze.
 *
 * Renders inside a HeroObjectScene with range 'pin':
 *   <HeroObjectScene camera={WAREHOUSE_CAMERA} range="pin" track={ref} still={0.5}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <WarehouseScene />
 *   </HeroObjectScene>
 *
 * Everything is a pure function of scroll progress (see warehouse/timeline.ts),
 * so scrolling back plays it backwards exactly. With reduced motion it shows
 * one still pose (p = 0.5) without drift. Every frame it writes the screen
 * position of the five service anchors into HOTSPOTS (warehouse/hotspots.ts).
 *
 * The shared objects (Forklift, Pallet, StorageRackSegment, PrempanTruck,
 * signature carton instances) are mounted as they are and then merged into a
 * few meshes of the scene's night material (warehouse/bake.ts): about 25 draw
 * calls on desktop, 20 on phones.
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { BRAND } from '../core/palette';
import { nightLight } from '../objects/Shutter';
import { preToneMapped, SHUTTER } from '../objects/shutterParts';
import { Forklift, poseForklift } from '../objects/Forklift';
import { Pallet, PALLET } from '../objects/Pallet';
import { StorageRackSegment, setRackHighlight, rackLevels } from '../objects/StorageRackSegment';
import { PrempanTruck, poseTruck } from '../objects/PrempanTruck';
import { createCartonInstances, CARTON } from '../objects/SignatureCarton';
import { coneMaterial, dustMaterial, glowMaterial, hazeMaterial, spillGlowMaterial, wallMaterial } from './hero/shaders';
import { beamGeometry, spillGeometry, wallGeometry } from './hero/geometry';
import { DOOR, LAMPS, PICK, RACK, TRUCK, YARD_LAMP, YARD_Y } from './warehouse/layout';
import { AO_N, floorMaterial, propMaterial, yardMaterial, type WarehouseLight } from './warehouse/shaders';
import { coneGeometry, dockItems, dustGeometry, floorGeometry, glowGeometry, hazeGeometry, yardGeometry } from './warehouse/geometry';
import { bakeItems, describe, gather, type Item } from './warehouse/bake';
import { placeCamera, warehouseState, type WarehouseState } from './warehouse/timeline';
import { HOTSPOTS, HOTSPOT_IDS, type HotspotId } from './warehouse/hotspots';
import { WAREHOUSE_CAMERA } from './warehouse/camera';

export { WAREHOUSE_CAMERA };

const LOW = QUALITY === 'low';
const RF = 0.31; // forklift drive wheel radius (Forklift.tsx)
const REDUCED_P = 0.5;

/* ------------------------------------------------------------ the set */

function buildSet(exposure: number) {
  const L = nightLight() as WarehouseLight;
  L.uLampPos.value[0].set(...LAMPS.bay);
  L.uLampPos.value[1].set(...LAMPS.dock);
  L.uLampAxis.value.set(...LAMPS.axis).normalize();
  L.uLampI.value[0] = 5.2;
  L.uLampI.value[1] = 3.9;
  (L.uLampCol.value[0] as THREE.Color).set('#ff8a2a');
  (L.uLampCol.value[1] as THREE.Color).set('#ff8a2a');
  L.uHalfW.value = DOOR.halfW;
  L.uDoorH.value = DOOR.h;
  L.uOpenH.value = DOOR.h;
  L.uSpillI.value = 1.5;
  L.uSpillRefl.value = 0.7;
  L.uAmb.value.set('#1a2638').multiplyScalar(0.85);
  L.uFogDen.value = 0.04;
  const night = preToneMapped(BRAND.night, exposure);
  L.uFogCol.value.copy(night);
  L.uYardPos = { value: new THREE.Vector3(...YARD_LAMP) };
  L.uYardCol = { value: new THREE.Color('#ff8a2a').multiplyScalar(3.2) };
  L.uBeacon = { value: 1 };

  const root = new THREE.Group();
  root.name = 'warehouseSet';
  const owned: { dispose(): void }[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, name = '') => {
    const o = new THREE.Mesh(g, m);
    o.renderOrder = order;
    o.name = name;
    owned.push(g, m);
    root.add(o);
    return o;
  };
  const wallG = wallGeometry();
  mesh(wallG, wallMaterial(L, LOW), 0, 'wall');
  const floor = floorMaterial(L, PICK);
  mesh(floorGeometry(), floor, 0, 'floor');
  const yard = yardMaterial(L, TRUCK);
  yard.uniforms.uI.value = 0.75;
  mesh(yardGeometry(), yard, -1, 'yard');
  if (!LOW) {
    const haze = hazeMaterial();
    haze.uniforms.uA.value = 0.12;
    mesh(hazeGeometry(), haze, 3, 'haze');
    const spill = spillGlowMaterial(L, 'floor');
    spill.uniforms.uI.value = 0.16;
    spill.uniforms.uReach.value = 1.4;
    mesh(spillGeometry(), spill, 2, 'spill');
  }
  if (!LOW) {
    const beam = spillGlowMaterial(L, 'beam');
    beam.uniforms.uI.value = 0.05;
    const bm = mesh(beamGeometry(), beam, 2, 'beam');
    bm.scale.x = DOOR.halfW / SHUTTER.halfW;
  }
  const cones = coneMaterial(L);
  cones.uniforms.uI.value = 0.05;
  mesh(coneGeometry(), cones, 4, 'cones');
  mesh(glowGeometry(), glowMaterial(L), 5, 'glows');
  let dust: THREE.ShaderMaterial | null = null;
  if (!LOW) {
    dust = dustMaterial(L);
    const g = dustGeometry(60);
    owned.push(g, dust);
    const pts = new THREE.Points(g, dust);
    pts.renderOrder = 4;
    pts.frustumCulled = false;
    root.add(pts);
  }
  return { root, L, floor, dust, dispose: () => owned.forEach((o) => o.dispose()) };
}

/* ------------------------------------------------------------ the load */

type Slot = { x: number; y: number; z: number; ry: number };
/** Interlocked layers of five on the pallet (as Pallet.tsx stacks them), plus the signature carton on top. */
function loadSlots(): Slot[] {
  const out: Slot[] = [];
  for (let l = 0; l < 2; l++) {
    const flip = l % 2 ? -1 : 1;
    const y = PALLET.h + l * CARTON.h;
    for (const x of [-0.4, 0, 0.4]) out.push({ x, y, z: -0.2 * flip, ry: (Math.PI / 2) * flip });
    for (const x of [-0.3, 0.3]) out.push({ x, y, z: 0.3 * flip, ry: flip > 0 ? 0 : Math.PI });
  }
  // the signature carton on top, first (it alone keeps the full model): label forward, toward the door
  out.unshift({ x: 0.04, y: PALLET.h + 2 * CARTON.h + 0.002, z: 0.03, ry: 0.07 });
  return out;
}
const LOAD = loadSlots();
const TOP = 0;
/** Label centre on the carton's front face (SignatureCarton.tsx LABEL_POS is its hinge edge; label is 0.165 wide). */
const LABEL_LOCAL = new THREE.Vector3(0.045 + 0.0825, 0.165, CARTON.d / 2 + 0.002);

/** Loaded pallets standing in the rack: [x, beam top y, z]. */
function rackPallets(): THREE.Vector3[] {
  const ys = rackLevels(RACK.levels);
  return RACK.filled.filter(([b]) => !LOW || b === 0 || b === 1).map(([b, l]) => new THREE.Vector3(RACK.bays[b], ys[l], RACK.z));
}

/* ------------------------------------------------------------ helpers */

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _load = new THREE.Vector3();

function hide(list: THREE.Object3D[]) {
  list.forEach((o) => (o.visible = false));
  return () => list.forEach((o) => (o.visible = true));
}

export default function WarehouseScene() {
  const { progress, reduced } = useScene();
  const gl = useThree((s) => s.gl);
  const set = useMemo(() => buildSet(gl.toneMappingExposure || 1), [gl]);
  useEffect(() => () => set.dispose(), [set]);
  const extra = useMemo(() => ({ uYardPos: set.L.uYardPos, uYardCol: set.L.uYardCol, uBeacon: set.L.uBeacon }), [set]);

  const world = useRef<THREE.Group>(null!);
  const statics = useRef<THREE.Group>(null!);
  const forklift = useRef<THREE.Group>(null!);
  const palletHold = useRef<THREE.Group>(null!);
  const rack0 = useRef<THREE.Group>(null!);
  const truck = useRef<THREE.Group>(null!);
  const wheels = useRef<{ mine: THREE.InstancedMesh; src: THREE.InstancedMesh } | null>(null);

  // the cartons: one instanced set (4 draw calls) for the load and the rack
  const racked = useMemo(rackPallets, []);
  const cartons = useMemo(() => {
    const n = LOAD.length + racked.length * 8;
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
    // racked cartons never move: 2 layers of 2 x 2 per pallet
    let i = LOAD.length;
    for (const p of racked)
      for (let k = 0; k < 2; k++)
        for (const ox of [-0.3, 0.3])
          for (const oz of [-0.2, 0.2]) inst.set(i++, _m.compose(_v.set(p.x + ox, p.y + PALLET.h + k * CARTON.h, p.z + oz), _q.identity(), _s));
    inst.setCount(n);
    inst.commit();
    // only the signature carton keeps the full rounded board; the rest use a plain box board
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
    const setOne = (k: number, m: THREE.Matrix4) => {
      inst.set(k, m);
      if (k > 0) box.setMatrixAt(k - 1, m);
    };
    const commit = () => {
      inst.commit();
      box.instanceMatrix.needsUpdate = true;
    };
    return { inst, setOne, commit, dispose: () => (inst.dispose(), box.dispose(), boxG.dispose(), made.forEach((m) => m.dispose())) };
  }, [set, extra, racked]);
  useEffect(() => () => cartons.dispose(), [cartons]);

  // merge the shared objects into the night material once they have mounted
  useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const add = (parent: THREE.Object3D, meshes: THREE.Object3D[]) => {
      meshes.forEach((m) => parent.add(m));
      undo.push(() => meshes.forEach((m) => parent.remove(m)));
    };
    poseTruck(truck.current, { doors: 0, lights: 0.4 });

    // the moving pallet: one mesh
    const pal = gather(palletHold.current, palletHold.current);
    const pb = bakeItems(pal.items, set.L, extra, 'pallet');
    add(palletHold.current, pb.meshes);
    undo.push(hide(pal.sources), pb.dispose);

    // statics: racks (without their lit tag), truck, rack pallets, dock surround -> one solid mesh (+ textured)
    const items: Item[] = dockItems();
    const sources: THREE.Mesh[] = [];
    for (const r of statics.current.children) {
      const g = gather(r, world.current, (o) => o.name === 'tagGlow');
      // detail too small to see from here: bevel corners and slot sides; the far truck sheds more
      const min = r === truck.current ? 6e-4 : 5e-5;
      g.items.forEach((it) => (it.minArea = min));
      items.push(...g.items);
      sources.push(...g.sources);
    }
    for (const p of racked)
      for (const it of pal.items) items.push({ ...it, minArea: 5e-5, matrix: new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(it.matrix) });
    const sb = bakeItems(items, set.L, extra, 'static');
    add(world.current, sb.meshes);
    undo.push(hide(sources), sb.dispose);

    // forklift: one merged mesh per rigid part, so the mast, carriage and wheels still move
    const f = forklift.current;
    const joints = new Set(['mast', 'mastInner', 'carriage', 'wheels'].map((n) => f.getObjectByName(n)!).filter(Boolean));
    for (const node of [f, ...joints]) {
      if (node.name === 'wheels') continue;
      const g = gather(node, node, (o) => joints.has(o));
      g.items.forEach((it, k) => {
        if (g.sources[k]?.name === 'beacon') {
          it.surf = [0, 1, 0, 2];
          it.color = new THREE.Color(BRAND.sodium).multiplyScalar(1.4);
        }
      });
      const fb = bakeItems(g.items, set.L, extra, `fork-${node.name || 'body'}`);
      add(node, fb.meshes);
      undo.push(hide(g.sources), fb.dispose);
    }
    // wheels: tyre + rim merged, still instanced and driven by the forklift's own pivots
    const wg = f.getObjectByName('wheels')!;
    const srcs = wg.children.filter((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
    if (srcs.length) {
      const wb = bakeItems(
        srcs.map((s) => ({ geometry: s.geometry, matrix: new THREE.Matrix4(), material: s.material as THREE.Material })),
        set.L,
        extra,
        'fork-wheels',
      );
      const solid = wb.meshes[0];
      const mine = new THREE.InstancedMesh(solid.geometry, solid.material, srcs[0].count);
      mine.instanceMatrix.copy(srcs[0].instanceMatrix);
      mine.frustumCulled = false;
      wg.add(mine);
      wheels.current = { mine, src: srcs[0] };
      undo.push(() => {
        wg.remove(mine);
        mine.dispose();
        wheels.current = null;
      });
      undo.push(hide(srcs), wb.dispose);
    }
    return () => undo.reverse().forEach((u) => u());
  }, [set, extra, racked]);

  const state = useRef<WarehouseState | null>(null);
  const hs = useMemo(() => HOTSPOT_IDS.map(() => new THREE.Vector3()), []);

  useFrame((frame) => {
    if (frame.scene.fog) frame.scene.fog = null;
    const p = reduced ? REDUCED_P : progress.current;
    const t = reduced ? 0 : frame.clock.elapsedTime;
    const s = (state.current = warehouseState(p, state.current ?? undefined));
    const fs = s.fork;

    // forklift
    const f = forklift.current;
    if (f) {
      f.position.set(fs.x, 0, fs.z);
      f.rotation.y = fs.yaw;
      const blink = reduced ? 1 : 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.5), 3);
      set.L.uBeacon.value = 0.25 + 0.75 * blink;
      poseForklift(f, { lift: fs.lift, tilt: fs.tilt, wheelSpin: fs.dist / RF });
      f.updateWorldMatrix(true, true);
      const w = wheels.current;
      if (w) {
        w.mine.instanceMatrix.copy(w.src.instanceMatrix);
        w.mine.instanceMatrix.needsUpdate = true;
      }
    }

    // the pallet rides on the forks once they lift
    const hold = palletHold.current;
    const forks = f?.getObjectByName('forks');
    if (hold) {
      if (s.carried && forks) {
        _m.makeTranslation(0, -0.05, 0.6);
        hold.matrix.multiplyMatrices(forks.matrixWorld, _m);
      } else hold.matrix.compose(_v.set(PICK.x, 0, PICK.z), _q.setFromAxisAngle(_y, PICK.yaw), _s);
      hold.matrixWorldNeedsUpdate = true;
      hold.updateMatrixWorld(true);
      for (let i = 0; i < LOAD.length; i++) {
        const sl = LOAD[i];
        _m.compose(_v.set(sl.x, sl.y, sl.z), _q.setFromAxisAngle(_y, sl.ry), _s);
        cartons.setOne(i, _m2.multiplyMatrices(hold.matrix, _m));
      }
      cartons.commit();
      _load.setFromMatrixPosition(hold.matrix);
    }

    // rack location tag
    setRackHighlight(rack0.current, s.tag > 0.5 ? RACK.lit.level : -1);
    // phones: the lit tag without its halo (one draw call less)
    if (LOW) {
      const halo = rack0.current?.getObjectByName('halo');
      if (halo) halo.visible = false;
    }

    // contact shading on the floor
    const ao = set.floor.uniforms.uAO.value as THREE.Vector4[];
    const ak = set.floor.uniforms.uAOk.value as THREE.Vector2[];
    const sn = Math.sin(fs.yaw);
    const cs = Math.cos(fs.yaw);
    ao[0].set(fs.x - sn * 0.6, fs.z - cs * 0.6, 0.55, 0.95);
    ak[0].set(fs.yaw, 0.62);
    ao[1].set(fs.x + sn * 0.25, fs.z + cs * 0.25, 0.42, 0.45);
    ak[1].set(fs.yaw, 0.35);
    const lifted = s.carried ? Math.min(1, hold ? hold.matrix.elements[13] / 0.6 : 0) : 0;
    ao[2].set(_load.x, _load.z, PALLET.w / 2 - 0.05, PALLET.d / 2 - 0.05);
    ak[2].set(s.carried ? fs.yaw : PICK.yaw, 0.7 * (1 - 0.6 * lifted));
    ao[3].set((RACK.bays[0] + RACK.bays[RACK.bays.length - 1]) / 2, RACK.z, (RACK.bays.length * 2.7) / 2 - 0.1, 0.5);
    ak[3].set(0, 0.5);
    void AO_N;

    if (set.dust) {
      set.dust.uniforms.uTime.value = t;
      set.dust.uniforms.uScale.value = (gl.getPixelRatio() * frame.size.height) / 18;
    }

    // camera
    const cam = frame.camera as THREE.PerspectiveCamera;
    placeCamera(cam, p, frame.size.width / Math.max(1, frame.size.height), _load, t);
    cam.updateMatrixWorld();

    // hotspots
    const ys = rackLevels(RACK.levels);
    hs[0].set((RACK.bays[0] + RACK.bays[1]) / 2, ys[2] + 0.35, RACK.z + 0.55);
    hs[1].set(RACK.bays[RACK.lit.bay] - 0.62, ys[RACK.lit.level] - 0.055, RACK.z + 0.56);
    const car = f?.getObjectByName('carriage');
    if (car) hs[2].set(0, 0.62, 0.1).applyMatrix4(car.matrixWorld);
    hs[3].set(0.55, 0.12, 0.15);
    _m.compose(_v.set(LOAD[TOP].x, LOAD[TOP].y, LOAD[TOP].z), _q.setFromAxisAngle(_y, LOAD[TOP].ry), _s);
    hs[4].copy(LABEL_LOCAL).applyMatrix4(_m).applyMatrix4(hold.matrix);
    HOTSPOT_IDS.forEach((id: HotspotId, i) => {
      const v = hs[i];
      const h = HOTSPOTS[id];
      _a.copy(v).applyMatrix4(cam.matrixWorldInverse);
      v.project(cam);
      h.x = (v.x + 1) / 2;
      h.y = (1 - v.y) / 2;
      h.seen = _a.z < 0 && h.x >= 0.04 && h.x <= 0.96 && h.y >= 0.04 && h.y <= 0.96;
    });
  });

  return (
    <group ref={world} name="warehouse">
      <primitive object={set.root} />
      <group ref={statics} name="statics">
        {RACK.bays.map((x, i) => (
          <StorageRackSegment key={i} ref={i === 0 ? rack0 : undefined} position={[x, 0, RACK.z]} levels={RACK.levels} code={RACK.code} filled={0} />
        ))}
        <PrempanTruck ref={truck} position={[TRUCK.x, YARD_Y, TRUCK.z]} rotation-y={TRUCK.yaw} doors={0} lights={0.4} />
      </group>
      <Forklift ref={forklift} />
      <group ref={palletHold} matrixAutoUpdate={false}>
        <Pallet layers={0} />
      </group>
      <primitive object={cartons.inst.group} />
    </group>
  );
}
