/**
 * The single WebGL canvas for the whole page. It sits fixed behind the
 * content; each HeroObjectScene draws into its own on-page box through
 * drei's <View>, and only while that box is on screen. One renderer, one
 * set of compiled materials, so moving between sections never loads a new
 * app or a new GL context.
 */
import { Canvas } from '@react-three/fiber';
import { View } from '@react-three/drei';
import * as THREE from 'three';
import { QUALITY } from './quality';

export function SceneCanvas({ onLost }: { onLost?: () => void }) {
  const high = QUALITY === 'high';
  return (
    <Canvas
      className="gl"
      eventSource={document.body}
      eventPrefix="client"
      dpr={high ? [1, 1.75] : [1, 1.5]}
      shadows={high ? { type: THREE.PCFSoftShadowMap } : false}
      gl={{ antialias: high, alpha: true, powerPreference: 'high-performance', stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.setClearColor(0x000000, 0);
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onLost?.();
        });
      }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <View.Port />
    </Canvas>
  );
}
