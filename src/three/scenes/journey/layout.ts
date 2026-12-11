/*
 * Where everything stands in the journey set (metres, plain data). The line
 * runs along +x: inbound conveyor and scanner arch, one bay of carton flow
 * rack, the packing station, the outbound conveyor and the dock door. The
 * camera stays on the +z side. Conveyor tops, the flow lane's loading end
 * and the packing worktop are all at roller height, so the carton never
 * jumps.
 */
export type V3 = [number, number, number];

/** Roller / worktop height (= CONVEYOR.top = PACKING.top). */
export const TOP = 0.784;

export const SET = {
  inbound: { x: -2.5, length: 4.0 }, // x -4.5 .. -0.5
  scanner: { x: -1.35 },
  /** Small status screen on the arch's front post. */
  hmi: { position: [-1.18, 1.2, 0.64] as V3, yaw: -0.35 },
  rack: {
    /** Loading end (x0) and pick face (x1) of the flow lanes. */
    x0: -0.45,
    x1: 0.98,
    /** Lane centres across the bay: the hero's lane in front. */
    laneZ: [0, -0.48],
    laneW: 0.46,
    /** Lane surface height at the loading end and at the pick face, per level. */
    levels: [
      [0.3, 0.23],
      [0.775, 0.7],
      [1.385, 1.31],
    ] as [number, number][],
    top: 1.82,
    /** The hero's location: level 1, front lane. */
    hero: { level: 1, lane: 0 },
  },
  packing: { x: 1.95 },
  outbound: { x: 3.95, length: 2.6 }, // x 2.65 .. 5.25
  dock: { x: 6.2, doorHalfW: 1.3, doorH: 2.9 },
  /** Overhead lamps, one per station (receive, scan, store, pack, dispatch). */
  lamps: [
    [-3.0, 3.1, 0.3],
    [-1.35, 3.1, 0.3],
    [0.3, 3.1, 0.3],
    [1.95, 3.1, 0.35],
    [3.95, 3.1, 0.3],
  ] as V3[],
} as const;

/** Lane surface height at x on a level of the flow rack. */
export function laneY(level: number, x: number) {
  const [a, b] = SET.rack.levels[level];
  const t = (x - SET.rack.x0) / (SET.rack.x1 - SET.rack.x0);
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

/** Lane slope (radians, negative = falling toward the pick face). */
export const LANE_PITCH = Math.atan2(SET.rack.levels[1][1] - SET.rack.levels[1][0], SET.rack.x1 - SET.rack.x0);
