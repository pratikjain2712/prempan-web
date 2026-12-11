/**
 * The three.js half of HeroObjectScene: drei's <View> into the shared canvas
 * with the camera, lighting and environment rigs. Loaded lazily, so three.js,
 * React Three Fiber and drei stay out of the page's first-load bundle.
 */
import type React from 'react';
import { Suspense, useRef, type ReactNode, type RefObject } from 'react';
import { View } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { CameraRig, type CameraRigProps } from './CameraRig';
import { LightingRig } from './Lighting';
import { StageEnvironment, type EnvironmentProps } from './Environment';
import { SceneContext } from './SceneContext';
import type { Progress } from './scroll';
import type { LightingName } from './presets';
import { QUALITY, REDUCED } from './quality';

export type SceneViewProps = {
  box: RefObject<HTMLDivElement>;
  progress: Progress;
  children: ReactNode;
  lighting: LightingName;
  camera: CameraRigProps['preset'];
  cameraSpan?: CameraRigProps['span'];
  drift?: number;
  environment?: EnvironmentProps;
};

function MarkLive({ el }: { el: RefObject<HTMLDivElement> }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current || !el.current) return;
    done.current = true;
    el.current.classList.add('is-live');
  });
  return null;
}

export default function SceneView({ box, progress, children, lighting, camera, cameraSpan, drift, environment }: SceneViewProps) {
  return (
    <View track={box as unknown as React.MutableRefObject<HTMLElement>} style={{ position: 'absolute', inset: 0 }}>
      <SceneContext.Provider value={{ progress, quality: QUALITY, reduced: REDUCED }}>
        <CameraRig preset={camera} span={cameraSpan} drift={drift} />
        <LightingRig preset={lighting} shadows={environment?.shadow !== false} />
        <StageEnvironment {...environment} />
        <Suspense fallback={null}>{children}</Suspense>
        <MarkLive el={box} />
      </SceneContext.Provider>
    </View>
  );
}
