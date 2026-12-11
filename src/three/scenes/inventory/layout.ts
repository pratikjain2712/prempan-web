/*
 * Where everything sits in the inventory scene, as plain data (metres, no
 * three.js import), shared by the scene and its camera path.
 *
 *   y up, the camera looks roughly along -z. Floor at y = 0.
 *
 *   carton   glides in from the dark (z = -3.4) through the scanner arch
 *            (z = ARCH_Z) and stops in front of it, label to camera
 *   panels   six glass panels on a gentle arc behind the arch, two rows of
 *            three, all facing a point in front of the carton
 *   map      the India dot map lies on the floor further back, centred on
 *            MAP.center, so the carton and arch sit "south of India"
 */
import { PANELS } from './demo';

export type Vec3 = [number, number, number];

/** Panel size (m). The canvas layout is 1024 x 640 px, the same 1.6 : 1. */
export const PANEL = { w: 1.0, h: 0.625 } as const;

/** The scanner arch straddles the carton's path here (its local x spans world x). */
export const ARCH_Z = -0.75;

/** Carton base centre: start, and where it stops after the scan. */
export const CARTON_PATH = { from: [0, 0, -3.4] as Vec3, to: [0, 0, 0.25] as Vec3 };

/** Shipping label centre on the stopped carton (SignatureCarton LABEL_POS + half its width). */
export const LABEL: { at: Vec3; w: number; h: number } = { at: [0.1275, 0.165, 0.25 + 0.2016], w: 0.165, h: 0.109 };

/** The arc the panels sit on: centre (x, z) and radius; panels face the centre. */
const ARC = { x: 0, z: 1.0, r: 3.6 };
const COL = [-0.4, 0, 0.4]; // radians around the arc
const ROW_Y = { top: 2.1, bottom: 1.24 };

export type Slot = { at: Vec3; yaw: number };

/**
 * Slot per panel, in PANELS order. The tour snakes: top row left to right
 * (overview, sku, inout), then bottom row right to left (orders, dispatch,
 * movement), so the camera never jumps across the cluster.
 */
const GRID: [number, 'top' | 'bottom'][] = [
  [0, 'top'],
  [1, 'top'],
  [2, 'top'],
  [2, 'bottom'],
  [1, 'bottom'],
  [0, 'bottom'],
];

export const SLOTS: Slot[] = PANELS.map((_, i) => {
  const [c, row] = GRID[i];
  const a = COL[c];
  const back = row === 'top' ? 0.14 : 0;
  const r = ARC.r + back;
  // a little irregularity so the cluster does not read as a flat grid
  const dy = [0.03, 0.06, -0.02, 0.0, -0.04, 0.02][i];
  return { at: [ARC.x + r * Math.sin(a), ROW_Y[row] + dy, ARC.z - r * Math.cos(a)], yaw: -a };
});

/** Centre of the whole cluster (for the overview framing). */
export const CLUSTER: Vec3 = [0, (ROW_Y.top + ROW_Y.bottom) / 2, -2.25];

/**
 * The India dot map on the floor: centre and size (the IndiaNetworkMap
 * registry size, 5 x 5.6 m), so it matches the next section's map.
 */
export const MAP = { center: [0, 0.004, -3.75] as Vec3, w: 5, d: 5.6 };
