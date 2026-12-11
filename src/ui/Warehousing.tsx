import { lazy, Suspense, useRef, useState } from 'react';
import { WAREHOUSING } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { WAREHOUSE_CAMERA } from '../three/scenes/warehouse/camera';
import { BEATS, HOTSPOTS, type HotspotId } from '../three/scenes/warehouse/hotspots';
import { useNearFrame } from './useNearFrame';

const WarehouseScene = lazy(() => import('../three/scenes/WarehouseScene'));

const IDS = WAREHOUSING.services.map((s) => s.id) as HotspotId[];

function beatAt(p: number): number {
  for (let i = IDS.length - 1; i >= 0; i--) if (p >= BEATS[IDS[i]][0]) return i;
  return 0;
}

/*
 * Warehousing. A tall section whose view is pinned for one screen. Scroll
 * drives the forklift scene; the service list on the left follows the same
 * beats and a small marker in the scene points at what each service means.
 * Choosing a service scrolls to its beat. With reduced motion the list is
 * plain and every description shows.
 */
export function Warehousing() {
  const sec = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const dots = useRef<Partial<Record<HotspotId, HTMLSpanElement | null>>>({});
  const progress = useSectionProgress(sec, 'pin', 0.5);
  const [active, setActive] = useState(REDUCED ? -1 : 0);

  // Last values written, so a still frame touches neither React nor the DOM.
  const lastBeat = useRef(-1);
  const lastDot = useRef<Partial<Record<HotspotId, string>>>({});
  useNearFrame(
    sec,
    () => {
      const i = beatAt(progress.current);
      if (i !== lastBeat.current) {
        lastBeat.current = i;
        setActive(i);
      }
      // Hotspots are placed over the scene's own box (on phones it is only the top of the pin).
      const box = (pin.current?.querySelector('.wh-scene') as HTMLElement | null) ?? pin.current;
      if (box) {
        const w = box.clientWidth;
        const h = box.clientHeight;
        IDS.forEach((id, k) => {
          const el = dots.current[id];
          const s = HOTSPOTS[id];
          if (!el) return;
          const on = s.seen && k === i;
          const tf = `translate3d(${(s.x * w).toFixed(1)}px, ${(s.y * h).toFixed(1)}px, 0)`;
          const key = tf + on;
          if (lastDot.current[id] === key) return;
          lastDot.current[id] = key;
          el.style.transform = tf;
          el.classList.toggle('on', on);
        });
      }
    },
    [progress],
    !REDUCED,
  );

  const goTo = (i: number) => {
    const el = sec.current;
    if (!el) return;
    const [a, b] = BEATS[IDS[i]];
    const top = el.getBoundingClientRect().top + window.scrollY;
    const len = el.offsetHeight - window.innerHeight;
    const smooth = !REDUCED;
    window.scrollTo({ top: top + len * (a + (b - a) * 0.5), behavior: smooth ? 'smooth' : 'auto' });
  };

  return (
    <section id="warehousing" className="wh" ref={sec} aria-labelledby="wh-t">
      <div className="pin wh-pin" ref={pin}>
        <HeroObjectScene
          className="wh-scene"
          camera={WAREHOUSE_CAMERA}
          lighting="sodiumNight"
          range="pin"
          track={sec}
          still={0.5}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="wh-poster" />}
        >
          <Suspense fallback={null}>
            <WarehouseScene />
          </Suspense>
        </HeroObjectScene>
        <div className="wh-scrim" aria-hidden="true" />
        {!REDUCED && (
          <div className="wh-dots" aria-hidden="true">
            {WAREHOUSING.services.map((s) => (
              <span key={s.id} className="wh-dot" ref={(el) => (dots.current[s.id as HotspotId] = el)}>
                <span className="wh-dot-ring" />
                <span className="wh-dot-tag">{s.name}</span>
              </span>
            ))}
          </div>
        )}
        <div className="wh-copy">
          <h2 id="wh-t">{WAREHOUSING.title}</h2>
          <p className="wh-text">{WAREHOUSING.text}</p>
          <ul className="wh-list">
            {WAREHOUSING.services.map((s, i) => {
              const on = active === -1 || active === i;
              return (
                <li key={s.id} className={on ? 'on' : undefined}>
                  <button type="button" onClick={() => goTo(i)} aria-current={active === i ? 'step' : undefined} disabled={REDUCED} role={REDUCED ? 'none' : undefined}>
                    <span className="wh-name">{s.name}</span>
                  </button>
                  <p className="wh-desc">{s.text}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
