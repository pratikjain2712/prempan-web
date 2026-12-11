/*
 * Draw-call baking for the warehousing scene.
 *
 * The shared objects (Forklift, PrempanTruck, StorageRackSegment, Pallet)
 * are mounted as they are, so their geometry, named parts and pose helpers
 * stay the single source of truth. After they mount, their meshes are
 * gathered and merged per rigid part into one mesh of the scene's night
 * material (colour and surface per vertex), textured parts grouped by
 * material; the originals are hidden, not removed. Moving parts keep moving
 * because each merged mesh lives in the part's own group (mast, carriage...).
 *
 * The shared geometry caches are never modified or disposed; only what is
 * built here is, through the returned dispose().
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materials, type MaterialKey } from '../../core/materials';
import { propMaterial, type WarehouseLight } from './shaders';

/** spec, gloss, metal, emissive (0 none, 1 lit lens, 2 forklift beacon) */
export type Surf = [number, number, number, number];

/** Roughness / metalness of the shared library (phones use Lambert, which has neither). */
const LIB: Partial<Record<MaterialKey, [number, number]>> = {
  cardboard: [0.92, 0],
  tape: [0.35, 0],
  label: [0.7, 0],
  steelBare: [0.38, 0.85],
  steelDark: [0.55, 0.6],
  rackUpright: [0.5, 0.35],
  rackBeam: [0.45, 0.3],
  timber: [0.9, 0],
  rubber: [0.85, 0],
  truckBody: [0.35, 0.2],
  truckCab: [0.3, 0.25],
  brandPaint: [0.32, 0.25],
  glass: [0.08, 0.9],
  concrete: [0.95, 0],
};

export function surfFromRough(rough: number, metal: number, emit = 0): Surf {
  const r = THREE.MathUtils.clamp(rough, 0.04, 1);
  return [Math.pow(1 - r, 1.6) * 1.3 + 0.03, THREE.MathUtils.lerp(110, 5, Math.sqrt(r)), metal, emit];
}

const libKey = (m: THREE.Material) => {
  const lib = materials();
  return (Object.keys(lib) as MaterialKey[]).find((k) => lib[k] === m);
};

/** Colour and surface of a source material. */
export function describe(m: THREE.Material): { color: THREE.Color; surf: Surf; map: THREE.Texture | null } {
  const anyM = m as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  const color = anyM.color ? anyM.color.clone() : new THREE.Color(0.5, 0.5, 0.5);
  const map = anyM.map ?? null;
  if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) return { color, surf: [0, 1, 0, 1], map };
  const k = libKey(m);
  const std = m as THREE.MeshStandardMaterial;
  const rough = std.isMeshStandardMaterial ? std.roughness : (k && LIB[k]?.[0]) ?? 0.6;
  const metal = std.isMeshStandardMaterial ? std.metalness : (k && LIB[k]?.[1]) ?? 0;
  return { color, surf: surfFromRough(rough, metal), map };
}

export type Item = {
  geometry: THREE.BufferGeometry;
  /** Transform into the bake target's space. */
  matrix: THREE.Matrix4;
  material: THREE.Material;
  /** Override colour / surface (procedural parts and special meshes). */
  color?: THREE.ColorRepresentation | THREE.Color;
  surf?: Surf;
  renderOrder?: number;
  /** Drop triangles smaller than this (m²): bevel corners, screw heads, slot sides. */
  minArea?: number;
};

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

/** A non-indexed copy with position, normal, uv (+ color, surf when solid). */
function prep(src: THREE.BufferGeometry, matrix: THREE.Matrix4, solid: { color: THREE.Color; surf: Surf } | null, minArea = 0, vcol = false) {
  let g0 = src.index ? src.toNonIndexed() : src.clone();
  if (minArea > 0) g0 = dropSmall(g0, matrix, minArea);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', g0.getAttribute('position'));
  if (!g0.getAttribute('normal')) g0.computeVertexNormals();
  g.setAttribute('normal', g0.getAttribute('normal'));
  const n = g.getAttribute('position').count;
  g.setAttribute('uv', g0.getAttribute('uv') ?? new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.applyMatrix4(matrix);
  if (matrix.determinant() < 0) {
    // mirrored: flip the winding so faces stay front-facing
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const nn = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < n; i += 3)
      for (const a of [p, nn, uv]) {
        const s = a.itemSize;
        for (let c = 0; c < s; c++) {
          const t = a.array[(i + 1) * s + c];
          (a.array as Float32Array)[(i + 1) * s + c] = a.array[(i + 2) * s + c];
          (a.array as Float32Array)[(i + 2) * s + c] = t;
        }
      }
  }
  if (solid) {
    const col = new Float32Array(n * 3);
    const sf = new Float32Array(n * 4);
    // per-vertex colours of the source (material.vertexColors) tint the solid colour
    const vc = vcol ? (g0.getAttribute('color') as THREE.BufferAttribute | undefined) : undefined;
    for (let i = 0; i < n; i++) {
      const k = vc ? [vc.getX(i), vc.getY(i), vc.getZ(i)] : [1, 1, 1];
      col[i * 3] = solid.color.r * k[0];
      col[i * 3 + 1] = solid.color.g * k[1];
      col[i * 3 + 2] = solid.color.b * k[2];
      sf.set(solid.surf, i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(sf, 4));
  }
  g0.dispose();
  return g;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Remove triangles whose area (after `matrix`) is below `min`. */
function dropSmall(g: THREE.BufferGeometry, matrix: THREE.Matrix4, min: number) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const keep: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    _b.fromBufferAttribute(pos, i + 1).applyMatrix4(matrix);
    _c.fromBufferAttribute(pos, i + 2).applyMatrix4(matrix);
    if (_b.sub(_a).cross(_c.sub(_a)).length() * 0.5 >= min) keep.push(i);
  }
  if (keep.length * 3 === pos.count) return g;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const s = a.itemSize;
    const arr = new Float32Array(keep.length * 3 * s);
    keep.forEach((i, k) => arr.set((a.array as Float32Array).subarray(i * s, (i + 3) * s), k * 3 * s));
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  g.dispose();
  return out;
}

