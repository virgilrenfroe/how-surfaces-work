# How Surfaces Work

![How Surfaces Work](og.png)

A materials lab for art, design, and intro materials science.

**Live:** https://seethesystems.com/how-surfaces-work/

Railway preview (same source): https://how-surfaces-work-production.up.railway.app/

The root page is the hub. Lessons 01–14 are flat files in `demos/` (`01-materials.html` through `14-albedo.html`). The wet night road is lesson 05’s applied page at `applied/05-sign.html`. `applied/night-road.html` is a stub that sends the old address there. Shared CSS and the optics formulas (`assets/optics-core.mjs`) live in `assets/`. Old public paths such as `/wet/` and `/sheen/` are small HTML stubs with a canonical link, a meta refresh, and `location.replace()`, so they work on a plain static server. Caddy also 301s those paths. Single-page three.js exhibits. One shared WebGL context; specimens render via scissor/viewport into DOM regions (three.js multiple-elements pattern).

Known-answer checks live in `tests/known-answers.mjs` and import `assets/optics-core.mjs`, the same functions the lesson pages use. `node tests/known-answers.mjs` exits non-zero when a check misses. A wrong F0 (half the Fresnel value) fails that script.

## Specimens

1. **MatCap** — procedural chrome / satin / clay lookups
2. **PBR MeshStandardMaterial** — RoomEnvironment + PMREM; roughness/metalness
3. **MeshPhysicalMaterial** — clearcoat car paint + anisotropic brushed metal
4. **Centerpiece** — MatCap vs PBR under a shared orbiting light

## Local

```bash
python3 -m http.server 8877
node tests/known-answers.mjs
```

The node scripts check Lessons 01–14, relative internal links, the shared lesson order, and that every lesson directory linked from the home page is shipped by the image. They do not start a browser. `node tests/relative-paths.mjs` fails if any HTML, JS, or CSS uses an internal root-absolute `href` or `src` (a path starting with `/`, other than a protocol-relative `//` URL). Lesson links are relative so the same files work at the Railway site root and under `/how-surfaces-work/` on GitHub Pages. `node tests/image-lessons.mjs` fails if a linked lesson directory is missing from the Docker build. GitHub Actions runs these scripts on every push and pull request. A wrong GGX height (using α in place of α²) fails the known-answer script.

## Stack

- three.js `0.170.0` (CDN import map)
- Google Fonts: Bricolage Grotesque, Instrument Sans, Space Mono
- No backend, no HDR downloads
- Hosted on Railway (Caddy static) with GitHub Pages as the matching pattern when available

## Technical notes (moved out of the learner UI)

These used to appear as on-page copy. The page now speaks only to students and teachers. The details live here.

- **Stack:** three.js 0.170 via CDN import map. Static `index.html` + `main.js`.
- **One shared WebGL canvas** (`canvas#c`, fixed, full viewport). Each specimen, plus the hero, is a scissor/viewport region aligned to a DOM `.view[data-scene]` box (three.js multiple-elements pattern). There is no second canvas or context.
- **Hero:** Chrome PBR torus knot. Rendered into a small render target (320 px wide, sized to the hero aspect), then drawn into the hero scissor region with a fullscreen-quad glyph/halftone shader tinted steel #5b7088. A reveal edge (slow sweep, or pointer drag/hover) shows the true PBR render. The post pass disables tone mapping, so ACES runs only once.
- **DPR cap:** about 1.5 on mobile/coarse pointers and about 2 on desktop.
- **Offscreen skip:** a region whose DOM box is outside the viewport is not drawn. This includes the hero once you scroll past it.
- **Visibility:** the animation loop pauses while the tab is hidden.
- **Reduced motion:** a live `prefers-reduced-motion` listener stops auto-rotation and orbit lights, freezes the hero sweep at a static frame, and pauses the CSS ticker.
- **Colour:** ACES Filmic tone mapping with sRGB output. Sliders listen to both `input` and `change`.
- Specimen 02 lights with a procedural three.js `RoomEnvironment` prefiltered via PMREM; no HDR file is downloaded.
- **QA hooks:** `window.__HSW` (and `window.__HTW` on Textures) exposes renderer, scenes, shared state, frameCount, heroPost, and webglContexts() for `qa.mjs` (Playwright). Run it with `HSW_URL=<url> node qa.mjs`. It checks a single canvas, a non-blank hero, specimen rendering, controls, scissor alignment, anchors, fonts, offscreen skip, reduced motion, and visibility.
- **Hosting:** Railway (Caddy static Dockerfile + Caddyfile + railway.toml), project `how-surfaces-work`.
- **Workflow (from now on):** new lesson work goes on a branch with a GitHub PR and a separate preview deploy, not straight to `main`/production.

