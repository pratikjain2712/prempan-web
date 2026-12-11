/**
 * Roller conveyor segment: two pressed-steel C-channel side rails, zinc
 * rollers at 100 mm pitch, leg frames with cross braces and rubber feet,
 * and an optional sodium edge line along both rails.
 *
 * Runs along x, centred on the origin; 0.8 m wide; roller tops at
 * CONVEYOR.top (0.784 m), which is where a carton's base sits.
 * Draw calls: 4 (frame, rollers instanced, feet, glow line).
 *
 * Named parts: frame, rollers (InstancedMesh), feet, glow.
 * Props: length (m), offset (m of belt travel), speed (m/s, adds motion
 * over time), glow. Per frame: poseConveyor(group, { offset }).
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { M } from '../core/materials';
import { useAssetModel } from '../core/useAssetModel';
import { useScene } from '../core/SceneContext';
import { HI, cyl, merge, rbox, tidy } from './fulfilmentParts';

const RADIUS = 0.024;
const PITCH = 0.1;
const AXLE_Y = 0.76;
const HALF_IN = 0.37; // inner face of the rails
export const CONVEYOR = { width: 0.8, top: AXLE_Y + RADIUS, pitch: PITCH } as const;

/** Zinc roller along z with chamfered ends and two O-ring grooves. */
const rollerGeometry = (() => {
  let g: THREE.BufferGeometry | null = null;
  return () => {
    if (g) return g;
    const r = RADIUS;
    const e = HALF_IN - 0.004;
    const groove = (y: number) => [
      new THREE.Vector2(r, y - 0.005),
      new THREE.Vector2(r - 0.0018, y - 0.003),
      new THREE.Vector2(r - 0.0018, y + 0.003),
      new THREE.Vector2(r, y + 0.005),
    ];
    const prof = [
      new THREE.Vector2(0, -e),
      new THREE.Vector2(r - 0.004, -e),
      new THREE.Vector2(r, -e + 0.004),
      ...groove(-e + 0.05),
      ...groove(e - 0.05),
      new THREE.Vector2(r, e - 0.004),
      new THREE.Vector2(r - 0.004, e),
      new THREE.Vector2(0, e),
    ];
    const lathe = tidy(new THREE.LatheGeometry(prof, HI ? 24 : 12));
    lathe.computeVertexNormals();
    // A faint seam pattern in the normals: rotation reads in the highlights.
    const p = lathe.getAttribute('position');
    const n = lathe.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      if (Math.hypot(x, z) < r * 0.8) continue;
      const phi = Math.atan2(x, z);
      const k = 0.2 * Math.sin(phi * 5) + (Math.cos(phi) > 0.97 ? 0.25 : 0);
      const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).addScaledVector(new THREE.Vector3(Math.cos(phi), 0, -Math.sin(phi)), k).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    lathe.rotateX(Math.PI / 2);
    g = lathe;
    return g;
  };
})();

const frameCache = new Map<number, { frame: THREE.BufferGeometry; feet: THREE.BufferGeometry; glow: THREE.BufferGeometry; count: number }>();

