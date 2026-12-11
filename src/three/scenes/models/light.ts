/*
 * Lighting uniforms of one business-model island: the shared night-light
 * set (nightLight() / NIGHT_GLSL from the opening scene, also used by the
 * warehousing scene) plus what this scene adds:
 *
 *   uOrigin, uCamLocal  the island's place in the world and the camera in
 *                       the island's frame (see localise());
 *   uBeacon, uYardPos, uYardCol  the warehousing prop material's extras
 *                       (beacon pulse; the yard floodlight is unused, black).
 *
 * Fading an island in and out (fade()) thickens its haze and dims its
 * lamps, so it sinks into the night instead of cutting.
 */
import * as THREE from 'three';
import { nightLight, type NightLight } from '../../objects/Shutter';
import { preToneMapped } from '../../objects/shutterParts';
import { BRAND } from '../../core/palette';
import type { IslandSpec } from './layout';

export type IslandLight = NightLight & {
  uOrigin: THREE.IUniform<THREE.Vector3>;
  uCamLocal: THREE.IUniform<THREE.Vector3>;
  uBeacon: THREE.IUniform<number>;
  uYardPos: THREE.IUniform<THREE.Vector3>;
  uYardCol: THREE.IUniform<THREE.Color>;
};

const AMB = new THREE.Color('#1a2638');

export function islandLight(spec: IslandSpec, exposure: number): IslandLight {
  const L = nightLight() as IslandLight;
  L.uLampPos.value[0].set(...spec.lamps[0]);
  L.uLampPos.value[1].set(...spec.lamps[1]);
  L.uLampAxis.value.set(...spec.lampAxis).normalize();
  (L.uLampCol.value[0] as THREE.Color).set(spec.lampCol[0]);
  (L.uLampCol.value[1] as THREE.Color).set(spec.lampCol[1]);
  L.uLampI.value[0] = spec.lampI[0];
  L.uLampI.value[1] = spec.lampI[1];
  L.uHalfW.value = spec.door.halfW;
  L.uDoorH.value = spec.door.h;
  L.uOpenH.value = spec.door.h;
  L.uSpillI.value = spec.door.spill;
  L.uSpillRefl.value = spec.door.refl;
  L.uAmb.value.copy(AMB).multiplyScalar(spec.ambient);
  L.uFogDen.value = spec.fog;
  L.uFogCol.value.copy(preToneMapped(BRAND.night, exposure));
  L.uOrigin = { value: new THREE.Vector3() };
  L.uCamLocal = { value: new THREE.Vector3() };
  L.uBeacon = { value: 1 };
  L.uYardPos = { value: new THREE.Vector3(0, 50, -50) };
  L.uYardCol = { value: new THREE.Color(0, 0, 0) };
  return L;
}

/**
 * Fade an island: w = 1 fully present, 0 gone into the haze. Lamps and the
 * warm opening dim with it and the haze closes in, so everything (lit
 * surfaces, lenses, reflections) falls off to the night colour together.
 */
export function fade(L: IslandLight, spec: IslandSpec, w: number) {
  const k = Math.max(0, Math.min(1, w));
  const lamp = Math.pow(k, 0.6);
  L.uLampI.value[0] = spec.lampI[0] * lamp;
  L.uLampI.value[1] = spec.lampI[1] * lamp;
  L.uSpillI.value = spec.door.spill * k;
  L.uSpillRefl.value = spec.door.refl * k;
  const haze = 1 - k;
  L.uFogDen.value = spec.fog + 0.22 * haze * haze * (3 - 2 * haze);
}

/**
 * Light a shared-night material in the island's own frame, wherever the
 * island stands in the world: its world positions (vWP) become island-local
 * and `cameraPosition` reads the camera in island space. The materials stay
 * the shared ones; only this scene's copies are patched, before they first
 * compile. Every material of an island must carry the island's uOrigin and
 * uCamLocal uniforms (they are in its IslandLight).
 */
export function localise<T extends THREE.ShaderMaterial>(m: T, L: IslandLight): T {
  m.uniforms.uOrigin = L.uOrigin;
  m.uniforms.uCamLocal = L.uCamLocal;
  if (!m.userData.localised) {
    m.userData.localised = true;
    m.vertexShader = 'uniform vec3 uOrigin;\n' + m.vertexShader.replace(/vWP = wp\.xyz;/g, 'vWP = wp.xyz - uOrigin;');
    m.fragmentShader = 'uniform vec3 uCamLocal;\n#define cameraPosition uCamLocal\n' + m.fragmentShader;
    m.needsUpdate = true;
  }
  return m;
}
