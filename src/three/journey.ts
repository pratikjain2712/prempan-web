/*
 * JOURNEY: one carton, five poses (Received, Scanned, Stored, Picked and
 * packed, Dispatched), one progress band each. Everything is a pure function
 * of scroll progress; `time` only adds a faint camera drift and laser shimmer.
 *
 * Budget (DESIGN.md): ~30 draw calls, < 50k triangles on high. The carton is
 * a simple Lambert box (v1 style); everything else is Lambert/Basic with baked
 * canvas gradients. No shadow maps, no post.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Engine, Moment } from './engine';
import {
  BENCH,
  CARTON,
  CONVEYOR,
  RACK,
  ROLLER_TOP,
  SCAN_TOP,
  SCAN_X,
  TARGET_BAY,
  TARGET_LEVEL,
  TRUCK,
  buildNeighbours,
  buildRollers,
  buildStructure,
  buildTruck,
  deckTop,
  ribbon,
  threadCurve,
} from './journey/build';
import { clamp01, in2, inOut, key, lerp, outBack, sampleCam, sampleScalar, sub, type CamKey } from './journey/anim';
import {
  backdropTexture,
  bandTexture,
  doorTexture,
  floorTexture,
  glowTexture,
  locationTagTexture,
  rng,
  scanLabelTexture,
  shadowTexture,
  shipLabelTexture,
  tapeTexture,
} from './journey/textures';

const SODIUM = new THREE.Color('#FF7A1A');
const FOG_COLOR = new THREE.Color('#060a12');
const { w: W, h: H, d: D } = CARTON;

/* ---------- carton path ---------- */
const X1 = -0.6;
const Y1 = ROLLER_TOP + H / 2;
const C2 = new THREE.Vector3(RACK.x0 + (TARGET_BAY + 0.5) * RACK.bay, Y1, 0);
const CELL_Y = deckTop(TARGET_LEVEL) + H / 2;
const P3 = new THREE.Vector3(C2.x, CELL_Y, RACK.front + 0.7);
const C3 = new THREE.Vector3(C2.x, CELL_Y, (RACK.front + RACK.back) / 2);
const B4 = new THREE.Vector3(BENCH.x - 0.1, BENCH.top + H / 2, BENCH.z);
const T0 = new THREE.Vector3(TRUCK.x, TRUCK.floor + H / 2 + 0.12, TRUCK.rear + 0.5);
const T1 = new THREE.Vector3(TRUCK.x, TRUCK.floor + H / 2, TRUCK.rear - 1.4);

const _a = new THREE.Vector3();
function arc(a: THREE.Vector3, b: THREE.Vector3, t: number, lift: number, out: THREE.Vector3) {
  out.lerpVectors(a, b, t);
  out.y += lift * Math.sin(Math.PI * t);
  return out;
}

/** Truck pull-away offset along z (negative = away from camera). */
const truckDz = (p: number) => -1.8 * in2(sub(p, 0.945, 1.0));

function cartonPose(p: number, pos: THREE.Vector3, rot: THREE.Euler) {
  rot.set(0, 0, 0);
  if (p < 0.2) {
    const l = p / 0.2;
    const d = sub(l, 0, 0.42);
    const b = sub(l, 0.42, 0.56);
    const b2 = sub(l, 0.56, 0.64);
    pos.set(X1, Y1 + 2.6 * (1 - in2(d)) + 0.045 * Math.sin(Math.PI * b) + 0.012 * Math.sin(Math.PI * b2), 0);
    rot.set(0.12 * (1 - d), 0.5 * (1 - d) * (1 - d), 0.16 * (1 - d) - 0.035 * Math.sin(Math.PI * b));
  } else if (p < 0.4) {
    const l = (p - 0.2) / 0.2;
    pos.set(lerp(X1, C2.x, inOut(sub(l, 0.08, 0.86))), Y1, 0);
  } else if (p < 0.6) {
    const l = (p - 0.4) / 0.2;
    arc(C2, P3, inOut(sub(l, 0.03, 0.25)), 0.12, pos);
    const b = inOut(sub(l, 0.25, 0.4));
    if (b > 0) pos.lerpVectors(P3, C3, b);
  } else if (p < 0.8) {
    const l = (p - 0.6) / 0.2;
    pos.lerpVectors(C3, P3, inOut(sub(l, 0, 0.12)));
    const b = inOut(sub(l, 0.12, 0.32));
    if (b > 0) arc(P3, B4, b, 0.35, pos);
    rot.y = -0.25 * b;
  } else {
    const l = (p - 0.8) / 0.2;
    arc(B4, T0, inOut(sub(l, 0, 0.25)), 0.55, pos);
    const b = inOut(sub(l, 0.25, 0.38));
    if (b > 0) pos.lerpVectors(T0, T1, b);
    rot.y = -0.25 * (1 - inOut(sub(l, 0, 0.25)));
    pos.z += truckDz(p);
  }
}

