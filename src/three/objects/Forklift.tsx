/**
 * Forklift: 1.5 t class counterbalance truck. Sodium-orange body, dark steel
 * counterweight, overhead guard and mast, solid tyres, amber warning beacon.
 *
 * Origin: ground, centre of the footprint (forks included). Forks point +Z.
 * About 1.2 x 2.2 x 2.6 m body and mast; the forks add about 1 m in front.
 *
 * Named parts (scenes may animate them per frame, or call
 * poseForklift(root, {...}) without re-rendering):
 *   mast       tilts on X about its foot (rotation.x)
 *   mastInner  inner sliding stage (position.y)
 *   carriage   fork carriage (position.y = fork height)
 *   forks      the two forks; a `load` is drawn inside this group
 *   wheels     pivots wheel0..wheel3 (rotation.x = spin)
 *   beacon     warning beacon dome (per-forklift material)
 *
 * Draw calls: 14 without a load.
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAssetModel } from '../core/useAssetModel';
import { M, type MaterialKey } from '../core/materials';
import { wordmarkTexture } from '../core/textures';
import { BRAND } from '../core/palette';
import { GeoBin, HIGH, seg, surfaceMaterial, syncInstances, wheelGeometries, addNuts, type V3 } from './machineParts';

export type ForkliftPose = {
  /** 0..1: forks from 0.05 m to 1.8 m. */
  lift?: number;
  /** -1..1: mast tilt, positive tilts back (towards the driver). */
  tilt?: number;
  /** Wheel rotation in radians; positive rolls forward (+Z). */
  wheelSpin?: number;
  /** Beacon brightness 0..1. */
  beacon?: number;
};

export type ForkliftProps = JSX.IntrinsicElements['group'] &
  ForkliftPose & {
    /** Drawn on the forks (inside the "forks" group); origin = fork heel, on the ground when lift is 0. */
    load?: ReactNode;
  };

/* ---------------------------------------------------------------- sizes -- */
const SHIFT = -0.3; // model z offset so the footprint is centred on the origin
const AXLE_F = 0.35;
const AXLE_R = -0.74;
const RF = 0.31;
const RR = 0.24;
const BODY_W = 0.92;
const CW_W = 1.08; // counterweight width
const MAST_Z = 0.64; // mast foot (tilt axis), model space
const MAST_Y = 0.3;
const MAST_H = 1.98; // outer channel height
const FORK_MIN = 0.05;
const FORK_MAX = 1.8;
const CARRIAGE_Z = 0.1; // carriage plate in front of the mast foot
const WHEELS: { p: V3; s: number }[] = [
  { p: [0.53, RF, AXLE_F], s: 1 },
  { p: [-0.53, RF, AXLE_F], s: 1 },
  { p: [0.41, RR, AXLE_R], s: RR / RF },
  { p: [-0.41, RR, AXLE_R], s: RR / RF },
];

/* ------------------------------------------------------- own materials -- */
let own: { decal: THREE.Material } | null = null;
const ownMaterials = () =>
  (own ??= {
    // Paper wordmark on the orange body and the dark counterweight
    decal: surfaceMaterial({
      map: wordmarkTexture(BRAND.paper),
      transparent: true,
      roughness: 0.5,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  });

type Key = MaterialKey | 'decal';
const mat = (k: Key) => (k === 'decal' ? ownMaterials().decal : M(k));
const entries = (o: Partial<Record<Key, THREE.BufferGeometry>>) => Object.entries(o) as [Key, THREE.BufferGeometry][];

/* -------------------------------------------------------------- build -- */
function extrudeX(shape: THREE.Shape, width: number, bevel: number) {
  const depth = width - bevel * 2;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: seg(3, 1),
    curveSegments: seg(14, 6),
  });
  // shape x -> model z, extrusion -> model x (centred)
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, 0);
  return g;
}

