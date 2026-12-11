/**
 * Call `tick` every animation frame, but only while `target` is on or near
 * the screen (half a screen of margin). Far away the loop sleeps, so a
 * section's scroll-synced UI costs nothing while the visitor reads elsewhere.
 * `tick` should itself skip work when nothing it reads has changed.
 */
import { useEffect, type DependencyList, type RefObject } from 'react';

export function useNearFrame(target: RefObject<HTMLElement>, tick: () => void, deps: DependencyList, enabled = true) {
  useEffect(() => {
    const el = target.current;
    if (!enabled || !el) return;
    let raf = 0;
    let near = true;
    const loop = () => {
      raf = 0;
      tick();
      if (near) raf = requestAnimationFrame(loop);
    };
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([e]) => {
              near = e.isIntersecting;
              if (near && !raf) raf = requestAnimationFrame(loop);
            },
            { rootMargin: '50% 0px 50% 0px' },
          );
    io?.observe(el);
    raf = requestAnimationFrame(loop);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
