/**
 * The signature PREMPAN carton: a 0.6 x 0.4 x 0.4 m regular slotted carton
 * in double-wall kraft board, PREMPAN-printed tape on the top seam, a
 * shipping label on the front and the wordmark printed in ink on the sides.
 *
 * Draw calls: 4 (body + flaps as one skinned mesh, ink/edge print, tape,
 * label). The four top flaps are bones of the body mesh, so they open
 * independently without extra draw calls.
 *
 * Named parts (reachable with getObjectByName):
 *   flapF, flapB  outer (major) flaps, front (+z) and back; rotate on x
 *   flapL, flapR  inner (minor) end flaps, left (-x) and right; rotate on z
 *   tape          the taped seam (userData.setLength(0..1))
 *   label         shipping label on the front face, hinged at its left edge
 *   body, print   the board and its printed ink / edge wear
 *
 * Origin: centre of the base, sitting on y = 0. Long side along x.
 * For per-frame animation call poseCarton(group, { open, taped, labelled }).
 *
 * CartonStack draws many closed cartons with 4 instanced draw calls; the
 * pallet load and the business-model scenes use it.
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { M } from '../core/materials';
import { BRAND } from '../core/palette';
import { useAssetModel } from '../core/useAssetModel';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cardboardTexture, drawITF, drawMark, drawSpaced, drawWordmark, wordmarkWidth } from '../core/textures';
import { HI, clamp01, drawnTexture, filterTriangles, merge, num, once, quad, rbox, rng, smooth, tidy, type Vec3 } from './fulfilmentParts';

/* ------------------------------------------------------------ dimensions */

/** Outer size in metres and board thickness. */
export const CARTON = { w: 0.6, h: 0.4, d: 0.4 } as const;
const W = CARTON.w;
const H = CARTON.h;
const D = CARTON.d;
const T = 0.005; // flap board thickness
const R = 0.006; // edge radius = wall thickness
const BH = H - 2 * T; // body height; two flap layers sit on top
const TAPE_W = 0.048;
const TAPE_DROP = 0.075;
const TAPE_REPEAT = TAPE_W * 8; // the tape texture is 8:1
const LABEL_W = 0.165;
const LABEL_H = 0.109;
const LABEL_POS: Vec3 = [0.045, 0.165, D / 2 + 0.0013];

/** Open angles per flap; slightly different so they don't look stamped. */
const OPEN = { F: 0.7 * Math.PI, B: 0.66 * Math.PI, L: 0.57 * Math.PI, R: 0.6 * Math.PI };

/* ------------------------------------------------------------ print texture */

const INK = 'rgba(14,20,34,0.9)';

/** ISO 780 "this way up": two arrows over a bar, s = symbol size in px. */
function thisWayUp(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.fillStyle = INK;
  for (const dx of [0.28, 0.72]) {
    const cx = x + dx * s;
    g.fillRect(cx - s * 0.05, y - s * 0.62, s * 0.1, s * 0.62);
    g.beginPath();
    g.moveTo(cx - s * 0.2, y - s * 0.6);
    g.lineTo(cx, y - s);
    g.lineTo(cx + s * 0.2, y - s * 0.6);
    g.closePath();
    g.fill();
  }
  g.fillRect(x, y + s * 0.08, s, s * 0.09);
}

/** ISO 780 "keep dry": an umbrella with rain. */
function keepDry(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.strokeStyle = INK;
  g.fillStyle = INK;
  g.lineWidth = s * 0.07;
  g.beginPath();
  g.moveTo(x, y - s * 0.55);
  g.quadraticCurveTo(x + s * 0.5, y - s * 1.05, x + s, y - s * 0.55);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(x + s * 0.5, y - s * 0.55);
  g.lineTo(x + s * 0.5, y - s * 0.08);
  g.quadraticCurveTo(x + s * 0.5, y, x + s * 0.4, y - s * 0.04);
  g.stroke();
  for (const [dx, dy] of [[0.12, 0.98], [0.42, 1.12], [0.78, 0.98]]) g.fillRect(x + dx * s, y - dy * s - s * 0.12, s * 0.05, s * 0.12);
}

/**
 * One face of flexo art in a canvas region. fw / fh are the printable face
 * size in metres; drawing is done in metres (from the bottom-left corner)
 * and the region's non-uniform stretch is compensated.
 */
