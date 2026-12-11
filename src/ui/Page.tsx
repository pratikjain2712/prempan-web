/*
 * Shared parts of the inner pages: the page heading (the page's one h1, with
 * a breadcrumb), a plain details list, and a closing call to talk to the team.
 */
import type { ReactNode } from 'react';
import { CLOSING } from '../content';
import { PAGE, pageHref } from '../site';

export function PageHead({ children }: { children?: ReactNode }) {
  return (
    <header id="top" className="sec page-head" aria-labelledby="page-t">
      <nav className="crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <a href={pageHref('home')}>Home</a>
          </li>
          <li aria-current="page">{PAGE.nav}</li>
        </ol>
      </nav>
      <h1 id="page-t">{PAGE.h1}</h1>
      <p className="page-lede">{PAGE.lede}</p>
      {children}
    </header>
  );
}

export function Details({ title, items, also }: { title: string; items: readonly string[]; also?: readonly string[] }) {
  return (
    <section className="sec details" aria-labelledby="details-t">
      <div className="details-grid">
        <h2 id="details-t">{title}</h2>
        <div>
          <ul className="details-list">
            {items.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {also && <p className="details-also">Also included: {also.join(', ').toLowerCase()}.</p>}
        </div>
      </div>
    </section>
  );
}

export function PageCta() {
  return (
    <section className="sec page-cta" aria-labelledby="cta-t">
      <h2 id="cta-t">{CLOSING.cta}</h2>
      <p>{CLOSING.text}</p>
      <a className="btn solid big" href={pageHref('contact')}>
        Talk to our team
      </a>
    </section>
  );
}
