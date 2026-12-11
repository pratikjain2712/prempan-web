/*
 * Hotspot hand-off between the lazily loaded WarehouseScene and the page.
 * Plain data, no three.js import, so the page bundle stays small.
 *
 * The scene projects each anchor every frame and writes its position in the
 * section's box (0..1, origin top-left) into HOTSPOTS. The page reads it in
 * rAF and moves the DOM markers. `seen` is false when the anchor is behind
 * the camera or outside the frame.
 */
export type HotspotId = 'space' | 'inventory' | 'handling' | 'distribution' | 'vas';

export type HotspotState = { x: number; y: number; seen: boolean };

export const HOTSPOT_IDS: HotspotId[] = ['space', 'inventory', 'handling', 'distribution', 'vas'];

export const HOTSPOTS: Record<HotspotId, HotspotState> = {
  space: { x: 0, y: 0, seen: false },
  inventory: { x: 0, y: 0, seen: false },
  handling: { x: 0, y: 0, seen: false },
  distribution: { x: 0, y: 0, seen: false },
  vas: { x: 0, y: 0, seen: false },
};

/**
 * When each service is the active one, as section progress (0..1).
 * The scene's timeline follows the same beats.
 */
export const BEATS: Record<HotspotId, [number, number]> = {
  space: [0.04, 0.22], // rack segment: shared and dedicated space
  inventory: [0.22, 0.38], // a rack location lights up with its code
  handling: [0.38, 0.6], // forks lift the pallet
  distribution: [0.6, 0.78], // forklift carries toward dock and truck
  vas: [0.78, 1.0], // camera settles on the signature carton label
};
