/**
 * India network: a premium raised map of India as the hero object.
 *
 * Starts on the inventory scene's last frame (India's dot map seen from
 * above, Pune lit, on the same dark floor), then the camera pulls back and
 * tilts to a 3/4 view while India rises under the dots as a thin dark navy
 * slab with a soft orange-lit rim. Orange routes draw out of Pune, the pins
 * land, the camera travels a few routes, and finally settles low toward the
 * hub in warm light, the rest of the map dimmed, for the closing delivery
 * section.
 *
 * Renders inside a HeroObjectScene (src/ui/Network.tsx):
 *   <HeroObjectScene camera={NETWORK_CAMERA} lighting="studioDark" range="pin" track={sec} still={0.7} drift={0}
 *     environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <NetworkScene highlight={name | null} />
 *   </HeroObjectScene>
 *
 * Accuracy: only CITIES (src/cities.ts) are marked. With more than the head
 * office, a route runs from the hub to each city and a pin lands where it
 * arrives. With the head office alone (NETWORK_IS_CONCEPTUAL), the routes
 * are abstract: they leave Pune in several directions and fade out into the
 * map with no endpoint, marker or label; Pune is the only pin. No text in 3D.
 *
 * Everything is a pure function of scroll progress (network/timeline.ts and
 * network/camera.ts), so reverse scrolling is exact; only the route pulses,
 * pin breathing and dot shimmer use the clock (still under reduced motion,
 * where the page shows p = 0.7).
 *
 * `highlight`: a location name; its pin and route brighten and the camera
 * leans a little toward it (eased, on top of the scroll path).
 *
 * Draw calls: night 1, floor 1, slab 1, edge 1, dots 1, halo 1, routes 1,
 * heads 1, markers 1, pins 1 = 10 on both tiers (phones: half the dots,
 * fewer route segments).
 */
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { buildDots } from '../network/dots';
import { buildHalo, buildMarkers, type Marker } from '../network/markers';
import { buildBackdrop, buildFloor } from './inventory/set';
import { HUB_CITY, HUB_LOCAL, MAP, MAP_SCALE, PIN_AT, ROUTES, SLAB_LOCAL, localToWorld } from './network/layout';
import { networkPose } from './network/camera';
import { netState } from './network/timeline';
import { buildSlab } from './network/slab';
import { buildHeads, buildRoutes } from './network/routes';
import { buildPins, type Pin } from './network/pins';

export { NETWORK_CAMERA } from './network/camera';

const HI = QUALITY === 'high';
const DOT_S = 0.01;
const [HUB_WORLD_X, , HUB_WORLD_Z] = localToWorld(HUB_LOCAL);
const _t = new THREE.Vector3();