export type Baked = { meshes: THREE.Mesh[]; dispose: () => void };

/**
 * Merge items into meshes of the night material: all untextured items into
 * one (per face side), textured ones per source material.
 */
export function bakeItems(items: Item[], L: WarehouseLight, extra: Record<string, THREE.IUniform>, name: string): Baked {
  const buckets = new Map<string, { src: THREE.Material; geos: THREE.BufferGeometry[]; order: number; tex: boolean }>();
  for (const it of items) {
    const d = describe(it.material);
    const tex = !!d.map;
    const side = it.material.side === THREE.DoubleSide ? 'd' : 'f';
    const key = tex ? it.material.uuid : `solid-${side}`;
    const color = it.color !== undefined ? new THREE.Color(it.color as THREE.ColorRepresentation) : d.color;
    const vcol = !tex && !!(it.material as THREE.MeshStandardMaterial).vertexColors && !!it.geometry.getAttribute('color');
    const g = prep(it.geometry, it.matrix, tex ? null : { color, surf: it.surf ?? d.surf }, it.minArea, vcol);
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { src: it.material, geos: [], order: 0, tex }));
    b.geos.push(g);
    b.order = Math.max(b.order, it.renderOrder ?? 0);
  }
  const meshes: THREE.Mesh[] = [];
  const owned: { dispose(): void }[] = [];
  for (const [key, b] of buckets) {
    const g = mergeGeometries(b.geos, false);
    b.geos.forEach((x) => x.dispose());
    if (!g) continue;
    g.computeBoundingSphere();
    let mat: THREE.ShaderMaterial;
    if (b.tex) {
      const d = describe(b.src);
      const s = b.src as THREE.MeshStandardMaterial;
      mat = propMaterial(
        L,
        extra,
        { map: d.map!, tint: d.color, opacity: s.opacity ?? 1, surf: d.surf },
        {
          transparent: s.transparent,
          depthWrite: s.depthWrite,
          side: s.side,
          polygonOffset: s.polygonOffset,
          polygonOffsetFactor: s.polygonOffsetFactor,
          polygonOffsetUnits: s.polygonOffsetUnits,
        },
      );
    } else {
      mat = propMaterial(L, extra, undefined, { side: key.endsWith('-d') ? THREE.DoubleSide : THREE.FrontSide });
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `${name}-${b.tex ? 'tex' : 'solid'}`;
    mesh.renderOrder = b.order;
    meshes.push(mesh);
    owned.push(g, mat);
  }
  return { meshes, dispose: () => owned.forEach((o) => o.dispose()) };
}

/**
 * Items for every visible mesh under `root` (relative to `space`), skipping
 * subtrees `stop` says to leave alone. Instanced meshes are expanded.
 * Returns the source meshes too so the caller can hide them.
 */
export function gather(root: THREE.Object3D, space: THREE.Object3D, stop: (o: THREE.Object3D) => boolean = () => false) {
  space.updateWorldMatrix(true, true);
  root.updateWorldMatrix(true, true);
  _inv.copy(space.matrixWorld).invert();
  const items: Item[] = [];
  const sources: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o !== root && stop(o)) return;
    if (!o.visible) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(mesh.material)) {
      const rel = new THREE.Matrix4().multiplyMatrices(_inv, mesh.matrixWorld);
      const inst = mesh as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, _m);
          items.push({ geometry: mesh.geometry, matrix: rel.clone().multiply(_m), material: mesh.material, renderOrder: mesh.renderOrder });
        }
      } else items.push({ geometry: mesh.geometry, matrix: rel, material: mesh.material, renderOrder: mesh.renderOrder });
      sources.push(mesh);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return { items, sources };
}
