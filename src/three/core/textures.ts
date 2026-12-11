/**
 * Code-drawn textures shared by every scene. Each is drawn once and cached.
 * Sizes follow the budget: 512 px on desktop, 256 px on phones.
 */
import * as THREE from 'three';
import { QUALITY } from './quality';
import { BRAND, SURFACE } from './palette';

const cache = new Map<string, THREE.Texture>();
const N = QUALITY === 'high' ? 512 : 256;

function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = QUALITY === 'high' ? 4 : 1;
  cache.set(key, t);
  return t;
}

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/* ------------------------------------------------------------ carton art */
/*
 * The signature carton's surfaces (board, PREMPAN tape, shipping label) are
 * drawn here once per page, with no photos and no downloads: up to 1024 px on
 * desktop and 512 px on phones. Lettering is redrawn once web fonts load.
 */
const CARTON_N = QUALITY === 'high' ? 1024 : 512;
const FONT = 'Manrope, Inter, system-ui, sans-serif';

/** Like canvasTex, but repaints once web fonts are ready (for lettering). */
function letteredTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const t = canvasTex(key, w, h, draw);
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  fonts?.ready.then(() => {
    const c = t.image as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    draw(g, w, h);
    t.needsUpdate = true;
  });
  return t;
}

/** The site's mark: a carton seen from three-quarters, its tape line in a second colour. */
export function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, ink: string, tape: string, line = 1.15) {
  const k = size / 24;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = ink;
  g.beginPath();
  g.moveTo(12, 3);
  g.lineTo(20.5, 7.5);
  g.lineTo(20.5, 16.5);
  g.lineTo(12, 21);
  g.lineTo(3.5, 16.5);
  g.lineTo(3.5, 7.5);
  g.closePath();
  g.moveTo(3.5, 7.5);
  g.lineTo(12, 12);
  g.lineTo(20.5, 7.5);
  g.moveTo(12, 12);
  g.lineTo(12, 21);
  g.stroke();
  g.strokeStyle = tape;
  g.beginPath();
  g.moveTo(7.75, 5.25);
  g.lineTo(16.25, 9.75);
  g.lineTo(16.25, 12.85);
  g.stroke();
  g.restore();
}

/** Tracked PREMPAN wordmark from (x, baseline y); cap = cap height in px. Returns its width. */
export function drawWordmark(g: CanvasRenderingContext2D, x: number, y: number, cap: number, track: number, color: string, weight = 600) {
  g.fillStyle = color;
  g.font = `${weight} ${cap / 0.72}px ${FONT}`;
  g.textBaseline = 'alphabetic';
  let cx = x;
  for (const ch of 'PREMPAN') {
    g.fillText(ch, cx, y);
    cx += g.measureText(ch).width + track;
  }
  return cx - track - x;
}

/** Width of the wordmark drawn with drawWordmark's arguments. */
export function wordmarkWidth(g: CanvasRenderingContext2D, cap: number, track: number, weight = 600) {
  g.font = `${weight} ${cap / 0.72}px ${FONT}`;
  return [...'PREMPAN'].reduce((s, ch) => s + g.measureText(ch).width, 0) + track * 6;
}

/** Spaced small caps line; returns its width. */
export function drawSpaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, track: number, color: string, weight = 600) {
  g.fillStyle = color;
  g.font = `${weight} ${px}px ${FONT}`;
  g.textBaseline = 'alphabetic';
  let cx = x;
  for (const ch of text) {
    g.fillText(ch, cx, y);
    cx += g.measureText(ch).width + track;
  }
  return cx - track - x;
}

/**
 * A linear barcode in the Code 128 manner: quiet zones, a start and a stop
 * pattern and 11-module symbols of three bars and three spaces each. The
 * symbols are a fixed pseudo-random sequence (placeholder, encodes nothing).
 */
export function drawBarcode(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string, symbols = 14, seed = 7) {
  const r = rng(seed);
  const widths: number[] = [2, 1, 1, 2, 3, 2]; // start code
  for (let s = 0; s < symbols; s++) {
    // six elements summing to 11 modules, each 1..4
    let e = [1, 1, 1, 1, 1, 1];
    let left = 5;
    while (left > 0) {
      const i = Math.floor(r() * 6);
      if (e[i] < 4) {
        e[i]++;
        left--;
      }
    }
    widths.push(...e);
  }
  widths.push(2, 3, 3, 1, 1, 1, 2); // stop code
  const modules = widths.reduce((a, b) => a + b, 0);
  const m = w / modules;
  g.fillStyle = ink;
  let cx = x;
  widths.forEach((wd, i) => {
    if (i % 2 === 0) g.fillRect(Math.round(cx), y, Math.max(1, Math.round(cx + wd * m) - Math.round(cx)), h);
    cx += wd * m;
  });
}