function faceArt(g: CanvasRenderingContext2D, ox: number, oy: number, rw: number, rh: number, fw: number, fh: number, kind: 'long' | 'end') {
  const m = rh / fh; // px per metre vertically
  const sx = rw / fw / m; // horizontal compensation
  const r = rng(kind === 'long' ? 7 : 19);
  g.save();
  g.beginPath();
  g.rect(ox, oy, rw, rh);
  g.clip();
  g.translate(ox, oy);
  // fold crease along the top: a dark score line with a lit lip under it
  g.fillStyle = 'rgba(30,18,6,0.5)';
  g.fillRect(0, 0, rw, Math.max(1.5, 0.002 * m));
  g.fillStyle = 'rgba(255,236,205,0.14)';
  g.fillRect(0, 0.002 * m, rw, Math.max(1, 0.0016 * m));
  // a few handling scuffs near the edges
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const side = Math.floor(r() * 4);
    const along = r();
    const inset = Math.pow(r(), 2.4) * 0.04;
    let x = 0;
    let y = 0;
    if (side === 0) [x, y] = [inset * m * sx, along * rh];
    else if (side === 1) [x, y] = [rw - inset * m * sx, along * rh];
    else if (side === 2) [x, y] = [along * rw, rh - inset * m];
    else [x, y] = [along * rw, inset * m];
    g.strokeStyle = r() > 0.7 ? `rgba(255,236,206,${0.05 + r() * 0.07})` : `rgba(40,24,8,${0.06 + r() * 0.12})`;
    g.lineWidth = 0.6 + r() * 1.4;
    const a = r() * Math.PI;
    const l = (0.004 + r() * 0.014) * m;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // print in metre units, origin bottom-left, y up
  g.scale(sx, 1);
  const X = (mx: number) => mx * m;
  const Y = (my: number) => rh - my * m;
  if (kind === 'long') {
    drawMark(g, X(0.036), Y(0.302), 0.074 * m, INK, BRAND.sodium, 1.35);
    const wd = drawWordmark(g, X(0.122), Y(0.246), 0.031 * m, 0.0118 * m, INK);
    g.fillStyle = BRAND.sodium;
    g.fillRect(X(0.123), Y(0.233), Math.min(wd, 0.064 * m), 0.0052 * m);
    drawSpaced(g, 'WAREHOUSING · FULFILMENT', X(0.123), Y(0.208), 0.0098 * m, 0.0024 * m, INK);
    thisWayUp(g, X(fw - 0.085), Y(0.3), 0.04 * m);
    // printed outer-carton barcode, bottom right (placeholder pattern)
    drawITF(g, X(fw - 0.262), Y(0.098), 0.232 * m, 0.058 * m, INK, 3);
    drawSpaced(g, '0 00 00000 00000 0', X(fw - 0.226), Y(0.026), 0.0098 * m, 0.0033 * m, INK);
    keepDry(g, X(0.04), Y(0.035), 0.036 * m);
  } else {
    const cx = fw / 2;
    drawMark(g, X(cx - 0.052), Y(0.285), 0.104 * m, INK, BRAND.sodium, 1.3);
    const cap = 0.022;
    const tr = 0.0095;
    const ww = wordmarkWidth(g, cap * m, tr * m);
    drawWordmark(g, X(cx) - ww / 2, Y(0.14), cap * m, tr * m, INK);
    g.fillStyle = BRAND.sodium;
    g.fillRect(X(cx - 0.02), Y(0.126), 0.04 * m, 0.0045 * m);
    thisWayUp(g, X(fw - 0.075), Y(0.045), 0.036 * m);
    keepDry(g, X(0.04), Y(0.045), 0.034 * m);
  }
  g.restore();
}

