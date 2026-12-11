/** Records draw calls and triangles for one scene into window.__kitStats. */
import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../three/core/SceneContext';

type S = { calls: number; triangles: number; points: number };
declare global {
  interface Window {
    __kitStats?: Record<string, S>;
    /** Test hook: pin a demo's scroll progress (e.g. from Playwright). */
    __kitForceP?: Record<string, number>;
  }
}

export function SceneStats({ name }: { name: string }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    window.__kitStats ??= {};
    const prev = scene.onAfterRender;
    scene.onAfterRender = (r) => {
      const i = r.info.render;
      window.__kitStats![name] = { calls: i.calls, triangles: i.triangles, points: i.points };
    };
    return () => {
      scene.onAfterRender = prev;
    };
  }, [scene, name]);
  return null;
}

/** Kit-only test hook: while window.__kitForceP[name] is set, it overrides the scene's progress. */
export function ForceProgress({ name }: { name: string }) {
  const { progress } = useScene();
  useFrame(() => {
    const v = window.__kitForceP?.[name];
    if (typeof v === 'number') progress.current = v;
  });
  return null;
}
