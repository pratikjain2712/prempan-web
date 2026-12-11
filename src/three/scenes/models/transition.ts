/*
 * Model changes as time-based glides between islands.
 *
 * Islands have no fixed place in the world: when the model changes, the
 * incoming island is set down SPACING metres to the side of the outgoing one
 * (to the right for a later model, left for an earlier one) and the camera
 * glides across, easing in and out with a slight breath back, while the
 * outgoing island sinks into the haze and the incoming one rises out of it.
 * So every change is the same short, calm move, whichever two models.
 *
 * At most two islands are ever present. A new choice mid-glide starts a new
 * glide from wherever the camera is: back to the island it came from (a
 * reversal), or on to a third one, set down beside the more visible of the
 * two (the dimmer one, already deep in haze, is dropped). Once settled, the
 * active island is moved back to the world origin with the camera (nothing
 * on screen changes), so coordinates never grow.
 */
import * as THREE from 'three';
import { MODEL_POSES, NARROW_ASPECT, TRANSITION_S, WIDE_ASPECT } from './camera';
import type { CameraPose } from '../../core/presets';

export const SPACING = new THREE.Vector3(8, 0, -1.6);

export type Pose = { position: THREE.Vector3; target: THREE.Vector3; fov: number };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const inOut = (v: number) => {
  const x = clamp01(v);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

const _a = new THREE.Vector3();

/** The island's own framing for this view aspect (local frame, vertical fov in degrees). */
export function localPose(model: number, aspect: number, out: Pose): Pose {
  const P = MODEL_POSES[model];
  const k = smooth((WIDE_ASPECT - aspect) / (WIDE_ASPECT - NARROW_ASPECT));
  const lerp3 = (a: CameraPose['position'], b: CameraPose['position'], v: THREE.Vector3) => v.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  lerp3(P.wide.position, P.narrow.position, out.position);
  lerp3(P.wide.target, P.narrow.target, out.target);
  const f = P.wide.fov + (P.narrow.fov - P.wide.fov) * k;
  // keep the framed width in views narrower than the wide framing
  out.fov = aspect < WIDE_ASPECT ? THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(f) / 2) * WIDE_ASPECT) / aspect)) : f;
  return out;
}

const newPose = (): Pose => ({ position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 32 });

export class ModelDirector {
  readonly n = MODEL_POSES.length;
  /** Where each island stands in the world. */
  origin = Array.from({ length: this.n }, () => new THREE.Vector3());
  /** How present each island is (0 gone into the haze .. 1 fully there). */
  weight: number[];
  /** Model the camera is going to (or at). */
  goal: number;
  /** Island being left, or -1 when settled. */
  from = -1;
  /** Glide progress 0..1 (time-based). */
  k = 1;
  /** Seconds since the goal island became the goal (for its arrival moves). */
  since = 99;
  private startW: number[];
  private start = newPose();
  private end = newPose();
  /** Camera pose this frame (world). */
  pose = newPose();

  constructor(model: number) {
    this.goal = this.clampModel(model);
    this.weight = Array.from({ length: this.n }, (_, i) => (i === this.goal ? 1 : 0));
    this.startW = this.weight.slice();
  }

  private clampModel(m: number) {
    return Math.max(0, Math.min(this.n - 1, Math.round(Number.isFinite(m) ? m : 0)));
  }

  /** Choose a model. Instant (no glide) when `instant`. */
  go(model: number, instant: boolean) {
    const m = this.clampModel(model);
    if (instant) {
      this.goal = m;
      this.from = -1;
      this.k = 1;
      this.since = 99;
      this.weight.fill(0);
      this.weight[m] = 1;
      this.origin[m].set(0, 0, 0);
      return;
    }
    if (m === this.goal) return;
    let keep: number;
    if (this.from < 0) keep = this.goal;
    else if (m === this.from) keep = this.goal; // reversal: the island we were heading to becomes the one we leave
    else keep = this.weight[this.from] > this.weight[this.goal] ? this.from : this.goal;
    // drop anything else still in the haze
    for (let i = 0; i < this.n; i++) if (i !== keep && i !== m) this.weight[i] = 0;
    if (!(this.from >= 0 && m === this.from)) {
      // set the new island down beside the one we keep (a reversal keeps both where they are)
      this.origin[m].copy(this.origin[keep]).addScaledVector(SPACING, m > keep ? 1 : -1);
    }
    this.from = keep;
    this.goal = m;
    this.k = 0;
    this.since = 0;
    this.startW = this.weight.slice();
    this.start.position.copy(this.pose.position);
    this.start.target.copy(this.pose.target);
    this.start.fov = this.pose.fov;
  }

  /** Advance by dt seconds; returns the camera pose (world) for this frame. */
  step(dt: number, aspect: number, reduced: boolean): Pose {
    const d = Math.min(Math.max(dt, 0), 0.1);
    this.since += d;
    if (this.from >= 0) {
      this.k = reduced ? 1 : Math.min(1, this.k + d / TRANSITION_S);
      const k = this.k;
      const out = this.from;
      const inn = this.goal;
      this.weight[out] = this.startW[out] * (1 - smooth(k / 0.62));
      this.weight[inn] = this.startW[inn] + (1 - this.startW[inn]) * smooth((k - 0.12) / 0.66);
      if (k >= 1) {
        this.weight[out] = 0;
        this.weight[inn] = 1;
        this.from = -1;
        this.origin[inn].set(0, 0, 0);
      }
    }
    // the goal island's own framing, in the world
    localPose(this.goal, aspect, this.end);
    this.end.position.add(this.origin[this.goal]);
    this.end.target.add(this.origin[this.goal]);
    if (this.from < 0) {
      this.pose.position.copy(this.end.position);
      this.pose.target.copy(this.end.target);
      this.pose.fov = this.end.fov;
      return this.pose;
    }
    // the aim leads the move (a pan into the new vignette while the camera trucks across)
    const e = inOut(this.k);
    const eT = inOut(this.k * 1.3);
    const breath = Math.sin(Math.PI * this.k);
    this.pose.position.lerpVectors(this.start.position, this.end.position, e);
    this.pose.target.lerpVectors(this.start.target, this.end.target, eT);
    this.pose.fov = this.start.fov + (this.end.fov - this.start.fov) * e;
    // a slight breath back and up as it crosses
    _a.subVectors(this.pose.position, this.pose.target).setY(0).normalize();
    this.pose.position.addScaledVector(_a, 0.7 * breath);
    this.pose.position.y += 0.25 * breath;
    return this.pose;
  }
}

/** Test hook (kit only): while forceK is a number, a glide in progress holds at that progress. */
export const MODELS_DEBUG: { forceK: number | null } = { forceK: null };
