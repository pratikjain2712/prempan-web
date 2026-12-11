/*
 * Canvas textures for the hero bay: the roller shutter (painted slats with a
 * stencil-painted PREMPAN) and a soft radial glow for lamp sprites. Everything
 * is drawn in code; no fonts or image files.
 */
import * as THREE from 'three';

/** Seeded PRNG so the worn paint looks the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Op =
  | { k: 'rect'; x: number; y: number; w: number; h: number }
  | { k: 'rrect'; x: number; y: number; w: number; h: number; r: [number, number, number, number] }
  | { k: 'poly'; p: number[] }
  | { k: 'cut'; x: number; y: number; w: number; h: number }
  | { k: 'cutr'; x: number; y: number; w: number; h: number; r: [number, number, number, number] };

/* Stencil block glyphs in unit space: height 1, y down. Bridges are the cuts. */
const T = 0.2; // stroke
const G = 0.06; // bridge gap
const GLYPHS: Record<string, { w: number; ops: Op[] }> = {
  P: {
    w: 0.62,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rrect', x: 0, y: 0, w: 0.62, h: 0.58, r: [0, 0.22, 0.22, 0] },
      { k: 'cutr', x: T, y: T, w: 0.62 - 2 * T, h: 0.58 - 2 * T, r: [0, 0.06, 0.06, 0] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.58 },
    ],
  },
  R: {
    w: 0.66,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rrect', x: 0, y: 0, w: 0.64, h: 0.56, r: [0, 0.22, 0.22, 0] },
      { k: 'cutr', x: T, y: T, w: 0.64 - 2 * T, h: 0.56 - 2 * T, r: [0, 0.06, 0.06, 0] },
      { k: 'poly', p: [0.3, 0.5, 0.3 + T * 1.15, 0.5, 0.66, 1, 0.66 - T * 1.2, 1] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.62 },
    ],
  },
  E: {
    w: 0.56,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0, y: 0, w: 0.56, h: T },
      { k: 'rect', x: 0, y: 0.5 - T / 2, w: 0.48, h: T },
      { k: 'rect', x: 0, y: 1 - T, w: 0.56, h: T },
      { k: 'cut', x: T, y: 0, w: G, h: 1 },
    ],
  },
  M: {
    w: 0.88,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0.88 - T, y: 0, w: T, h: 1 },
      { k: 'poly', p: [0, 0, T * 1.05, 0, 0.44 + T * 0.55, 0.68, 0.44 - T * 0.55, 0.68] },
      { k: 'poly', p: [0.88, 0, 0.88 - T * 1.05, 0, 0.44 - T * 0.55, 0.68, 0.44 + T * 0.55, 0.68] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.8 },
      { k: 'cut', x: 0.88 - T - G, y: 0, w: G, h: 0.8 },
    ],
  },
  A: {
    w: 0.66,
    ops: [
      { k: 'rrect', x: 0, y: 0, w: 0.66, h: 1, r: [0.24, 0.24, 0, 0] },
      { k: 'cutr', x: T, y: T, w: 0.66 - 2 * T, h: 1.01 - T, r: [0.05, 0.05, 0, 0] },
      { k: 'rect', x: 0, y: 0.54, w: 0.66, h: T },
      { k: 'cut', x: 0.33 - G / 2, y: 0, w: G, h: 0.54 + T },
    ],
  },
  N: {
    w: 0.68,
    ops: [
      { k: 'rect', x: 0, y: 0, w: T, h: 1 },
      { k: 'rect', x: 0.68 - T, y: 0, w: T, h: 1 },
      { k: 'poly', p: [0, 0, T * 1.3, 0, 0.68, 1, 0.68 - T * 1.3, 1] },
      { k: 'cut', x: T, y: 0, w: G, h: 0.6 },
      { k: 'cut', x: 0.68 - T - G, y: 0.4, w: G, h: 0.6 },
    ],
  },
  '0': {
    w: 0.6,
    ops: [
      { k: 'rrect', x: 0, y: 0, w: 0.6, h: 1, r: [0.24, 0.24, 0.24, 0.24] },
      { k: 'cutr', x: T, y: T, w: 0.6 - 2 * T, h: 1 - 2 * T, r: [0.06, 0.06, 0.06, 0.06] },
      { k: 'cut', x: 0.3 - G / 2, y: 0, w: G, h: T + 0.01 },
      { k: 'cut', x: 0.3 - G / 2, y: 1 - T - 0.01, w: G, h: T + 0.02 },
    ],
  },
  '7': {
    w: 0.56,
    ops: [
      { k: 'rect', x: 0, y: 0, w: 0.56, h: T },
      { k: 'poly', p: [0.56 - T * 1.2, T, 0.56, T, 0.26 + T * 0.6, 1, 0.26 - T * 0.6, 1] },
      { k: 'cut', x: 0, y: T, w: 0.56, h: G },
    ],
  },
};

function rrectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: [number, number, number, number]) {
  const [tl, tr, br, bl] = r;
  c.beginPath();
  c.moveTo(x + tl, y);
  c.lineTo(x + w - tr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + tr);
  c.lineTo(x + w, y + h - br);
  c.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  c.lineTo(x + bl, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - bl);
  c.lineTo(x, y + tl);
  c.quadraticCurveTo(x, y, x + tl, y);
  c.closePath();
}

/** Draws `text` with stencil glyphs; returns drawn width in px. */
function stencilText(c: CanvasRenderingContext2D, text: string, x0: number, y0: number, unit: number, track = 0.15) {
  let x = x0;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) {
      x += unit * 0.4;
      continue;
    }
    for (const op of g.ops) {
      const cut = op.k === 'cut' || op.k === 'cutr';
      c.globalCompositeOperation = cut ? 'destination-out' : 'source-over';
      if (op.k === 'rect' || op.k === 'cut') {
        c.fillRect(x + op.x * unit, y0 + op.y * unit, op.w * unit, op.h * unit);
      } else if (op.k === 'rrect' || op.k === 'cutr') {
        rrectPath(c, x + op.x * unit, y0 + op.y * unit, op.w * unit, op.h * unit, op.r.map((v) => v * unit) as [number, number, number, number]);
        c.fill();
      } else {
        c.beginPath();
        for (let i = 0; i < op.p.length; i += 2) {
          const px = x + op.p[i] * unit;
          const py = y0 + op.p[i + 1] * unit;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
        c.fill();
      }
    }
    x += (g.w + track) * unit;
  }
  c.globalCompositeOperation = 'source-over';
  return x - x0 - track * unit;
}

function measure(text: string, unit: number, track = 0.15) {
  let w = 0;
  for (const ch of text) w += ((GLYPHS[ch]?.w ?? 0.4) + track) * unit;
  return w - track * unit;
}

export interface ShutterSpec {
  /** Curtain size in metres. */
  width: number;
  height: number;
  slats: number;
  /** Letter height and centre line (from the curtain bottom), metres. */
  letter: number;
  textY: number;
  bottomRail: number;
}

