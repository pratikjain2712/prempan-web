/**
 * Closing scene: the signature carton rolls along a short roller track on a
 * night loading dock, is loaded into the lit cargo box of the PREMPAN truck
 * beside the cartons already aboard, the rear doors swing shut and the
 * truck pulls away down a wet road; the camera follows it briefly, then
 * lets it go until its tail lamps are two small warm points and the frame
 * has settled into the page's navy (the enquiry section continues it).
 * Same night world as the other scenes: wet concrete and asphalt, sodium
 * lamps with cones and glows, warm light out of an opening, haze.
 *
 * Renders inside a HeroObjectScene with range 'pin':
 *   <HeroObjectScene camera={CLOSING_CAMERA} lighting="sodiumNight" range="pin" track={ref}
 *     still={0.55} drift={0} environment={{ background: 'transparent', floor: 0, shadow: false, haze: false }}>
 *     <ClosingScene />
 *   </HeroObjectScene>
 *
 * Everything is a pure function of scroll progress (closing/timeline.ts),
 * so scrolling back plays it backwards exactly; with reduced motion it
 * holds p = 0.55 (the carton in the truck, the doors swinging shut).
 *
 * The shared PrempanTruck, Pallet and signature carton are mounted as they
 * are and merged into a few meshes of the warehousing scene's night
 * material (warehouse/bake.ts), one per rigid part (body + cargo, each
 * door, the six wheels instanced). Draw calls at the worst beat (carton and
 * doors on screen): desktop about 19, phones about 17 (no lamp cone).
 */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useScene } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { BRAND, SURFACE } from '../core/palette';
import { nightLight } from '../objects/Shutter';
import { preToneMapped } from '../objects/shutterParts';
import { PrempanTruck, poseTruck } from '../objects/PrempanTruck';
import { Pallet, PALLET } from '../objects/Pallet';
import { createCartonInstances, CARTON } from '../objects/SignatureCarton';
import { syncInstances } from '../objects/machineParts';
import { coneMaterial } from './hero/shaders';
import { bakeItems, describe, gather, surfFromRough, type Item } from './warehouse/bake';
import { propMaterial } from './warehouse/shaders';
import { backdrop, cargoLight, coneGeometry, glowMesh, groundMesh, staticItems } from './closing/set';
import { BED, CARGO, CARGO_LAMP_LOCAL, DOCK_LAMP, FLOOD, LAMP_AXIS, streetHead, TRUCK } from './closing/layout';
import { closingState, type ClosingState } from './closing/timeline';
import { closingPose, CLOSING_CAMERA } from './closing/camera';

export { CLOSING_CAMERA };

const LOW = QUALITY === 'low';
const REDUCED_P = 0.55;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);
const _ta = new THREE.Vector3();
const _tb = new THREE.Vector3();

/** All untextured parts into ONE double-sided solid mesh (the prop shader turns back faces' normals round). */
const BOTH = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
function oneSided(it: Item): Item {
  const d = describe(it.material);
  if (d.map || (it.material as THREE.MeshStandardMaterial).vertexColors) return it;
  return { ...it, material: BOTH, color: it.color ?? d.color, surf: it.surf ?? d.surf };
}

/**
 * The prop shader's grime noise is read at the world position, which would
 * slide across a moving truck: pin it to the mesh's own space instead, and
 * a little fainter (the doors' big white panels fill the frame here). Only
 * this scene's copies of the material are patched, before they compile.
 */
function pinGrime(m: THREE.Material) {
  const s = m as THREE.ShaderMaterial;
  const from = 'alb *= 0.86 + 0.24 * vnoise(P.xy * 9.0 + P.z * 4.0);';
  if (!s.isShaderMaterial || !s.fragmentShader.includes(from) || !s.vertexShader.includes('vWP = wp.xyz;')) return;
  s.vertexShader = 'varying vec3 vGP;\n' + s.vertexShader.replace('vWP = wp.xyz;', 'vWP = wp.xyz; vGP = position;');
  s.fragmentShader = 'varying vec3 vGP;\n' + s.fragmentShader.replace(from, 'alb *= 0.93 + 0.1 * vnoise(vGP.xy * 9.0 + vGP.z * 4.0);');
  s.needsUpdate = true;
}