function bodyShape() {
  const s = new THREE.Shape();
  const rr = RR + 0.06;
  const rf = RF + 0.06;
  s.moveTo(AXLE_R, RR + rr);
  // rear wheel arch (centre on the rear axle), clockwise over to its front
  s.absarc(AXLE_R, RR, rr, Math.PI / 2, 0, true);
  s.lineTo(AXLE_R + rr, 0.17);
  s.lineTo(AXLE_F - rf, 0.17);
  s.lineTo(AXLE_F - rf, RF);
  // front wheel arch, ending where it meets the body front
  const end = Math.acos((0.56 - AXLE_F) / rf);
  s.absarc(AXLE_F, RF, rf, Math.PI, end, true);
  s.lineTo(0.56, 1.0);
  s.quadraticCurveTo(0.56, 1.08, 0.48, 1.08);
  s.lineTo(0.36, 1.08);
  s.lineTo(0.3, 0.74); // into the operator's foot well (above the drive wheels)
  s.lineTo(-0.02, 0.72);
  s.lineTo(-0.08, 0.96); // seat box front
  s.quadraticCurveTo(-0.1, 1.02, -0.18, 1.02);
  s.lineTo(-0.74, 1.02);
  s.closePath();
  return s;
}

function counterweightShape() {
  const s = new THREE.Shape();
  const rr = RR + 0.06;
  s.moveTo(AXLE_R, 1.1);
  s.lineTo(-1.0, 1.1);
  s.quadraticCurveTo(-1.2, 1.1, -1.22, 0.9);
  s.lineTo(-1.22, 0.32);
  s.quadraticCurveTo(-1.21, 0.18, -1.08, 0.17);
  s.lineTo(AXLE_R - rr, 0.17);
  s.lineTo(AXLE_R - rr, RR);
  s.absarc(AXLE_R, RR, rr, Math.PI, Math.PI / 2, true);
  s.closePath();
  return s;
}

/** Fork side profile (z forward, y up): shank, heel and a tapered blade. */
function forkShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.045, 0);
  s.lineTo(0.98, 0);
  s.lineTo(1.03, 0.012);
  s.lineTo(0.86, 0.045);
  s.lineTo(0.05, 0.045);
  s.quadraticCurveTo(0.0, 0.05, 0.0, 0.1);
  s.lineTo(0.0, 0.48);
  s.lineTo(-0.045, 0.48);
  s.closePath();
  return s;
}

type Built = {
  body: [Key, THREE.BufferGeometry][];
  beacon: THREE.BufferGeometry;
  outer: [Key, THREE.BufferGeometry][];
  inner: [Key, THREE.BufferGeometry][];
  carriage: THREE.BufferGeometry;
  forks: THREE.BufferGeometry;
  tyre: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
};
let built: Built | null = null;

