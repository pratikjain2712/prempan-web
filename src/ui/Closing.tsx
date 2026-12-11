import { lazy, Suspense, useRef } from 'react';
import { CLOSING } from '../content';
import { HeroObjectScene } from '../three/core/HeroObjectScene';
import { CLOSING_CAMERA } from '../three/scenes/closing/camera';

const ClosingScene = lazy(() => import('../three/scenes/ClosingScene'));

/*
 * Closing delivery. A pinned section after the India map: the signature
 * carton returns, is loaded into the PREMPAN truck, the doors close and the
 * truck pulls away, the camera follows it briefly, and the frame settles into
 * the night that the enquiry section continues. Copy sits outside the 3D.
 */
export function Closing() {
  const sec = useRef<HTMLElement>(null);
  return (
    <section id="delivery" className="close3" ref={sec} aria-labelledby="close-t">
      <div className="close3-pin">
        <HeroObjectScene
          className="close3-view"
          camera={CLOSING_CAMERA}
          lighting="sodiumNight"
          range="pin"
          track={sec}
          still={0.55}
          drift={0}
          environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}
          poster={<div className="close3-poster" />}
          label="The PREMPAN carton is loaded into the PREMPAN truck, which drives away"
        >
          <Suspense fallback={null}>
            <ClosingScene />
          </Suspense>
        </HeroObjectScene>
        <div className="close3-scrim" aria-hidden="true" />
        <div className="close3-copy">
          <h2 id="close-t">{CLOSING.title}</h2>
          <p>{CLOSING.text}</p>
          <a className="btn solid big" href="#contact">
            {CLOSING.cta}
          </a>
        </div>
      </div>
    </section>
  );
}
