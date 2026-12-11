/*
 * One rAF-throttled scroll/resize loop for the page UI, plus in-page
 * navigation that moves focus to the target section's heading.
 */
type Fn = () => void;
const subs = new Set<Fn>();
let queued = false;

function run() {
  queued = false;
  subs.forEach((f) => f());
}
function queue() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(run);
  }
}

/** Call `fn` on every scroll/resize frame (and once now). Returns an unsubscribe. */
export function onScrollFrame(fn: Fn) {
  if (subs.size === 0) {
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
  }
  subs.add(fn);
  fn();
  return () => {
    subs.delete(fn);
    if (subs.size === 0) {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    }
  };
}

/** Same measure the 3D engine uses: 0 when the top meets the viewport top, 1 when the bottom meets the viewport bottom. */
export function trackProgress(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const travel = r.height - window.innerHeight;
  if (travel <= 0) return Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
  return Math.min(1, Math.max(0, -r.top / travel));
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scroll to a section and move keyboard focus to its heading. */
export function goTo(id: string, updateHash = true) {
  const section = document.getElementById(id);
  if (!section) return;
  const target = section.querySelector<HTMLElement>('h1, h2') ?? section;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  section.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
  if (updateHash) history.replaceState(null, '', id === 'top' ? location.pathname + location.search : `#${id}`);
}

/** Delegate clicks on same-page links (href="#id") to goTo. */
export function bindInPageLinks() {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    if (!a) return;
    const id = a.getAttribute('href')!.slice(1);
    if (!id || !document.getElementById(id)) return;
    e.preventDefault();
    goTo(id);
  };
  document.addEventListener('click', onClick);

  // Direct loads of /#section: the page is rendered by script and sections
  // reach their final heights only once fonts load, so the browser's own jump
  // to the fragment lands at the top or short. Land again as the layout
  // settles, unless the reader has started scrolling.
  let id = '';
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* ignore */
  }
  let stopped = !id || !document.getElementById(id);
  const stop = () => (stopped = true);
  const land = () => {
    if (!stopped) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  };
  const userEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  if (!stopped) {
    userEvents.forEach((t) => window.addEventListener(t, stop, { passive: true, once: true }));
    land();
    requestAnimationFrame(land);
    void document.fonts?.ready.then(() => requestAnimationFrame(land));
    window.addEventListener('load', land, { once: true });
    window.setTimeout(stop, 4000);
  }
  return () => {
    document.removeEventListener('click', onClick);
    stopped = true;
    userEvents.forEach((t) => window.removeEventListener(t, stop));
    window.removeEventListener('load', land);
  };
}
