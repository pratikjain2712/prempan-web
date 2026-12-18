import { INDUSTRIES_ALL, SERVICES, STEPS } from '../content';
import { ROOT } from '../site';

/** Industries with their own page (static pages from content/industries/). */
const INDUSTRY_PAGES: Record<string, string> = {
  FMCG: 'fmcg-warehousing',
  'Food and beverages': 'food-and-beverage-warehousing',
  'Pharma and healthcare': 'pharma-warehousing',
  'Personal care and beauty': 'personal-care-ayurvedic-warehousing',
  'Ayurvedic and herbal': 'personal-care-ayurvedic-warehousing',
};

export function Services() {
  return (
    <section id="services" className="sec services" aria-labelledby="services-t">
      <div className="sec-head">
        <h2 id="services-t">Services</h2>
        <p>Take one service on its own, or combine them under a single contract.</p>
      </div>
      <ul className="svc">
        {SERVICES.map((s) => (
          <li key={s.name}>
            <h3>{s.name}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function How({
  title = 'How it works',
  intro = 'Four steps from first conversation to your first dispatched order.',
  steps = STEPS,
}: { title?: string; intro?: string; steps?: readonly { name: string; text: string }[] } = {}) {
  return (
    <section id="how" className="sec how" aria-labelledby="how-t">
      <div className="sec-head">
        <h2 id="how-t">{title}</h2>
        <p>{intro}</p>
      </div>
      <ol className="how-row">
        {steps.map((s, i) => (
          <li key={s.name}>
            <span className="how-n" aria-hidden="true">
              {i + 1}
            </span>
            <h3>{s.name}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Industries() {
  return (
    <section id="industries" className="sec industries" aria-labelledby="industries-t">
      <div className="sec-head">
        <h2 id="industries-t">Industries we serve</h2>
      </div>
      <ul className="ind">
        {INDUSTRIES_ALL.map((s) => (
          <li key={s.name}>
            <h3>{INDUSTRY_PAGES[s.name] ? <a href={`${ROOT}${INDUSTRY_PAGES[s.name]}/`}>{s.name}</a> : s.name}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
