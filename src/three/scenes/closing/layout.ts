/*
 * Layout of the closing scene, in metres, as plain data (no three.js).
 *
 * The world follows the shared night conventions (NIGHT_GLSL): the warm
 * opening (here the lit, open rear of the truck) is in the z = 0 plane
 * centred on x = 0, the camera starts on the +z side looking toward -z.
 *
 *   dock     a short loading-dock fragment: concrete deck at y = DOCK.y for
 *            z > 0, its face dropping to the road at z = 0, two rubber
 *            bumpers, a low gravity-roller track on the deck that runs
 *            straight into the truck (its rollers level with the truck
 *            floor), one sodium lamp on a pole over it
 *   road     dark wet asphalt along -z, worn white edge lines, two street
 *            lamps receding
 *   truck    the PREMPAN truck backed onto the dock (front toward -z, yaw
 *            PI); it pulls off along x = 0
 */
export type V3 = [number, number, number];

/** Truck container floor (PrempanTruck FLOOR 1.12 + deck plate). */
export const BED = 1.166;

export const DOCK = {
  /** Deck height (a little under the truck bed; the roller track makes up the step). */
  y: 1.06,
  /** Deck extends from z = 0 (the edge) back toward the camera. */
  depth: 8,
  halfW: 6,
  /** Rubber bumpers on the face (x of each), outside the truck's rear lamps. */
  bumpers: [-1.36, 1.36],
};

/**
 * Gravity roller track on the deck, along z. Its end is cantilevered past
 * the dock edge into the truck, a hand's width over the bed (like an
 * extendable loading conveyor), so the truck can pull away from under it.
 */
export const TRACK = { x: 0.35, z0: 4.6, z1: -0.55, halfW: 0.37, top: BED + 0.1, roller: 0.024, pitch: 0.105 };

/** Truck: rear face (with bumper gap) just behind the dock edge; origin is the footprint centre. */
export const TRUCK = {
  x: 0,
  /** Origin z when docked: rear face (local z -3.55) at z = -0.26, its lamps and guard just clear of the bumpers. */
  z: -0.26 - 3.55,
  yaw: Math.PI,
  /** Local container rear (z) and the cab front, for lights. */
  rear: -3.55,
  front: 3.5,
  /** Tail lamps (local): x, y, z. */
  tail: [0.86, 0.96, -3.71] as V3,
  /** Pull-forward before the doors are closed (clear of the dock and the track). */
  creep: 1.9,
};

/** The signature carton's way: onto the track near the camera, the hero mark, into the truck. */
export const CARTON_PATH = {
  /** Waits on the track here at the start (in the opening view), then rolls to the hero mark. */
  enter: 4.1,
  /** Hero mark under the lamp. */
  hero: 2.15,
  /**
   * Resting place inside the truck (world, docked): 0.85 m in from the rear,
   * pushed across to the left of the opening, where it stays in view past
   * the right-hand door as the doors swing shut.
   */
  loaded: -1.11,
  loadedX: -0.2,
  loadedYaw: 0.06,
};

/**
 * Cargo already inside, in docked world terms: x across (world), depth in
 * from the container's rear face; converted to truck-local in the scene.
 */
export const CARGO = {
  /** Pallet with two layers of cartons, deep inside. */
  pallet: { x: 0.05, depth: 2.95, layers: 2 },
  /** Loose cartons: world x, layer, depth, yaw. */
  loose: [
    [-0.8, 0, 0.62, Math.PI / 2],
    [-0.8, 1, 0.66, Math.PI / 2 + 0.05],
    [-0.8, 0, 1.25, Math.PI / 2],
    [0.82, 0, 1.4, 0.02],
    [0.8, 1, 1.42, -0.04],
    [0.82, 0, 1.85, 0],
  ] as [number, number, number, number][],
};

/** Dock lamp (lamp 0): sodium head on a pole arm over the track. */
export const DOCK_LAMP: V3 = [0.75, 5.0, 2.35];
/** Its pole stands on the deck to the left, out of the way of the camera. */
export const DOCK_POLE = { x: -2.5, z: 2.75 };
export const LAMP_AXIS: V3 = [-0.12, -1, -0.12];
/** Light inside the cargo box (lamp 1), truck-local. */
export const CARGO_LAMP_LOCAL: V3 = [0, 2.95, -2.0];

/**
 * Dock floodlight (an LED flood on a mast on the truck's livery side, +x,
 * toward the camera), a cool fill from the camera side and a cool rim from
 * the sky behind: they keep the truck body, livery and carton readable.
 */
export const FLOOD = {
  pos: [7.5, 6.5, -0.5] as V3,
  col: '#ffe6c8',
  i: 1.4,
  fillDir: [0.35, 0.5, 1] as V3,
  fillCol: '#7f95bd',
  fillI: 0.3,
  rimDir: [-0.5, 0.45, -1] as V3,
  rimCol: '#86a6e0',
  rimI: 0.8,
};

/** Street lamps along the road (pole base x, z; head height). */
export const STREET = [
  { x: -3.9, z: -15, h: 6.6 },
  { x: 3.9, z: -38, h: 6.6 },
];
/** Lamp heads hang over the road from their poles. */
export const streetHead = (i: number): V3 => {
  const s = STREET[i];
  return [s.x - Math.sign(s.x) * 1.3, s.h, s.z];
};

export const ROAD = { halfW: 2.7, far: -120 };
