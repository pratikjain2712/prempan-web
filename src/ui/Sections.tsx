/*
 * Editorial sections added in the content expansion: challenge and solution,
 * solutions by channel (tabs), visibility, why Prempan, brands and FAQ.
 * All copy comes from src/content.ts. No 3D here; no scroll animation.
 */
import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BRANDS, BRAND_NOTE, CHALLENGE, FAQ, SERVICES_ALSO, SOLUTION, SOLUTIONS, SOLUTIONS_TITLE, VISIBILITY, WHY } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { MODELS_CAMERA } from '../three/scenes/models/camera';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { useNearFrame } from './useNearFrame';
import { Picture } from './Picture';

import { pageHref, ROOT, type PageId } from '../site';

const SOLUTION_PAGE: Record<string, PageId> = { b2b: 'b2b', ecom: 'ecom', qc: 'qc', cf: 'cf' };

const BusinessModelsScene = lazy(() => import('../three/scenes/BusinessModelsScene'));

export function Challenge({ points = true }: { points?: boolean } = {}) {
  return (
    <section id="why-prempan" className="sec challenge" aria-labelledby="challenge-t">
      <div className="chal-grid">
        <div className="sec-head">
          <h2 id="challenge-t">{CHALLENGE.title}</h2>
          <p>{CHALLENGE.text}</p>
        </div>
        <ul className="chal-list">
          {CHALLENGE.problems.map((p) => (
            <li key={p.name}>
              <h3>{p.name}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="sol">
        <span className="sol-line" aria-hidden="true" />
        <div className="sol-head">
          <h3 className="sol-title">{SOLUTION.title}</h3>
          <p>{SOLUTION.text}</p>
        </div>
        {points && (
          <ul className="sol-points">
            {SOLUTION.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The single-partner points, on the warehousing page (the homepage keeps only the line). */
export function OnePartner() {
  return (
    <section id="one-partner" className="sec challenge one-partner" aria-labelledby="one-partner-t">
      <div className="sol">
        <span className="sol-line" aria-hidden="true" />
        <div className="sol-head">
          <h2 className="sol-title" id="one-partner-t">{SOLUTION.title}</h2>
          <p>{SOLUTION.text}</p>
        </div>
        <ul className="sol-points">
          {SOLUTION.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/*
 * Business models. A 3D view (right on desktop, top on phones) holds one
 * vignette per model; choosing a model glides the camera to its hero object.
 * The selector is a real tablist (arrow keys, Home, End), and the panel with
 * the model's message and services sits outside the view.
 */
export function Solutions({ only }: { only?: number } = {}) {
  const sec = useRef<HTMLElement>(null);
  const progress = useSectionProgress(sec, 'pin', 0);
  const single = only !== undefined;
  const [active, setActive] = useState(only ?? 0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  // One model (a service page): the whole pinned scroll is that model's band.
  const n = single ? 1 : SOLUTIONS.length;
  /** Progress through the current model's band (0..1): drives in-scene action such as loading and wrapping the B2B pallet. */
  const phase = useRef(REDUCED ? 1 : 0);

  // Scroll steps through the models: the section is pinned and split into
  // equal bands, one per model. Reduced motion keeps it click-only.
  const lastBand = useRef(-1);
  useNearFrame(
    sec,
    () => {
      const i = Math.min(n - 1, Math.floor(progress.current * n));
      phase.current = Math.min(1, Math.max(0, progress.current * n - i));
      if (single) return;
      if (i !== lastBand.current) {
        lastBand.current = i;
        setActive(i);
      }
    },
    [progress, n, single],
    !REDUCED,
  );

  const select = (i: number, focus: boolean) => {
    setActive(i);
    // Move the page to that model's band, so scroll and selection agree.
    const el = sec.current;
    if (el && !REDUCED) {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const len = el.offsetHeight - window.innerHeight;
      window.scrollTo({ top: top + len * ((i + 0.5) / n), behavior: 'smooth' });
    }
    const t = tabs.current[i];
    if (!t) return;
    if (focus) t.focus({ preventScroll: true });
    // Keep the chosen tab in view when the tab row scrolls sideways (phones).
    const row = list.current;
    if (row && row.scrollWidth > row.clientWidth) {
      const left = t.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft || left + t.offsetWidth > row.scrollLeft + row.clientWidth) {
        row.scrollTo({ left: Math.max(0, left - 24), behavior: 'auto' });
      }
    }
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = SOLUTIONS.length;
    const map: Record<string, number> = {
      ArrowRight: (active + 1) % n,
      ArrowDown: (active + 1) % n,
      ArrowLeft: (active - 1 + n) % n,
      ArrowUp: (active - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    select(map[e.key], true);
  };

  const s = SOLUTIONS[active];

  return (
    <section id="solutions" className={`solutions bm${single ? ' one' : ''}`} ref={sec} aria-labelledby="solutions-t">
      <div className="bm-pin">
      <div className="bm-view">
        <HeroObjectScene
          className="bm-scene"
          camera={MODELS_CAMERA}
          lighting="sodiumNight"
          range="pass"
          still={0.5}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="bm-poster" />}
          label={`${s.tab}: illustration`}
        >
          <Suspense fallback={null}>
            <BusinessModelsScene model={active} phase={phase} />
          </Suspense>
        </HeroObjectScene>
      </div>
      <div className="bm-side">
        <h2 id="solutions-t">{single ? s.title : SOLUTIONS_TITLE}</h2>
        {!single && (
          <div ref={list} className="bm-tabs" role="tablist" aria-label="Business models" onKeyDown={onKey}>
            {SOLUTIONS.map((m, i) => (
              <button
                key={m.id}
                ref={(el) => (tabs.current[i] = el)}
                id={`tab-${m.id}`}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-controls={`panel-${m.id}`}
                tabIndex={i === active ? 0 : -1}
                className="bm-tab"
                onClick={() => select(i, false)}
              >
                {m.tab}
              </button>
            ))}
          </div>
        )}
        <div className="bm-panels">
          {SOLUTIONS.map((m, i) =>
            single && i !== active ? null : (
            <div
              key={m.id}
              id={`panel-${m.id}`}
              {...(single ? {} : { role: 'tabpanel', 'aria-labelledby': `tab-${m.id}`, tabIndex: 0 })}
              hidden={i !== active}
              className="bm-panel"
            >
              <h3>{m.message}</h3>
              <p className="bm-kicker">{m.kicker}</p>
              <p className="bm-text">{m.text}</p>
              <ul className="bm-points">
                {m.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <ul className="bm-tags" aria-label="Also included">
                {m.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            ),
          )}
        </div>
      </div>
      </div>
    </section>
  );
}

/* Purely decorative stock table: generic labels, no real data. */
const MOCK = [
  { sku: 'SKU-A01', batch: 'B-0425', qty: '120', status: 'In stock' },
  { sku: 'SKU-A02', batch: 'B-0425', qty: '48', status: 'Picking' },
  { sku: 'SKU-B11', batch: 'B-0318', qty: '36', status: 'Packed' },
  { sku: 'SKU-B12', batch: 'B-0318', qty: '0', status: 'Dispatched' },
  { sku: 'SKU-C07', batch: 'B-0502', qty: '64', status: 'Received' },
  { sku: 'SKU-C08', batch: 'B-0502', qty: '12', status: 'Returned' },
];

export function Visibility() {
  return (
    <section id="stock-views" className="sec visibility" aria-labelledby="visibility-t">
      <div className="vis-copy">
        <div className="sec-head">
          <h2 id="visibility-t">{VISIBILITY.title}</h2>
          <p>{VISIBILITY.text}</p>
        </div>
        <ul className="vis-points">
          {VISIBILITY.points.map((p) => (
            <li key={p.name}>
              <h3>{p.name}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="vis-mock" aria-hidden="true">
        <div className="mock-bar">
          <span className="mock-live" />
          <span>Stock</span>
          <span className="mock-sub">All locations</span>
        </div>
        <div className="mock-table">
          <div className="mock-row mock-th">
            <span>SKU</span>
            <span>Batch</span>
            <span className="num">On hand</span>
            <span>Status</span>
          </div>
          {MOCK.map((r) => (
            <div className="mock-row" key={r.sku}>
              <span>{r.sku}</span>
              <span>{r.batch}</span>
              <span className="num">{r.qty}</span>
              <span className={r.status === 'Dispatched' ? 'st st-go' : 'st'}>{r.status}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Why() {
  return (
    <section id="why" className="sec why" aria-labelledby="why-t">
      <div className="sec-head">
        <h2 id="why-t">{WHY.title}</h2>
      </div>
      <ul className="why-row">
        {WHY.reasons.map((r) => (
          <li key={r.name}>
            <h3>{r.name}</h3>
            <p>{r.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/*
 * Homepage overview of the four business models: one row each, no 3D and no
 * pinned scroll. The full business-model scene (Solutions) moves to the
 * service pages.
 */
export function SolutionsOverview() {
  return (
    <section id="solutions" className="sec solo" aria-labelledby="solo-t">
      <div className="sec-head">
        <h2 id="solo-t">{SOLUTIONS_TITLE}</h2>
      </div>
      <ul className="solo-list">
        {SOLUTIONS.map((m) => (
          <li key={m.id}>
            <a className="solo-img" href={pageHref(SOLUTION_PAGE[m.id])} tabIndex={-1} aria-hidden="true">
              <Picture base={`solutions/${m.id}`} alt="" width={800} height={600} phoneWidth={640} sizes="(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 30vw" />
            </a>
            <h3>
              <a href={pageHref(SOLUTION_PAGE[m.id])}>{m.tab}</a>
            </h3>
            <div>
              <p className="solo-msg">{m.message}</p>
              <p>{m.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="solo-also">
        {SERVICES_ALSO} See <a href={pageHref('warehousing')}>warehousing</a>,{' '}
        <a href={pageHref('stock')}>stock visibility</a> and the <a href={pageHref('industries')}>industries we serve</a>.
      </p>
    </section>
  );
}

/** Homepage proof band: the one light section on the page, with a slow line of client names. */
/** Homepage proof: a dark wall of client names around one headline.
 *  The cells reveal once as the wall enters view, then one name at a time
 *  lights up slowly; hover lights any name. Reduced motion: still. */
/** Case study address for a brand: content/case-studies/<slug>.md */
const brandSlug = (b: string) => b.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function BrandWall() {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || REDUCED) return;
    el.classList.add('will-reveal');
    let timer = 0;
    const names = () => Array.from(el.querySelectorAll<HTMLElement>('.wall-name'));
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add('is-revealed');
          if (!timer) {
            let k = 0;
            timer = window.setInterval(() => {
              const n = names();
              n.forEach((x) => x.classList.remove('is-lit'));
              n[k % n.length]?.classList.add('is-lit');
              k = (k + 5) % n.length || k + 1;
            }, 1800);
          }
        } else if (timer) {
          window.clearInterval(timer);
          timer = 0;
          names().forEach((x) => x.classList.remove('is-lit'));
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearInterval(timer);
    };
  }, []);
  return (
    <section id="brands" className="sec brands brands-wall" aria-labelledby="brands-t">
      <ul ref={ref} className="wall">
        <li className="wall-head" style={{ ['--i' as string]: 0 }}>
          <span className="wall-chip">Our clients</span>
          <h2 id="brands-t">Brands across FMCG, beauty, food and pharma trust us with their stock</h2>
          <p className="wall-total">About 14 lakh orders and dispatches a month, across 14 brands.</p>
          <a className="wall-next" href={pageHref('contact')}>
            Your brand next
          </a>
        </li>
        {BRANDS.map((b, i) => (
          <li key={b} style={{ ['--i' as string]: i + 1 }}>
            <a className="wall-name" href={`${ROOT}case-studies/${brandSlug(b)}/`}>
              <span translate="no">{b}</span>
              {BRAND_NOTE[b] && <small>{BRAND_NOTE[b]}</small>}
              <span className="sr-only">: case study</span>
            </a>
          </li>
        ))}
        {/* Squares off the last row where the grid has three columns. */}
        <li className="wall-fill" aria-hidden="true" />
      </ul>
    </section>
  );
}

export function Brands({ strip = false }: { strip?: boolean } = {}) {
  if (strip) return <BrandWall />;
  return (
    <section id="brands" className="sec brands" aria-labelledby="brands-t">
      <div className="sec-head">
        <h2 id="brands-t">Brands we work with</h2>
      </div>
      <ul className="brand-grid">
        {BRANDS.map((b) => (
          <li key={b} translate="no">
            {b}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Faq({ items = FAQ, title = 'Frequently asked questions' }: { items?: readonly { q: string; a: string }[]; title?: string } = {}) {
  return (
    <section id="faq" className="sec faq" aria-labelledby="faq-t">
      <div className="sec-head">
        <h2 id="faq-t">{title}</h2>
      </div>
      <div className="faq-list">
        {items.map((f) => (
          <details key={f.q}>
            <summary>
              <h3>{f.q}</h3>
              <span className="faq-icon" aria-hidden="true" />
            </summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
