import { useRef, useState } from 'react';
import type { Demo } from '../KitApp';
import { FloatingDashboard, IndiaNetworkMap } from '../../three/objects';
import { useScrub } from '../../three/core';

/** Reveal over the first 70% of the scroll, then step the highlighted row. */
function DashboardDemo() {
  const reveal = useRef(0);
  const [row, setRow] = useState(-1);
  useScrub((p) => {
    reveal.current = Math.min(1, p / 0.7);
    const r = p < 0.72 ? -1 : Math.min(3, Math.floor((p - 0.72) / 0.07));
    if (r !== row) setRow(r);
  });
  // 0.8: the 'panel' camera preset frames the 1.8 m panel too tightly (see report).
  return <FloatingDashboard reveal={reveal} highlightRow={row} />;
}

/** Map reveal follows scroll; at the end the filter keeps only the north. */
const NORTH = ['Delhi', 'Gurugram', 'Noida', 'Jaipur', 'Chandigarh', 'Ludhiana', 'Lucknow'];
function MapDemo() {
  const [north, setNorth] = useState(false);
  useScrub((p) => {
    const n = p > 0.88;
    if (n !== north) setNorth(n);
  });
  return <IndiaNetworkMap filter={north ? NORTH : null} />;
}

export const dataDemos: Demo[] = [
  {
    id: 'dashboard',
    name: 'Inventory dashboard',
    camera: 'panel',
    lighting: 'studioDark',
    floor: 0,
    shadow: false,
    note: 'Scroll: the panel slides in, rows appear one by one, the charts grow and the cards float in; then each row is highlighted in turn. Marked "Example view", sample data only.',
    scene: <DashboardDemo />,
  },
  {
    id: 'indiaMap',
    name: 'India network map',
    camera: 'map',
    lighting: 'studioDark',
    floor: 0,
    shadow: false,
    note: 'Scroll: the dots fade in from Pune, routes draw out to each city and the markers land. At the end, a filter dims all but the northern cities. Cities are sample data.',
    scene: <MapDemo />,
  },
];