function buildForklift(): Built {
  const xs = [-1, 1];
  const b = new GeoBin<Key>();
  /* body and counterweight ------------------------------------------ */
  b.add('brandPaint', extrudeX(bodyShape(), BODY_W, 0.03));
  b.add('steelDark', extrudeX(counterweightShape(), CW_W, 0.05));
  // front fenders over the drive wheels
  for (const sx of xs) {
    b.add(
      'brandPaint',
      new THREE.CylinderGeometry(RF + 0.05, RF + 0.05, 0.22, seg(24, 10), 1, true, Math.PI * 0.02, Math.PI * 0.62),
      [sx * 0.53, RF, AXLE_F],
      [0, 0, Math.PI / 2],
    );
    b.rbox('brandPaint', [0.22, 0.03, 0.2], 0.012, [sx * 0.53, RF + 0.36, AXLE_F - 0.12]);
    // body side step
    b.rbox('steelBare', [0.12, 0.03, 0.34], 0.01, [sx * (BODY_W / 2 + 0.05), 0.36, 0.12]);
    // wordmark on the body side, below the seat
    b.add('decal', new THREE.PlaneGeometry(0.56, 0.07), [sx * (BODY_W / 2 + 0.004), 0.8, -0.4], [0, (sx * Math.PI) / 2, 0]);
    // tilt cylinders: body to mast
    b.bar('steelDark', [sx * 0.36, 0.86, 0.34], [sx * 0.36, 0.98, MAST_Z - 0.02], 0.07, true);
    b.bar('steelBare', [sx * 0.36, 0.98, MAST_Z - 0.2], [sx * 0.36, 1.0, MAST_Z + 0.01], 0.035, true);
    // rear combination lamps on the counterweight
    b.rbox('emberLight', [0.12, 0.07, 0.03], 0.01, [sx * 0.38, 0.98, -1.272]);
  }
  b.add('decal', new THREE.PlaneGeometry(0.7, 0.0875), [0, 0.64, -1.274], [0, Math.PI, 0]);
  // tow pin and counterweight lifting eyes
  b.cyl('steelBare', 0.03, 0.03, 0.14, [0, 0.42, -1.29], undefined, 10);
  // floor mat, dash cowl top, hood seam
  b.box('rubber', [BODY_W - 0.1, 0.012, 0.3], [0, 0.755, 0.14]);
    /* operator: seat, steering, levers --------------------------------- */
  b.rbox('rubber', [0.5, 0.1, 0.46], 0.04, [0, 1.09, -0.36]);
  b.rbox('rubber', [0.5, 0.5, 0.1], 0.045, [0, 1.38, -0.6], [-0.14, 0, 0]);
  b.rbox('steelDark', [0.4, 0.06, 0.36], 0.02, [0, 1.04, -0.36]);
  for (const sx of xs) b.rbox('rubber', [0.07, 0.18, 0.3], 0.03, [sx * 0.27, 1.2, -0.42]);
  b.bar('steelDark', [0, 1.06, 0.42], [0, 1.42, 0.26], 0.06, true);
  b.add('rubber', new THREE.TorusGeometry(0.16, 0.017, 6, seg(24, 12)), [0, 1.44, 0.25], [Math.PI / 2 - 0.5, 0, 0]);
  b.bar('steelDark', [-0.15, 1.44, 0.25], [0.15, 1.44, 0.25], 0.02);
  b.cyl('rubber', 0.022, 0.022, 0.05, [0.12, 1.5, 0.22], undefined, 8);
  for (let i = 0; i < 3; i++) {
    const x = 0.2 + i * 0.055;
    b.bar('steelBare', [x, 1.08, 0.44], [x, 1.28, 0.38], 0.012, true);
    b.cyl('rubber', 0.02, 0.02, 0.05, [x, 1.3, 0.375], undefined, 8);
  }
  /* overhead guard ---------------------------------------------------- */
  const GX = 0.47;
  const GY = 2.12;
  for (const sx of xs) {
    b.bar('steelDark', [sx * GX, 1.04, 0.5], [sx * GX, GY, 0.3], 0.06);
    b.bar('steelDark', [sx * GX, 1.02, -0.86], [sx * GX, GY, -0.8], 0.06);
    b.rbox('steelDark', [0.07, 0.06, 1.2], 0.015, [sx * GX, GY, -0.25]);
    // work lamp on the front pillar
    b.rbox('steelDark', [0.1, 0.08, 0.06], 0.015, [sx * GX, GY - 0.08, 0.36]);
    b.rbox('emberLight', [0.075, 0.055, 0.01], 0.01, [sx * GX, GY - 0.08, 0.39]);
  }
  b.rbox('steelDark', [GX * 2 + 0.06, 0.06, 0.07], 0.015, [0, GY, 0.33]);
  b.rbox('steelDark', [GX * 2 + 0.06, 0.06, 0.07], 0.015, [0, GY, -0.83]);
  for (let i = 0; i < 6; i++) b.box('steelDark', [0.04, 0.03, 1.14], [-0.36 + i * 0.144, GY + 0.01, -0.25]);
  // beacon base
  b.cyl('steelDark', 0.055, 0.06, 0.05, [0, GY + 0.05, -0.74], undefined, 14);
  const body = entries(b.build());

  const beacon = new THREE.CylinderGeometry(0.045, 0.05, 0.09, seg(16, 8));
  const cap = new THREE.SphereGeometry(0.045, seg(16, 8), seg(6, 3), 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 0.045, 0);
  const bb = new GeoBin<'b'>();
  bb.add('b', beacon, [0, GY + 0.12, -0.74]);
  bb.add('b', cap, [0, GY + 0.12, -0.74]);

  /* mast: outer channels (static in the mast group) -------------------- */
  // channels are I-sections facing inward; local origin = mast foot
  const o = new GeoBin<Key>();
  const channel = (bin: GeoBin<Key>, x: number, h: number, y0: number, z: number, wide: number) => {
    const sx = Math.sign(x);
    bin.box('steelDark', [0.016, h, 0.12], [x, y0 + h / 2, z]); // web
    bin.box('steelDark', [wide, h, 0.016], [x - sx * (wide / 2 - 0.008), y0 + h / 2, z + 0.052]); // front flange
    bin.box('steelDark', [wide, h, 0.016], [x - sx * (wide / 2 - 0.008), y0 + h / 2, z - 0.052]); // back flange
  };
  for (const sx of xs) channel(o, sx * 0.39, MAST_H, -0.22, 0, 0.075);
  o.rbox('steelDark', [0.82, 0.08, 0.1], 0.015, [0, MAST_H - 0.26, -0.03]);
  o.rbox('steelDark', [0.82, 0.1, 0.12], 0.015, [0, -0.17, -0.03]);
  o.rbox('steelDark', [0.82, 0.06, 0.05], 0.015, [0, 0.8, -0.07]);
  // lift cylinder barrel behind the mast centre
  o.cyl('steelDark', 0.045, 0.045, 1.2, [0, 0.45, -0.1], undefined, 14);
  // tilt brackets
  for (const sx of xs) o.rbox('steelDark', [0.05, 0.12, 0.12], 0.015, [sx * 0.36, 0.7, -0.08]);
  const outer = entries(o.build());

  /* inner stage ------------------------------------------------------ */
  const n = new GeoBin<Key>();
  for (const sx of xs) channel(n, sx * 0.3, MAST_H - 0.06, -0.16, 0.0, 0.06);
  n.rbox('steelDark', [0.66, 0.08, 0.1], 0.015, [0, MAST_H - 0.26, 0.0]);
  n.rbox('steelDark', [0.66, 0.06, 0.08], 0.015, [0, -0.12, 0.0]);
  // chrome ram, chain sheave crosshead and the chains
  n.cyl('steelBare', 0.026, 0.026, 1.1, [0, MAST_H - 0.85, -0.1], undefined, 12);
  n.rbox('steelBare', [0.28, 0.06, 0.1], 0.02, [0, MAST_H - 0.28, -0.1]);
  for (const sx of xs) {
    n.cyl('steelBare', 0.05, 0.05, 0.03, [sx * 0.1, MAST_H - 0.24, -0.1], [0, 0, Math.PI / 2], 14);
    n.box('steelBare', [0.025, MAST_H - 0.6, 0.012], [sx * 0.1, MAST_H / 2 - 0.0, -0.05]);
  }
  const inner = entries(n.build());

  /* carriage: plates, load backrest, side rollers ---------------------- */
  const c = new GeoBin<'c'>();
  c.rbox('c', [1.0, 0.1, 0.05], 0.012, [0, 0.12, 0.025]);
  c.rbox('c', [1.0, 0.1, 0.05], 0.012, [0, 0.44, 0.025]);
  for (const sx of xs) c.rbox('c', [0.05, 0.42, 0.05], 0.012, [sx * 0.24, 0.28, -0.02]);
  // load backrest
  const BR = 1.0;
  c.rbox('c', [1.0, 0.04, 0.04], 0.01, [0, BR, 0.02]);
  for (let i = 0; i < 7; i++) c.box('c', [0.03, BR - 0.5, 0.02], [-0.45 + i * 0.15, 0.25 + BR / 2, 0.02]);
  c.rbox('c', [1.0, 0.04, 0.04], 0.01, [0, 0.72, 0.02]);
  const carriage = c.build().c!;

  /* forks -------------------------------------------------------------- */
  const f = new GeoBin<'f'>();
  for (const sx of xs) {
    const g = extrudeX(forkShape(), 0.1, 0.008);
    g.translate(sx * 0.3, 0, 0.05);
    f.add('f', g);
    // hook onto the carriage bar
    f.rbox('f', [0.1, 0.06, 0.05], 0.01, [sx * 0.3, 0.44, 0.03]);
  }
  const forks = f.build().f!;

  /* wheels ----------------------------------------------------------- */
  const { tyre, rim } = wheelGeometries(RF, 0.2, 0.52, 0.35);
  const rb = new GeoBin();
  rb.add('r', rim);
  addNuts(rb, 'r', 0.06, 6, 0.08, 0.012);
  return { body, beacon: bb.build().b!, outer, inner, carriage, forks, tyre, rim: rb.build().r! };
}