/** Flexo plates never print solid: knock tiny voids out of the ink. */
function flexoGrain(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = rng(91);
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const k = w / 1024;
  for (let i = 0; i < 26000 * k * k + 3000; i++) {
    g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.4})`;
    const d = (0.6 + r() * 1.3) * Math.max(1, k);
    g.fillRect(r() * w, r() * h, d, d);
  }
  g.restore();
}

/** Long faces in the top half (v 0.5..1), end faces in the bottom half. */
const printTexture = once(() => {
  const S = HI ? 1024 : 512;
  return drawnTexture(S, S, (g) => {
    faceArt(g, 0, 0, S, S / 2, W - 2 * R, BH - 2 * R, 'long');
    faceArt(g, 0, S / 2, S, S / 2, D - 2 * R, BH - 2 * R, 'end');
    flexoGrain(g, S, S);
  });
});

/**
 * Ink and scuffs over the board (not in the shared library: a carton-only
 * transparent decal). Standard on desktop, Lambert on phones.
 */
export const cartonPrintMaterial = once(() => {
  const p = {
    map: printTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  };
  return HI ? new THREE.MeshStandardMaterial({ ...p, roughness: 0.8, metalness: 0 }) : new THREE.MeshLambertMaterial(p);
});

/* ------------------------------------------------------------ board material */

/*
 * The board is the shared kraft texture plus detail worked out per pixel
 * from the carton's own (rest pose) coordinates, so it costs no extra
 * textures and is the same at any size:
 *  - washboard: faint ridges of the flutes under the liner (a bump on desktop)
 *  - cut flap edges show the fluted core between the two liners
 *  - outer edges are scuffed lighter, the floor edge picks up grime, corners
 *    look slightly crushed; the inside darkens toward the floor
 * Each vertex carries aBoard = (edge coordinate, edge kind + thickness,
 * washboard coordinate, surface kind); see boardAttribute().
 */
const FLUTE = 0.0078; // C-flute pitch in metres

const BOARD_VERT_PARS = /* glsl */ `
attribute vec4 aBoard;
varying vec4 vBoard;
varying vec3 vPosO;
`;
const BOARD_FRAG_PARS = /* glsl */ `
varying vec4 vBoard;
varying vec3 vPosO;
float bHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bNoise(vec3 x){
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bHash(i), bHash(i + vec3(1,0,0)), f.x), mix(bHash(i + vec3(0,1,0)), bHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bHash(i + vec3(0,0,1)), bHash(i + vec3(1,0,1)), f.x), mix(bHash(i + vec3(0,1,1)), bHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 boardBump(vec3 p, vec3 n, float h){
  vec3 sx = dFdx(p), sy = dFdy(p);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}
`;
const BOARD_COLOR = (w: number, d: number, bh: number) => /* glsl */ `
{
  vec3 bc = diffuseColor.rgb;
  float kind = vBoard.y;
  float wph = vBoard.z / ${FLUTE};
  float wfade = 1.0 - smoothstep(0.25, 0.6, fwidth(wph));
  if (kind > 0.5) {
    // a cut edge: liner, fluted medium, liner
    float t = clamp(fract(kind) / 0.98, 0.0, 1.0);
    float liner = clamp(smoothstep(0.2, 0.13, t) + smoothstep(0.8, 0.87, t), 0.0, 1.0);
    float sh;
    if (kind < 2.5) {
      float ph = vBoard.x / ${FLUTE};
      float wave = 0.5 + 0.27 * sin(6.2832 * ph);
      float fw = fwidth(ph) * 2.0 + fwidth(t) * 2.0;
      float med = 1.0 - smoothstep(0.07, 0.07 + fw, abs(t - wave));
      sh = mix(0.22, 0.86, med);
      sh = mix(sh, 0.5, smoothstep(0.35, 1.2, fw));
    } else {
      sh = 0.48 + 0.18 * smoothstep(0.32, 0.22, abs(t - 0.5));
    }
    bc *= mix(sh, 1.06, liner);
  } else {
    bc *= 1.0 + 0.03 * sin(6.2832 * wph) * wfade;
    if (vBoard.w > 1.5) {
      // inside: occluded toward the floor and the corners
      vec3 a = abs(vPosO);
      float wall = min(${(w / 2).toFixed(4)} - a.x, ${(d / 2).toFixed(4)} - a.z);
      float occ = smoothstep(0.0, ${bh.toFixed(4)}, vPosO.y) * 0.7 + 0.3 * smoothstep(0.0, 0.08, wall);
      bc *= mix(0.35, 0.92, occ);
    } else if (vBoard.w > 0.5) {
      vec3 a = abs(vPosO);
      vec4 dd = vec4(${(w / 2).toFixed(4)} - a.x, ${(d / 2).toFixed(4)} - a.z, vPosO.y, ${bh.toFixed(4)} - vPosO.y);
      float m1 = min(dd.x, dd.y), M1 = max(dd.x, dd.y), m2 = min(dd.z, dd.w), M2 = max(dd.z, dd.w);
      float second = min(max(m1, m2), min(M1, M2));
      float third = max(max(m1, m2), min(M1, M2));
      float n1 = bNoise(vPosO * 190.0);
      float n2 = bNoise(vPosO * 34.0 + 7.0);
      // scuffed edges: the liner is rubbed and fibres lift, lighter
      float edge = 1.0 - smoothstep(0.0, 0.0045 + 0.005 * n2, second);
      bc = mix(bc, bc * 1.14 + vec3(0.016, 0.012, 0.008), edge * (0.3 + 0.5 * n1));
      // grime along the floor edge
      float floorE = 1.0 - smoothstep(0.0, 0.028 + 0.02 * n2, vPosO.y);
      bc *= 1.0 - 0.3 * floorE * (0.55 + 0.45 * n1);
      // slightly crushed corners: creased, darker patches
      float corner = (1.0 - smoothstep(0.0, 0.04, third)) * (1.0 - smoothstep(0.0, 0.025, second));
      bc *= 1.0 - 0.22 * corner * smoothstep(0.35, 0.75, n2 + 0.3 * n1);
      // faint handling grime, lower half
      bc *= 1.0 - 0.06 * (1.0 - smoothstep(0.0, ${(bh * 0.6).toFixed(4)}, vPosO.y)) * n2;
    }
  }
  diffuseColor.rgb = bc;
}
`;
const BOARD_BUMP = /* glsl */ `
#ifdef BOARD_BUMP
{
  float bph = vBoard.z / ${FLUTE};
  float bfade = (1.0 - smoothstep(0.2, 0.5, fwidth(bph))) * step(vBoard.y, 0.5);
  float hgt = 0.00028 * sin(6.2832 * bph) * bfade;
  normal = boardBump(-vViewPosition, normal, hgt);
}
#endif
`;

/** The carton's board: the shared kraft texture plus the per-pixel detail above. */
export const cartonBoardMaterial = once(() => boardMaterial(1));

/** The board material, optionally darkened (shade < 1) for background stock. */
function boardMaterial(shade: number) {
  const color = new THREE.Color(shade, shade, shade);
  const mat = HI
    ? new THREE.MeshStandardMaterial({ map: cardboardTexture(), roughness: 0.9, metalness: 0, color })
    : new THREE.MeshLambertMaterial({ map: cardboardTexture(), color });
  mat.name = 'cartonBoard';
  if (HI) mat.defines = { BOARD_BUMP: '' };
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${BOARD_VERT_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBoard = aBoard;\nvPosO = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${BOARD_FRAG_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${BOARD_COLOR(W, D, BH)}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BOARD_BUMP}`);
  };
  mat.customProgramCacheKey = () => `cartonBoard-${HI ? 'hi' : 'lo'}`;
  return mat;
}

