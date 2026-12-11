/*
 * Cities PREMPAN serves. This array is the single source of truth for the
 * "Cities we serve" section (src/ui/Coverage.tsx): the map pins, the arcs from
 * HQ, the city list grouped by state, the search, the SVG's accessible label
 * and the "N cities · M states" counts are all derived from it. Nothing on the
 * section is hard-coded, so only add places the client has confirmed.
 *
 * To add a city, append an entry:
 *   { name: 'Mumbai', state: 'Maharashtra', lon: 72.8777, lat: 19.076, kind: 'warehouse' }
 * - name:  city name as it should appear in the list
 * - state: state / union territory (the list is grouped by this)
 * - lon, lat: decimal degrees (east, north), e.g. from Google Maps
 * - kind:  'hq' (head office, one only), 'warehouse' (own / operated storage)
 *          or 'service' (served by transport, no warehouse there)
 * The counts row appears automatically once there is more than one city.
 */
export type CityKind = 'hq' | 'warehouse' | 'service';

export interface City {
  name: string;
  state: string;
  lon: number;
  lat: number;
  kind: CityKind;
}

/**
 * TEST DATA. Everything after Pune is a sample list of major cities used to
 * preview the map, NOT confirmed PREMPAN coverage. While this flag is true the
 * section shows a visible "Sample data" notice. When the client's final list
 * arrives: replace the sample entries and set CITIES_ARE_SAMPLE to false.
 */
export const CITIES_ARE_SAMPLE = true;

export const CITIES: City[] = [
  { name: 'Pune', state: 'Maharashtra', lon: 73.8567, lat: 18.5204, kind: 'hq' },
  // ---- sample cities (test data) ----
  { name: 'Mumbai', state: 'Maharashtra', lon: 72.8777, lat: 19.076, kind: 'warehouse' },
  { name: 'Bhiwandi', state: 'Maharashtra', lon: 73.0483, lat: 19.2813, kind: 'warehouse' },
  { name: 'Nagpur', state: 'Maharashtra', lon: 79.0882, lat: 21.1458, kind: 'service' },
  { name: 'Delhi', state: 'Delhi', lon: 77.1025, lat: 28.7041, kind: 'warehouse' },
  { name: 'Gurugram', state: 'Haryana', lon: 77.0266, lat: 28.4595, kind: 'warehouse' },
  { name: 'Noida', state: 'Uttar Pradesh', lon: 77.391, lat: 28.5355, kind: 'service' },
  { name: 'Lucknow', state: 'Uttar Pradesh', lon: 80.9462, lat: 26.8467, kind: 'service' },
  { name: 'Jaipur', state: 'Rajasthan', lon: 75.7873, lat: 26.9124, kind: 'service' },
  { name: 'Ahmedabad', state: 'Gujarat', lon: 72.5714, lat: 23.0225, kind: 'warehouse' },
  { name: 'Surat', state: 'Gujarat', lon: 72.8311, lat: 21.1702, kind: 'service' },
  { name: 'Indore', state: 'Madhya Pradesh', lon: 75.8577, lat: 22.7196, kind: 'service' },
  { name: 'Bengaluru', state: 'Karnataka', lon: 77.5946, lat: 12.9716, kind: 'warehouse' },
  { name: 'Chennai', state: 'Tamil Nadu', lon: 80.2707, lat: 13.0827, kind: 'warehouse' },
  { name: 'Coimbatore', state: 'Tamil Nadu', lon: 76.9558, lat: 11.0168, kind: 'service' },
  { name: 'Hyderabad', state: 'Telangana', lon: 78.4867, lat: 17.385, kind: 'warehouse' },
  { name: 'Kochi', state: 'Kerala', lon: 76.2673, lat: 9.9312, kind: 'service' },
  { name: 'Kolkata', state: 'West Bengal', lon: 88.3639, lat: 22.5726, kind: 'warehouse' },
  { name: 'Guwahati', state: 'Assam', lon: 91.7362, lat: 26.1445, kind: 'service' },
  { name: 'Bhubaneswar', state: 'Odisha', lon: 85.8245, lat: 20.2961, kind: 'service' },
  { name: 'Patna', state: 'Bihar', lon: 85.1376, lat: 25.5941, kind: 'service' },
  { name: 'Chandigarh', state: 'Chandigarh', lon: 76.7794, lat: 30.7333, kind: 'service' },
  { name: 'Ludhiana', state: 'Punjab', lon: 75.8573, lat: 30.901, kind: 'service' },
];
