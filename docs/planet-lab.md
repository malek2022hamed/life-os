# Planet Lab: realistic 3D planets (prototype)

Status: **prototype, not in the app yet.** Open `planet-lab.html` (locally
`http://localhost:5173/planet-lab.html`, live `/planet-lab.html`). Nothing in the app imports it.

It now holds **87 planets**: the 7 base materials, 40 realistic worlds (Solar System planets and
moons, a few exoplanets, each with a life-area tagline) and 40 fantasy worlds in 8 families. All
come from one renderer and one data-driven catalogue, and a gallery lists them.

## 1. Audit of the current planets

| What | Where | How it works today |
| --- | --- | --- |
| Renderer | `src/ui/Planet.tsx` | 2D `<canvas>`, drawn on the **CPU**. A 256×128 texture is generated in JS from 3D value noise (`texture()`); each frame, every pixel is projected onto the sphere through a lookup table (`lut()`). The light is fixed (top-left), and shading is a hand-made relief term plus a soft rim. One shared `requestAnimationFrame` pump (`pump`, `addJob`) drives all the planets on screen. |
| Looks | `src/ui/Planet.tsx` (`WORLD`, `STYLES`, `styleOf`, `atmOf`) | Colour stops plus flags: cracks, craters, spikes, thorns, ring, moon. Module planets change with the theme (`STYLES[theme][kind]`). User worlds use `WORLD[style]`. |
| Data | `src/db/features/worlds.ts` | `World.style` is one of the 45 `WORLD_STYLES` (grouped in `LOOK_GROUPS`) and is stored as text in SQLite. Hobbies use the same styles. No rendering data is stored. |
| Who draws planets | `src/ui/Orbit.tsx` (solar system), `src/screens/Spaces.tsx`, `src/ui/ModuleHeader.tsx`, `src/screens/Hobbies.tsx` (style picker), `Insights`, `Tour`, `src/ui/Links.tsx` | `Orbit` places DOM buttons on tilted ellipses every frame (CSS transforms, depth by scale and brightness). Each button holds a `<Planet>`. |
| Navigation and animation | `src/ui/router.ts` (hash router), `src/ui/dive.tsx` (planet "dive"), `src/ui/hold.ts` | During a dive, `holdMotion()` freezes every decorative loop so a phone spends its frames on the transition. |
| Preferences | `src/state/prefs.ts`, `src/screens/Settings.tsx` | `theme`, `mode`, `motion` (expressive / balanced / subtle / reduced; the default follows `prefers-reduced-motion`), and `planets` (on or off). Planet speed is 0 when motion is reduced or planets are off. |
| Offline | `vite.config.ts` (vite-plugin-pwa) | Every built file is precached. The phone apps (`--mode native`) ship the files inside the APK. The planets have no assets: everything is generated. |

**Why the current renderer can't reach the target.** It has no lighting model: no normals, no roughness or specular response, no physically placed light, so the day/night boundary and material response can't be convincing. All shading runs per pixel on the CPU, so the cost grows with screen pixels; textures stay at 256×128, and a close or large view isn't affordable. The camera is fixed, so the planets can't be orbited or zoomed. The renderer stays as it is and becomes the **fallback** (no WebGL 2, low-power devices, or 3D turned off).

**Strategy.** A GPU renderer on three.js, with the textures generated on the device's GPU. That gives high resolution with no downloads, which suits offline-first. It keeps the data model untouched and loads lazily, only where it's needed.

## 2. What was built

```
planet-lab.html                 the lab page (its own entry, outside the app)
src/lab/main.ts, lab.css        the lab: canvas, previous/next bar, gallery, debug panel (Arabic/English), stats
src/planet3d/presets.ts         planet description types, the 7 base presets, quality levels (pure data)
src/planet3d/structures.types.ts  data types for rings, debris, crystals, tubes, particles, sheets, aurora, cavities
src/planet3d/registry/          the catalogue: make.ts (defaults), solar.ts (40), fantasy.ts (40), index.ts (families, lookup)
src/planet3d/bake.glsl.ts       GPU texture generator (eight passes, one small program each)
src/planet3d/bake.ts            runs the passes into render targets
src/planet3d/body.ts            one planet: PBR surface, clouds, atmosphere shell, levels of detail, structures
src/planet3d/structures.ts      builds the structures (three.js meshes) from their data
src/planet3d/env.ts             a small procedural sky for reflections on metal and glass
src/planet3d/stage.ts           renderer, camera and controls, sun, shadows, stars, nebula, render loop, benchmark
src/planet3d/thumbs.ts          gallery portraits: one offscreen renderer, cached in Cache Storage
src/planet3d/*.test.ts          unit tests (presets, quality, catalogue)
```

