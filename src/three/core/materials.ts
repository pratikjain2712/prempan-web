/**
 * One shared material library. Every object takes its surfaces from here, so
 * cardboard, steel, paint and glass look the same in every section.
 *
 * Desktop: MeshStandardMaterial (no custom shader patches).
 * Phones: MeshLambertMaterial for the same colours, which compiles and draws
 * much faster. Emissive and basic materials are shared by both.
 */
import * as THREE from 'three';
import { QUALITY } from './quality';
import { BRAND, SURFACE } from './palette';
import { cardboardTexture, labelTexture, tapeTexture } from './textures';

type Std = THREE.MeshStandardMaterialParameters;

function surface(p: Std) {
  if (QUALITY === 'high') return new THREE.MeshStandardMaterial(p);
  const { roughness: _r, metalness: _m, envMapIntensity: _e, ...rest } = p;
  return new THREE.MeshLambertMaterial(rest as THREE.MeshLambertMaterialParameters);
}

export type MaterialKey =
  | 'cardboard'
  | 'tape'
  | 'label'
  | 'steelBare'
  | 'steelDark'
  | 'rackUpright'
  | 'rackBeam'
  | 'timber'
  | 'rubber'
  | 'truckBody'
  | 'truckCab'
  | 'brandPaint'
  | 'glass'
  | 'concrete'
  | 'screen'
  | 'sodiumLight'
  | 'emberLight'
  | 'tailLight';

let lib: Record<MaterialKey, THREE.Material> | null = null;

export function materials() {
  if (lib) return lib;
  lib = {
    cardboard: surface({ map: cardboardTexture(), roughness: 0.92, metalness: 0 }),
    tape: surface({ map: tapeTexture(), roughness: 0.32, metalness: 0 }),
    label: surface({ map: labelTexture(), roughness: 0.55, metalness: 0 }),
    steelBare: surface({ color: SURFACE.steelBare, roughness: 0.38, metalness: 0.85 }),
    steelDark: surface({ color: SURFACE.steelDark, roughness: 0.55, metalness: 0.6 }),
    rackUpright: surface({ color: SURFACE.rackUpright, roughness: 0.5, metalness: 0.35 }),
    rackBeam: surface({ color: SURFACE.rackBeam, roughness: 0.45, metalness: 0.3 }),
    timber: surface({ color: SURFACE.timber, roughness: 0.9, metalness: 0 }),
    rubber: surface({ color: SURFACE.rubber, roughness: 0.85, metalness: 0 }),
    truckBody: surface({ color: SURFACE.truckBody, roughness: 0.35, metalness: 0.2 }),
    truckCab: surface({ color: SURFACE.truckCab, roughness: 0.3, metalness: 0.25 }),
    brandPaint: surface({ color: BRAND.sodium, roughness: 0.32, metalness: 0.25 }),
    glass: surface({ color: SURFACE.glass, roughness: 0.08, metalness: 0.9, transparent: true, opacity: 0.85 }),
    concrete: surface({ color: SURFACE.concrete, roughness: 0.95, metalness: 0 }),
    screen: new THREE.MeshBasicMaterial({ color: BRAND.steel, transparent: true, opacity: 0.82, toneMapped: false }),
    sodiumLight: new THREE.MeshBasicMaterial({ color: BRAND.sodium, toneMapped: false }),
    emberLight: new THREE.MeshBasicMaterial({ color: BRAND.ember, toneMapped: false }),
    tailLight: new THREE.MeshBasicMaterial({ color: '#ff3b1f', toneMapped: false }),
  };
  return lib;
}

/** Convenience for JSX: <mesh material={M('cardboard')} />. */
export const M = (k: MaterialKey) => materials()[k];
