/**
 * DeliveryBag: an insulated courier dispatch bag for quick-commerce orders.
 * A padded navy box bag with a hinged, zipped lid, Sodium piping on the lid
 * edges, a reflective Ember band round the body, a webbing carry handle and
 * a blank paper order tag on the front. Plain: no platform names or logos.
 *
 * Origin: floor of the bag, centre. Front (tag) faces +Z.
 * About 0.44 x 0.42 x 0.36 m (ASSETS.deliveryBag).
 * Draw calls: 7 (body, band, side straps, tag; lid fabric, piping, handle).
 * Named parts: body, lid (group hinged at the back top edge; rotation.x
 * opens it, see poseDeliveryBag).
 */
import * as THREE from 'three';
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { M } from '../core/materials';
import { BRAND, SURFACE } from '../core/palette';
import { useAssetModel } from '../core/useAssetModel';
import { HI, clamp01, merge, once, rbox, smooth } from './fulfilmentParts';

export const DELIVERY_BAG = { w: 0.44, h: 0.42, d: 0.36 } as const;
const { w: W, h: H, d: D } = DELIVERY_BAG;
const LID_T = 0.05;
const BODY_H = H - LID_T;
const OPEN = 1.9;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};

const geometry = once(() => {
  const seg = HI ? 3 : 1;
  // body: padded box with a slightly bulged front (two stacked rounded boxes read as padding)
  const body = merge([rbox(W, BODY_H, D, 0.04, [0, BODY_H / 2, 0], [0, 0, 0], seg), rbox(W - 0.03, 0.012, D + 0.008, 0.005, [0, BODY_H * 0.28, 0], [0, 0, 0], 1)]);
  // lid in its own space: hinge at the back top edge (origin), lid extends toward +z
  const lid = merge([rbox(W + 0.008, LID_T, D + 0.008, 0.022, [0, LID_T / 2, D / 2], [0, 0, 0], seg)]);
  // piping round the lid's top and bottom edges
  const pipe: THREE.BufferGeometry[] = [];
  for (const y of [0.004, LID_T - 0.004]) {
    pipe.push(box(W + 0.014, 0.008, 0.008, 0, y, 0.002));
    pipe.push(box(W + 0.014, 0.008, 0.008, 0, y, D + 0.006));
    pipe.push(box(0.008, 0.008, D + 0.006, -W / 2 - 0.003, y, D / 2 + 0.004));
    pipe.push(box(0.008, 0.008, D + 0.006, W / 2 + 0.003, y, D / 2 + 0.004));
  }
  // reflective band round the body
  const band = merge([
    box(W + 0.006, 0.032, 0.004, 0, BODY_H * 0.55, D / 2 + 0.001),
    box(W + 0.006, 0.032, 0.004, 0, BODY_H * 0.55, -D / 2 - 0.001),
    box(0.004, 0.032, D + 0.006, -W / 2 - 0.001, BODY_H * 0.55, 0),
    box(0.004, 0.032, D + 0.006, W / 2 + 0.001, BODY_H * 0.55, 0),
  ]);
  // webbing: carry handle on the lid (arched) and two side straps
  const arch = new THREE.TorusGeometry(0.075, 0.009, HI ? 6 : 4, HI ? 14 : 8, Math.PI);
  arch.scale(1, 0.55, 1.6);
  arch.translate(0, LID_T, D / 2);
  const web = merge([arch, box(0.03, 0.006, D * 0.6, -0.075, LID_T + 0.002, D / 2), box(0.03, 0.006, D * 0.6, 0.075, LID_T + 0.002, D / 2)]);
  const side = merge([box(0.004, BODY_H * 0.7, 0.035, -W / 2 - 0.002, BODY_H * 0.45, 0), box(0.004, BODY_H * 0.7, 0.035, W / 2 + 0.002, BODY_H * 0.45, 0)]);
  // blank order tag in a clear sleeve on the front
  const tag = merge([box(0.11, 0.075, 0.003, -0.09, BODY_H * 0.78, D / 2 + 0.004)]);
  return { body, lid, pipe: merge(pipe), band, web, side, tag };
});

const mats = once(() => ({
  fabric: (() => {
    const m = new THREE.MeshStandardMaterial({ color: '#2a3b55', roughness: 0.86, metalness: 0 });
    if (HI) return m;
    m.dispose();
    return new THREE.MeshLambertMaterial({ color: '#2a3b55' });
  })(),
  band: HI ? new THREE.MeshStandardMaterial({ color: BRAND.ember, roughness: 0.3, metalness: 0.15 }) : new THREE.MeshLambertMaterial({ color: BRAND.ember }),
  tag: HI ? new THREE.MeshStandardMaterial({ color: SURFACE.labelPaper, roughness: 0.5, metalness: 0 }) : new THREE.MeshLambertMaterial({ color: SURFACE.labelPaper }),
}));

export type DeliveryBagPose = { /** 0 closed .. 1 open. */ open?: number };

export function poseDeliveryBag(root: THREE.Object3D | null, pose: DeliveryBagPose) {
  const lid = root?.getObjectByName('lid');
  if (lid) lid.rotation.x = -smooth(clamp01(pose.open ?? 0)) * OPEN;
}

export type DeliveryBagProps = JSX.IntrinsicElements['group'] & DeliveryBagPose;

const BuiltBag = forwardRef<THREE.Group, DeliveryBagProps>(function BuiltBag({ open = 0, ...rest }, ref) {
  const G = geometry();
  const X = mats();
  const inner = useRef<THREE.Group>(null!);
  useImperativeHandle(ref, () => inner.current, []);
  useLayoutEffect(() => poseDeliveryBag(inner.current, { open }), [open]);
  return (
    <group ref={inner} {...rest}>
      <mesh name="body" geometry={G.body} material={X.fabric} castShadow={HI} receiveShadow />
      <mesh name="band" geometry={G.band} material={X.band} />
      <mesh name="straps" geometry={G.side} material={M('rubber')} />
      <mesh name="tag" geometry={G.tag} material={X.tag} />
      <group name="lid" position={[0, BODY_H, -D / 2]}>
        <mesh geometry={G.lid} material={X.fabric} castShadow={HI} />
        <mesh geometry={G.pipe} material={M('brandPaint')} />
        <mesh geometry={G.web} material={M('rubber')} />
      </group>
    </group>
  );
});

export const DeliveryBag = forwardRef<THREE.Group, DeliveryBagProps>(function DeliveryBag({ open, ...rest }, ref) {
  const glb = useAssetModel('deliveryBag');
  if (glb) return <primitive ref={ref} object={glb} {...rest} />;
  return <BuiltBag ref={ref} open={open} {...rest} />;
});
