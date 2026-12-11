/*
 * NETWORK moment: India as a field of fog-coloured dots on a tilted plane,
 * Pune glowing as head office, sodium route arcs drawing out to each city as
 * the section scrolls through the viewport.
 *
 * Draw calls: dots (1) + halo sprite (1) + arcs (1) + markers (1) + heads (1) = 5.
 * Add ?debug to the URL to expose live stats on window.__prempanNetwork.
 */
import * as THREE from 'three';
import type { Engine, Moment } from './engine';
import { CITIES } from '../cities';
import { lonLatToWorld } from './network/space';
import { buildDots } from './network/dots';
import { arcHeight, buildArcs, buildHeads, type ArcSpec } from './network/arcs';
import { buildHalo, buildMarkers, type Marker } from './network/markers';

const DEG = Math.PI / 180;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** When the reveal of a point at distance d from the head office starts (matches dots.ts). */
const revealAt = (d: number) => 0.005 + Math.min(d, 2.6) * 0.04;

/**
 * Scroll timeline, measured here rather than taken from Engine.progress.
 * Engine.progress for a section taller than the viewport only moves while the
 * section covers the screen, so the map would be blank while it scrolls in.
 * We map the px scrolled since the section's top entered the viewport (s) to
 * the moment's 0..1 timeline, anchored to where the map actually is on screen:
 *   s = 0                      -> 0     (section top at viewport bottom)
 *   s = 0.6 vh                 -> 0.1   (Pune in view, first arc leaves it)
 *   s = 0.3 vh + viewH         -> 0.6   (last arc lands; map fully in view)
 *   s = vh + sectionH          -> 1     (section gone)
 * It is a pure function of scroll position, so scrolling back reverses exactly.
 */
function timeline(section: HTMLElement, view: HTMLElement) {
  const vh = window.innerHeight;
  const r = section.getBoundingClientRect();
  const s = vh - r.top;
  const viewH = view.getBoundingClientRect().height || vh;
  const a = 0.6 * vh;
  const b = a + Math.max(0.25 * vh, viewH - 0.3 * vh);
  const end = Math.max(b + 0.1 * vh, vh + r.height);
  if (s <= 0) return 0;
  if (s < a) return (0.1 * s) / a;
  if (s < b) return 0.1 + (0.5 * (s - a)) / (b - a);
  return Math.min(1, 0.6 + (0.4 * (s - b)) / (end - b));
}