/**
 * Dock floodlight, fill and rim for this scene's lit solids, so the truck
 * reads on a phone at normal brightness: a neutral-warm LED flood on a mast
 * on the truck's livery side (a point light, so it falls away as the truck
 * drives off), a soft cool fill from the camera side and a cool rim from
 * the sky behind. Injected into this scene's copies of the prop material.
 */
const FLOOD_GLSL = /* glsl */ `
uniform vec3 uFloodPos;
uniform vec3 uFloodCol;
uniform vec3 uFillDir;
uniform vec3 uFillCol;
uniform vec3 uRimDir;
uniform vec3 uRimCol;
`;
function addFlood(m: THREE.Material, U: Record<string, THREE.IUniform>, liftDark = false) {
  const s = m as THREE.ShaderMaterial;
  const at = 'float F = 0.04 + 0.96';
  const surf = 'float spec = S.x, gloss = S.y, metal = S.z;';
  const out = 'gl_FragColor = vec4(fogged(c, dist), alpha);';
  if (!s.isShaderMaterial || !s.fragmentShader.includes(at) || !s.fragmentShader.includes(out) || s.uniforms.uFloodPos) return;
  Object.assign(s.uniforms, U);
  s.fragmentShader =
    FLOOD_GLSL +
    s.fragmentShader
      .replace(
        at,
        `{
    vec3 d = uFloodPos - P;
    float dd = dot(d, d);
    vec3 L = d * inversesqrt(dd);
    float ndl = max(dot(N, L), 0.0);
    vec3 c = uFloodCol / (1.0 + 0.0035 * dd);
    dif += c * ndl + uFillCol * (0.55 + 0.45 * dot(N, uFillDir));
    vec3 H = normalize(L + V);
    spc += c * ndl * pow(max(dot(N, H), 0.0), gloss) * (gloss + 8.0) / 40.0;
  }
  ` + at,
      )
      // the navy cab and black running gear would sink into the navy night: lift very dark paints a little
      .replace(surf, liftDark ? `alb *= clamp(0.05 / max(dot(alb, vec3(0.2126, 0.7152, 0.0722)), 1e-3), 1.0, 3.2);\n  ${surf}` : surf)
      .replace(out, `c += uRimCol * pow(1.0 - max(dot(N, V), 0.0), 2.5) * max(dot(N, uRimDir), 0.0);\n  ` + out);
  s.needsUpdate = true;
}

function hide(list: THREE.Object3D[]) {
  list.forEach((o) => (o.visible = false));
  return () => list.forEach((o) => (o.visible = true));
}

/** Docked world (x, depth in from the container's rear) to truck-local. */
const local = (wx: number, depth: number) => new THREE.Vector3(-wx, 0, TRUCK.rear + depth);

/**
 * The cartons already aboard as solid bake items (truck-local): the shared
 * carton's own board, tape and label geometry in flat colours, on the shared
 * pallet and loose along the walls. Too deep in the box to need the print.
 */
function cargoCartonItems(): Item[] {
  const inst = createCartonInstances(1);
  const geo = (n: string) => (inst.group.getObjectByName(n) as THREE.Mesh).geometry;
  const parts: [THREE.BufferGeometry, THREE.ColorRepresentation, [number, number]][] = [
    [geo('cartonBoards'), SURFACE.cardboard, [0.92, 0]],
    [geo('cartonTape'), SURFACE.tape, [0.35, 0]],
    [geo('cartonLabels'), SURFACE.labelPaper, [0.7, 0]],
  ];
  const places: THREE.Matrix4[] = [];
  // two layers of 2 x 2 on the pallet
  const pal = local(CARGO.pallet.x, CARGO.pallet.depth);
  for (let l = 0; l < CARGO.pallet.layers; l++)
    for (const ox of [-0.3, 0.3])
      for (const oz of [-0.2, 0.2])
        places.push(new THREE.Matrix4().compose(new THREE.Vector3(pal.x + ox, BED + PALLET.h + l * CARTON.h, pal.z + oz), _q.identity().clone(), _s));
  for (const [wx, layer, depth, yaw] of CARGO.loose) {
    const p = local(wx, depth);
    places.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, BED + layer * CARTON.h, p.z), new THREE.Quaternion().setFromAxisAngle(_y, Math.PI + yaw), _s));
  }
  const items: Item[] = [];
  for (const m of places)
    for (const [g, c, [r, mt]] of parts) items.push({ geometry: g, matrix: m, material: BOTH, color: new THREE.Color(c), surf: surfFromRough(r, mt), minArea: 2e-5 });
  inst.dispose();
  return items;
}

