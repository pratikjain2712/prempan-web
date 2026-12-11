/** Context available to everything rendered inside a HeroObjectScene. */
import { createContext, useContext, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import type { Progress } from './scroll';
import { QUALITY, REDUCED, type Quality } from './quality';

export type SceneInfo = { progress: Progress; quality: Quality; reduced: boolean };

const fallback = { current: 0 };
export const SceneContext = createContext<SceneInfo>({ progress: fallback, quality: QUALITY, reduced: REDUCED });

export const useScene = () => useContext(SceneContext);

/** Call `fn(progress, time, delta)` every frame while the scene is drawn. */
export function useScrub(fn: (p: number, t: number, dt: number) => void) {
  const { progress, reduced } = useScene();
  useFrame((s, dt) => fn(progress.current, reduced ? 0 : s.clock.elapsedTime, dt));
}

/**
 * A paused GSAP timeline (duration normalised to 1) driven by the scene's
 * scroll progress: tween object properties with GSAP and let scroll scrub it.
 * Scrolling back plays it backwards exactly.
 */
export function useSceneTimeline(build: (tl: gsap.core.Timeline) => void, deps: unknown[] = []) {
  const tl = useRef<gsap.core.Timeline | null>(null);
  const key = useRef<unknown[]>([]);
  const { progress } = useScene();
  useFrame(() => {
    const changed = deps.length !== key.current.length || deps.some((d, i) => d !== key.current[i]);
    if (!tl.current || changed) {
      tl.current?.kill();
      const t = gsap.timeline({ paused: true });
      build(t);
      // normalise so progress 0..1 maps to the whole timeline
      if (t.duration() > 0) t.timeScale(t.duration());
      tl.current = t;
      key.current = deps;
    }
    const d = tl.current.duration();
    tl.current.time(progress.current * d, false);
  });
}
