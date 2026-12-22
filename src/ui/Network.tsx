import { useRef, useState } from 'react';
import { NETWORK } from '../content';
import { CITIES, CITIES_ARE_PLACEHOLDER, NETWORK_IS_CONCEPTUAL, type CityKind } from '../cities';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { useNearFrame } from './useNearFrame';
import { ROOT } from '../site';
import { IndiaMap2D } from './IndiaMap2D';

const KIND_LABEL: Record<CityKind, string> = { hq: 'Head office', warehouse: 'Warehouse', service: 'Served by transport' };

/*
 * India network. A pinned section: scroll drives a flat 2D map (the outline
 * draws, Pune lights up, routes run out to each city and their pins land). Only
 * locations in src/cities.ts are named; while that list holds just the head
 * office, the routes are a labelled concept, not coverage.
 * Choosing a location in the list highlights its pin (hover, focus or click).
 */
export function Network() {
  const sec = useRef<HTMLElement>(null);
  const progress = useSectionProgress(sec, 'pin', 1);
  const [focus, setFocus] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const shown = focus ?? pinned;
  const [revealed, setRevealed] = useState(REDUCED);

  // The location list fades in once the pins have landed on the map.
  const wasRevealed = useRef(REDUCED);
  useNearFrame(
    sec,
    () => {
      const r = progress.current > 0.12; // early, so the copy column never sits half empty
      if (r === wasRevealed.current) return;
      wasRevealed.current = r;
      setRevealed(r);
    },
    [progress],
    !REDUCED,
  );

  return (
    <section id="network" className="net3" ref={sec} aria-labelledby="network-t">
      <div className="net3-pin">
        <div className="net3-view net2d">
          <IndiaMap2D section={sec} progress={progress} highlight={shown} />
        </div>
        <div className="net3-scrim" aria-hidden="true" />

        <div className="net3-copy">
          <h2 id="network-t">{NETWORK.title}</h2>
          <p className="net3-text">{NETWORK.text}</p>

          <div className={`net3-places${revealed ? ' is-in' : ''}`}>
            {CITIES.length > 1 && (
              <p className="net3-count">
                {CITIES.length} locations across {new Set(CITIES.map((c) => c.state)).size} states
              </p>
            )}
            <ul aria-label="PREMPAN locations" className={CITIES.length > 1 ? 'is-many' : undefined}>
              {CITIES.map((c) => (
                <li key={c.name}>
                  <button
                    type="button"
                    aria-pressed={pinned === c.name}
                    onMouseEnter={() => setFocus(c.name)}
                    onMouseLeave={() => setFocus(null)}
                    onFocus={() => setFocus(c.name)}
                    onBlur={() => setFocus(null)}
                    onClick={() => setPinned((p) => (p === c.name ? null : c.name))}
                  >
                    <span className={`net3-dot kind-${c.kind}`} aria-hidden="true" />
                    <span className="net3-name" translate="no">{c.name}</span>
                    <span className="net3-kind">
                      {CITIES.length > 1 ? (c.kind === 'hq' ? 'Head office' : c.state) : `${c.note ?? KIND_LABEL[c.kind]}, ${c.state}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {CITIES_ARE_PLACEHOLDER && (
              <p className="net3-note net3-placeholder" role="note">
                {NETWORK.placeholderNote}
              </p>
            )}
            {NETWORK_IS_CONCEPTUAL && (
              <p className="net3-note" role="note">
                {NETWORK.conceptNote}
              </p>
            )}
            {CITIES.length > 1 && (
              <a className="net3-all" href={`${ROOT}locations/`}>
                See all {CITIES.length} locations
              </a>
            )}
            <a className="net3-cta" href="#contact">
              {NETWORK.cta}
            </a>
          </div>
        </div>
      </div>
      <p className="net3-credit">
        Map boundary:{' '}
        <a href="https://github.com/datameet/maps" target="_blank" rel="noopener noreferrer">
          DataMeet India (CC BY 4.0)<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
    </section>
  );
}
