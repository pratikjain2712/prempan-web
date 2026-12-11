/**
 * Component kit: every shared hero object in its own HeroObjectScene, scrubbed
 * by scroll, with its budget. This is the Stage 1 test page; the homepage
 * (index.html) is unchanged until later stages.
 */
import { lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { HeroObjectScene, QUALITY, BUDGET, REDUCED, ASSETS, webglAvailable, type AssetId, type Background } from '../three/core';
import type { CameraName, LightingName } from '../three/core';
import { SceneStats, ForceProgress } from './Stats';
import { DEMOS } from './demos';

const SceneCanvas = lazy(() => import('../three/core/SceneCanvas').then((m) => ({ default: m.SceneCanvas })));

export type Demo = {
  /** An asset id, or a whole-scene id such as 'journey'. */
  id: AssetId | 'journey' | 'models';
  name: string;
  camera: CameraName;
  lighting?: LightingName;
  background?: Background;
  floor?: number;
  shadow?: boolean;
  /** Progress shown under reduced motion (default 0.6). */
  still?: number;
  /** What scroll does in this demo. */
  note: string;
  /** Optional DOM controls shown under the note (e.g. a model selector). */
  controls?: ReactNode;
  scene: ReactNode;
};

function Entry({ d, bg }: { d: Demo; bg: Background | 'auto' }) {
  const sec = useRef<HTMLElement>(null);
  const background = bg === 'auto' ? (d.background ?? 'transparent') : bg;
  const a = d.id in ASSETS ? ASSETS[d.id as AssetId] : null;
  return (
    <section ref={sec} className="kit-entry" id={d.id} aria-labelledby={`${d.id}-t`}>
      <div className="kit-pin">
        <div className="kit-copy">
          <h2 id={`${d.id}-t`}>{d.name}</h2>
          <p>{d.note}</p>
          {d.controls}
          {a && (
          <dl>
            <dt>Size</dt>
            <dd>{a.size.join(' × ')} m</dd>
            <dt>Moving parts</dt>
            <dd>{a.parts.length ? a.parts.join(', ') : 'none'}</dd>
            <dt>Model</dt>
            <dd>{a.glb ? a.glb : 'Built in code (GLB slot ready)'}</dd>
          </dl>
          )}
        </div>
        <HeroObjectScene
          className="kit-scene"
          track={sec}
          range="pin"
          still={d.still ?? 0.6}
          camera={d.camera}
          lighting={d.lighting}
          environment={{ background, floor: d.floor ?? 4, shadow: d.shadow ?? true }}
          label={`${d.name}, 3D view`}
          poster={<span className="kit-poster" />}
        >
          <ForceProgress name={d.id} />
          {d.scene}
          <SceneStats name={d.id} />
        </HeroObjectScene>
      </div>
    </section>
  );
}

export function KitApp() {
  const [gl, setGl] = useState(webglAvailable());
  const [bg, setBg] = useState<Background | 'auto'>('auto');
  const b = BUDGET[QUALITY];
  return (
    <>
      {gl && (
        <Suspense fallback={null}>
          <SceneCanvas onLost={() => setGl(false)} />
        </Suspense>
      )}
      <header className="kit-head">
        <h1>PREMPAN 3D kit</h1>
        <p>
          Shared hero objects for the homepage, each in a reusable scene driven by scroll. Quality: <strong>{QUALITY}</strong>
          {REDUCED ? ', reduced motion (still poses)' : ''}. Budget per scene: {b.calls} draw calls, {b.triangles.toLocaleString('en-IN')} triangles.
        </p>
        <fieldset className="kit-bg">
          <legend>Background</legend>
          {(['auto', 'transparent', 'night', 'steel'] as const).map((v) => (
            <label key={v}>
              <input type="radio" name="bg" value={v} checked={bg === v} onChange={() => setBg(v)} /> {v}
            </label>
          ))}
        </fieldset>
        {!gl && <p className="kit-warn">WebGL is not available, so posters are shown instead of 3D.</p>}
      </header>
      <main>
        {DEMOS.map((d) => (
          <Entry key={d.id} d={d} bg={bg} />
        ))}
      </main>
    </>
  );
}
