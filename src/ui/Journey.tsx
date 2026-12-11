import { lazy, Suspense, useRef, useState } from 'react';
import { JOURNEY, JOURNEY_TITLE } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { JOURNEY_CAMERA } from '../three/scenes/journey/camera';
import { STAGES, STEP_OF_STAGE, stepAt } from '../three/scenes/journey/beats';
import { useNearFrame } from './useNearFrame';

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

  const lastP = useRef(-1);
  const lastStep = useRef(-1);
  useNearFrame(
    sec,
    () => {
      const p = progress.current;
      if (p === lastP.current) return;
      lastP.current = p;
      sec.current!.style.setProperty('--jp', p.toFixed(4));
      const i = stepAt(p);
      if (i !== lastStep.current) {
        lastStep.current = i;
        setActive(i);
      }
    },
    [progress],
    !REDUCED,
  );

  // Announced only when the visitor moves between steps, never on scroll.
  const [said, setSaid] = useState('');

  const goTo = (i: number) => {
    const el = sec.current;
    if (!el || i < 0 || i >= JOURNEY.length) return;
    setSaid(`Step ${i + 1} of ${JOURNEY.length}: ${JOURNEY[i].name}`);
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
                {REDUCED ? (
                  <p className="step-name">
                    <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
                    {s.name}
                  </p>
                ) : (
                  <button type="button" className="step-name" onClick={() => goTo(i)}>
                    <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
                    {s.name}
                  </button>
                )}
                <h3>{s.title}</h3>
                <p className="step-text">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        {!REDUCED && (
          <nav className="step-nav" aria-label="Journey steps">
            {/* aria-disabled, not disabled: a disabled button drops keyboard focus at the first or last step. */}
            <button type="button" onClick={() => goTo(cur - 1)} aria-disabled={cur === 0} aria-label="Previous step">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
            </button>
            <span className="step-count">
              Step {cur + 1} of {JOURNEY.length}
            </span>
            <span className="sr-only" aria-live="polite">
              {said}
            </span>
            <button type="button" onClick={() => goTo(cur + 1)} aria-disabled={cur === JOURNEY.length - 1} aria-label="Next step">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
