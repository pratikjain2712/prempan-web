/**
 * Overhead barcode scanner arch for the conveyor: two posts on base plates,
 * a top housing with a downward scan head, side scan modules, a sodium light
 * curtain and a status lamp (dim ember = standby, sodium = scanning,
 * paper white = done). 1.2 m wide (x) x 1.6 m tall x 0.4 m deep (z);
 * cartons pass through along z (turn it 90 degrees to straddle a conveyor
 * that runs along x).
 *
 * Frame in the library's painted navy (rackUpright).
 * Draw calls: 6 (frame, glass, accent paint, beam, lamp, lamp halo).
 * Named parts: frame, glass, accent, beam (additive curtain, hinged at the
 * scan head; tilt it on x to sweep), status (lamp), statusHalo.
 * Props: scanning 0..1 (beam intensity), done, sweep -1..1, beamTo (y of the
 * beam's foot, default conveyor top). Per frame: poseScanner(group, pose).
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { M } from '../core/materials';
import { BRAND } from '../core/palette';
import { glowTexture } from '../core/textures';
import { useAssetModel } from '../core/useAssetModel';
import { CONVEYOR } from './Conveyor';
import { HI, clamp01, cyl, drawnTexture, merge, num, once, rbox } from './fulfilmentParts';

export const SCANNER = { w: 1.2, h: 1.6, d: 0.4, head: 1.386 } as const;
const PX = 0.55;

const scannerGeometry = once(() => {
  const steel: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * PX;
    steel.push(rbox(0.1, 1.44, 0.16, 0.012, [x, 0.02 + 0.72, 0]));
    // access panels, slightly proud, front and back
    for (const z of [-1, 1]) steel.push(rbox(0.074, 0.46, 0.004, 0.0015, [x, 0.62, z * 0.081]));
    // base plate and anchor bolts
    steel.push(rbox(0.2, 0.016, 0.36, 0.004, [x, 0.008, 0]));
    for (const dx of [-0.07, 0.07]) for (const dz of [-0.14, 0.14]) steel.push(cyl(0.009, 0.009, 0.01, 6, [x + dx, 0.019, dz]));
    // side scan module on the inner face, window looking inward
    steel.push(rbox(0.04, 0.26, 0.11, 0.006, [s * (PX - 0.07), 1.0, 0]));
    glass.push(rbox(0.004, 0.2, 0.08, 0.0015, [s * (PX - 0.091), 1.0, 0]));
    // sodium accent: thin vertical stripe on each post face
    for (const z of [-1, 1]) accent.push(rbox(0.012, 0.34, 0.003, 0.001, [x, 1.2, z * 0.0812]));
  }
  // top housing, scan head, cable gland
  steel.push(rbox(1.24, 0.15, 0.34, 0.02, [0, 1.525, 0]));
  steel.push(rbox(0.34, 0.06, 0.2, 0.01, [0, 1.42, 0]));
  steel.push(cyl(0.012, 0.012, 0.05, 10, [-0.45, 1.62, -0.08]));
  // status lamp bezel
  steel.push(cyl(0.031, 0.033, 0.01, HI ? 20 : 10, [0.45, 1.605, 0.06]));
  glass.push(rbox(0.28, 0.004, 0.13, 0.0015, [0, SCANNER.head + 0.002, 0]));
  for (const z of [-1, 1]) accent.push(rbox(1.12, 0.012, 0.003, 0.001, [0, 1.49, z * 0.1712]));
  return { steel: merge(steel), glass: merge(glass), accent: merge(accent), lamp: merge([cyl(0.022, 0.022, 0.026, HI ? 20 : 10, [0.45, 1.623, 0.06])]) };
});

/** Laser curtain: fine vertical lines over a haze, bright at the head, a hot line at the foot. */
const beamTexture = once(() =>
  drawnTexture(
    256,
    256,
    (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, 'rgba(255,255,255,1)');
      v.addColorStop(0.3, 'rgba(255,255,255,0.45)');
      v.addColorStop(0.94, 'rgba(255,255,255,0.22)');
      v.addColorStop(1, 'rgba(255,255,255,0.8)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let x = 3; x < w; x += 9) {
        g.fillStyle = 'rgba(255,255,255,0.32)';
        g.fillRect(x, 0, 1.5, h);
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(0, h - 4, w, 3);
      // fade the sides out
      g.globalCompositeOperation = 'destination-in';
      const s = g.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(0,0,0,0)');
      s.addColorStop(0.12, 'rgba(0,0,0,1)');
      s.addColorStop(0.88, 'rgba(0,0,0,1)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    },
    true,
  ),
);

/** Trapezoid curtain hanging from the head (origin) down to y = -drop. */
function beamGeometry(drop: number) {
  const t = 0.13;
  const b = 0.42;
  const pos = [-t, 0, 0, t, 0, 0, b, -drop, 0, -b, -drop, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 3, 2, 0, 2, 1]);
  g.computeBoundingSphere();
  return g;
}

const C_IDLE = new THREE.Color(BRAND.ember).multiplyScalar(0.35);
const C_SCAN = new THREE.Color(BRAND.sodium);
const C_DONE = new THREE.Color(BRAND.paper);

export type ScannerPose = {
  /** Beam intensity 0..1. */
  scanning?: number | boolean;
  /** Scan complete: lamp turns paper white. */
  done?: boolean | number;
  /** Curtain tilt -1..1 (about 15 degrees each way). */
  sweep?: number;
};

function buildScanner(beamTo: number) {
  const G = scannerGeometry();
  const root = new THREE.Group();
  root.name = 'scannerModel';
  const frame = new THREE.Mesh(G.steel, M('rackUpright'));
  frame.name = 'frame';
  frame.castShadow = HI;
  frame.receiveShadow = true;
  const glass = new THREE.Mesh(G.glass, M('glass'));
  glass.name = 'glass';
  const accent = new THREE.Mesh(G.accent, M('brandPaint'));
  accent.name = 'accent';

  // per-instance materials: each arch has its own beam and lamp state
  const beamMat = new THREE.MeshBasicMaterial({
    color: BRAND.sodium,
    map: beamTexture(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const beam = new THREE.Mesh(beamGeometry(Math.max(0.05, SCANNER.head - beamTo)), beamMat);
  beam.name = 'beam';
  beam.position.y = SCANNER.head;
  beam.renderOrder = 5;

  const lampMat = new THREE.MeshBasicMaterial({ color: C_IDLE.clone(), toneMapped: false });
  const lamp = new THREE.Mesh(G.lamp, lampMat);
  lamp.name = 'status';
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: C_IDLE.clone(),
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.name = 'statusHalo';
  halo.position.set(0.45, 1.626, 0.06);
  halo.scale.setScalar(0.16);
  halo.renderOrder = 6;

  root.add(frame, glass, accent, beam, lamp, halo);
  let last = '';
  const apply = (p: ScannerPose) => {
    const s = clamp01(num(p.scanning, 0));
    const d = num(p.done, 0) > 0.5;
    const sw = Math.max(-1, Math.min(1, p.sweep ?? 0));
    const key = `${s.toFixed(3)}|${d}|${sw.toFixed(3)}`;
    if (key === last) return;
    last = key;
    beamMat.opacity = s;
    beam.visible = s > 0.003;
    beam.rotation.x = sw * 0.26;
    const c = d ? C_DONE : s > 0.02 ? C_SCAN : C_IDLE;
    lampMat.color.copy(c);
    haloMat.color.copy(c);
    haloMat.opacity = d ? 0.85 : s > 0.02 ? 0.45 + 0.4 * s : 0.18;
    halo.scale.setScalar(d ? 0.2 : 0.16);
  };
  root.userData.scannerApply = apply;
  return {
    root,
    apply,
    dispose: () => {
      beam.geometry.dispose();
      beamMat.dispose();
      lampMat.dispose();
      haloMat.dispose();
    },
  };
}

/** Pose a scanner by part name; cheap enough per frame. */
export function poseScanner(root: THREE.Object3D, pose: ScannerPose) {
  const ud = root.userData as { __scanner?: THREE.Object3D | null };
  if (ud.__scanner === undefined) ud.__scanner = root.name === 'scannerModel' ? root : (root.getObjectByName('scannerModel') ?? null);
  (ud.__scanner?.userData.scannerApply as ((p: ScannerPose) => void) | undefined)?.(pose);
}

export type BarcodeScannerProps = JSX.IntrinsicElements['group'] &
  ScannerPose & {
    /** Height (local y) where the curtain ends; default the conveyor top. */
    beamTo?: number;
  };

const BuiltScanner = forwardRef<THREE.Group, BarcodeScannerProps>(function BuiltScanner({ scanning = 0, done = false, sweep = 0, beamTo = CONVEYOR.top, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const model = useMemo(() => buildScanner(beamTo), [beamTo]);
  useEffect(() => model.dispose, [model]);
  useLayoutEffect(() => {
    inner.current.userData.pose = model.apply;
    model.apply({ scanning, done, sweep });
  }, [model, scanning, done, sweep]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const BarcodeScanner = forwardRef<THREE.Group, BarcodeScannerProps>(function BarcodeScanner({ scanning, done, sweep, beamTo, ...rest }, ref) {
  const glb = useAssetModel('scanner'); if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltScanner ref={ref} scanning={scanning} done={done} sweep={sweep} beamTo={beamTo} {...rest} />;
});
