/**
 * Returns a clone of the asset's GLB scene when one is registered in
 * ASSETS, otherwise null so the component draws its built-in geometry.
 * The GLB must name its moving parts as listed in ASSETS[id].parts.
 */
import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { ASSETS, assetUrl, type AssetId } from './assets';

function useGlb(url: string) {
  const gltf = useGLTF(url);
  return useMemo(() => gltf.scene.clone(true), [gltf]);
}

export function useAssetModel(id: AssetId) {
  const glb = ASSETS[id].glb;
  // The registry is static, so this branch never changes between renders.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return glb ? useGlb(assetUrl(glb)) : null;
}
