/** Device tier, reduced motion and WebGL support. Read once per page. */
export type Quality = 'high' | 'low';

export function detectQuality(): Quality {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return q;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const small = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  // Many ordinary laptops report 4 cores / 4 GB; only clearly weak machines are low.
  const weak = (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
  return small || weak ? 'low' : 'high';
}

export function prefersReduced() {
  return (
    document.documentElement.classList.contains('reduced') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export const QUALITY: Quality = typeof window === 'undefined' ? 'high' : detectQuality();
export const REDUCED = typeof window === 'undefined' ? false : prefersReduced();

/** Hard limits per visible scene (see PLAN.md). Checked in the kit page. */
export const BUDGET = {
  high: { calls: 80, triangles: 150_000, texture: 1024 },
  low: { calls: 40, triangles: 60_000, texture: 512 },
} as const;
