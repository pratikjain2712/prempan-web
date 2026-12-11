/**
 * IndiaNetworkMap: v2's India dot-network as a reusable R3F object.
 *
 * India as a field of fog-coloured dots on the XZ plane (north = -Z), the hub
 * glowing, sodium route arcs drawing out from the hub to every other city and
 * markers landing as each arc arrives. Built from v2's builder modules
 * (src/three/network/*), so the shaders and the alpha-correct glow blending
 * for the transparent page canvas are unchanged.
 *
 * Size: about 5 x 5.6 units in XZ, centred on the origin (ASSETS.indiaMap).
 * Reveal follows the scene's scroll progress unless `reveal` is given.
 *
 * Draw calls: dots, hub halo, arcs, arc heads, markers = 5.
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useMemo, useRef } from 'react';
import { CITIES, type City } from '../../cities';
import { INDIA_H, INDIA_W, S, lonLatToWorld } from '../network/space';
import { buildDots } from '../network/dots';
import { buildArcs, buildHeads, type ArcSpec } from '../network/arcs';
import { buildHalo, buildMarkers, type Marker } from '../network/markers';
import { useAssetModel } from '../core/useAssetModel';
import { ASSETS } from '../core/assets';
import { useScene, useScrub } from '../core/SceneContext';
import { QUALITY } from '../core/quality';

export type IndiaNetworkMapProps = JSX.IntrinsicElements['group'] & {
  /** Cities to show; the default is the shared (sample) list. */
  cities?: City[];
  /** Name of the city the routes leave from. */
  hub?: string;
  /** Names to keep bright; the rest dim. null or undefined shows all. */
  filter?: string[] | null;
  /** 0..1 reveal override; undefined follows the scene's scroll progress. */
  reveal?: number;
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** When the dot reveal reaches a point at distance d from the hub (matches dots.ts). */
const revealAt = (d: number) => 0.005 + Math.min(d, 2.6) * 0.04;
/** v2 timeline value at which every arc has landed and markers settled. */
const T_DONE = 0.66;

/** Fit v2's ~2.7 x 3.0 map into the registry size (5 x 5.6). */
const [MAP_W, , MAP_D] = ASSETS.indiaMap.size;
const SCALE = Math.min(MAP_W / (INDIA_W * S), MAP_D / (INDIA_H * S));

