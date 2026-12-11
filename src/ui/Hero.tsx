import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { HERO } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { HERO_CAMERA } from '../three/scenes/hero/camera';
import { INTRO, INTRO_TOTAL, skipIntro, startIntro } from '../three/scenes/intro';
import { REDUCED } from '../three/core/quality';
import { Mark } from './Mark';

const HeroShutterScene = lazy(() => import('../three/scenes/HeroShutterScene').then((m) => ({ default: m.HeroShutterScene })));
const SEEN = 'prempan-intro-seen';

/*
 * Opening. The section is tall and its view is pinned for one screen; scroll
 * progress across it drives the shutter scene (approach, unlock, roll up,
 * glimpse). The headline and buttons stay visible the whole time.
 *
 * Intro: a short dark logo sting plays once per visit on top of the scene
 * while its lamps strike. Any scroll, key or tap skips it. Reduced motion
 * and returning visitors skip it.
 */
export function Hero({ webgl }: { webgl: boolean }) {
  const sec = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState<'on' | 'out' | 'off'>(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN) === '1';
    } catch {
      /* storage blocked: play it */
    }
    return REDUCED || seen || !webgl ? 'off' : 'on';
  });

  useEffect(() => {
    if (intro === 'off') {
      skipIntro();
      return;
    }
    if (intro !== 'on') return;
    startIntro();
    const end = () => setIntro((s) => (s === 'on' ? 'out' : s));
    const t = window.setTimeout(end, (INTRO.dark + INTRO.logo) * 1000);
    const skip = () => {
      skipIntro();
      end();
    };
    const opts = { passive: true, once: true } as const;
    window.addEventListener('wheel', skip, opts);
    window.addEventListener('touchstart', skip, opts);
    window.addEventListener('keydown', skip, opts);
    window.addEventListener('pointerdown', skip, opts);
    return () => {
      clearTimeout(t);
      window.removeEventListener('wheel', skip);
      window.removeEventListener('touchstart', skip);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [intro]);

  useEffect(() => {
    if (intro !== 'out') return;
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {
      /* ignore */
    }
    const t = window.setTimeout(() => setIntro('off'), INTRO.reveal * 1000);
    return () => clearTimeout(t);
  }, [intro]);

  return (
    <section id="top" className={`hero intro-${intro}`} ref={sec} aria-labelledby="hero-t">
      <div className="pin">
        <HeroObjectScene
          className="hero-scene"
          camera={HERO_CAMERA}
          lighting="sodiumNight"
          range="pin"
          track={sec}
          still={0.55}
          drift={0.03}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="hero-poster" />}
        >
          <Suspense fallback={null}>
            <HeroShutterScene />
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
        {intro !== 'off' && (
          <div className="intro" aria-hidden="true" style={{ ['--intro-total' as string]: `${INTRO_TOTAL}s` }}>
            <div className="intro-logo">
              <Mark />
              <span translate="no">PREMPAN</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
