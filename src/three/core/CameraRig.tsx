/**
 * Frames the view from a camera preset and moves between its `from` and
 * `to` poses with scroll progress. Picks the portrait framing when the view
 * is taller than wide, so phones keep the object in frame.
 */
import * as THREE from 'three';
import { useRef } from 'react';
import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { CAMERA, type CameraName, type CameraPose, type CameraPreset } from './presets';
import { useScene } from './SceneContext';

const ease = (t: number) => t * t * (3 - 2 * t);
const tmpT = new THREE.Vector3();

export type CameraRigProps = {
  preset?: CameraName | CameraPreset;
  /** Small idle drift in metres; 0 to disable. */
  drift?: number;
  /** Map scroll progress into the camera move; default whole range. */
  span?: [number, number];
};

export function CameraRig({ preset = 'object', drift = 0.04, span = [0, 1] }: CameraRigProps) {
  const cfg: CameraPreset = typeof preset === 'string' ? CAMERA[preset] : preset;
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const size = useThree((s) => s.size);
  const { progress, reduced } = useScene();
  useFrame((s) => {
    const c = cam.current;
    if (!c) return;
    const portrait = size.height > size.width * 1.05;
    const set = portrait && cfg.portrait ? cfg.portrait : cfg;
    const a: CameraPose = set.from;
    const b: CameraPose = set.to ?? (portrait && cfg.portrait ? cfg.portrait.from : cfg.to) ?? a;
    const raw = (progress.current - span[0]) / Math.max(1e-6, span[1] - span[0]);
    const k = ease(Math.min(1, Math.max(0, raw)));
    const t = reduced ? 0 : s.clock.elapsedTime;
    c.position.set(
      THREE.MathUtils.lerp(a.position[0], b.position[0], k) + Math.sin(t * 0.21) * drift,
      THREE.MathUtils.lerp(a.position[1], b.position[1], k) + Math.sin(t * 0.17 + 1) * drift * 0.5,
      THREE.MathUtils.lerp(a.position[2], b.position[2], k),
    );
    tmpT.set(
      THREE.MathUtils.lerp(a.target[0], b.target[0], k),
      THREE.MathUtils.lerp(a.target[1], b.target[1], k),
      THREE.MathUtils.lerp(a.target[2], b.target[2], k),
    );
    c.lookAt(tmpT);
    const fov = THREE.MathUtils.lerp(a.fov, b.fov, k);
    const aspect = size.width / Math.max(1, size.height);
    if (Math.abs(c.fov - fov) > 1e-3 || Math.abs(c.aspect - aspect) > 1e-3) {
      c.fov = fov;
      c.aspect = aspect;
      c.updateProjectionMatrix();
    }
  });
  return <PerspectiveCamera ref={cam} makeDefault near={0.1} far={80} />;
}
