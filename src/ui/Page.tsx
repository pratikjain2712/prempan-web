/*
 * Shared parts of the inner pages: the page heading (the page's one h1, with
 * a breadcrumb), a plain details list, and a closing call to talk to the team.
 */
import type { ReactNode } from 'react';
import { Picture } from './Picture';
import { CLOSING, NETWORK } from '../content';
import { CHAPTERS, PAGE, PAGES, ROOT, homeHref, pageHref } from '../site';
import { RELATED } from '../related';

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

/** The next page in the story, so a reader can follow it chapter by chapter. */
export function NextChapter() {
  const i = CHAPTERS.indexOf(PAGE.id);
  const next = i >= 0 ? CHAPTERS[i + 1] : 'contact';
  if (!next || next === PAGE.id) return null;
  const info =
    next === 'network'
      ? { href: homeHref('#network'), nav: 'Our network', lede: NETWORK.title }
      : (() => {
          const p = PAGES.find((x) => x.id === next)!;
          return { href: pageHref(p.id), nav: p.nav, lede: p.lede };
        })();
  return (
    <nav className="sec next-ch" aria-label="Next chapter">
      <a href={info.href}>
        <span className="next-k">Next</span>
        <span className="next-t">{info.nav}</span>
        <span className="next-l">{info.lede}</span>
      </a>
    </nav>
  );
}

/** One step of the homepage story that continues on its own page: a still, a line, a link. */
export function StoryStep({ id, title, text, image, alt, href, link, note }: { id: string; title: string; text: string; image: string; alt: string; href: string; link: string; note?: string }) {
  return (
    <section id={id} className="sec story-step" aria-labelledby={`${id}-t`}>
      <figure className="story-img">
        <Picture base={image.replace(/\.\w+$/, '')} alt={alt} width={1280} height={800} phoneWidth={800} sizes="(max-width: 900px) 92vw, 58vw" />
        {note && <figcaption>{note}</figcaption>}
      </figure>
      <div className="story-copy">
        <h2 id={`${id}-t`}>{title}</h2>
        <p>{text}</p>
        <a className="story-link" href={href}>
          {link}
        </a>
      </div>
    </section>
  );
}

/** Links from a service page to the case studies, places and guides behind it. */
export function ReadMore() {
  const groups = RELATED[PAGE.id];
  if (!groups) return null;
  return (
    <section className="sec read-more" aria-labelledby="read-more-t">
      <h2 id="read-more-t" className="read-more-h">Read more</h2>
      <div className="read-more-g">
        {groups.map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <ul>
              {g.links.map((l) => (
                <li key={l.path}>
                  <a href={`${ROOT}${l.path}/`}>{l.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
