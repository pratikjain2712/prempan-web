/*
 * The six dashboard panels: their content is drawn ONCE from demo.ts into a
 * single canvas atlas (one 1024 x 640 cell per panel on desktop, 512 x 320
 * on phones), and each panel is one quad with a small glass shader that
 * reveals that content with uniforms (no per-frame canvas work):
 *
 *   glass    translucent navy ground, a faint reflection band that slides
 *            with the view, fresnel sheen at grazing angles (desktop), an
 *            inner bevel highlight
 *   edge     a thin sodium edge line (brighter along the bottom and when in
 *            focus) and a soft spill just outside it
 *   unfold   the panel opens from a line of light: the rounded rectangle the
 *            shader draws grows in width (ux) then height (uy)
 *   reveal   header and tag, table head, rows one by one (sliding in), then
 *            the small bars / step tracks / barcodes grow left to right
 *   dissolve the panel breaks into a hex field of dots that fade at random,
 *            as it settles onto the India dot map
 *
 * Every number shown comes from demo.ts; bar lengths and step tracks are
 * derived from those values, nothing else. Each panel carries the
 * DEMO_LABEL tag. No "live", no percentages, no product names.
 */
import * as THREE from 'three';
import { QUALITY } from '../../core/quality';
import { BRAND } from '../../core/palette';
import { DEMO_LABEL, PANELS, type DemoPanel } from './demo';
import { PANEL } from './layout';

const HI = QUALITY === 'high';
const N = PANELS.length;

/* ------------------------------------------------------------ canvas layout (px) */

export const LW = 1024;
export const LH = 640;
const PAD = 56;
const HEAD_END = 176;
const THEAD_Y = 222;
const ROW_Y0 = 244;
const ROW_H = 98;
const ROW_BOX = 84;
const VX0 = LW - PAD - 214;
const VX1 = LW - PAD - 18;
const COL_X0 = PAD + 22;
const COL_X1 = VX0 - 28;
const FOOT_LINE = 560;
const FOOT_Y = 600;

const FONT = 'Manrope, Inter, system-ui, sans-serif';
const font = (w: number, px: number) => `${w} ${px}px ${FONT}`;
const spaced = (s: string) => s.toUpperCase().split('').join(String.fromCharCode(8202));

function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483646 || 1;
}
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Stage sequences used to draw step tracks (stage index from the data). */
const STEPS: string[][] = [
  ['Unloading', 'Checked', 'Loaded'],
  ['Received', 'Picking', 'Packed', 'Ready'],
  ['Scheduled', 'Loading', 'Handed over'],
];
const stepsOf = (v: string) => {
  for (const s of STEPS) {
    const i = s.indexOf(v);
    if (i >= 0) return { i, n: s.length };
  }
  return null;
};
const isNum = (s: string) => /^[\d,]+$/.test(s);
const num = (s: string) => Number(s.replace(/,/g, ''));

type Viz = { kind: 'bar'; f: number } | { kind: 'steps'; i: number; n: number } | { kind: 'code'; seed: number } | null;

/** What small graphic each row gets, derived only from the panel's own values. */
function vizFor(p: DemoPanel): Viz[] {
  const last = p.head.length - 1;
  if (p.rows.every((r) => isNum(r[last]))) {
    const max = Math.max(...p.rows.map((r) => num(r[last])));
    return p.rows.map((r) => ({ kind: 'bar', f: num(r[last]) / max }));
  }
  const st = p.rows.map((r) => stepsOf(r[last]));
  if (st.every(Boolean)) return st.map((s) => ({ kind: 'steps', i: s!.i, n: s!.n }));
  return p.rows.map((r) => ({ kind: 'code', seed: hashStr(r[0]) }));
}

