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
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { CameraRigProps } from './CameraRig';
import type { EnvironmentProps } from './Environment';
import { useSectionProgress, type Range } from './scroll';
import type { LightingName } from './presets';
import { scheduleSceneMount, trackSceneBox } from './activity';

// three.js, React Three Fiber and drei load with this, after first paint.
const SceneView = lazy(() => import('./SceneView'));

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
  // Lets the shared canvas pause its render loop while no scene is near the screen.
  useEffect(() => (box.current ? trackSceneBox(box.current) : undefined), []);
  // Build the scene when it gets near, or earlier when the page is idle (one scene at a time).
  const [mounted, setMounted] = useState(false);
  useEffect(() => (box.current ? scheduleSceneMount(box.current, () => setMounted(true)) : undefined), []);
  // The poster image (a CSS background gated on .is-near) loads only when the
  // scene is within ~1.5 screens, so below-the-fold posters never compete
  // with the hero picture on page load. Once near, it stays loaded.
  // The class is added directly, not through React state: a re-render would
  // rewrite className and wipe the .is-live class SceneView adds on the first
  // drawn frame, leaving the poster over a running scene.
  const hasPoster = !!poster;
  useEffect(() => {
    const el = box.current;
    if (!el || !hasPoster) return;
    const mark = () => el.classList.add('is-near');
    if (typeof IntersectionObserver === 'undefined') {
      mark();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          mark();
          io.disconnect();
        }
      },
      { rootMargin: '150% 0px 150% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasPoster]);
  return (
    <div ref={box} className={`scene ${className}`} style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {poster && <div className="scene-poster">{poster}</div>}
      {mounted && (
        <Suspense fallback={null}>
          <SceneView box={box} progress={progress} lighting={lighting} camera={camera} cameraSpan={cameraSpan} drift={drift} environment={environment}>
            {children}
          </SceneView>
        </Suspense>
      )}
    </div>
  );
}