/** ITF-14 as printed on outer cartons: interleaved bars inside a heavy bearer frame. */
export function drawITF(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string, seed = 3) {
  const r = rng(seed);
  const NW = 2.5;
  const el: number[] = [1, 1, 1, 1]; // start: narrow bar, space, bar, space
  for (let pair = 0; pair < 7; pair++) {
    const a = Array.from({ length: 5 }, () => 0);
    const b = Array.from({ length: 5 }, () => 0);
    // two wide of five for each digit
    const pick = (arr: number[]) => {
      const i = Math.floor(r() * 5);
      let j = Math.floor(r() * 4);
      if (j >= i) j++;
      arr[i] = arr[j] = 1;
    };
    pick(a);
    pick(b);
    for (let k = 0; k < 5; k++) el.push(a[k] ? NW : 1, b[k] ? NW : 1);
  }
  el.push(NW, 1, 1); // stop: wide bar, space, bar
  const total = el.reduce((s, v) => s + v, 0);
  const bear = h * 0.09;
  const quiet = w * 0.1;
  const m = (w - 2 * quiet - 2 * bear) / total;
  g.fillStyle = ink;
  // bearer frame
  g.fillRect(x, y, w, bear);
  g.fillRect(x, y + h - bear, w, bear);
  g.fillRect(x, y, bear, h);
  g.fillRect(x + w - bear, y, bear, h);
  let cx = x + bear + quiet;
  el.forEach((v, i) => {
    if (i % 2 === 0) g.fillRect(cx, y + bear, v * m, h - 2 * bear);
    cx += v * m;
  });
}

/**
 * Kraft liner: warm mottled tone, long fibres, flecks of recycled fibre and
 * a faint grain. Isotropic, so it reads right on every face of the box.
 */
