/**
 * Inventory visibility: a premium floating dashboard in the night world.
 * The signature carton glides out of the dark through the scanner arch, its
 * label is read, and six glass panels rise out of the scan and unfold (thin
 * sodium edge light, translucent navy glass, faint reflections on a dark
 * polished floor). The camera visits each panel in turn; at the end the
 * panels tilt flat onto the floor and break into dots as India's dot map
 * ripples out from Pune, seen from above, handing over to the network
 * section. Minimal geometry: the carton, the arch, the panels, the floor.
 *
 * Renders inside a HeroObjectScene:
 *   <HeroObjectScene camera={INVENTORY_CAMERA} lighting="studioDark" range="pin" track={ref} still={0.6} drift={0}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <InventoryScene focus={-1} />
 *   </HeroObjectScene>
 *
 * Everything is a pure function of scroll progress (inventory/timeline.ts;
 * beats from inventory/demo.ts), so reverse scrolling is exact; only the
 * thread pulses and a very slow float use the clock (both still under
 * reduced motion, where the page shows p = 0.6). The scene places the camera
 * itself every frame (inventory/camera.ts). `focus` (-1..5): when >= 0 that
 * panel is brightened and lifted, as on hover; under reduced motion the
 * still camera also frames that panel (the page passes the chosen one).
 *
 * Panel content is drawn once from demo.ts into one canvas atlas
 * (inventory/panels.ts), so the 3D and the page's readout always match.
 *
 * Draw calls (desktop, worst beat): night 1, floor 1, carton 4, arch 6,
 * reader 1, threads 1, panels 6 = 20; the map (dots, halo, markers) only
 * shows once the carton and arch are gone.
 */
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { BRAND } from '../core/palette';
import { QUALITY } from '../core/quality';
import { SignatureCarton } from '../objects/SignatureCarton';
import { BarcodeScanner, poseScanner } from '../objects/BarcodeScanner';
import { PANELS, PANEL_BEATS } from './inventory/demo';
import { ARCH_Z, CARTON_PATH, CLUSTER, LABEL, MAP, PANEL, SLOTS } from './inventory/layout';
import { inventoryPose, invLandWeight } from './inventory/camera';
import { invState, CROSS_AT } from './inventory/timeline';
import { createAtlas, panelGeometry, panelMaterial } from './inventory/panels';
import { buildBackdrop, buildFloor, buildMap, buildReader, buildThreads } from './inventory/set';

export { INVENTORY_CAMERA } from './inventory/camera';

const N = PANELS.length;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const SCAN = new THREE.Vector3(...LABEL.at);

function useBuild() {
  return useMemo(() => {
    const atlas = createAtlas();
    const geo = panelGeometry();
    const mats = PANELS.map((_, i) => panelMaterial(atlas.tex, i));
    const night = buildBackdrop();
    const floor = buildFloor();
    const threads = buildThreads();
    const reader = buildReader();
    const map = buildMap();
    return {
      atlas,
      geo,
      mats,
      night,
      floor,
      threads,
      reader,
      map,
      dispose() {
        atlas.tex.dispose();
        geo.dispose();
        mats.forEach((m) => m.dispose());
        [night, floor, threads, reader, map].forEach((o) => o.dispose());
      },
    };
  }, []);
}