export function create(engine: Engine): Moment {
  const low = engine.quality === 'low';
  const reduced = engine.reduced;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 50);

  const hqCity = CITIES.find((c) => c.kind === 'hq') ?? CITIES[0];
  const hq = lonLatToWorld(hqCity.lon, hqCity.lat);

  // Dots: hex grid spacing in SVG units (~10 km each). Low quality halves the density.
  const spacing = low ? 1.6 * Math.SQRT2 : 1.6;
  const dots = buildDots(spacing, hq, spacing * 0.01 * 0.58);
  scene.add(dots.points);

  // Arcs, ordered by distance from the head office, drawing between progress 0.1 and 0.6.
  const others = CITIES.filter((c) => c !== hqCity).map((c) => {
    const at = lonLatToWorld(c.lon, c.lat);
    return { city: c, at, d: at.distanceTo(hq) };
  });
  others.sort((a, b) => a.d - b.d);
  const dMax = Math.max(0.001, ...others.map((o) => o.d));
  const arcs: ArcSpec[] = others.map((o, i) => ({
    to: o.at,
    start: 0.1 + (0.3 * i) / Math.max(1, others.length - 1),
    dur: 0.08 + (0.12 * o.d) / dMax,
  }));
  const ribbons = buildArcs(hq, arcs, low ? 40 : 56);
  scene.add(ribbons.mesh);
  const heads = buildHeads(hq, arcs, 0.045);
  heads.points.visible = !reduced;
  scene.add(heads.points);

  const markers: Marker[] = [
    { at: hq, kind: 'hq', show: 0, arrive: 0.06 },
    ...others.map((o, i) => ({ at: o.at, kind: o.city.kind, show: revealAt(o.d), arrive: arcs[i].start + arcs[i].dur })),
  ];
  const marks = buildMarkers(markers);
  scene.add(marks.points);
  const halo = buildHalo(hq);
  scene.add(halo.sprite);

  // City search (src/ui/Network.tsx broadcasts `prempan:cities` with the
  // matching names, or null for no filter): dim the routes and markers of
  // cities that do not match. Focus eases over ~0.3 s (instantly if reduced).
  const names = others.map((o) => o.city.name);
  const focus = new Float32Array(names.length).fill(1);
  const focusTarget = new Float32Array(names.length).fill(1);
  let focusDirty = false;
  const onCities = (e: Event) => {
    const list = (e as CustomEvent<{ names: string[] | null }>).detail?.names ?? null;
    const set = list ? new Set(list) : null;
    names.forEach((n, i) => (focusTarget[i] = !set || set.has(n) ? 1 : 0));
    focusDirty = true;
  };
  window.addEventListener('prempan:cities', onCities);
  const arcFocus = ribbons.mesh.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
  const headFocus = heads.points.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
  const markFocus = marks.points.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
  const stepFocus = (dt: number) => {
    if (!focusDirty) return;
    let moving = false;
    const k = reduced ? 1 : Math.min(1, dt * 10);
    for (let i = 0; i < focus.length; i++) {
      const d = focusTarget[i] - focus[i];
      focus[i] = Math.abs(d) < 0.01 ? focusTarget[i] : focus[i] + d * k;
      if (focus[i] !== focusTarget[i]) moving = true;
      const f = focus[i];
      (headFocus.array as Float32Array)[i] = f;
      (markFocus.array as Float32Array)[i + 1] = f; // marker 0 is the head office
      (arcFocus.array as Float32Array).fill(f, i * ribbons.perArc, (i + 1) * ribbons.perArc);
    }
    arcFocus.needsUpdate = headFocus.needsUpdate = markFocus.needsUpdate = true;
    focusDirty = moving;
  };

  // Framing: fit the map (sampled dots + arc apexes) inside the view at the mid pose.
  const fitPoints = [...dots.framing];
  for (const a of arcs) {
    const p = hq.clone().lerp(a.to, 0.5);
    p.y += arcHeight(hq, a.to);
    fitPoints.push(p);
  }
  const target = new THREE.Vector3(0, 0, 0.04);
  let distance = 6;
  const pose = (polar: number, azimuth: number, d: number) => {
    camera.position.set(
      target.x + d * Math.sin(polar) * Math.sin(azimuth),
      target.y + d * Math.cos(polar),
      target.z + d * Math.sin(polar) * Math.cos(azimuth),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };
  const v = new THREE.Vector3();
  const fits = (d: number, mx: number, my: number) => {
    for (const [polar, az] of [[44, -5], [36, 4], [40, 0]]) {
      pose(polar * DEG, az * DEG, d);
      for (const p of fitPoints) {
        v.copy(p).project(camera);
        if (Math.abs(v.x) > mx || Math.abs(v.y) > my) return false;
      }
    }
    return true;
  };
  const fit = (w: number, h: number) => {
    const portrait = h > w;
    const mx = portrait ? 0.92 : 0.9;
    const my = portrait ? 0.8 : 0.88;
    let lo = 1;
    let hi = 30;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid, mx, my)) hi = mid;
      else lo = mid;
    }
    distance = hi;
  };

  const res = new THREE.Vector2(800, 600);
  const resize = (w: number, h: number) => {
    res.set(w, h);
    const halfH = (h * engine.renderer.getPixelRatio()) / 2;
    dots.material.uniforms.uHalfH.value = halfH;
    marks.material.uniforms.uHalfH.value = halfH;
    heads.material.uniforms.uHalfH.value = halfH;
    ribbons.material.uniforms.uRes.value.set(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fit(w, h);
  };
  resize(800, 600);

  const view = document.querySelector<HTMLElement>('[data-moment="network"]');
  const track = view?.closest<HTMLElement>('[data-track]') ?? view;

  const debug = new URLSearchParams(location.search).has('debug');
  const stats = {
    drawCalls: 0,
    triangles: 0,
    points: 0,
    lines: 0,
    dots: dots.count,
    arcVertices: ribbons.vertices,
    markers: markers.length,
    progress: 0,
  };
  if (debug) {
    Object.assign(window, { __prempanNetwork: stats, __prempanNetworkScene: scene });
    scene.onAfterRender = (r) => {
      stats.drawCalls = r.info.render.calls;
      stats.triangles = r.info.render.triangles;
      stats.points = r.info.render.points;
      stats.lines = r.info.render.lines;
    };
  }

  const update = (engineProgress: number, time: number, dt: number) => {
    stepFocus(dt);
    const p = track && view ? timeline(track, view) : engineProgress;
    stats.progress = p;
    const t = reduced ? 0 : time;
    // Reduced motion: one still pose, everything drawn, no travelling heads.
    const arcP = reduced ? (p > 0.02 ? 1 : 0) : p;
    const revealP = reduced ? (p > 0.02 ? 1 : 0) : p;
    dots.material.uniforms.uProgress.value = revealP;
    dots.material.uniforms.uTime.value = t;
    ribbons.material.uniforms.uProgress.value = arcP;
    ribbons.material.uniforms.uHeads.value = reduced ? 0 : 1;
    heads.material.uniforms.uProgress.value = arcP;
    marks.material.uniforms.uProgress.value = reduced ? arcP : p;

    const glow = smooth(0, 0.08, revealP);
    const breathe = 1 + 0.05 * Math.sin(t * 1.1);
    halo.material.opacity = 0.7 * glow;
    halo.sprite.scale.setScalar(0.5 * breathe * (0.7 + 0.3 * glow));

    // Camera: a slow rise and a few degrees of orbit across the section, tiny idle drift.
    const k = reduced ? 0.5 : p;
    const polar = lerp(44, 36, smooth(0, 0.75, k)) * DEG + Math.sin(t * 0.13) * 0.3 * DEG;
    const az = lerp(-5, 4, k) * DEG + Math.sin(t * 0.09 + 1.3) * 0.6 * DEG;
    pose(polar, az, distance * lerp(1.04, 0.98, smooth(0, 0.6, k)));
  };
  update(0, 0, 0);

  return {
    scene,
    camera,
    update,
    resize,
    dispose() {
      window.removeEventListener('prempan:cities', onCities);
      dots.points.geometry.dispose();
      dots.material.dispose();
      ribbons.mesh.geometry.dispose();
      ribbons.material.dispose();
      heads.points.geometry.dispose();
      heads.material.dispose();
      marks.points.geometry.dispose();
      marks.material.dispose();
      halo.material.dispose();
      halo.map.dispose();
    },
  };
}