export function cardboardTexture() {
  return canvasTex('cardboard', CARTON_N, CARTON_N, (g, w, h) => {
    const r = rng(11);
    g.fillStyle = SURFACE.cardboard;
    g.fillRect(0, 0, w, h);
    // large soft mottling (liner formation)
    for (let i = 0; i < 420; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = (0.015 + r() * 0.05) * w;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() > 0.5;
      gr.addColorStop(0, dark ? 'rgba(96,62,28,0.035)' : 'rgba(236,206,160,0.03)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // fibres: short slightly curved strokes, mostly along the machine direction
    const s = w / 1024;
    g.lineCap = 'round';
    for (let i = 0; i < 9000 * (w / 1024) * (w / 1024) + 2500; i++) {
      const x = r() * w;
      const y = r() * h;
      const a = (r() - 0.5) * 0.9 + (r() > 0.85 ? Math.PI / 2 : 0);
      const l = (2 + r() * 9) * s * (w > 600 ? 1 : 1.4);
      const lightF = r() > 0.55;
      g.strokeStyle = lightF ? `rgba(246,222,182,${0.05 + r() * 0.08})` : `rgba(70,42,16,${0.05 + r() * 0.08})`;
      g.lineWidth = (0.5 + r() * 0.7) * Math.max(1, s);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 2 * s, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * 2 * s, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    // recycled flecks: tiny dark and pale specks
    for (let i = 0; i < 1400 * (w / 1024) + 300; i++) {
      g.fillStyle = r() > 0.4 ? `rgba(40,24,10,${0.12 + r() * 0.2})` : `rgba(255,244,222,${0.08 + r() * 0.12})`;
      const d = (0.6 + r() * 1.4) * Math.max(1, s);
      g.fillRect(r() * w, r() * h, d, d);
    }
  });
}

/**
 * PREMPAN printed tape: Sodium orange film, the mark and the wordmark in
 * paper white, thin lines at the edges. Tiled 8:1 along the tape.
 */
export function tapeTexture() {
  return letteredTex('tape', CARTON_N, CARTON_N / 8, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#ec6a12');
    base.addColorStop(0.08, BRAND.sodium);
    base.addColorStop(0.92, BRAND.sodium);
    base.addColorStop(1, '#e5640f');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // slight film grain so it is not a flat swatch
    const r = rng(23);
    for (let i = 0; i < w * 0.8; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(120,40,0,0.04)';
      g.fillRect(r() * w, r() * h, 1 + r() * 8, 1);
    }
    const ink = 'rgba(255,248,238,0.95)';
    g.fillStyle = ink;
    g.fillRect(0, h * 0.1, w, Math.max(1, h * 0.025));
    g.fillRect(0, h * 0.875, w, Math.max(1, h * 0.025));
    // two repeats of mark + wordmark per tile
    const cap = h * 0.3;
    const track = cap * 0.42;
    const ww = wordmarkWidth(g, cap, track);
    const unit = w / 2;
    for (let k = 0; k < 2; k++) {
      const x0 = k * unit + (unit - (ww + h * 0.62)) / 2;
      drawMark(g, x0, h * 0.2, h * 0.6, ink, BRAND.night, 1.7);
      drawWordmark(g, x0 + h * 0.72, h * 0.5 + cap / 2, cap, track, ink);
    }
  });
}

/**
 * Shipping label (thermal paper, 3:2): PREMPAN header with the mark, empty
 * SHIP TO / FROM blocks (grey bars, no invented addresses), a 2D code and a
 * linear barcode with placeholder digits.
 */
export function labelTexture() {
  const W = CARTON_N === 1024 ? 768 : 384;
  return letteredTex('label', W, Math.round(W / 1.514), (g, w, h) => {
    const ink = '#15171c';
    g.fillStyle = '#f3f1ec';
    g.fillRect(0, 0, w, h);
    // slight paper falloff toward the edges
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(90,80,60,0.12)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    const u = w / 100; // layout unit
    // header
    drawMark(g, u * 4, u * 3.2, u * 7, ink, BRAND.sodium, 1.9);
    drawWordmark(g, u * 12.5, u * 8.6, u * 3.6, u * 1.25, ink);
    g.fillStyle = BRAND.sodium;
    g.fillRect(u * 63, u * 3.6, u * 33, u * 5.2);
    drawSpaced(g, 'PARCEL', u * 66, u * 7.4, u * 3.1, u * 0.6, '#ffffff');
    g.fillStyle = ink;
    g.fillRect(u * 4, u * 12, u * 92, Math.max(1, u * 0.4));
    // address blocks: headings and placeholder bars only
    drawSpaced(g, 'SHIP TO', u * 4, u * 17.6, u * 2.6, u * 0.45, ink, 700);
    g.fillStyle = 'rgba(21,23,28,0.62)';
    [[21.5, 40], [26.5, 52], [31.5, 34]].forEach(([y, l]) => g.fillRect(u * 4, u * y, u * l, u * 2.4));
    drawSpaced(g, 'FROM', u * 4, u * 39.5, u * 2.2, u * 0.45, ink, 700);
    g.fillStyle = 'rgba(21,23,28,0.45)';
    [[42.5, 30], [46.5, 24]].forEach(([y, l]) => g.fillRect(u * 4, u * y, u * l, u * 1.8));
    // 2D code with three finder squares (placeholder pattern)
    const qx = u * 72;
    const qy = u * 15;
    const qs = u * 24;
    const n = 21;
    const c = qs / n;
    const r = rng(29);
    g.fillStyle = ink;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const finder = (i < 7 && j < 7) || (i > n - 8 && j < 7) || (i < 7 && j > n - 8);
        if (!finder && r() > 0.52) g.fillRect(qx + i * c, qy + j * c, c + 0.4, c + 0.4);
      }
    for (const [fi, fj] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      g.fillRect(qx + fi * c, qy + fj * c, 7 * c, 7 * c);
      g.fillStyle = '#f3f1ec';
      g.fillRect(qx + (fi + 1) * c, qy + (fj + 1) * c, 5 * c, 5 * c);
      g.fillStyle = ink;
      g.fillRect(qx + (fi + 2) * c, qy + (fj + 2) * c, 3 * c, 3 * c);
    }
    g.fillRect(u * 4, u * 49.5, u * 92, Math.max(1, u * 0.4));
    // linear barcode and its human-readable placeholder line
    drawBarcode(g, u * 7, u * 51.6, u * 86, u * 8.6, ink, 16, 5);
    drawSpaced(g, '0000 0000 0000 00', u * 31, u * 63.8, u * 2.5, u * 0.9, ink, 600);
  });
}

/** Wordmark on transparent ground, for truck sides and shutters. */
export function wordmarkTexture(color: string = BRAND.paper) {
  return canvasTex(`word-${color}`, N * 2, N / 4, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    g.font = `600 ${Math.round(h * 0.62)}px Manrope, Inter, system-ui, sans-serif`;
    g.textBaseline = 'middle';
    // wide tracking, as in the site's wordmark
    const word = 'PREMPAN'.split('');
    const track = h * 0.32;
    const total = word.reduce((s, ch) => s + g.measureText(ch).width, 0) + track * (word.length - 1);
    let x = (w - total) / 2;
    for (const ch of word) {
      g.fillText(ch, x, h * 0.54);
      x += g.measureText(ch).width + track;
    }
  });
}

/** Soft radial glow for lamps, scanner beams and halos. */
export function glowTexture() {
  return canvasTex('glow', 128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
}

/**
 * Floor vignette, used as an alpha map (three reads the green channel):
 * white in the lit centre fading to black at the rim, plus faint speckle.
 */
export function floorTexture() {
  return canvasTex('floor', N, N, (g, w) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, w);
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#fff');
    r.addColorStop(0.45, 'rgb(150,150,150)');
    r.addColorStop(0.8, 'rgb(30,30,30)');
    r.addColorStop(1, '#000');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
    const n = rng(3);
    for (let i = 0; i < w * 1.5; i++) {
      g.fillStyle = n() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
      g.fillRect(n() * w, n() * w, 1 + n() * 2, 1 + n() * 2);
    }
  }, false);
}