type BoardPart = 'body' | 'interior' | 'F' | 'B' | 'L' | 'R';

/** Per-vertex board data (see the board material) for one part, in its closed pose. */
function boardAttribute(g: THREE.BufferGeometry, part: BoardPart) {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const out = new Float32Array(pos.count * 4);
  const major = part === 'F' || part === 'B';
  const yc = major ? BH + T + T / 2 : BH + T / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    let a = 0;
    let k = 0;
    let wash = nz > nx ? x : z;
    let kind = part === 'body' ? 1 : part === 'interior' ? 2 : 0;
    if (part !== 'body' && part !== 'interior') {
      wash = major ? x : z;
      if (ny < 0.7) {
        const t = clamp01((y - (yc - T / 2)) / T) * 0.98;
        const cross = major ? nz > nx : nx > nz;
        k = (cross ? 1 : 3) + t;
        a = major ? (cross ? x : z) : cross ? z : x;
      }
      kind = 0;
    }
    out.set([a, k, wash, kind], i * 4);
  }
  g.setAttribute('aBoard', new THREE.BufferAttribute(out, 4));
  return g;
}

/** Merge carton parts keeping aBoard (fulfilmentParts.merge drops extra attributes). */
function mergeBoard(parts: [THREE.BufferGeometry, BoardPart][]) {
  const list = parts.map(([g, p]) => boardAttribute(tidy(g), p));
  const g = mergeGeometries(list, false);
  if (!g) throw new Error('SignatureCarton: board merge failed');
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/* ------------------------------------------------------------ geometry */

const SEG_BODY = HI ? 3 : 1;
const SEG_FLAP = HI ? 2 : 1;

/** Inward-facing box without a top: the carton's inside walls and floor. */
function interior() {
  const ix = W / 2 - R;
  const iz = D / 2 - R;
  const y0 = T;
  const hh = (BH - y0) / 2;
  const yc = y0 + hh;
  return merge([
    quad([0, y0, 0], [0, 1, 0], [0, 0, -1], ix, iz),
    quad([-ix, yc, 0], [1, 0, 0], [0, 1, 0], iz, hh),
    quad([ix, yc, 0], [-1, 0, 0], [0, 1, 0], iz, hh),
    quad([0, yc, -iz], [0, 0, 1], [0, 1, 0], ix, hh),
    quad([0, yc, iz], [0, 0, -1], [0, 1, 0], ix, hh),
  ]);
}

/** Four flaps in their closed pose, in order F, B, L, R. */
function flaps() {
  const majD = D / 2 - 0.0015; // 3 mm seam gap between the outer flaps
  const minW = 0.188;
  const yMaj = BH + T + T / 2;
  const yMin = BH + T / 2;
  const r = T * 0.42;
  return [
    rbox(W - 0.004, T, majD, r, [0, yMaj, D / 2 - majD / 2], [0, 0, 0], SEG_FLAP),
    rbox(W - 0.004, T, majD, r, [0, yMaj, -D / 2 + majD / 2], [0, 0, 0], SEG_FLAP),
    rbox(minW, T, D - 0.004, r, [-W / 2 + minW / 2, yMin, 0], [0, 0, 0], SEG_FLAP),
    rbox(minW, T, D - 0.004, r, [W / 2 - minW / 2, yMin, 0], [0, 0, 0], SEG_FLAP),
  ];
}

function bodyShell(openTop: boolean) {
  const g = tidy(new RoundedBoxGeometry(W, BH, D, SEG_BODY, R));
  g.translate(0, BH / 2, 0);
  if (!openTop) return g;
  // drop the flat top so the carton is hollow; the rounded lip stays
  return filterTriangles(g, (pos, nor, i) => {
    for (let k = i; k < i + 3; k++) if (pos.getY(k) < BH - 1e-5 || nor.getY(k) < 0.9999) return true;
    return false;
  });
}

function sidePrint() {
  const sw = W / 2 - R;
  const sd = D / 2 - R;
  const sh = BH / 2 - R;
  const o = 0.0006;
  const yc = BH / 2;
  return merge([
    quad([0, yc, D / 2 + o], [0, 0, 1], [0, 1, 0], sw, sh, [0, 0.5, 1, 1]),
    quad([0, yc, -D / 2 - o], [0, 0, -1], [0, 1, 0], sw, sh, [0, 0.5, 1, 1]),
    quad([W / 2 + o, yc, 0], [1, 0, 0], [0, 1, 0], sd, sh, [0, 0, 1, 0.5]),
    quad([-W / 2 - o, yc, 0], [-1, 0, 0], [0, 1, 0], sd, sh, [0, 0, 1, 0.5]),
  ]);
}

/** Label quad with its origin on the left edge, so it can be hinged on. */
function labelQuad() {
  return quad([LABEL_W / 2, 0, 0], [0, 0, 1], [0, 1, 0], LABEL_W / 2, LABEL_H / 2);
}

type TapeSample = { s: number; x: number; y: number; nx: number; ny: number };

/** Centre line of the tape: down the left end, across the seam, down the right end. */
const tapePath = once(() => {
  const off = 0.0011;
  const top = H + off;
  const e = W / 2 + off;
  const rb = 0.004;
  const pts: Omit<TapeSample, 's'>[] = [{ x: -e, y: top - TAPE_DROP, nx: -1, ny: 0 }];
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI - (Math.PI / 2) * (i / 4);
    pts.push({ x: -e + rb + rb * Math.cos(a), y: top - rb + rb * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) });
  }
  for (let i = 1; i < 10; i++) pts.push({ x: -e + rb + 2 * (e - rb) * (i / 10), y: top, nx: 0, ny: 1 });
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI / 2 - (Math.PI / 2) * (i / 4);
    pts.push({ x: e - rb + rb * Math.cos(a), y: top - rb + rb * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) });
  }
  pts.push({ x: e, y: top - TAPE_DROP, nx: 1, ny: 0 });
  let s = 0;
  const out: TapeSample[] = pts.map((p, i) => {
    if (i > 0) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    return { ...p, s };
  });
  return { samples: out, length: s };
});

