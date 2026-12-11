/**
 * PickShelf: a compact pick face for fast-moving goods (quick commerce).
 * One bay of light shelving: four navy-painted uprights, four galvanised
 * shelves with Sodium-orange front lips (the same paint as the rack beams),
 * and three tote bins per shelf holding small packs, jars and pouches in
 * plain kraft, paper, steel and ember tones (no product branding). Each tote
 * has a blank paper slot label and a pick-to-light lens on the shelf lip;
 * one location is lit (lens, a light strip along its lip and a soft halo).
 *
 * Origin: floor, centre of the bay. Picker side (front) faces +Z.
 * About 1.5 x 1.82 x 0.5 m (ASSETS.pickShelf).
 *
 * Draw calls: 9 (frame, shelves, lips, totes, labels, goods in 4 tones,
 * lenses; the lit location adds pickLight + halo = 11).
 * Named parts: frame, shelves, lips, totes, goods, lenses, pickLight (the
 * lit lens + lip strip + halo; move it with setShelfHighlight).
 *
 * PickTote: one loose tote with its goods (the picked order on a bench),
 * sharing the shelf's geometry and materials.
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { M } from '../core/materials';
import { BRAND, SURFACE } from '../core/palette';
import { useAssetModel } from '../core/useAssetModel';
import { HI, merge, once, rng, surfaceMaterial, type Vec3 } from './fulfilmentParts';

export const PICK_SHELF = {
  w: 1.5,
  h: 1.82,
  d: 0.5,
  /** Shelf deck heights (top surface), bottom to top. */
  levels: [0.12, 0.56, 1.0, 1.44] as const,
  /** Tote centres across the bay. */
  slots: [-0.48, 0, 0.48] as const,
  tote: { w: 0.44, h: 0.2, d: 0.4 } as const,
} as const;

const { w: SW, h: SH, d: SD, levels: LEVELS, slots: SLOTS, tote: TOTE } = PICK_SHELF;
const POST = 0.035;
const LIP_H = 0.045;
/** Totes sit back from the lip so the lens and label read. */
const TOTE_Z = 0.015;

const box = (w: number, h: number, d: number, p: Vec3) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(p[0], p[1], p[2]);
  return g;
};

/* ------------------------------------------------------------ tote + goods */

/** Open plastic tote, base centre at the origin, front (low lip, label slot) +z. */
const toteGeometry = once(() => {
  const { w, h, d } = TOTE;
  const t = 0.012;
  const parts = [
    box(w, t, d, [0, t / 2, 0]),
    box(t, h, d, [-w / 2 + t / 2, h / 2, 0]),
    box(t, h, d, [w / 2 - t / 2, h / 2, 0]),
    box(w - 2 * t, h, t, [0, h / 2, -d / 2 + t / 2]),
    // front wall is lower: easy to reach into
    box(w - 2 * t, h * 0.62, t, [0, h * 0.31, d / 2 - t / 2]),
    // rolled rims
    box(w + 0.012, 0.014, 0.022, [0, h - 0.007, -d / 2 + 0.011]),
    box(0.022, 0.014, d, [-w / 2 + 0.005, h - 0.007, 0]),
    box(0.022, 0.014, d, [w / 2 - 0.005, h - 0.007, 0]),
    box(w + 0.012, 0.014, 0.022, [0, h * 0.62 - 0.007, d / 2 - 0.005]),
    // label holder on the front
    box(0.16, 0.065, 0.006, [0, h * 0.33, d / 2 + 0.003]),
  ];
  return merge(parts);
});

/** Blank paper label in the tote's holder. */
const labelGeometry = once(() => merge([box(0.14, 0.05, 0.002, [0, TOTE.h * 0.33, TOTE.d / 2 + 0.0068])]));

type Tone = 'kraft' | 'paper' | 'steel' | 'ember';
const TONES: Tone[] = ['kraft', 'paper', 'steel', 'ember'];