function build(cities: City[], hubName: string) {
  const low = QUALITY === 'low';
  const hubCity = cities.find((c) => c.name === hubName) ?? cities.find((c) => c.kind === 'hq') ?? cities[0];
  const hq = lonLatToWorld(hubCity.lon, hubCity.lat);

  // Dots: v2 spacing (SVG units), halved density on phones.
  const spacing = low ? 1.6 * Math.SQRT2 : 1.6;
  const dots = buildDots(spacing, hq, spacing * S * 0.58 * SCALE);

  const others = cities
    .filter((c) => c !== hubCity)
    .map((c) => {
      const at = lonLatToWorld(c.lon, c.lat);
      return { city: c, at, d: at.distanceTo(hq) };
    })
    .sort((a, b) => a.d - b.d);
  const dMax = Math.max(0.001, ...others.map((o) => o.d));
  const arcs: ArcSpec[] = others.map((o, i) => ({
    to: o.at,
    start: 0.1 + (0.3 * i) / Math.max(1, others.length - 1),
    dur: 0.08 + (0.12 * o.d) / dMax,
  }));
  const ribbons = buildArcs(hq, arcs, low ? 40 : 56);
  const heads = buildHeads(hq, arcs, 0.045 * SCALE);
  const markers: Marker[] = [
    { at: hq, kind: 'hq', show: 0, arrive: 0.06 },
    ...others.map((o, i) => ({
      at: o.at,
      kind: o.city.kind === 'hq' ? ('warehouse' as const) : o.city.kind,
      show: revealAt(o.d),
      arrive: arcs[i].start + arcs[i].dur,
    })),
  ];
  const marks = buildMarkers(markers);
  // buildMarkers uses fixed world sizes; scale them with the map.
  const aSize = marks.points.geometry.getAttribute('aSize') as THREE.BufferAttribute;
  for (let i = 0; i < aSize.count; i++) aSize.setX(i, aSize.getX(i) * SCALE);
  const halo = buildHalo(hq);

  // The shaders size points and ribbons in device / CSS pixels of the view
  // being drawn; read the live viewport just before each draw.
  const vp = new THREE.Vector4();
  const pointMats = [dots.material, marks.material, heads.material];
  const syncViewport = (r: THREE.WebGLRenderer) => {
    r.getCurrentViewport(vp);
    const pr = r.getPixelRatio();
    for (const m of pointMats) m.uniforms.uHalfH.value = vp.w / 2;
    ribbons.material.uniforms.uRes.value.set(vp.z / pr, vp.w / pr);
  };
  dots.points.onBeforeRender = syncViewport;

  return {
    names: others.map((o) => o.city.name),
    dots,
    ribbons,
    heads,
    marks,
    halo,
    perArc: ribbons.perArc,
    dispose() {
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

export const IndiaNetworkMap = forwardRef<THREE.Group, IndiaNetworkMapProps>(function IndiaNetworkMap(
  { cities = CITIES, hub = 'Pune', filter = null, reveal, ...rest },
  ref,
) {
  const glb = useAssetModel('indiaMap');
  if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <MapBody ref={ref} cities={cities} hub={hub} filter={filter} reveal={reveal} {...rest} />;
});

const MapBody = forwardRef<THREE.Group, IndiaNetworkMapProps & { cities: City[]; hub: string }>(function MapBody(
  { cities, hub, filter, reveal, ...rest },
  ref,
) {
  const net = useMemo(() => build(cities, hub), [cities, hub]);
  useEffect(() => () => net.dispose(), [net]);
  const { reduced } = useScene();

  // Filter focus per non-hub city, eased in the frame loop.
  const focus = useRef<Float32Array>(new Float32Array(0));
  const target = useRef<Float32Array>(new Float32Array(0));
  const dirty = useRef(false);
  const filterKey = filter ? filter.join('|') : '';
  useEffect(() => {
    const n = net.names.length;
    if (focus.current.length !== n) focus.current = new Float32Array(n).fill(1);
    const set = filter ? new Set(filter) : null;
    target.current = Float32Array.from(net.names, (name) => (!set || set.has(name) ? 1 : 0));
    dirty.current = true;
    // filterKey stands in for filter's contents
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net, filterKey]);

  useScrub((p, t, dt) => {
    // Filter focus
    if (dirty.current) {
      const f = focus.current;
      const g = target.current;
      const k = reduced ? 1 : Math.min(1, dt * 10);
      const arcF = net.ribbons.mesh.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
      const headF = net.heads.points.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
      const markF = net.marks.points.geometry.getAttribute('aFocus') as THREE.BufferAttribute;
      let moving = false;
      for (let i = 0; i < f.length; i++) {
        const d = g[i] - f[i];
        f[i] = Math.abs(d) < 0.01 ? g[i] : f[i] + d * k;
        if (f[i] !== g[i]) moving = true;
        (headF.array as Float32Array)[i] = f[i];
        (markF.array as Float32Array)[i + 1] = f[i]; // marker 0 is the hub
        (arcF.array as Float32Array).fill(f[i], i * net.perArc, (i + 1) * net.perArc);
      }
      arcF.needsUpdate = headF.needsUpdate = markF.needsUpdate = true;
      dirty.current = moving;
    }

    // Reveal: 0..1 maps onto v2's timeline up to the point where every arc has landed.
    const r = reveal ?? (reduced ? 1 : smooth(-0.06, 0.8, p));
    const T = Math.min(1, Math.max(0, r)) * T_DONE;
    const still = reduced && reveal === undefined;
    const { dots, ribbons, heads, marks, halo } = net;
    dots.material.uniforms.uProgress.value = T;
    dots.material.uniforms.uTime.value = t;
    ribbons.material.uniforms.uProgress.value = T;
    ribbons.material.uniforms.uHeads.value = still ? 0 : 1;
    heads.material.uniforms.uProgress.value = T;
    heads.points.visible = !still;
    marks.material.uniforms.uProgress.value = T;
    const glow = smooth(0, 0.08, T);
    const breathe = 1 + 0.05 * Math.sin(t * 1.1);
    halo.material.opacity = 0.7 * glow;
    halo.sprite.scale.setScalar(0.5 * breathe * (0.7 + 0.3 * glow));
  });

  return (
    <group ref={ref} {...rest}>
      <group scale={SCALE}>
        <primitive object={net.dots.points} />
        <primitive object={net.halo.sprite} />
        <primitive object={net.ribbons.mesh} />
        <primitive object={net.marks.points} />
        <primitive object={net.heads.points} />
      </group>
    </group>
  );
});