function tapeAt(s: number) {
  const { samples } = tapePath();
  let i = 1;
  while (i < samples.length - 1 && samples[i].s < s) i++;
  const a = samples[i - 1];
  const b = samples[i];
  const k = b.s > a.s ? clamp01((s - a.s) / (b.s - a.s)) : 0;
  const nx = a.nx + (b.nx - a.nx) * k;
  const ny = a.ny + (b.ny - a.ny) * k;
  const nl = Math.hypot(nx, ny) || 1;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, nx: nx / nl, ny: ny / nl };
}

/**
 * The tape's leading end at tape length t (0..1), in carton space: x, y on
 * the seam (z = 0) and the outward surface normal (nx, ny). Scenes use it to
 * move a tape dispenser along with the tape.
 */
export function cartonTapeHead(t: number) {
  const { length } = tapePath();
  return tapeAt(clamp01(t) * length);
}

/**
 * Tape strip that unrolls along its path: vertices past the current length
 * collapse onto the tape end, and UVs stay fixed so the print never stretches.
 */
function tapeGeometry() {
  const { samples, length } = tapePath();
  const cuts = new Set(samples.map((p) => p.s));
  for (let s = TAPE_REPEAT; s < length; s += TAPE_REPEAT) cuts.add(s);
  const bp = [...cuts].sort((a, b) => a - b);
  const sv: number[] = [];
  const side: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j < bp.length - 1; j++) {
    const s0 = bp[j];
    const s1 = bp[j + 1];
    const rep = Math.floor((s0 + s1) / 2 / TAPE_REPEAT);
    const u0 = s0 / TAPE_REPEAT - rep;
    const u1 = s1 / TAPE_REPEAT - rep;
    // A(s0,+) B(s1,+) C(s1,-) | A C D(s0,-); v = 1 on the -z edge
    const vs: [number, number, number][] = [
      [s0, 1, u0], [s1, 1, u1], [s1, -1, u1],
      [s0, 1, u0], [s1, -1, u1], [s0, -1, u0],
    ];
    for (const [s, sd, u] of vs) {
      sv.push(s);
      side.push(sd);
      uv.push(u, sd < 0 ? 1 : 0);
    }
  }
  const n = sv.length;
  const g = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3);
  const nor = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  nor.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  let last = -1;
  const setLength = (t: number) => {
    const k = clamp01(t);
    if (k === last) return;
    last = k;
    const L = k * length;
    for (let i = 0; i < n; i++) {
      const p = tapeAt(Math.min(sv[i], L));
      pos.setXYZ(i, p.x, p.y, side[i] * (TAPE_W / 2));
      nor.setXYZ(i, p.nx, p.ny, 0);
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  };
  setLength(1);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return { geometry: g, setLength };
}

