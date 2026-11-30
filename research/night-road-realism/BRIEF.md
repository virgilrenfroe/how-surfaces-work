# Night road: a realistic car and a scene to match (research brief)

Checked 2026-11-30 (ET). Research copy: the prototype lives in `proto/` next to this file; licenses are in `LICENSES.md`.

## TL;DR
- **Top pick: the "Generic passenger car pack" sedan by Comrade1280 (Sketchfab), CC-BY 4.0.** It's a believable everyday four-door with no real brand (the author calls it "trademark claim proof"). It has photographic lamp textures, a chrome grille, and real wheel textures.
  - Shipping file: `models/generic-sedan.meshopt.glb`. It's **373 KB gzipped**, has **7,122 triangles**, uses 4 materials, and adds about 4 draw calls.
  - It needs a credit line in a Sources section (the text is below).
- **Alternate (more "hero"): Khronos *Car Concept* by Eric Chadwick / Darmstadt Graphics Group, CC-BY 4.0.** The Khronos logos are excluded from that license, so I stripped them.
  - It's 0.79 MB with about 86k triangles. It's heavy on draw calls (~110 meshes, 155 calls for the whole scene) and needs a merge pass before it's phone-safe. It looks like a supercar, not a street car.
- **Rejected for shipping:**
  - The three.js `ferrari.glb`: the license is CC-BY 4.0 per three.js issue #23089, but the Sketchfab source page now returns 404, so it can't be checked live. It's also a Ferrari 458 design (trademark/trade dress) and has 308k triangles.
  - The Kenney Car Kit: CC0, but low-poly. That's why it reads as a toy.
- **No realistic CC0 car exists in the CC0 libraries.** I checked live:
  - Poly Haven only has a "Covered Car" under a tarp.
  - ambientCG has no car models.
  - Quaternius, OpenGameArt and Kenney only have low-poly or stylized cars.
  - Khronos ToyCar is a toy.
  - Smithsonian and NASA have no road cars.
  - Realism therefore means CC-BY plus a credit line.
- **What made the biggest difference wasn't the mesh. It was the lighting recipe.** The current page has **no environment map at all**, so the clear coat and glass have nothing to reflect and the car reads as plastic. Fixing that, adding the wet-road puddle mirror, lamp pools and ACES grading carried most of the gain. Even the Kenney car looks better in the new scene (`shots/compare-desk-kenney-vs-best-samescene.jpg`).

## Screenshots (all 1440×900 desktop; phone is 390×844 at DPR 1.5)
- Current vs prototype, side by side:
  - `shots/compare-desk-current-vs-best.jpg`
  - `shots/compare-phone-current-vs-best.jpg`
- Same new scene, Kenney vs top pick: `shots/compare-desk-kenney-vs-best-samescene.jpg`
- All four cars in the final grade: `shots/ranking-grid-desk.jpg`
- Singles:
  - `shots/best-generic-desk.png`, `best-generic-phone.png`
  - `alt-concept-desk.png`, `alt-concept-phone.png`
  - `ferrari-desk.png`, `kenney-newscene-desk.png`
  - `current-preview-desk.png`, `current-preview-phone.png` (the live preview, captured 2026-11-30)
- Earlier iterations: `shots/r1-* r2-* r3-*`. `r3-drive-aces.jpg` shows the behind-the-car "drive" view and the AgX vs ACES comparison.

## Ranked car candidates

| # | Model | Source | License (checked live) | Credit needed | Shipped file | Size (raw / gzip) | Tris (src → out) | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | Generic passenger car pack, sedan only | https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5 (author Comrade1280). Downloaded from a CC-BY mirror, github.com/zeshhaan/wrp-astro `assets-src/comrade1280/generic-passenger-car-pack.glb`, sha c45385de | **CC-BY 4.0** (Sketchfab API: "Author must be credited. Commercial use is allowed.") | Yes | `models/generic-sedan.meshopt.glb` (draco variant: `generic-sedan.opt.glb`, 333 KB) | 11.76 MB pack → **403 KB / 373 KB** | 69,312 pack → **7,122** | **Ship.** Fictional design, cheap, phone-safe. The silhouette is a bit soft up close. |
| 2 | Car Concept | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept | **CC-BY 4.0**, Eric Chadwick (artist), Darmstadt Graphics Group GmbH (owner), 2024. **Khronos and 3D Commerce logos excluded.** | Yes | `models/carconcept.nologo.opt.glb` | 11.78 MB → **808 KB / 699 KB** | 213k → ~86k | Good-looking, but needs mesh merging (110+ meshes) and still looks like a concept supercar. Logos removed from the rims and tire sidewalls and the plate is dropped (`strip-logos.mjs`). |
| 3 | Ferrari 458 Italia (three.js example) | three.js `examples/models/gltf/ferrari.glb`. Credit in `webgl_materials_car.html`: "model by vicent091036", sketchfab.com/models/57bf6cc56931426e87494f554df1dab6 | CC-BY 4.0 per three.js issue #23089 asset table. **The source page returns 404 today**, so it can't be verified live. Ferrari trade dress. | Yes | `models/ferrari.opt.glb` | 1.68 MB → 1.16 MB | 359k → 308k (resists simplification) | **Don't ship.** Reference for "what good looks like." |
| 4 | Kenney Car Kit sedan (current) | https://kenney.nl/assets/car-kit | CC0 1.0 | No | `models/kenney-sedan.glb` | 185 KB / 42 KB | ~1k | The current low-poly baseline. |