function pill(g: CanvasRenderingContext2D, text: string, x: number, mid: number, tone: 'done' | 'busy' | 'wait') {
  g.font = font(600, 20);
  const w = g.measureText(text).width + 44;
  rrect(g, x, mid - 17, w, 34, 17);
  g.fillStyle = tone === 'busy' ? 'rgba(255,122,26,0.16)' : tone === 'done' ? 'rgba(245,247,250,0.08)' : 'rgba(155,168,184,0.08)';
  g.fill();
  g.strokeStyle = tone === 'busy' ? 'rgba(255,122,26,0.55)' : 'rgba(155,168,184,0.22)';
  g.lineWidth = 1.5;
  g.stroke();
  g.beginPath();
  g.arc(x + 17, mid, 4.5, 0, Math.PI * 2);
  g.fillStyle = tone === 'busy' ? BRAND.sodium : tone === 'done' ? BRAND.paper : BRAND.fog;
  g.fill();
  g.fillStyle = tone === 'busy' ? BRAND.ember : tone === 'done' ? BRAND.paper : BRAND.fog;
  g.fillText(text, x + 30, mid + 7);
}

function drawPanel(g: CanvasRenderingContext2D, p: DemoPanel, idx: number) {
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  // header: index, title, purpose, demonstration tag
  g.fillStyle = BRAND.sodium;
  g.font = font(700, 20);
  g.fillText(String(idx + 1).padStart(2, '0'), PAD, 86);
  g.fillStyle = BRAND.paper;
  g.font = font(600, 40);
  g.fillText(p.name, PAD + 40, 88);
  g.fillStyle = BRAND.fog;
  g.font = font(400, 21);
  g.fillText(p.about, PAD + 40, 128);
  g.font = font(600, 17);
  const tw = g.measureText(DEMO_LABEL).width + 30;
  const tx = LW - PAD - tw;
  rrect(g, tx, 58, tw, 34, 17);
  g.fillStyle = 'rgba(255,122,26,0.12)';
  g.fill();
  g.strokeStyle = 'rgba(255,177,92,0.7)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = BRAND.ember;
  g.fillText(DEMO_LABEL, tx + 15, 81);
  g.fillStyle = 'rgba(155,168,184,0.18)';
  g.fillRect(PAD, HEAD_END - 4, LW - PAD * 2, 1.5);

  // columns: measure, then share the free width
  const cols = p.head.length;
  const widths = p.head.map((h, c) => {
    g.font = font(600, 26);
    const w = Math.max(...p.rows.map((r) => (c === 0 ? g.measureText(r[c]).width : stepsOf(r[c]) ? g.measureText(r[c]).width + 44 : g.measureText(r[c]).width * 0.95)));
    g.font = font(600, 15);
    return Math.max(w, g.measureText(spaced(h)).width);
  });
  const free = Math.max(0, COL_X1 - COL_X0 - widths.reduce((a, b) => a + b, 0));
  const gap = free / Math.max(1, cols - 1);
  const xs: number[] = [];
  let x = COL_X0;
  widths.forEach((w) => {
    xs.push(x);
    x += w + gap;
  });
  const numeric = p.head.map((_, c) => p.rows.every((r) => isNum(r[c])));
  const status = p.head.map((_, c) => p.rows.every((r) => stepsOf(r[c])));

  // table head
  g.font = font(600, 15);
  g.fillStyle = 'rgba(155,168,184,0.85)';
  p.head.forEach((h, c) => {
    g.textAlign = numeric[c] ? 'right' : 'left';
    g.fillText(spaced(h), numeric[c] ? xs[c] + widths[c] : xs[c], THEAD_Y);
  });
  g.textAlign = 'left';
  if (!numeric[cols - 1]) g.fillText(spaced(status[cols - 1] ? 'Stage' : 'Barcode'), VX0, THEAD_Y);

  // rows
  const viz = vizFor(p);
  p.rows.forEach((row, i) => {
    // (the row's background plate is drawn by the shader, so the graphic can grow over it)
    const y = ROW_Y0 + i * ROW_H;
    const mid = y + ROW_BOX / 2;
    row.forEach((v, c) => {
      if (status[c]) {
        const s = stepsOf(v)!;
        pill(g, v, xs[c], mid, s.i === s.n - 1 ? 'done' : s.i === 0 ? 'wait' : 'busy');
        return;
      }
      if (c === 0) {
        g.fillStyle = BRAND.paper;
        g.font = font(600, 26);
      } else if (numeric[c]) {
        g.fillStyle = BRAND.paper;
        g.font = font(600, 26);
      } else {
        g.fillStyle = 'rgba(214,222,232,0.92)';
        g.font = font(500, 24);
      }
      // direction gets a small arrow
      if (v === 'Inbound' || v === 'Outbound') {
        const ax = xs[c] + 8;
        const up = v === 'Outbound';
        g.beginPath();
        g.moveTo(ax, mid + (up ? 7 : -7));
        g.lineTo(ax, mid + (up ? -8 : 8));
        g.moveTo(ax - 6, mid + (up ? -2 : 2));
        g.lineTo(ax, mid + (up ? -8 : 8));
        g.lineTo(ax + 6, mid + (up ? -2 : 2));
        g.strokeStyle = up ? BRAND.sodium : BRAND.ember;
        g.lineWidth = 2.5;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.stroke();
        g.fillText(v, xs[c] + 24, mid + 9);
        return;
      }
      g.textAlign = numeric[c] ? 'right' : 'left';
      g.fillText(v, numeric[c] ? xs[c] + widths[c] : xs[c], mid + 9);
      g.textAlign = 'left';
    });
    // small graphic, drawn full; the shader grows it left to right
    const vz = viz[i];
    const vw = VX1 - VX0;
    if (vz?.kind === 'bar') {
      rrect(g, VX0, mid - 6, vw, 12, 6);
      g.fillStyle = 'rgba(155,168,184,0.12)';
      g.fill();
      const grad = g.createLinearGradient(VX0, 0, VX0 + vw * vz.f, 0);
      grad.addColorStop(0, 'rgba(255,122,26,0.55)');
      grad.addColorStop(1, BRAND.ember);
      rrect(g, VX0, mid - 6, Math.max(12, vw * vz.f), 12, 6);
      g.fillStyle = grad;
      g.fill();
    } else if (vz?.kind === 'steps') {
      const sg = 8;
      const sw = (vw - sg * (vz.n - 1)) / vz.n;
      for (let k = 0; k < vz.n; k++) {
        rrect(g, VX0 + k * (sw + sg), mid - 5, sw, 10, 5);
        g.fillStyle = k < vz.i ? 'rgba(255,177,92,0.6)' : k === vz.i ? BRAND.sodium : 'rgba(155,168,184,0.14)';
        g.fill();
      }
    } else if (vz?.kind === 'code') {
      const r = rng(vz.seed);
      g.fillStyle = 'rgba(232,237,243,0.85)';
      let cx = VX0;
      const unit = vw / 96;
      while (cx < VX1 - unit * 3) {
        const bw = (1 + Math.floor(r() * 3)) * unit;
        g.fillRect(cx, mid - 20, bw, 40);
        cx += bw + (1 + Math.floor(r() * 2)) * unit;
      }
    }
  });

  // footer: wordmark and the tour position
  g.fillStyle = 'rgba(155,168,184,0.16)';
  g.fillRect(PAD, FOOT_LINE, LW - PAD * 2, 1.5);
  g.fillStyle = 'rgba(155,168,184,0.8)';
  g.font = font(600, 15);
  g.fillText(spaced('Prempan'), PAD, FOOT_Y);
  g.fillStyle = 'rgba(155,168,184,0.6)';
  g.font = font(500, 15);
  g.fillText('Example view', PAD + 112, FOOT_Y);
  for (let k = 0; k < N; k++) {
    const cx = LW - PAD - (N - 1 - k) * 20 - 5;
    g.beginPath();
    g.arc(cx, FOOT_Y - 5, k === idx ? 5 : 3.5, 0, Math.PI * 2);
    g.fillStyle = k === idx ? BRAND.sodium : 'rgba(155,168,184,0.35)';
    g.fill();
  }
}

