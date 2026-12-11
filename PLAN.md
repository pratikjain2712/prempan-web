# PREMPAN v3: build plan

Source of truth: the client's "Master Instructions for Claude" plus the
answers given on 2026-12-10. v1 (`prempan-web/`, branch
`claude/admiring-brahmagupta-4gsdwq`) and v2 (`prempan-v2/`, branch
`claude/prempan-v2`) stay untouched; v3 is a fresh project on branch
`claude/prempan-v3`, reusing their content and lessons.

## Decisions (revised 2026-12-10, second direction note)

- **Visual direction:** no warehouse walkthrough and no warehouse interiors.
  Each section has one dominant hero object with a minimal supporting
  environment (a floor plane, a wall segment, haze, light), cinematic
  lighting, soft shadows and a controlled camera move.
- **Content, page structure, business messaging and storytelling stay as
  they are in v2.** Only the 3D execution changes.
- **Do not rebuild.** v3 starts as a copy of v2's working code (page, form,
  sections, engine, map, shutter) in `prempan-v3/`, so the v2 demo link and
  branch stay untouched. Working parts are kept; only the 3D scenes change.
- **Assets built in code for now**, one consistent style, each behind its
  own module so a Blender GLB can replace it later without touching
  animation.

## Review: what v2 has and what changes

| v2 section (order kept) | v2 3D today | v3 change |
|---|---|---|
| Hero | Shutter scene, then the camera dollies into a full warehouse interior | **Keep** the shutter, wall, lamps, wet floor. **Remove** the interior dolly; end on the open shutter with warm light, then hand off |
| Challenge and solution | none | none |
| How we work (journey, 5 steps) | One combined set: conveyor, scanner, rack wall, packing bench, truck | **Split into two hero-object scenes**: Fulfilment (signature carton, conveyor, scanner, label) for received, scanned, packed; Warehousing (forklift, pallet, rack segment) for stored. Drop the wall of racks and the full warehouse backdrop |
| Solutions (4 tabs) | none | **New: one composition per business model**, swapped with the tab: B2B (shrink-wrapped pallet), Ecommerce (single labelled parcels), Quick commerce (crates and an appointment slot), C&F (master cartons with an invoice). All reuse the shared carton, pallet and materials |
| Services | none | none |
| Visibility | CSS mock table | **New: floating 3D dashboard panel**, clearly labelled as an example |
| Network | Dot-map India with arcs from Pune | **Keep**; real locations when the client sends them |
| How it works, Why, Industries, Brands, FAQ | none | none |
| Closing (before the form) | none (truck was inside the journey) | **New: the same signature carton loaded into the same PREMPAN truck at a dock**, which drives off, then the enquiry form |

## Architecture review

- **3D engine:** v2 uses plain three.js with one shared renderer that
  draws each section's scene into its own on-page view, only while it is on
  screen, with per-scene budgets. This is already a modular hero-object
  engine and it fixed the phone freeze, so v3 keeps it. Moving to React
  Three Fiber now would be a rebuild for no visual gain; the master brief
  allows using the existing architecture where practical.
- **Scroll:** v2 drives each scene from its section's scroll progress with
  normal scrolling. Keep; GSAP stays available for timelines inside scenes.
- **Styling:** v2's plain CSS works and is responsive; no Tailwind, to avoid
  an unnecessary new dependency.
- **New shared library** `src/three/kit/`, extracted from v2's hero and
  journey code:
  - `materials.ts`: one set of cardboard, painted steel, galvanised steel,
    concrete, rubber, glass, PREMPAN paint, tape and label materials.
  - `lighting.ts`: one lighting rig (warm sodium key, cool rim, low fill)
    and one contact-shadow helper, used by every scene.
  - `carton.ts`, `truck.ts`, `pallet.ts`, `forklift.ts`, `rack.ts`,
    `conveyor.ts`, `scanner.ts`, `shutter.ts`, `dashboard.ts`: one module per
    asset, each returning a small group with named moving parts.
  - `stage.ts`: the minimal environment (floor disc with a soft vignette,
    optional wall segment, haze), the same in every scene.
- **Transitions:** each scene starts from and ends on a matching frame (the
  carton or the light) so sections read as one brand universe; posters
  cross-fade while a scene loads.

