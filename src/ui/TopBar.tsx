import { useEffect, useRef, useState } from 'react';
import { Mark } from './Mark';
import { onScrollFrame } from './scroll';
import { homeHref, pageHref, PAGE_ID, PAGES, type PageId } from '../site';

/** The four ways to fulfil, shown under Solutions. Keep in step with scripts/content-lib.mjs. */
export const SOLUTIONS_MENU: { id: PageId; text: string }[] = [
  { id: 'b2b', text: 'Bulk orders to distributors and retail chains' },
  { id: 'ecom', text: 'Website and marketplace orders, packed and shipped' },
  { id: 'qc', text: 'Purchase orders prepared for quick commerce platforms' },
  { id: 'cf', text: 'Factory-to-distributor stock, billing and dispatch' },
];

export const NAV: { href: string; label: string; id?: PageId; sub?: typeof SOLUTIONS_MENU }[] = [
  { href: pageHref('warehousing'), label: 'Warehousing', id: 'warehousing' },
  { href: homeHref('#solutions'), label: 'Solutions', sub: SOLUTIONS_MENU },
  { href: pageHref('stock'), label: 'Stock visibility', id: 'stock' },
  { href: pageHref('industries'), label: 'Industries', id: 'industries' },
  { href: homeHref('#network'), label: 'Network' },
];

const navName = (id: PageId) => PAGES.find((p) => p.id === id)!.nav;
const here = (id?: PageId) => (id === PAGE_ID ? ('page' as const) : undefined);
const inSolutions = SOLUTIONS_MENU.some((m) => m.id === PAGE_ID);

export function TopBar() {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Transparent while the hero is pinned, solid Night after it.
  useEffect(
    () =>
      onScrollFrame(() => {
        const hero = document.getElementById('top');
        const limit = hero ? hero.offsetHeight - window.innerHeight * 0.98 : 80;
        setSolid(window.scrollY > Math.max(40, limit));
      }),
    [],
  );

  // Menu: focus the first link on open, Escape closes and returns focus, Tab stays inside.
  useEffect(() => {
    if (!open) return;
    const links = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('a') ?? []);
    links()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        burger.current?.focus();
      } else if (e.key === 'Tab') {
        const items = [burger.current!, ...links()];
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === items.length - 1 ? 0 : i + 1;
        e.preventDefault();
        items[next].focus();
      }
    };
    const onWide = () => window.innerWidth > 900 && setOpen(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onWide);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onWide);
    };
  }, [open]);

  return (
    <header className={`top${solid || open ? ' solid' : ''}${open ? ' open' : ''}`}>
      <a className="brand" href={pageHref('home')} translate="no" aria-label="PREMPAN home">
        <Mark />
        <span>PREMPAN</span>
      </a>
      <nav className="nav" aria-label="Main">
        {NAV.map((n) =>
          n.sub ? (
            <div key={n.href} className="dd">
              <a href={n.href} className={inSolutions ? 'is-here' : undefined}>
                {n.label}
                <span className="dd-caret" aria-hidden="true" />
              </a>
              <div className="dd-panel">
                <ul>
                  {n.sub.map((m) => (
                    <li key={m.id}>
                      <a href={pageHref(m.id)} aria-current={here(m.id)}>
                        <span className="dd-t">{navName(m.id)}</span>
                        <span className="dd-d">{m.text}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <a key={n.href} href={n.href} aria-current={here(n.id)}>
              {n.label}
            </a>
          ),
        )}
      </nav>
      <a className="btn fill top-cta" href={pageHref('contact')}>
        Get in touch
      </a>
      <button
        ref={burger}
        type="button"
        className="burger"
        aria-expanded={open}
        aria-controls="menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((o) => !o)}
      >
        <span />
        <span />
      </button>
      <div id="menu" ref={panel} className="menu" hidden={!open} onClick={(e) => (e.target as Element).closest('a') && setOpen(false)}>
        <nav aria-label="Main, mobile">
          {NAV.map((n) => (
            <div key={n.href} className="menu-group">
              <a href={n.href} aria-current={here(n.id)}>
                {n.label}
              </a>
              {n.sub?.map((m) => (
                <a key={m.id} className="menu-sub" href={pageHref(m.id)} aria-current={here(m.id)}>
                  {navName(m.id)}
                </a>
              ))}
            </div>
          ))}
          <a className="btn fill" href={pageHref('contact')}>
            Get in touch
          </a>
        </nav>
      </div>
    </header>
  );
}
