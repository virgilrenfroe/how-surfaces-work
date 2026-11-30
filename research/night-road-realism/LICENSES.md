# Third-party assets in research/night-road-realism

Checked live on 2026-11-30 (ET).

## Sedan: CC-BY 4.0 (credit required)

**Credit line (use exactly):**

> "Generic passenger car pack" (https://skfb.ly/6sUFy) by Comrade1280, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Sedan extracted, re-textured and recoloured for this lesson.

- Source page: https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5
- Sketchfab API on 2026-11-30: license "CC Attribution" ("Author must be credited. Commercial use is allowed."), downloadable, published 2017-08-15. The author's description says the cars bear "minimum to none similarities to real life cars".
- **Provenance:** re-downloading from Sketchfab was not possible. The download API returns 401 without a signed-in Sketchfab account, and none was created.
  - The pack came instead from a public redistribution under the same CC-BY 4.0 license: github.com/zeshhaan/wrp-astro, path `assets-src/comrade1280/generic-passenger-car-pack.glb`, git blob sha c45385de316c46465499c6c42c74306cdcf266cb, 11,761,956 bytes, sha256 a2d5667f3a1d47fa0dbb84cf2cf76b8aeee6a69f7fff209af09973c625f9be6e. Its README carries the same attribution.
  - Before production, re-download the official file from Sketchfab while signed in and re-run the extraction.
- **Changes we made:**
  - Kept only the sedan body and its four wheels.
  - Recentred and scaled to metres.
  - WebP textures at 1024 px, meshopt-compressed with glTF-Transform 4.5.1.
  - Paint recoloured in-shader.
- File: `proto/assets/generic-sedan.meshopt.glb`: 7,122 triangles, 403,436 bytes (373 KB gzip).

## Poly Haven assets: CC0 1.0 (no credit required)

Poly Haven license page: "All assets ... are licensed as CC0". Each asset was downloaded through the Poly Haven API (https://api.polyhaven.com/files/<id>) and then resized to WebP or optimized with glTF-Transform.

| Asset id | Page | Files here |
|---|---|---|
| asphalt_02 | https://polyhaven.com/a/asphalt_02 | asphalt_02_diff/nor/arm.webp |
| concrete_pavement | https://polyhaven.com/a/concrete_pavement | concrete_pavement_*.webp |
| sparse_grass | https://polyhaven.com/a/sparse_grass | sparse_grass_*.webp |
| brick_wall_02 | https://polyhaven.com/a/brick_wall_02 | brick_wall_02_*.webp |
| street_lamp_01 | https://polyhaven.com/a/street_lamp_01 | street_lamp_01.glb (30,610 → 7,820 tris) |
| shrub_03 | https://polyhaven.com/a/shrub_03 | shrub_03.glb (8,287 → 4,130 tris) |
| moonlit_golf (HDRI) | https://polyhaven.com/a/moonlit_golf | moonlit_golf_512.hdr (1k HDR box-downsampled to 512×256, moon clamped to 60) |

## Procedural (ours)
Lane paint, sign faces (speed limit, curve warning, guide sign), chain-link texture, glow sprites, metallic-flake normals and contact shadow are all generated in code.

## Libraries
- three.js 0.170.0 (MIT), loaded from jsDelivr.
- The meshopt decoder is part of three.js addons (MIT, from zeux/meshoptimizer).