function useBuild() {
  return useMemo(() => {
    const hub = new THREE.Vector3(...HUB_LOCAL);
    const night = buildBackdrop();
    const floor = buildFloor();
    const slab = buildSlab(hub);

    // the same dot field as the inventory scene's map (same spacing and size)
    const spacing = HI ? 1.6 : 1.6 * Math.SQRT2;
    const dots = buildDots(spacing, hub, spacing * DOT_S * 0.58 * MAP_SCALE);
    const dm = dots.material;
    dm.uniforms.uDim = { value: 1 };
    dm.fragmentShader = dm.fragmentShader
      .replace('varying vec3 vColor;', 'uniform float uDim;\n      varying vec3 vColor;')
      .replace('gl_FragColor = vec4(vColor, vAlpha * m);', 'gl_FragColor = vec4(vColor, vAlpha * m * uDim);');

    const halo = buildHalo(hub);
    const markers: Marker[] = [
      { at: hub, kind: 'hq', show: -1, arrive: -1 },
      ...ROUTES.filter((r) => r.city).map((r) => ({
        at: new THREE.Vector3(...r.to),
        kind: r.city!.kind === 'hq' ? ('warehouse' as const) : r.city!.kind,
        show: -1,
        arrive: r.start + r.dur,
      })),
    ];
    const marks = buildMarkers(markers);
    const aSize = marks.points.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    for (let i = 0; i < aSize.count; i++) aSize.setX(i, aSize.getX(i) * MAP_SCALE);

    const routes = buildRoutes(HUB_LOCAL, ROUTES, HI ? 56 : 36);
    const heads = buildHeads(HUB_LOCAL, ROUTES, 0.026);
    // pins: the hub, then (real routes only) each city as its route lands
    const pins: Pin[] = [
      { at: HUB_LOCAL, land: PIN_AT.hub, dur: PIN_AT.dur, hub: true },
      ...ROUTES.filter((r) => r.city).map((r) => ({ at: r.to, land: r.start + r.dur * 0.85, dur: 0.05, hub: false })),
    ];
    const pinMesh = buildPins(pins);
    /** Names in pin order (index 0 = hub); route i is pin i + 1. */
    const names = [HUB_CITY.name, ...ROUTES.filter((r) => r.city).map((r) => r.city!.name)];
    const worlds = [HUB_LOCAL, ...ROUTES.filter((r) => r.city).map((r) => r.to)].map((v) => localToWorld(v));

    // the shaders size points and ribbons in pixels of the view being drawn
    const vp = new THREE.Vector4();
    dots.points.onBeforeRender = (r) => {
      r.getCurrentViewport(vp);
      const pr = r.getPixelRatio();
      dm.uniforms.uHalfH.value = vp.w / 2;
      marks.material.uniforms.uHalfH.value = vp.w / 2;
      heads.material.uniforms.uHalfH.value = vp.w / 2;
      routes.material.uniforms.uRes.value.set(vp.z / pr, vp.w / pr);
    };

    const map = new THREE.Group();
    map.name = 'netMap';
    map.position.set(...MAP.center);
    map.scale.setScalar(MAP_SCALE);
    const lift = new THREE.Group();
    map.add(lift);
    dots.points.renderOrder = 2;
    halo.sprite.renderOrder = 3;
    marks.points.renderOrder = 3;
    lift.add(slab.mesh, slab.edge, dots.points, halo.sprite, marks.points, routes.mesh, heads.points, pinMesh.mesh);

    return {
      night,
      floor,
      slab,
      dots,
      halo,
      marks,
      routes,
      heads,
      pins: pinMesh,
      names,
      worlds,
      map,
      lift,
      dispose() {
        night.dispose();
        floor.dispose();
        slab.dispose();
        dots.points.geometry.dispose();
        dm.dispose();
        halo.material.dispose();
        halo.map.dispose();
        marks.points.geometry.dispose();
        marks.material.dispose();
        routes.mesh.geometry.dispose();
        routes.material.dispose();
        heads.points.geometry.dispose();
        heads.material.dispose();
        pinMesh.mesh.geometry.dispose();
        pinMesh.material.dispose();
      },
    };
  }, []);
}

