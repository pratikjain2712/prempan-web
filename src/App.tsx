/*
 * Page. The 3D moments bind to [data-moment] views; progress is measured on
 * the closest [data-track] section (see src/three/mount.ts). Keep those
 * attributes and the section ids when restyling.
 *
 * The WebGL canvas is fixed BEHIND <main>. Sections that hold a view (hero,
 * journey, network) are transparent; the others are solid Night. Each view
 * shows a CSS poster until mount.ts adds `is-live`, then the poster fades.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { webglAvailable } from './three/core/quality';
import { TopBar } from './ui/TopBar';
import { Warehousing } from './ui/Warehousing';
import { Hero } from './ui/Hero';
import { Journey } from './ui/Journey';
import { Services, How, Industries } from './ui/Lists';
import { Network } from './ui/Network';
import { Contact } from './ui/Contact';
import { Footer } from './ui/Footer';
import { Challenge, Solutions, Why, Brands, Faq } from './ui/Sections';
import { Inventory } from './ui/Inventory';
import { bindInPageLinks } from './ui/scroll';

// The shared React Three Fiber canvas (v3 foundation). Sections that have
// moved to v3 draw through it; journey and network still use the v2 engine
// until their stages.
const SceneCanvas = lazy(() => import('./three/core/SceneCanvas').then((m) => ({ default: m.SceneCanvas })));

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [no3d, setNo3d] = useState(false);
  const [webgl] = useState(() => webglAvailable());
  const [r3fLost, setR3fLost] = useState(false);
  useEffect(() => {
    let alive = true;
    // Start 3D after first paint so text is never blocked by it.
    const id = requestAnimationFrame(() =>
      import('./three/mount').then(({ mountMoments }) => {
        if (alive) void mountMoments(canvas.current!, () => setNo3d(true));
      }),
    );
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, []);
  useEffect(() => bindInPageLinks(), []);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <canvas ref={canvas} className={`gl${no3d ? ' off' : ''}`} aria-hidden="true" />
      {webgl && !r3fLost && (
        <Suspense fallback={null}>
          <SceneCanvas onLost={() => setR3fLost(true)} />
        </Suspense>
      )}
      <TopBar />
      <main id="main" tabIndex={-1}>
        <Hero webgl={webgl && !r3fLost} />
        <Challenge />
        <Warehousing />
        <Journey />
        <Solutions />
        <Services />
        <Inventory />
        <Network />
        <How />
        <Why />
        <Industries />
        <Brands />
        <Faq />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