export default function InventoryScene({ focus = -1 }: { focus?: number }) {
  const { progress, reduced } = useScene();
  const R = useBuild();
  useEffect(() => () => R.dispose(), [R]);

  // redraw the atlas once Manrope is ready (the first draw may use a fallback face)
  useEffect(() => {
    let alive = true;
    const fonts = document.fonts;
    if (!fonts) return;
    Promise.all([400, 500, 600, 700].map((w) => fonts.load(`${w} 20px Manrope`)))
      .catch(() => undefined)
      .then(() => fonts.ready)
      .then(() => alive && R.atlas.redraw());
    return () => {
      alive = false;
    };
  }, [R]);

  // The shared rig is tuned for single objects in daylight-ish studio light; here it
  // only fills, and the scene's own warm key and scan light lead. Restored on unmount.
  const scene = useThree((s) => s.scene);
  const root = useRef<THREE.Group>(null!);
  const rig = useRef<{ light: THREE.Light; base: number; k: number }[]>([]);
  useEffect(() => {
    const mine = new Set<THREE.Object3D>();
    root.current.traverse((o) => mine.add(o));
    const list: { light: THREE.Light; base: number; k: number; cast: boolean }[] = [];
    let dir = 0;
    scene.traverse((o) => {
      const l = o as THREE.Light;
      if (!l.isLight || mine.has(o)) return;
      let k = 0.5;
      if ((l as THREE.HemisphereLight).isHemisphereLight) k = 0.45;
      else if ((l as THREE.DirectionalLight).isDirectionalLight) k = [0.22, 0.9, 0.3][Math.min(2, dir++)];
      list.push({ light: l, base: l.intensity, k, cast: l.castShadow });
      l.castShadow = false;
    });
    rig.current = list;
    const sc = scene as THREE.Scene & { environmentIntensity?: number };
    const prevEnv = sc.environmentIntensity;
    sc.environmentIntensity = 0.15;
    return () => {
      list.forEach((r) => {
        r.light.intensity = r.base;
        r.light.castShadow = r.cast;
      });
      rig.current = [];
      if (prevEnv !== undefined) sc.environmentIntensity = prevEnv;
    };
  }, [scene]);

  const focusRef = useRef(focus);
  focusRef.current = focus;
  const focusEased = useRef<number[]>(Array(N).fill(0));
  const carton = useRef<THREE.Group>(null!);
  const arch = useRef<THREE.Group>(null!);
  const panels = useRef<(THREE.Mesh | null)[]>([]);
  const scanLight = useRef<THREE.PointLight>(null!);
  const key = useRef<THREE.SpotLight>(null!);
  const ends = useMemo(() => Array.from({ length: N }, () => new THREE.Vector3()), []);
  const levels = useMemo(() => Array(N).fill(0) as number[], []);
  const slotQ = useMemo(() => SLOTS.map((s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.yaw, 0))), []);
  const flatQ = useMemo(() => SLOTS.map((s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, s.yaw * 0.3, 0, 'YXZ'))), []);

  useEffect(() => {
    const l = key.current;
    if (l) l.target.position.set(0, 0.2, 0.1);
  }, []);

  useFrame((state, dt) => {
    if (state.scene.fog) state.scene.fog = null;
    // phones (the small split view) and low quality get more light: 0 desktop .. 1 phones
    const lift = Math.max(QUALITY === 'low' ? 1 : 0.25, 1 - invLandWeight(state.size.width / Math.max(1, state.size.height)));
    for (const r of rig.current) r.light.intensity = r.base * r.k * (1 + 1.3 * lift);
    (state.scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.15 + 0.25 * lift;
    // reduced motion: a still pose; a panel chosen on the page is framed directly
    const f = focusRef.current;
    let p = progress.current;
    if (reduced && f >= 0 && f < N) {
      const [fa, fb] = PANEL_BEATS[PANELS[f].id];
      p = fa + (fb - fa) * 0.6;
    }
    const t = reduced ? 0 : state.clock.elapsedTime;
    const S = invState(p, f);
    const w = state.size.width;
    const h = state.size.height;
    const aspect = w / Math.max(1, h);

    // camera
    const pose = inventoryPose(p, aspect);
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.set(...pose.position);
    if (t) {
      cam.position.x += Math.sin(t * 0.21) * 0.02;
      cam.position.y += Math.sin(t * 0.17 + 1) * 0.012;
    }
    cam.lookAt(_t.set(...pose.target));
    if (Math.abs(cam.fov - pose.fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
      cam.fov = pose.fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // carton: through the arch, stop, then leave toward +x for the map
    const c = carton.current;
    if (c) {
      const [fx, , fz] = CARTON_PATH.from;
      const [tx, , tz] = CARTON_PATH.to;
      c.position.set(lerp(fx, tx, S.carton) + S.cartonExit * 4.5, 0, lerp(fz, tz, S.carton));
      c.rotation.y = -0.25 * S.cartonExit;
      c.visible = S.cartonExit < 0.999 && p < 0.99;
    }
    // arch: curtain while the carton passes and is read; retracts into the floor afterwards
    const a = arch.current;
    if (a) {
      a.position.set(0, -1.75 * S.retract, ARCH_Z);
      a.visible = S.retract < 0.999;
      const crossing = Math.exp(-Math.pow((S.carton - CROSS_AT) / 0.12, 2));
      poseScanner(a, { scanning: Math.min(1, S.curtain * (0.55 + 0.45 * crossing)), done: S.done > 0.5, sweep: reduced ? 0.4 : 0.3 + 0.25 * S.curtain * Math.sin(t * 1.3) });
    }
    // label reader
    const rd = R.reader;
    rd.mesh.visible = (S.sweepI > 0.002 || S.done > 0.002) && S.retract < 0.9 && S.cartonExit < 0.01;
    rd.mesh.position.set(LABEL.at[0], LABEL.at[1], LABEL.at[2] + 0.004);
    rd.material.uniforms.uSweep.value = S.sweep;
    rd.material.uniforms.uI.value = S.sweepI;
    rd.material.uniforms.uDone.value = S.done * (1 - S.threads * 0.6);

    // lights
    if (scanLight.current) scanLight.current.intensity = (1.2 * S.glow + 0.8 * S.sweepI) * (1 + 0.6 * lift);
    if (key.current) {
      key.current.intensity = (QUALITY === 'high' ? 15 : 9) * (1 + 1.1 * lift) * (1 - S.cartonExit);
      key.current.target.updateMatrixWorld();
    }

    // panels
    const fe = focusEased.current;
    const k = reduced ? 1 : Math.min(1, dt * 6);
    for (let i = 0; i < N; i++) {
      const m = panels.current[i];
      if (!m) continue;
      const ps = S.panels[i];
      fe[i] += (ps.focus - fe[i]) * k;
      const slot = SLOTS[i];
      // travel up out of the scan point
      const tr = ps.travel;
      const arc = Math.sin(Math.PI * tr) * 0.35;
      _p.set(lerp(SCAN.x, slot.at[0], tr), lerp(SCAN.y + 0.1, slot.at[1], Math.pow(tr, 0.7)) + arc * 0.2, lerp(SCAN.z, slot.at[2], tr) + arc);
      // float and focus lift
      const fl = reduced ? 0 : Math.sin(t * 0.5 + i * 1.7) * 0.008;
      _v.set(Math.sin(slot.yaw), 0, Math.cos(slot.yaw)).multiplyScalar(0.07 * fe[i]);
      _p.add(_v);
      _p.y += fl;
      // settle onto the map: tilt flat and sink toward its patch of floor
      const st = ps.settle;
      if (st > 0) {
        _t.set(MAP.center[0] + (slot.at[0] - CLUSTER[0]) * 1.05, 0.02 + 0.001 * i, MAP.center[2] + (slot.at[1] - CLUSTER[1]) * -1.6 + 0.2);
        _p.lerp(_t, st);
      }
      m.position.copy(_p);
      _q.copy(slotQ[i]);
      if (tr < 1) _q.slerp(_q2.setFromEuler(_e.set(-0.5, slot.yaw * 0.4, 0)), (1 - tr) * 0.8);
      if (st > 0) _q.slerp(flatQ[i], st);
      m.quaternion.copy(_q);
      const sc = 0.35 + 0.65 * Math.pow(tr, 0.8);
      m.scale.setScalar(sc * (1 + 0.04 * fe[i]));
      const u = R.mats[i].uniforms;
      u.uUx.value = ps.ux;
      u.uUy.value = ps.uy;
      u.uReveal.value = ps.reveal;
      u.uFocus.value = fe[i];
      // during the tour the panels out of focus step back a little
      const touring = S.active >= 0 || focusRef.current >= 0;
      u.uDim.value = touring ? 0.35 + 0.2 * lift + (0.65 - 0.2 * lift) * fe[i] : 1;
      u.uLift.value = lift;
      u.uDissolve.value = ps.dissolve;
      u.uOpacity.value = (touring ? 0.72 + 0.28 * fe[i] : 1) * (1 - Math.max(0, ps.dissolve - 0.9) * 10);
      u.uTime.value = t;
      m.visible = ps.travel > 0.001 && ps.dissolve < 0.999;

      // floor reflection inputs: centre, axes (unit), half size and strength
      m.updateMatrixWorld();
      const fu = R.floor.material.uniforms;
      (fu.uPC.value[i] as THREE.Vector3).copy(m.position);
      _x.set(1, 0, 0).applyQuaternion(m.quaternion);
      _y.set(0, 1, 0).applyQuaternion(m.quaternion);
      (fu.uPR.value[i] as THREE.Vector3).copy(_x);
      (fu.uPU.value[i] as THREE.Vector3).copy(_y);
      (fu.uPS.value[i] as THREE.Vector3).set((PANEL.w / 2) * sc * Math.max(ps.ux, 0.01), (PANEL.h / 2) * sc * Math.max(ps.uy, 0.01), m.visible ? (0.5 + 0.5 * fe[i]) * (1 - st) * Math.max(ps.ux, ps.travel * 0.5) : 0);

      // thread end: bottom centre of the panel
      ends[i].copy(_y).multiplyScalar((-PANEL.h / 2) * sc * Math.max(ps.uy, 0.02)).add(m.position);
      levels[i] = S.threads * (0.4 + 0.6 * Math.min(1, tr * 2));
    }

    // threads
    R.threads.lines.visible = S.threads > 0.002;
    if (R.threads.lines.visible) R.threads.update(SCAN, ends, levels, t);

    // floor
    const fu = R.floor.material.uniforms;
    (fu.uScan.value as THREE.Vector4).set(SCAN.x, SCAN.z - 0.1, 0.55 + 0.3 * S.threads, S.glow);
    if (c) (fu.uCarton.value as THREE.Vector3).set(c.position.x, c.position.z, c.visible ? 1 : 0);
    fu.uGrid.value = 1 - 0.7 * S.map;

    // backdrop haze behind the dashboard
    const nb = R.night.material.uniforms;
    _v.set(CLUSTER[0], CLUSTER[1], CLUSTER[2]).project(cam);
    (nb.uHaze.value as THREE.Vector4).set(_v.x, _v.y, 0.9, Math.max(0, Math.min(1, S.panels[1].uy)) * (1 - S.map));
    nb.uAspect.value = aspect;

    // map
    // The India map now belongs to the network section alone; here the panels
    // just fold down and fade, so the two maps are never on screen together.
    R.map.set(0, t);
    R.map.group.visible = false;
  });

  return (
    <group ref={root} name="inventory">
      <primitive object={R.night.mesh} />
      <primitive object={R.floor.mesh} />
      <group ref={carton}>
        <SignatureCarton />
      </group>
      <group ref={arch} position={[0, 0, ARCH_Z]}>
        <BarcodeScanner beamTo={0.01} scanning={0} />
      </group>
      <primitive object={R.reader.mesh} />
      <primitive object={R.threads.lines} />
      {PANELS.map((pn, i) => (
        <mesh key={pn.id} name={`panel-${pn.id}`} ref={(m) => (panels.current[i] = m)} geometry={R.geo} material={R.mats[i]} renderOrder={8} frustumCulled={false} />
      ))}
      <primitive object={R.map.group} />
      {/* warm light where the label is read */}
      <pointLight ref={scanLight} color={BRAND.sodium} intensity={0} position={[LABEL.at[0], LABEL.at[1] + 0.25, LABEL.at[2] + 0.45]} distance={4} decay={2} />
      {/* a soft warm key from above the arch onto the carton */}
      <spotLight ref={key} color={BRAND.ember} intensity={26} position={[1.2, 3.2, 2.2]} angle={0.42} penumbra={0.9} distance={9} decay={2} />
    </group>
  );
}
