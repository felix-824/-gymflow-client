# Discovery banner imagery — FD-1B.1

These two local decorative banner assets were created for GymFlow with the built-in OpenAI `image_gen` tool on November 4, 2026. They are AI-generated scenes, not photographs of actual GymFlow facilities, members or trainers. They are not Pexels assets and no third-party stock license is represented. No remote image is loaded at runtime. Human visual approval remains pending.

| Asset | Dimensions | Bytes | Composition |
| --- | --- | --- | --- |
| `gyms-interior.webp` | 1870 × 841 | 185,556 | Wide empty gym interior, quiet wall on left, treadmills, strength equipment and room depth across center/right |
| `trainers-coaching.webp` | 1870 × 841 | 79,396 | Wide gym scene, quiet left side, two adults discussing a workout clipboard on right |

Both source PNGs are genuinely wide landscape compositions (approximately 2.22:1). They were encoded with the existing Sharp dependency as WebP quality 82, effort 6, at their original dimensions. No cropping, stretching or upscaling was applied to the files. Display art direction uses variant-specific `object-position`, full-bleed `cover` and overlays. The original PNGs remain in the generated-images directory; the application references only the committed local WebPs.

## Provenance and integrity

Original generated PNG directory: `C:/Users/lenovo/.codex/generated_images/01a1a0b2-3a91-79d3-af4c-16f178920943/`.

| Asset | Original PNG | Original SHA-256 | WebP SHA-256 |
| --- | --- | --- | --- |
| Gyms | `exec-9e2bee72-a7de-4005-b062-c3591dbfe213.png` | `B7B898F96D455B973C09EF0EFC2C65ACCCE9D77B83FF42307271F275792ADB05` | `746856E0AD73DCF39EFCB2A55A15E04865F3D7D9519F9F62B2449ACB9EA7605B` |
| Trainers | `exec-25e0e1b5-4f37-4fbf-ba18-00cb2666f559.png` | `E2CCAF6E40C88485CCD3E4E59F489C7C1CE39F78CE88C2A9D8168D923BB87E74` | `80CDC23FE235728533AA7E4E487886DBA2E990EA1C784FCEC68423966906CB6A` |

## Exact generation prompts

### Gyms

Create one photographic website banner background asset, not a mockup, no typography. Save a project-bound generated image. GymFlow Gyms discovery banner. Ultra-wide panoramic aspect ratio approximately 21:9 or 16:6, production-quality 1920px or greater landscape if available. Entire scene photographed wide with a 24mm architectural lens: spacious modern premium fitness center, depth down a room with neatly spaced treadmills along tall windows and professional strength equipment farther right, charcoal rubber floor, graphite walls, architectural ceiling lighting and restrained warm amber highlights compatible with coral accents. The GYM INTERIOR is clearly visible, no people. Composition critical: leftmost 40% is a quiet darker wall and unobtrusive floor with negative space for HTML text; scene opens across center/right, many pieces of equipment at normal scale, full room architecture visible, no one object dominates, no macro equipment shot. Eye-level wide real-estate/interior photography composition, realistic material and equipment details, natural cinematic contrast without crushing the entire right scene into black. Do not draw website UI, text, letters, logos, watermarks, split panels or borders. Purpose-composed wide banner, not a portrait photograph cropped into a banner.

### Trainers

Create ONE photorealistic editorial website banner background photograph, not a UI mockup. Ultra-wide panoramic landscape approximately 21:9 or 16:6; production-quality 1920px or greater landscape if available. GymFlow Trainers discovery page. Authentic coaching interaction between two adult people in a premium modern gym: friendly professional trainer in plain charcoal sportswear standing next to a client in a muted warm-grey athletic outfit, both looking together at a small workout clipboard the trainer holds, trainer explaining a workout, natural candid body language, no posing toward camera. Both people fit together in the RIGHTMOST quarter of the panoramic image, positioned between 72% and 92% of image width, heads and torsos clearly visible with generous air above heads, no giant face and no bodybuilder portrait. Camera several meters away, eye-level 35mm architectural/editorial photograph, wide contextual gym scene with strength racks and a bench behind them. Left 55% quiet darker gym wall and floor with subtle equipment depth only, reserved for HTML headline text; central space transitions naturally toward the pair on right. Graphite and charcoal palette, architectural soft lights, subtle warm amber highlights compatible with coral accents. People are well exposed and recognizable as a coaching pair, while the left is dark and calm. Realistic anatomy, accurate hands and natural faces, ordinary athletic adults. No text, no letters, no logo, no watermark, no website UI, no frame, no collage. The source must be genuinely wide so a panoramic website banner shows the scene without magnifying faces. Compose for left-aligned text and preserve the relationship of BOTH people on the right.