/** Draw all panels into the atlas (call once, and again when the web font is ready). */
export function drawAtlas(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const s = c.width / LW;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  PANELS.forEach((p, i) => {
    g.setTransform(s, 0, 0, s, 0, i * LH * s);
    g.save();
    g.beginPath();
    g.rect(0, 0, LW, LH);
    g.clip();
    drawPanel(g, p, i);
    g.restore();
  });
}

export function createAtlas() {
  const c = document.createElement('canvas');
  const w = HI ? 1024 : 512;
  c.width = w;
  c.height = (w / LW) * LH * N;
  drawAtlas(c);
  const tex = new THREE.CanvasTexture(c);
  // raw sRGB: the panel shader composites in display space, like a 2D canvas
  tex.anisotropy = HI ? 8 : 2;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { canvas: c, tex, redraw: () => (drawAtlas(c), (tex.needsUpdate = true)) };
}

/* ------------------------------------------------------------ glass shader */

/** Extra quad around the panel for the outer edge spill (m). */
export const MARGIN = 0.09;
const QW = PANEL.w + MARGIN * 2;
const QH = PANEL.h + MARGIN * 2;
const f = (n: number) => n.toFixed(4);

const srgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vView;
varying float vFacing;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vFacing = dot(n, vView);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uV0, uUx, uUy, uReveal, uFocus, uDim, uDissolve, uOpacity, uTime;
// 0 desktop .. 1 phones: brighter glass, stronger edge, higher text contrast for the small view
uniform float uLift;
uniform vec3 uNight, uSteel, uSodium, uEmber, uPaper, uFog;
varying vec2 vUv;
varying vec3 vView;
varying float vFacing;
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float ramp(float a, float b) { return smoothstep(a, b, uReveal); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = (vUv - 0.5) * vec2(${f(QW)}, ${f(QH)});
  vec2 hb = vec2(${f(PANEL.w / 2)} * max(uUx, 0.004), ${f(PANEL.h / 2)} * max(uUy, 0.0025));
  float r = min(0.028, hb.y);
  float d = sdBox(p, hb, r);
  float aa = fwidth(d) * 0.8 + 0.0004;
  float inside = 1.0 - smoothstep(-aa, aa, d);
  float lx = p.x / ${f(PANEL.w)} + 0.5;
  float ly = p.y / ${f(PANEL.h)} + 0.5;

  // glass ground
  vec3 col = mix(uNight, uSteel * 1.25, 0.35 + 0.65 * ly);
  col += uSodium * 0.07 * exp(-length(vec2(lx, ly * 0.7)) * 3.0);
  float ga = 0.66 + 0.16 * uFocus;
  col = mix(col, uSteel * 1.8 + vec3(0.035, 0.045, 0.065), 0.32 * uLift);
  ga += 0.14 * uLift;
#ifdef HI
  float fres = pow(1.0 - clamp(abs(vFacing), 0.0, 1.0), 3.0);
  col += vec3(0.55, 0.65, 0.8) * fres * 0.35;
  ga += fres * 0.25;
  // a soft reflection band that slides as the view changes
  float bandT = lx * 0.75 + ly * 0.55 + vView.x * 0.9 - vView.y * 0.4;
  col += vec3(0.8, 0.86, 0.95) * 0.035 * smoothstep(0.32, 0.0, abs(bandT - 0.75));
#endif
  col += vec3(1.0) * 0.03 * smoothstep(0.55, 1.0, ly);
  // inner bevel highlight, brighter at the top
  col += mix(uFog, uPaper, ly) * exp(-pow((d + 0.005) / 0.0028, 2.0)) * (0.12 + 0.18 * ly) * inside;

  // content with its reveal
  vec2 px = vec2(lx * ${f(LW)}, (1.0 - ly) * ${f(LH)});
  float m = 1.0;
  vec2 sp = px;
  if (px.y < ${f(HEAD_END)}) m = ramp(0.0, 0.22);
  else if (px.y < ${f(ROW_Y0 - 4)}) m = ramp(0.12, 0.32);
  else if (px.y < ${f(ROW_Y0 + ROW_H * 3)}) {
    float i = clamp(floor((px.y - ${f(ROW_Y0)}) / ${f(ROW_H)}), 0.0, 2.0);
    float s = 0.22 + i * 0.12;
    m = ramp(s, s + 0.2);
    sp.x -= (1.0 - m) * 30.0;
    if (px.x > ${f(VX0 - 6)} && px.x < ${f(VX1 + 8)}) {
      float g = ramp(0.45 + i * 0.1, 0.78 + i * 0.08);
      m *= step(px.x, mix(${f(VX0 - 6)}, ${f(VX1 + 8)}, g));
      sp.x = px.x;
    }
  } else m = ramp(0.7, 0.95);
  // row plates (faint), sliding in with their rows
  if (px.y > ${f(ROW_Y0)} && px.y < ${f(ROW_Y0 + ROW_H * 3)}) {
    float i = clamp(floor((px.y - ${f(ROW_Y0)}) / ${f(ROW_H)}), 0.0, 2.0);
    vec2 rc = vec2(${f(LW / 2)}, ${f(ROW_Y0)} + i * ${f(ROW_H)} + ${f(ROW_BOX / 2)});
    float rd = sdBox(px - rc, vec2(${f(LW / 2 - PAD)}, ${f(ROW_BOX / 2)}), 12.0);
    float rm = ramp(0.22 + i * 0.12, 0.42 + i * 0.12) * uUy * inside;
    col += vec3(0.9, 0.93, 0.97) * 0.035 * (1.0 - smoothstep(-1.0, 1.0, rd)) * rm;
  }
  vec4 tex = texture2D(map, vec2(sp.x / ${f(LW)}, uV0 + (1.0 - sp.y / ${f(LH)}) * ${f(1 / N)}));
  float inPanel = step(0.0, lx) * step(lx, 1.0) * step(0.0, ly) * step(ly, 1.0);
  float ta = tex.a * m * inside * inPanel * uUy * mix(0.62 + 0.38 * uDim, 0.88 + 0.12 * uDim, uLift);
  col = mix(col, min(tex.rgb * (1.0 + 0.3 * uLift), vec3(1.0)), ta);
  float alpha = ga * inside;

  // sodium edge line and spill
  float bias = 0.45 + 0.55 * (1.0 - ly) + 0.15 * (1.0 - lx);
  float hot = 1.0 + 2.0 * (1.0 - uUy);
  float line = exp(-pow(d / 0.0016, 2.0)) * bias * (0.5 + 0.6 * uFocus) * hot * (1.0 + 0.7 * uLift);
  float spill = (d > 0.0 ? exp(-d / 0.018) * 0.16 + exp(-d / 0.06) * 0.05 : 0.0) * bias * (0.3 + 0.7 * uFocus) * hot * (1.0 + 0.5 * uLift);
  vec3 glow = mix(uSodium, uEmber, clamp(line * 0.5, 0.0, 1.0)) * (line + spill);
  col += glow * inside;
  alpha = max(alpha, clamp(line + spill, 0.0, 1.0));
  col = mix(glow / max(alpha, 0.001), col, inside);

  // dissolve into a field of dots
  if (uDissolve > 0.0) {
    float cell = 0.026;
    vec2 g = p / cell;
    float row = floor(g.y);
    g.x += mod(row, 2.0) * 0.5;
    vec2 id = vec2(floor(g.x), row);
    vec2 q = fract(g) - 0.5;
    float h = hash(id);
    float dotm = smoothstep(0.32, 0.18, length(q));
    float a = smoothstep(0.0, 0.45, uDissolve);
    float keep = 1.0 - smoothstep(h * 0.5 + 0.35, h * 0.5 + 0.5, uDissolve);
    vec3 dc = mix(uFog, uEmber, step(0.86, h) * 0.8);
    float inner = max(inside, step(d, 0.0));
    col = mix(col, dc, a);
    alpha = mix(alpha, dotm * inner * (0.3 + 0.3 * h), a) * keep;
  }

  gl_FragColor = vec4(col, alpha * uOpacity);
}`;

export function panelMaterial(tex: THREE.Texture, i: number) {
  return new THREE.ShaderMaterial({
    defines: HI ? { HI: '' } : {},
    uniforms: {
      map: { value: tex },
      uV0: { value: 1 - (i + 1) / N },
      uUx: { value: 0 },
      uUy: { value: 0 },
      uReveal: { value: 0 },
      uFocus: { value: 0 },
      uDim: { value: 1 },
      uDissolve: { value: 0 },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uLift: { value: 0 },
      uNight: { value: srgb(BRAND.night) },
      uSteel: { value: srgb(BRAND.steel) },
      uSodium: { value: srgb(BRAND.sodium) },
      uEmber: { value: srgb(BRAND.ember) },
      uPaper: { value: srgb(BRAND.paper) },
      uFog: { value: srgb(BRAND.fog) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function panelGeometry() {
  return new THREE.PlaneGeometry(QW, QH);
}
