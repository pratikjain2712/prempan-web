/**
 * Packing station: a minimal in-line packing bench. Charcoal mat worktop at
 * conveyor height (so a carton slides straight on and off a Conveyor),
 * painted steel frame with a lower shelf of flat carton blanks, a rear frame
 * carrying a roll of kraft void-fill paper and an LED work light, a small
 * label printer and a hand tape dispenser loaded with PREMPAN tape.
 *
 * Origin: floor, centre of the worktop. Long side along x, operator side +z.
 * About 1.3 x 1.95 x 0.85 m (ASSETS.packingStation).
 * Draw calls: 5 (steel frame, solids, light/LED, tape gun body, tape roll).
 *
 * Named parts:
 *   frame, solids   static steel and non-metal parts
 *   lights          work light diffuser and printer LED (emissive)
 *   tapeGun         the hand dispenser (group); its origin is the tape
 *                   roller's contact point, local +x is the direction of
 *                   travel and +y points away from the surface being taped.
 *                   It rests on the worktop; scenes move it by name.
 * Per frame: posePackingStation(group, { light, printing }).
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from '../core/materials';
import { BRAND } from '../core/palette';
import { useAssetModel } from '../core/useAssetModel';
import { CONVEYOR } from './Conveyor';
import { GeoBin, HIGH, surfaceMaterial, type V3 } from './machineParts';

export const PACKING = {
  /** Worktop surface height, equal to the conveyor's roller tops. */
  top: CONVEYOR.top,
  w: 1.3,
  d: 0.85,
  /** Where the tape gun rests (worktop space, origin = station origin). */
  gunRest: [-0.46, CONVEYOR.top, 0.27] as V3,
} as const;

const TOP = PACKING.top;
const HW = PACKING.w / 2;
const HD = PACKING.d / 2;
const LEG = 0.04;

/** Vertex colours so several non-metal parts share one material. */
function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