### The planet catalogue

A planet is plain data (`PlanetPreset`): who it is (id, family, Arabic and English name, epithet or
tagline), its **material** (colour stops, sea, ice, roughness, metalness, iridescence, sheen,
reflections), its **geometry** (terrain noise, craters, rifts, up to two *accent* patterns:
veins, cells, spots, rings, swirls, strata, grid or one hemisphere; an optional stretch for
potato-shaped moons), its **atmosphere** (one or two colours, thickness), its **structures**
(rings, debris and floating islands, crystals and monoliths, arches and field lines, particles,
petals, aurora, a hollow cavity), its **sun** (direction, colour, strength) and its **motion**
(tilt, spin, cloud drift). Quality settings stay outside the data.

Nothing is loaded up front: the catalogue is a few kilobytes of data. A planet's textures are
generated only when it is shown, and its structures are built then too. Where a planet has many
small pieces (debris, crystals, motes), "mobile" quality makes 60% of them and "low" 35%; low also
has no shadow map.

Every fantasy planet differs from every other in at least three major traits; a unit test checks
this across all 780 pairs. Names are original (the Solar System and exoplanet names are real
astronomical names), and nothing is copied from the reference images: the looks are generated.

```
```

The lab uses plain TypeScript, not React, so it shares no code chunk with the app. `src/planet3d` has no React or app imports and can be wrapped later.

### Material system

A preset is plain data: colour stops, sea level, warp, ridges, craters, cracks, dunes, ice caps, clouds, cyclones, city lights, climate zones, roughness and atmosphere. At load time the baker writes these maps on the GPU:

| Map | Content | Colour space |
| --- | --- | --- |
| height (temporary) | 16-bit height packed into RG, crack and storm masks | linear, deleted after the bake |
| albedo | base colour, including the cavity darkening | **sRGB** (`SRGB8_ALPHA8`; the GPU decodes on sampling) |
| normal | tangent-space normal from the height's slope (x east = +u, y north = +v) | linear (`NoColorSpace`) |
| ORM | R cavity, **G roughness**, B metalness 0 | linear |
| emissive | lava, or city lights (shown only on the night side) | sRGB |
| clouds | coverage; used as alphaMap and bumpMap of the cloud shell | linear |

Notes on the maps:
- All maps are equirectangular. They match three.js `SphereGeometry` UVs and are sampled from 3D noise on the sphere, so there is **no seam**.
- All maps have mipmaps and anisotropic filtering (up to 8×). They repeat in u.
- Not every preset uses every map. Emissive exists only for volcanic and earthlike. Clouds exist only where a preset has them. The gas giant has no relief, only a faint band normal.

Presets:

| Preset | Main features |
| --- | --- |
| Earthlike | Continents, shallow seas, climate zones, mountains with snow, ice caps, clouds with two cyclones, city lights at night, blue atmosphere |
| Rocky | Three sizes of craters with raised rims, rough surface, almost no atmosphere |
| Desert | Warm, twisted terrain, dunes, a few craters, small polar cap, dusty thin atmosphere |
| Ice | Pale ice with long criss-crossing lineae, thin haze clouds |
| Gas giant | Turbulent bands, three spiral storms with their own colour, soft limb |
| Volcanic | Dark basalt crust torn into plates; lava rifts glow unevenly, some cooled; ash clouds |
| Ocean | Mostly sea, small islands with reefs, heavy clouds with cyclones, soft sun glint |

**Why textures are generated, not downloaded.** The brief prefers real texture assets where they look better. They were left out for three reasons:
- Downloading would need your approval.
- Downloaded textures add megabytes to an offline-first app. A 2K set is roughly 2–6 MB per planet, even with KTX2 compression.
- They need licence tracking.

Generated maps reach 2048×1024 with **zero bytes of assets**, and every look works offline from the first launch. `PlanetBody.setMaps()` takes any textures, so a real texture set (for example public-domain NASA maps, compressed to KTX2) can be plugged in later for one preset without changing anything else.

### Lighting and atmosphere

