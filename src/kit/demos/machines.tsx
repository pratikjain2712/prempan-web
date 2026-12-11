/**
 * Kit demos for the machines: PREMPAN truck, forklift and a storage rack
 * segment. Each scene poses its object every frame from scroll progress,
 * through the objects' pose helpers (no React re-render while scrolling).
 */
import { useRef } from 'react';
import { useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Demo } from '../KitApp';
import { useScrub } from '../../three/core/SceneContext';
import { PrempanTruck, poseTruck } from '../../three/objects/PrempanTruck';
import { Forklift, poseForklift } from '../../three/objects/Forklift';
import { StorageRackSegment, setRackHighlight } from '../../three/objects/StorageRackSegment';
import { Pallet } from '../../three/objects/Pallet';
import { CartonStack } from '../../three/objects/SignatureCarton';

/** 2 x 2 signature cartons on the pallet (one instanced stack, 4 draw calls). */
const LOAD = [-0.3, 0.3].flatMap((x) => [-0.2, 0.2].map((z) => ({ position: [x, 0.15, z] as [number, number, number] })));

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0..1 eased ramp of p between a and b. */
const ramp = (p: number, a: number, b: number) => {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* -------------------------------------------------------------- truck -- */
const TRUCK_YAW = -1.76;
/** Where the truck stands: further back and left in landscape so the wide shot holds it. */
const TRUCK_AT = { wide: [-3.9, -3.3], tall: [-2.6, -4.8] } as const;
function TruckScene() {
  const g = useRef<THREE.Group>(null);
  const size = useThree((s) => s.size);
  useScrub((p) => {
    const at = TRUCK_AT[size.height > size.width * 1.05 ? 'tall' : 'wide'];
    const truck = g.current;
    if (!truck) return;
    const doors = ramp(p, 0.04, 0.38) * (1 - ramp(p, 0.46, 0.66));
    const drive = ramp(p, 0.7, 1) * 1.3; // metres forward
    truck.position.set(at[0] + Math.sin(TRUCK_YAW) * drive, 0, at[1] + Math.cos(TRUCK_YAW) * drive);
    poseTruck(truck, { doors, wheelSpin: drive / 0.47, lights: 0.3 + 0.7 * ramp(p, 0.56, 0.7) });
  });
  return <PrempanTruck ref={g} rotation-y={TRUCK_YAW} />;
}

/* ----------------------------------------------------------- forklift -- */
const FORK_YAW = -0.55;
function ForkliftScene() {
  const g = useRef<THREE.Group>(null);
  useScrub((p, t) => {
    const f = g.current;
    if (!f) return;
    const drive = (1 - ramp(p, 0, 0.35)) * -1.4; // arrives from behind
    f.position.set(-1.05 + Math.sin(FORK_YAW) * drive, 0, 0.2 + Math.cos(FORK_YAW) * drive);
    const lift = ramp(p, 0.42, 0.9);
    poseForklift(f, {
      lift,
      tilt: ramp(p, 0.36, 0.46) * 0.6 - ramp(p, 0.9, 1) * 0.6,
      wheelSpin: drive / 0.3,
      beacon: 0.5 + 0.5 * Math.sin(t * 6),
    });
  });
  return (
    <Forklift
      ref={g}
      rotation-y={FORK_YAW}
      load={
        <group position={[0, 0, 0.52]}>
          <Pallet />
          <CartonStack items={LOAD} />
        </group>
      }
    />
  );
}

/* --------------------------------------------------------------- rack -- */
function RackScene() {
  const g = useRef<THREE.Group>(null);
  useScrub((p) => {
    // tag lights level by level, bottom to top
    const i = Math.min(2, Math.floor(clamp01((p - 0.08) / 0.84) * 3));
    setRackHighlight(g.current, p < 0.08 ? -1 : i);
  });
  return <StorageRackSegment ref={g} position={[-1.6, 0, -2.0]} rotation-y={-0.32} filled={[0, 2]} />;
}

export const machineDemos: Demo[] = [
  {
    id: 'truck',
    name: 'PREMPAN truck',
    camera: 'vehicle',
    floor: 7,
    note: 'Scroll: the rear doors swing open and close again, the tail lamps come up and the truck pulls forward.',
    scene: <TruckScene />,
  },
  {
    id: 'forklift',
    name: 'Forklift',
    camera: 'machine',
    floor: 4.5,
    note: 'Scroll: the forklift rolls in, tilts its mast back and lifts the pallet to 1.8 m.',
    scene: <ForkliftScene />,
  },
  {
    id: 'rack',
    name: 'Storage rack segment',
    camera: 'machine',
    floor: 4.5,
    note: 'Scroll: the location tag on each beam level lights up in turn, bottom to top.',
    scene: <RackScene />,
  },
];
