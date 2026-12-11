/**
 * FloatingDashboard: an illustrative inventory panel floating in space.
 *
 * A thin steel-and-glass slab (1.8 x 1.1 m, bevelled) with a soft sodium edge
 * light; its screen is drawn once to a CanvasTexture (Manrope) and revealed
 * by a small shader (rows one by one, bars growing, donut sweeping), so
 * scrolling never redraws the canvas. Three cards float in front at
 * different depths for parallax.
 *
 * Honesty: the panel carries an "Example view" tag and generic sample rows;
 * no percentages, no company figures, and never the word "live".
 *
 * Draw calls: edge glow, slab, screen, 3 cards = 6.
 */
import * as THREE from 'three';
import { forwardRef, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useAssetModel } from '../core/useAssetModel';
import { useScene, useScrub } from '../core/SceneContext';
import { QUALITY } from '../core/quality';
import { BRAND } from '../core/palette';
import { glowBlending } from '../network/space';

export type FloatingDashboardProps = JSX.IntrinsicElements['group'] & {
  /**
   * 0..1: panel slides in, rows appear one by one, charts grow, cards float
   * in. A number, or a ref read every frame (no re-render while scrolling).
   * Undefined follows the scene's scroll progress.
   */
  reveal?: number | MutableRefObject<number>;
  /** Row to highlight (0..3); -1 or undefined for none. */
  highlightRow?: number;
};

// ---------------------------------------------------------------- layout
const PW = 1.8;
const PH = 1.1;
const DEPTH = 0.028;
const BEVEL = 0.01;
const RADIUS = 0.05;
/** Screen canvas in layout px (scaled to the real canvas size). */
const CW = 1024;
const CH = Math.round((CW * PH) / PW); // 626
const TEX_W = QUALITY === 'high' ? 1024 : 512;
const PAD = 44;
const COL = 616; // left column right edge
const ROW_Y0 = 176;
const ROW_H = 70;
const ROWS = [
  { sku: 'SKU-A01', desc: 'Carton, 12 units', batch: 'B-07', qty: '48', status: 'In stock' },
  { sku: 'SKU-A02', desc: 'Carton, 6 units', batch: 'B-07', qty: '36', status: 'Picking' },
  { sku: 'SKU-B14', desc: 'Polybag, single', batch: 'B-11', qty: '120', status: 'In stock' },
  { sku: 'SKU-C07', desc: 'Master carton', batch: 'B-02', qty: '12', status: 'Dispatched' },
] as const;
const STATUS_COLOR: Record<string, string> = { 'In stock': BRAND.fog, Picking: BRAND.ember, Dispatched: BRAND.sodium };
const RACK = { x: PAD, y: ROW_Y0 + ROW_H * 4 + 38, cols: 16, rows: 2, cell: 22, gap: 6 };
const CHART = { x: COL + 40, y: 150, w: CW - PAD - (COL + 40), top: 196, base: 312 };
const DONUT = { cx: COL + 40 + 74, cy: 470, r: 64, w: 15 };
const FOOT_Y = CH - 40;

const FONT = 'Manrope, Inter, system-ui, sans-serif';
const font = (w: number, px: number) => `${w} ${px}px ${FONT}`;

function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

function barcode(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  let cx = x;
  const unit = w / 120;
  while (cx < x + w - unit * 3) {
    const bw = (1 + Math.floor(r() * 3)) * unit;
    g.fillRect(cx, y, bw, h);
    cx += bw + (1 + Math.floor(r() * 2)) * unit;
  }
}

