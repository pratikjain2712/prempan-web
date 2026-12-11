import { lazy, Suspense, useRef, useState } from 'react';
import { INVENTORY } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { useSectionProgress } from '../three/core/scroll';
import { REDUCED } from '../three/core/quality';
import { INVENTORY_CAMERA } from '../three/scenes/inventory/camera';
import { DEMO_LABEL, PANELS, PANEL_BEATS, panelAt } from '../three/scenes/inventory/demo';
import { useNearFrame } from './useNearFrame';

const InventoryScene = lazy(() => import('../three/scenes/InventoryScene'));

/*
 * Inventory visibility. A pinned section: scroll drives the dashboard scene
 * (carton, scan, panels, a tour of each panel, then the India map). The copy,
 * the panel list and an accessible readout of the panel in focus sit outside
 * the view and use the same demonstration data as the 3D, so the section
 * reads fully without WebGL. Choosing a panel scrolls to it (or, with reduced
 * motion, just selects it).
 */
export function Inventory() {
  const sec = useRef<HTMLElement>(null);
  const progress = useSectionProgress(sec, 'pin', 0.6);
  const [scrolled, setScrolled] = useState(-1);
  const [picked, setPicked] = useState(0);
  const active = REDUCED ? picked : scrolled;

  const lastPanel = useRef(-2);
  useNearFrame(
    sec,
    () => {
      const i = panelAt(progress.current);
      if (i !== lastPanel.current) {
        lastPanel.current = i;
        setScrolled(i);
      }
    },
    [progress],
    !REDUCED,
  );

  // Announced only when the visitor picks a panel, never on scroll.
  const [said, setSaid] = useState('');

  const choose = (i: number) => {
    setSaid(`Showing ${PANELS[i].name}.`);
    if (REDUCED) {
      setPicked(i);
      return;
    }
    const el = sec.current;
    if (!el) return;
    const [a, b] = PANEL_BEATS[PANELS[i].id];
    const top = el.getBoundingClientRect().top + window.scrollY;
    const len = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + len * (a + (b - a) * 0.5), behavior: 'smooth' });
  };

  const shown = PANELS[Math.max(0, active)];

  return (
    <section id="visibility" className="inv" ref={sec} aria-labelledby="inv-t">
      <div className="pin inv-pin">
        <HeroObjectScene
          className="inv-scene"
          camera={INVENTORY_CAMERA}
          lighting="studioDark"
          range="pin"
          track={sec}
          still={0.6}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="inv-poster" />}
        >
          <Suspense fallback={null}>
            <InventoryScene focus={REDUCED ? picked : -1} />
          </Suspense>
        </HeroObjectScene>
        <div className="inv-scrim" aria-hidden="true" />
        <div className="inv-copy">
          <h2 id="inv-t">{INVENTORY.title}</h2>
          <p className="inv-text">{INVENTORY.text}</p>
          <ul className="inv-list" aria-label="Dashboard panels">
            {PANELS.map((p, i) => (
              <li key={p.id} className={i === active ? 'on' : undefined}>
                <button type="button" onClick={() => choose(i)} aria-pressed={i === active}>
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="sr-only" aria-live="polite">
            {said}
          </p>
          <figure className={`inv-readout${active === -1 ? ' idle' : ''}`}>
            <figcaption>
              <span className="inv-ro-name">{shown.name}</span>
              <span className="inv-ro-tag">{DEMO_LABEL}</span>
            </figcaption>
            <p className="inv-ro-about">{shown.about}</p>
            <table>
              <thead>
                <tr>
                  {shown.head.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.rows.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c, k) => (
                      <td key={k}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
          <p className="inv-note">{INVENTORY.note}</p>
        </div>
      </div>
    </section>
  );
}
