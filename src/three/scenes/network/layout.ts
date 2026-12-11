/*
 * Where everything sits in the network scene, as plain data (no three.js
 * import), shared by the scene and its camera path.
 *
 * The map lies exactly where the inventory scene leaves its dot map
 * (inventory/layout.ts MAP: centred on MAP.center, 5 x 5.6 m, the same
 * MAP_SCALE), so the first frame here matches the last frame there.
 *
 * Map-local space is the v2 network space (src/three/network/space.ts): the
 * DataMeet outline in SVG units x 0.01, centred on the origin, north = -z,
 * east = +x. The scene puts one group at MAP.center scaled by MAP_SCALE.
 *
 * Routes:
 *   - With confirmed locations besides the head office (CITIES.length > 1),
 *     one route from the hub to each city, with a marker where it lands.
 *   - While the head office is the only location (NETWORK_IS_CONCEPTUAL),
 *     abstract routes leave Pune in several directions and fade out into the
 *     map: no endpoints, no markers, no labels. Their bearings and lengths
 *     were chosen (and checked against ~40 large Indian cities) so the
 *     visible lines fade out over open map, at least ~110 km from any of
 *     them, never on a recognisable city.
 */
import { INDIA_H, INDIA_W, project } from '../../../ui/indiaPath';
import { CITIES, NETWORK_IS_CONCEPTUAL, type City } from '../../../cities';
import { MAP, type Vec3 } from '../inventory/layout';

export { MAP };
export type { Vec3 };

/** SVG units to map-local units (as src/three/network/space.ts S). */
const S = 0.01;

/** Map-local to world metres (same as inventory/set.ts MAP_SCALE). */
export const MAP_SCALE = Math.min(MAP.w / (INDIA_W * S), MAP.d / (INDIA_H * S));

/** Slab thickness in world metres (a thin raised plate under the dots). */
export const SLAB_H = 0.075;
/** Slab thickness in map-local units. */
export const SLAB_LOCAL = SLAB_H / MAP_SCALE;

/** lon/lat to map-local (x, 0, z). */
export function lonLatToLocal(lon: number, lat: number): Vec3 {
  const [sx, sy] = project(lon, lat);
  return [(sx - INDIA_W / 2) * S, 0, (sy - INDIA_H / 2) * S];
}

/** Map-local point to world, with the slab raised by `rise` (0..1). */
export function localToWorld(v: Vec3, rise = 1): Vec3 {
  return [MAP.center[0] + v[0] * MAP_SCALE, MAP.center[1] + SLAB_H * rise + v[1] * MAP_SCALE, MAP.center[2] + v[2] * MAP_SCALE];
}

export const HUB_CITY: City = CITIES.find((c) => c.kind === 'hq') ?? CITIES[0];
export const HUB_LOCAL = lonLatToLocal(HUB_CITY.lon, HUB_CITY.lat);
export const HUB_WORLD = localToWorld(HUB_LOCAL);

export type Route = {
  /** End in map-local units (for a conceptual route, where it has faded out). */
  to: Vec3;
  /** Plan-view bend: control point offset along the plan normal, as a fraction of length. */
  bend: number;
  /** Peak lift above the surface (map-local units). */
  lift: number;
  /** Progress p at which it starts drawing, and for how long. */
  start: number;
  dur: number;
  /** Conceptual: fades out along its far end and never lands. */
  fade: boolean;
  /** The confirmed location it lands on (real routes only). */
  city?: City;
};

/** Drawing window for the routes (section progress). */
export const ROUTES_AT: [number, number] = [0.27, 0.5];

/**
 * Conceptual routes from the hub: bearing in degrees (0 = east, 90 = north),
 * length in SVG units (~11 km each), plan bend. Varied on purpose.
 */