/** Shared geometry, built once per page. */
const cartonGeometry = once(() => {
  // skinned: open body + four flaps; bone 0 = body, 1..4 = F, B, L, R
  const fl = flaps();
  const parts = [bodyShell(true), interior(), ...fl].map(tidy);
  const bone = [0, 0, 1, 2, 3, 4];
  const skinned = mergeBoard([
    [parts[0], 'body'],
    [parts[1], 'interior'],
    [parts[2], 'F'],
    [parts[3], 'B'],
    [parts[4], 'L'],
    [parts[5], 'R'],
  ]);
  const count = skinned.getAttribute('position').count;
  const idx = new Uint16Array(count * 4);
  const wgt = new Float32Array(count * 4);
  let o = 0;
  parts.forEach((p, i) => {
    const c = p.getAttribute('position').count;
    for (let v = 0; v < c; v++, o++) {
      idx[o * 4] = bone[i];
      wgt[o * 4] = 1;
    }
  });
  skinned.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  skinned.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));

  const f2 = flaps();
  const closed = mergeBoard([
    [bodyShell(false), 'body'],
    [f2[0], 'F'],
    [f2[1], 'B'],
    [f2[2], 'L'],
    [f2[3], 'R'],
  ]);
  const label = labelQuad();
  const labelPlaced = labelQuad().translate(...LABEL_POS);
  const print = sidePrint();
  const tapeFull = tapeGeometry().geometry;
  return { skinned, closed, label, labelPlaced, print, tapeFull };
});

