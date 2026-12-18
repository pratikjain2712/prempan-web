/**
 * IndiaMap2D: a flat SVG map of India for the network section.
 *
 * Scroll drives it (progress 0..1 from the pinned section):
 *   0.00-0.20  the outline draws itself, then the land fills in
 *   0.16-0.24  Pune, the head office, lights up and starts to pulse
 *   0.24-0.80  routes draw out from Pune to each city, nearest first;
 *              each city's pin pops in as its route arrives
 *   after      small lights travel along the routes (CSS, skipped for
 *              reduced motion)
 * Everything runs backwards when the visitor scrolls back up.
 *
 * Styles are written straight to the elements from the frame loop, so
 * scrolling never re-renders React. Outline: DataMeet India, CC BY 4.0.
 */
import { useMemo, useRef, type RefObject } from 'react';
import { INDIA_H, INDIA_PATH, INDIA_W, project } from './indiaPath';
import { CITIES } from '../cities';
import { useNearFrame } from './useNearFrame';
import { REDUCED } from '../three/core/quality';

type Progress = { current: number };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const span = (p: number, a: number, d: number) => ease(clamp01((p - a) / d));

/** Label side for each city: r = right of the pin, l = left; absent = no label (too close to a neighbour). */
const LABEL: Record<string, 'r' | 'l'> = {
  Pune: 'r', Mumbai: 'l', Delhi: 'l', Jaipur: 'l', Ahmedabad: 'l', Indore: 'r', Raipur: 'r',
  Kolkata: 'r', Hyderabad: 'r', Bengaluru: 'l', Chennai: 'r', Coimbatore: 'l',
};

const ROUTE_START = 0.24;
const ROUTE_END = 0.8;
const ROUTE_DUR = 0.12;

