/**
 * PrempanTruck: PREMPAN-branded Indian medium-duty box truck (1109 class):
 * navy tilt cab, white container body with the Sodium stripe and the
 * wordmark on both sides and across the rear doors, six wheels.
 *
 * Origin: ground, centre of the footprint. Front faces +Z. About
 * 2.4 x 3.2 x 7.2 m (ASSETS.truck).
 *
 * Named parts (scenes may animate them per frame through getObjectByName,
 * or call poseTruck(root, {...}) without re-rendering):
 *   doorL, doorR   hinged rear doors (rotation.y, see poseTruck)
 *   wheels         group of six pivots wheel0..wheel5 (rotation.x = spin)
 *   tailLights     tail lamp lenses; its material is per truck
 *
 * Draw calls: 18 (static body 9 materials, tyres + rims instanced 2,
 * tail lights 1, each door 3).
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAssetModel } from '../core/useAssetModel';
import { M, type MaterialKey } from '../core/materials';
import { wordmarkTexture } from '../core/textures';
import { BRAND } from '../core/palette';
import { GeoBin, HIGH, seg, surfaceMaterial, syncInstances, wheelGeometries, addNuts, type V3 } from './machineParts';

export type TruckPose = {
  /** 0 closed .. 1 fully open (about 265 degrees, folded against the sides). */
  doors?: number;
  /** Wheel rotation in radians; positive rolls forward (+Z). */
  wheelSpin?: number;
  /** Tail lamp brightness 0..1. */
  lights?: number;
};

export type PrempanTruckProps = JSX.IntrinsicElements['group'] & TruckPose;

/* ---------------------------------------------------------------- sizes -- */
const W = 2.4; // container width
const Z0 = -3.55; // container rear face
const Z1 = 1.36; // container front face
const L = Z1 - Z0;
const FLOOR = 1.12; // container floor
const TOP = 3.2;
const H = TOP - FLOOR;
const CW = 2.24; // cab width
const CAB_Z = 1.5; // cab back face
const R = 0.47; // wheel radius
const TW = 0.25; // tyre width
const AXLE_F = 2.56;
const AXLE_R = -1.35;
const WHEELS: V3[] = [
  [1.0, R, AXLE_F],
  [-1.0, R, AXLE_F],
  [1.04, R, AXLE_R],
  [-1.04, R, AXLE_R],
  [0.765, R, AXLE_R],
  [-0.765, R, AXLE_R],
];
/** Door hinge axes: just outside the side walls, behind the rear frame. */
const HINGE_X = 1.255;
const HINGE_Z = Z0 - 0.065;
const DOOR_MAX = Math.PI * 1.47;

/* ------------------------------------------------------- own materials -- */
// Surfaces the shared library has no entry for. Created once per page.
let own: { decal: THREE.Material; lens: THREE.Material } | null = null;
function ownMaterials() {
  if (own) return own;
  own = {
    // Night wordmark printed on the white body (vinyl decal)
    decal: surfaceMaterial({
      map: wordmarkTexture(BRAND.night),
      transparent: true,
      roughness: 0.4,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    // clear headlamp lens over a bright reflector
    lens: new THREE.MeshBasicMaterial({ color: '#fff1dc', toneMapped: false }),
  };
  return own;
}

type Key = MaterialKey | 'decal' | 'lens';
const mat = (k: Key) => (k === 'decal' || k === 'lens' ? ownMaterials()[k] : M(k));

/* -------------------------------------------------------------- build -- */
type Built = {
  body: [Key, THREE.BufferGeometry][];
  tail: THREE.BufferGeometry;
  door: { L: [Key, THREE.BufferGeometry][]; R: [Key, THREE.BufferGeometry][] };
  tyre: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
};
let built: Built | null = null;

const entries = (o: Partial<Record<Key, THREE.BufferGeometry>>) => Object.entries(o) as [Key, THREE.BufferGeometry][];

/** Plane with its U range remapped (for splitting the wordmark across doors). */
function decalPlane(w: number, h: number, u0 = 0, u1 = 1) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
  return g;
}

function buildCabShell() {
  // side profile (z from the cab's back face, y up), extruded across the width
  const s = new THREE.Shape();
  s.moveTo(0, 1.04);
  s.lineTo(1.86, 1.04);
  s.lineTo(1.9, 1.9);
  s.lineTo(1.66, 2.74);
  s.quadraticCurveTo(1.6, 2.84, 1.46, 2.85);
  s.lineTo(0.08, 2.85);
  s.quadraticCurveTo(0, 2.85, 0, 2.77);
  s.lineTo(0, 1.04);
  const bev = 0.05;
  const depth = CW - bev * 2;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: seg(4, 1),
    curveSegments: seg(8, 3),
  });
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, CAB_Z);
  return g;
}

