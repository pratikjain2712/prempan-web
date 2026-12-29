/*
 * Page. Every 3D section draws through one shared React Three Fiber canvas
 * (SceneCanvas, fixed behind <main>); each section mounts a HeroObjectScene
 * view that shows a CSS poster until its first frame, and keeps it if WebGL
 * is missing or lost.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { webglAvailable } from './three/core/quality';
import { TopBar } from './ui/TopBar';
import { Hero } from './ui/Hero';
import { Journey } from './ui/Journey';
import { Network } from './ui/Network';
import { Closing } from './ui/Closing';
import { Contact } from './ui/Contact';
import { Footer } from './ui/Footer';
import { Challenge, OnePartner, SolutionsOverview, Solutions, Brands, Why, Faq, Visibility } from './ui/Sections';
import { Warehousing } from './ui/Warehousing';
import { Services, How, Industries } from './ui/Lists';
import { Inventory } from './ui/Inventory';
import { PageHead, Details, PageCta, NextChapter, StoryStep, ReadMore } from './ui/Page';
import { INVENTORY, SOLUTIONS, SOLUTION_STEPS, WAREHOUSING } from './content';
import { PAGE_ID, pageHref, type PageId } from './site';
import PAGE_FAQ from './pageFaq.json';
import { bindInPageLinks } from './ui/scroll';

// The shared React Three Fiber canvas.
const SceneCanvas = lazy(() => import('./three/core/SceneCanvas').then((m) => ({ default: m.SceneCanvas })));

export function App() {
  const [webgl] = useState(() => webglAvailable());
  const [r3fLost, setR3fLost] = useState(false);
  useEffect(() => bindInPageLinks(), []);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      {webgl && !r3fLost && (
        <Suspense fallback={null}>
          <SceneCanvas onLost={() => setR3fLost(true)} />
        </Suspense>
      )}
      <TopBar />
      <main id="main" tabIndex={-1}>
        <PageBody page={PAGE_ID} webgl={webgl && !r3fLost} />
      </main>
      <Footer />
    </>
  );
}

/** Questions shown on each service page (also written as FAQPage markup by gen-pages.mjs). */
const faqFor = (page: PageId) => (PAGE_FAQ as Partial<Record<PageId, { q: string; a: string }[]>>)[page];

const MODEL_INDEX: Partial<Record<PageId, number>> = { b2b: 0, ecom: 1, qc: 2, cf: 3 };

/** What each page shows. Inner pages reuse the homepage's sections and 3D scenes. */
function PageBody({ page, webgl }: { page: PageId; webgl: boolean }) {
  const model = MODEL_INDEX[page];
  if (model !== undefined) {
    const m = SOLUTIONS[model];
    return (
      <>
        <PageHead />
        <Solutions only={model} />
        <Details title="What we handle" items={m.points} also={m.tags} />
        <How title={`How ${m.tab.toLowerCase().replace('b2b', 'B2B').replace('c&f', 'C&F')} works`} intro={m.kicker} steps={SOLUTION_STEPS[m.id]} />
        {faqFor(page) && <Faq items={faqFor(page)} />}
        <ReadMore />
        <NextChapter />
        <PageCta />
      </>
    );
  }
  switch (page) {
    case 'warehousing':
      return (
        <>
          <PageHead />
          <Warehousing />
          <Services />
          <How />
          <Why />
          <OnePartner />
          {faqFor(page) && <Faq items={faqFor(page)} />}
          <ReadMore />
        <NextChapter />
          <PageCta />
        </>
      );
    case 'stock':
      return (
        <>
          <PageHead />
          <Inventory />
          <Visibility />
          {faqFor(page) && <Faq items={faqFor(page)} />}
          <ReadMore />
        <NextChapter />
          <PageCta />
        </>
      );
    case 'industries':
      return (
        <>
          <PageHead />
          <Industries />
          <Brands />
          {faqFor(page) && <Faq items={faqFor(page)} />}
          <ReadMore />
        <NextChapter />
          <PageCta />
        </>
      );
    case 'contact':
      return (
        <>
          <PageHead />
          <Contact />
          <Faq />
          <ReadMore />
        </>
      );
    default:
      return (
        <>
          <Hero webgl={webgl} />
          <Challenge points={false} />
          <Brands strip />
          <Journey />
          <StoryStep
            id="warehouse-floor"
            title={WAREHOUSING.title}
            text={WAREHOUSING.text}
            image="home/warehouse-floor.webp"
            alt="A forklift lifting a pallet of PREMPAN cartons beside storage racks and a loading dock."
            href={pageHref('warehousing')}
            link="See warehousing services"
          />
          <SolutionsOverview />
          <StoryStep
            id="control-room"
            title={INVENTORY.title}
            text={INVENTORY.text}
            image="home/control-room.webp"
            alt="Glass panels of a stock dashboard floating above a scanned PREMPAN carton."
            href={pageHref('stock')}
            link="See stock visibility"
            note="Illustration with demonstration data."
          />
          <Network />
          <Closing />
          <Contact />
        </>
      );
  }
}
