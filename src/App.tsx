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
import { Challenge, SolutionsOverview, Brands } from './ui/Sections';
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
        <Hero webgl={webgl && !r3fLost} />
        <Challenge />
        <Journey />
        <SolutionsOverview />
        <Brands />
        <Network />
        <Closing />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
