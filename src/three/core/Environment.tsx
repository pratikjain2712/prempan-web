/**
 * The minimal supporting environment shared by every hero object: a floor
 * disc that fades into the background, an optional soft shadow and haze.
 * Never a full warehouse.
 */
import * as THREE from 'three';
import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BACKGROUND_COLOR, type Background } from './presets';
import { floorTexture } from './textures';
import { SURFACE } from './palette';
import { QUALITY } from './quality';

export type EnvironmentProps = {
  background?: Background;
  /** Floor disc radius in metres; 0 hides it. */
  floor?: number;
  /** Soft contact shadow under the object. */
  shadow?: boolean;
  /** Distance fog in the background colour. */
  haze?: boolean;
};

/**
 * A soft studio reflection (built in code, no download) so metal and glass
 * have something to reflect. Desktop only: phone materials are Lambert.
 */
let envTex: THREE.Texture | null = null;
function studioEnvironment(gl: THREE.WebGLRenderer) {
  if (envTex) return envTex;
  const pm = new THREE.PMREMGenerator(gl);
  envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return envTex;
}

export function StageEnvironment({ background = 'transparent', floor = 3, shadow = true, haze = true }: EnvironmentProps) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  useMemo(() => {
    if (QUALITY !== 'high') return;
    scene.environment = studioEnvironment(gl);
    // keep reflections subtle so the night lighting still leads
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.35;
  }, [scene, gl]);
  const bg = background === 'transparent' ? null : BACKGROUND_COLOR[background];
  useMemo(() => {
    scene.background = bg ? new THREE.Color(bg) : null;
    scene.fog = haze && bg ? new THREE.Fog(bg, 8, 22) : null;
  }, [scene, bg, haze]);
  const floorMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: SURFACE.concrete,
        alphaMap: floorTexture(),
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  return (
    <>
      {floor > 0 && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.001} material={floorMat} renderOrder={-1}>
          <circleGeometry args={[floor, 48]} />
        </mesh>
      )}
      {floor > 0 && QUALITY === 'high' && (
        // receives the key light's real shadow on desktop
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[floor, 48]} />
          <shadowMaterial transparent opacity={0.45} />
        </mesh>
      )}
      {shadow && (
        <ContactShadows
          position={[0, 0.002, 0]}
          scale={floor * 1.6 || 6}
          blur={2.4}
          far={2.5}
          opacity={0.55}
          resolution={QUALITY === 'high' ? 512 : 256}
          frames={QUALITY === 'high' ? Infinity : 1}
          color="#000000"
        />
      )}
    </>
  );
}