**Next tier, if more polygons are wanted later:** these are fictional or brand-free CC-BY Sketchfab cars, found via the Sketchfab search API with downloadable=true and license=by. They need a Sketchfab login to download, and I didn't create an account.
- "Phoenix 455 '71", "LCT 3000 '95" and "Fairheaven LT '80 Cop Cruiser" by DanielZhabotinsky (19–26k tris).
- "Future Car" by dennish2010 (130k).

Real-brand CC-BY cars (lionsharp Porsche 911/Fiat Punto, TinoD2 BMW E30/AE86) are higher fidelity, but they carry trademark and trade-dress risk on a public education site.

### Attribution text (Sources section; it carries no personal names of ours)
- Sedan: "Generic passenger car pack" (https://skfb.ly/6sUFy) by Comrade1280, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Sedan extracted, re-textured and recoloured for this lesson.
- (If the alternate is used) "Car Concept" by Eric Chadwick / Darmstadt Graphics Group GmbH, Khronos glTF Sample Assets, CC BY 4.0. Logos removed; geometry simplified.
- Scene assets: Poly Haven (CC0, no credit required; a courtesy line is fine).

## Scene assets (all CC0 from Poly Haven; license page checked: "All assets… are licensed as CC0")

| Element | Asset | Prepared file | Size |
|---|---|---|---|
| Road | `asphalt_02` (diff 1024 / nor 512 / arm 512, WebP) | `proto/assets/asphalt_02_*.webp` | 301 + 72 + 54 KB |
| Curb + sidewalk | `concrete_pavement` 512 | `concrete_pavement_*.webp` | 118 KB |
| Verge | `sparse_grass` 512 | `sparse_grass_*.webp` | 207 KB |
| Buildings | `brick_wall_02` 512 | `brick_wall_02_*.webp` | 180 KB |
| Street lamps | `street_lamp_01` (3.87 m cast-iron post lantern), 30.6k → 7.8k tris, meshopt | `street_lamp_01.glb` | 134 KB |
| Shrubs | `shrub_03`, 8.3k → 4.1k tris, instanced ×18 | `shrub_03.glb` | 143 KB |
| Sky + reflections | `moonlit_golf` HDRI, downsampled to 512×256 RGBE, moon clamped to 60 | `moonlit_golf_512.hdr` | 524 KB raw / 393 KB gzip (a 256×128 version is ~100 KB if needed) |
| Lane paint, sign faces, chain-link, glow sprites, flake normal | procedural (shader or canvas) | n/a | 0 |

Rejected:
- `street_lamp_02` is a wall lantern, not a post.
- `modular_chainlink_fence` is 688 KB even optimized, so I replaced it with an alpha-tested canvas texture.
- `worn_asphalt` / `road_damaged_clean` read brown.
- The HDRIs `narrow_moonlit_road` and others are long exposures that look like daytime.

ambientCG has CC0 `RoadLines0xx` decals if we want painted-line textures instead of procedural ones.

## Page weight (target ≤ ~4 MB)

| Item | Bytes on the wire |
|---|---|
| three.module.min.js 0.170 (jsDelivr, brotli) | ~139 KB |
| GLTFLoader / RGBELoader / Reflector / meshopt decoder | ~60 KB |
| Car (top pick, meshopt) | 373 KB |
| Scene textures + lamp + shrub | ~1.2 MB |
| HDR (512) | 393 KB |
| **Total** | **≈ 2.2 MB** (≈ 2.6 MB with the Car Concept). Draco is avoided because its decoder adds ~250 KB of wasm+js. |

## Phone budget (measured in the prototype via `renderer.info`)

| Config | Draw calls | Triangles | Programs | Notes |
|---|---|---|---|---|
| Top pick, phone 390×844 @ DPR 1.5 | 47 | 107k | 70 | Includes the puddle mirror's second pass (its tris are counted again) |
| Car Concept, phone | 156 | 193k | 73 | Over budget on calls; merge by material first |
| Ferrari, desktop | 90 | 416k | 59 | Too heavy |

- **Lights:** 1 shadowed directional (moon; 1024² shadow map on phone, 2048² on desktop), 3 lamp SpotLights and 2 headlight SpotLights, none shadowed, plus a hemisphere light. That's six analytic lights, all under the ~8 phone ceiling.
- **Puddle mirror:** one extra render at 0.35× resolution on phone and 0.5× on desktop. This is the most expensive piece. If it's slow, freeze it while nothing moves, or drop to 0.25×.
- **Frame time:** the box only has SwiftShader (CPU GL), so absolute numbers don't mean anything. The relative ordering from `__bench` was Kenney 2.3 < top pick ~4.5 ≈ Ferrari 4.7 < Car Concept 10–12 ms. That shows the Concept's draw-call cost. Measure on a real phone before merging.

## The recipe that made it look real (exact values from `proto/main.js`)
**Renderer and grade**
- ACES Filmic tone mapping with exposure 1.35. AgX looked flatter and greyer; compare in `r3-drive-aces.jpg`.
- sRGB output, PCF soft shadows, DPR ≤ 1.5 on phones and ≤ 2 on desktop.
- A CSS radial vignette (free). No post pass: glow sprites fake the bloom.

**Environment (the single biggest fix)**
- PMREM from a small "env scene": the moonlit HDRI on a back-faced sphere, multiplied by (0.10, 0.115, 0.16) so it's dim and blue; a near-black ground disc; HDR lamp cards (RGB 9, 5.6, 2.6) at each lamp head; and a row of warm window cards (1.6, 1.0, 0.45).
- `scene.environmentIntensity` 1.6. Build it once after the lamps load.
- The background is the same HDRI at `backgroundIntensity` 0.05. Fog is FogExp2 0x0a0f18 at density 0.03.

**Lights**
- Moon: a direction (w = 0), DirectionalLight 0xa9bcff at 0.6 with shadows.
- Hemisphere: 0x223047 / 0x050506 at 0.35.
- Street lamps: SpotLight 0xffb36a, 45 cd, range 20 m, angle 1.25, penumbra 0.8, decay 2, placed 0.62 m under the lantern top.
- Headlights: SpotLight 0xfff1dc, 260 cd, range 45 m, angle 0.36, penumbra 0.55, decay 2.

**Car paint**
- MeshPhysicalMaterial with metalness 0.55, roughness 0.38, clearcoat 1, clearcoatRoughness 0.03.
- A metallic-flake normal map (256² random normals, tiled 30×, normalScale 0.15–0.18) goes on the base layer only. The clear coat stays smooth, which gives the sparkle-under-glass look.
- On the top pick, the paint is recoloured in-shader: saturated texels in the body atlas count as paint, so the baked panel lines, rubber and grille stay intact.

**The rest of the car**
- Glass: color 0x05070a, roughness 0.02, IOR 1.5 (F0 0.04), opacity 0.82, envMapIntensity 1.4, **no transmission** (that saves a full transmission pass).
- Chrome trim: metalness 1, roughness 0.12. Rims: metalness 1, roughness 0.28. Tires: 0x101011, roughness 0.82. Black plastic: roughness 0.55.
- Lamps: on the top pick, the photographic lens atlas is also the emissive map (intensity 3.5). Otherwise headlight emissive is 0xfff3dc × 9 and tail 0xff1a0a × 5, with additive glow sprites (0.9 m head, 0.5 m tail).
- Contact shadow: a radial-gradient alphaMap plane at 1.25× the car's width and 1.12× its length, plus the moon shadow.

**Wet asphalt (one material, one draw call)**
- asphalt_02 albedo × 0.42, putting dry albedo around 0.12, in line with the albedo lesson's 0.09–0.15.
- Wet: albedo × 0.55 and roughness × 0.38.
- Puddles: an fbm mask in world xz, biased into the gutters and wheel ruts. Inside them roughness is 0.03 and normals are flattened.
- Lane paint is drawn in the same shader (double yellow and white edges), with fbm wear and a glass-bead retroreflective emissive term pow(align, 400).

**Puddle mirror**
- A three.js `Reflector` with a custom shader: the same puddle mask, unpolarized water Fresnel at **n = 1.33**, a thin film everywhere at 0.35 × wet, and a small noise wobble.

**Sidewalk, verge and buildings**
- World-space (box-projected) UVs, so instances never repeat their seams.
- Buildings are one InstancedMesh with per-instance tint. Windows come from a per-cell hash: about 30% lit warm (1.0, 0.42, 0.12) with a vertical gradient and curtains. Unlit windows get roughness 0.04 and pick up reflections.

**Signs**
- One InstancedMesh with per-instance `aTile` (atlas tile: speed limit, curve warning, guide sign) and `aRa` (Type I 70, III 250, XI 580 cd/lx/m²).
- The emissive retro term is (Ra/Ra_XI) × pow(eye·lamp alignment, 260) / distance².
- Galvanized posts and grey backs.

**Camera**
- Desktop hero: a 40 mm-equivalent lens (vertical FOV 33.4°), eye height 1.2 m, front three-quarter view.
- Phone: FOV 50°, eye 1.55 m, pulled back so the headlights, both lamps and the wet road are all in frame.

## Integration steps for `night-road/` (on a branch, preview first, no merge without review)
1. Add `night-road/sedan.glb` (the `generic-sedan.meshopt.glb` file) and a `SEDAN-LICENSE.txt` with the CC-BY text above. Replace the Kenney credit in the `#sources` text with the Comrade1280 credit.
2. Wire `MeshoptDecoder` into the GLTFLoader (`three/addons/libs/meshopt_decoder.module.js`). Rotate the model 180° in yaw (its front faces −z), recentre it from its bounding box, and drop it to y = 0.
3. Delete `splitBody()`. Map materials by name instead:
   - `Optics` becomes the lens (emissiveMap = map).
   - `Glass_5` becomes glass.
   - `Wheel_4` keeps its map, metalnessMap and roughnessMap.
   - `Body_5` becomes paint with the recolour `onBeforeCompile` from `proto/main.js` (`genericRecipe`).
4. **Headlights stay points computed from the lenses (w = 1).**
   - Measure the two lens centres from the `Optics` vertices in car space (front 0.7 m, below 1.0 m, split by the sign of x). The prototype found (±0.616, 0.628, 1.95), with tails at (±0.572, 0.677, −2.095).
   - Store them as `Vector4(x, y, z, 1)` and apply the car world matrix (road matrix × placement) each frame, as the current `LAMPS_LOCAL` does. The matrix readout keeps showing the headlight with w = 1.
   - The beam aim is a direction `Vector4(0, −0.06, 1, 0)`, so translation doesn't move it.
   - The moon stays a direction with w = 0: `MOON_DIR.applyMatrix4(block.matrixWorld)` rotates it and never translates it.
5. Add the PMREM env scene (step "Environment" above) and set `scene.environment`. This is the change with the biggest visual payoff and is cheap after the one-time prefilter.
6. Replace the flat road box:
   - Use the asphalt material and lane-paint shader. Keep the existing `WATER_FILM_N = 1.33` and the wetness slider driving `uWet`, so the lesson's numbers still drive the picture.
   - Add the puddle `Reflector` at 0.35× resolution on phones.
7. Swap the sign faces to the atlas plus per-instance `aTile`. Keep the current per-instance `aMinRa` and the retro shader math; the prototype only adds the sign art and a base colour.
8. Add the curbs, sidewalk, lamp posts (3 instanced), buildings (1 InstancedMesh), shrubs (instanced), fence, fog and ACES at 1.35.
9. CI: all asset paths stay relative (`./sedan.glb`, `./assets/...`). The Dockerfile already ships the `night-road/` directory, so add the new `night-road/assets/` folder to it if lesson dirs are listed explicitly. The known-answer reflection tests are untouched.
10. Check on a real phone (DPR 1.5): aim for ≤ 16 ms per frame. If it's slower, lower the reflector resolution first, then the moon shadow to 512, then the shrub count.

## Known gaps in the prototype (honest list)
- Building windows still read as flat panels from close up. An interior-mapping or "fake room" texture would fix this cheaply.
- Some brick-normal specular sparkle appears at distance; it needs mip bias or a lower normalScale.
- The car paint sits on the dark side under ACES. Adjust with `?exp=` or `?paint=`.
- The behind-car "drive" view doesn't show strong sign retroreflection, because the camera is 7.5 m behind the lamps. That's physically right (observation angle), but the lesson's own camera handles it.
- The Car Concept's lower front lamps glow pinkish; they need a per-mesh check.

## Files in this folder
- `BRIEF.md` (this file), `LICENSES.md` (every third-party asset, license, credit text, provenance).
- `proto/index.html`, `proto/main.js`: standalone prototype (three.js 0.170 from jsDelivr). Serve the repo root with any static server and open `research/night-road-realism/proto/index.html?view=hero|drive&tm=aces|agx&exp=1.35&env=1.6&paint=%237d8794&wet=1`.
- `proto/assets/`: the optimized sedan (`generic-sedan.meshopt.glb`) and the Poly Haven CC0 textures, models and HDRI used.
- Screenshots and the other car candidates were not committed (study only).
