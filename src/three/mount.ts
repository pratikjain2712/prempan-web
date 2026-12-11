/*
 * Lazily builds the shared engine and binds each 3D moment to its view.
 * Views are elements with data-moment="hero|journey|network"; progress is
 * measured on the closest element with data-track (the pinned section).
 */
import { Engine, detectQuality, webglAvailable, type Moment } from './engine';

type Factory = (engine: Engine) => Moment | Promise<Moment>;

const MOMENTS: Record<string, () => Promise<{ create: Factory }>> = {
  network: () => import('./network'),
};

export async function mountMoments(canvas: HTMLCanvasElement, onLost: () => void) {
  if (!webglAvailable()) return onLost();
  const engine = new Engine(canvas, detectQuality());
  engine.onLost = onLost;
  engine.attachScroll();
  document.documentElement.dataset.quality = engine.quality;
  const views = Array.from(document.querySelectorAll<HTMLElement>('[data-moment]'));
  for (const view of views) {
    const load = MOMENTS[view.dataset.moment ?? ''];
    if (!load) continue;
    try {
      const mod = await load();
      const moment = await mod.create(engine);
      const track = view.closest<HTMLElement>('[data-track]') ?? view;
      engine.add(moment, view, track);
      view.classList.add('is-live');
    } catch (e) {
      console.error('moment failed', view.dataset.moment, e);
    }
  }
  return engine;
}
