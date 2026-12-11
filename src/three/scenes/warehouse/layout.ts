/*
 * Where everything stands in the warehousing scene (world metres).
 *
 * Origin: floor level at the middle of the dock door. The inside face of
 * the dock wall is z = 0 and the warehouse floor is +z; the yard outside
 * (-z) is a dock height lower. Racks stand against the wall to the right of
 * the door (+x). The camera mostly looks down the aisle along the wall, so
 * the wall, racks and door sit on the right of the frame and the open,
 * dark floor on the left carries the page copy.
 *
 * The shared night shaders (NIGHT_GLSL) read the door as an opening in the
 * z = 0 plane of half width uHalfW and height uDoorH centred on x = 0, so the
 * door is kept at the origin.
 */
export type XZ = [number, number];

/** Same opening as the hero shutter (so its beam and spill geometry fit). */
export const DOOR = { halfW: 1.55, h: 2.9 } as const;

/** Yard level outside, relative to the warehouse floor. */
export const YARD_Y = -1.2;

export const RACK = {
  /** Bay centres; the rack's front (aisle) faces +z. */
  bays: [3.65, 6.35] as number[],
  z: 0.72,
  levels: 3,
  code: 'B-04',
  /** Which bay and level lights up in the inventory beat. */
  lit: { bay: 0, level: 1 },
  /** [bay, level] that carry a loaded pallet. */
  filled: [
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
  ] as [number, number][],
};

/** The pallet the forklift picks: staged on the floor in front of bay 0. */
export const PICK = { x: 3.65, z: 2.36, yaw: Math.PI } as const;

/** Two sodium lamps: a high-bay over the rack aisle and a wall-pack right of the door. */
export const LAMPS = {
  bay: [4.6, 6.0, 3.0] as [number, number, number],
  dock: [2.0, 3.66, 0.3] as [number, number, number],
  /** Downlight axis shared by both (the shared GLSL has one axis). */
  axis: [0, -1, 0.3] as [number, number, number],
};

/** Yard floodlight outside (lights the truck through the door). */
export const YARD_LAMP = [-3.2, 5.2, -6.5] as [number, number, number];

/** PREMPAN truck parked in the yard, rear three-quarter to the door. */
export const TRUCK = { x: -3.6, z: -6.4, yaw: 2.05 } as const;

/** Wall extent (it fades into the night well before its ends). */
export const WALL = { x0: -12, x1: 12, top: 7 } as const;
