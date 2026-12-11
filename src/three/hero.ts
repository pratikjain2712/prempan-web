/*
 * Opening moment: one godown bay at night. The roller shutter (stencilled
 * PREMPAN) rolls up into its hood, sodium light spills over wet concrete, and
 * the camera pushes into the opening until warm light fills the frame.
 *
 * Everything is procedural (no assets). Lighting is analytic in small custom
 * shaders (see hero/shaders.ts); no three.js lights, no shadows.
 * Progress map: 0-0.15 hold · 0.15-0.7 shutter rises · 0.6-1 dolly into light.
 */
import * as THREE from 'three';
import type { Engine, Moment } from './engine';
import { BAY, beamGeometry, interior, shutterGeometry, solids } from './hero/geometry';
import {
  coneMaterial,
  fadeMaterial,
  floorMaterial,
  interiorMaterial,
  sharedUniforms,
  shutterMaterial,
  skyMaterial,
  solidMaterial,
  spillGlowMaterial,
  wallMaterial,
} from './hero/shaders';
import { glowTexture, shutterTexture } from './hero/textures';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function create(engine: Engine): Moment {
  const low = engine.quality === 'low';
  const reduced = engine.reduced;
  const { halfW, doorH, wallTop, lampX, lampY, lampZ, shutterZ } = BAY;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 120);
  scene.add(camera);

  const U = sharedUniforms();
  U.uHalfW.value = halfW;
  U.uDoorH.value = doorH;
  U.uLampPos.value[0].set(-lampX, lampY, lampZ);
  U.uLampPos.value[1].set(lampX, lampY, lampZ);
  const lampAxis = new THREE.Vector3(0, -1, 0.32).normalize();
  U.uLampAxis.value.copy(lampAxis);

  const disposables: { dispose(): void }[] = [];
  const add = <T extends THREE.Object3D>(o: T, order = 0) => {
    o.renderOrder = order;
    scene.add(o);
    if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
      disposables.push(o.geometry, o.material as THREE.Material);
    }
    return o;
  };

  // Sky: a far backdrop plane.
  const sky = add(new THREE.Mesh(new THREE.PlaneGeometry(260, 70), skyMaterial()), -1);
  sky.position.set(0, 30, -60);

  // Corrugated wall (hole for the door is discarded in the shader).
  const wall = add(new THREE.Mesh(new THREE.PlaneGeometry(50, wallTop), wallMaterial(U)));
  wall.position.set(0, wallTop / 2, 0);

  // Wet apron.
  const floorGeo = new THREE.PlaneGeometry(60, 40);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, 0, 20);
  add(new THREE.Mesh(floorGeo, floorMaterial(U)));

  // Trims, hood, lamps, bollards (one merged mesh).
  add(new THREE.Mesh(solids(low), solidMaterial(U)));

  // Roller shutter.
  const shutterSpec = { width: halfW * 2 + 0.14, height: doorH + 0.14, slats: 40, letter: 0.6, textY: 2.45, bottomRail: 0.12 };
  const shutterTex = shutterTexture(low ? 512 : 1024, shutterSpec, Math.min(8, engine.renderer.capabilities.getMaxAnisotropy()));
  disposables.push(shutterTex);
  const shutterMat = shutterMaterial(U, shutterTex);
  shutterMat.uniforms.uHide.value = doorH + 0.01;
  const shutter = add(new THREE.Mesh(shutterGeometry(shutterSpec.width, shutterSpec.height, shutterSpec.slats, shutterSpec.bottomRail), shutterMat));
  shutter.position.z = shutterZ;

  // Interior (warm haze, rack silhouettes).
  const inMat = interiorMaterial(U);
  add(new THREE.Mesh(interior(low), inMat));

  // Light cones under the wall-packs.
  const coneLen = 4.6;
  const coneGeo = new THREE.CylinderGeometry(0.16, 1.35, coneLen, 28, 1, true);
  const coneMat = coneMaterial(U);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), lampAxis);
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(coneGeo, coneMat);
    c.quaternion.copy(q);
    c.position.set(s * lampX, lampY, lampZ).addScaledVector(lampAxis, coneLen / 2 + 0.02);
    add(c, 2);
  }

  // Lamp glow sprites (core + halo).
  const glow = glowTexture(low ? 64 : 128);
  disposables.push(glow);
  const sodium = new THREE.Color('#ff7a1a');
  const ember = new THREE.Color('#ffb15c');
  const sprites: { core: THREE.Sprite; halo: THREE.Sprite }[] = [];
  for (const s of [-1, 1]) {
    const mk = (color: THREE.Color, opacity: number, scale: number) => {
      const m = new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(m);
      sp.position.set(s * lampX, lampY - 0.07, lampZ + 0.06);
      sp.scale.setScalar(scale);
      return add(sp, 3);
    };
    sprites.push({ core: mk(ember, 1, 1.1), halo: mk(sodium, 0.5, 3.6) });
  }

  // Spill glow on the apron, growing with the opening.
  const spillGeo = new THREE.BufferGeometry();
  {
    const zr = 9;
    const v = [-halfW, 0.012, 0.05, halfW, 0.012, 0.05, -halfW - 3.2, 0.012, zr, halfW + 3.2, 0.012, zr];
    spillGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    spillGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    spillGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    spillGeo.setIndex([0, 2, 1, 1, 2, 3]);
  }
  const spillMat = spillGlowMaterial(U, 'floor');
  add(new THREE.Mesh(spillGeo, spillMat), 1);

  // Haze shaft out of the opening.
  const beamMat = spillGlowMaterial(U, 'beam');
  const beam = add(new THREE.Mesh(beamGeometry(halfW, doorH, 7), beamMat), 1);

  // Dust in the lamp cones (idle motion only).
  let dustMat: THREE.ShaderMaterial | null = null;
  if (!low) {
    const N = 220;
    const p = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    let s = 17;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const lx = i % 2 ? lampX : -lampX;
      const t = 0.08 + r() * 0.85;
      const rad = (0.16 + (1.35 - 0.16) * t) * Math.sqrt(r()) * 0.9;
      const a = r() * Math.PI * 2;
      side.set(1, 0, 0);
      up.crossVectors(lampAxis, side).normalize();
      const pt = new THREE.Vector3(lx, lampY, lampZ).addScaledVector(lampAxis, t * coneLen).addScaledVector(side, Math.cos(a) * rad).addScaledVector(up, Math.sin(a) * rad);
      p.set([pt.x, pt.y, pt.z], i * 3);
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    dustMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCol: { value: ember }, uScale: { value: 1 }, uLampPos: U.uLampPos },
      vertexShader: /* glsl */ `
attribute float seed;
uniform float uTime;
uniform float uScale;
uniform vec3 uLampPos[2];
varying float vA;
void main(){
  vec3 p = position;
  float ph = seed * 6.2831;
  p += vec3(sin(uTime * 0.21 + ph) * 0.12, sin(uTime * 0.13 + ph * 1.7) * 0.18 - 0.04 * mod(uTime * 0.05 + seed, 1.0), cos(uTime * 0.17 + ph) * 0.1);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = min(distance(p, uLampPos[0]), distance(p, uLampPos[1]));
  vA = (0.25 + 0.5 * seed) * exp(-d * 0.45) * (0.6 + 0.4 * sin(uTime * (0.6 + seed) + ph));
  gl_PointSize = uScale * (1.2 + seed * 1.6) / -mv.z;
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uCol;
varying float vA;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vA;
  gl_FragColor = vec4(uCol * a, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    add(new THREE.Points(g, dustMat), 2);
  }

  // Warm frame the dolly ends in.
  const fadeMat = fadeMaterial();
  const fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fadeMat);
  fade.frustumCulled = false;
  fade.renderOrder = 10;
  camera.add(fade);
  disposables.push(fade.geometry, fadeMat);

  // Camera framing, interpolated between portrait and landscape.
  const frame = {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    fov: 38,
  };
  const wide = { pos: new THREE.Vector3(1.6, 1.05, 11.2), look: new THREE.Vector3(-1.75, 2.75, 0), fov: 40 };
  const tall = { pos: new THREE.Vector3(0.6, 0.9, 13), look: new THREE.Vector3(-0.2, 5.6, 0), fov: 62 };
  const endPos = new THREE.Vector3(0, 2.0, -1.8);
  const endLook = new THREE.Vector3(0, 1.9, -14);
  let aspect = 1.6;
  const setFrame = (a: number) => {
    aspect = a;
    const t = smooth(0.62, 1.25, a);
    frame.pos.lerpVectors(tall.pos, wide.pos, t);
    frame.look.lerpVectors(tall.look, wide.look, t);
    frame.fov = THREE.MathUtils.lerp(tall.fov, wide.fov, t);
    fadeMat.uniforms.uAspect.value = a;
  };
  setFrame(aspect);

  const pA = new THREE.Vector3();
  const lA = new THREE.Vector3();
  const drift = new THREE.Vector3(-0.3, 0.05, -1.4);

  const debug = new URLSearchParams(location.search).has('debug');
  const info = { calls: 0, triangles: 0, points: 0, progress: 0 };
  if (debug) {
    (window as unknown as { __heroInfo: typeof info }).__heroInfo = info;
    scene.onAfterRender = (r) => {
      info.calls = r.info.render.calls;
      info.triangles = r.info.render.triangles;
      info.points = r.info.render.points;
    };
  }

  const update = (p: number, time: number) => {
    info.progress = p;
    // Shutter: 0.15 -> 0.7
    const open = smooth(0.15, 0.7, p);
    const leak = 0.035;
    const openH = leak + open * (doorH - leak);
    U.uOpenH.value = openH;
    shutter.position.y = openH;
    const o2 = Math.sqrt(open);
    U.uSpillI.value = 0.35 + 9 * o2;
    U.uSpillRefl.value = 0.6 + 5.5 * o2;
    spillMat.uniforms.uI.value = 0.06 + 0.55 * o2;
    spillMat.uniforms.uReach.value = 0.35 + 1.4 * open;
    beam.scale.y = Math.max(openH / doorH, 0.01);

    // Camera
    const a = smooth(0, 0.62, p);
    pA.copy(frame.pos).addScaledVector(drift, a);
    lA.copy(frame.look).addScaledVector(drift, a * 0.6);
    const d = inOut(clamp01((p - 0.6) / 0.4));
    camera.position.lerpVectors(pA, endPos, d);
    const look = lA.lerp(endLook, d);
    camera.lookAt(look);
    const fov = THREE.MathUtils.lerp(frame.fov, Math.min(frame.fov + 6, 62), d);
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    // Haze fades as we pass through it; final warm frame.
    beamMat.uniforms.uI.value = (0.05 + 0.13 * open) * (1 - smooth(0.7, 0.86, p));
    const inside = smooth(0.72, 1, p);
    inMat.uniforms.uGlow.value = 1 + 0.2 * inside;
    inMat.uniforms.uDense.value = 0.07 + 0.12 * inside * inside;
    // End on the lit interior (racks and cartons), which hands straight on to
    // the journey section's racks. Only a light warm veil, no full-screen flash.
    fadeMat.uniforms.uA.value = 0.3 * smooth(0.72, 1.0, p);
    fadeMat.uniforms.uDark.value = 0;
    fade.visible = fadeMat.uniforms.uA.value > 0.001;

    // Lamps: one wall-pack has a tired ballast; tiny idle flicker only.
    let f0 = 1;
    if (!reduced && time > 0) {
      const k = Math.sin(time * 1.7) * Math.sin(time * 2.9 + 1.3);
      f0 = k > 0.93 ? 0.82 + 0.18 * Math.sin(time * 40) : 1;
    }
    const base = 5.2;
    U.uLampI.value[0] = base * f0;
    U.uLampI.value[1] = base;
    sprites[0].core.material.opacity = f0;
    sprites[0].halo.material.opacity = 0.5 * f0;
    if (dustMat) {
      dustMat.uniforms.uTime.value = reduced ? 0 : time;
      dustMat.uniforms.uScale.value = (engine.renderer.getPixelRatio() * window.innerHeight) / 18;
    }
  };

  update(0, 0);

  return {
    scene,
    camera,
    update: (p, t) => update(p, t),
    resize(w, h) {
      setFrame(w / h);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
