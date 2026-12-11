/*
 * One WebGL renderer for the whole page, many small "moments".
 *
 * Each moment owns a THREE.Scene + camera and is bound to a DOM element (its
 * "view"). The renderer's canvas is fixed behind the page; every frame we draw
 * only the moments whose view is on screen, each clipped to its view's rect
 * with scissor. Off-screen moments cost nothing. If no view is visible the
 * loop sleeps.
 *
 * Budget per visible moment (see DESIGN.md): <= 60 draw calls, <= 80k
 * triangles, no real-time shadows, no post-processing passes.
 */
import * as THREE from 'three';

export type Quality = 'high' | 'low';

export interface Moment {
  /** Scene and camera the engine draws. */
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** 0..1 scroll progress through the moment's section, plus seconds elapsed. */
  update(progress: number, time: number, dt: number): void;
  /** Called when the view's size changes. */
  resize?(width: number, height: number): void;
  dispose?(): void;
}

interface Bound {
  moment: Moment;
  view: HTMLElement;
  /** Element whose scroll position drives progress (usually the section). */
  track: HTMLElement;
  visible: boolean;
  w: number;
  h: number;
}

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function detectQuality(): Quality {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return q;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  // Many ordinary laptops report 4 cores / 4 GB; only treat clearly weak machines as low.
  const weak = (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
  return small || weak ? 'low' : 'high';
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly quality: Quality;
  readonly reduced = prefersReduced();
  private bound: Bound[] = [];
  private raf = 0;
  private last = performance.now();
  private start = performance.now();
  private io: IntersectionObserver;
  private lost = false;
  onLost?: () => void;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality === 'high',
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setScissorTest(true);
    this.renderer.setClearColor(0x000000, 0);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      cancelAnimationFrame(this.raf);
      this.onLost?.();
    });
    this.io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const b = this.bound.find((x) => x.view === e.target);
          if (b) b.visible = e.isIntersecting;
        }
        this.wake();
      },
      { rootMargin: '10% 0px' },
    );
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Bind a moment to a view element; progress comes from `track` scrolling through the viewport. */
  add(moment: Moment, view: HTMLElement, track: HTMLElement = view) {
    const b: Bound = { moment, view, track, visible: false, w: 0, h: 0 };
    this.bound.push(b);
    this.io.observe(view);
    // Compile now (off the critical path of the first visible frame).
    this.renderer.compile(moment.scene, moment.camera);
    return () => {
      this.io.unobserve(view);
      this.bound = this.bound.filter((x) => x !== b);
      moment.dispose?.();
    };
  }

  private resize() {
    const r = this.renderer;
    r.setSize(window.innerWidth, window.innerHeight, false);
    this.wake();
  }

  private wake() {
    if (!this.raf && !this.lost) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  /** Scroll progress of `el` through the viewport: 0 when its top meets the viewport top, 1 when its bottom meets the viewport bottom. */
  static progress(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const travel = r.height - window.innerHeight;
    if (travel <= 0) return Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
    return Math.min(1, Math.max(0, -r.top / travel));
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.start) / 1000;
    const r = this.renderer;
    const H = window.innerHeight;
    let any = false;
    r.setScissor(0, 0, window.innerWidth, H);
    r.clear();
    for (const b of this.bound) {
      if (!b.visible) continue;
      const rect = b.view.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > H || rect.width < 2 || rect.height < 2) continue;
      any = true;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w !== b.w || h !== b.h) {
        b.w = w;
        b.h = h;
        b.moment.camera.aspect = w / h;
        b.moment.camera.updateProjectionMatrix();
        b.moment.resize?.(w, h);
      }
      b.moment.update(Engine.progress(b.track), this.reduced ? 0 : t, dt);
      const y = H - rect.bottom;
      r.setViewport(rect.left, y, w, h);
      r.setScissor(rect.left, y, w, h);
      r.render(b.moment.scene, b.moment.camera);
    }
    if (any) this.raf = requestAnimationFrame(this.frame);
  };

  /** Keep drawing while the page scrolls even if no time-based animation is running. */
  attachScroll() {
    const on = () => this.wake();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.io.disconnect();
    this.renderer.dispose();
  }
}
