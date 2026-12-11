/*
 * The four business-model vignettes ("islands"), each in its own local
 * frame (metres, plain data). Shared conventions, so every island is lit
 * and framed the same way:
 *
 *   - floor at y = 0; the camera stands on the +z side looking toward -z;
 *   - the warm opening (a dock door, or the open rear of the truck) is in
 *     the z = 0 plane centred on x = 0, which is where the shared night
 *     shaders (NIGHT_GLSL) expect it; islands without one still get a faint
 *     warm back light from there;
 *   - two sodium lamps: lamp 0 is the warm key over the hero, lamp 1 a
 *     dimmer second source; one shared downlight axis.
 *
 * Islands are placed in the world at run time (see transition.ts): only the
 * active one, and the outgoing one during a change, exist on screen.
 */
export type V3 = [number, number, number];

export type IslandSpec = {
  lamps: [V3, V3];
  lampI: [number, number];
  /** Lamp colours: the key is a warm sodium-white, lamp 1 sodium or a cool rim. */
  lampCol: [string, string];
  lampAxis: V3;
  /** Cone of light in the haze per lamp, length (0 = none): only lamps seen side-on get one. */
  cones: [number, number];
  /** Lamp fixture: 'bay' high-bay reflector on a drop rod, 'pack' wall-pack, 'pole' floodlight on a pole. */
  fixtures: [Fixture, Fixture];
  /** Warm opening in the z = 0 plane. */
  door: { halfW: number; h: number; spill: number; refl: number };
  /** Floor: centre and radii of the visible patch, look and painted marks. */
  floor: { centre: [number, number]; radii: [number, number]; asphalt: boolean; mark: [number, number, number, number]; markYaw: number; lanes: number };
  ambient: number;
  fog: number;
};
export type Fixture = 'bay' | 'pack' | 'head' | 'none';

const KEY = '#ffa860';
const SODIUM = '#ff8a2a';
const RIM = '#7f9cd6';

const AXIS: V3 = [0, -1, 0.3];

export const ISLANDS: IslandSpec[] = [
  // 0 B2B: corrugated dock wall with an open door, wrapped pallets, forklift
  {
    lamps: [
      [1.5, 5.0, 3.7],
      [2.25, 3.66, 0.3],
    ],
    lampI: [3.4, 2.4],
    lampCol: [KEY, SODIUM],
    lampAxis: AXIS,
    cones: [0, 3.0],
    fixtures: ['bay', 'pack'],
    door: { halfW: 1.55, h: 2.9, spill: 1.6, refl: 0.7 },
    floor: { centre: [0.4, 3.2], radii: [6.5, 5.2], asphalt: false, mark: [0.95, 2.3, 0.78, 0.68], markYaw: 0, lanes: 0 },
    ambient: 0.85,
    fog: 0.05,
  },
  // 1 Ecommerce: conveyor, scanner arch, the signature carton
  {
    lamps: [
      [0.85, 3.7, 2.7],
      [-0.6, 4.2, -2.6],
    ],
    lampI: [3.2, 2.6],
    lampCol: [KEY, RIM],
    lampAxis: AXIS,
    cones: [0, 0],
    fixtures: ['bay', 'none'],
    door: { halfW: 1.6, h: 2.6, spill: 0.55, refl: 0.35 },
    floor: { centre: [0.0, 2.4], radii: [5.2, 4.2], asphalt: false, mark: [0, 0, 0, 0], markYaw: 0, lanes: 1 },
    ambient: 0.8,
    fog: 0.06,
  },
  // 2 Quick commerce: pick shelf, dispatch bench, insulated bag
  {
    lamps: [
      [1.0, 3.6, 2.9],
      [-1.4, 4.2, -2.0],
    ],
    lampI: [3.2, 2.6],
    lampCol: [KEY, RIM],
    lampAxis: AXIS,
    cones: [0, 0],
    fixtures: ['bay', 'none'],
    door: { halfW: 1.4, h: 2.6, spill: 0.5, refl: 0.3 },
    floor: { centre: [0.1, 2.2], radii: [5.0, 4.0], asphalt: false, mark: [0.85, 1.95, 0.95, 0.65], markYaw: -0.2, lanes: 0 },
    ambient: 0.8,
    fog: 0.06,
  },
  // 3 C&F: night yard, the truck's open rear (warm), stacked pallets beside it
  {
    lamps: [
      [3.4, 5.8, 3.6],
      [-1.9, 3.9, 0.9],
    ],
    lampI: [4.2, 2.0],
    lampCol: [KEY, SODIUM],
    lampAxis: [0, -1, 0.15],
    cones: [0, 3.4],
    fixtures: ['head', 'pack'],
    door: { halfW: 1.12, h: 3.05, spill: 1.3, refl: 0.6 },
    floor: { centre: [0.8, 2.0], radii: [7.5, 6.0], asphalt: true, mark: [2.15, 0.65, 0.85, 1.6], markYaw: 0, lanes: 0 },
    ambient: 0.9,
    fog: 0.045,
  },
];

/* ------------------------------------------------------------ objects */

/** B2B: hero pallet (4 layers, built and wrapped with the band phase), a second wrapped pallet, the forklift. */
export const B2B = {
  hero: { x: 0.95, z: 2.3, yaw: 0, layers: 4 },
  back: { x: -0.7, z: 1.05, yaw: 0.12, layers: 3 },
  /** Forklift at rest: forks point +x into the hero pallet; it eases in from `approach` metres back. */
  fork: { x: -0.95, z: 2.3, yaw: Math.PI / 2, approach: 0.9 },
};

/** Ecommerce: conveyor along x, scanner arch, the hero carton past the arch, one queued behind. */
export const ECOM = {
  conveyor: { x: -0.35, z: 1.45, length: 3.6 },
  scanner: { x: -0.85 },
  hero: { x: 0.6, from: -0.15 },
  queue: { x: -1.75 },
};

/** Quick commerce: pick shelf (lit location), dispatch bench with the bag and a picked tote. */
export const QCOM = {
  shelf: { x: -0.85, z: 0.55, yaw: 0.28, highlight: 7 },
  /** Dispatch table: worktop height, size. */
  bench: { x: 0.8, z: 1.95, yaw: -0.22, top: 0.82, w: 1.25, d: 0.68 },
  bag: { x: 0.25, z: 0.0, yaw: 0.3 },
  tote: { x: -0.3, z: 0.04, yaw: -0.1 },
};

/** C&F: truck backed to z = 0 (rear doors open), the pallet being built (hero) and a stack beside it, one already inside. */
export const CNF = {
  truck: { x: 0, z: -3.55, yaw: Math.PI },
  hero: { x: 2.15, z: 0.65, yaw: 0.06, layers: 3 },
  stack: { x: 2.35, z: -0.85, yaw: -0.04, layers: 3 },
  inside: { x: 0.0, y: 1.12, z: -1.95, layers: 2 },
  /** Where the built pallet ends up in the trailer (on the tail lift's way in). */
  loaded: { z: -0.78 },
};
