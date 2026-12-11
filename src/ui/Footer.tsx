import { CONTACT_INFO } from '../content';
import { telHref } from './Contact';
import { Mark } from './Mark';
import { NAV } from './TopBar';

const FOOT_NAV = [
  ...NAV,
  { href: '#industries', label: 'Industries' },
  { href: '#how', label: 'How it works' },
  { href: '#contact', label: 'Contact' },
];

export function Footer() {
  return (
    <footer className="foot">
      <a className="brand" href="#top" translate="no" aria-label="PREMPAN, back to top">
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
      <p className="foot-c">
        © {new Date().getFullYear()} <span translate="no">PREMPAN</span>. Warehousing and logistics, Pune, India.
      </p>
    </footer>
  );
}
