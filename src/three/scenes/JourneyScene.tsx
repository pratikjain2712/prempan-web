/**
 * The carton journey: the signature carton travels one short, controlled
 * line in the hero's night world, followed by the camera like a product
 * film. Receive (inbound conveyor), scan (arch, curtain, confirmation),
 * store (flow-rack lane, location light), pick (pick light, lifted out),
 * pack (packing station: flaps, void fill, PREMPAN tape, shipping label) and
 * dispatch (outbound conveyor toward a warm, open dock door). Not a
 * warehouse: only those elements, in haze, falling off into darkness.
 *
 * Renders inside a HeroObjectScene:
 *   <HeroObjectScene camera={JOURNEY_CAMERA} lighting="sodiumNight" range="pin" track={ref} still={0.72} drift={0}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <JourneyScene />
 *   </HeroObjectScene>
 *
 * Everything is a pure function of scroll progress (journey/timeline.ts),
 * so reverse scrolling is exact. The scene places the camera itself every
 * frame (after CameraRig), dims the shared light rig in favour of its own
 * follow key, station and door lights, and owns its fog. Under reduced
 * motion it shows one still pose (the page passes still = 0.72: the packed
 * carton on the bench) with no drift or dust motion.
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { BRAND } from '../core/palette';
import { surfaceMaterial } from '../objects/machineParts';
import { Conveyor, CONVEYOR, poseConveyor } from '../objects/Conveyor';
import { BarcodeScanner, poseScanner } from '../objects/BarcodeScanner';
import { PackingStation, posePackingStation } from '../objects/PackingStation';
import { SignatureCarton, poseCarton, cartonTapeHead, createCartonInstances, CARTON } from '../objects/SignatureCarton';
import { SET } from './journey/layout';
import { journeyState, placeCamera, smooth, win } from './journey/timeline';
import { buildSet, FOG_DENSITY, NIGHT_OUT } from './journey/set';
import { buildFlowRack, rackStock } from './journey/rack';

export { JOURNEY_CAMERA } from './journey/camera';

const HI = QUALITY === 'high';

/** Soft rounded-rectangle shadow under the carton (alpha map). */
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const qx = Math.max(Math.abs((x + 0.5) / 32 - 1) - 0.62, 0) / 0.38;
      const qy = Math.max(Math.abs((y + 0.5) / 32 - 1) - 0.55, 0) / 0.45;
      const d = Math.min(1, Math.hypot(qx, qy));
      const a = Math.pow(1 - d, 1.8);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(a * 255);
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Crumpled kraft void fill: a noisy, flattened ball, flat shaded. */
function fillGeometry() {
  const g = new THREE.IcosahedronGeometry(0.13, HI ? 3 : 2);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 61 + v.y * 23) * Math.sin(v.z * 47 - v.x * 17) * Math.cos(v.y * 53 + v.z * 11);
    const n2 = Math.sin(v.x * 140 + v.z * 90) * Math.cos(v.y * 120 - v.x * 70);
    v.multiplyScalar(1 + 0.3 * n + 0.08 * n2);
    p.setXYZ(i, v.x * 1.7, v.y * 0.75, v.z * 1.15);
  }
  g.computeVertexNormals();
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _pa = new THREE.Vector3();