/** Painted steel slats + worn stencil lettering. Square canvas; UV spans the whole curtain. */
export function shutterTexture(size: number, s: ShutterSpec, anisotropy: number) {
  const W = size;
  const H = size;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const r = rng(7);
  const my = H / s.height;

  // Base paint: deep steel blue-grey, slightly uneven.
  const base = c.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#56616f');
  base.addColorStop(0.6, '#4b5563');
  base.addColorStop(1, '#414a56');
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);

  // Large soft mottling.
  for (let i = 0; i < 70; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (0.05 + r() * 0.18) * W;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.55;
    g.addColorStop(0, dark ? 'rgba(20,24,30,0.16)' : 'rgba(120,128,138,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Stencil lettering on its own layer so wear only bites the paint.
  const lay = document.createElement('canvas');
  lay.width = W;
  lay.height = H;
  const l = lay.getContext('2d')!;
  const unit = s.letter * my;
  const text = 'PREMPAN';
  const tw = measure(text, unit, 0.16);
  const tx = (W - tw) / 2;
  const ty = H - s.textY * my - unit / 2;
  l.fillStyle = '#efe8d8';
  // overspray halo first, then crisp paint
  l.save();
  l.filter = `blur(${Math.max(1, unit * 0.025)}px)`;
  l.globalAlpha = 0.45;
  stencilText(l, text, tx, ty, unit, 0.16);
  l.restore();
  stencilText(l, text, tx, ty, unit, 0.16);
  // bay number, small, upper right
  const u2 = unit * 0.42;
  stencilText(l, '07', W - measure('07', u2) - W * 0.07, H * 0.1, u2);

  // Wear: speckle, chips and scuffed bands.
  l.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W * 9; i++) {
    const x = r() * W;
    const y = r() * H;
    l.globalAlpha = 0.25 + r() * 0.6;
    l.fillRect(x, y, 1 + r() * (W / 700), 1 + r() * (W / 900));
  }
  for (let i = 0; i < 160; i++) {
    const x = r() * W;
    const y = r() * H;
    l.globalAlpha = 0.5 + r() * 0.5;
    const n = 3 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) {
      l.beginPath();
      l.arc(x + (r() - 0.5) * W * 0.012, y + (r() - 0.5) * W * 0.006, (0.4 + r() * 1.6) * (W / 1024), 0, Math.PI * 2);
      l.fill();
    }
  }
  // horizontal scuff streaks (things dragged past)
  for (let i = 0; i < 26; i++) {
    const y = r() * H;
    const x = r() * W;
    const len = (0.05 + r() * 0.3) * W;
    const g = l.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, `rgba(0,0,0,${0.3 + r() * 0.4})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.globalAlpha = 1;
    l.fillStyle = g;
    l.fillRect(x, y, len, (0.6 + r() * 1.6) * (W / 1024));
  }
  // paint cracks along slat seams
  l.globalAlpha = 0.7;
  l.fillStyle = '#000';
  for (let i = 1; i < s.slats; i++) {
    const y = H - (i * (s.height - s.bottomRail)) / s.slats * my - s.bottomRail * my;
    l.fillRect(0, y - W / 1024, W, (2 * W) / 1024);
  }
  l.globalCompositeOperation = 'source-over';
  l.globalAlpha = 1;
  c.globalAlpha = 0.93;
  c.drawImage(lay, 0, 0);
  c.globalAlpha = 1;

  // Slat seams: dark groove + light lip below it.
  const slatH = ((s.height - s.bottomRail) / s.slats) * my;
  for (let i = 0; i <= s.slats; i++) {
    const y = H - s.bottomRail * my - i * slatH;
    c.fillStyle = 'rgba(8,10,14,0.75)';
    c.fillRect(0, y - (1.5 * W) / 1024, W, (3 * W) / 1024);
    c.fillStyle = 'rgba(190,196,204,0.10)';
    c.fillRect(0, y + (1.5 * W) / 1024, W, (1.5 * W) / 1024);
  }

  // Rust / grime runs from the seams downward.
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * H;
    const len = (0.02 + r() * 0.16) * H;
    const g = c.createLinearGradient(0, y, 0, y + len);
    const rust = r() < 0.45;
    g.addColorStop(0, rust ? `rgba(120,70,36,${0.2 + r() * 0.25})` : `rgba(12,14,18,${0.15 + r() * 0.25})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x, y, (1 + r() * 3) * (W / 1024), len);
  }

  // Bottom rail: heavier steel angle, scuffed.
  const br = s.bottomRail * my;
  const rail = c.createLinearGradient(0, H - br, 0, H);
  rail.addColorStop(0, '#5a6370');
  rail.addColorStop(0.25, '#2b323b');
  rail.addColorStop(1, '#1d2229');
  c.fillStyle = rail;
  c.fillRect(0, H - br, W, br);
  for (let i = 0; i < 120; i++) {
    c.fillStyle = `rgba(160,150,135,${r() * 0.25})`;
    c.fillRect(r() * W, H - br + r() * br, (2 + r() * 14) * (W / 1024), W / 1024);
  }
  // Lock hasps either side of centre.
  for (const fx of [0.38, 0.62]) {
    const x = fx * W;
    c.fillStyle = '#14181d';
    c.fillRect(x - W * 0.012, H - br * 2.1, W * 0.024, br * 1.6);
    c.fillStyle = 'rgba(200,190,170,0.35)';
    c.fillRect(x - W * 0.012, H - br * 2.1, W * 0.024, W / 1024);
  }

  // Dirt splash near the bottom.
  const dirt = c.createLinearGradient(0, H - br * 5, 0, H);
  dirt.addColorStop(0, 'rgba(30,24,18,0)');
  dirt.addColorStop(1, 'rgba(30,24,18,0.45)');
  c.fillStyle = dirt;
  c.fillRect(0, H - br * 5, W, br * 5);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** Soft radial glow for additive sprites. */
export function glowTexture(size: number) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  const h = size / 2;
  const g = c.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.08, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