function buildTruck(): Built {
  const b = new GeoBin<Key>();
  const xs = [-1, 1];
  // The body has no separate rubber draw call: gaskets, flaps and the cab
  // interior use steelDark, which reads the same at this size.

  /* cab ------------------------------------------------------------- */
  b.add('truckCab', buildCabShell());
  const CF = CAB_Z + 1.9 + 0.05; // cab front face (with bevel)
  // windscreen on the raked face
  const rake = Math.atan2(0.24, 0.84);
  const wsY = 2.33;
  const wsZ = CAB_Z + 1.78 + 0.065;
  b.add('glass', new THREE.PlaneGeometry(CW - 0.34, 0.74), [0, wsY, wsZ], [-rake, 0, 0]);
  // rubber surround of the windscreen
  b.add('steelDark', new THREE.PlaneGeometry(CW - 0.22, 0.84), [0, wsY, wsZ - 0.006], [-rake, 0, 0]);
  // wipers
  for (const x of [-0.45, 0.32]) b.bar('steelDark', [x, 1.98, CF + 0.01], [x + 0.42, 2.38, CF - 0.1], 0.018);
  // side windows (door glass + quarter light)
  for (const sx of xs) {
    const sh = new THREE.Shape();
    const pts: [number, number][] = [
      [0.96, 1.97],
      [1.83, 1.97],
      [1.62, 2.7],
      [0.96, 2.7],
    ];
    pts.forEach(([z, y], i) => (i ? sh.lineTo(sx * -z, y) : sh.moveTo(sx * -z, y)));
    const g = new THREE.ShapeGeometry(sh);
    g.rotateY((sx * Math.PI) / 2);
    g.translate(sx * (CW / 2 + 0.004), 0, CAB_Z);
    b.add('glass', g);
    // rear quarter window
    b.add('glass', new THREE.PlaneGeometry(0.5, 0.5), [sx * (CW / 2 + 0.004), 2.42, CAB_Z + 0.45], [0, (sx * Math.PI) / 2, 0]);
    // door shut line + handle
    b.box('steelDark', [0.006, 1.55, 0.012], [sx * (CW / 2 + 0.003), 1.82, CAB_Z + 0.9]);
    b.box('steelDark', [0.006, 0.012, 0.9], [sx * (CW / 2 + 0.003), 1.06 + 0.02, CAB_Z + 1.36]);
    b.rbox('steelBare', [0.03, 0.04, 0.2], 0.012, [sx * (CW / 2 + 0.02), 1.82, CAB_Z + 1.0]);
    // brand stripe wrapping the cab under the windows
    b.box('brandPaint', [0.008, 0.08, 1.92], [sx * (CW / 2 + 0.004), 1.9, CAB_Z + 0.96]);
    // mirrors: arm + head + lower kerb mirror
    const mx = sx * 1.4;
    b.bar('steelDark', [sx * (CW / 2), 2.62, CAB_Z + 1.62], [mx, 2.6, CAB_Z + 1.66], 0.03, true);
    b.bar('steelDark', [sx * (CW / 2), 1.98, CAB_Z + 1.72], [mx, 2.1, CAB_Z + 1.68], 0.03, true);
    b.rbox('steelDark', [0.07, 0.42, 0.2], 0.025, [mx, 2.36, CAB_Z + 1.66]);
    b.add('glass', new THREE.PlaneGeometry(0.16, 0.36), [mx, 2.36, CAB_Z + 1.66 - 0.104], [0, Math.PI, 0]);
    // steps under the door, behind the front wheel
    b.box('steelDark', [0.06, 0.62, 0.5], [sx * (CW / 2 - 0.05), 0.72, CAB_Z + 0.36]);
    b.rbox('steelBare', [0.24, 0.035, 0.46], 0.01, [sx * (CW / 2 - 0.12), 0.48, CAB_Z + 0.36]);
    b.rbox('steelBare', [0.24, 0.035, 0.46], 0.01, [sx * (CW / 2 - 0.12), 0.8, CAB_Z + 0.36]);
    // front mudguard arch over the wheel
    b.add(
      'steelDark',
      new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.34, seg(24, 10), 1, true, Math.PI * 0.08, Math.PI * 0.82),
      [sx * 1.0, R, AXLE_F],
      [0, 0, Math.PI / 2],
    );
    // headlamp: housing, lens; indicator
    b.rbox('steelDark', [0.44, 0.24, 0.06], 0.03, [sx * 0.82, 1.24, CF + 0.005]);
    b.rbox('lens', [0.36, 0.16, 0.03], 0.02, [sx * 0.85, 1.24, CF + 0.03]);
    b.rbox('emberLight', [0.1, 0.12, 0.03], 0.015, [sx * 0.58, 1.24, CF + 0.03]);
    b.rbox('emberLight', [0.02, 0.06, 0.12], 0.008, [sx * (CW / 2 + 0.04), 1.24, CF - 0.12]);
  }
  // grille with chrome slats and a brand bar
  b.rbox('steelDark', [1.12, 0.5, 0.06], 0.03, [0, 1.52, CF + 0.005]);
  for (let i = 0; i < 4; i++) b.rbox('steelBare', [1.02, 0.035, 0.03], 0.012, [0, 1.36 + i * 0.105, CF + 0.035]);
  b.box('brandPaint', [CW - 0.06, 0.05, 0.012], [0, 1.88, CF - 0.006]);
  // bumper and lower valance
  b.rbox('steelDark', [CW + 0.1, 0.3, 0.2], 0.05, [0, 0.9, CF + 0.06]);
  b.rbox('steelBare', [0.5, 0.06, 0.02], 0.01, [0, 0.9, CF + 0.165]);
  for (const sx of xs) b.rbox('lens', [0.18, 0.08, 0.02], 0.012, [sx * 0.88, 0.9, CF + 0.165]);
  // roof marker lamps and sun visor
  for (const x of [-0.3, 0, 0.3]) b.rbox('emberLight', [0.12, 0.05, 0.05], 0.015, [x, 2.88, CAB_Z + 1.38]);
  b.rbox('truckCab', [CW - 0.08, 0.05, 0.22], 0.02, [0, 2.8, CAB_Z + 1.72], [0.12, 0, 0]);
  // cab interior seen through the glass
  b.box('steelDark', [CW - 0.2, 0.34, 0.5], [0, 1.82, CAB_Z + 1.55]);
  for (const sx of xs) {
    b.rbox('steelDark', [0.5, 0.7, 0.16], 0.05, [sx * 0.55, 2.2, CAB_Z + 0.42]);
    b.rbox('steelDark', [0.5, 0.14, 0.5], 0.05, [sx * 0.55, 1.78, CAB_Z + 0.68]);
  }
  b.add('steelDark', new THREE.TorusGeometry(0.2, 0.022, 6, seg(20, 10)), [-0.55, 2.08, CAB_Z + 1.25], [-0.9, 0, 0]);

  /* chassis and running gear ---------------------------------------- */
  for (const sx of xs) {
    b.box('steelDark', [0.08, 0.24, 6.9], [sx * 0.46, 0.84, -0.05]);
    // body sub-frame long members
    b.box('steelDark', [0.12, 0.1, L - 0.1], [sx * 0.52, FLOOR - 0.06, (Z0 + Z1) / 2]);
    // side under-run guard rails (between axles)
    for (const y of [0.5, 0.82]) b.rbox('steelBare', [0.04, 0.09, 2.1], 0.015, [sx * 1.15, y, 0.3]);
    for (const z of [-0.7, 0.3, 1.3]) b.box('steelDark', [0.4, 0.06, 0.06], [sx * 0.95, 0.82, z]);
    // rear mud flaps and the rear wheel splash plates
    b.box('steelDark', [0.5, 0.55, 0.02], [sx * 0.9, 0.42, AXLE_R - 0.6]);
    b.box('steelDark', [0.42, 0.5, 0.02], [sx * 1.0, 0.45, AXLE_F - 0.62]);
    b.box('steelDark', [0.62, 0.04, 1.3], [sx * 0.9, FLOOR - 0.13, AXLE_R]);
  }
  // cross-bearers under the floor
  for (let z = Z0 + 0.25; z < Z1; z += 0.45) b.box('steelDark', [W - 0.12, 0.07, 0.06], [0, FLOOR - 0.04, z]);
  for (const z of [-3.2, -1.9, -0.6, 0.6, 1.9, 3.0]) b.box('steelDark', [0.9, 0.12, 0.08], [0, 0.84, z]);
  // axles
  b.cyl('steelDark', 0.07, 0.07, 1.8, [0, R, AXLE_F], [0, 0, Math.PI / 2], 10);
  b.cyl('steelDark', 0.1, 0.1, 1.9, [0, R, AXLE_R], [0, 0, Math.PI / 2], 10);
  b.rbox('steelDark', [0.36, 0.34, 0.34], 0.08, [0, R, AXLE_R]);
  // fuel tank (left) with straps, battery box (right), exhaust
  b.rbox('steelBare', [0.46, 0.5, 1.0], 0.1, [-0.84, 0.66, 0.95]);
  for (const z of [0.65, 1.25]) b.rbox('steelDark', [0.5, 0.54, 0.05], 0.1, [-0.84, 0.66, z]);
  b.cyl('steelDark', 0.06, 0.06, 0.08, [-1.1, 0.8, 0.95], [0, 0, Math.PI / 2], 10);
  b.rbox('steelDark', [0.42, 0.4, 0.6], 0.03, [0.86, 0.7, 1.05]);
  b.cyl('steelBare', 0.05, 0.05, 1.3, [0.7, 0.62, -0.3], [Math.PI / 2, 0, 0], 10);

  /* container -------------------------------------------------------- */
  const zc = (Z0 + Z1) / 2;
  for (const sx of xs) {
    b.box('truckBody', [0.035, H - 0.1, L - 0.02], [sx * (W / 2 - 0.0175), FLOOR + H / 2, zc]);
    // aluminium top and bottom rails, front corner posts
    b.rbox('steelBare', [0.07, 0.09, L + 0.02], 0.02, [sx * (W / 2 - 0.02), TOP - 0.045, zc]);
    b.rbox('steelBare', [0.08, 0.16, L + 0.02], 0.02, [sx * (W / 2 - 0.02), FLOOR + 0.06, zc]);
    b.rbox('steelBare', [0.08, H, 0.08], 0.02, [sx * (W / 2 - 0.025), FLOOR + H / 2, Z1 - 0.025]);
    // Sodium brand stripe, slightly proud of the panel
    b.box('brandPaint', [0.006, 0.17, L - 0.14], [sx * (W / 2 + 0.008), FLOOR + 0.3, zc]);
    b.box('brandPaint', [0.006, 0.035, L - 0.14], [sx * (W / 2 + 0.008), FLOOR + 0.43, zc]);
    // wordmark on both sides
    b.add('decal', new THREE.PlaneGeometry(3.4, 0.425), [sx * (W / 2 + 0.012), FLOOR + 1.12, zc + 0.1], [0, (sx * Math.PI) / 2, 0]);
    // side marker lamps on the lower rail, clearance lamps on the top corners
    for (const z of [Z0 + 0.4, zc, Z1 - 0.4]) b.rbox('emberLight', [0.02, 0.05, 0.12], 0.01, [sx * (W / 2 + 0.025), FLOOR + 0.06, z]);
    b.rbox('emberLight', [0.06, 0.05, 0.1], 0.015, [sx * (W / 2 - 0.08), TOP + 0.02, Z1 - 0.1]);
  }
  b.box('truckBody', [W - 0.06, 0.035, L - 0.02], [0, TOP - 0.02, zc]);
  b.box('truckBody', [W - 0.06, H - 0.1, 0.035], [0, FLOOR + H / 2, Z1 - 0.02]);
  b.rbox('steelBare', [W - 0.02, 0.07, 0.07], 0.02, [0, TOP - 0.04, Z1 - 0.03]);
  // floor deck edge
  b.box('steelDark', [W - 0.02, 0.08, L], [0, FLOOR + 0.0, zc]);
  // dark interior, seen when the doors open
  const inner = (w: number, h: number, p: V3, r: V3) => b.add('steelDark', new THREE.PlaneGeometry(w, h), p, r);
  inner(L - 0.1, H - 0.1, [-(W / 2 - 0.04), FLOOR + H / 2, zc], [0, Math.PI / 2, 0]);
  inner(L - 0.1, H - 0.1, [W / 2 - 0.04, FLOOR + H / 2, zc], [0, -Math.PI / 2, 0]);
  inner(W - 0.08, L - 0.1, [0, TOP - 0.045, zc], [Math.PI / 2, 0, 0]);
  inner(W - 0.08, L - 0.1, [0, FLOOR + 0.045, zc], [-Math.PI / 2, 0, 0]);
  inner(W - 0.08, H - 0.1, [0, FLOOR + H / 2, Z1 - 0.045], [0, Math.PI, 0]);
  // rear portal frame: posts, header, sill, hinge knuckles
  for (const sx of xs) {
    b.rbox('steelBare', [0.11, H + 0.02, 0.12], 0.02, [sx * (W / 2 - 0.055), FLOOR + H / 2, Z0 + 0.02]);
    for (const y of [FLOOR + 0.3, FLOOR + 0.98, FLOOR + 1.66]) b.cyl('steelBare', 0.025, 0.025, 0.12, [sx * HINGE_X, y, HINGE_Z], undefined, 8);
  }
  b.rbox('steelBare', [W, 0.15, 0.13], 0.02, [0, TOP - 0.075, Z0 + 0.02]);
  b.rbox('steelBare', [W, 0.12, 0.14], 0.02, [0, FLOOR + 0.02, Z0 + 0.02]);
  // rear under-run guard in brand paint, its brackets, lamp housings
  b.rbox('brandPaint', [2.1, 0.13, 0.12], 0.03, [0, 0.52, Z0 - 0.12]);
  for (const sx of xs) {
    b.box('steelDark', [0.08, 0.46, 0.08], [sx * 0.46, 0.76, Z0 - 0.1]);
    b.rbox('steelDark', [0.42, 0.18, 0.1], 0.03, [sx * 0.86, 0.96, Z0 - 0.06]);
    b.box('steelDark', [0.06, 0.12, 0.5], [sx * 0.86, 0.96, Z0 + 0.2]);
  }
  const body = entries(b.build());

  /* tail lamps (own mesh, brightness animated) ----------------------- */
  const t = new GeoBin<'t'>();
  for (const sx of xs) {
    t.rbox('t', [0.17, 0.12, 0.04], 0.02, [sx * 0.95, 0.96, Z0 - 0.12]);
    t.rbox('t', [0.17, 0.12, 0.04], 0.02, [sx * 0.76, 0.96, Z0 - 0.12]);
    // red clearance lamps on the rear top corners
    t.rbox('t', [0.1, 0.05, 0.05], 0.015, [sx * (W / 2 - 0.12), TOP - 0.075, Z0 - 0.07]);
  }
  const tail = t.build().t!;

  /* rear doors, built in place then moved to their hinge frame -------- */
  const door = (sx: -1 | 1) => {
    const d = new GeoBin<Key>();
    const dw = HINGE_X - 0.06;
    const cx = sx * (dw / 2 + 0.005);
    const dz = HINGE_Z;
    const dy0 = FLOOR + 0.05;
    const dh = H - 0.14;
    d.rbox('truckBody', [dw - 0.01, dh, 0.05], 0.018, [cx, dy0 + dh / 2, dz]);
    // pressed horizontal ribs
    for (const y of [0.45, 1.05]) d.rbox('truckBody', [dw - 0.12, 0.05, 0.02], 0.008, [cx, dy0 + y, dz - 0.03]);
    // two lock rods with guides, cams and a handle
    for (const rx of [0.08, 0.98]) {
      const x = sx * rx;
      d.cyl('steelBare', 0.016, 0.016, dh + 0.06, [x, dy0 + dh / 2, dz - 0.05], undefined, 8);
      for (const y of [0.12, dh / 2, dh - 0.12]) d.rbox('steelBare', [0.07, 0.05, 0.04], 0.01, [x, dy0 + y, dz - 0.04]);
      d.rbox('steelBare', [0.06, 0.1, 0.05], 0.015, [x, dy0 - 0.05, dz - 0.04]);
      d.rbox('steelBare', [0.06, 0.1, 0.05], 0.015, [x, dy0 + dh + 0.05, dz - 0.04]);
      d.bar('steelBare', [x, dy0 + 0.6, dz - 0.05], [x + sx * 0.28, dy0 + 0.6, dz - 0.08], 0.025, true);
    }
    // hinge straps on the outer edge
    for (const y of [0.25, 0.93, 1.61]) d.rbox('steelBare', [0.22, 0.06, 0.02], 0.008, [sx * (HINGE_X - 0.13), FLOOR + y + 0.05, dz - 0.035]);
    // half the wordmark each: from behind, +X is on the left, so it holds the start of the word
    const half = 0.95;
    d.add('decal', decalPlane(half, 0.24, sx > 0 ? 0 : 0.5, sx > 0 ? 0.5 : 1), [sx * (half / 2), FLOOR + 1.45, dz - 0.027], [0, Math.PI, 0]);
    // into the hinge frame
    const out = d.build();
    for (const g of Object.values(out)) g!.translate(-sx * HINGE_X, 0, -HINGE_Z);
    for (const g of Object.values(out)) g!.computeBoundingSphere();
    return entries(out);
  };

  /* wheel: instanced tyre + rim (nuts merged into the rim) ------------ */
  const { tyre, rim } = wheelGeometries(R, TW, 0.56, 0.5);
  const rb = new GeoBin<'r'>();
  rb.add('r', rim);
  addNuts(rb as unknown as GeoBin, 'r', 0.11, 8, TW * 0.42, 0.016);
  return { body, tail, door: { L: door(-1), R: door(1) }, tyre, rim: rb.build().r! };
}

