/*
 * Canvas-generated textures for the journey moment. Everything here is drawn
 * in code (no image downloads) and kept <= 1024px.
 */
import * as THREE from 'three';

export const NIGHT = '#080D18';
export const STEEL = '#111B2A';
export const SODIUM = '#FF7A1A';
export const EMBER = '#FFB15C';
export const PAPER = '#F5F7FA';
export const FOG = '#9BA8B8';

const FONT = 'Manrope, system-ui, -apple-system, "Segoe UI", sans-serif';

/** Deterministic PRNG so every load draws the same barcode / floor speckle. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  return { c, g };
}

function tex(c: HTMLCanvasElement, srgb = true, mips = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = mips;
  if (!mips) t.minFilter = THREE.LinearFilter;
  return t;
}

/** Soft white radial falloff (glows, light pools). */
export function glowTexture() {
  const { c, g } = canvas(128, 128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.14)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return tex(c, false);
}

/** Contact shadow: rounded-rectangle blur, black with alpha. */
export function shadowTexture() {
  const { c, g } = canvas(128, 128);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(14px)';
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(30, 30, 68, 68, 10);
  g.fill();
  g.filter = 'none';
  return tex(c, false);
}

/** Alpha falloff across V (ribbons) or a vertical curtain fade. */
export function bandTexture(kind: 'across' | 'curtain') {
  const { c, g } = canvas(64, 64);
  if (kind === 'across') {
    const l = g.createLinearGradient(0, 0, 0, 64);
    l.addColorStop(0, 'rgba(0,0,0,1)');
    l.addColorStop(0.5, 'rgba(255,255,255,1)');
    l.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = l;
    g.fillRect(0, 0, 64, 64);
    // Sharpen the core a little: square the falloff.
    const d = g.getImageData(0, 0, 64, 64);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = d.data[i] / 255;
      const s = Math.round(v * v * 255);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = s;
    }
    g.putImageData(d, 0, 0);
  } else {
    // u across the curtain (fade at both edges), v top (1) -> bottom (0).
    const d = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const u = x / 63;
        const v = 1 - y / 63;
        const edge = Math.sin(Math.PI * u) ** 0.6;
        const vert = 0.35 + 0.65 * v ** 1.6;
        const s = Math.round(255 * edge * vert);
        const i = (y * 64 + x) * 4;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = s;
        d.data[i + 3] = 255;
      }
    g.putImageData(d, 0, 0);
  }
  return tex(c, false);
}

/** Page-matched backdrop: dark navy pooling to black at the edges. */
export function backdropTexture() {
  const { c, g } = canvas(256, 256);
  const l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#04070d');
  l.addColorStop(0.55, '#0a1220');
  l.addColorStop(1, '#05080f');
  g.fillStyle = l;
  g.fillRect(0, 0, 256, 256);
  const r = g.createRadialGradient(128, 150, 10, 128, 150, 180);
  r.addColorStop(0, 'rgba(30,44,66,0.55)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return tex(c, true, false);
}

function barcode(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  let cx = x;
  const unit = w / 120;
  g.fillStyle = '#0b1220';
  // guard bars
  const bars: number[] = [1, 1, 1, 1];
  while (bars.reduce((a, b) => a + b, 0) < 112) bars.push(1 + Math.floor(r() * 3));
  bars.push(1, 1, 1, 1);
  let ink = true;
  for (const b of bars) {
    if (ink) g.fillRect(cx, y, b * unit, h);
    cx += b * unit;
    ink = !ink;
  }
}

/** Inbound scan label: paper, PREMPAN, barcode. Generic, no data. */
export function scanLabelTexture() {
  const { c, g } = canvas(512, 320);
  g.fillStyle = '#eef1f5';
  g.fillRect(0, 0, 512, 320);
  g.fillStyle = '#0b1220';
  g.font = `700 44px ${FONT}`;
  g.textBaseline = 'alphabetic';
  g.fillText('PREMPAN', 34, 70);
  g.font = `500 26px ${FONT}`;
  g.fillStyle = '#4a5566';
  g.fillText('Inbound', 34, 108);
  g.fillStyle = SODIUM;
  g.fillRect(400, 38, 78, 10);
  barcode(g, 34, 132, 444, 120, 7);
  g.fillStyle = '#4a5566';
  g.font = `500 22px ${FONT}`;
  g.fillText('Scanned and registered', 34, 292);
  g.strokeStyle = '#c9d0da';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 508, 316);
  return tex(c);
}

