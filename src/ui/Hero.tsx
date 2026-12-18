import { ROOT } from '../site';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { HERO } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { HERO_STAGE_CAMERA, STAGE_STILL } from '../three/scenes/hero/stage';
import { loaderReady } from '../three/scenes/intro';

const HeroStageScene = lazy(() => import('../three/scenes/hero/HeroStageScene').then((m) => ({ default: m.HeroStageScene })));
/** Same choice as the CSS: the phone crop up to 900px wide. */
const posterUrl = () =>
  `${ROOT}hero/${window.matchMedia('(max-width: 900px)').matches ? 'poster-phone' : 'poster'}.webp`;

/*
 * Opening. The page loader (the roller shutter inlined in index.html) rolls
 * up onto this: a wide shot of the working godown at night (carton line,
 * racks, a forklift crossing, the lit dock with the PREMPAN truck). The
 * section is pinned for a short scroll while the camera travels down the
 * aisle and settles low on the signature carton. Desktop: copy left, scene
 * right. Phones: the 3D in the top half, the words and buttons below it.
 */
export function Hero({ webgl }: { webgl: boolean }) {
  const sec = useRef<HTMLElement>(null);

  // Without WebGL the poster is the hero: release the loader once it has loaded.
  useEffect(() => {
    if (webgl) return;
    const img = new Image();
    const done = () => loaderReady('scene');
    img.onload = img.onerror = done;
    img.src = posterUrl();
    if (img.complete) done();
  }, [webgl]);

  return (
    <section id="top" className="hero" ref={sec} aria-labelledby="hero-t">
      <div className="pin">
        <HeroObjectScene
          className="hero-scene"
          camera={HERO_STAGE_CAMERA}
          lighting="sodiumNight"
          range="pin"
          track={sec}
          still={STAGE_STILL}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="hero-poster" />}
        >
          <Suspense fallback={null}>
            <HeroStageScene />
          </Suspense>
        </HeroObjectScene>
        <div className="hero-scrim" aria-hidden="true" />
        <div className="hero-copy">
          <h1 id="hero-t">{HERO.title}</h1>
          <p className="hero-sub">{HERO.sub}</p>
          <div className="hero-ctas">
            <a className="btn solid big" href={HERO.primary.href}>
              {HERO.primary.label}
            </a>
            <a className="btn line big" href={HERO.secondary.href}>
              {HERO.secondary.label}
            </a>
          </div>
        </div>
        <p className="scroll-cue" aria-hidden="true">
          <span className="scroll-line" />
          Scroll
        </p>
      </div>
    </section>
  );
}
