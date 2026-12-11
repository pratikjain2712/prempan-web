/** One lighting rig, configured by preset name. */
import { LIGHTING, type LightingName } from './presets';
import { QUALITY } from './quality';

export function LightingRig({ preset = 'sodiumNight', shadows = true }: { preset?: LightingName; shadows?: boolean }) {
  const L = LIGHTING[preset];
  const cast = shadows && L.key.shadow && QUALITY === 'high';
  const size = 1024;
  return (
    <>
      <hemisphereLight args={[L.hemi.sky, L.hemi.ground, L.hemi.intensity]} />
      <directionalLight
        color={L.key.color}
        intensity={L.key.intensity}
        position={L.key.position}
        castShadow={cast}
        shadow-mapSize={[size, size]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-far={30}
      />
      <directionalLight color={L.rim.color} intensity={L.rim.intensity} position={L.rim.position} />
      <directionalLight color={L.fill.color} intensity={L.fill.intensity} position={L.fill.position} />
      {'practical' in L && L.practical && (
        <pointLight color={L.practical.color} intensity={L.practical.intensity} position={L.practical.position} distance={L.practical.distance} decay={2} />
      )}
    </>
  );
}
