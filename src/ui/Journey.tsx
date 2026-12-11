import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { JOURNEY, JOURNEY_TITLE } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { JOURNEY_CAMERA } from '../three/scenes/journey/camera';
import { STAGES, STEP_OF_STAGE, stepAt } from '../three/scenes/journey/beats';

const JourneyScene = lazy(() => import('../three/scenes/JourneyScene'));

/** Each copy step's share of the section, from the 3D beats (pick + pack share a step). */
const SPANS = JOURNEY.map((_, i) => {
  const st = STAGES.filter((s) => STEP_OF_STAGE[s.id] === i);
  return [st[0].from, st[st.length - 1].to] as const;
});

/*
 * The journey of one carton: the central story. The 3D view is pinned (right
 * 58% on desktop, top 55% on phones) and the copy sits outside it, so it stays
 * readable. Scroll drives the scene; on desktop each step's height matches its
 * share of the scroll, so the step crossing the middle of the screen is always
 * the one the carton is in. Step names and the previous / next buttons jump to
 * a step; stopping scrolling holds the scene where it is.
 */
export function Journey() {
  const sec = useRef<HTMLElement>(null);
  const progress = useSectionProgress(sec, 'pin', 0.72);
  const [active, setActive] = useState(REDUCED ? -1 : 0);

  useEffect(() => {
    if (REDUCED) return;
    const s = sec.current!;
    let raf = 0;
    let last = -1;
    const tick = () => {
      const p = progress.current;
      s.style.setProperty('--jp', p.toFixed(4));
      const i = stepAt(p);
      if (i !== last) {
        last = i;
        setActive(i);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  const goTo = (i: number) => {
    const el = sec.current;
    if (!el || i < 0 || i >= JOURNEY.length) return;
    const [a, b] = SPANS[i];
    const top = el.getBoundingClientRect().top + window.scrollY;
    const len = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + len * (a + (b - a) * 0.5), behavior: REDUCED ? 'auto' : 'smooth' });
  };

  const cur = Math.max(0, active);

  return (
    <section id="journey" className="journey" ref={sec} aria-labelledby="journey-t">
      <div className="pin">
        <HeroObjectScene
          className="jr-scene"
          camera={JOURNEY_CAMERA}
          lighting="sodiumNight"
          range="pin"
          track={sec}
          still={0.72}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="jr-poster" />}
        >
          <Suspense fallback={null}>
            <JourneyScene />
          </Suspense>
        </HeroObjectScene>
      </div>
      <div className="steps-col">
        <h2 id="journey-t" className="journey-t">
          {JOURNEY_TITLE}
        </h2>
        <div className="rail" aria-hidden="true">
          <span className="rail-fill" />
        </div>
        <ol className="steps">
          {JOURNEY.map((s, i) => (
            <li
              key={s.id}
              id={`step-${s.id}`}
              className={active === -1 || i === active ? 'on' : undefined}
              aria-current={i === active ? 'step' : undefined}
              style={{ ['--span' as string]: (SPANS[i][1] - SPANS[i][0]).toFixed(3) }}
            >
              <div className="step-in">
                <button type="button" className="step-name" onClick={() => goTo(i)} disabled={REDUCED}>
                  <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
                  {s.name}
                </button>
                <h3>{s.title}</h3>
                <p className="step-text">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        {!REDUCED && (
          <nav className="step-nav" aria-label="Journey steps">
            <button type="button" onClick={() => goTo(cur - 1)} disabled={cur === 0} aria-label="Previous step">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
            </button>
            <span className="step-count" aria-live="polite">
              Step {cur + 1} of {JOURNEY.length}
            </span>
            <button type="button" onClick={() => goTo(cur + 1)} disabled={cur === JOURNEY.length - 1} aria-label="Next step">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