## Lesson 02 — How Soft Surfaces Shimmer (`/sheen/`)

Same static hosting pattern. Accent: violet `#b388ff` + cyan `#5ce1e6`.

### Specimens
1. **Sheen** — cushion + sphere; `sheen`, `sheenRoughness`, `sheenColor`
2. **Iridescence** — thin-film sphere; `iridescence`, `iridescenceIOR`, `iridescenceThicknessRange`
3. **Soft transmission** — wax/jade/milky plastic; `transmission`, `thickness`, `attenuationColor` / `attenuationDistance` (not clear glass)
4. **Centerpiece** — sheen vs iridescence vs plain satin under a shared view-angle slider / auto-orbit

### Technical notes (learner UI stays clean)
- One shared canvas (`#c`); scissor/viewport regions; hero glyph reveal tinted violet.
- DPR cap ~1.5 mobile / ~2 desktop; offscreen skip; pause when tab hidden; live `prefers-reduced-motion`.
- ACES + sRGB; RoomEnvironment via PMREM; no HDR downloads.
- Sliders bind both `input` and `change`. Specimens use `scroll-margin-top`.
- QA hooks: `window.__HSW` on `/sheen/` (same shape as Lesson 01).
- Preview workflow: branch + PR + separate Railway preview service — do not merge straight to production.

## Lessons 03–14

- **Lesson 03** `/index-mirror/` — F0 = ((n−1)/(n+1))² from pinned indexes (Daimon water, classroom n = 1.5, SCHOTT N-BK7, Peter diamond). Fresnel versus Schlick.
- **Lesson 04** `/wet/` — Lekner and Dorf wet-albedo model, plus Ångström’s measured sand (0.182 / 0.091) and black-mold (0.141 / 0.084) pairs quoted by that paper. The model is not substituted for those measurements. A polished plate does not use the trapped-light albedo.
- **Lesson 05** `/sign/` — FHWA Table 1 (ASTM D4956-09) white minima at 0.2° / −4°: Type I 70, Type III 250, Type XI 580 cd/lx/m². Type I and III extra angles from ASTM D4956-19. MUTCD maintained white-on-red floors 35 and 7 with a 3:1 contrast rule, kept separate from the new-sheeting table.
- **Lesson 06** `/spread/` — GGX distribution. At the normal, D = 1/(π α²). α = 0.2 gives 7.9577. The art remap is α = roughness².
- **Lesson 07** `/matte/` — Lambert irradiance E/E₀ = cos θᵢ. Matte radiance ρ E / π does not depend on view. ρ above 1 is rejected.
- **Lesson 08** `/budget/` — White furnace and R + T = 1. An added specular term on top of ρ = 1 is flagged.
- **Lesson 09** `/gold/` — Johnson and Christy 1972 n,k via refractiveindex.info, and Rakić 1995 for aluminum. Conductor F0. A dielectric control does not use that formula.
- **Lesson 10** `/glow/` — Emitted plus reflected. Lights off leaves only emission. A “only shine” label that still emits fails.
- **Lesson 11** `/thickness/` — Beer–Lambert T = exp(−4π k d / λ). The tint is a worked example (`measured: false`), not a catalog glass. N-BK7 k = 6.9658×10⁻⁹ at 0.546 µm is the published clear comparison.
- **Lesson 12** `/gloss/` — ASTM D523 n = 1.567 is 100 gloss units. NPL reflectances 4.908%, 10.006%, 61.915%. Angle rule: 20° above 70 GU at 60°, 85° below 10.
- **Lesson 13** `/trace/` — ISO 4287 Ra and Rq. Bennett–Porteus small-roughness TIS at σ/λ = 0.01 is 0.015791. No Ra-to-highlight conversion.
- **Lesson 14** `/albedo/` — Sandia/PVsyst guidance ranges, not coupon measurements. Warren 1982 late-winter/early-spring envelope 0.75–0.90 contains 0.82. No ice albedo is stated.


## License

MIT. See [LICENSE](LICENSE).
