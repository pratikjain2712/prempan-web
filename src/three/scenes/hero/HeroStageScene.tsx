/**
 * Hero scene (v4): the warm, well-lit interior just behind the shutter.
 * The PREMPAN signature carton sits on a roller conveyor as the clear hero,
 * lit by a sodium key from the front-left and a cool rim from behind;
 * pallets and racking stand softly out of focus behind it, on clean dark
 * concrete with a soft reflection. As the hero scrolls the carton glides a
 * little along the rollers and the camera pushes in and arcs round it.
 *
 * Renders inside a HeroObjectScene (range 'pin'):
 *   <HeroObjectScene camera={HERO_STAGE_CAMERA} range="pin" track={ref} still={STAGE_STILL}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <HeroStageScene />
 *   </HeroObjectScene>
 *
 * Draw calls: carton 4, conveyor 3, floor 1, backdrop 1, pallets 2 x 2,
 * background stock 2 = 15 (desktop adds a third pallet: 17).
 * The camera is placed here every frame (after CameraRig, which it overrides);
 * on wide views a view offset moves the carton right of the headline.
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useScene } from '../../core/SceneContext';
import { QUALITY } from '../../core/quality';
import { BRAND } from '../../core/palette';
import { Conveyor, CONVEYOR, poseConveyor } from '../../objects/Conveyor';
import { SignatureCarton, createCartonInstances, CARTON } from '../../objects/SignatureCarton';
import { Pallet, PALLET } from '../../objects/Pallet';
import { loaderReady } from '../intro';
import { STAGE_LAND, STAGE_PORT, STAGE_TRAVEL, type Orbit } from './stage';
import { stageBackdropMaterial, stageFloorMaterial } from './stageShaders';

const LOW = QUALITY === 'low';
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = THREE.MathUtils.lerp;

/** Background pallets (x, z, yaw, carton layers). */
const PALLETS: [number, number, number, number][] = [
  [-4.8, -5.4, 0.12, 2],
  [3.1, -4.8, -0.08, LOW ? 2 : 1],
  ...(LOW ? [] : ([[0.4, -6.4, 0.05, 1]] as [number, number, number, number][])),
];

function orbitAt(a: Orbit, b: Orbit, k: number, out: Orbit) {
  out.az = lerp(a.az, b.az, k);
  out.dist = lerp(a.dist, b.dist, k);
  out.h = lerp(a.h, b.h, k);
  out.ty = lerp(a.ty, b.ty, k);
  out.fov = lerp(a.fov, b.fov, k);
  return out;
}

const oL: Orbit = { az: 0, dist: 0, h: 0, ty: 0, fov: 0 };
const oP: Orbit = { az: 0, dist: 0, h: 0, ty: 0, fov: 0 };
const tgt = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);

function useStage() {
  const set = useMemo(() => {
    const floor = stageFloorMaterial(LOW);
    const back = stageBackdropMaterial(LOW);
    const floorGeo = new THREE.PlaneGeometry(40, 40);
    const backGeo = new THREE.PlaneGeometry(32, 11);
    backGeo.translate(0, 5.5, 0);
    // background stock: shaded, plain cartons stacked on the pallets (2 draw calls)
    const per = [
      [-0.3, -0.3],
      [0.3, -0.3],
      [-0.3, 0.2],
      [0.3, 0.2],
    ];
    const n = PALLETS.reduce((a, p) => a + p[3] * per.length, 0);
    const stock = createCartonInstances(n, { shade: 0.5, plain: true });
    let i = 0;
    for (const [px, pz, yaw, layers] of PALLETS) {
      _q.setFromAxisAngle(_y, yaw);
      for (let l = 0; l < layers; l++)
        for (const [cx, cz] of per) {
          // cartons lie with their long side across the pallet in alternate layers
          const r = l % 2 ? Math.PI / 2 : 0;
          const lx = l % 2 ? cz * 1.1 : cx;
          const lz = l % 2 ? cx * 0.7 : cz;
          _p.set(lx, PALLET.h + l * CARTON.h, lz).applyQuaternion(_q).add(new THREE.Vector3(px, 0, pz));
          _m.compose(_p, new THREE.Quaternion().setFromAxisAngle(_y, yaw + r), _s);
          stock.set(i++, _m);
        }
    }
    stock.setCount(i);
    stock.commit();
    return { floor, back, floorGeo, backGeo, stock };
  }, []);
  useEffect(
    () => () => {
      set.floor.dispose();
      set.back.dispose();
      set.floorGeo.dispose();
      set.backGeo.dispose();
      set.stock.dispose();
    },
    [set],
  );
  return set;
}

