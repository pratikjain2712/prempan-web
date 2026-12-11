/**
 * StorageRackSegment: one bay of selective pallet racking. Two perforated
 * upright frames with zig-zag bracing, step beams in Sodium orange, wire
 * mesh decks, base plates with anchors, column guards and a location tag on
 * every beam level.
 *
 * Origin: ground, centre of the bay. Aisle (front) faces +Z. About
 * 2.7 x 3.2 x 1.1 m (ASSETS.rack).
 *
 * Named parts:
 *   beams          all beam levels (one merged mesh)
 *   tags           the location tags
 *   tagGlow        tag-0..tag-n glowing copies (only the highlighted one is
 *                  visible) and the halo; use setRackHighlight(root, i)
 *   loads          pallets and cartons on the filled levels
 *
 * Draw calls: 8 empty (frames, slots, galvanised parts, column guards,
 * beams, tags, lit tag, halo). Loads add the pallets and one instanced carton
 * stack (4).
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { useAssetModel } from '../core/useAssetModel';
import { M, type MaterialKey } from '../core/materials';
import { glowTexture } from '../core/textures';
import { BRAND, SURFACE } from '../core/palette';
import { GeoBin, HIGH, surfaceMaterial, type V3 } from './machineParts';
import { Pallet } from './Pallet';
import { CartonStack, CARTON } from './SignatureCarton';

export type StorageRackSegmentProps = JSX.IntrinsicElements['group'] & {
  /** Beam levels (default 3). */
  levels?: number;
  /** Levels carrying a loaded pallet: a count from the bottom, or level indices. */
  filled?: number | number[];
  /** Pallets per filled level, 1 or 2 (default 1, centred). */
  perLevel?: 1 | 2;
  /** Carton layers on each pallet (default 2). */
  layers?: number;
  /** Index of the level whose tag glows Sodium; -1 or undefined for none. */
  highlight?: number;
  /** Location code prefix; levels are appended as -01, -02 ... */
  code?: string;
};

/* ---------------------------------------------------------------- sizes -- */
const BAY = 2.7; // outside width over the uprights
const DEPTH = 1.1;
const HEIGHT = 3.2;
const PW = 0.09; // upright section (x)
const PD = 0.07; // upright section (z)
const UX = BAY / 2 - PW / 2; // upright centre x
const UZ = DEPTH / 2 - PD / 2; // post centre z
const BEAM_H = 0.11;
const BEAM_D = 0.05;
const BEAM_LEN = BAY - PW * 2;
const TAG_X = -0.62;
const TAG = { w: 0.24, h: 0.09 };

/** Height of the beam top for each level. */
export function rackLevels(n: number) {
  const step = Math.min(1.06, (HEIGHT - 0.25) / n);
  return Array.from({ length: n }, (_, i) => 0.15 + BEAM_H / 2 + i * step);
}