const getForklift = () => (built ??= buildForklift());

/* --------------------------------------------------------------- pose -- */
const BEACON_OFF = new THREE.Color(BRAND.sodium).multiplyScalar(0.25);
const BEACON_ON = new THREE.Color(BRAND.ember).multiplyScalar(1.3);

/** Apply a pose by part name; safe to call every frame. */
export function poseForklift(root: THREE.Object3D | null, s: ForkliftPose) {
  if (!root) return;
  if (s.lift !== undefined) {
    const h = FORK_MIN + THREE.MathUtils.clamp(s.lift, 0, 1) * (FORK_MAX - FORK_MIN);
    const car = root.getObjectByName('carriage');
    const inn = root.getObjectByName('mastInner');
    // carriage height is measured from the ground; the mast foot sits at MAST_Y
    if (car) car.position.y = h - MAST_Y;
    // free lift first, then the inner stage telescopes up
    if (inn) inn.position.y = Math.max(0, h - 0.82);
  }
  if (s.tilt !== undefined) {
    const m = root.getObjectByName('mast');
    if (m) m.rotation.x = -THREE.MathUtils.clamp(s.tilt, -1, 1) * 0.09;
  }
  if (s.wheelSpin !== undefined) {
    root.getObjectByName('wheels')?.children.forEach((c) => {
      if (c.name.startsWith('wheel')) c.rotation.x = s.wheelSpin! * (c.scale.y < 1 ? RF / RR : 1);
    });
  }
  if (s.beacon !== undefined) {
    const m = (root.getObjectByName('beacon') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined;
    if (m?.color) m.color.copy(BEACON_OFF).lerp(BEACON_ON, THREE.MathUtils.clamp(s.beacon, 0, 1));
  }
}

/* ---------------------------------------------------------- component -- */
const CAST = new Set<Key>(['brandPaint', 'steelDark']);

const BuiltForklift = forwardRef<THREE.Group, ForkliftProps>(function BuiltForklift({ lift = 0, tilt = 0, wheelSpin = 0, beacon = 1, load, ...rest }, ref) {
  const F = getForklift();
  const root = useRef<THREE.Group>(null!);
  const tyres = useRef<THREE.InstancedMesh>(null!);
  const rims = useRef<THREE.InstancedMesh>(null!);
  const pivots = useRef<THREE.Group[]>([]);
  useImperativeHandle(ref, () => root.current, []);
  const beaconMat = useMemo(() => (M('sodiumLight') as THREE.MeshBasicMaterial).clone(), []);
  useLayoutEffect(() => () => beaconMat.dispose(), [beaconMat]);
  const sync = () => {
    if (!tyres.current || !rims.current) return;
    syncInstances(tyres.current, pivots.current);
    syncInstances(rims.current, pivots.current);
  };
  useLayoutEffect(() => {
    poseForklift(root.current, { lift, tilt, wheelSpin, beacon });
    sync();
  }, [lift, tilt, wheelSpin, beacon]);
  useFrame(sync);
  const sh = HIGH;
  return (
    <group ref={root} {...rest}>
      <group position-z={SHIFT}>
        {F.body.map(([k, g]) => (
          <mesh key={k} geometry={g} material={mat(k)} castShadow={sh && CAST.has(k)} receiveShadow={sh && k === 'brandPaint'} />
        ))}
        <mesh name="beacon" geometry={F.beacon} material={beaconMat} />
        <group name="mast" position={[0, MAST_Y, MAST_Z]}>
          {F.outer.map(([k, g]) => (
            <mesh key={k} geometry={g} material={mat(k)} castShadow={sh} />
          ))}
          <group name="mastInner" position-z={0.0}>
            {F.inner.map(([k, g]) => (
              <mesh key={k} geometry={g} material={mat(k)} castShadow={sh && k === 'steelDark'} />
            ))}
          </group>
          <group name="carriage" position-z={CARRIAGE_Z}>
            <mesh geometry={F.carriage} material={M('steelDark')} castShadow={sh} />
            <group name="forks">
              <mesh geometry={F.forks} material={M('steelDark')} castShadow={sh} />
              {load && <group position={[0, -0.05, 0.05]}>{load}</group>}
            </group>
          </group>
        </group>
        <group name="wheels">
          {WHEELS.map((w, i) => (
            <group
              key={i}
              name={`wheel${i}`}
              position={w.p}
              rotation-y={w.p[0] < 0 ? Math.PI : 0}
              scale={w.s}
              ref={(g) => {
                if (g) pivots.current[i] = g;
              }}
            />
          ))}
          <instancedMesh ref={tyres} args={[F.tyre, M('rubber'), WHEELS.length]} castShadow={sh} frustumCulled={false} />
          <instancedMesh ref={rims} args={[F.rim, M('steelBare'), WHEELS.length]} frustumCulled={false} />
        </group>
      </group>
    </group>
  );
});

export const Forklift = forwardRef<THREE.Group, ForkliftProps>(function Forklift(props, ref) {
  const glb = useAssetModel('forklift');
  if (glb) {
    const { lift: _l, tilt: _t, wheelSpin: _w, beacon: _b, load: _ld, ...rest } = props;
    return <primitive ref={ref} object={glb} {...rest} />;
  }
  return <BuiltForklift ref={ref} {...props} />;
});