/** Small packs in one tote (seeded), grouped by tone. Tote base space. */
function goodsFor(seed: number): Record<Tone, THREE.BufferGeometry[]> {
  const r = rng(seed * 97 + 13);
  const out: Record<Tone, THREE.BufferGeometry[]> = { kraft: [], paper: [], steel: [], ember: [] };
  const kind = Math.floor(r() * 3); // what this location stocks: boxes, jars or pouches
  const tone = TONES[Math.floor(r() * 4)];
  const alt = TONES[(TONES.indexOf(tone) + 1 + Math.floor(r() * 3)) % 4];
  const floor = 0.012;
  if (kind === 0) {
    // small boxes, two rows, some standing, a few leaning
    const bw = 0.09 + r() * 0.04;
    const bh = 0.1 + r() * 0.05;
    const bd = 0.06 + r() * 0.03;
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 4; i++) {
        if (r() < 0.18) continue;
        const g = new THREE.BoxGeometry(bw, bh, bd);
        g.rotateZ((r() - 0.5) * 0.12);
        g.translate(-0.15 + i * 0.1 + (r() - 0.5) * 0.01, floor + bh / 2, -0.1 + row * 0.14);
        out[r() < 0.8 ? tone : alt].push(g);
      }
  } else if (kind === 1) {
    // jars / bottles in a loose grid
    const rad = 0.028 + r() * 0.01;
    const hh = 0.11 + r() * 0.06;
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 5; i++) {
        if (r() < 0.25) continue;
        const g = new THREE.CylinderGeometry(rad, rad, hh, HI ? 12 : 7, 1);
        g.translate(-0.17 + i * 0.085 + (r() - 0.5) * 0.01, floor + hh / 2, -0.12 + row * 0.11);
        out[tone].push(g);
        const cap = new THREE.CylinderGeometry(rad * 0.7, rad * 0.7, 0.018, HI ? 10 : 6, 1);
        cap.translate(-0.17 + i * 0.085, floor + hh + 0.009, -0.12 + row * 0.11);
        out[alt].push(cap);
      }
  } else {
    // flat pouches standing on edge, a row leaning back
    const pw = 0.12 + r() * 0.05;
    const ph = 0.15 + r() * 0.04;
    for (let i = 0; i < 7; i++) {
      if (r() < 0.15) continue;
      const g = new THREE.BoxGeometry(pw, ph, 0.025);
      g.translate(0, ph / 2, 0);
      g.rotateX(-0.28 - r() * 0.1);
      g.translate((r() - 0.5) * 0.18, floor, 0.12 - i * 0.045);
      out[r() < 0.75 ? tone : alt].push(g);
    }
  }
  return out;
}

const _m = new THREE.Matrix4();

/** Every tote location: [x, deck y, z]. */
function locations(): Vec3[] {
  const out: Vec3[] = [];
  for (const y of LEVELS) for (const x of SLOTS) out.push([x, y, TOTE_Z]);
  return out;
}

const shelfGeometry = once(() => {
  const frame: THREE.BufferGeometry[] = [];
  const shelves: THREE.BufferGeometry[] = [];
  const lips: THREE.BufferGeometry[] = [];
  const totes: THREE.BufferGeometry[] = [];
  const labels: THREE.BufferGeometry[] = [];
  const lenses: THREE.BufferGeometry[] = [];
  const goods: Record<Tone, THREE.BufferGeometry[]> = { kraft: [], paper: [], steel: [], ember: [] };
  const hx = SW / 2 - POST / 2;
  const hz = SD / 2 - POST / 2;
  // uprights with foot plates, top rail and two diagonal side braces
  for (const x of [-hx, hx])
    for (const z of [-hz, hz]) {
      frame.push(box(POST, SH, POST, [x, SH / 2, z]));
      frame.push(box(0.08, 0.008, 0.08, [x, 0.004, z]));
    }
  for (const x of [-hx, hx]) {
    const brace = new THREE.BoxGeometry(0.014, Math.hypot(SD - POST, 0.42), 0.02);
    for (let k = 0; k < 3; k++) {
      const g = brace.clone();
      g.rotateX((k % 2 ? 1 : -1) * Math.atan2(SD - POST, 0.42));
      g.translate(x, LEVELS[k] + 0.22, 0);
      frame.push(g);
    }
    brace.dispose();
  }
  frame.push(box(SW, 0.03, 0.03, [0, SH - 0.015, -hz]));
  frame.push(box(SW, 0.03, 0.03, [0, SH - 0.015, hz]));
  // shelves: galvanised decks with an orange front lip and a plain back lip
  for (const y of LEVELS) {
    shelves.push(box(SW - 0.01, 0.012, SD - 0.01, [0, y - 0.006, 0]));
    shelves.push(box(SW - 0.01, 0.03, 0.012, [0, y + 0.003, -SD / 2 + 0.006]));
    lips.push(box(SW + 0.008, LIP_H, 0.022, [0, y - LIP_H / 2 + 0.008, SD / 2 + 0.006]));
  }
  // top cap shelf (empty)
  shelves.push(box(SW - 0.01, 0.012, SD - 0.01, [0, SH - 0.04, 0]));
  const tote = toteGeometry();
  const label = labelGeometry();
  locations().forEach(([x, y, z], i) => {
    _m.makeTranslation(x, y, z);
    totes.push(tote.clone().applyMatrix4(_m));
    labels.push(label.clone().applyMatrix4(_m));
    const gs = goodsFor(i);
    for (const t of TONES) for (const g of gs[t]) goods[t].push(g.applyMatrix4(_m));
    // pick-to-light module on the lip under the tote: housing + lens
    frame.push(box(0.05, 0.03, 0.012, [x + 0.17, y - LIP_H / 2 + 0.008, SD / 2 + 0.022]));
    lenses.push(box(0.03, 0.016, 0.004, [x + 0.17, y - LIP_H / 2 + 0.008, SD / 2 + 0.03]));
  });
  const g = (l: THREE.BufferGeometry[]) => merge(l);
  return {
    frame: g(frame),
    shelves: g(shelves),
    lips: g(lips),
    totes: g(totes),
    labels: g(labels),
    lenses: g(lenses),
    goods: Object.fromEntries(TONES.map((t) => [t, g(goods[t])])) as Record<Tone, THREE.BufferGeometry>,
    /** Pick light at location 0: lens + strip; halo plane separately. */
    pickLens: g([box(0.032, 0.018, 0.006, [0.17, -LIP_H / 2 + 0.008, SD / 2 + 0.031]), box(0.4, 0.006, 0.004, [-0.03, 0.006, SD / 2 + 0.018])]),
    halo: (() => {
      const h = new THREE.PlaneGeometry(0.42, 0.16);
      h.translate(0.0, -0.005, SD / 2 + 0.035);
      return h;
    })(),
  };
});

