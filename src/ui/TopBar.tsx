import { useEffect, useRef, useState } from 'react';
import { Mark } from './Mark';
import { onScrollFrame } from './scroll';
import { homeHref, pageHref } from '../site';

export const NAV = [
  { href: pageHref('warehousing'), label: 'Warehousing' },
  { href: homeHref('#solutions'), label: 'Solutions' },
  { href: pageHref('stock'), label: 'Stock visibility' },
  { href: pageHref('industries'), label: 'Industries' },
  { href: homeHref('#network'), label: 'Network' },
];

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
        {NAV.map((n) => (
          <a key={n.href} href={n.href}>
            {n.label}
          </a>
        ))}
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
            <a key={n.href} href={n.href}>
              {n.label}
            </a>
          ))}
          <a className="btn fill" href={pageHref('contact')}>
            Get in touch
          </a>
        </nav>
      </div>
    </header>
  );
}
