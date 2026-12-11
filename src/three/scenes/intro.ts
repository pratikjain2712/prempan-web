/**
 * Page loader bridge. The shutter loader itself is plain HTML/CSS/JS inlined
 * in index.html (#ld), so it shows before any bundle loads; it rolls up once
 * the fonts are in and the hero has drawn its first 3D frame (or its poster
 * has loaded when WebGL is unavailable), or after a 4 s cap. The page calls
 * loaderReady('scene') to report the hero is drawn.
 *
 * The old opening clock (startIntro / lampsOn) is kept for the kit's shutter
 * demo (HeroShutterScene); the homepage no longer uses it.
 */
type LoaderApi = { ready: (key: 'fonts' | 'scene') => void; finish: () => void };

export function loaderReady(key: 'fonts' | 'scene') {
  (window as Window & { prempanLoader?: LoaderApi }).prempanLoader?.ready(key);
}

let start = -1;
let skipped = false;
export const INTRO = {
  /** Dark screen before the logo. */
  dark: 0.35,
  /** Logo visible. */
  logo: 1.5,
  /** Logo fades while the scene fades up and the lamps strike. */
  reveal: 1.1,
};
export const INTRO_TOTAL = INTRO.dark + INTRO.logo + INTRO.reveal;

export function startIntro() {
  if (start < 0) start = performance.now();
}
export function skipIntro() {
  skipped = true;
}
/** Seconds since the intro began (large once skipped). */
export function introElapsed() {
  if (skipped) return 1e6;
  return start < 0 ? 0 : (performance.now() - start) / 1000;
}
/** 0 before the lamps start, 1 once fully lit. */
export function lampsOn() {
  const t = introElapsed() - (INTRO.dark + INTRO.logo * 0.6);
  return Math.min(1, Math.max(0, t / (INTRO.reveal + 0.6)));
}
