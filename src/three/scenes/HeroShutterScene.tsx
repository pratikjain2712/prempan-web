/**
 * Opening scene: one PREMPAN roller shutter set into a short run of
 * corrugated wall at night. Two sodium wall-packs strike after the logo
 * sting, the padlock comes off, the shutter rolls up into its hood and warm
 * light spills over the wet apron. Behind the door there is no interior,
 * only a warm glowing void with a faint glimpse of the next scene: the
 * signature carton on a short conveyor, silhouetted in haze.
 *
 * Renders inside a HeroObjectScene:
 *   <HeroObjectScene camera={HERO_CAMERA} lighting="sodiumNight" range="pin" track={ref} still={0.55}
 *     environment={{ background: 'night', floor: 0, shadow: false, haze: false }}>
 *     <HeroShutterScene />
 *   </HeroObjectScene>
 *
 * The camera path has more than two poses, so this scene places the default
 * camera itself every frame (after CameraRig, which it overrides);
 * HERO_CAMERA is the matching start/end preset. Everything is a pure
 * function of scroll progress, plus the intro clock (lampsOn) for the lamps.
 * See hero/timeline.ts for the progress map.
 */
import * as THREE from 'three';
import type React from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { BRAND } from '../core/palette';
import { Shutter, poseShutter, nightLight, shutterLift, SHUTTER, type NightLight } from '../objects/Shutter';
import { preToneMapped } from '../objects/shutterParts';
import { Conveyor, CONVEYOR } from '../objects/Conveyor';
import { SignatureCarton } from '../objects/SignatureCarton';
import { lampsOn } from './intro';
import { heroState, lampStrike, placeCamera, type HeroState } from './hero/timeline';
import { HERO_CAMERA } from './hero/camera';
import {
  BAY,
  beamGeometry,
  coneGeometry,
  dustGeometry,
  floorGeometry,
  glowGeometry,
  hazeGeometry,
  leakGeometry,
  skyGeometry,
  solidsGeometry,
  spillGeometry,
  voidGeometry,
  wallGeometry,
} from './hero/geometry';
import {
  coneMaterial,
  dustMaterial,
  floorMaterial,
  glowMaterial,
  hazeMaterial,
  skyMaterial,
  solidMaterial,
  spillGlowMaterial,
  voidMaterial,
  wallMaterial,
} from './hero/shaders';

export { HERO_CAMERA };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const LAMP_I = 3.9;
/** The left wall-pack has a tired ballast: dimmer, so the headline side stays dark. */
const LAMP_LEVEL = [0.32, 1];
const LAMP_FULL = new THREE.Color('#ff8a2a');
const LAMP_COLD = new THREE.Color('#ff4a12');
const AMB = new THREE.Color('#1a2638');

function buildBay(exposure: number) {
  const low = QUALITY === 'low';
  const L: NightLight = nightLight();
  L.uLampPos.value[0].set(-BAY.lampX, BAY.lampY, BAY.lampZ);
  L.uLampPos.value[1].set(BAY.lampX, BAY.lampY, BAY.lampZ);
  L.uLampAxis.value.copy(BAY.lampAxis);
  const night = preToneMapped(BRAND.night, exposure);
  L.uFogCol.value.copy(night);

  const root = new THREE.Group();
  root.name = 'heroBay';
  const owned: { dispose(): void }[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0, name = '') => {
    const o = new THREE.Mesh(g, m);
    o.renderOrder = order;
    o.name = name;
    owned.push(g, m);
    root.add(o);
    return o;
  };

  if (!low) mesh(skyGeometry(), skyMaterial(night), -2, 'sky');
  mesh(wallGeometry(), wallMaterial(L, low), 0, 'wall');
  mesh(floorGeometry(), floorMaterial(L, low), 0, 'apron');
  mesh(solidsGeometry(low), solidMaterial(L, { spec: 0.5, gloss: 16 }), 0, 'solids');
  const vMat = voidMaterial(L, BAY.glimpse);
  const voidMesh = mesh(voidGeometry(), vMat, 0, 'void');
  const haze = hazeMaterial();
  const hazeMesh = mesh(hazeGeometry(BAY.glimpse.z + 1.3), haze, 3, 'haze');
  const leakMat = spillGlowMaterial(L, 'leak');
  const leak = mesh(leakGeometry(), leakMat, 1, 'leak');
  let spillMat: THREE.ShaderMaterial | null = null;
  if (!low) spillMat = spillGlowMaterial(L, 'floor');
  if (spillMat) mesh(spillGeometry(), spillMat, 2, 'spill');
  const beamMat = spillGlowMaterial(L, 'beam');
  const beam = mesh(beamGeometry(), beamMat, 2, 'beam');
  const coneMat = coneMaterial(L);
  mesh(coneGeometry(), coneMat, 4, 'cones');
  mesh(glowGeometry(), glowMaterial(L), 5, 'glows');
  let dust: THREE.ShaderMaterial | null = null;
  if (!low) {
    dust = dustMaterial(L);
    const g = dustGeometry(54);
    owned.push(g, dust);
    const pts = new THREE.Points(g, dust);
    pts.renderOrder = 4;
    pts.frustumCulled = false;
    root.add(pts);
  }

  const update = (s: HeroState, on: number, time: number, pxScale: number) => {
    // lamps
    let sum = 0;
    for (const i of [0, 1] as const) {
      const k = lampStrike(on, i);
      L.uLampI.value[i] = LAMP_I * LAMP_LEVEL[i] * k.level;
      (L.uLampCol.value[i] as THREE.Color).lerpColors(LAMP_COLD, LAMP_FULL, k.warm);
      sum += k.level * LAMP_LEVEL[i];
    }
    L.uAmb.value.copy(AMB).multiplyScalar(0.16 + 0.84 * (sum / 1.5));
    // light out of the door
    const lift = shutterLift(s.open, s.unlock);
    const gap = smooth(0.0, 0.01, lift);
    const o = Math.sqrt(s.open);
    L.uOpenH.value = lift;
    L.uSpillI.value = 1.2 * gap + 3.3 * o;
    L.uSpillRefl.value = 1.6 * gap + 0.8 * o;
    leakMat.uniforms.uI.value = 2.2 * gap * (1 - smooth(0.02, 0.12, lift));
    leak.visible = leakMat.uniforms.uI.value > 0.001;
    if (spillMat) {
      spillMat.uniforms.uI.value = 0.05 * gap + 0.2 * o;
      spillMat.uniforms.uReach.value = 0.25 + 1.3 * s.open;
    }
    beam.scale.y = Math.max(lift / SHUTTER.doorH, 0.004);
    beamMat.uniforms.uI.value = (0.03 + 0.1 * s.open) * smooth(0, 0.08, s.open);
    // the beam takes over from the light line once the gap is a real opening
    beam.visible = lift > 0.1;
    // nothing behind the door is drawn while it is shut tight
    voidMesh.visible = hazeMesh.visible = lift > 0.0005;
    // the void and its haze are lit from inside all along; only the door hides them
    haze.uniforms.uA.value = 0.26 + 0.06 * s.push;
    vMat.uniforms.uI.value = 1;
    if (dust) {
      dust.uniforms.uTime.value = time;
      dust.uniforms.uScale.value = pxScale;
    }
  };

  return { root, L, update, isOpen: () => voidMesh.visible, dispose: () => owned.forEach((o) => o.dispose()) };
}