/** Screen content on a transparent canvas (the glass ground is drawn by the shader). */
function drawScreen(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, CW, CH);
  g.textBaseline = 'alphabetic';

  // Header
  g.fillStyle = BRAND.paper;
  g.font = font(600, 32);
  g.fillText('Stock overview', PAD, 84);
  const tw = g.measureText('Stock overview').width;
  g.font = font(600, 14);
  const tag = 'Example view';
  const tagW = g.measureText(tag).width + 26;
  rrect(g, PAD + tw + 18, 62, tagW, 28, 14);
  g.fillStyle = 'rgba(255,122,26,0.14)';
  g.fill();
  g.strokeStyle = 'rgba(255,122,26,0.65)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = BRAND.ember;
  g.fillText(tag, PAD + tw + 31, 81);
  // right: zone selector and period
  g.font = font(500, 15);
  const sel = 'All zones';
  const selW = g.measureText(sel).width + 52;
  rrect(g, CW - PAD - selW, 60, selW, 32, 8);
  g.fillStyle = 'rgba(255,255,255,0.04)';
  g.fill();
  g.strokeStyle = 'rgba(155,168,184,0.28)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = BRAND.fog;
  g.fillText(sel, CW - PAD - selW + 16, 81);
  g.beginPath();
  const ax = CW - PAD - 22;
  g.moveTo(ax - 5, 73);
  g.lineTo(ax, 79);
  g.lineTo(ax + 5, 73);
  g.strokeStyle = BRAND.fog;
  g.lineWidth = 1.6;
  g.stroke();
  // divider
  g.fillStyle = 'rgba(155,168,184,0.16)';
  g.fillRect(PAD, 114, CW - PAD * 2, 1);

  // Table head
  const cx = { sku: PAD + 18, batch: PAD + 236, qty: PAD + 382, status: PAD + 410 };
  g.font = font(600, 12);
  g.fillStyle = 'rgba(155,168,184,0.8)';
  const head = (s: string, x: number, align: CanvasTextAlign = 'left') => {
    g.textAlign = align;
    g.fillText(s.toUpperCase().split('').join(String.fromCharCode(8202)), x, 154);
  };
  head('SKU', cx.sku);
  head('Batch', cx.batch);
  head('On hand', cx.qty, 'right');
  head('Status', cx.status);
  g.textAlign = 'left';

  // Rows
  ROWS.forEach((row, i) => {
    const y = ROW_Y0 + i * ROW_H;
    rrect(g, PAD, y, COL - PAD, ROW_H - 10, 10);
    g.fillStyle = 'rgba(255,255,255,0.035)';
    g.fill();
    const mid = y + (ROW_H - 10) / 2;
    g.fillStyle = BRAND.paper;
    g.font = font(600, 19);
    g.fillText(row.sku, cx.sku, mid - 2);
    g.fillStyle = BRAND.fog;
    g.font = font(400, 13);
    g.fillText(row.desc, cx.sku, mid + 17);
    g.font = font(500, 16);
    g.fillText(row.batch, cx.batch, mid + 6);
    g.fillStyle = BRAND.paper;
    g.font = font(600, 18);
    g.textAlign = 'right';
    g.fillText(row.qty, cx.qty, mid + 7);
    g.textAlign = 'left';
    // status pill
    const col = STATUS_COLOR[row.status];
    g.font = font(600, 13);
    const sw = g.measureText(row.status).width + 38;
    rrect(g, cx.status, mid - 14, sw, 28, 14);
    g.fillStyle = row.status === 'In stock' ? 'rgba(155,168,184,0.12)' : row.status === 'Picking' ? 'rgba(255,177,92,0.13)' : 'rgba(255,122,26,0.15)';
    g.fill();
    g.beginPath();
    g.arc(cx.status + 15, mid, 4, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
    g.fillStyle = row.status === 'In stock' ? BRAND.paper : col;
    g.fillText(row.status, cx.status + 26, mid + 5);
  });

  // Rack occupancy strip (generic pattern, no numbers)
  g.font = font(600, 12);
  g.fillStyle = 'rgba(155,168,184,0.8)';
  g.fillText('RACK MAP · ZONE A'.split('').join(String.fromCharCode(8202)), RACK.x, RACK.y - 14);
  const r = rng(29);
  for (let j = 0; j < RACK.rows; j++)
    for (let i = 0; i < RACK.cols; i++) {
      const x = RACK.x + i * (RACK.cell + RACK.gap);
      const y = RACK.y + j * (RACK.cell + RACK.gap);
      const v = r();
      rrect(g, x, y, RACK.cell, RACK.cell, 4);
      g.fillStyle = v > 0.72 ? 'rgba(255,122,26,0.85)' : v > 0.3 ? 'rgba(155,168,184,0.38)' : 'rgba(155,168,184,0.08)';
      g.fill();
    }

  // Right column: movement bars
  g.fillStyle = 'rgba(155,168,184,0.8)';
  g.font = font(600, 12);
  g.fillText('MOVEMENT THIS WEEK'.split('').join(String.fromCharCode(8202)), CHART.x, CHART.y);
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const hs = [0.46, 0.62, 0.54, 0.8, 0.7, 0.38, 0.28];
  const bw = 22;
  const step = (CHART.w - bw) / 6;
  g.fillStyle = 'rgba(155,168,184,0.14)';
  for (let k = 0; k < 3; k++) g.fillRect(CHART.x, CHART.top + ((CHART.base - CHART.top) * k) / 3, CHART.w, 1);
  days.forEach((d, i) => {
    const x = CHART.x + i * step;
    const h = (CHART.base - CHART.top) * hs[i];
    const grad = g.createLinearGradient(0, CHART.base - h, 0, CHART.base);
    const hot = i === 3;
    grad.addColorStop(0, hot ? BRAND.sodium : 'rgba(245,247,250,0.75)');
    grad.addColorStop(1, hot ? 'rgba(255,122,26,0.35)' : 'rgba(155,168,184,0.22)');
    rrect(g, x, CHART.base - h, bw, h, [6, 6, 2, 2] as unknown as number);
    g.fillStyle = grad;
    g.fill();
    g.fillStyle = BRAND.fog;
    g.font = font(500, 13);
    g.textAlign = 'center';
    g.fillText(d, x + bw / 2, CHART.base + 24);
    g.textAlign = 'left';
  });

  // Donut: stock by status (generic proportions, no numbers)
  g.fillStyle = 'rgba(155,168,184,0.8)';
  g.font = font(600, 12);
  g.fillText('STOCK BY STATUS'.split('').join(String.fromCharCode(8202)), CHART.x, DONUT.cy - DONUT.r - 30);
  const segs = [
    { f: 0.58, c: 'rgba(245,247,250,0.82)', label: 'In stock' },
    { f: 0.26, c: BRAND.ember, label: 'Picking' },
    { f: 0.16, c: BRAND.sodium, label: 'Dispatched' },
  ];
  let a0 = -Math.PI / 2;
  g.lineWidth = DONUT.w;
  g.lineCap = 'butt';
  g.beginPath();
  g.arc(DONUT.cx, DONUT.cy, DONUT.r, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(155,168,184,0.1)';
  g.stroke();
  for (const s of segs) {
    const a1 = a0 + s.f * Math.PI * 2;
    g.beginPath();
    g.arc(DONUT.cx, DONUT.cy, DONUT.r, a0 + 0.03, a1 - 0.03);
    g.strokeStyle = s.c;
    g.stroke();
    a0 = a1;
  }
  segs.forEach((s, i) => {
    const y = DONUT.cy - 26 + i * 28;
    const x = DONUT.cx + DONUT.r + 40;
    g.beginPath();
    g.arc(x, y - 5, 5, 0, Math.PI * 2);
    g.fillStyle = s.c;
    g.fill();
    g.fillStyle = BRAND.paper;
    g.font = font(500, 15);
    g.fillText(s.label, x + 16, y);
  });

  // Footer
  g.fillStyle = 'rgba(155,168,184,0.16)';
  g.fillRect(PAD, FOOT_Y - 28, CW - PAD * 2, 1);
  g.fillStyle = 'rgba(155,168,184,0.75)';
  g.font = font(500, 13);
  g.fillText('Illustrative sample data for an example view', PAD, FOOT_Y);
  g.textAlign = 'right';
  g.fillText('PREMPAN', CW - PAD, FOOT_Y);
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- cards
type Card = { w: number; h: number; uv: [number, number, number, number]; draw: (g: CanvasRenderingContext2D, w: number, h: number) => void };
const AW = 1024;
const AH = 512;
/** Card sizes in metres; px per metre in the atlas. */
const PPM = 760;

function cardGround(g: CanvasRenderingContext2D, w: number, h: number) {
  rrect(g, 2, 2, w - 4, h - 4, 18);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(24,36,56,0.94)');
  grad.addColorStop(1, 'rgba(12,19,32,0.94)');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(245,247,250,0.16)';
  g.lineWidth = 2;
  g.stroke();
  // top highlight
  g.save();
  g.clip();
  const sh = g.createLinearGradient(0, 0, 0, h * 0.5);
  sh.addColorStop(0, 'rgba(255,255,255,0.07)');
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, w, h * 0.5);
  g.restore();
}

const CARDS: Card[] = [
  {
    // Order packed
    w: 0.5,
    h: 0.17,
    uv: [0, 0, 0, 0],
    draw(g, w, h) {
      cardGround(g, w, h);
      const r = h * 0.26;
      const cx = h * 0.5;
      g.beginPath();
      g.arc(cx, h / 2, r, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,122,26,0.16)';
      g.fill();
      g.strokeStyle = BRAND.sodium;
      g.lineWidth = 3;
      g.stroke();
      g.beginPath();
      g.moveTo(cx - r * 0.42, h / 2 + 1);
      g.lineTo(cx - r * 0.08, h / 2 + r * 0.36);
      g.lineTo(cx + r * 0.48, h / 2 - r * 0.34);
      g.strokeStyle = BRAND.ember;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke();
      g.fillStyle = BRAND.paper;
      g.font = font(600, 30);
      g.fillText('Order packed', h * 0.92, h * 0.47);
      g.fillStyle = BRAND.fog;
      g.font = font(500, 19);
      g.fillText('3 cartons · label printed', h * 0.92, h * 0.47 + 30);
    },
  },
  {
    // Scan card with barcode
    w: 0.42,
    h: 0.26,
    uv: [0, 0, 0, 0],
    draw(g, w, h) {
      cardGround(g, w, h);
      const p = 22;
      g.fillStyle = BRAND.fog;
      g.font = font(600, 15);
      g.fillText('SCAN'.split('').join(String.fromCharCode(8202)), p, 38);
      g.beginPath();
      g.arc(w - p - 6, 33, 6, 0, Math.PI * 2);
      g.fillStyle = BRAND.sodium;
      g.fill();
      // barcode on a paper chip
      rrect(g, p, 54, w - p * 2, h * 0.42, 8);
      g.fillStyle = 'rgba(245,247,250,0.94)';
      g.fill();
      g.fillStyle = '#16181d';
      barcode(g, p + 14, 66, w - p * 2 - 28, h * 0.42 - 24, 7);
      // scan line
      g.fillStyle = 'rgba(255,122,26,0.9)';
      g.fillRect(p + 4, 54 + h * 0.21, w - p * 2 - 8, 2.5);
      g.fillStyle = BRAND.paper;
      g.font = font(600, 22);
      g.fillText('SKU-A01', p, h - 26);
      g.fillStyle = BRAND.ember;
      g.font = font(600, 17);
      g.textAlign = 'right';
      g.fillText('Scanned', w - p, h - 27);
      g.textAlign = 'left';
    },
  },
  {
    // Location pill
    w: 0.4,
    h: 0.1,
    uv: [0, 0, 0, 0],
    draw(g, w, h) {
      rrect(g, 2, 2, w - 4, h - 4, (h - 4) / 2);
      g.fillStyle = 'rgba(17,27,42,0.94)';
      g.fill();
      g.strokeStyle = 'rgba(255,177,92,0.45)';
      g.lineWidth = 2;
      g.stroke();
      // pin icon
      const cx = h * 0.5;
      g.beginPath();
      g.arc(cx, h * 0.44, h * 0.15, Math.PI, 0);
      g.lineTo(cx, h * 0.76);
      g.closePath();
      g.fillStyle = BRAND.sodium;
      g.fill();
      g.beginPath();
      g.arc(cx, h * 0.44, h * 0.06, 0, Math.PI * 2);
      g.fillStyle = BRAND.night;
      g.fill();
      g.fillStyle = BRAND.paper;
      g.font = font(600, 22);
      g.fillText('Batch B-07', h * 0.92, h * 0.6);
      const bw = g.measureText('Batch B-07').width;
      g.fillStyle = BRAND.fog;
      g.font = font(500, 19);
      g.fillText('·  Rack C2', h * 0.92 + bw + 12, h * 0.6);
    },
  },
];

/** Pack the cards into one atlas (simple shelf packing in layout px). */
function layoutAtlas() {
  let x = 0;
  let y = 0;
  let shelf = 0;
  const pos: [number, number, number, number][] = [];
  for (const c of CARDS) {
    const w = Math.ceil(c.w * PPM);
    const h = Math.ceil(c.h * PPM);
    if (x + w > AW) {
      x = 0;
      y += shelf + 4;
      shelf = 0;
    }
    pos.push([x, y, w, h]);
    c.uv = [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
    x += w + 4;
    shelf = Math.max(shelf, h);
  }
  return pos;
}
const ATLAS_POS = layoutAtlas();

function drawAtlas(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, AW, AH);
  CARDS.forEach((c, i) => {
    const [x, y, w, h] = ATLAS_POS[i];
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    c.draw(g, w, h);
    g.restore();
  });
}

// ---------------------------------------------------------------- shaders
const SCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const f = (n: number) => n.toFixed(1);
const SCREEN_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uReveal, uHi, uHiAmt, uOpacity, uTime;
  uniform vec3 uNight, uSteel, uSodium;
  varying vec2 vUv;
  float ramp(float a, float b) { return smoothstep(a, b, uReveal); }
  float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 px = vec2(vUv.x * ${f(CW)}, (1.0 - vUv.y) * ${f(CH)});
    // rounded glass ground
    float d = sdBox(px - vec2(${f(CW / 2)}, ${f(CH / 2)}), vec2(${f(CW / 2)}, ${f(CH / 2)}), 22.0);
    float inside = 1.0 - smoothstep(-1.0, 0.5, d);
    float edge = 1.0 - smoothstep(0.0, 2.0, abs(d + 1.5));
    vec3 ground = mix(uSteel, uNight, smoothstep(0.0, ${f(CH)}, px.y) * 0.85);
    // faint sodium bloom from the lower left corner
    ground += uSodium * 0.06 * exp(-length((px - vec2(0.0, ${f(CH)})) / vec2(520.0, 360.0)));
    float groundA = 0.9;

    // Reveal masks per region; rows also slide in from the left.
    float m = 1.0;
    vec2 sp = px;
    if (px.y < 118.0) m = ramp(0.06, 0.2);
    else if (px.x < ${f(COL + 10)}) {
      if (px.y < ${f(ROW_Y0 - 4)}) m = ramp(0.14, 0.26);
      else if (px.y < ${f(ROW_Y0 + ROW_H * 4)}) {
        float i = clamp(floor((px.y - ${f(ROW_Y0)}) / ${f(ROW_H)}), 0.0, 3.0);
        float s = 0.18 + i * 0.08;
        m = ramp(s, s + 0.12);
        sp.x -= (1.0 - m) * 26.0;
      } else if (px.y < ${f(FOOT_Y - 30)}) {
        float s = 0.46 + px.x / ${f(COL)} * 0.2;
        m = ramp(s, s + 0.06);
      } else m = ramp(0.7, 0.85);
    } else {
      if (px.y < ${f(CHART.top - 12)}) m = ramp(0.28, 0.38);
      else if (px.y < ${f(CHART.base + 34)}) {
        float g = ramp(0.3, 0.62);
        float lim = mix(${f(CHART.base)}, ${f(CHART.top - 4)}, g);
        m = px.y > ${f(CHART.base + 2)} ? ramp(0.3, 0.42) : step(lim, px.y);
      } else if (px.y < ${f(FOOT_Y - 30)}) {
        if (px.x < ${f(DONUT.cx + DONUT.r + 24)} && px.y > ${f(DONUT.cy - DONUT.r - 22)}) {
          vec2 q = px - vec2(${f(DONUT.cx)}, ${f(DONUT.cy)});
          float ang = fract(atan(q.x, -q.y) / 6.28318);
          float sw = ramp(0.42, 0.8);
          m = smoothstep(ang - 0.01, ang + 0.01, sw);
        } else m = ramp(0.5, 0.7);
      } else m = ramp(0.7, 0.85);
    }
    vec4 tex = texture2D(map, vec2(sp.x / ${f(CW)}, 1.0 - sp.y / ${f(CH)}));

    // Highlighted row: sodium wash and an accent bar.
    float hi = 0.0;
    if (uHi >= 0.0) {
      float y0 = ${f(ROW_Y0)} + uHi * ${f(ROW_H)};
      float inRow = step(y0, px.y) * step(px.y, y0 + ${f(ROW_H - 10)}) * step(${f(PAD)}, px.x) * step(px.x, ${f(COL)});
      hi = inRow * uHiAmt * ramp(0.4, 0.6);
      float bar = step(px.x, ${f(PAD + 4)}) * inRow;
      ground = mix(ground, uSodium, hi * (0.16 + 0.84 * bar));
    }

    // A slow light sweep across the glass.
    float sweep = exp(-pow((vUv.x + vUv.y * 0.6 - fract(uTime * 0.05) * 3.0 + 0.6) / 0.08, 2.0)) * 0.03;
    vec3 col = ground + sweep + vec3(edge * 0.08);
    float ta = tex.a * m;
    col = mix(col, tex.rgb, ta);
    gl_FragColor = vec4(col, inside * max(groundA, ta) * uOpacity);
  }`;

/** Edge light: a thin sodium line on the bevel plus a soft spill outside it. */
const EDGE_FRAG = /* glsl */ `
  uniform float uOpacity, uTime;
  uniform vec2 uSize;
  varying vec2 vUv;
  float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  vec4 glowOut(vec3 c) { c = max(c, 0.0); return vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0)); }
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float d = sdBox(p, vec2(${(PW / 2).toFixed(3)}, ${(PH / 2).toFixed(3)}), ${RADIUS.toFixed(3)});
    // brighter along the bottom and left, fading towards the top right
    float bias = clamp(0.55 - p.y / ${PH.toFixed(3)} * 0.9 - p.x / ${PW.toFixed(3)} * 0.35, 0.12, 1.0);
    float travel = 0.75 + 0.25 * sin(uTime * 0.7 + p.x * 2.0 - p.y * 3.0);
    float line = exp(-pow(d / 0.0035, 2.0));
    float spill = d > 0.0 ? exp(-d / 0.07) * 0.32 : 0.0;
    vec3 sodium = vec3(1.0, 0.478, 0.102);
    vec3 ember = vec3(1.0, 0.694, 0.361);
    vec3 c = mix(sodium, ember, line * 0.6) * (line * 1.1 + spill) * bias * travel;
    gl_FragColor = glowOut(c * uOpacity);
  }`;

// ---------------------------------------------------------------- component
/** A hex colour as raw sRGB components (no linear conversion). */
const srgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const FloatingDashboard = forwardRef<THREE.Group, FloatingDashboardProps>(function FloatingDashboard(
  { reveal, highlightRow, ...rest },
  ref,
) {
  const glb = useAssetModel('dashboard');
  if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <DashboardBody ref={ref} reveal={reveal} highlightRow={highlightRow} {...rest} />;
});

/** Card placement: x, y, z offset (m) in panel space, tilt, appear-at. */
const CARD_PLACE: { p: [number, number, number]; ry: number; at: number }[] = [
  { p: [0.6, -0.5, 0.26], ry: -0.06, at: 0.56 },
  { p: [-0.8, -0.3, 0.4], ry: 0.12, at: 0.64 },
  { p: [0.62, 0.57, 0.16], ry: -0.04, at: 0.72 },
];

const DashboardBody = forwardRef<THREE.Group, FloatingDashboardProps>(function DashboardBody({ reveal, highlightRow, ...rest }, ref) {
  const { reduced } = useScene();
  const res = useMemo(() => {
    const high = QUALITY === 'high';
    // Screen texture
    const sc = document.createElement('canvas');
    sc.width = TEX_W;
    sc.height = Math.round((TEX_W * CH) / CW);
    const sg = sc.getContext('2d')!;
    const screenTex = new THREE.CanvasTexture(sc);
    // Raw sRGB: the screen shader composites in display space, like a 2D canvas.
    screenTex.anisotropy = high ? 8 : 2;
    // Card atlas
    const ac = document.createElement('canvas');
    ac.width = high ? AW : AW / 2;
    ac.height = high ? AH : AH / 2;
    const ag = ac.getContext('2d')!;
    const atlasTex = new THREE.CanvasTexture(ac);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.anisotropy = high ? 8 : 2;
    const draw = () => {
      sg.setTransform(sc.width / CW, 0, 0, sc.width / CW, 0, 0);
      drawScreen(sg);
      ag.setTransform(ac.width / AW, 0, 0, ac.width / AW, 0, 0);
      drawAtlas(ag);
      screenTex.needsUpdate = true;
      atlasTex.needsUpdate = true;
    };
    draw();

    // Slab: rounded rectangle, bevelled, front cap at z = 0.
    const shape = new THREE.Shape();
    const w = PW / 2 - BEVEL;
    const h = PH / 2 - BEVEL;
    const r = RADIUS - BEVEL * 0.5;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h, w, -h + r);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);
    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: high ? 4 : 2,
      curveSegments: high ? 8 : 4,
    });
    slabGeo.translate(0, 0, -(DEPTH + BEVEL));
    const slabParams = { color: '#1a2638', transparent: true, opacity: 1 };
    const slabMat = high
      ? new THREE.MeshStandardMaterial({ ...slabParams, metalness: 0.75, roughness: 0.32 })
      : new THREE.MeshLambertMaterial(slabParams);

    // Screen
    const screenGeo = new THREE.PlaneGeometry(PW - BEVEL * 2, PH - BEVEL * 2);
    const screenMat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: screenTex },
        uReveal: { value: 0 },
        uHi: { value: -1 },
        uHiAmt: { value: 0 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uNight: { value: srgb(BRAND.night) },
        uSteel: { value: srgb(BRAND.steel) },
        uSodium: { value: srgb(BRAND.sodium) },
      },
      vertexShader: SCREEN_VERT,
      fragmentShader: SCREEN_FRAG,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    // Edge light
    const EW = PW + 0.5;
    const EH = PH + 0.5;
    const edgeGeo = new THREE.PlaneGeometry(EW, EH);
    const edgeMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uSize: { value: new THREE.Vector2(EW, EH) } },
      vertexShader: SCREEN_VERT,
      fragmentShader: EDGE_FRAG,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    glowBlending(edgeMat);

    // Cards
    const cards = CARDS.map((c) => {
      const g = new THREE.PlaneGeometry(c.w, c.h);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const [u0, v0, u1, v1] = c.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
      const m = new THREE.MeshBasicMaterial({ map: atlasTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
      return { g, m };
    });

    return {
      draw,
      screenTex,
      atlasTex,
      slabGeo,
      slabMat,
      screenGeo,
      screenMat,
      edgeGeo,
      edgeMat,
      cards,
      dispose() {
        [screenTex, atlasTex, slabGeo, slabMat, screenGeo, screenMat, edgeGeo, edgeMat].forEach((o) => o.dispose());
        cards.forEach((c) => (c.g.dispose(), c.m.dispose()));
      },
    };
  }, []);
  useEffect(() => () => res.dispose(), [res]);

  // Redraw once Manrope is ready (the first draw may use a fallback face).
  useEffect(() => {
    let alive = true;
    const fonts = document.fonts;
    if (!fonts) return;
    Promise.all([400, 500, 600].map((w) => fonts.load(`${w} 20px Manrope`)))
      .catch(() => undefined)
      .then(() => fonts.ready)
      .then(() => alive && res.draw());
    return () => {
      alive = false;
    };
  }, [res]);

  const inner = useRef<THREE.Group>(null);
  const cardRefs = useRef<(THREE.Mesh | null)[]>([]);
  const slab = useRef<THREE.Mesh>(null);
  const hiTarget = highlightRow ?? -1;
  const hiState = useRef({ row: -1, amt: 0 });

  useScrub((p, t, dt) => {
    const rv = reveal === undefined ? (reduced ? 1 : smooth(0, 0.78, p)) : typeof reveal === 'number' ? reveal : reveal.current;
    const R = clamp01(rv);
    const g = inner.current;
    if (!g) return;
    // Panel: slide up and settle its tilt.
    const k = smooth(0, 0.24, R);
    g.position.set(0, -0.18 * (1 - k) + Math.sin(t * 0.55) * 0.012, -0.25 * (1 - k));
    g.rotation.set(0.04 + 0.12 * (1 - k) + Math.sin(t * 0.4) * 0.006, -0.2 - 0.25 * (1 - k) + Math.sin(t * 0.3) * 0.01, 0);
    const u = res.screenMat.uniforms;
    u.uReveal.value = R;
    u.uOpacity.value = k;
    u.uTime.value = t;
    res.edgeMat.uniforms.uOpacity.value = smooth(0.02, 0.3, R);
    res.edgeMat.uniforms.uTime.value = t;
    res.slabMat.opacity = k * k;
    if (slab.current) slab.current.visible = k > 0.001;
    // Highlight: fade out, move, fade in.
    const hs = hiState.current;
    const a = reduced ? 1 : Math.min(1, dt * 8);
    if (hs.row !== hiTarget) {
      hs.amt += (0 - hs.amt) * a;
      if (hs.amt < 0.03 || hs.row < 0) hs.row = hiTarget;
    } else hs.amt += ((hiTarget >= 0 ? 1 : 0) - hs.amt) * a;
    u.uHi.value = hs.row;
    u.uHiAmt.value = hs.amt;
    // Cards float in at staggered depths.
    CARD_PLACE.forEach((c, i) => {
      const m = cardRefs.current[i];
      if (!m) return;
      const e = smooth(c.at, c.at + 0.18, R);
      const bob = Math.sin(t * (0.7 + i * 0.17) + i * 2.1) * 0.014;
      m.position.set(c.p[0] + (1 - e) * 0.06 * (c.p[0] > 0 ? 1 : -1), c.p[1] + bob - (1 - e) * 0.05, c.p[2] * (0.3 + 0.7 * e));
      m.rotation.set(0, c.ry, 0);
      (m.material as THREE.MeshBasicMaterial).opacity = e;
      m.visible = e > 0.001;
    });
  });

  return (
    <group ref={ref} {...rest}>
      <group ref={inner}>
        <mesh geometry={res.edgeGeo} material={res.edgeMat} position-z={0.004} renderOrder={3} />
        <mesh ref={slab} geometry={res.slabGeo} material={res.slabMat} renderOrder={1} />
        <mesh geometry={res.screenGeo} material={res.screenMat} position-z={0.002} renderOrder={2} />
        {res.cards.map((c, i) => (
          <mesh
            key={i}
            ref={(m) => (cardRefs.current[i] = m)}
            geometry={c.g}
            material={c.m}
            renderOrder={4 + i}
          />
        ))}
      </group>
    </group>
  );
});
