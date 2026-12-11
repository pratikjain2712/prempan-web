/**
 * Kit demos for the carton journey: the whole JourneyScene (sized like the
 * homepage's view) and the packing station on its own.
 */
import * as THREE from 'three';
import { useRef } from 'react';
import type { Demo } from '../KitApp';
import type { CameraName } from '../../three/core';
import { useScrub } from '../../three/core/SceneContext';
import JourneyScene from '../../three/scenes/JourneyScene';
import { JOURNEY_CAMERA } from '../../three/scenes/journey/camera';
import { PackingStation, PACKING, posePackingStation } from '../../three/objects/PackingStation';
import { SignatureCarton, poseCarton } from '../../three/objects/SignatureCarton';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const win = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** The work light comes on, the printer prints, the label goes on the carton. */
function PackingScene() {
  const st = useRef<THREE.Group>(null);
  const box = useRef<THREE.Group>(null);
  useScrub((p) => {
    if (st.current) posePackingStation(st.current, { light: win(p, 0.05, 0.3), printing: win(p, 0.45, 0.5) * (1 - win(p, 0.62, 0.7)) });
    if (box.current) poseCarton(box.current, { open: 0, taped: win(p, 0.3, 0.55), labelled: win(p, 0.6, 0.8) });
    if (st.current) st.current.rotation.y = -0.45 + p * 0.3;
  });
  return (
    <group ref={st}>
      <PackingStation light={0} />
      <SignatureCarton ref={box} position={[-0.05, PACKING.top, 0.02]} taped={0} labelled={0} />
    </group>
  );
}

export const journeyDemos: Demo[] = [
  {
    id: 'journey',
    name: 'Carton journey (scene)',
    camera: JOURNEY_CAMERA as unknown as CameraName,
    background: 'transparent',
    floor: 0,
    shadow: false,
    still: 0.72,
    note: 'Scroll: the signature carton is received on the conveyor, scanned (curtain, lamp, OK tick), stored on a flow-rack lane (location light), picked (pick light, lifted out), packed (flaps, void fill, PREMPAN tape, shipping label) and dispatched toward the warm dock door.',
    scene: <JourneyScene />,
  },
  {
    id: 'packingStation',
    name: 'Packing station',
    camera: 'machine',
    note: 'Scroll: the work light comes on, PREMPAN tape runs over the carton, the printer prints and the shipping label goes on.',
    scene: <PackingScene />,
  },
];