/** Height of whatever surface sits under (x, z). */
function supportY(x: number, z: number, dz: number) {
  if (x > CONVEYOR.x0 && x < CONVEYOR.x1 && Math.abs(z) < 0.45) return ROLLER_TOP + 0.004;
  if (Math.abs(x - C3.x) < 0.5 && z < RACK.front + 0.1 && z > RACK.back) return deckTop(TARGET_LEVEL) + 0.004;
  if (Math.abs(x - BENCH.x) < BENCH.w / 2 && Math.abs(z - BENCH.z) < BENCH.d / 2) return BENCH.top + 0.004;
  if (Math.abs(x - TRUCK.x) < TRUCK.halfW && z < TRUCK.rear + dz) return TRUCK.floor + 0.006;
  return 0.006;
}

/* ---------- camera keys: target, view direction, subject radius ---------- */
const CAM: CamKey[] = [
  key(0.0, [-0.6, 1.2, 0], [0.5, 0.5, 1], 1.55),
  key(0.13, [-0.55, 0.95, 0], [0.62, 0.36, 1], 1.3),
  key(0.22, [-0.35, 0.95, 0], [0.6, 0.36, 1], 1.3),
  key(0.38, [0.6, 0.98, 0], [0.3, 0.32, 1], 1.35),
  key(0.49, [0.95, 1.55, -2.4], [0.42, 0.22, 1], 2.3),
  key(0.585, [1.0, 1.4, -2.7], [0.32, 0.18, 1], 1.9),
  key(0.67, [3.3, 1.1, 0.35], [0.3, 1.0, 0.9], 1.2),
  key(0.79, [3.3, 1.1, 0.4], [0.18, 1.1, 0.8], 1.1),
  key(0.875, [6.5, 1.85, -1.5], [-0.34, 0.2, 1], 2.5),
  key(1.0, [6.6, 1.75, -2.3], [-0.26, 0.18, 1], 3.0),
];

/** Uniform-t reveal of the thread: control point i sits at t = i/8. */
const REVEAL: [number, number][] = [
  [0, 0.7 / 8],
  [0.12, 1 / 8],
  [0.2, 1 / 8],
  [0.38, 2 / 8],
  [0.49, 3 / 8],
  [0.6, 3 / 8],
  [0.664, 5 / 8],
  [0.8, 5 / 8],
  [0.876, 7 / 8],
  [1.0, 1],
];

/**
 * The simple carton from v1: a rounded box with a code-drawn cardboard
 * texture and one cheap Lambert material. No downloads, no normal or
 * roughness maps, so it costs next to nothing on phones.
 */
function cardboardTexture(low: boolean) {
  const n = low ? 128 : 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9c7f5e';
  g.fillRect(0, 0, n, n);
  // faint fibre and tone variation
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * 6; i++) {
    const v = rnd();
    g.fillStyle = v > 0.5 ? 'rgba(255,230,190,0.05)' : 'rgba(60,35,10,0.06)';
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 6, 1);
  }
  // flap seam across the middle and darker worn edges
  g.fillStyle = 'rgba(70,42,15,0.35)';
  g.fillRect(0, n / 2 - 1, n, 2);
  const e = g.createLinearGradient(0, 0, n, 0);
  e.addColorStop(0, 'rgba(60,35,12,0.22)');
  e.addColorStop(0.08, 'rgba(60,35,12,0)');
  e.addColorStop(0.92, 'rgba(60,35,12,0)');
  e.addColorStop(1, 'rgba(60,35,12,0.22)');
  g.fillStyle = e;
  g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function loadCarton(low: boolean) {
  const geometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.035);
  // Rack and truck neighbours are far away: a plain 12-triangle box is enough.
  const plain = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ map: cardboardTexture(low) });
  return { geometry, plain, material };
}

