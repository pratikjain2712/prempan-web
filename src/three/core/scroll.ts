/**
 * GSAP ScrollTrigger foundation. Sections report a 0..1 progress that scenes
 * read every frame; nothing hijacks the scroll. Progress lives in a ref so
 * scrolling never re-renders React.
 */
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { REDUCED } from './quality';

gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger };

// Web fonts change text height and so every section's position: recompute
// trigger positions once they have loaded.
if (typeof document !== 'undefined' && document.fonts) {
  void document.fonts.ready.then(() => ScrollTrigger.refresh());
}

/**
 * 'pin': 0 when the section's top reaches the viewport top, 1 when its
 *        bottom reaches the viewport bottom (sticky / pinned sections).
 * 'pass': 0 when the section enters at the bottom, 1 when it leaves at the top.
 * 'enter': 0 when it enters at the bottom, 1 when its top reaches the top.
 */
export type Range = 'pin' | 'pass' | 'enter';
const RANGES: Record<Range, [string, string]> = {
  pin: ['top top', 'bottom bottom'],
  pass: ['top bottom', 'bottom top'],
  enter: ['top bottom', 'top top'],
};

export type Progress = MutableRefObject<number>;

/**
 * Progress of `target` through the viewport. With reduced motion the value
 * is fixed at `still`, so scenes show one finished pose.
 */
export function useSectionProgress(target: RefObject<HTMLElement>, range: Range = 'pass', still = 1): Progress {
  const p = useRef(REDUCED ? still : 0);
  // useEffect (not layout): a parent's ref (e.g. a section passed as `track`)
  // is attached after its children's layout effects. Retry for a few frames
  // in case the element still isn't there.
  useEffect(() => {
    if (REDUCED) return;
    let st: ScrollTrigger | null = null;
    let raf = 0;
    let tries = 0;
    const [start, end] = RANGES[range];
    const bind = () => {
      const el = target.current;
      if (!el) {
        if (tries++ < 30) raf = requestAnimationFrame(bind);
        return;
      }
      st = ScrollTrigger.create({
        trigger: el,
        start,
        end,
        onUpdate: (s) => (p.current = s.progress),
        onRefresh: (s) => (p.current = s.progress),
      });
    };
    bind();
    return () => {
      cancelAnimationFrame(raf);
      st?.kill();
    };
  }, [target, range]);
  return p;
}

/**
 * Scrubbed GSAP timeline for DOM elements (copy fades, counters) tied to a
 * section. `build` receives a paused timeline of total duration 1.
 */
export function useScrollTimeline(target: RefObject<HTMLElement>, build: (tl: gsap.core.Timeline) => void, range: Range = 'pass') {
  useEffect(() => {
    const el = target.current;
    if (!el || REDUCED) return;
    const [start, end] = RANGES[range];
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start, end, scrub: 0.6 } });
      build(tl);
    }, el);
    return () => ctx.revert();
    // build is expected to be stable for the section's lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, range]);
}

/** Refresh trigger positions after fonts or late layout changes. */
export function refreshScroll() {
  ScrollTrigger.refresh();
}