export function IndiaMap2D({
  section,
  progress,
  highlight,
}: {
  section: RefObject<HTMLElement>;
  progress: Progress;
  highlight: string | null;
}) {
  const hub = CITIES.find((c) => c.kind === 'hq') ?? CITIES[0];
  const [hx, hy] = project(hub.lon, hub.lat);

  const routes = useMemo(() => {
    const others = CITIES.filter((c) => c !== hub)
      .map((c) => {
        const [x, y] = project(c.lon, c.lat);
        return { c, x, y, dist: Math.hypot(x - hx, y - hy) };
      })
      .sort((a, b) => a.dist - b.dist);
    const step = others.length > 1 ? (ROUTE_END - ROUTE_DUR - ROUTE_START) / (others.length - 1) : 0;
    return others.map((o, i) => {
      // A gentle arc: control point pushed sideways from the midpoint.
      const mx = (hx + o.x) / 2;
      const my = (hy + o.y) / 2;
      const bend = Math.min(0.22 * o.dist, 34);
      const nx = -(o.y - hy) / (o.dist || 1);
      const ny = (o.x - hx) / (o.dist || 1);
      const d = `M${hx.toFixed(1)} ${hy.toFixed(1)} Q${(mx + nx * bend).toFixed(1)} ${(my + ny * bend).toFixed(1)} ${o.x.toFixed(1)} ${o.y.toFixed(1)}`;
      return { ...o, d, start: ROUTE_START + i * step };
    });
  }, [hub, hx, hy]);

  const svg = useRef<SVGSVGElement>(null);
  const last = useRef(-1);

  useNearFrame(
    section,
    () => {
      const root = svg.current;
      if (!root) return;
      const p = REDUCED ? 1 : progress.current;
      if (Math.abs(p - last.current) < 0.0005) return;
      last.current = p;

      const q = <T extends Element>(s: string) => root.querySelectorAll<T & ElementCSSInlineStyle>(s);
      const outline = span(p, 0, 0.16);
      q<SVGPathElement>('.m2-outline').forEach((e) => (e.style.strokeDashoffset = String(1 - outline)));
      q<SVGPathElement>('.m2-land').forEach((e) => (e.style.opacity = String(span(p, 0.1, 0.12))));
      const hubOn = span(p, 0.16, 0.08);
      q<SVGGElement>('.m2-hub').forEach((e) => {
        e.style.opacity = String(hubOn);
        e.style.transform = `scale(${0.4 + 0.6 * hubOn})`;
      });
      routes.forEach((r, i) => {
        const t = span(p, r.start, ROUTE_DUR);
        const pin = span(p, r.start + ROUTE_DUR * 0.8, 0.04);
        const line = root.querySelector<SVGPathElement>(`[data-r="${i}"] .m2-route`);
        const glow = root.querySelector<SVGPathElement>(`[data-r="${i}"] .m2-glow`);
        const dot = root.querySelector<SVGGElement>(`[data-r="${i}"] .m2-pin`);
        // Round caps would draw a dot even for a zero-length dash: hide until it starts.
        if (line) {
          line.style.strokeDashoffset = String(1 - t);
          line.style.opacity = t > 0.002 ? '1' : '0';
        }
        if (glow) {
          glow.style.strokeDashoffset = String(1 - t);
          glow.style.opacity = t > 0.002 ? '1' : '0';
        }
        if (dot) {
          dot.style.opacity = String(pin);
          dot.style.transform = `scale(${0.3 + 0.7 * pin})`;
        }
      });
      root.classList.toggle('is-flowing', p >= ROUTE_END);
    },
    [routes, progress],
  );

  const pad = 14;
  return (
    <svg
      ref={svg}
      className={`m2${highlight ? ' has-hi' : ''}`}
      viewBox={`${-pad} ${-pad} ${INDIA_W + pad * 2} ${INDIA_H + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Map of India with routes from ${hub.name} to ${routes.length} cities`}
    >
      <defs>
        <pattern id="m2-dots" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.55" fill="#9ba8b8" opacity="0.32" />
        </pattern>
        <radialGradient id="m2-halo">
          <stop offset="0" stopColor="#ff7a1a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff7a1a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className="m2-land">
        <path d={INDIA_PATH} fill="#0f1a2c" />
        <path d={INDIA_PATH} fill="url(#m2-dots)" />
      </g>
      <path className="m2-outline" d={INDIA_PATH} pathLength={1} />

      {routes.map((r, i) => (
        <g key={r.c.name} data-r={i} className={`m2-city${highlight === r.c.name ? ' is-hi' : ''}`}>
          <path className="m2-glow" d={r.d} pathLength={1} />
          <path className="m2-route" d={r.d} pathLength={1} />
          <path className="m2-flow" d={r.d} pathLength={1} style={{ animationDelay: `${-(i * 0.37) % 2.4}s` }} />
          <g className="m2-pin" style={{ transformOrigin: `${r.x}px ${r.y}px` }}>
            <circle cx={r.x} cy={r.y} r="7" fill="url(#m2-halo)" />
            <circle className="m2-dot" cx={r.x} cy={r.y} r="2.3" />
            {(LABEL[r.c.name] || highlight === r.c.name) && (
              <text
                className="m2-label notranslate"
                x={r.x + ((LABEL[r.c.name] ?? 'r') === 'r' ? 5 : -5)}
                y={r.y + 2.6}
                textAnchor={(LABEL[r.c.name] ?? 'r') === 'r' ? 'start' : 'end'}
               
              >
                {r.c.name}
              </text>
            )}
          </g>
        </g>
      ))}

      <g className={`m2-hub${highlight === hub.name ? ' is-hi' : ''}`} style={{ transformOrigin: `${hx}px ${hy}px` }}>
        <circle className="m2-pulse" cx={hx} cy={hy} r="4" />
        <circle cx={hx} cy={hy} r="11" fill="url(#m2-halo)" />
        <circle className="m2-hubdot" cx={hx} cy={hy} r="3.6" />
        <text className="m2-label m2-hublabel notranslate" x={hx - 5} y={hy + 12} textAnchor="end">
          {hub.name}, head office
        </text>
      </g>
    </svg>
  );
}