/** Soft radial glow (alpha) for the lit location. */
const haloTexture = once(() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
});

const mats = once(() => ({
  tote: surfaceMaterial({ color: '#2b3646', roughness: 0.62, metalness: 0 }),
  galv: M('steelBare'),
  paint: M('rackUpright'),
  lip: M('rackBeam'),
  label: surfaceMaterial({ color: SURFACE.labelPaper, roughness: 0.6, metalness: 0 }),
  lens: new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND.ember).multiplyScalar(0.22), toneMapped: false }),
  goods: {
    kraft: surfaceMaterial({ color: SURFACE.cardboard, roughness: 0.9, metalness: 0 }),
    paper: surfaceMaterial({ color: '#d9d6cf', roughness: 0.55, metalness: 0 }),
    steel: surfaceMaterial({ color: '#4d5c72', roughness: 0.5, metalness: 0.1 }),
    ember: surfaceMaterial({ color: '#c8742e', roughness: 0.5, metalness: 0 }),
  } as Record<Tone, THREE.Material>,
}));

/** Lit location index (0..11, level-major from the bottom) or -1 for none. */
export function setShelfHighlight(root: THREE.Object3D | null, index: number) {
  const p = root?.getObjectByName('pickLight');
  if (!p) return;
  const loc = locations()[index];
  p.visible = !!loc;
  if (loc) p.position.set(loc[0], loc[1], 0);
}

function buildShelf() {
  const G = shelfGeometry();
  const X = mats();
  const root = new THREE.Group();
  root.name = 'pickShelfModel';
  const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string, order = 0) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.renderOrder = order;
    o.castShadow = HI && name !== 'lenses';
    o.receiveShadow = true;
    root.add(o);
    return o;
  };
  add(G.frame, X.paint, 'frame');
  add(G.shelves, X.galv, 'shelves');
  add(G.lips, X.lip, 'lips');
  add(G.totes, X.tote, 'totes');
  add(G.labels, X.label, 'labels');
  const goods = new THREE.Group();
  goods.name = 'goods';
  for (const t of TONES) goods.add(new THREE.Mesh(G.goods[t], X.goods[t]));
  root.add(goods);
  add(G.lenses, X.lens, 'lenses');
  const pick = new THREE.Group();
  pick.name = 'pickLight';
  const lit = new THREE.Mesh(G.pickLens, M('sodiumLight'));
  lit.name = 'pickLens';
  const haloMat = new THREE.MeshBasicMaterial({
    color: BRAND.sodium,
    alphaMap: haloTexture(),
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const halo = new THREE.Mesh(G.halo, haloMat);
  halo.name = 'pickHalo';
  halo.renderOrder = 4;
  pick.add(lit, halo);
  root.add(pick);
  return { root, dispose: () => haloMat.dispose() };
}

export type PickShelfProps = JSX.IntrinsicElements['group'] & {
  /** Lit location (0..11, bottom shelf first, left to right); -1 for none. */
  highlight?: number;
};

const BuiltShelf = forwardRef<THREE.Group, PickShelfProps>(function BuiltShelf({ highlight = 7, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const model = useMemo(buildShelf, []);
  useLayoutEffect(() => () => model.dispose(), [model]);
  useLayoutEffect(() => setShelfHighlight(inner.current, highlight), [model, highlight]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const PickShelf = forwardRef<THREE.Group, PickShelfProps>(function PickShelf({ highlight, ...rest }, ref) {
  const glb = useAssetModel('pickShelf');
  if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltShelf ref={ref} highlight={highlight} {...rest} />;
});

/* ------------------------------------------------------------ loose tote */

const looseGoods = once(() => {
  const gs = goodsFor(31);
  return TONES.filter((t) => gs[t].length).map((t) => [t, merge(gs[t])] as const);
});

export type PickToteProps = JSX.IntrinsicElements['group'];

/** One tote with picked goods (base centre at the origin, label +z). 3 to 6 draw calls. */
export const PickTote = forwardRef<THREE.Group, PickToteProps>(function PickTote(props, ref) {
  const X = mats();
  return (
    <group ref={ref} {...props}>
      <mesh name="tote" geometry={toteGeometry()} material={X.tote} castShadow={HI} receiveShadow />
      <mesh name="label" geometry={labelGeometry()} material={X.label} />
      {looseGoods().map(([t, g]) => (
        <mesh key={t} geometry={g} material={X.goods[t]} castShadow={HI} />
      ))}
    </group>
  );
});