const CONCEPT: [number, number, number][] = [
  [-2, 70, -0.12],
  [66, 136, 0.12],
  [-38, 58, 0.12],
  [30, 100, 0],
  [110, 88, -0.12],
  [-62, 52, -0.12],
  [90, 112, 0.12],
  [134, 70, 0],
];

function conceptRoutes(): Route[] {
  const [a, b] = ROUTES_AT;
  return CONCEPT.map(([deg, len, bend], i) => {
    const r = (deg * Math.PI) / 180;
    const L = len * S;
    const to: Vec3 = [HUB_LOCAL[0] + Math.cos(r) * L, 0, HUB_LOCAL[2] - Math.sin(r) * L];
    const start = a + ((b - a) * 0.55 * i) / (CONCEPT.length - 1);
    return { to, bend, lift: 0.04 + 0.12 * L, start, dur: 0.1 + 0.08 * (len / 136), fade: true };
  });
}

function cityRoutes(): Route[] {
  const [a, b] = ROUTES_AT;
  const others = CITIES.filter((c) => c !== HUB_CITY)
    .map((city) => {
      const to = lonLatToLocal(city.lon, city.lat);
      const d = Math.hypot(to[0] - HUB_LOCAL[0], to[2] - HUB_LOCAL[2]);
      return { city, to, d };
    })
    .sort((x, y) => x.d - y.d);
  const dMax = Math.max(0.001, ...others.map((o) => o.d));
  return others.map((o, i) => ({
    to: o.to,
    city: o.city,
    bend: (i % 2 ? 1 : -1) * 0.08,
    lift: 0.025 + 0.11 * o.d,
    start: a + ((b - a) * 0.6 * i) / Math.max(1, others.length - 1),
    dur: 0.06 + (0.1 * o.d) / dMax,
    fade: false,
  }));
}

export const ROUTES: Route[] = NETWORK_IS_CONCEPTUAL ? conceptRoutes() : cityRoutes();

/** Point at fraction t along a route in plan (map-local), with its lift. */
export function routePoint(r: Route, t: number, from: Vec3 = HUB_LOCAL): Vec3 {
  const dx = r.to[0] - from[0];
  const dz = r.to[2] - from[2];
  // control point along the plan normal (x east, z south): (-dz, dx) x bend
  const cx = (from[0] + r.to[0]) / 2 - dz * r.bend;
  const cz = (from[2] + r.to[2]) / 2 + dx * r.bend;
  const u = 1 - t;
  return [u * u * from[0] + 2 * u * t * cx + t * t * r.to[0], r.lift * 4 * t * u, u * u * from[2] + 2 * u * t * cz + t * t * r.to[2]];
}

/**
 * Routes the camera travels in the tour: preferred city names (north, east,
 * south), falling back to the route that heads most that way.
 */
const TOUR_NAMES: Record<'north' | 'east' | 'south', string[]> = {
  north: ['Delhi', 'Ghaziabad', 'Jaipur'],
  east: ['Kolkata', 'Raipur'],
  south: ['Bengaluru', 'Chennai', 'Coimbatore', 'Hyderabad'],
};
export function tourRoute(dir: 'north' | 'east' | 'south'): number {
  for (const n of TOUR_NAMES[dir]) {
    const i = ROUTES.findIndex((r) => r.city?.name === n);
    if (i >= 0) return i;
  }
  let best = -1;
  let score = -Infinity;
  ROUTES.forEach((r, i) => {
    const dx = r.to[0] - HUB_LOCAL[0];
    const dz = r.to[2] - HUB_LOCAL[2];
    const s = dir === 'north' ? -dz - Math.abs(dx) * 0.3 : dir === 'east' ? dx - Math.abs(dz) * 0.2 : dz - Math.abs(dx) * 0.3;
    if (s > score) {
      score = s;
      best = i;
    }
  });
  return best;
}

/** Pin landing time for each location (the hub first, then each city as its route lands). */
export const PIN_AT = { hub: 0.43, dur: 0.07 } as const;