function buildGeometry() {
  const steel = new GeoBin<'s'>();
  const solid: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  const S = (g: THREE.BufferGeometry, hex: string, p: V3, r: V3 = [0, 0, 0]) => {
    const b = new GeoBin<'x'>().add('x', g, p, r).build().x!;
    solid.push(paint(b, hex));
  };
  const L = (g: THREE.BufferGeometry, hex: string, p: V3, r: V3 = [0, 0, 0]) => {
    const b = new GeoBin<'x'>().add('x', g, p, r).build().x!;
    lit.push(paint(b, hex));
  };
  const rb = (w: number, h: number, d: number, r = 0.004) => {
    const rr = Math.min(r, Math.min(w, h, d) / 2 - 1e-4);
    return new RoundedBoxGeometry(w, h, d, HIGH ? 2 : 1, Math.max(1e-4, rr));
  };

  // --- steel frame
  const legH = TOP - 0.03;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      steel.rbox('s', [LEG, legH, LEG], 0.004, [sx * (HW - 0.06), legH / 2, sz * (HD - 0.06)]);
      steel.cyl('s', 0.022, 0.026, 0.012, [sx * (HW - 0.06), 0.006, sz * (HD - 0.06)], undefined, HIGH ? 14 : 8);
    }
  // aprons under the worktop and the lower shelf frame
  for (const y of [legH - 0.04, 0.19]) {
    for (const sz of [-1, 1]) steel.rbox('s', [PACKING.w - 0.12, 0.04, 0.025], 0.003, [0, y, sz * (HD - 0.06)]);
    for (const sx of [-1, 1]) steel.rbox('s', [0.025, 0.04, PACKING.d - 0.12], 0.003, [sx * (HW - 0.06), y, 0]);
  }
  steel.box('s', [PACKING.w - 0.14, 0.012, PACKING.d - 0.14], [0, 0.216, 0]);
  // rear frame: two posts, a top rail, paper-roll arms with an axle
  const postZ = -HD + 0.05;
  const postTop = 1.92;
  for (const sx of [-1, 1]) {
    steel.rbox('s', [0.035, postTop - TOP, 0.035], 0.004, [sx * (HW - 0.08), (TOP + postTop) / 2, postZ]);
  }
  steel.rbox('s', [PACKING.w - 0.12, 0.04, 0.04], 0.004, [0, postTop, postZ]);
  // paper-roll holder at the left end, out of the way of the work area
  const RX = -0.36;
  const RY = 1.34;
  for (const ax of [RX - 0.24, RX + 0.24]) steel.rbox('s', [0.022, 0.022, 0.15], 0.003, [ax, RY, postZ + 0.075]);
  steel.cyl('s', 0.009, 0.009, 0.52, [RX, RY, postZ + 0.13], [0, 0, Math.PI / 2], 10);
  // work light housing hanging under the top rail
  steel.rbox('s', [0.9, 0.035, 0.09], 0.008, [0, postTop - 0.06, postZ + 0.1]);
  for (const sx of [-0.38, 0.38]) steel.cyl('s', 0.004, 0.004, 0.04, [sx, postTop - 0.025, postZ + 0.1], undefined, 6);
  // label printer (dark painted housing)
  const pr: V3 = [0.42, TOP, -0.2];
  steel.rbox('s', [0.2, 0.15, 0.25], 0.014, [pr[0], pr[1] + 0.075, pr[2]]);
  steel.rbox('s', [0.18, 0.035, 0.2], 0.01, [pr[0], pr[1] + 0.165, pr[2] - 0.01]);

  // --- non-metal parts (one material, vertex colours)
  // worktop: charcoal anti-static mat over a board, thin Sodium edge band at the operator side
  S(rb(PACKING.w, 0.026, PACKING.d, 0.004), '#2d3138', [0, TOP - 0.013, 0]);
  S(rb(PACKING.w - 0.004, 0.008, 0.006, 0.002), BRAND.sodium, [0, TOP - 0.011, HD + 0.001]);
  // printer front panel, paper exit with a label curling out
  S(rb(0.006, 0.09, 0.15, 0.002), '#1b2027', [pr[0] - 0.102, pr[1] + 0.085, pr[2] + 0.01]);
  S(new THREE.BoxGeometry(0.04, 0.0015, 0.1), '#efece4', [pr[0] - 0.12, pr[1] + 0.12, pr[2] + 0.01], [0, 0, -0.35]);
  // kraft void-fill paper roll and the sheet hanging from it to the worktop
  const rollZ = postZ + 0.13;
  S(new THREE.CylinderGeometry(0.09, 0.09, 0.42, HIGH ? 32 : 14), '#8a7054', [RX, RY, rollZ], [0, 0, Math.PI / 2]);
  S(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 12), '#6f5a40', [RX, RY, rollZ], [0, 0, Math.PI / 2]);
  {
    // sheet: leaves the back of the roll and hangs down behind the work area, gently curved
    const g = new THREE.PlaneGeometry(0.4, 0.3, 1, HIGH ? 8 : 4);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = (0.15 - p.getY(i)) / 0.3; // 0 at the roll, 1 at the free end
      p.setXYZ(i, RX + p.getX(i), RY - 0.03 - t * 0.28, rollZ - 0.09 - Math.sin(t * Math.PI * 0.8) * 0.025 + t * 0.02);
    }
    g.computeVertexNormals();
    S(g, '#7f6650', [0, 0, 0]);
  }
  // flat carton blanks on the lower shelf
  for (let i = 0; i < 6; i++) S(rb(0.92, 0.009, 0.58, 0.002), i % 2 ? '#6e5a44' : '#7a644c', [0.02 + (i % 3) * 0.006, 0.228 + i * 0.0095, 0.01 - (i % 2) * 0.006]);
  // a small stack of folded void-fill pads on the worktop, back left
  for (let i = 0; i < 3; i++) S(rb(0.22, 0.03, 0.16, 0.008), i % 2 ? '#b89a74' : '#a98c68', [-0.4 + i * 0.008, TOP + 0.015 + i * 0.03, -0.24 + i * 0.006], [0, 0.08 * i, 0]);

  // --- emissive: work light diffuser and printer status LED
  L(new THREE.BoxGeometry(0.84, 0.006, 0.06), '#fff1dc', [0, postTop - 0.0815, postZ + 0.1]);
  L(new THREE.BoxGeometry(0.012, 0.012, 0.004), BRAND.sodium, [pr[0] - 0.105, pr[1] + 0.135, pr[2] + 0.07]);

  const frame = steel.build().s!;
  const merge = (list: THREE.BufferGeometry[]) => {
    const g = list.length === 1 ? list[0] : mergeKeepColor(list);
    g.computeBoundingSphere();
    return g;
  };
  return { frame, solids: merge(solid), lights: merge(lit), ...gunGeometry() };
}

function mergeKeepColor(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list, false);
  if (!g) throw new Error('PackingStation: merge failed');
  list.forEach((x) => x.dispose());
  return g;
}

/**
 * Hand tape dispenser, built around the tape's contact point (origin):
 * roller just behind the origin, roll above it, pistol grip trailing back.
 */