async function fontsReady() {
  try {
    await Promise.race([document.fonts.load('700 40px Manrope'), new Promise((r) => setTimeout(r, 1200))]);
  } catch {
    /* system fallback is fine */
  }
}

export async function create(engine: Engine): Promise<Moment> {
  const low = engine.quality === 'low';
  const reduced = engine.reduced;
  const debug = new URLSearchParams(location.search).has('debug');
  const [carton] = await Promise.all([loadCarton(low), fontsReady()]);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  scene.background = track(backdropTexture());
  scene.fog = new THREE.Fog(FOG_COLOR, 4, 14);

  /* lights: warm sodium key from the left, cool rim from behind right */
  scene.add(new THREE.HemisphereLight(0x2c3a52, 0x06080c, 0.55));
  const keyL = new THREE.DirectionalLight(0xffb377, 2.2);
  keyL.position.set(-5, 6, 3.5);
  const rim = new THREE.DirectionalLight(0x8fb0f0, 1.1);
  rim.position.set(5, 3, -6);
  const fill = new THREE.DirectionalLight(0x9fb2d0, 0.25);
  fill.position.set(2, 1.5, 6);
  scene.add(keyL, rim, fill);

  /* floor: baked texture, unlit */
  const FX0 = -9;
  const FX1 = 13;
  const FZ0 = -9.5;
  const FZ1 = 4.58; // 22 x 14.08 (0.64 aspect)
  const fsize = low ? 512 : 1024;
  const ppu = fsize / (FX1 - FX0);
  const floorTex = track(floorTexture(fsize, (x, z) => [(x - FX0) * ppu, (z - FZ0) * ppu], ppu));
  const floorGeo = track(new THREE.PlaneGeometry(FX1 - FX0, FZ1 - FZ0));
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, track(new THREE.MeshBasicMaterial({ map: floorTex })));
  floor.position.set((FX0 + FX1) / 2, 0, (FZ0 + FZ1) / 2);
  scene.add(floor);

  /* static set */
  const structure = buildStructure();
  const rollers = buildRollers(low);
  scene.add(structure, rollers);

  const neighbourMat = track(new THREE.MeshLambertMaterial({ map: carton.material.map, color: 0x9a948c }));
  const neighbours = buildNeighbours(carton.plain, neighbourMat, low);
  scene.add(neighbours);

  const glowTex = track(glowTexture());
  const additive = (color: THREE.ColorRepresentation, opts: THREE.MeshBasicMaterialParameters = {}) =>
    track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        ...opts,
      }),
    );
  const sprite = (color: THREE.ColorRepresentation, scale: number) => {
    const s = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      ),
    );
    s.scale.setScalar(scale);
    return s;
  };

  /* scanner: head strip, light curtain, line on the carton, line on the rollers */
  const headMat = additive(SODIUM, { opacity: 1 });
  const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.012, 0.9)), headMat);
  head.position.set(SCAN_X, SCAN_TOP - 0.006, 0);
  const curtainMat = additive(SODIUM, { alphaMap: track(bandTexture('curtain')), side: THREE.DoubleSide, opacity: 0.1 });
  const curtain = new THREE.Mesh(track(new THREE.PlaneGeometry(D + 0.5, SCAN_TOP - ROLLER_TOP)), curtainMat);
  curtain.rotation.y = Math.PI / 2;
  curtain.position.set(SCAN_X, (SCAN_TOP + ROLLER_TOP) / 2, 0);
  const ringMat = additive(new THREE.Color('#FF7A1A').multiplyScalar(2.2), { opacity: 1 });
  const ring = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, H + 0.016, D + 0.016)), ringMat);
  ring.position.set(SCAN_X, Y1, 0);
  const rollerLineMat = additive(new THREE.Color('#FF7A1A').multiplyScalar(1.6), { opacity: 0.8 });
  const rollerLine = new THREE.Mesh(track(new THREE.PlaneGeometry(0.012, CONVEYOR.halfZ * 2 - 0.1)), rollerLineMat);
  rollerLine.rotation.set(-Math.PI / 2, 0, 0);
  rollerLine.position.set(SCAN_X, ROLLER_TOP + 0.003, 0);
  scene.add(head, curtain, ring, rollerLine);

  /* rack location tag + cell glow */
  const tagMat = track(new THREE.MeshBasicMaterial({ map: track(locationTagTexture()), toneMapped: false }));
  const tag = new THREE.Mesh(track(new THREE.PlaneGeometry(0.3, 0.094)), tagMat);
  tag.position.set(C3.x, RACK.levels[TARGET_LEVEL] - 0.005, RACK.front + 0.032);
  const tagGlow = sprite(SODIUM, 0.9);
  tagGlow.position.copy(tag.position).add(new THREE.Vector3(0, 0, 0.05));
  const cellGlowMat = additive(SODIUM, { map: glowTex, opacity: 0 });
  const cellGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.4, 1.1)), cellGlowMat);
  cellGlow.position.set(C3.x, CELL_Y + 0.1, RACK.back + 0.05);
  scene.add(tag, tagGlow, cellGlow);

  /* truck */
  const truck = buildTruck(track(doorTexture()), low);
  const tailGlows = truck.tailPos.map((p) => {
    const s = sprite(0xff3a1a, 0.9);
    s.position.copy(p);
    truck.group.add(s);
    return s;
  });
  // A few cartons already loaded at the front of the bed.
  {
    const r = rng(5);
    const n = low ? 6 : 12;
    const inTruck = new THREE.InstancedMesh(carton.plain, neighbourMat, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const s = new THREE.Vector3(0.5, 0.4, 0.45);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.06);
      m.compose(
        new THREE.Vector3(TRUCK.x - 0.78 + col * 0.52, TRUCK.floor + 0.2 + (row % 2) * 0.41, TRUCK.rear - TRUCK.len + 0.35 + Math.floor(row / 2) * 0.47),
        q,
        s,
      );
      inTruck.setMatrixAt(i, m);
      const t = 0.35 + r() * 0.2;
      inTruck.setColorAt(i, c.setRGB(t, t, t));
    }
    truck.group.add(inTruck);
    // Warm work light inside the bed so the interior reads before the doors close.
    const bedGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.6, 2.4)), additive(SODIUM, { map: glowTex, opacity: 0.45 }));
    bedGlow.position.set(TRUCK.x, TRUCK.floor + 1.1, TRUCK.rear - TRUCK.len + 1.6);
    truck.group.add(bedGlow);
  }
  scene.add(truck.group);

  /* the thread */
  const curve = threadCurve();
  const SAMPLES = 500;
  const threadCore = new THREE.Mesh(track(ribbon(curve, SAMPLES, 0.022, 0.008)), additive(new THREE.Color('#FF7A1A').multiplyScalar(1.6), { side: THREE.DoubleSide }));
  const threadGlow = new THREE.Mesh(
    track(ribbon(curve, SAMPLES, 0.3, 0.006)),
    additive(SODIUM, { alphaMap: track(bandTexture('across')), opacity: 0.3, side: THREE.DoubleSide }),
  );
  // Flat floor glow at the thread's leading tip (a camera-facing sprite would be cut by the floor).
  const headGeo = track(new THREE.PlaneGeometry(0.9, 0.9));
  headGeo.rotateX(-Math.PI / 2);
  const threadHead = new THREE.Mesh(headGeo, additive(0xffa24a, { map: glowTex }));
  scene.add(threadGlow, threadCore, threadHead);

  /* the hero carton */
  const box = new THREE.Group();
  const cartonMesh = new THREE.Mesh(carton.geometry, carton.material);
  cartonMesh.scale.set(W, H, D);
  box.add(cartonMesh);
  const scanLabelMat = track(new THREE.MeshLambertMaterial({ map: track(scanLabelTexture()), transparent: true }));
  const scanLabel = new THREE.Mesh(track(new THREE.PlaneGeometry(0.2, 0.125)), scanLabelMat);
  scanLabel.position.set(-0.13, -0.035, D / 2 + 0.003);
  box.add(scanLabel);

  const tapeTex = track(tapeTexture());
  const tapeMat = track(new THREE.MeshLambertMaterial({ map: tapeTex }));
  const TAPE_W = 0.07;
  const tapeGeo = track(new THREE.BoxGeometry(1, 0.003, TAPE_W));
  tapeGeo.translate(0.5, 0, 0);
  const tapeTop = new THREE.Mesh(tapeGeo, tapeMat);
  tapeTop.position.set(-W / 2 - 0.004, H / 2 + 0.003, 0);
  const endGeo = track(new THREE.BoxGeometry(0.003, 1, TAPE_W));
  endGeo.translate(0, -0.5, 0);
  const endMat = track(new THREE.MeshLambertMaterial({ color: 0x1b2638 }));
  const tapeEnds = [-1, 1].map((s) => {
    const e = new THREE.Mesh(endGeo, endMat);
    e.position.set(s * (W / 2 + 0.003), H / 2 + 0.003, 0);
    box.add(e);
    return e;
  });
  box.add(tapeTop);
  const TAPE_REPEAT = (W + 0.008) / 0.26;

  const shipMat = track(new THREE.MeshLambertMaterial({ map: track(shipLabelTexture()), transparent: true }));
  const shipLabel = new THREE.Mesh(track(new THREE.PlaneGeometry(0.21, 0.158)), shipMat);
  shipLabel.rotation.x = -Math.PI / 2;
  box.add(shipLabel);

  const shadowMat = track(new THREE.MeshBasicMaterial({ alphaMap: track(shadowTexture()), color: 0x000000, transparent: true, depthWrite: false }));
  const shadowGeo = track(new THREE.PlaneGeometry(1, 1));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.renderOrder = 1;
  scene.add(box, shadow);

  /* ---------- frame ---------- */
  const tgt = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const rot = new THREE.Euler();
  let aspect = 1;
  let lastP = -1;
  const info = { calls: 0, triangles: 0, progress: 0 };
  if (debug) {
    (window as unknown as { __journeyInfo: typeof info }).__journeyInfo = info;
    (window as unknown as { __journeyScene: THREE.Scene }).__journeyScene = scene;
    scene.onAfterRender = (r) => {
      info.calls = r.info.render.calls;
      info.triangles = r.info.render.triangles;
    };
  }

  const update = (rawP: number, time: number) => {
    // Reduced motion: one settled still per step.
    const p = reduced ? Math.min(0.995, Math.floor(Math.min(rawP, 0.999) * 5) * 0.2 + 0.19) : rawP;
    info.progress = p;
    const t = reduced ? 0 : time;
    const dz = truckDz(p);

    if (p !== lastP) {
      lastP = p;
      /* carton */
      cartonPose(p, pos, rot);
      box.position.copy(pos);
      box.rotation.copy(rot);

      // contact shadow
      const sy = supportY(pos.x, pos.z, dz);
      const gap = Math.max(0, pos.y - H / 2 - sy);
      const k = clamp01(gap / 1.6);
      shadow.position.set(pos.x, sy, pos.z);
      shadow.rotation.y = rot.y;
      shadow.scale.set(W * (1.7 + k * 1.4), 1, D * (1.9 + k * 1.4));
      shadowMat.opacity = 0.85 * Math.pow(1 - k, 1.6);

      /* scan */
      const inScan = p > 0.2 && p < 0.42 ? 1 : 0;
      const overlap = Math.abs(pos.x - SCAN_X) < W / 2 - 0.004 && Math.abs(pos.y - Y1) < 0.01 ? 1 : 0;
      ring.visible = overlap === 1;
      ring.position.y = pos.y;
      curtainMat.opacity = 0.05 + 0.07 * inScan + 0.16 * overlap;
      rollerLine.visible = !overlap;
      const beep = Math.sin(Math.PI * sub(p, 0.33, 0.35));
      headMat.color.copy(SODIUM).multiplyScalar(0.6 + 0.8 * inScan + 1.4 * beep);
      const ls = outBack(sub(p, 0.346, 0.37));
      scanLabel.visible = ls > 0.001;
      scanLabel.scale.setScalar(Math.max(0.001, ls));

      /* store: tag glows while the carton is in its cell */
      const g = sub(p, 0.47, 0.5) * (1 - 0.75 * sub(p, 0.6, 0.63));
      tagMat.color.setScalar(0.22 + 1.1 * g);
      tagGlow.material.opacity = 0.9 * g;
      cellGlowMat.opacity = 0.32 * g;

      /* pack: tape + label */
      const tp = inOut(sub(p, 0.668, 0.7));
      tapeTop.visible = tp > 0.001;
      tapeTop.scale.x = Math.max(0.001, tp * (W + 0.008));
      tapeTex.repeat.x = Math.max(0.001, tp * TAPE_REPEAT);
      tapeEnds[0].scale.y = Math.max(0.001, 0.09 * inOut(sub(p, 0.662, 0.67)));
      tapeEnds[1].scale.y = Math.max(0.001, 0.09 * inOut(sub(p, 0.698, 0.706)));
      tapeEnds.forEach((e) => (e.visible = e.scale.y > 0.002));
      const sl = sub(p, 0.688, 0.71);
      shipLabel.visible = sl > 0;
      shipLabel.position.set(0.13, H / 2 + 0.006 + 0.14 * Math.pow(1 - sl, 2), 0.1);
      shipLabel.rotation.z = 0.5 * (1 - outBack(sl));
      shipMat.opacity = Math.min(1, sl * 3);

      /* dispatch: doors, tail lights, pull away */
      const open = 1.72;
      truck.doorL.rotation.y = -open * (1 - inOut(sub(p, 0.88, 0.915)));
      truck.doorR.rotation.y = open * (1 - inOut(sub(p, 0.89, 0.925)));
      const lit = sub(p, 0.918, 0.94);
      truck.tail.material.color.setScalar(0.12 + 1.6 * lit);
      tailGlows.forEach((s) => {
        s.material.opacity = lit;
        s.scale.setScalar(0.6 + 0.8 * lit);
      });
      truck.group.position.z = dz;

      /* thread */
      const rv = sampleScalar(REVEAL, p);
      const quads = Math.floor(rv * (SAMPLES - 1));
      threadCore.geometry.setDrawRange(0, quads * 6);
      threadGlow.geometry.setDrawRange(0, quads * 6);
      curve.getPoint(rv, _a);
      threadHead.position.set(_a.x, 0.01, _a.z);
      threadHead.visible = rv < 0.999;
    }

    // idle shimmer (time only)
    if (!reduced) {
      threadHead.material.opacity = 0.75 + 0.25 * Math.sin(t * 3.1);
      if (ring.visible) ringMat.opacity = 0.85 + 0.15 * Math.sin(t * 40);
    }

    /* camera: eased keys, distance fitted so the subject fits the short side */
    const r = sampleCam(CAM, p, tgt, dir);
    const portrait = aspect < 1;
    const fov = portrait ? lerp(42, 34, clamp01((aspect - 0.45) / 0.55)) : 34;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const dist = r / (tanH * Math.min(1, aspect));
    if (t) {
      tgt.x += Math.sin(t * 0.31) * 0.015 * r;
      tgt.y += Math.sin(t * 0.23 + 1) * 0.01 * r;
    }
    camera.position.copy(tgt).addScaledVector(dir, dist);
    camera.lookAt(tgt);
    const fog = scene.fog as THREE.Fog;
    fog.near = dist * 0.85;
    fog.far = dist * 0.85 + 9 + r * 2;
  };

  return {
    scene,
    camera,
    update,
    resize(w, h) {
      aspect = w / Math.max(1, h);
      lastP = -1;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      carton.material.map?.dispose();
      carton.material.dispose();
    },
  };
}