/** Outbound shipping label: header band, address placeholders, barcode. */
export function shipLabelTexture() {
  const { c, g } = canvas(512, 384);
  g.fillStyle = '#f3f5f8';
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#0d1626';
  g.fillRect(0, 0, 512, 78);
  g.fillStyle = PAPER;
  g.font = `700 40px ${FONT}`;
  g.fillText('PREMPAN', 26, 54);
  g.fillStyle = SODIUM;
  g.beginPath();
  g.arc(470, 39, 12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#5b6677';
  g.font = `600 22px ${FONT}`;
  g.fillText('Ship to', 26, 116);
  g.fillStyle = '#c3cad5';
  for (let i = 0; i < 3; i++) g.fillRect(26, 130 + i * 24, [300, 250, 190][i], 12);
  g.fillStyle = '#5b6677';
  g.fillText('From', 360, 116);
  g.fillStyle = '#c3cad5';
  for (let i = 0; i < 2; i++) g.fillRect(360, 130 + i * 24, [120, 90][i], 12);
  g.fillStyle = '#d7dce4';
  g.fillRect(0, 214, 512, 3);
  barcode(g, 26, 236, 460, 110, 31);
  g.strokeStyle = '#c9d0da';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 508, 380);
  return tex(c);
}

/** Branded packing tape: dark steel with a faint repeated wordmark. One repeat. */
export function tapeTexture() {
  const { c, g } = canvas(256, 64);
  g.fillStyle = '#1b2638';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(255,177,92,0.85)';
  g.fillRect(0, 4, 256, 3);
  g.fillRect(0, 57, 256, 3);
  g.fillStyle = 'rgba(200,210,224,0.75)';
  g.font = `700 26px ${FONT}`;
  g.textBaseline = 'middle';
  g.fillText('PREMPAN', 34, 33);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Rack location tag: glows when the carton is stored. */
export function locationTagTexture() {
  const { c, g } = canvas(256, 80);
  g.fillStyle = '#0d1524';
  g.fillRect(0, 0, 256, 80);
  g.fillStyle = SODIUM;
  g.fillRect(0, 0, 8, 80);
  g.fillStyle = EMBER;
  g.font = `700 40px ${FONT}`;
  g.textBaseline = 'middle';
  g.fillText('B 04 02', 32, 42);
  return tex(c);
}

/**
 * Truck rear doors: one 1024 canvas, left door in u 0..0.49, right door in
 * u 0.51..1, a plain interior swatch at u 0.5.
 */
export function doorTexture() {
  const { c, g } = canvas(1024, 1024);
  g.fillStyle = '#121c2b';
  g.fillRect(0, 0, 1024, 1024);
  const door = (x0: number, w: number, mark: boolean) => {
    const l = g.createLinearGradient(0, 0, 0, 1024);
    l.addColorStop(0, '#2c3b52');
    l.addColorStop(0.6, '#243248');
    l.addColorStop(1, '#1a2638');
    g.fillStyle = l;
    g.fillRect(x0, 0, w, 1024);
    // corrugation ribs
    for (let y = 40; y < 1000; y += 48) {
      g.fillStyle = 'rgba(255,255,255,0.035)';
      g.fillRect(x0 + 18, y, w - 36, 6);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x0 + 18, y + 6, w - 36, 5);
    }
    // frame edge
    g.strokeStyle = 'rgba(155,168,184,0.22)';
    g.lineWidth = 6;
    g.strokeRect(x0 + 6, 6, w - 12, 1012);
    // lock rods
    for (const f of [0.3, 0.72]) {
      const rx = x0 + w * f;
      g.fillStyle = '#3b4a60';
      g.fillRect(rx - 7, 20, 14, 984);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(rx - 5, 20, 3, 984);
      g.fillStyle = '#4b5b72';
      g.fillRect(rx - 16, 560, 32, 70);
      for (const y of [120, 900]) g.fillRect(rx - 14, y, 28, 26);
    }
    // conspicuity strip near the bottom
    for (let x = x0 + 18; x < x0 + w - 18; x += 56) {
      g.fillStyle = 'rgba(255,177,92,0.55)';
      g.fillRect(x, 958, 26, 14);
      g.fillStyle = 'rgba(245,247,250,0.4)';
      g.fillRect(x + 28, 958, 26, 14);
    }
    if (mark) {
      g.fillStyle = 'rgba(205,214,226,0.8)';
      g.font = `300 78px ${FONT}`;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '6px';
      g.fillText('PREMPAN', x0 + w / 2, 330);
      (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
      g.fillStyle = SODIUM;
      g.fillRect(x0 + w / 2 - 40, 392, 80, 5);
      g.textAlign = 'left';
    }
  };
  door(0, 502, true);
  door(522, 502, false);
  g.fillStyle = '#0d1420';
  g.fillRect(502, 0, 20, 1024);
  return tex(c);
}

/**
 * Baked floor: dark sealed concrete with faint speckle, warm light pools at
 * each station and soft ambient-occlusion pads under the fixtures.
 * `toUV(x, z)` maps world xz to canvas px.
 */
export function floorTexture(
  size: number,
  toPx: (x: number, z: number) => [number, number],
  pxPerUnit: number,
) {
  const w = size;
  const h = Math.round(size * 0.64);
  const { c, g } = canvas(w, h);
  g.fillStyle = '#0b121e';
  g.fillRect(0, 0, w, h);
  const r = rng(3);
  // speckle
  for (let i = 0; i < w * h * 0.02; i++) {
    const v = r();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  const pool = (x: number, z: number, rad: number, col: string) => {
    const [px, py] = toPx(x, z);
    const gr = g.createRadialGradient(px, py, 0, px, py, rad * pxPerUnit);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  };
  const pad = (x0: number, z0: number, x1: number, z1: number, blur: number, a: number) => {
    const [ax, ay] = toPx(x0, z0);
    const [bx, by] = toPx(x1, z1);
    g.filter = `blur(${Math.max(1, blur * pxPerUnit)}px)`;
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    g.filter = 'none';
  };
  pool(-0.4, 0.2, 3.2, 'rgba(255,140,60,0.16)');
  pool(3.4, 0.5, 2.4, 'rgba(255,150,70,0.12)');
  pool(6.8, 0.2, 3.0, 'rgba(255,140,60,0.10)');
  pool(0.5, -3.0, 6.0, 'rgba(90,120,170,0.07)');
  // AO pads
  pad(-2.7, -0.45, 1.7, 0.45, 0.25, 0.45);
  pad(-4.6, -3.7, 4.6, -2.5, 0.3, 0.55);
  pad(2.55, 0.0, 4.25, 0.8, 0.2, 0.4);
  pad(5.6, -6.2, 8.0, -1.0, 0.35, 0.6);
  // faint painted aisle lines
  g.fillStyle = 'rgba(155,168,184,0.07)';
  for (const z of [-2.15, 1.6]) {
    const [ax, ay] = toPx(-8, z);
    const [bx] = toPx(5.2, z);
    g.fillRect(ax, ay - 2, bx - ax, 4);
  }
  return tex(c);
}