/* ------------------------------------------------------------ pose */

type CartonParts = {
  F?: THREE.Object3D;
  B?: THREE.Object3D;
  L?: THREE.Object3D;
  R?: THREE.Object3D;
  tape?: THREE.Object3D;
  label?: THREE.Object3D;
};

function cartonParts(root: THREE.Object3D): CartonParts {
  const ud = root.userData as { __carton?: CartonParts };
  if (!ud.__carton) {
    ud.__carton = {
      F: root.getObjectByName('flapF'),
      B: root.getObjectByName('flapB'),
      L: root.getObjectByName('flapL'),
      R: root.getObjectByName('flapR'),
      tape: root.getObjectByName('tape'),
      label: root.getObjectByName('label'),
    };
  }
  return ud.__carton;
}

export type CartonPose = {
  /** 0 closed .. 1 open. Inner end flaps open last and close first. */
  open?: number;
  /** Tape length 0..1 (it runs from the left end). Hidden while open. */
  taped?: number | boolean;
  /** Label 0..1: swings onto the face from its left edge. */
  labelled?: number | boolean;
};

/** Apply a pose to a carton by part name. Cheap enough to call every frame. */
export function poseCarton(root: THREE.Object3D, pose: CartonPose) {
  const p = cartonParts(root);
  const o = clamp01(pose.open ?? 0);
  const km = smooth(o / 0.75);
  const kn = smooth((o - 0.35) / 0.65);
  if (p.F) p.F.rotation.x = km * OPEN.F;
  if (p.B) p.B.rotation.x = -km * OPEN.B;
  if (p.L) p.L.rotation.z = kn * OPEN.L;
  if (p.R) p.R.rotation.z = -kn * OPEN.R;
  if (p.tape) {
    const t = o > 0.004 ? 0 : clamp01(num(pose.taped, 1));
    p.tape.visible = t > 0.002;
    (p.tape.userData.setLength as ((t: number) => void) | undefined)?.(t);
  }
  if (p.label) {
    const l = clamp01(num(pose.labelled, 1));
    p.label.visible = l > 0.002;
    if (p.label.userData.hinged) {
      const k = smooth(l);
      p.label.rotation.y = -(1 - k) * 1.3;
      p.label.position.z = LABEL_POS[2] + (1 - k) * 0.01;
    }
  }
}

/* ------------------------------------------------------------ single carton */

function buildCarton() {
  const G = cartonGeometry();
  const rig = new THREE.Bone();
  rig.name = 'cartonRig';
  const bone = (name: string, p: Vec3) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...p);
    rig.add(b);
    return b;
  };
  const F = bone('flapF', [0, BH + T, D / 2]);
  const B = bone('flapB', [0, BH + T, -D / 2]);
  const L = bone('flapL', [-W / 2, BH, 0]);
  const Rb = bone('flapR', [W / 2, BH, 0]);

  const body = new THREE.SkinnedMesh(G.skinned, cartonBoardMaterial());
  body.name = 'body';
  body.add(rig);
  body.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton([rig, F, B, L, Rb]));
  // open flaps reach past the box; one generous sphere avoids recomputing
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, BH * 0.7, 0), 0.72);
  body.castShadow = HI;
  body.receiveShadow = true;

  const print = new THREE.Mesh(G.print, cartonPrintMaterial());
  print.name = 'print';
  print.renderOrder = 1;

  const tape = tapeGeometry();
  const tapeMesh = new THREE.Mesh(tape.geometry, M('tape'));
  tapeMesh.name = 'tape';
  tapeMesh.renderOrder = 2;
  tapeMesh.userData.setLength = tape.setLength;

  const label = new THREE.Mesh(G.label, M('label'));
  label.name = 'label';
  label.position.set(...LABEL_POS);
  label.userData.hinged = true;
  label.renderOrder = 2;

  const root = new THREE.Group();
  root.name = 'cartonModel';
  root.add(body, print, tapeMesh, label);
  return { root, dispose: () => tape.geometry.dispose() };
}

export type SignatureCartonProps = JSX.IntrinsicElements['group'] & CartonPose;