/**
 * The glimpse is a silhouette in haze, not a product shot: its meshes get
 * darker, non-reflective copies of their materials (the shared library is
 * untouched), and the warm light behind rims them.
 */
function useSilhouette(group: React.RefObject<THREE.Group>) {
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    const made: THREE.Material[] = [];
    const orig = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const swap = (m: THREE.Material) => {
      const c = m.clone() as THREE.MeshStandardMaterial;
      if ('color' in c && c.color) c.color.multiplyScalar(0.28);
      if ('envMapIntensity' in c) c.envMapIntensity = 0;
      if ('emissive' in c && c.emissive) c.emissive.multiplyScalar(0.25);
      made.push(c);
      return c;
    };
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      orig.set(mesh, mesh.material);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    return () => {
      orig.forEach((m, mesh) => (mesh.material = m));
      made.forEach((m) => m.dispose());
    };
  }, [group]);
}

export function HeroShutterScene() {
  const { progress, reduced } = useScene();
  const gl = useThree((s) => s.gl);
  const bay = useMemo(() => buildBay(gl.toneMappingExposure || 1), [gl]);
  useEffect(() => () => bay.dispose(), [bay]);
  const shutter = useRef<THREE.Group>(null);
  const rim = useRef<THREE.PointLight>(null);
  const glimpse = useRef<THREE.Group>(null);
  useSilhouette(glimpse);

  useFrame((state) => {
    // fog from the stage would grey out the glimpse; this scene hazes in its own shaders
    if (state.scene.fog) state.scene.fog = null;
    const s = heroState(progress.current);
    const on = reduced ? 1 : lampsOn();
    const t = reduced ? 0 : state.clock.elapsedTime;
    if (shutter.current) poseShutter(shutter.current, { open: s.open, unlock: s.unlock });
    bay.update(s, on, t, (gl.getPixelRatio() * state.size.height) / 18);
    if (rim.current) rim.current.intensity = 14 * smooth(0.0, 0.3, s.open);
    if (glimpse.current) glimpse.current.visible = bay.isOpen();
    placeCamera(state.camera as THREE.PerspectiveCamera, s, state.size.width / Math.max(1, state.size.height), t);
  });

  const { x, z, yaw } = BAY.glimpse;
  return (
    <>
      <primitive object={bay.root} />
      <Shutter ref={shutter} light={bay.L} />
      <group ref={glimpse} position={[x, 0, z]} rotation-y={yaw}>
        <Conveyor length={2.6} />
        <SignatureCarton position={[0.25, CONVEYOR.top, 0]} rotation-y={0.05} />
      </group>
      {/* warm back light inside the void: rims the carton and conveyor */}
      <pointLight ref={rim} color={BRAND.ember} intensity={0} position={[x + 0.6, 2.0, z - 2.2]} decay={2} />
    </>
  );
}
