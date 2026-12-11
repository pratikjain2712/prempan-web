/**
 * Opening intro clock, shared by the DOM logo sting and the 3D scene.
 * `introStart` is set when the logo sting begins; the scene reads
 * introElapsed() to bring its lamps up on time (not on scroll). Reduced motion
 * or a returning visitor skips straight to "done".
 */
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