/* ------------------------------------------------------------ textures -- */
/** Location tags, normal (paper) and lit (Sodium) rows, one per level. */
function tagAtlas(n: number, code: string) {
  const c = document.createElement('canvas');
  const w = 256;
  const h = 96;
  c.width = w;
  c.height = h * n * 2;
  const g = c.getContext('2d')!;
  for (let lit = 0; lit < 2; lit++)
    for (let i = 0; i < n; i++) {
      const y = (lit * n + i) * h;
      g.fillStyle = lit ? BRAND.sodium : SURFACE.labelPaper;
      g.fillRect(0, y, w, h);
      g.fillStyle = BRAND.night;
      g.font = `700 ${Math.round(h * 0.42)}px Manrope, Inter, system-ui, sans-serif`;
      g.textBaseline = 'middle';
      g.fillText(`${code}-${String(i + 1).padStart(2, '0')}`, w * 0.06, y + h * 0.36);
      // barcode strip (decorative)
      let x = w * 0.06;
      let s = 7 + i * 13;
      while (x < w * 0.94) {
        s = (s * 16807) % 2147483647;
        const bw = 2 + (s % 3) * 2;
        g.fillRect(x, y + h * 0.66, bw, h * 0.24);
        x += bw + 2 + (s % 2) * 2;
      }
      // level arrow
      g.beginPath();
      g.moveTo(w * 0.86, y + h * 0.18);
      g.lineTo(w * 0.94, y + h * 0.36);
      g.lineTo(w * 0.78, y + h * 0.36);
      g.closePath();
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = HIGH ? 4 : 1;
  return t;
}

/** Plane whose UVs pick row `row` of `rows` in the atlas. */
function tagPlane(row: number, rows: number) {
  const g = new THREE.PlaneGeometry(TAG.w, TAG.h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / rows);
  return g;
}

/* -------------------------------------------------------------- build -- */
type Key = MaterialKey;
type Built = {
  parts: [Key, THREE.BufferGeometry][];
  beams: THREE.BufferGeometry;
  tags: THREE.BufferGeometry;
  glow: THREE.BufferGeometry[];
  tagMat: THREE.Material;
  litMat: THREE.Material;
  ys: number[];
};
const cache = new Map<string, Built>();

function buildRack(levels: number, code: string): Built {
  const xs = [-1, 1];
  const zs = [-1, 1];
  const ys = rackLevels(levels);
  const b = new GeoBin<Key>();
  const slotStep = HIGH ? 0.05 : 0.1;
  for (const sx of xs) {
    // posts
    for (const sz of zs) {
      const x = sx * UX;
      const z = sz * UZ;
      b.rbox('rackUpright', [PW, HEIGHT, PD], 0.01, [x, HEIGHT / 2, z]);
      // folded lip on the inside edge
      b.box('rackUpright', [0.012, HEIGHT, PD + 0.02], [x - sx * (PW / 2 - 0.006), HEIGHT / 2, z]);
      // perforations: teardrop slots on the aisle face, round holes on the side
      for (let y = 0.12; y < HEIGHT - 0.05; y += slotStep) {
        for (const ox of HIGH ? [-0.022, 0.022] : [0]) b.box('steelDark', [0.012, 0.026, 0.003], [x + ox, y, z + sz * (PD / 2 + 0.0005)]);
        if (HIGH && Math.round(y / slotStep) % 2 === 0) b.box('steelDark', [0.003, 0.016, 0.016], [x - sx * (PW / 2 + 0.0005), y, z]);
      }
      // base plate and anchors
      b.box('steelBare', [PW + 0.06, 0.008, PD + 0.07], [x, 0.004, z]);
      for (const a of [-1, 1]) b.cyl('steelBare', 0.009, 0.009, 0.03, [x + a * (PW / 2 + 0.015), 0.02, z], undefined, 6);
    }
    // frame bracing in the y-z plane, zig-zag
    const bx = sx * (UX - 0.0);
    const zIn = UZ - PD / 2;
    const yb = [0.12, 0.7, 1.28, 1.86, 2.44, 3.02];
    b.bar('rackUpright', [bx, 0.12, -zIn], [bx, 0.12, zIn], 0.03);
    b.bar('rackUpright', [bx, 3.08, -zIn], [bx, 3.08, zIn], 0.03);
    for (let i = 0; i < yb.length - 1; i++) {
      const a: V3 = [bx, yb[i], i % 2 ? zIn : -zIn];
      const c: V3 = [bx, yb[i + 1], i % 2 ? -zIn : zIn];
      b.bar('rackUpright', a, c, 0.028);
    }
    // column guard on the front post
    b.rbox('rackBeam', [PW + 0.05, 0.42, 0.012], 0.004, [sx * UX, 0.25, UZ + PD / 2 + 0.008]);
    b.rbox('rackBeam', [0.012, 0.42, PD + 0.03], 0.004, [sx * (UX + PW / 2 + 0.008), 0.25, UZ + 0.005]);
  }

  // beams (front and back per level) with end connectors and safety locks
  const bm = new GeoBin<'b'>();
  for (const y of ys)
    for (const sz of zs) {
      const z = sz * (UZ + PD / 2 - BEAM_D / 2);
      bm.rbox('b', [BEAM_LEN, BEAM_H, BEAM_D], 0.008, [0, y - BEAM_H / 2, z]);
      for (const sx of xs) bm.rbox('b', [0.012, 0.2, PD - 0.01], 0.003, [sx * (BEAM_LEN / 2 - 0.006), y - 0.08, sz * UZ]);
    }
  // wire mesh decks: front-to-back wires on channels, galvanised
  const wireStep = HIGH ? 0.06 : 0.12;
  const zIn = UZ + PD / 2 - BEAM_D; // inner face of the beams
  for (const y of ys) {
    const yt = y + 0.004;
    for (let x = -BEAM_LEN / 2 + 0.04; x <= BEAM_LEN / 2 - 0.04; x += wireStep) b.box('steelBare', [0.006, 0.006, zIn * 2 + 0.06], [x, yt, 0]);
    for (const z of [-0.36, -0.12, 0.12, 0.36]) b.box('steelBare', [BEAM_LEN - 0.04, 0.005, 0.005], [0, yt - 0.006, z]);
    for (const x of [-0.85, -0.28, 0.28, 0.85]) b.box('steelBare', [0.04, 0.03, zIn * 2 + 0.02], [x, y - 0.02, 0]);
  }
  const parts = Object.entries(b.build()) as [Key, THREE.BufferGeometry][];
  const beams = bm.build().b!;

  // tags on the front beam of each level
  const tz = UZ + PD / 2 + 0.002;
  const tg = new GeoBin<'t'>();
  ys.forEach((y, i) => tg.add('t', tagPlane(i, levels * 2), [TAG_X, y - BEAM_H / 2, tz]));
  const glow = ys.map((y, i) => {
    const g = tagPlane(levels + i, levels * 2);
    g.translate(TAG_X, y - BEAM_H / 2, tz + 0.001);
    return g;
  });
  const atlas = tagAtlas(levels, code);
  return {
    parts,
    beams,
    tags: tg.build().t!,
    glow,
    tagMat: surfaceMaterial({ map: atlas, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1 }),
    litMat: new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false, color: new THREE.Color(1.25, 1.25, 1.25), polygonOffset: true, polygonOffsetFactor: -2 }),
    ys,
  };
}

