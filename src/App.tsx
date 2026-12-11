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
import { Challenge, SolutionsOverview, Solutions, Brands, Why, Faq, Visibility } from './ui/Sections';
import { Warehousing } from './ui/Warehousing';
import { Services, How, Industries } from './ui/Lists';
import { Inventory } from './ui/Inventory';
import { PageHead, Details, PageCta } from './ui/Page';
import { SOLUTIONS } from './content';
import { PAGE_ID, type PageId } from './site';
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
        <How />
        <Why />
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
          <PageCta />
        </>
      );
    case 'stock':
      return (
        <>
          <PageHead />
          <Inventory />
          <Visibility />
          <PageCta />
        </>
      );
    case 'industries':
      return (
        <>
          <PageHead />
          <Industries />
          <Brands />
          <PageCta />
        </>
      );
    case 'contact':
      return (
        <>
          <PageHead />
          <Contact />
          <Faq />
        </>
      );
    default:
      return (
        <>
          <Hero webgl={webgl} />
          <Challenge />
          <Journey />
          <SolutionsOverview />
          <Brands />
          <Network />
          <Closing />
          <Contact />
        </>
      );
  }
}
