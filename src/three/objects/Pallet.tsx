/**
 * Standard 1.2 x 1.0 m block pallet, 0.15 m high: three bottom boards, nine
 * blocks, three stringer boards and seven deck boards, all chamfered.
 * Two draw calls: fresh timber (deck, stringers) and weathered timber
 * (blocks, bottom boards, a couple of replaced deck boards).
 *
 * Optional load: a stack of signature cartons (5 per layer, interlocked,
 * 4 instanced draw calls) and stretch film that winds up the stack.
 * Children are placed in pallet space; the deck top is at y = 0.15.
 *
 * Named parts: deck (timber), blocks (weathered timber), cartons, film.
 * Per-frame: posePallet(group, { load, wrapped }).
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { M } from '../core/materials';
import { SURFACE } from '../core/palette';
import { useAssetModel } from '../core/useAssetModel';
import { createCartonInstances, CARTON } from './SignatureCarton';
import { HI, clamp01, drawnTexture, merge, num, once, rbox, rng, smooth, surfaceMaterial } from './fulfilmentParts';

export const PALLET = { w: 1.2, h: 0.15, d: 1.0 } as const;
const BOARD = 0.022;

/** Weathered board colour: the shared timber, darker and greyer. */
const AGED = new THREE.Color(SURFACE.timber).lerp(new THREE.Color('#4a4038'), 0.42).getStyle();
export const timberAgedMaterial = once(() => surfaceMaterial({ color: AGED, roughness: 0.95, metalness: 0 }));

const palletGeometry = once(() => {
  const r = rng(41);
  const jit = (a: number) => (r() - 0.5) * a;
  const fresh: THREE.BufferGeometry[] = [];
  const aged: THREE.BufferGeometry[] = [];
  const cb = HI ? 0.0035 : 0.003;
  // bottom boards along x
  for (const z of [-0.45, 0, 0.45]) aged.push(rbox(1.2, BOARD, 0.1 + jit(0.006), cb, [jit(0.004), BOARD / 2, z], [0, jit(0.006), 0]));
  // blocks
  const bh = 0.084;
  for (const x of [-0.5275, 0, 0.5275])
    for (const z of [-0.45, 0, 0.45]) aged.push(rbox(0.145 + jit(0.004), bh, 0.1, 0.005, [x + jit(0.003), BOARD + bh / 2, z + jit(0.003)], [0, jit(0.02), 0]));
  // stringer boards along z
  const ys = BOARD + bh + BOARD / 2;
  for (const x of [-0.5275, 0, 0.5275]) fresh.push(rbox(0.145, BOARD, 1.0, cb, [x + jit(0.003), ys, 0], [0, jit(0.006), 0]));
  // deck boards along x: wide edge boards, five inner boards
  const yd = ys + BOARD;
  const deck: [number, number][] = [
    [-0.4275, 0.145],
    [-0.27, 0.1],
    [-0.135, 0.1],
    [0, 0.1],
    [0.135, 0.1],
    [0.27, 0.1],
    [0.4275, 0.145],
  ];
  deck.forEach(([z, w], i) => {
    const g = rbox(1.2 + jit(0.006), BOARD - 0.001 + jit(0.0015), w - 0.002 + jit(0.004), cb, [jit(0.004), yd, z + jit(0.004)], [jit(0.004), jit(0.008), 0]);
    (i === 2 || i === 5 ? aged : fresh).push(g);
  });
  return { fresh: merge(fresh), aged: merge(aged) };
});

/* ------------------------------------------------------------ load */

const PER_LAYER = 5;
type Slot = { x: number; z: number; ry: number };
/** Interlocked layer: three cartons turned across the back, two along the front; mirrored on odd layers. */
function layerSlots(l: number): Slot[] {
  const flip = l % 2 ? -1 : 1;
  const across = [-0.4, 0, 0.4].map((x) => ({ x, z: -0.2 * flip, ry: (Math.PI / 2) * flip }));
  const along = [-0.3, 0.3].map((x) => ({ x, z: 0.3 * flip, ry: flip > 0 ? 0 : Math.PI }));
  return [...across, ...along];
}