- The surface uses three.js `MeshStandardMaterial` (physically based, metalness 0) with the maps above.
- The sun is a directional light. Tone mapping is ACES Filmic with an exposure control, and output is sRGB.
- Additions to the surface shader (`onBeforeCompile`):
  - cloud shadows (the cloud map, offset by the clouds' own faster rotation);
  - city lights limited to the night side;
  - a thin twilight band past the terminator;
  - limb haze on the lit side only, warmer near the terminator.
- The atmosphere is a back-face shell. For each pixel it finds where the view ray passes closest to the planet. Density falls off exponentially with that height, and the shell brightens only where that point is sunlit, so the rim fades through the terminator instead of ringing the disc. No bloom pass is used: the glow is computed, which keeps it restrained and cheap.

## 3. Performance

Measured in the Claude desktop app's browser pane on this PC. The benchmark waits for the GPU each frame, so its times include GPU work.

| Quality | Viewport | Maps | GPU memory (maps) | Triangles | Frame avg / p95 | FPS |
| --- | --- | --- | --- | --- | --- | --- |
| High | 1280×800 | 2048×1024 | 45 MB | 63,840 | 3.2 / 3.8 ms | 60 (display cap) |
| High | 410×853 | 2048×1024 | 45 MB | 36,384 | 2.2 / 2.7 ms | 60 |
| Mobile | 375×812, DPR 1.5 | 1024×512 | 14 MB | 31,328 | 2.3 / 2.8 ms | 60 |
| Low | 375×812, DPR 1 | 512×256 | 3 MB | 28,880 | 1.9 / 2.5 ms | 55 in the benchmark; capped at 30 in normal use |

Generating the maps takes about 3 s the first time on the page, because the shaders compile. After that it takes 130–520 ms per planet; a planet whose surface patterns haven't been used yet adds 1–3 s of compiling, once.

**Heavy planets.** Measured in headless Chrome on this PC's GPU (AMD Radeon integrated), with the benchmark (3 s):

| Planet | What makes it heavy | High, 1280×800 | Mobile, 390×844 | Low, 390×844 |
| --- | --- | --- | --- | --- |
| Earth Prime | clouds, city lights, oceans | 4.5 / 5.4 ms | | |
| Monolitha | 1800 monolith blocks, long shadows | 4.2 / 4.7 ms | 3.1 / 3.9 ms | 3.1 / 4.1 ms |
| Nebulora | two cloud rings, glow, particles | 4.1 / 5.5 ms | 3.3 / 4.0 ms | 3.4 / 4.3 ms |
| Omnivara | rings, arches, aurora, debris | 3.5 / 4.4 ms | 3.0 / 3.6 ms | 3.2 / 4.1 ms |
| Gravitara | three debris layers | 3.5 / 4.5 ms | | |
| Astravault | glowing ring arches | 3.4 / 4.1 ms | | |

(average / 95th percentile frame time; all at the display's 60 fps)

**Ready-made maps for small planets.** Compiling the bake shaders is the slow part on a phone: on a cold start the Spaces page took about 11 s before all its 9 planets showed (measured in headless Chrome at 390×844 with the CPU slowed 4×, on this PC's GPU). So every catalogue planet's 512×256 maps are baked once, ahead of time, by `npm run prebake` (`scripts/prebake-planets.mjs`), and shipped as one WebP per planet in `public/planets/` (87 planets, about 6 MB, each fetched only when that planet is shown and then kept by the service worker). The file name carries a hash of the planet's data and of the bake shader, so a changed look never uses an old picture: it is baked on the device instead, and `prebaked.test.ts` fails until the images are made again. A page starts fetching all its planets' images at once. Measured the same way: **11 s → 3.1 s** on a cold start, **3 s → 1.5 s** after. Bigger maps (a planet in focus, a world page's backdrop, the viewer) are still baked on the device, one planet at a time. Since 0.13.0 a second set, 1024 wide (`<id>-<hash>-hd.webp`), serves a planet up close too: a laptop's driver also needed 1 to 9 s for these shaders the first time, with the page frozen. The app itself no longer bakes; Planet Lab still does when a size or another seed is picked.

**Shader compiling on Windows.** Chrome on Windows runs WebGL through Direct3D, whose compiler inlines every function and unrolls every loop. One shader with all passes and all patterns took it 100+ s. Two changes fixed it: each pass is its own small program (only the pattern and height passes vary per planet), and loop bounds include a uniform that is always 0, so the compiler keeps them as loops. The height and cloud passes are drawn in strips over several frames, so a slow GPU is never asked for one long draw; a draw that runs too long can make the browser drop the WebGL context.

How the renderer saves work:
- **Idle means no work.** With rotation off (or reduced motion) and nobody touching it, the loop stops completely. The benchmark confirmed `drawing: false`. It also stops off screen (IntersectionObserver) and in background tabs.
- **Frame cap.** Low quality caps at 30 fps; the cap can be changed in the panel.
- **Levels of detail.** Three sphere meshes (`THREE.LOD`) are chosen by distance.
- **Pixel ratio.** Capped at 2 / 1.5 / 1 per quality level.
- **Quality on first open.** Picked from touch input, screen size, `deviceMemory`, core count and the largest texture size (`pickQuality`, unit tested).
- **Gallery.** The portraits are made one at a time (512 px maps, 224 px image), only for cards on screen or about to be, and kept in Cache Storage under the planet's id and a hash of its data, so they are made once. A painted gradient stands in meanwhile. The 3D scene stops drawing while the gallery is open.
- **Shadows.** Only when a planet has structures (rings, monoliths, islands), with a shadow camera fitted to them; the planet's shadow on its rings is computed exactly in their shader instead.
- **Bundle.** The lab page with three.js costs 720 KB minified (190 KB gzip) and loads **only on the lab page**. The app bundle and its offline cache are unchanged: 36 precached files, none from the lab. The app's offline fallback also skips `planet-lab`.

**Not measured yet: a real phone.** The phone-size rows above ran on this PC's GPU. Open the lab on the phone, press **Benchmark**, and note the numbers; the panel shows FPS, frame time, bake time, draw calls, triangles and texture memory.

## 4. Dependencies

| Package | Version | Type | Why |
| --- | --- | --- | --- |
| `three` | 0.187 | runtime (lab page only) | WebGL renderer, PBR material, OrbitControls (bundled with three) |
| `@types/three` | 0.187 | dev | types |

Packages evaluated and not used:
- **React Three Fiber** and **Drei**: the lab is deliberately React-free (isolation), and the one helper needed (OrbitControls) ships with three. They can wrap `PlanetStage` later if the app needs declarative scenes.
- **postprocessing**: bloom would cost a full-screen multi-pass every frame on phones, and the brief asks for restrained glow.

## 5. Integration plan (small, reversible steps)

**The Spaces page is a 3D solar system** (`src/planet3d/system.ts`, `src/ui/System3D.tsx`), with the
Planet Lab's own planets:
- Every space and world look has a lab planet (`src/planet3d/assign.ts`: Projects → Jupiter Grand,
  Learning → Neptune Deep, Focus → Saturn Zen, Fitness → Kepler Oasis…; each 2D world look → the
  closest of the 40). The user can pick another in the Planet Explorer; it is kept in `planetOf`.
  The header and list planets use the same planet.
- Universe view: a star that lights every planet from where it is, inclined orbits, the inner
  planets faster, each planet turning on its axis. Drag sideways to turn the system (vertical drags
  still scroll the page on phones), pinch or Ctrl+wheel to zoom. One WebGL canvas; planets are
  baked one at a time, far ones use fewer triangles; the 2D orbit shows until all are ready.
- Planet focus: tap a planet and the camera flies to it in an arc and follows it; the system slows
  down, the planet gets the device's best textures (2048 on high), drag to look around it. The
  panel has Enter (the dive), Back to the system, Pause motion and Change planet.
- Planet Explorer (`#/planets`, `src/screens/Explorer.tsx`): the eight families and the solar set,
  portraits made on the device and cached, and a full-screen viewer to turn a planet freely.
- Reduced motion: no orbits or spin, the camera jumps instead of flying.
- The layout follows the app's earlier orbit: big planets packed close around the star (labelled
  with the user's name), each with a soft glow in its atmosphere's colour; two wide rings seen from
  high up on phones, more rings on wide screens.
- **Inside a world, the app wears its 3D planet.** The palette (`labTones` in `src/ui/palette.ts`) is
  built from the planet's atmosphere, its darkest broad colour (the sea, when it has one) and its
  brightest; the header's backdrop is the planet itself seen from just above its surface (the
  pool's `surface` view), with the horizon a third of the way down. The catalogue is plain data in
  its own small chunk (`planet-data`, 15 KB gzip), loaded in the background when 3D is on.

**Header and list planets** (space and world pages, the world list, hobby cards) are drawn in 3D too.
- `src/ui/Planet3D.tsx` (`PlanetBadge`) shows the 2D planet, loads the 3D code in the background,
  and fades the 3D planet in once it has drawn. If the code can't load or WebGL fails, the 2D planet
  stays. `src/planet3d/pool.ts` draws every small planet with one shared WebGL context (browsers
  allow only about 16): at most 30 fps, nothing while off screen, hidden or during a page
  transition, one still frame with reduced motion. A look is baked once and shared.
- Settings → **3D planets (preview)**: Auto / On / Off. Auto means WebGL 2, not a weak device, and not
  the Pixel theme (its planets are pixel art on purpose).
- three.js and the 3D code are one chunk (`planet3d-*.js`, 169 KB gzip) loaded only when a 3D planet
  is shown; the app's main bundle didn't grow, and at start it loads only a 0.6 KB device check. The 3D chunk is precached (39 files instead of 36), so 3D works
  offline. The lab's own code stays out of the app.
- On this PC a header planet appears 0.1–3 s after the page (the first one compiles the shaders; the
  2D planet shows meanwhile).


1. **Look mapping, data untouched.** `src/planet3d/assign.ts` maps each `WorldStyle` and module kind to a lab planet (the user's own pick wins). It is rendering config only. `World.style` stays the key: no schema change, no textures in SQLite.
2. **`<Planet3D kind size>`**, with the same props as `<Planet>`. It is loaded with `React.lazy`. The 2D `<Planet>` shows while three.js loads, and permanently when WebGL 2 is missing, the context is lost, quality is "low" or the user turns 3D off.
3. **One WebGL context for many planets.** Browsers allow only about 16 contexts, and the solar system shows up to 8 or more planets, so they can't each own a renderer. Two options:
   - one full-screen canvas behind `Orbit` that draws each planet in its own scissor viewport, following the DOM buttons' positions;
   - render each planet into its button's canvas from one shared offscreen renderer.

   Bake maps once per look and cache them in memory, keyed by (preset, seed, size). An optional IndexedDB cache would skip the bake on later launches.
4. **Settings → "3D planets": Auto / On / Off.** Auto turns 3D on for high and mobile quality. It respects `motion` and `planets`, and `holdMotion()` during dives.
5. **Precache three.js** once the app uses it (≈153 KB gzip), so 3D works offline. The lab itself stays out.
6. Start with **one screen** (the world page header, `ModuleHeader`) before the solar system.

## 6. How to test

1. `npm test` runs 56 tests, including 9 for the presets and quality choice and 6 for the catalogue (counts, unique ids and seeds, Arabic and English names, valid colours, shader limits, three differences between any two fantasy planets).
2. `npm run build` type-checks, then builds both pages. Check that `dist/planet-lab.html` has no service-worker script.
3. `npm run dev`, then open `http://localhost:5173/planet-lab.html`.
   - Use ‹ › at the bottom to step through all 87 planets, or tap the name card (or **All planets**) for the gallery. In the gallery, the family tabs jump to a family; portraits appear as you scroll; tap one to show it. Escape or **Close** returns.
   - Drag to orbit; pinch or scroll to zoom. Zoom close: coastlines, craters and rifts stay sharp at the default distance.
   - In the panel, move the sun's direction through the terminator. City lights should appear only at night, the rim should fade at the terminator, and lava should glow on both sides.
   - Change the seed for another variation, and the texture size to compare 512, 1024 and 2048.
   - Press **Benchmark (4 s)** and read the numbers.
   - Turn on reduced motion (OS setting, or Settings → motion in the app). The planet should stop turning and the panel should say why.
   - Planets to check: Saturn Zen (ring and its shadow), Ecliptara (eclipse crown), Monolitha (long shadows), Noxfera (hollow core), Prismara (crystals), Arborix (tree), Haumea Flow (stretched).
   - URL options: `?planet=saturn-zen` (any id; `?preset=` still works), `?q=mobile|low|high`, `?lang=en|ar`.
4. On the phone, open `/planet-lab.html` on the live site and repeat step 3. The Settings button opens the panel as a bottom sheet.
5. Check that the app is unaffected: open `/`. It loads as before, works offline, and doesn't download the lab's files.

### 5.x Worlds on lab planets, removing planets, the camera

- A world's or hobby's look may be any lab planet: style `lab:<id>` (checked in `db/features/worlds.ts`).
  The sheet's picker (`ui/PlanetPicker.tsx`) shows lab planets by family when 3D is on, flat looks otherwise.
  Where planets are flat, a lab look shows its closest flat look (`flatLookFor` in `assign.ts`).
- The focus panel deletes a world (its items stay) or hides a space (back from Settings).
  Explorer with `#/planets/world:<id>` changes that world's own planet.
- No old look first: with 3D on, `main.tsx` loads the planet catalogue before the first paint (capped at
  1.5 s); 2D planets render as a sphere in the 3D planet's colours; the solar system shows at once and each
  planet grows in; the header never paints the flat surface.
- Camera: drag any way (turn and tilt, with a flick that coasts), pinch or Ctrl+wheel to zoom, and +/−/reset buttons.
- Pixel theme: the same 3D planets as pixel art (`planet3d/pixelate.ts`). Each is drawn at one canvas
  pixel per art pixel (3 CSS px for discs and the system, 4 for backdrops and the viewer) and shown with
  `image-rendering: pixelated`. Small pictures also get few colours with ordered dithering and hard edges.
  3D on Auto is now on in Pixel too.