## Hero object per section

| Section | Hero object |
|---|---|
| Opening | PREMPAN warehouse shutter |
| Warehousing | Forklift, pallet and storage rack segment |
| Fulfilment | Signature PREMPAN carton, conveyor and barcode scanner |
| Business models | One composition per model (see above) |
| Inventory | Floating digital inventory dashboard (illustrative, not "live") |
| Network | 3D India map, verified locations and routes only |
| Closing | The same carton loaded into the same PREMPAN truck, then enquiry |

The signature carton and the truck are single shared assets reused
everywhere: same materials, proportions, branding and lighting.

## Stages

1. **Foundation:** copy v2 to `prempan-v3/`, extract the shared kit
   (materials, lighting, stage, carton, truck), fix the copy listed under
   Honesty rules. No visual change yet except shared materials.
2. **Hero:** shutter scene ends on the open shutter, no interior.
3. **Fulfilment:** carton, conveyor, scanner, label; steps received,
   scanned, packed.
4. **Warehousing:** forklift lifts the pallet into a rack segment; step
   stored.
5. **Business models:** four compositions tied to the Solutions tabs.
6. **Inventory:** floating dashboard.
7. **Network:** polish, real locations when supplied.
8. **Closing:** carton into truck, truck leaves, enquiry.
9. **Transitions and final pass:** hand-offs, mobile and budget checks,
   publish as a new preview link.

## Brand (fixed)

Night #080D18, Steel #111B2A, Sodium #FF7A1A, Ember #FFB15C,
Paper #F5F7FA, Fog #9BA8B8. Manrope. Realistic metal, concrete, cardboard,
glass and vehicle paint. Warm orange light against navy. No cartoon, flat
illustration, stock imagery or mixed styles.

## Technical direction

- React + TypeScript + Vite (base `./` so it runs as an artifact).
- v2's plain three.js engine (see Architecture review), shared kit in
  `src/three/kit/`.
- Section scroll progress drives each scene; normal scrolling, no hijacking.
- Plain CSS (v2's), no Tailwind.
- Copy centralised in `src/content.ts` (v2's).
- Lazy-load each section's 3D; render only sections on screen.

## Performance budget (lesson from v1 freezing an Android phone)

Every stage is checked against these before it is called done:

- Per visible scene: desktop at most ~80 draw calls and 150k triangles;
  phones at most ~40 draw calls and 60k triangles.
- Textures at most 1024 px on desktop, 512 px on phones; no 4k maps.
- Shadows: one shadow-casting light per scene at most, small map on phones;
  baked contact shadows preferred.
- Post-processing on desktop only, and light.
- Phones get the same scenes with less detail, never a blank page.
- Reduced motion: still poses, no scroll-driven camera moves.
- WebGL missing or lost: posters plus all text and the form still work.

## Honesty rules

- No invented customer numbers, locations, capacity, certifications,
  client relationships or performance statistics.
- Do not call the dashboard live unless a real integration exists. v2's
  copy says "Live stock and order visibility", "Live stock" (Visibility),
  "proof of dispatch" and "live stock" (FAQ). Stage 1 rewrites these to
  "stock and order visibility", "stock by SKU and batch" and "regular
  reports" until the client confirms a real system; the 3D dashboard carries
  an "Example view" label.
- The contact form must say it is not connected until it is connected and
  tested.
- Map: only verified locations. The current city list is sample data and
  must be labelled as such.
- Brands shown are those on prempan.com, which the client approved.

## Working method (per stage)

1. Inspect what exists.
2. Say briefly what will change.
3. Build only that stage.
4. Test (desktop, Pixel 7 and a tall 900x1800 view, reduced motion,
   budget numbers) and fix errors.
5. List changed files and what is still pending.
6. Keep earlier stages' decisions.

## Reusable from earlier versions

- v2 `src/content.ts` (copy), `src/ui/Contact.tsx` (form logic and
  validation), `src/ui/Sections.tsx` (section layouts), `src/cities.ts`,
  `src/ui/indiaPath.ts` (map outline), the network dot-map shaders.
- v2 hero shutter shaders and stencil texture (`src/three/hero/`).
- v1 truck, forklift and conveyor geometry (`prempan-web/src/three/`) as
  a reference for proportions.
