import { ADDRESS_LINE, CONTACT_INFO } from '../content';
import { telHref } from './Contact';
import { Mark } from './Mark';
import { PAGES, ROOT, pageHref } from '../site';

// Locations and Guides are static pages built from content/ (scripts/gen-content.mjs).
const FOOT_NAV = [
  ...PAGES.filter((p) => p.id !== 'home').map((p) => ({ href: pageHref(p.id), label: p.nav })),
  { href: `${ROOT}locations/`, label: 'Locations' },
  { href: `${ROOT}guides/`, label: 'Guides' },
  { href: `${ROOT}case-studies/`, label: 'Case studies' },
  { href: `${ROOT}faq/`, label: 'FAQ' },
  { href: `${ROOT}privacy/`, label: 'Privacy' },
  { href: `${ROOT}terms/`, label: 'Terms' },
];

export function Footer() {
  return (
    <footer className="foot">
      <a className="brand" href={pageHref('home')} translate="no" aria-label="PREMPAN home">
        <Mark />
        <span>PREMPAN</span>
      </a>
      <nav aria-label="Footer">
        {FOOT_NAV.map((n) => (
          <a key={n.href} href={n.href}>
            {n.label}
          </a>
        ))}
      </nav>
      <p className="foot-reach">
        <a href={`mailto:${CONTACT_INFO.email}`}>{CONTACT_INFO.email}</a>
        {CONTACT_INFO.phones.map((n) => (
          <a key={n} href={telHref(n)}>
            {n}
          </a>
        ))}
      </p>
      <address className="foot-addr">{ADDRESS_LINE}</address>
      <p className="foot-c">
        © {new Date().getFullYear()} <span translate="no">PREMPAN</span>. Warehousing and logistics, Pune, India.
      </p>
    </footer>
  );
}
