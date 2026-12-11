/**
 * Which scene boxes are on or near the screen. HeroObjectScene reports its
 * box here (IntersectionObserver, half a screen of margin); SceneCanvas stops
 * the render loop while none is near, so reading the text-only sections
 * costs no GPU or per-frame scene work. No three.js imports: this sits on
 * the page's first-load path.
 */
type Listener = (anyNear: boolean) => void;

const near = new Set<Element>();
const listeners = new Set<Listener>();
let io: IntersectionObserver | null = null;

const emit = () => listeners.forEach((f) => f(near.size > 0));

function observer() {
  if (io || typeof IntersectionObserver === 'undefined') return io;
  io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) near.add(e.target);
        else near.delete(e.target);
      }
      emit();
    },
    { rootMargin: '50% 0px 50% 0px' },
  );
  return io;
}

/** Track a scene box; returns an unsubscribe. Without IntersectionObserver the box counts as always near. */
export function trackSceneBox(el: Element) {
  const o = observer();
  if (o) o.observe(el);
  else near.add(el);
  emit();
  return () => {
    o?.unobserve(el);
    near.delete(el);
    emit();
  };
}

/** Called with true/false whenever any scene box comes near or all leave; called once now. */
export function onSceneActivity(fn: Listener) {
  listeners.add(fn);
  fn(near.size > 0);
  return () => {
    listeners.delete(fn);
  };
}

/*
 * Staggered scene start-up. Building a scene (geometry, canvas textures)
 * takes main-thread time; doing all seven at once right after first paint is
 * one long freeze on a phone. A scene mounts at once when its box is within
 * two screens, otherwise in the next idle slot, one scene per slot.
 */
const queue: (() => void)[] = [];
let pumping = false;
const idle = (cb: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout: 2000 });
  else setTimeout(cb, 200);
};
function pump() {
  if (pumping || !queue.length) return;
  pumping = true;
  // a short gap so the previous scene's lazy chunk can arrive and build first
  setTimeout(
    () =>
      idle(() => {
        pumping = false;
        queue.shift()?.();
        pump();
      }),
    250,
  );
}

/** Calls `mount` once: when `el` comes within two screens, or in its idle turn. Returns a cancel. */
export function scheduleSceneMount(el: Element, mount: () => void) {
  let done = false;
  const io =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([e]) => e.isIntersecting && go(), { rootMargin: '200% 0px 200% 0px' });
  const cleanup = () => {
    io?.disconnect();
    const i = queue.indexOf(go);
    if (i >= 0) queue.splice(i, 1);
  };
  function go() {
    if (done) return;
    done = true;
    cleanup();
    mount();
  }
  if (!io) {
    go();
    return () => {};
  }
  io.observe(el);
  queue.push(go);
  pump();
  return () => {
    done = true;
    cleanup();
  };
}