export function HeroStageScene() {
  const { progress, reduced } = useScene();
  const stage = useStage();
  const carton = useRef<THREE.Group>(null);
  const conveyor = useRef<THREE.Group>(null);
  const frames = useRef(0);
  const view = useRef({ w: 0, h: 0, shift: NaN });

  useLayoutEffect(() => {
    if (conveyor.current) poseConveyor(conveyor.current, { offset: 0 });
  }, []);

  useFrame((state) => {
    if (state.scene.fog) state.scene.fog = null;
    const p = clamp01(progress.current);
    const k = inOut(p);
    const t = reduced ? 0 : state.clock.elapsedTime;
    // the carton glides along the rollers
    const travel = lerp(STAGE_TRAVEL[0], STAGE_TRAVEL[1], smooth(p));
    if (carton.current) carton.current.position.x = travel;
    if (conveyor.current) poseConveyor(conveyor.current, { offset: travel });

    // camera: orbit the carton; landscape and portrait framings blend across tablet aspects
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const a = smooth(clamp01((aspect - 0.75) / (1.3 - 0.75)));
    orbitAt(STAGE_PORT.from, STAGE_PORT.to, k, oP);
    orbitAt(STAGE_LAND.from, STAGE_LAND.to, k, oL);
    const az = lerp(oP.az, oL.az, a) + (t ? Math.sin(t * 0.19) * 0.012 : 0);
    const dist = lerp(oP.dist, oL.dist, a);
    const h = lerp(oP.h, oL.h, a) + (t ? Math.sin(t * 0.23 + 1) * 0.01 : 0);
    const ty = lerp(oP.ty, oL.ty, a);
    const fov = lerp(oP.fov, oL.fov, a);
    const shift = lerp(STAGE_PORT.shift, STAGE_LAND.shift, a);
    tgt.set(travel, ty, 0);
    cam.position.set(travel + Math.sin(az) * dist, h, Math.cos(az) * dist);
    cam.lookAt(tgt);
    const v = view.current;
    const W = state.size.width;
    const H = state.size.height;
    if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4 || v.w !== W || v.h !== H || Math.abs(v.shift - shift) > 1e-4) {
      cam.fov = fov;
      cam.aspect = aspect;
      if (shift) cam.setViewOffset(W, H, -shift * W, 0, W, H);
      else cam.clearViewOffset();
      cam.updateProjectionMatrix();
      v.w = W;
      v.h = H;
      v.shift = shift;
    }
    const u = stage.floor.uniforms;
    u.uPool.value.set(travel, 0);
    u.uCam.value.set(cam.position.x, cam.position.z);

    // tell the page loader the hero is drawn (after a couple of real frames)
    if (frames.current < 3 && ++frames.current === 3) loaderReady('scene');
  });

  const conveyorLen = 2.6;
  return (
    <>
      <mesh geometry={stage.floorGeo} material={stage.floor} rotation-x={-Math.PI / 2} renderOrder={-2} />
      <mesh geometry={stage.backGeo} material={stage.back} position={[0, 0, -7.5]} renderOrder={-3} />
      <group ref={conveyor} position={[-0.1, 0, 0]}>
        <Conveyor length={conveyorLen} />
      </group>
      <group ref={carton} position={[0, CONVEYOR.top, 0]}>
        <SignatureCarton rotation-y={0.04} />
      </group>
      {PALLETS.map(([x, z, yaw], i) => (
        <Pallet key={i} position={[x, 0, z]} rotation-y={yaw} />
      ))}
      <primitive object={stage.stock.group} />
      {/* sodium key from the front left, a warm top light, a cool rim from behind */}
      <pointLight color="#ffab5e" intensity={LOW ? 15 : 13} position={[-1.3, 2.3, 1.9]} decay={2} distance={0} />
      <pointLight color={BRAND.ember} intensity={6} position={[0.4, 2.9, 0.3]} decay={2} distance={0} />
      <directionalLight color="#9ec0ff" intensity={2.2} position={[2.5, 2.6, -4]} />
    </>
  );
}