export default function NetworkScene({ highlight = null }: { highlight?: string | null }) {
  const { progress, reduced } = useScene();
  const R = useBuild();
  useEffect(() => () => R.dispose(), [R]);

  const hiRef = useRef(highlight);
  hiRef.current = highlight;
  const hiEase = useRef<number[]>(R.names.map(() => 0));
  const bias = useRef(new THREE.Vector3());
  const biasTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    if (state.scene.fog) state.scene.fog = null;
    // skip the bare dot-field opening (the dashboard no longer hands over a map), so the map is up at once
    const p = 0.1 + 0.9 * progress.current;
    const t = reduced ? 0 : state.clock.elapsedTime;
    const S = netState(p);
    const w = state.size.width;
    const h = state.size.height;
    const aspect = w / Math.max(1, h);

    // highlight: ease each pin (and its route) toward on/off
    const k = reduced ? 1 : Math.min(1, dt * 6);
    const name = hiRef.current;
    const he = hiEase.current;
    biasTarget.set(0, 0, 0);
    for (let i = 0; i < he.length; i++) {
      const target = name && R.names[i] === name ? 1 : 0;
      const prev = he[i];
      he[i] += (target - he[i]) * k;
      if (Math.abs(he[i] - target) < 0.002) he[i] = target;
      if (he[i] !== prev) {
        R.pins.setHi(i, he[i]);
        if (i > 0) R.routes.setHi(i - 1, he[i]);
      }
      if (target) {
        const c = R.worlds[i];
        biasTarget.set(c[0], 0, c[2]);
      }
    }

    // camera (scroll path), leaning a little toward a highlighted location
    const pose = networkPose(p, aspect);
    const cam = state.camera as THREE.PerspectiveCamera;
    if (name && R.names.includes(name)) {
      biasTarget.x -= pose.target[0];
      biasTarget.z -= pose.target[2];
      biasTarget.y = 0;
      const len = biasTarget.length();
      biasTarget.multiplyScalar(len > 0 ? (Math.min(len * 0.14, 0.35) / len) : 0);
    }
    bias.current.lerp(biasTarget, reduced ? 1 : Math.min(1, dt * 3));
    const b = bias.current;
    cam.position.set(pose.position[0] + b.x, pose.position[1] + b.y, pose.position[2] + b.z);
    cam.lookAt(_t.set(pose.target[0] + b.x, pose.target[1] + b.y, pose.target[2] + b.z));
    if (Math.abs(cam.fov - pose.fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
      cam.fov = pose.fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // floor: as the inventory scene leaves it (no panels, faint grid), dimming for the hand-off
    const fu = R.floor.material.uniforms;
    fu.uGrid.value = 0.3 * (1 - S.rise);
    (fu.uScan.value as THREE.Vector4).set(HUB_WORLD_X, HUB_WORLD_Z, 0.9, 0);
    (fu.uCarton.value as THREE.Vector3).set(0, 0, 0);
    for (const v of fu.uPS.value as THREE.Vector3[]) v.z = 0;
    const nb = R.night.material.uniforms;
    (nb.uHaze.value as THREE.Vector4).set(0, 0, 0.9, 0);
    nb.uAspect.value = aspect;

    // the slab rises out of the floor under the dots
    R.lift.position.y = SLAB_LOCAL * S.rise;
    const sm = R.slab.material.uniforms;
    sm.uOpacity.value = S.rise;
    sm.uRim.value = S.rim;
    sm.uWarm.value = S.warm;
    sm.uDim.value = S.dim;
    sm.uHi.value = he[0];
    R.slab.mesh.visible = S.rise > 0.002;
    R.slab.edgeMaterial.opacity = 0.32 * S.rim * S.dim;
    R.slab.edge.visible = S.rim > 0.002;

    // dots, hub glow, markers
    const du = R.dots.material.uniforms;
    du.uProgress.value = S.dots;
    du.uTime.value = t;
    du.uDim.value = (1 - 0.25 * S.rise) * (0.2 + 0.8 * S.dim * S.dim * S.dim);
    R.halo.material.opacity = 0.7 * (0.75 + 0.25 * S.dim) + 0.25 * S.warm + 0.2 * he[0];
    R.halo.sprite.scale.setScalar(0.5 * (1 + 0.05 * Math.sin(t * 1.1)) * (1 + 0.25 * S.warm + 0.2 * he[0]));
    R.marks.material.uniforms.uProgress.value = p;

    // routes, heads, pins
    const ru = R.routes.material.uniforms;
    ru.uProgress.value = S.routes;
    ru.uTime.value = t;
    ru.uFlow.value = reduced ? 0 : S.flow;
    ru.uDim.value = 0.3 + 0.7 * S.dim;
    R.heads.material.uniforms.uProgress.value = S.routes;
    R.heads.points.visible = !reduced;
    const pu = R.pins.material.uniforms;
    pu.uProgress.value = p;
    pu.uTime.value = t;
    pu.uPulse.value = reduced ? 0 : 1;
    pu.uDim.value = 0.45 + 0.55 * S.dim;
  });

  return (
    <group name="network">
      <primitive object={R.night.mesh} />
      <primitive object={R.floor.mesh} />
      <primitive object={R.map} />
    </group>
  );
}

