# PREMPAN v2: design plan

v1 lesson: a whole 3D warehouse (4,000 cartons, 30 lamps, shadows, reflections,
five post passes) looked busy and froze phones. v2 follows the restraint of
sites like toucanindia.in: **a few focused 3D moments, each one object done
well, with fast editorial content between them.** Same brand rules as v1.

## Brand (fixed by the brief)
Night #080D18 · Steel #111B2A · Sodium #FF7A1A · Ember #FFB15C · Paper #F5F7FA · Fog #9BA8B8.
Manrope only. Display weight 200, sentence case, tracking -0.03em. Body 400 17/1.6.
Orange is light, not paint: lamp glow in 3D, one filled CTA, focus rings.
No ALL-CAPS labels, no middle-dot meta, no orange chips, no card grids, no
fade-and-slide on every section, no arrows appended to links.

## Page
1. **Opening (3D moment `hero`)** — full-bleed, ~250vh pinned. Night. A close,
   low shot of one godown bay: corrugated steel wall, the roller shutter with
   PREMPAN stencil-painted on it, two sodium wall lamps. Scroll rolls the shutter
   up; warm light spills out across wet concrete; the camera pushes into the
   light until it fills the frame (the hand-off to the next section is that
   glow). Headline + sub + CTA visible on first paint as real text.
2. **The journey (3D moment `journey`)** — ~500vh. A sticky canvas on one side,
   five text steps on the other (Received, Scanned, Stored, Picked and packed,
   Dispatched; numbered because it is a sequence). One cardboard carton is the
   hero object on a dark, minimal set; each step is a pose of the same carton:
   drops onto a roller line → a scan line sweeps it and a label appears →
   slides into one cell of a rack grid (instanced, dim) → tape seals, label
   applied → lifted into a truck bed whose doors close and tail lights glow.
3. **Services** — editorial two-column list (8 services), hairline rules.
4. **Network (3D moment `network`)** — India drawn as thousands of small
   sodium dots (points, one draw call), Pune glowing as head office, arcs that
   draw to sample cities (`cities.ts`, marked as sample data), slow camera
   drift. Text + city search beside it.
5. **How it works** — 4 steps, a real sequence.
6. **Industries** — quiet list, one line each.
7. **Enquiry** — the v1 form (client wording for the CTA), footer.

## 3D rules (hard budget; check with renderer.info)
- One renderer for the page (`src/three/engine.ts`); each moment draws only
  while its view is on screen.
- Per moment: <= 60 draw calls, <= 80k triangles, textures <= 1024px, no
  real-time shadows (use soft blob/contact shadow planes and baked gradients),
  no post-processing. Glow = additive sprites / emissive + fog.
- `engine.quality === 'low'` (phones): DPR <= 1.5, fewer instances, no
  normal maps.
- Reduced motion: moments render a single still pose per step; no idle motion.
- Assets: `public/carton/` (CC0 Poly Haven carton atlas, glTF as .json with
  embedded buffer). Load relative to `import.meta.env.BASE_URL`.

## Moment contract
Each module exports `create(engine: Engine): Moment | Promise<Moment>`
(see `src/three/engine.ts`). `update(progress, time, dt)` gets 0..1 scroll
progress through its section. Moments must be deterministic from `progress`
(scrolling back reverses exactly); `time` is only for small idle motion.

## From the reference research (Madar, GitHub/Stripe globes, Igloo, Apple, Bearplus)
- **Poster first**: each moment's view shows a still image (CSS background)
  until its first frame renders, then crossfades. If WebGL fails, the poster
  stays. Never block text on 3D.
- **A glowing sodium line is the thread** (Madar): a thin emissive line runs
  under the carton through the journey and becomes the route arcs on the map.
- **Points and instancing** for anything repeated (map dots, rack cells,
  route arcs): one draw call each. Generate repeated geometry in code.
- **Cheap shading**: MeshBasic / MeshLambert or small custom shaders with
  baked gradients; MeshStandard only for the hero carton. No PBR on phones.
- **Compile ahead** (engine.add calls renderer.compile) and pause anything off
  screen (engine already does).
- Mobile: DPR <= 1.5, no antialias, ~60 fps target on a mid-range phone.