export default function JourneyScene() {
  const { progress, reduced } = useScene();
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);

  const set = useMemo(() => buildSet(!HI), []);
  const rack = useMemo(buildFlowRack, []);
  const stock = useMemo(() => {
    const items = rackStock();
    const inst = createCartonInstances(items.length + 1, { shade: 0.32, plain: true });
    items.forEach((it, i) => inst.set(i, _m.compose(_v.set(it.x, it.y, it.z), _q.setFromEuler(_e.set(0, 0, it.pitch)), _one)));
    inst.setCount(items.length + 1);
    inst.commit();
    return { inst, n: items.length };
  }, []);
  const own = useMemo(() => {
    const blobTex = blobTexture();
    const blobMat = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: blobTex, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const blobGeo = new THREE.PlaneGeometry(CARTON.w + 0.16, CARTON.d + 0.16).rotateX(-Math.PI / 2);
    const fillGeo = fillGeometry();
    const fillMat = surfaceMaterial({ color: '#b39470', roughness: 0.95, metalness: 0, flatShading: true });
    return { blobTex, blobMat, blobGeo, fillGeo, fillMat };
  }, []);
  useEffect(
    () => () => {
      set.dispose();
      rack.dispose();
      stock.inst.dispose();
      Object.values(own).forEach((o) => o.dispose());
    },
    [set, rack, stock, own],
  );

  const root = useRef<THREE.Group>(null!);
  const hero = useRef<THREE.Group>(null!);
  const carton = useRef<THREE.Group>(null!);
  const fill = useRef<THREE.Mesh>(null!);
  const blob = useRef<THREE.Mesh>(null!);
  const beltIn = useRef<THREE.Group>(null!);
  const beltOut = useRef<THREE.Group>(null!);
  const arch = useRef<THREE.Group>(null!);
  const bench = useRef<THREE.Group>(null!);
  const key = useRef<THREE.SpotLight>(null!);
  const station = useRef<THREE.PointLight>(null!);
  const beamLight = useRef<THREE.PointLight>(null!);
  const door = useRef<THREE.PointLight>(null!);
  const rim = useRef<THREE.SpotLight>(null!);

  // Only the hero carton casts (into the follow key's small shadow map); fog in the page's night.
  useLayoutEffect(() => {
    root.current.traverse((o) => {
      o.castShadow = false;
    });
    const body = carton.current.getObjectByName('body');
    if (body) body.castShadow = HI;
    if (!HI) {
      // phones: leave out parts too small to read at that size (one draw call each)
      for (const g of [beltIn.current, beltOut.current]) {
        const feet = g.getObjectByName('feet');
        if (feet) feet.visible = false;
      }
      const glass = arch.current.getObjectByName('glass');
      if (glass) glass.visible = false;
    }
    const prevFog = scene.fog;
    const sc = scene as THREE.Scene & { environmentIntensity?: number };
    const prevEnv = sc.environmentIntensity;
    // the studio reflection is for single objects; at night it only adds a hint of sheen
    sc.environmentIntensity = 0.12;
    scene.fog = new THREE.FogExp2(NIGHT_OUT.getHex(THREE.LinearSRGBColorSpace), FOG_DENSITY);
    (scene.fog as THREE.FogExp2).color.copy(NIGHT_OUT);
    return () => {
      scene.fog = prevFog;
      if (prevEnv !== undefined) sc.environmentIntensity = prevEnv;
    };
  }, [scene]);

  // The shared rig is tuned for single objects; here it only fills. Restored on unmount.
  const rig = useRef<{ light: THREE.Light; base: number; k: number; cast: boolean }[]>([]);
  useEffect(() => {
    const mine = new Set<THREE.Object3D>();
    root.current.traverse((o) => mine.add(o));
    const list: { light: THREE.Light; base: number; k: number; cast: boolean }[] = [];
    let dir = 0;
    scene.traverse((o) => {
      const l = o as THREE.Light;
      if (!l.isLight || mine.has(o)) return;
      let k = 0;
      if ((l as THREE.HemisphereLight).isHemisphereLight) k = 0.28;
      else if ((l as THREE.DirectionalLight).isDirectionalLight) k = [0.08, 0.55, 0.1][Math.min(2, dir++)];
      list.push({ light: l, base: l.intensity, k, cast: l.castShadow });
      l.castShadow = false;
    });
    rig.current = list;
    return () => {
      list.forEach((r) => {
        r.light.intensity = r.base;
        r.light.castShadow = r.cast;
      });
      rig.current = [];
    };
  }, [scene]);

  useLayoutEffect(() => {
    key.current.target = hero.current;
    rim.current.target = hero.current;
  }, []);

  useFrame((state) => {
    const p = progress.current;
    const s = journeyState(p);
    const t = reduced ? 0 : state.clock.elapsedTime;
    for (const r of rig.current) r.light.intensity = r.base * r.k;

    // carton
    const c = s.carton;
    const h = hero.current;
    h.position.set(c.x, c.y, c.z);
    h.rotation.set(0, c.yaw, c.pitch);
    poseCarton(carton.current, s.pose);
    const grounded = 1 - smooth(win(p, 0.536, 0.548)) + smooth(win(p, 0.612, 0.622));
    blob.current.visible = grounded > 0.01;
    own.blobMat.opacity = 0.62 * Math.min(1, grounded);
    const f = fill.current;
    f.visible = s.fillVisible && s.pose.open > 0.05;
    f.position.y = 0.3 + (1 - s.fill) * 0.2;
    f.rotation.y = 0.3 + s.fill * 0.25;

    // queue carton trails the hero on the inbound conveyor, then waits
    const qx = Math.min(c.x, -2.2) - 0.86;
    stock.inst.set(stock.n, _m.compose(_v.set(qx, CONVEYOR.top, 0), _q.identity(), _one));
    stock.inst.commit();

    // only what the camera can see in this part of the film (tighter on phones)
    beltIn.current.visible = p < (HI ? 0.6 : 0.5);
    arch.current.visible = p < (HI ? 0.43 : 0.4);
    rack.root.visible = p > (HI ? 0.1 : 0.2) && p < (HI ? 0.86 : 0.77);
    stock.inst.group.visible = p < (HI ? 0.86 : 0.77) && (HI || p > 0.3);
    bench.current.visible = p > (HI ? 0.3 : 0.45);
    beltOut.current.visible = p > (HI ? 0.45 : 0.6);

    // machines
    poseConveyor(beltIn.current, { offset: s.beltIn });
    poseConveyor(beltOut.current, { offset: s.beltOut });
    poseScanner(arch.current, s.scanner);
    posePackingStation(bench.current, s.station);
    rack.update(s.rack.location, s.rack.pick, s.rack.picked);

    // tape dispenser follows the tape's leading end
    const gun = bench.current.getObjectByName('tapeGun');
    if (gun) {
      const rest = gun.userData.rest as { position: THREE.Vector3; rotation: THREE.Euler };
      if (s.gun.k < 0.001) {
        gun.position.copy(rest.position);
        gun.rotation.copy(rest.rotation);
      } else {
        const head = cartonTapeHead(s.gun.t);
        // carton space -> world -> bench space (the bench is not rotated)
        _pa.set(head.x + head.nx * 0.004, head.y + head.ny * 0.004, 0);
        h.updateMatrixWorld();
        _pa.applyMatrix4(h.matrixWorld);
        _pa.sub(bench.current.position);
        _qa.setFromEuler(rest.rotation);
        _qb.setFromEuler(_e.set(0, c.yaw, Math.atan2(-head.nx, head.ny)));
        const k = s.gun.k;
        gun.position.lerpVectors(rest.position, _pa, k);
        gun.position.y += Math.sin(k * Math.PI) * 0.12 * (s.gun.t < 0.01 || s.gun.t > 0.99 ? 1 : 0);
        gun.quaternion.slerpQuaternions(_qa, _qb, k);
      }
    }

    // lights
    const L = key.current;
    L.position.set(c.x + 0.75, c.y + 2.2, 1.35);
    L.intensity = 19 * s.key;
    rim.current.position.set(c.x - 0.9, c.y + 1.9, -1.7);
    rim.current.intensity = 9 * (1 - 0.6 * s.door);
    const si = Math.min(SET.lamps.length - 1.001, s.station_i);
    const i0 = Math.floor(si);
    const a = SET.lamps[i0];
    const b = SET.lamps[i0 + 1];
    const k = si - i0;
    station.current.position.set(a[0] + (b[0] - a[0]) * k, 2.45, 0.45);
    station.current.intensity = 2.2 * (1 - 0.4 * s.door);
    beamLight.current.intensity = 2.6 * s.scanner.scanning;
    door.current.intensity = 26 * s.door;

    set.update(s, t, (gl.getPixelRatio() * state.size.height) / 160);
    placeCamera(state.camera as THREE.PerspectiveCamera, p, state.size.width / Math.max(1, state.size.height), t);
  });

  return (
    <group ref={root}>
      <primitive object={set.root} />
      <primitive object={rack.root} />
      <primitive object={stock.inst.group} />
      <Conveyor ref={beltIn} length={SET.inbound.length} position={[SET.inbound.x, 0, 0]} glow />
      <BarcodeScanner ref={arch} position={[SET.scanner.x, 0, 0]} rotation-y={Math.PI / 2} />
      <PackingStation ref={bench} position={[SET.packing.x, 0, 0]} light={0} />
      <Conveyor ref={beltOut} length={SET.outbound.length} position={[SET.outbound.x, 0, 0]} glow />
      <group ref={hero}>
        <SignatureCarton ref={carton} taped={0} labelled={0} />
        <mesh ref={blob} geometry={own.blobGeo} material={own.blobMat} position-y={0.0015} renderOrder={-1} />
        <mesh ref={fill} geometry={own.fillGeo} material={own.fillMat} visible={false} />
      </group>
      <spotLight ref={key} color="#ffb47c" angle={0.36} penumbra={0.95} decay={2} distance={9} castShadow={HI} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.015} shadow-camera-near={0.5} shadow-camera-far={6} />
      <spotLight ref={rim} color="#9fb6e6" angle={0.32} penumbra={0.9} decay={2} distance={6} />
      <pointLight ref={station} color="#ff9a4a" decay={2} distance={7} />
      <pointLight ref={beamLight} color={BRAND.sodium} decay={2} distance={2.5} position={[SET.scanner.x, 1.25, 0.1]} intensity={0} />
      <pointLight ref={door} color="#ffa552" decay={2} distance={11} position={[SET.dock.x - 0.7, 1.7, 0]} intensity={0} />
    </group>
  );
}