/* ------------------------------------------------------------ stretch film */

const filmTexture = once(() => {
  const t = drawnTexture(
    256,
    512,
    (g, w, h) => {
      const r = rng(23);
      g.fillStyle = 'rgb(70,70,70)';
      g.fillRect(0, 0, w, h);
      // overlapping wraps: brighter bands with crisp edges
      for (let i = 0; i < 26; i++) {
        const y = r() * h;
        const bh = 18 + r() * 60;
        g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.1})`;
        g.fillRect(0, y, w, bh);
        g.fillStyle = `rgba(255,255,255,${0.18 + r() * 0.2})`;
        g.fillRect(0, y, w, 1.2);
      }
      // stretch streaks
      g.globalAlpha = 0.12;
      for (let i = 0; i < 160; i++) {
        g.strokeStyle = r() > 0.5 ? '#fff' : '#000';
        g.lineWidth = 0.5 + r();
        const y = r() * h;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + (r() - 0.5) * 24);
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    false,
  );
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
});

/** Clear stretch film (not in the shared library). */
export const stretchFilmMaterial = once(() =>
  surfaceMaterial({
    color: '#dfe7f0',
    alphaMap: filmTexture(),
    transparent: true,
    opacity: 0.5,
    roughness: 0.18,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
);

/** Rounded-rectangle sleeve of unit height (scaled in y to wind it up). */
const filmGeometry = once(() => {
  const a = PALLET.w / 2 + 0.006;
  const b = PALLET.d / 2 + 0.006;
  const rc = 0.03;
  const cs = HI ? 4 : 2;
  const ring: { x: number; z: number; nx: number; nz: number }[] = [];
  const corners: [number, number, number][] = [
    [a - rc, b - rc, 0],
    [-(a - rc), b - rc, Math.PI / 2],
    [-(a - rc), -(b - rc), Math.PI],
    [a - rc, -(b - rc), (3 * Math.PI) / 2],
  ];
  for (const [cx, cz, a0] of corners)
    for (let i = 0; i <= cs; i++) {
      const t = a0 + (Math.PI / 2) * (i / cs);
      ring.push({ x: cx + rc * Math.cos(t), z: cz + rc * Math.sin(t), nx: Math.cos(t), nz: Math.sin(t) });
    }
  // subdivide the straight runs so the film can sag a little between corners
  const pts: typeof ring = [];
  const sub = HI ? 6 : 2;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    pts.push(p);
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (len > 0.1)
      for (let k = 1; k < sub; k++) {
        const f = k / sub;
        const sag = Math.sin(Math.PI * f) * 0.006;
        pts.push({ x: p.x + (q.x - p.x) * f - p.nx * sag, z: p.z + (q.z - p.z) * f - p.nz * sag, nx: p.nx, nz: p.nz });
      }
  }
  pts.push(pts[0]);
  let per = 0;
  const s = pts.map((p, i) => (i ? (per += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z)) : 0));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rows = HI ? 8 : 3;
  for (let j = 0; j <= rows; j++)
    pts.forEach((p, i) => {
      pos.push(p.x, j / rows, p.z);
      nor.push(p.nx, 0, p.nz);
      uv.push((s[i] / per) * 3, j / rows);
    });
  const n = pts.length;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n - 1; i++) {
      const A = j * n + i;
      const B = A + 1;
      const C = A + n;
      const Dd = C + 1;
      idx.push(A, B, Dd, A, Dd, C);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
});

/* ------------------------------------------------------------ model + pose */

export type PalletPose = {
  /** Carton layers on the pallet; fractions drop the next layer in. */
  load?: number | boolean;
  /** Stretch film 0..1, wound from the deck up to the top of the stack. */
  wrapped?: number | boolean;
};

const FILM_BASE = 0.1;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);

function buildPallet(layers: number) {
  const G = palletGeometry();
  const root = new THREE.Group();
  root.name = 'palletModel';
  const deck = new THREE.Mesh(G.fresh, M('timber'));
  deck.name = 'deck';
  const blocks = new THREE.Mesh(G.aged, timberAgedMaterial());
  blocks.name = 'blocks';
  for (const m of [deck, blocks]) {
    m.castShadow = HI;
    m.receiveShadow = true;
  }
  root.add(deck, blocks);

  const cartons = layers > 0 ? createCartonInstances(layers * PER_LAYER) : null;
  let film: THREE.Mesh | null = null;
  if (cartons) {
    root.add(cartons.group);
    film = new THREE.Mesh(filmGeometry(), stretchFilmMaterial());
    film.name = 'film';
    film.renderOrder = 3;
    film.position.y = FILM_BASE;
    root.add(film);
  }
  const top = PALLET.h + layers * CARTON.h + 0.006;
  let last = '';
  const apply = (pose: PalletPose) => {
    if (!cartons || !film) return;
    const load = Math.min(layers, Math.max(0, num(pose.load, layers)));
    const wrap = clamp01(num(pose.wrapped, 0));
    const key = `${load.toFixed(4)}|${wrap.toFixed(4)}`;
    if (key === last) return;
    last = key;
    let n = 0;
    for (let l = 0; l < layers; l++)
      layerSlots(l).forEach((sl, j) => {
        const k = smooth(clamp01((load - l) * 1.6 - j * 0.15));
        const lift = (1 - k) * 0.32;
        const sc = k > 0 ? 0.994 : 0;
        _q.setFromAxisAngle(_y, sl.ry);
        _m.compose(_p.set(sl.x, PALLET.h + l * CARTON.h + lift + 0.0005, sl.z), _q, _s.set(sc, k > 0 ? 1 : 0, sc));
        cartons.set(n++, _m);
      });
    cartons.setCount(n);
    cartons.commit();
    // film winds up to the top of what is loaded
    const loadedTop = PALLET.h + Math.ceil(load - 1e-3) * CARTON.h + 0.006;
    const h = (Math.min(top, loadedTop) - FILM_BASE) * wrap;
    film.visible = h > 0.004;
    film.scale.y = Math.max(h, 1e-4);
  };
  root.userData.palletApply = apply;
  return { root, apply, dispose: () => cartons?.dispose() };
}

/** Pose a pallet (built-in model) by name; cheap enough per frame. */
export function posePallet(root: THREE.Object3D, pose: PalletPose) {
  const ud = root.userData as { __pallet?: THREE.Object3D | null };
  if (ud.__pallet === undefined) ud.__pallet = root.name === 'palletModel' ? root : (root.getObjectByName('palletModel') ?? null);
  (ud.__pallet?.userData.palletApply as ((p: PalletPose) => void) | undefined)?.(pose);
}

export type PalletProps = JSX.IntrinsicElements['group'] &
  PalletPose & {
    /** Layers allocated for the load (default: ceil(load), or 3 when load is true). */
    layers?: number;
  };

const BuiltPallet = forwardRef<THREE.Group, PalletProps>(function BuiltPallet({ load, wrapped, layers, children, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const n = Math.max(0, Math.round(layers ?? (load === true ? 3 : load ? Math.ceil(num(load)) : 0)));
  const model = useMemo(() => buildPallet(n), [n]);
  useEffect(() => model.dispose, [model]);
  useLayoutEffect(() => {
    inner.current.userData.pose = model.apply;
    model.apply({ load: load ?? n, wrapped: wrapped ?? 0 });
  }, [model, load, wrapped, n]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
      {children}
    </group>
  );
});

export const Pallet = forwardRef<THREE.Group, PalletProps>(function Pallet({ load, wrapped, layers, ...rest }, ref) {
  const glb = useAssetModel('pallet'); if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltPallet ref={ref} load={load} wrapped={wrapped} layers={layers} {...rest} />;
});