export default function ClosingScene() {
  const { progress, reduced } = useScene();
  const gl = useThree((s) => s.gl);
  const exposure = gl.toneMappingExposure || 1;

  /* ---------------------------------------------------------- lighting + set */
  const L = useMemo(() => {
    const l = nightLight();
    (l.uLampPos.value as THREE.Vector3[])[0].set(...DOCK_LAMP);
    (l.uLampPos.value as THREE.Vector3[])[1].set(0, 2.95, 0);
    (l.uLampAxis.value as THREE.Vector3).set(...LAMP_AXIS).normalize();
    (l.uLampCol.value as THREE.Color[])[0].set('#ffa860');
    (l.uLampCol.value as THREE.Color[])[1].set('#ffb066');
    l.uHalfW.value = 1.12;
    l.uDoorH.value = 3.1;
    l.uOpenH.value = 3.1;
    l.uSpillI.value = 0;
    l.uSpillRefl.value = 0;
    (l.uAmb.value as THREE.Color).set('#1a2638').multiplyScalar(0.85);
    (l.uFogCol.value as THREE.Color).copy(preToneMapped(BRAND.night, exposure));
    l.uFogDen.value = 0.045;
    return l;
  }, [exposure]);
  // prop-material extras: the street lamp nearest the dock lights things on the road; uBeacon drives the tail lamps
  const extra = useMemo(
    () => ({
      uYardPos: { value: new THREE.Vector3(...streetHead(0)) },
      uYardCol: { value: new THREE.Color('#ff8a2a').multiplyScalar(2.4) },
      uBeacon: { value: 0.4 },
    }),
    [],
  );
  // dock floodlight, fill and rim (addFlood); levels set per frame
  const flood = useMemo(
    () => ({
      uFloodPos: { value: new THREE.Vector3(...FLOOD.pos) },
      uFloodCol: { value: new THREE.Color() },
      uFillDir: { value: new THREE.Vector3(...FLOOD.fillDir).normalize() },
      uFillCol: { value: new THREE.Color() },
      uRimDir: { value: new THREE.Vector3(...FLOOD.rimDir).normalize() },
      uRimCol: { value: new THREE.Color() },
    }),
    [],
  );

  const set = useMemo(() => {
    const night = backdrop();
    const ground = groundMesh(L);
    const glows = glowMesh();
    const cargo = cargoLight();
    const root = new THREE.Group();
    root.name = 'closingSet';
    root.add(night.mesh, ground.mesh, glows.mesh);
    let cone: THREE.Mesh | null = null;
    let coneMat: THREE.ShaderMaterial | null = null;
    if (!LOW) {
      coneMat = coneMaterial(L);
      cone = new THREE.Mesh(coneGeometry(), coneMat);
      cone.renderOrder = 4;
      cone.frustumCulled = false;
      cone.name = 'cone';
      root.add(cone);
    }
    return {
      root,
      ground,
      glows,
      cargo,
      coneMat,
      dispose: () => {
        night.dispose();
        ground.dispose();
        glows.dispose();
        cargo.dispose();
        cone?.geometry.dispose();
        coneMat?.dispose();
      },
    };
  }, [L]);
  useEffect(() => () => set.dispose(), [set]);

  /* ---------------------------------------------------------- hero carton */
  const hero = useMemo(() => {
    // the street lamp does not reach inside the truck: the hero carton's own extras without it
    const ex = { ...extra, uYardCol: { value: new THREE.Color(0, 0, 0) } };
    const inst = createCartonInstances(1);
    const made: THREE.Material[] = [];
    inst.group.children.forEach((c) => {
      const m = c as THREE.InstancedMesh;
      const src = m.material as THREE.MeshStandardMaterial;
      const d = describe(src);
      const mat = d.map
        ? propMaterial(L, ex, { map: d.map, tint: d.color, opacity: src.opacity, surf: d.surf }, {
            transparent: src.transparent,
            depthWrite: src.depthWrite,
            polygonOffset: src.polygonOffset,
            polygonOffsetFactor: src.polygonOffsetFactor,
            polygonOffsetUnits: src.polygonOffsetUnits,
            side: src.side,
          })
        : propMaterial(L, ex);
      addFlood(mat, flood);
      m.material = mat;
      m.castShadow = false;
      m.receiveShadow = false;
      made.push(mat);
    });
    inst.setCount(1);
    return { inst, dispose: () => (inst.dispose(), made.forEach((m) => m.dispose())) };
  }, [L, extra, flood]);
  useEffect(() => () => hero.dispose(), [hero]);

  /* ---------------------------------------------------------- bake the shared objects */
  const world = useRef<THREE.Group>(null!);
  const hold = useRef<THREE.Group>(null!);
  const truck = useRef<THREE.Group>(null!);
  const palletSrc = useRef<THREE.Group>(null!);
  const wheels = useRef<{ mesh: THREE.InstancedMesh; pivots: THREE.Object3D[] } | null>(null);

  useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const add = (parent: THREE.Object3D, meshes: THREE.Object3D[]) => {
      meshes.forEach((m) => parent.add(m));
      undo.push(() => meshes.forEach((m) => parent.remove(m)));
    };
    const bake = (items: Item[], name: string, moving = true) => {
      const b = bakeItems(items.map(oneSided), L, extra, name);
      if (moving) b.meshes.forEach((m) => pinGrime(m.material as THREE.Material));
      b.meshes.forEach((m) => addFlood(m.material as THREE.Material, flood, moving));
      undo.push(b.dispose);
      return b.meshes;
    };
    const t = truck.current;
    poseTruck(t, { doors: 0, wheelSpin: 0 });

    // statics: one solid mesh
    add(world.current, bake(staticItems(), 'statics', false));

    // body + cargo: one solid mesh (+ the wordmark decal), moving with the truck
    const joints = new Set(['doorL', 'doorR', 'wheels'].map((n) => t.getObjectByName(n)!).filter(Boolean));
    const body = gather(t, hold.current, (o) => joints.has(o));
    const tailMat = (t.getObjectByName('tailLights') as THREE.Mesh | undefined)?.material;
    body.items.forEach((it) => {
      if (it.material === tailMat) {
        // tail lamps: brightness from uBeacon
        it.surf = [0, 1, 0, 2];
        it.color = new THREE.Color('#ff3b1f');
      }
      it.minArea = 6e-5;
    });
    const pal = gather(palletSrc.current, hold.current);
    pal.items.forEach((it) => (it.minArea = 1e-4));
    add(hold.current, bake([...body.items, ...pal.items, ...cargoCartonItems()], 'truck'));
    undo.push(hide(body.sources), hide(pal.sources));

    // each door: its own merged mesh in its hinge group
    for (const n of ['doorL', 'doorR']) {
      const d = t.getObjectByName(n)!;
      const g = gather(d, d);
      g.items.forEach((it) => (it.minArea = 6e-5));
      add(d, bake(g.items, n));
      undo.push(hide(g.sources));
    }

    // wheels: tyre + rim merged, instanced on the truck's own wheel pivots
    const wg = t.getObjectByName('wheels')!;
    const srcs = wg.children.filter((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
    const pivots = wg.children.filter((c) => c.name.startsWith('wheel'));
    if (srcs.length) {
      const wb = bakeItems(
        srcs.map((s) => ({ geometry: s.geometry, matrix: new THREE.Matrix4(), material: s.material as THREE.Material, minArea: 3e-5 })),
        L,
        extra,
        'wheels',
      );
      const solid = wb.meshes[0];
      pinGrime(solid.material as THREE.Material);
      addFlood(solid.material as THREE.Material, flood, true);
      const mesh = new THREE.InstancedMesh(solid.geometry, solid.material, pivots.length);
      mesh.frustumCulled = false;
      syncInstances(mesh, pivots);
      wg.add(mesh);
      wheels.current = { mesh, pivots };
      undo.push(() => {
        wg.remove(mesh);
        mesh.dispose();
        wheels.current = null;
      });
      undo.push(hide(srcs), wb.dispose);
    }
    return () => undo.reverse().forEach((u) => u());
  }, [L, extra, flood]);

  /* ---------------------------------------------------------- per frame */
  const state = useRef<ClosingState | null>(null);
  useFrame((frame) => {
    if (frame.scene.fog) frame.scene.fog = null;
    // stop before the truck shrinks into the dark, so the section never ends on an empty frame
    const p = reduced ? REDUCED_P : 0.93 * progress.current;
    const s = (state.current = closingState(p, state.current ?? undefined));

    // truck
    const h = hold.current;
    h.position.set(TRUCK.x, 0, s.truckZ);
    h.rotation.y = TRUCK.yaw;
    h.updateMatrixWorld(true);
    poseTruck(truck.current, { doors: s.doors, wheelSpin: s.wheelSpin });
    const w = wheels.current;
    if (w) syncInstances(w.mesh, w.pivots);

    // hero carton
    const shown = s.carton.shown;
    hero.inst.group.visible = shown;
    if (shown) {
      hero.inst.set(0, _m.compose(_v.set(s.carton.x, s.carton.y, s.carton.z), _q.setFromAxisAngle(_y, s.carton.yaw), _s));
      hero.inst.commit();
    }

    // lights
    const lp = L.uLampPos.value as THREE.Vector3[];
    lp[1].set(-CARGO_LAMP_LOCAL[0], CARGO_LAMP_LOCAL[1], s.truckZ - CARGO_LAMP_LOCAL[2]);
    const li = L.uLampI.value as number[];
    li[0] = 4.4 * s.dockLamp;
    li[1] = 2.4 * s.cargo;
    // the open rear as the warm opening (it only matters while docked)
    const docked = 1 - Math.min(1, s.travel / 1.2);
    L.uSpillI.value = 1.0 * s.cargo * docked * (0.5 + 0.5 * s.rise);
    L.uSpillRefl.value = 0.55 * s.cargo * docked * (0.5 + 0.5 * s.rise);
    L.uFogDen.value = s.fog;
    extra.uBeacon.value = 1.5 * s.tail * (0.4 + 0.6 * s.rise);
    (extra.uYardCol.value as THREE.Color).set('#ff8a2a').multiplyScalar(2.4 * s.street);
    set.cargo.material.uniforms.uI.value = s.cargo;
    (flood.uFloodCol.value as THREE.Color).set(FLOOD.col).multiplyScalar(FLOOD.i * s.flood);
    (flood.uFillCol.value as THREE.Color).set(FLOOD.fillCol).multiplyScalar(FLOOD.fillI * s.flood);
    (flood.uRimCol.value as THREE.Color).set(FLOOD.rimCol).multiplyScalar(FLOOD.rimI * s.flood);
    if (set.coneMat) set.coneMat.uniforms.uI.value = 0.05 * s.dockLamp;

    // ground: truck, headlamps, tail lamps, street lamps
    const g = set.ground.u;
    g.uTruck.value.set(s.truckZ, s.head * s.rise, s.truckZ - TRUCK.front);
    _ta.set(-TRUCK.tail[0], TRUCK.tail[1], s.truckZ - TRUCK.tail[2]);
    _tb.set(TRUCK.tail[0], TRUCK.tail[1], s.truckZ - TRUCK.tail[2]);
    g.uTail.value[0].copy(_ta);
    g.uTail.value[1].copy(_tb);
    g.uTailI.value = s.tail * s.rise;
    g.uStreetI.value = s.street;

    // glows: lamps, and the tail lamps (just behind the lenses)
    _ta.z += 0.06;
    _tb.z += 0.06;
    set.glows.setDynamic(_ta, _tb, _v.set(0, 2.15, s.truckZ - TRUCK.rear + 0.4));
    const gi = set.glows.material.uniforms.uGI.value as number[];
    gi[3] = s.halo;
    gi[0] = s.dockLamp;
    gi[1] = s.street * 0.9;
    gi[2] = Math.max(0, s.tail - 0.2) * 1.25 * s.rise;
    set.glows.material.uniforms.uFogDen.value = s.fog;

    // camera
    const cam = frame.camera as THREE.PerspectiveCamera;
    const aspect = frame.size.width / Math.max(1, frame.size.height);
    const pose = closingPose(p, aspect);
    // no idle drift (the page asks for drift 0): every frame is a pure function of p
    cam.position.set(...pose.position);
    cam.lookAt(_v.set(...pose.target));
    if (Math.abs(cam.fov - pose.fov) > 1e-4 || Math.abs(cam.aspect - aspect) > 1e-4) {
      cam.fov = pose.fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    if (cam.far < 120) {
      cam.far = 120;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  });

  return (
    <group ref={world} name="closing">
      <primitive object={set.root} />
      <group ref={hold} name="truckHold">
        <PrempanTruck ref={truck} doors={0} lights={0.3} />
        <group ref={palletSrc}>
          <Pallet position={local(CARGO.pallet.x, CARGO.pallet.depth).setY(BED)} layers={0} />
        </group>
        <primitive object={set.cargo.mesh} />
      </group>
      <primitive object={hero.inst.group} />
    </group>
  );
}
