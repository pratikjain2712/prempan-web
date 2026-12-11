/**
 * HeroObjectScene: a box on the page that shows one hero object with the
 * shared lighting, camera and minimal environment. Put it anywhere in a
 * section; its children are three.js objects (SignatureCarton, Forklift...).
 *
 *   <HeroObjectScene camera="object" lighting="sodiumNight" range="pass">
 *     <SignatureCarton />
 *   </HeroObjectScene>
 *
 * Scroll progress comes from GSAP ScrollTrigger on `track` (default: the box
 * itself). A poster shows until the first frame is drawn, and stays if WebGL
 * is unavailable.
 */
import type React from 'react';
import { Suspense, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { View } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { CameraRig, type CameraRigProps } from './CameraRig';
import { LightingRig } from './Lighting';
import { StageEnvironment, type EnvironmentProps } from './Environment';
import { SceneContext } from './SceneContext';
import { useSectionProgress, type Range } from './scroll';
import type { LightingName } from './presets';
import { QUALITY, REDUCED } from './quality';

export type HeroObjectSceneProps = {
  children: ReactNode;
  lighting?: LightingName;
  camera?: CameraRigProps['preset'];
  cameraSpan?: CameraRigProps['span'];
  drift?: number;
  environment?: EnvironmentProps;
  /** Which element's scroll drives progress; defaults to the scene box. */
  track?: RefObject<HTMLElement>;
  range?: Range;
  /** Progress shown under reduced motion. */
  still?: number;
  className?: string;
  style?: CSSProperties;
  /** Shown until the scene draws, and if WebGL is missing. */
  poster?: ReactNode;
  label?: string;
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

export function HeroObjectScene({
  children,
  lighting = 'sodiumNight',
  camera = 'object',
  cameraSpan,
  drift,
  environment,
  track,
  range = 'pass',
  still = 1,
  className = '',
  style,
  poster,
  label,
}: HeroObjectSceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const progress = useSectionProgress(track ?? box, range, still);
  return (
    <div ref={box} className={`scene ${className}`} style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {poster && <div className="scene-poster">{poster}</div>}
      <View track={box as unknown as React.MutableRefObject<HTMLElement>} style={{ position: 'absolute', inset: 0 }}>
        <SceneContext.Provider value={{ progress, quality: QUALITY, reduced: REDUCED }}>
          <CameraRig preset={camera} span={cameraSpan} drift={drift} />
          <LightingRig preset={lighting} shadows={environment?.shadow !== false} />
          <StageEnvironment {...environment} />
          <Suspense fallback={null}>{children}</Suspense>
          <MarkLive el={box} />
        </SceneContext.Provider>
      </View>
    </div>
  );
}