function getTruck() {
  return (built ??= buildTruck());
}

/* --------------------------------------------------------------- pose -- */
/** Apply a pose by part name; safe to call every frame. */
export function poseTruck(root: THREE.Object3D | null, s: TruckPose) {
  if (!root) return;
  if (s.doors !== undefined) {
    const a = THREE.MathUtils.clamp(s.doors, 0, 1) * DOOR_MAX;
    const l = root.getObjectByName('doorL');
    const r = root.getObjectByName('doorR');
    if (l) l.rotation.y = a;
    if (r) r.rotation.y = -a;
  }
  if (s.wheelSpin !== undefined) {
    const w = root.getObjectByName('wheels');
    w?.children.forEach((c) => {
      if (c.name.startsWith('wheel')) c.rotation.x = s.wheelSpin!;
    });
  }
  if (s.lights !== undefined) {
    const m = (root.getObjectByName('tailLights') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined;
    if (m?.color) m.color.copy(TAIL_OFF).lerp(TAIL_ON, THREE.MathUtils.clamp(s.lights, 0, 1));
  }
}
const TAIL_OFF = new THREE.Color('#3a0904');
const TAIL_ON = new THREE.Color('#ff3b1f').multiplyScalar(1.25);

/* ---------------------------------------------------------- component -- */
const CAST = new Set<Key>(['truckCab', 'truckBody', 'steelDark', 'brandPaint']);

const BuiltTruck = forwardRef<THREE.Group, PrempanTruckProps>(function BuiltTruck({ doors = 0, wheelSpin = 0, lights = 0.35, ...rest }, ref) {
  const T = getTruck();
  const root = useRef<THREE.Group>(null!);
  const tyres = useRef<THREE.InstancedMesh>(null!);
  const rims = useRef<THREE.InstancedMesh>(null!);
  const pivots = useRef<THREE.Group[]>([]);
  useImperativeHandle(ref, () => root.current, []);
  // one tail lamp material per truck so brightness is independent
  const tailMat = useMemo(() => (M('tailLight') as THREE.MeshBasicMaterial).clone(), []);
  useLayoutEffect(() => () => tailMat.dispose(), [tailMat]);

  const sync = () => {
    if (!tyres.current || !rims.current) return;
    syncInstances(tyres.current, pivots.current);
    syncInstances(rims.current, pivots.current);
  };
  useLayoutEffect(() => {
    poseTruck(root.current, { doors, wheelSpin, lights });
    sync();
  }, [doors, wheelSpin, lights]);
  useFrame(sync);

  const shadow = HIGH;
  return (
    <group ref={root} {...rest}>
      {T.body.map(([k, g]) => (
        <mesh key={k} geometry={g} material={mat(k)} castShadow={shadow && CAST.has(k)} receiveShadow={shadow && (k === 'truckBody' || k === 'truckCab')} />
      ))}
      <mesh name="tailLights" geometry={T.tail} material={tailMat} />
      <group name="doorL" position={[-HINGE_X, 0, HINGE_Z]}>
        {T.door.L.map(([k, g]) => (
          <mesh key={k} geometry={g} material={mat(k)} castShadow={shadow && k === 'truckBody'} />
        ))}
      </group>
      <group name="doorR" position={[HINGE_X, 0, HINGE_Z]}>
        {T.door.R.map(([k, g]) => (
          <mesh key={k} geometry={g} material={mat(k)} castShadow={shadow && k === 'truckBody'} />
        ))}
      </group>
      <group name="wheels">
        {WHEELS.map((p, i) => (
          <group
            key={i}
            name={`wheel${i}`}
            position={p}
            rotation-y={p[0] < 0 ? Math.PI : 0}
            ref={(g) => {
              if (g) pivots.current[i] = g;
            }}
          />
        ))}
        <instancedMesh ref={tyres} args={[T.tyre, M('rubber'), WHEELS.length]} castShadow={shadow} frustumCulled={false} />
        <instancedMesh ref={rims} args={[T.rim, M('steelBare'), WHEELS.length]} frustumCulled={false} />
      </group>
    </group>
  );
});

export const PrempanTruck = forwardRef<THREE.Group, PrempanTruckProps>(function PrempanTruck(props, ref) {
  const glb = useAssetModel('truck');
  if (glb) {
    const { doors: _d, wheelSpin: _w, lights: _l, ...rest } = props;
    return <primitive ref={ref} object={glb} {...rest} />;
  }
  return <BuiltTruck ref={ref} {...props} />;
});
