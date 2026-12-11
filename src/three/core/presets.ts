/**
 * Lighting, camera and environment presets. Scenes pick a preset by name so
 * every section is lit and framed the same way.
 */
import { BRAND } from './palette';

export type V3 = [number, number, number];

export type LightingPreset = {
  hemi: { sky: string; ground: string; intensity: number };
  key: { color: string; intensity: number; position: V3; shadow: boolean };
  rim: { color: string; intensity: number; position: V3 };
  fill: { color: string; intensity: number; position: V3 };
  /** Optional warm practical light near the object (a lamp, the shutter glow). */
  practical?: { color: string; intensity: number; position: V3; distance: number };
};

export const LIGHTING = {
  /** Default: warm sodium key against cool navy, like the godown at night. */
  sodiumNight: {
    hemi: { sky: '#2a3a55', ground: '#05070b', intensity: 0.55 },
    key: { color: '#ffb377', intensity: 2.4, position: [-4, 6, 4], shadow: true },
    rim: { color: '#8fb0f0', intensity: 1.2, position: [5, 3.5, -5] },
    fill: { color: '#c9d3e2', intensity: 0.55, position: [3, 1.5, 6] },
    practical: { color: BRAND.ember, intensity: 2.2, position: [-1.2, 2.6, 1.8], distance: 7 },
  },
  /** Cooler, cleaner light for the dashboard and the map. */
  studioDark: {
    hemi: { sky: '#33445f', ground: '#06080d', intensity: 0.7 },
    key: { color: '#e9eef6', intensity: 1.6, position: [3, 6, 5], shadow: false },
    rim: { color: BRAND.ember, intensity: 1.4, position: [-5, 2.5, -4] },
    fill: { color: '#7f93b5', intensity: 0.3, position: [-2, 1, 6] },
  },
} satisfies Record<string, LightingPreset>;
export type LightingName = keyof typeof LIGHTING;

export type CameraPose = { position: V3; target: V3; fov: number };
/**
 * A framing for landscape views and an optional one for portrait views.
 * `from`/`to` let a scene move the camera with scroll progress.
 */
export type CameraPreset = {
  from: CameraPose;
  to?: CameraPose;
  portrait?: { from: CameraPose; to?: CameraPose };
};

export const CAMERA = {
  /** Three-quarter hero shot of a single object about 1 m across. */
  object: {
    from: { position: [2.4, 1.5, 3.2], target: [0, 0.45, 0], fov: 32 },
    to: { position: [1.6, 1.1, 2.6], target: [0, 0.45, 0], fov: 32 },
    portrait: {
      from: { position: [2.8, 1.9, 4.6], target: [0, 0.4, 0], fov: 40 },
      to: { position: [2.0, 1.5, 3.8], target: [0, 0.4, 0], fov: 40 },
    },
  },
  /** Wider shot for vehicles (the truck is about 7 m long). */
  vehicle: {
    from: { position: [7.5, 3.0, 8.5], target: [0, 1.4, 0], fov: 30 },
    to: { position: [5.5, 2.2, 7.0], target: [0, 1.3, 0], fov: 30 },
    portrait: { from: { position: [9, 4, 13], target: [0, 1.4, 0], fov: 40 } },
  },
  /** Low three-quarter for the forklift and rack (about 3 m tall). */
  machine: {
    from: { position: [4.5, 2.2, 5.5], target: [0, 1.2, 0], fov: 34 },
    to: { position: [3.4, 1.8, 4.6], target: [0, 1.3, 0], fov: 34 },
    portrait: { from: { position: [5.5, 3, 8.5], target: [0, 1.3, 0], fov: 42 } },
  },
  /** Straight-on, slightly below, for a floating panel and its cards. */
  panel: {
    from: { position: [1.0, 0.25, 4.4], target: [0, 0.05, 0], fov: 30 },
    to: { position: [-0.7, 0.1, 3.9], target: [0, 0.05, 0], fov: 30 },
    portrait: { from: { position: [0.5, 0.2, 5.6], target: [0, 0, 0], fov: 38 } },
  },
  /** Tilted top-down for the India map. */
  map: {
    from: { position: [0, 7.0, 6.0], target: [0, 0, 0.25], fov: 36 },
    to: { position: [0.4, 6.5, 5.1], target: [0, 0, 0.25], fov: 36 },
    portrait: { from: { position: [0, 8.5, 5.0], target: [0, 0, 0.6], fov: 44 } },
  },
} satisfies Record<string, CameraPreset>;
export type CameraName = keyof typeof CAMERA;

export type Background = 'transparent' | 'night' | 'steel';
export const BACKGROUND_COLOR: Record<Exclude<Background, 'transparent'>, string> = {
  night: BRAND.night,
  steel: BRAND.steel,
};
