/**
 * Kit demos for the fulfilment-line objects: signature carton, pallet,
 * conveyor and scanner arch. Each scene is scrubbed by scroll progress.
 */
import * as THREE from 'three';
import { useRef } from 'react';
import type { Demo } from '../KitApp';
import { useScrub } from '../../three/core/SceneContext';
import { SignatureCarton, poseCarton } from '../../three/objects/SignatureCarton';
import { Pallet, posePallet } from '../../three/objects/Pallet';
import { Conveyor, CONVEYOR, poseConveyor } from '../../three/objects/Conveyor';
import { BarcodeScanner, poseScanner } from '../../three/objects/BarcodeScanner';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Flaps close, the tape runs along the seam, the label goes on. */
function CartonScene() {
  const box = useRef<THREE.Group>(null);
  useScrub((p, t) => {
    const g = box.current;
    if (!g) return;
    poseCarton(g, { open: 1 - win(p, 0.06, 0.42), taped: win(p, 0.46, 0.7), labelled: win(p, 0.74, 0.9) });
    g.rotation.y = -0.35 + ease(p) * 0.5 + Math.sin(t * 0.3) * 0.02;
  });
  return <SignatureCarton ref={box} open={1} taped={0} labelled={0} />;
}

/** Cartons drop onto the pallet layer by layer, then the film winds up. */
function PalletScene() {
  const pal = useRef<THREE.Group>(null);
  useScrub((p) => {
    if (!pal.current) return;
    posePallet(pal.current, { load: win(p, 0.04, 0.5) * 3, wrapped: ease(win(p, 0.55, 0.92)) });
    pal.current.rotation.y = -0.5 + p * 0.35;
  });
  return <Pallet ref={pal} load={0} layers={3} wrapped={0} />;
}

/** A carton rides the rollers across the segment; rollers turn with it. */
function ConveyorScene() {
  const belt = useRef<THREE.Group>(null);
  const box = useRef<THREE.Group>(null);
  useScrub((p) => {
    const x = -1.15 + ease(p) * 2.3;
    if (box.current) box.current.position.x = x;
    if (belt.current) poseConveyor(belt.current, { offset: x });
  });
  return (
    <group rotation-y={-0.25}>
      <Conveyor ref={belt} length={3} glow />
      <SignatureCarton ref={box} position={[-1.15, CONVEYOR.top, 0]} />
    </group>
  );
}

/** The carton passes through the arch: the curtain sweeps it, then the lamp shows done. */
function ScannerScene() {
  const belt = useRef<THREE.Group>(null);
  const arch = useRef<THREE.Group>(null);
  const box = useRef<THREE.Group>(null);
  useScrub((p, t) => {
    const x = -0.78 + ease(win(p, 0.05, 0.95)) * 1.56;
    if (box.current) box.current.position.x = x;
    if (belt.current) poseConveyor(belt.current, { offset: x });
    // the carton is 0.6 m long; the curtain is at x = 0
    const inside = clamp01(1 - (Math.abs(x) - 0.25) / 0.2);
    const done = x > 0.4;
    if (arch.current) poseScanner(arch.current, { scanning: done ? 0 : Math.max(0.15, inside), done, sweep: Math.sin(t * 3.2) * inside });
  });
  return (
    <group rotation-y={-0.35}>
      <Conveyor ref={belt} length={2.2} />
      <BarcodeScanner ref={arch} rotation-y={Math.PI / 2} />
      <SignatureCarton ref={box} position={[-0.78, CONVEYOR.top, 0]} />
    </group>
  );
}

export const cartonDemos: Demo[] = [
  {
    id: 'carton',
    name: 'Signature carton',
    camera: 'object',
    note: 'Scroll: the flaps close, PREMPAN tape runs along the seam, then the shipping label goes on.',
    scene: <CartonScene />,
  },
  {
    id: 'pallet',
    name: 'Pallet and load',
    camera: 'machine',
    note: 'Scroll: three interlocked layers of signature cartons land on the pallet, then stretch film winds up the stack.',
    scene: <PalletScene />,
  },
  {
    id: 'conveyor',
    name: 'Roller conveyor',
    camera: 'machine',
    note: 'Scroll: a carton rides across the 3 m segment; the rollers turn with it.',
    scene: <ConveyorScene />,
  },
  {
    id: 'scanner',
    name: 'Barcode scanner arch',
    camera: 'machine',
    note: 'Scroll: the carton passes through the sodium light curtain, then the status lamp turns white.',
    scene: <ScannerScene />,
  },
];
