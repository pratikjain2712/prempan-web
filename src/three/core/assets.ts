import { ROOT } from '../../site';
/**
 * Shared asset registry. Each hero object has one entry: its real-world
 * size (metres, used for framing and layout) and an optional GLB.
 *
 * Today every object is built in code. When a Blender model is ready, put
 * it in public/models/ and set `glb`; the object component loads it through
 * useAssetModel() and keeps its named moving parts, so scene animation does
 * not change.
 */
export type AssetId =
  | 'carton'
  | 'truck'
  | 'forklift'
  | 'pallet'
  | 'scanner'
  | 'conveyor'
  | 'rack'
  | 'dashboard'
  | 'indiaMap'
  | 'shutter'
  | 'packingStation'
  | 'pickShelf'
  | 'deliveryBag';

export type AssetSpec = {
  label: string;
  /** width x height x depth in metres */
  size: [number, number, number];
  glb: string | null;
  /** Named parts a GLB must provide so animation keeps working. */
  parts: string[];
};

export const ASSETS: Record<AssetId, AssetSpec> = {
  carton: { label: 'Signature PREMPAN carton', size: [0.6, 0.4, 0.4], glb: null, parts: ['flapL', 'flapR', 'tape', 'label'] },
  truck: { label: 'PREMPAN truck', size: [2.4, 3.2, 7.2], glb: null, parts: ['doorL', 'doorR', 'wheels', 'tailLights'] },
  forklift: { label: 'Forklift', size: [1.2, 2.2, 2.6], glb: null, parts: ['mast', 'carriage', 'forks'] },
  pallet: { label: 'Pallet', size: [1.2, 0.15, 1.0], glb: null, parts: [] },
  scanner: { label: 'Barcode scanner arch', size: [1.2, 1.6, 0.4], glb: null, parts: ['beam'] },
  conveyor: { label: 'Roller conveyor', size: [3, 0.8, 0.8], glb: null, parts: ['rollers'] },
  rack: { label: 'Storage rack segment', size: [2.7, 3.2, 1.1], glb: null, parts: ['beams'] },
  dashboard: { label: 'Inventory dashboard', size: [1.8, 1.1, 0.05], glb: null, parts: [] },
  indiaMap: { label: 'India network map', size: [5, 0.2, 5.6], glb: null, parts: [] },
  shutter: { label: 'PREMPAN roller shutter', size: [3.6, 3.4, 0.6], glb: null, parts: ['curtain', 'lock', 'hood'] },
  packingStation: { label: 'Packing station', size: [1.3, 1.95, 0.85], glb: null, parts: ['tapeGun', 'lights'] },
  pickShelf: { label: 'Pick shelf with tote bins', size: [1.5, 1.82, 0.5], glb: null, parts: ['pickLight'] },
  deliveryBag: { label: 'Insulated delivery bag', size: [0.44, 0.42, 0.36], glb: null, parts: ['lid'] },
};

/** Public URL for an asset file, safe under the './' base. */
export const assetUrl = (path: string) => `${ROOT}${path}`;
