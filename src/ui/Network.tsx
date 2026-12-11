/*
 * Cities served. The 3D moment draws the map; this panel carries the words,
 * counts and a searchable list, all derived from CITIES (src/cities.ts).
 * Search results are broadcast as a `prempan:cities` CustomEvent
 * (detail: { names: string[] | null }, null = no filter) so the map can dim
 * the cities that do not match.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CITIES, CITIES_ARE_SAMPLE, type City, type CityKind } from '../cities';

const KIND_LABEL: Record<CityKind, string> = { hq: 'Head office', warehouse: 'Warehouse', service: 'Delivery' };
const KIND_ORDER: Record<CityKind, number> = { hq: 0, warehouse: 1, service: 2 };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const norm = (s: string) => s.toLocaleLowerCase('en-IN').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function Network() {
  const [query, setQuery] = useState('');
  const uid = useId().replace(/:/g, '');
  const list = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  const sorted = useMemo(
    () => [...CITIES].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name)),
    [],
  );
  const states = new Set(CITIES.map((c) => c.state)).size;
  const q = norm(query);
  const matches = (c: City) => !q || norm(c.name).includes(q) || norm(c.state).includes(q);
  const groups = useMemo(() => {
    const m = new Map<string, City[]>();
    sorted.filter(matches).forEach((c) => m.set(c.state, [...(m.get(c.state) ?? []), c]));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, q]);
  const matchCount = groups.reduce((n, [, l]) => n + l.length, 0);

  useEffect(() => {
    const names = q ? groups.flatMap(([, l]) => l.map((c) => c.name)) : null;
    window.dispatchEvent(new CustomEvent('prempan:cities', { detail: { names } }));
  }, [groups, q]);

  // Only make the list a focusable scroll region when it actually scrolls.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const check = () => setScrolls(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [groups]);

  return (
    <section id="network" className="network" data-track aria-labelledby="network-t">
      <div className="net-pin">
        <div className="view poster-network" data-moment="network" />
      </div>
      <div className="net-panel">
        <h2 id="network-t">Serving businesses across India</h2>
        <p className="net-lede">
          Headquartered in Pune. Tell us where your stock needs to be and we’ll plan storage and transport around it.
        </p>
        {CITIES_ARE_SAMPLE && (
          <p className="net-sample" role="note">
            Sample data for preview: the cities shown are placeholders, not confirmed coverage.
          </p>
        )}
        {CITIES.length > 1 && (
          <p className="net-counts">
            {plural(CITIES.length, 'city', 'cities')} across {plural(states, 'state', 'states')}
          </p>
        )}
        <label className="net-search" htmlFor={`${uid}-q`}>
          <span>Find your city</span>
          <input
            id={`${uid}-q`}
            type="search"
            name="city"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pune, or a state such as Gujarat"
            autoComplete="off"
            spellCheck={false}
            aria-controls={`${uid}-list`}
          />
        </label>
        <p className="sr-only" role="status" aria-live="polite">
          {q ? plural(matchCount, 'city matches', 'cities match') : ''}
        </p>
        <div
          id={`${uid}-list`}
          ref={list}
          className="net-list"
          {...(scrolls ? { tabIndex: 0, role: 'region', 'aria-label': 'Cities by state' } : {})}
        >
          {groups.length > 0 ? (
            groups.map(([state, cities]) => (
              <div key={state} className="net-state">
                <h3>{state}</h3>
                <ul>
                  {cities.map((c) => (
                    <li key={c.name} className={`kind-${c.kind}`}>
                      <span translate="no">{c.name}</span>
                      <span className="net-kind">{KIND_LABEL[c.kind]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className="net-empty">
              No listed city matches “{query.trim()}”. <a href="#contact">Ask us about coverage for your city.</a>
            </p>
          )}
        </div>
        <p className="net-credit">
          Map boundary:{' '}
          <a href="https://github.com/datameet/maps" target="_blank" rel="noopener noreferrer">
            DataMeet India (CC BY 4.0)
          </a>
        </p>
      </div>
    </section>
  );
}