function getRack(levels: number, code: string) {
  const key = `${levels}|${code}`;
  let r = cache.get(key);
  if (!r) cache.set(key, (r = buildRack(levels, code)));
  return r;
}

let haloMat: THREE.Material | null = null;
const getHaloMat = () =>
  (haloMat ??= new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color: BRAND.sodium,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));

/* --------------------------------------------------------------- pose -- */
/** Light the tag of level `i` (-1 for none); safe to call every frame. */
export function setRackHighlight(root: THREE.Object3D | null, i: number) {
  const g = root?.getObjectByName('tagGlow');
  if (!g) return;
  let on: THREE.Object3D | null = null;
  for (const c of g.children) {
    if (!c.name.startsWith('tag-')) continue;
    c.visible = c.name === `tag-${i}`;
    if (c.visible) on = c;
  }
  const halo = g.getObjectByName('halo');
  if (halo) {
    halo.visible = !!on;
    if (on) halo.position.y = (on.userData.y as number) ?? 0;
  }
}

/* ---------------------------------------------------------- component -- */
const BuiltRack = forwardRef<THREE.Group, StorageRackSegmentProps>(function BuiltRack(
  { levels = 3, filled = 0, perLevel = 1, layers = 2, highlight = -1, code = 'B-04', ...rest },
  ref,
) {
  const R = getRack(levels, code);
  const root = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => root.current, []);
  useLayoutEffect(() => setRackHighlight(root.current, highlight), [highlight, R]);

  const filledLevels = useMemo(
    () => (Array.isArray(filled) ? filled : Array.from({ length: filled }, (_, i) => i)).filter((i) => i >= 0 && i < levels),
    [filled, levels],
  );
  const slots = useMemo(() => {
    const px = perLevel === 2 ? [-0.62, 0.62] : [0];
    return filledLevels.flatMap((l) => px.map((x) => [x, R.ys[l], 0] as V3));
  }, [filledLevels, perLevel, R]);
  // 2 x 2 cartons per layer on a 1.2 x 1.0 pallet, set along the beam
  const cartons = useMemo(() => {
    const out: { position: V3; rotationY?: number }[] = [];
    for (const [x, y] of slots)
      for (let k = 0; k < layers; k++)
        for (const ox of [-0.3, 0.3])
          for (const oz of [-0.2, 0.2]) {
            const yy = y + 0.15 + k * CARTON.h;
            out.push(perLevel === 2 ? { position: [x + oz, yy, ox], rotationY: Math.PI / 2 } : { position: [x + ox, yy, oz] });
          }
    return out;
  }, [slots, layers, perLevel]);

  const sh = HIGH;
  const tz = UZ + PD / 2 + 0.03;
  return (
    <group ref={root} {...rest}>
      {R.parts.map(([k, g]) => (
        <mesh key={k} geometry={g} material={M(k)} castShadow={sh && k === 'rackUpright'} receiveShadow={sh && k === 'rackUpright'} />
      ))}
      <group name="beams">
        <mesh geometry={R.beams} material={M('rackBeam')} castShadow={sh} receiveShadow={sh} />
      </group>
      <mesh name="tags" geometry={R.tags} material={R.tagMat} />
      <group name="tagGlow">
        {R.glow.map((g, i) => (
          <mesh key={i} name={`tag-${i}`} geometry={g} material={R.litMat} visible={false} userData={{ y: R.ys[i] - BEAM_H / 2 }} />
        ))}
        <mesh name="halo" position={[TAG_X, 0, tz]} material={getHaloMat()} visible={false} renderOrder={2}>
          <planeGeometry args={[0.9, 0.5]} />
        </mesh>
      </group>
      {slots.length > 0 && (
        <group name="loads">
          {slots.map(([x, y], i) => (
            <Pallet key={i} position={[x, y, 0]} rotation-y={perLevel === 2 ? Math.PI / 2 : 0} />
          ))}
          {cartons.length > 0 && <CartonStack items={cartons} />}
        </group>
      )}
    </group>
  );
});

export const StorageRackSegment = forwardRef<THREE.Group, StorageRackSegmentProps>(function StorageRackSegment(props, ref) {
  const glb = useAssetModel('rack');
  if (glb) {
    const { levels: _l, filled: _f, perLevel: _p, layers: _y, highlight: _h, code: _c, ...rest } = props;
    return <primitive ref={ref} object={glb} {...rest} />;
  }
  return <BuiltRack ref={ref} {...props} />;
});
