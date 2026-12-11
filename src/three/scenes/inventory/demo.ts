/*
 * Demonstration data for the inventory visibility section. Shared by the 3D
 * dashboard (drawn into canvas textures) and the page's accessible readout,
 * so both always show the same thing. Plain data, no three.js import.
 *
 * Every value here is invented sample data, labelled as such on screen. It
 * is not a live PREMPAN system and implies no software integration.
 */
export const DEMO_LABEL = 'Demonstration data';

export type PanelId = 'overview' | 'sku' | 'inout' | 'orders' | 'dispatch' | 'movement';

export type DemoPanel = {
  id: PanelId;
  name: string;
  /** One line on what the panel is for (page copy). */
  about: string;
  /** Small table: header row + rows. */
  head: string[];
  rows: string[][];
};

export const PANELS: DemoPanel[] = [
  {
    id: 'overview',
    name: 'Inventory overview',
    about: 'Stock on hand by category and location, in one view.',
    head: ['Category', 'Locations', 'Units'],
    rows: [
      ['Cartons', '24', '1,240'],
      ['Polybags', '9', '860'],
      ['Master cartons', '6', '144'],
    ],
  },
  {
    id: 'sku',
    name: 'SKU information',
    about: 'Each SKU with its batch, expiry and bin location.',
    head: ['SKU', 'Batch', 'Expiry', 'Bin'],
    rows: [
      ['SKU-A01', 'B-07', 'Mar 2027', 'A-03-2'],
      ['SKU-A02', 'B-07', 'Mar 2027', 'A-03-4'],
      ['SKU-B14', 'B-11', 'Aug 2027', 'B-01-1'],
    ],
  },
  {
    id: 'inout',
    name: 'Inbound and outbound',
    about: 'What has arrived, what is being checked and what has left.',
    head: ['Reference', 'Direction', 'Status'],
    rows: [
      ['GRN-0142', 'Inbound', 'Checked'],
      ['GRN-0143', 'Inbound', 'Unloading'],
      ['OB-0388', 'Outbound', 'Loaded'],
    ],
  },
  {
    id: 'orders',
    name: 'Order processing',
    about: 'Orders moving from received to picked, packed and ready.',
    head: ['Order', 'Channel', 'Stage'],
    rows: [
      ['ORD-1021', 'B2B', 'Picking'],
      ['ORD-1022', 'Ecommerce', 'Packed'],
      ['ORD-1023', 'Quick commerce', 'Received'],
    ],
  },
  {
    id: 'dispatch',
    name: 'Dispatch tracking',
    about: 'Each dispatch with its vehicle, route and hand-over status.',
    head: ['Dispatch', 'Route', 'Status'],
    rows: [
      ['DSP-0311', 'Route 1', 'Handed over'],
      ['DSP-0312', 'Route 2', 'Loading'],
      ['DSP-0313', 'Route 3', 'Scheduled'],
    ],
  },
  {
    id: 'movement',
    name: 'Stock movement',
    about: 'Every move in, out and between locations, recorded.',
    head: ['SKU', 'From', 'To', 'Units'],
    rows: [
      ['SKU-A01', 'Dock 1', 'A-03-2', '48'],
      ['SKU-B14', 'B-01-1', 'Packing', '12'],
      ['SKU-A02', 'Packing', 'Dock 2', '6'],
    ],
  },
];

/*
 * Story beats over section progress 0..1 (the section is pinned).
 * carton → scan → panels emerge → camera tours the six panels → the
 * dashboard dissolves into the India map that the next section shows.
 */
export const INV_BEATS = {
  carton: [0.0, 0.13],
  scan: [0.13, 0.24],
  emerge: [0.24, 0.36],
  tour: [0.36, 0.86],
  toMap: [0.86, 1.0],
} as const;

/** Each panel's focus window inside the tour. */
export const PANEL_BEATS: Record<PanelId, [number, number]> = (() => {
  const [a, b] = INV_BEATS.tour;
  const step = (b - a) / PANELS.length;
  const out = {} as Record<PanelId, [number, number]>;
  PANELS.forEach((p, i) => (out[p.id] = [a + step * i, a + step * (i + 1)]));
  return out;
})();

/** Panel in focus at progress p, or -1 outside the tour. */
export function panelAt(p: number) {
  const [a, b] = INV_BEATS.tour;
  if (p < a) return -1;
  if (p >= b) return PANELS.length - 1;
  return Math.min(PANELS.length - 1, Math.floor(((p - a) / (b - a)) * PANELS.length));
}