function gunGeometry() {
  const body: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: string, p: V3, r: V3 = [0, 0, 0]) => body.push(paint(new GeoBin<'x'>().add('x', g, p, r).build().x!, hex));
  const dark = '#1d2128';
  const grey = '#3a404a';
  // side plate (one each side of the roll) as a flat plate in xy
  for (const z of [-0.031, 0.031]) {
    const sh = new THREE.Shape();
    sh.moveTo(0.0, 0.0);
    sh.lineTo(0.02, 0.012);
    sh.lineTo(-0.02, 0.11);
    sh.lineTo(-0.11, 0.115);
    sh.lineTo(-0.13, 0.06);
    sh.lineTo(-0.05, 0.0);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false });
    add(g, dark, [0, 0, z - 0.002]);
  }
  // roller and roll hub axle
  add(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 12), grey, [-0.006, 0.01, 0], [Math.PI / 2, 0, 0]);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.058, 14), grey, [-0.06, 0.07, 0], [Math.PI / 2, 0, 0]);
  // cutter blade guard (Sodium) at the front
  add(new THREE.BoxGeometry(0.006, 0.02, 0.062), BRAND.sodium, [0.018, 0.014, 0]);
  // pistol grip
  add(new THREE.CylinderGeometry(0.016, 0.018, 0.12, 12), dark, [-0.15, 0.1, 0], [0, 0, 0.9]);
  add(new THREE.BoxGeometry(0.05, 0.012, 0.03), grey, [-0.11, 0.06, 0], [0, 0, -0.5]);
  const roll = new THREE.CylinderGeometry(0.05, 0.05, 0.048, HIGH ? 28 : 14, 1, false);
  roll.rotateX(Math.PI / 2);
  roll.translate(-0.06, 0.07, 0);
  const g = mergeKeepColor(body.map((x) => (x.index ? x.toNonIndexed() : x)));
  g.computeBoundingSphere();
  return { gun: g, roll };
}

export type PackingStationPose = {
  /** Work light 0 (off) .. 1 (on). */
  light?: number;
  /** Printer LED: 0 standby (dim) .. 1 printing (bright). */
  printing?: number;
};

const LIGHT_ON = new THREE.Color('#fff1dc');
const LIGHT_OFF = new THREE.Color('#2a2a2c');

function buildStation() {
  const G = buildGeometry();
  const root = new THREE.Group();
  root.name = 'packingStationModel';
  const solidsMat = surfaceMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  const gunMat = surfaceMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
  const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: LIGHT_ON.clone() });
  const frame = new THREE.Mesh(G.frame, M('steelDark'));
  frame.name = 'frame';
  frame.receiveShadow = true;
  const solids = new THREE.Mesh(G.solids, solidsMat);
  solids.name = 'solids';
  solids.receiveShadow = true;
  const lights = new THREE.Mesh(G.lights, lightMat);
  lights.name = 'lights';
  const gun = new THREE.Group();
  gun.name = 'tapeGun';
  const gunBody = new THREE.Mesh(G.gun, gunMat);
  const gunRoll = new THREE.Mesh(G.roll, M('tape'));
  gun.add(gunBody, gunRoll);
  // resting on its side plates on the worktop, grip toward the operator
  gun.position.set(...PACKING.gunRest);
  gun.rotation.set(0, -2.2, 0);
  gun.userData.rest = { position: gun.position.clone(), rotation: gun.rotation.clone() };
  root.add(frame, solids, lights, gun);
  let last = '';
  const apply = (p: PackingStationPose) => {
    const l = Math.min(1, Math.max(0, p.light ?? 1));
    const pr = Math.min(1, Math.max(0, p.printing ?? 0));
    const key = `${l.toFixed(3)}|${pr.toFixed(3)}`;
    if (key === last) return;
    last = key;
    lightMat.color.lerpColors(LIGHT_OFF, LIGHT_ON, l).multiplyScalar(0.6 + 0.4 * l + 0.6 * pr);
  };
  apply({ light: 1 });
  root.userData.packingApply = apply;
  const owned = [G.frame, G.solids, G.lights, G.gun, G.roll, solidsMat, gunMat, lightMat];
  return { root, apply, dispose: () => owned.forEach((o) => o.dispose()) };
}

/** Pose a packing station by part name; cheap enough per frame. */
export function posePackingStation(root: THREE.Object3D, pose: PackingStationPose) {
  const ud = root.userData as { __pack?: THREE.Object3D | null };
  if (ud.__pack === undefined) ud.__pack = root.name === 'packingStationModel' ? root : (root.getObjectByName('packingStationModel') ?? null);
  (ud.__pack?.userData.packingApply as ((p: PackingStationPose) => void) | undefined)?.(pose);
}

export type PackingStationProps = JSX.IntrinsicElements['group'] & PackingStationPose;

const BuiltStation = forwardRef<THREE.Group, PackingStationProps>(function BuiltStation({ light = 1, printing = 0, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const model = useMemo(buildStation, []);
  useEffect(() => model.dispose, [model]);
  useLayoutEffect(() => {
    inner.current.userData.pose = model.apply;
    model.apply({ light, printing });
  }, [model, light, printing]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const PackingStation = forwardRef<THREE.Group, PackingStationProps>(function PackingStation({ light, printing, ...rest }, ref) {
  const glb = useAssetModel('packingStation');
  if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltStation ref={ref} light={light} printing={printing} {...rest} />;
});
