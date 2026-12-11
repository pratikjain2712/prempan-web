/*
 * One bay of carton flow rack, the journey's only storage element: navy
 * uprights, Sodium beams, three levels of two inclined roller lanes that
 * run from the loading end (x0, next to the inbound conveyor) down to the
 * pick face (x1), end stops, and a pick-to-light module under every lane.
 *
 * Highlights: a thin light strip along the guides of the hero's lane (its
 * storage location) and the hero lane's pick light, with a halo.
 * Draw calls: 5 (frame, beams, galvanised lanes, lights, halo).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from '../../core/materials';
import { BRAND } from '../../core/palette';
import { glowTexture } from '../../core/textures';
import { GeoBin, HIGH } from '../../objects/machineParts';
import { SET, laneY } from './layout';

const R = SET.rack;
const POST = 0.05;
const FRONT_Z = R.laneZ[0] + R.laneW / 2 + 0.04;
const BACK_Z = R.laneZ[1] - R.laneW / 2 - 0.04;

export function buildFlowRack() {
  const bin = new GeoBin<'frame' | 'beam' | 'galv'>();
  const xs = [R.x0 - 0.04, R.x1 + 0.04];
  const H = R.top + 0.04;
  for (const x of xs) for (const z of [FRONT_Z, BACK_Z]) {
    bin.box('frame', [POST, H, POST], [x, H / 2, z]);
    bin.box('frame', [0.11, 0.008, 0.11], [x, 0.004, z]);
  }
  // side frames: diagonal bracing between the posts, along x
  for (const z of [FRONT_Z, BACK_Z]) bin.box('frame', [xs[1] - xs[0], 0.03, 0.03], [(xs[0] + xs[1]) / 2, R.top, z]);
  // bracing on the far side only, so the lanes stay readable from the aisle
  bin.bar('frame', [xs[0], 0.12, BACK_Z], [xs[1], 0.62, BACK_Z], 0.022);
  bin.bar('frame', [xs[0], 1.15, BACK_Z], [xs[1], 0.66, BACK_Z], 0.022);
  // top cap across the bay
  for (const x of xs) bin.box('frame', [0.04, 0.04, FRONT_Z - BACK_Z + POST], [x, R.top, (FRONT_Z + BACK_Z) / 2]);

  const lights: THREE.BufferGeometry[] = [];
  const which: number[] = [];
  const light = (g: THREE.BufferGeometry, kind: number) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
    lights.push(n);
    for (let i = 0; i < n.getAttribute('position').count; i++) which.push(kind);
  };

  const pitch = 0.07;
  R.levels.forEach(([ya, yb], lv) => {
    const slope = Math.atan2(yb - ya, R.x1 - R.x0);
    const len = Math.hypot(R.x1 - R.x0, yb - ya);
    const xm = (R.x0 + R.x1) / 2;
    // Sodium beams across the bay at both ends, under the lanes
    for (const [x, y] of [
      [R.x0 - 0.02, ya],
      [R.x1 + 0.02, yb],
    ])
      bin.rbox('beam', [0.05, 0.09, FRONT_Z - BACK_Z], 0.006, [x, y - 0.075, (FRONT_Z + BACK_Z) / 2]);
    R.laneZ.forEach((zc, ln) => {
      const hw = R.laneW / 2;
      // guide rails along the lane
      for (const s of [-1, 1]) bin.add('galv', new THREE.BoxGeometry(len, 0.035, 0.006), [xm, (ya + yb) / 2 + 0.006, zc + s * (hw + 0.003)], [0, 0, slope]);
      // rollers across the lane
      const n = Math.floor((R.x1 - R.x0 - 0.04) / pitch);
      for (let i = 0; i <= n; i++) {
        const x = R.x0 + 0.02 + i * pitch;
        bin.add('galv', new THREE.CylinderGeometry(0.012, 0.012, R.laneW - 0.01, HIGH ? 8 : 5, 1, true), [x, laneY(lv, x) - 0.012, zc], [Math.PI / 2, 0, 0]);
      }
      // end stop at the pick face
      bin.add('galv', new THREE.BoxGeometry(0.012, 0.045, R.laneW), [R.x1 + 0.006, yb + 0.012, zc]);
      // pick-to-light module on the front beam: housing, then its lens
      bin.rbox('frame', [0.045, 0.045, 0.11], 0.006, [R.x1 + 0.065, yb - 0.075, zc + 0.12]);
      const lens = new THREE.BoxGeometry(0.006, 0.026, 0.07);
      lens.translate(R.x1 + 0.09, yb - 0.075, zc + 0.12);
      const hero = lv === R.hero.level && ln === R.hero.lane;
      light(lens, hero ? 1 : 2);
      if (hero) {
        // location strip: thin light lines on top of both guides
        for (const s of [-1, 1]) {
          const g = new THREE.BoxGeometry(len * 0.96, 0.007, 0.007);
          g.rotateZ(slope);
          g.translate(xm, (ya + yb) / 2 + 0.026, zc + s * (hw + 0.003));
          light(g, 0);
        }
      }
    });
  });
  const G = bin.build();
  const lightGeo = mergeLights(lights);
  lightGeo.setAttribute('which', new THREE.Float32BufferAttribute(which, 1));
  lightGeo.computeBoundingSphere();

  const lightMat = new THREE.ShaderMaterial({
    uniforms: {
      uStrip: { value: new THREE.Color(0, 0, 0) },
      uLens: { value: new THREE.Color(0, 0, 0) },
      uOther: { value: new THREE.Color(BRAND.ember).multiplyScalar(0.06) },
    },
    vertexShader: /* glsl */ `
attribute float which;
varying float vW;
void main(){ vW = which; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform vec3 uStrip;
uniform vec3 uLens;
uniform vec3 uOther;
varying float vW;
void main(){
  vec3 c = vW < 0.5 ? uStrip : vW < 1.5 ? uLens : uOther;
  gl_FragColor = vec4(c, 1.0);
}`,
    toneMapped: false,
  });

  const root = new THREE.Group();
  root.name = 'flowRack';
  const frame = new THREE.Mesh(G.frame!, M('rackUpright'));
  const beams = new THREE.Mesh(G.beam!, M('rackBeam'));
  const galv = new THREE.Mesh(G.galv!, M('steelBare'));
  galv.receiveShadow = frame.receiveShadow = beams.receiveShadow = true;
  const lightsMesh = new THREE.Mesh(lightGeo, lightMat);
  lightsMesh.renderOrder = 1;
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(BRAND.sodium), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new THREE.Sprite(haloMat);
  const hy = R.levels[R.hero.level][1] - 0.075;
  halo.position.set(R.x1 + 0.1, hy, R.laneZ[R.hero.lane] + 0.12);
  halo.renderOrder = 6;
  root.add(frame, beams, galv, lightsMesh, halo);

  const SOD = new THREE.Color(BRAND.sodium);
  const PAPER = new THREE.Color(BRAND.paper);
  const EMB = new THREE.Color(BRAND.ember);
  const update = (location: number, pick: number, picked: number) => {
    // location: the lane's guides glow Ember and its pick light wakes; pick: the light flashes Sodium, then white once taken
    lightMat.uniforms.uStrip.value.copy(EMB).multiplyScalar(0.04 + 1.5 * location);
    const lens = (lightMat.uniforms.uLens.value as THREE.Color).copy(EMB).multiplyScalar(0.1 + 0.8 * location);
    lens.lerp(SOD.clone().multiplyScalar(1.8), pick).lerp(PAPER, picked);
    haloMat.opacity = Math.min(1, 0.9 * pick + 0.6 * picked + 0.45 * location);
    haloMat.color.copy(EMB).lerp(SOD, pick).lerp(PAPER, picked);
    halo.scale.setScalar(0.18 + 0.16 * pick);
    halo.visible = haloMat.opacity > 0.01;
  };
  update(0, 0, 0);
  return {
    root,
    update,
    dispose: () => [G.frame!, G.beam!, G.galv!, lightGeo, lightMat, haloMat].forEach((o) => o.dispose()),
  };
}

function mergeLights(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list, false);
  if (!g) throw new Error('flow rack: merge failed');
  return g;
}

/** Stock on the rack (not the hero's lane): base-centre positions and the lane pitch. */
export function rackStock() {
  const out: { x: number; y: number; z: number; pitch: number }[] = [];
  const pitch = (lv: number) => Math.atan2(R.levels[lv][1] - R.levels[lv][0], R.x1 - R.x0);
  const front = R.x1 - 0.3 - 0.04;
  const put = (lv: number, ln: number, k: number) => {
    const x = front - k * 0.61;
    out.push({ x, y: laneY(lv, x), z: R.laneZ[ln], pitch: pitch(lv) });
  };
  put(0, 1, 0);
  put(0, 0, 1);
  put(1, 1, 0);
  put(2, 1, 0);
  put(2, 1, 1);
  return out;
}
