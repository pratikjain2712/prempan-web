/**
 * The single WebGL canvas for the whole page. It sits fixed behind the
 * content; each HeroObjectScene draws into its own on-page box through
 * drei's <View>, and only while that box is on screen. One renderer, one
 * set of compiled materials, so moving between sections never loads a new
 * app or a new GL context.
 */
import { useEffect } from 'react';
import { Canvas, useStore } from '@react-three/fiber';
import { View } from '@react-three/drei';
import * as THREE from 'three';
import { QUALITY } from './quality';
import { onSceneActivity } from './activity';

/**
 * Runs the render loop only while a scene box is on or near the screen
 * (see activity.ts). While paused nothing runs per frame: no useFrame
 * callbacks, no draws. The clock keeps real time, so idle motion resumes
 * where it would have been.
 */
function LoopGate() {
  const store = useStore();
  useEffect(() => {
    let near = true;
    const apply = () => {
      const s = store.getState();
      if (near) {
        if (s.frameloop !== 'always') s.set({ frameloop: 'always' });
        s.invalidate();
      } else if (s.frameloop !== 'demand') {
        s.set({ frameloop: 'demand' });
        // Nothing is near: wipe the last drawn frame so no stale view lingers after a jump.
        s.gl.setScissorTest(false);
        s.gl.clear();
      }
    };
    const offActivity = onSceneActivity((on) => {
      near = on;
      apply();
    });
    // The Canvas resets frameloop to 'always' when it reconfigures (e.g. on resize): pause again.
    const offStore = store.subscribe((s, prev) => {
      if (!near && s.frameloop === 'always' && prev.frameloop !== 'always') apply();
    });
    return () => {
      offActivity();
      offStore();
    };
  }, [store]);
  return null;
}

export function SceneCanvas({ onLost }: { onLost?: () => void }) {
  const high = QUALITY === 'high';
  return (
    <Canvas
      className="gl"
      eventSource={document.body}
      eventPrefix="client"
      dpr={high ? [1, 1.75] : [1, 1.5]}
      shadows={high ? { type: THREE.PCFSoftShadowMap } : false}
      // Phones and weak machines: let the browser pick the power-saving GPU path.
      gl={{ antialias: high, alpha: true, powerPreference: high ? 'high-performance' : 'default', stencil: false }}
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
      <LoopGate />
      <View.Port />
    </Canvas>
  );
}