const BuiltCarton = forwardRef<THREE.Group, SignatureCartonProps>(function BuiltCarton({ open = 0, taped = 1, labelled = 1, ...rest }, ref) {
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  const model = useMemo(buildCarton, []);
  useEffect(() => model.dispose, [model]);
  useLayoutEffect(() => {
    const g = inner.current;
    g.userData.pose = (p: CartonPose) => poseCarton(g, p);
    poseCarton(g, { open, taped, labelled });
  }, [model, open, taped, labelled]);
  return (
    <group ref={inner} {...rest}>
      <primitive object={model.root} />
    </group>
  );
});

export const SignatureCarton = forwardRef<THREE.Group, SignatureCartonProps>(function SignatureCarton({ open, taped, labelled, ...rest }, ref) {
  const glb = useAssetModel('carton'); if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltCarton ref={ref} open={open} taped={taped} labelled={labelled} {...rest} />;
});

/* ------------------------------------------------------------ instanced stack */

export type CartonInstances = {
  group: THREE.Group;
  /** Set carton i's transform (base centre). */
  set: (i: number, m: THREE.Matrix4) => void;
  /** Number of cartons drawn. */
  setCount: (n: number) => void;
  /** Upload changed matrices. */
  commit: () => void;
  dispose: () => void;
};

/**
 * Up to `max` closed, taped, labelled cartons in 4 draw calls (board, print,
 * tape, label). Geometry and materials are the shared ones. Options:
 * `shade` darkens board and print (background stock), `plain` leaves out
 * tape and label (2 draw calls).
 */
export function createCartonInstances(max: number, opts: { shade?: number; plain?: boolean } = {}): CartonInstances {
  const G = cartonGeometry();
  const shade = opts.shade ?? 1;
  // background stock: darker copies of the board and print, optionally without tape and label (2 draw calls)
  const own: THREE.Material[] = [];
  let boardMat: THREE.Material = cartonBoardMaterial();
  let printMat: THREE.Material = cartonPrintMaterial();
  if (shade < 1) {
    boardMat = boardMaterial(shade);
    printMat = printMat.clone();
    (printMat as THREE.MeshLambertMaterial).color.setScalar(shade);
    own.push(boardMat, printMat);
  }
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, order = 0) => {
    const m = new THREE.InstancedMesh(geo, mat, max);
    m.name = name;
    m.renderOrder = order;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    return m;
  };
  const board = make(G.closed, boardMat, 'cartonBoards');
  board.castShadow = HI;
  board.receiveShadow = true;
  const meshes = [board, make(G.print, printMat, 'cartonPrint', 1)];
  if (!opts.plain) meshes.push(make(G.tapeFull, M('tape'), 'cartonTape', 2), make(G.labelPlaced, M('label'), 'cartonLabels', 2));
  const group = new THREE.Group();
  group.name = 'cartons';
  group.add(...meshes);
  return {
    group,
    set: (i, m) => meshes.forEach((x) => x.setMatrixAt(i, m)),
    setCount: (n) => meshes.forEach((x) => (x.count = Math.min(max, n))),
    commit: () => meshes.forEach((x) => (x.instanceMatrix.needsUpdate = true)),
    dispose: () => {
      meshes.forEach((x) => x.dispose());
      own.forEach((m) => m.dispose());
    },
  };
}

export type CartonStackProps = JSX.IntrinsicElements['group'] & {
  /** Base-centre position and optional yaw of each carton. */
  items: { position: Vec3; rotationY?: number }[];
};

const _mm = new THREE.Matrix4();
const _qq = new THREE.Quaternion();
const _vv = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);

/** Many closed signature cartons, instanced (4 draw calls in total). */
export const CartonStack = forwardRef<THREE.Group, CartonStackProps>(function CartonStack({ items, ...rest }, ref) {
  const inst = useMemo(() => createCartonInstances(Math.max(1, items.length)), [items.length]);
  useEffect(() => inst.dispose, [inst]);
  useLayoutEffect(() => {
    items.forEach((it, i) => {
      _qq.setFromAxisAngle(_up, it.rotationY ?? 0);
      inst.set(i, _mm.compose(_vv.set(...it.position), _qq, _one));
    });
    inst.setCount(items.length);
    inst.commit();
  }, [inst, items]);
  return (
    <group ref={ref} {...rest}>
      <primitive object={inst.group} />
    </group>
  );
});
