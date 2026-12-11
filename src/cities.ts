/*
 * PREMPAN locations shown on the India network map. Only add a place here once
 * PREMPAN has confirmed it: this list drives the named pins, the routes between
 * them, the location list and the counts. With one location the map shows a
 * conceptual network (unnamed, clearly labelled) instead of coverage.
 *
 *   { name: 'Mumbai', state: 'Maharashtra', lon: 72.8777, lat: 19.076, kind: 'warehouse' }
 * kind: 'hq' (one only), 'warehouse' (operated storage) or 'service'
 * (served by transport, no warehouse there).
 */
export type CityKind = 'hq' | 'warehouse' | 'service';

export interface City {
  name: string;
  state: string;
  lon: number;
  lat: number;
  kind: CityKind;
  /** Shown when the pin is selected. */
  note?: string;
}

/**
 * PLACEHOLDER. Pune is PREMPAN's published head office (prempan.com). The
 * other cities are Godamwale's listed warehouse cities, used at the client's
 * request until PREMPAN sends its confirmed list. While CITIES_ARE_PLACEHOLDER
 * is true the page shows a visible notice that these are not confirmed
 * PREMPAN locations. Replace the entries and set it to false when the real
 * list arrives.
 */
export const CITIES_ARE_PLACEHOLDER = true;

export const CITIES: City[] = [
  { name: 'Pune', state: 'Maharashtra', lon: 73.8567, lat: 18.5204, kind: 'hq', note: 'Head office' },
  { name: 'Mumbai', state: 'Maharashtra', lon: 72.8777, lat: 19.076, kind: 'warehouse' },
  { name: 'Bhiwandi', state: 'Maharashtra', lon: 73.0483, lat: 19.2813, kind: 'warehouse' },
  { name: 'Chakan', state: 'Maharashtra', lon: 73.863, lat: 18.7606, kind: 'warehouse' },
  { name: 'Delhi', state: 'Delhi', lon: 77.1025, lat: 28.7041, kind: 'warehouse' },
  { name: 'Ghaziabad', state: 'Uttar Pradesh', lon: 77.4538, lat: 28.6692, kind: 'warehouse' },
  { name: 'Jaipur', state: 'Rajasthan', lon: 75.7873, lat: 26.9124, kind: 'warehouse' },
  { name: 'Ahmedabad', state: 'Gujarat', lon: 72.5714, lat: 23.0225, kind: 'warehouse' },
  { name: 'Indore', state: 'Madhya Pradesh', lon: 75.8577, lat: 22.7196, kind: 'warehouse' },
  { name: 'Raipur', state: 'Chhattisgarh', lon: 81.6296, lat: 21.2514, kind: 'warehouse' },
  { name: 'Kolkata', state: 'West Bengal', lon: 88.3639, lat: 22.5726, kind: 'warehouse' },
  { name: 'Hyderabad', state: 'Telangana', lon: 78.4867, lat: 17.385, kind: 'warehouse' },
  { name: 'Bengaluru', state: 'Karnataka', lon: 77.5946, lat: 12.9716, kind: 'warehouse' },
  { name: 'Chennai', state: 'Tamil Nadu', lon: 80.2707, lat: 13.0827, kind: 'warehouse' },
  { name: 'Coimbatore', state: 'Tamil Nadu', lon: 76.9558, lat: 11.0168, kind: 'warehouse' },
];

/** True while only the head office is listed: routes are then drawn as a concept, not coverage. */
export const NETWORK_IS_CONCEPTUAL = CITIES.length < 2;