function frameGeometry(L: number) {
  const hit = frameCache.get(L);
  if (hit) return hit;
  const steel: THREE.BufferGeometry[] = [];
  const feet: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const count = Math.max(2, Math.floor((L - 0.06) / PITCH) + 1);
  const x0 = -((count - 1) * PITCH) / 2;
  for (const s of [-1, 1]) {
    const zc = s * (HALF_IN + 0.0025);
    // C-channel: web, flanges facing out, return lips
    steel.push(rbox(L, 0.12, 0.005, 0.0015, [0, 0.71, zc]));
    for (const y of [0.7675, 0.6525]) steel.push(rbox(L, 0.005, 0.034, 0.0018, [0, y, s * (HALF_IN + 0.017)]));
    steel.push(rbox(L, 0.016, 0.004, 0.0015, [0, 0.759, s * (HALF_IN + 0.032)]));
    steel.push(rbox(L, 0.016, 0.004, 0.0015, [0, 0.661, s * (HALF_IN + 0.032)]));
    // axle nuts on the outside of the web
    for (let i = 0; i < count; i++) steel.push(cyl(0.0085, 0.0085, 0.006, 6, [x0 + i * PITCH, AXLE_Y, s * (HALF_IN + 0.008)], [Math.PI / 2, 0, Math.PI / 6]));
    // sodium edge line on the outer lip
    glow.push(rbox(L, 0.004, 0.004, 0.001, [0, 0.7692, s * (HALF_IN + 0.0335)]));
  }
  // end ties under the rollers
  for (const x of [-L / 2 + 0.03, L / 2 - 0.03]) steel.push(rbox(0.04, 0.04, HALF_IN * 2 - 0.004, 0.003, [x, 0.675, 0]));
  // leg frames: ends plus one every 1.5 m
  const bays = Math.max(1, Math.ceil((L - 0.24) / 1.5));
  for (let b = 0; b <= bays; b++) {
    const x = -L / 2 + 0.12 + ((L - 0.24) * b) / bays;
    for (const s of [-1, 1]) {
      const z = s * (HALF_IN - 0.024);
      steel.push(rbox(0.045, 0.62, 0.045, 0.004, [x, 0.04 + 0.31, z]));
      steel.push(rbox(0.09, 0.08, 0.006, 0.002, [x, 0.66, s * (HALF_IN - 0.003)])); // bolt plate
      steel.push(cyl(0.008, 0.008, 0.04, 8, [x, 0.03, z])); // levelling screw
      feet.push(cyl(0.034, 0.04, 0.014, HI ? 18 : 10, [x, 0.007, z]));
    }
    steel.push(rbox(0.035, 0.035, HALF_IN * 2 - 0.096, 0.003, [x, 0.2, 0]));
    steel.push(rbox(0.03, 0.03, HALF_IN * 2 - 0.096, 0.003, [x, 0.6, 0]));
  }
  // lower tie between leg frames keeps the stand rigid
  steel.push(rbox(L - 0.24, 0.03, 0.03, 0.003, [0, 0.2, 0]));
  const out = { frame: merge(steel), feet: merge(feet), glow: merge(glow), count };
  frameCache.set(L, out);
  return out;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _z = new THREE.Vector3(0, 0, 1);

function buildConveyor(L: number) {
  const G = frameGeometry(L);
  const root = new THREE.Group();
  root.name = 'conveyorModel';
  const frame = new THREE.Mesh(G.frame, M('steelDark'));
  frame.name = 'frame';
  frame.castShadow = HI;
  frame.receiveShadow = true;
  const feet = new THREE.Mesh(G.feet, M('rubber'));
  feet.name = 'feet';
  const glow = new THREE.Mesh(G.glow, M('sodiumLight'));
  glow.name = 'glow';
  const rollers = new THREE.InstancedMesh(rollerGeometry(), M('steelBare'), G.count);
  rollers.name = 'rollers';
  rollers.castShadow = HI;
  rollers.receiveShadow = true;
  rollers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const x0 = -((G.count - 1) * PITCH) / 2;
  let last = NaN;
  const setOffset = (metres: number) => {
    if (metres === last) return;
    last = metres;
    _q.setFromAxisAngle(_z, -metres / RADIUS);
    for (let i = 0; i < G.count; i++) rollers.setMatrixAt(i, _m.compose(_p.set(x0 + i * PITCH, AXLE_Y, 0), _q, _one));
    rollers.instanceMatrix.needsUpdate = true;
  };
  setOffset(0);
  rollers.computeBoundingSphere();
  rollers.userData.setOffset = setOffset;
  root.add(frame, feet, glow, rollers);
  root.userData.conveyorOffset = setOffset;
  return { root, glow, setOffset };
}

/** Turn the rollers to `offset` metres of travel (by part name). */
export function poseConveyor(root: THREE.Object3D, pose: { offset?: number }) {
  const ud = root.userData as { __rollers?: THREE.Object3D | null };
  if (ud.__rollers === undefined) ud.__rollers = root.getObjectByName('rollers') ?? null;
  (ud.__rollers?.userData.setOffset as ((m: number) => void) | undefined)?.(pose.offset ?? 0);
}

export type ConveyorProps = JSX.IntrinsicElements['group'] & {
  /** Length in metres (default 3). */
  length?: number;
  /** Belt travel in metres; rollers turn so their tops move +x by this much. */
  offset?: number;
  /** Extra travel in m/s, added over time (0 = still). */
  speed?: number;
  /** Sodium line along the top of both rails. */
  glow?: boolean;
};

const BuiltConveyor = forwardRef<THREE.Group, ConveyorProps>(function BuiltConveyor({ length = 3, offset = 0, speed = 0, glow = false, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const L = Math.round(Math.max(0.6, length) * 100) / 100;
  const model = useMemo(() => buildConveyor(L), [L]);
  const { reduced } = useScene();
  useLayoutEffect(() => {
    model.glow.visible = glow;
    model.setOffset(offset);
    inner.current.userData.pose = (p: { offset?: number }) => model.setOffset(p.offset ?? 0);
  }, [model, glow, offset]);
  useFrame((s) => {
    if (speed && !reduced) model.setOffset(offset + speed * s.clock.elapsedTime);
  });
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const Conveyor = forwardRef<THREE.Group, ConveyorProps>(function Conveyor({ length, offset, speed, glow, ...rest }, ref) {
  const glb = useAssetModel('conveyor'); if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltConveyor ref={ref} length={length} offset={offset} speed={speed} glow={glow} {...rest} />;
});

