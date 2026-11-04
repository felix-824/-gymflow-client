# FD-1D Programs cinematic imagery

Continuation/recovery audit: branch `modification`, HEAD `09fa70c`. The unfinished work already contained the new WebP, its provenance/prompt document, the Programs image-map change and eight lines of Programs crop/overlay CSS. No FD-1D commit, completion report or test modification existed at recovery. Those valid changes were preserved. No image regeneration, restore, reset or deletion was performed during recovery.

1. **Starting HEAD:** `09fa70c fix: separate home closing from footer`. FD-1C.1 is human-approved and frozen.

2. **Programs files inspected:** `pages/program/index.tsx`, `libs/components/common/DiscoveryPageBanner.tsx`, `scss/discovery-page-banner.scss`, existing ProgramCard and discovery-header tests. The current banner and local image were inspected before selecting a replacement.

3. **Shared discovery architecture inspected:** image map, EN/KR/RU copy, decorative priority Next Image, inner copy container, accessible breadcrumb, shared sizing/overlay rules and the Gyms/Trainers variant-specific crop rules. The shared component and established layout are preserved.

4. **Previous Programs asset/problem:** `/img/fiber/strength-dumbbells.webp`, 1200 × 800, 44,674 bytes. Although the file is 3:2 landscape, the large centered, front-facing athlete does not suit the roughly 3.7:1 desktop header. `cover` displays only about 41% of its source height at 1440px, producing a subject-dominant crop. The old asset remains intact for other consumers.

5. **Local inventory:** all local raster paths, dimensions and sizes were inventoried. Existing fitness files are mostly portrait or 1200px-wide centered subjects; wide legacy imagery depicts homes/cities. The 1870 × 841 Gyms interior and Trainers coaching scenes are suitable for their existing identities, and remain unchanged. They do not supply the requested active-training identity.

6. **Chosen strategy:** retain the completed dedicated AI-generated panoramic gym/training scene, with one athlete performing a kettlebell goblet squat on the right and quiet left space. Optimize locally through the existing Sharp dependency. No hotlink, stock download, runtime media service, new dependency or video.

7. **Final asset:** `public/img/discovery/programs-training.webp`.

8. **Source dimensions:** 2172 × 724, genuinely panoramic 3:1 PNG, 2,320,280 bytes. Original: `C:/Users/lenovo/.codex/generated_images/01a1a0b2-3a91-79d3-af4c-16f178920943/exec-dbec14d7-8242-4db9-8828-90f0a61658be.png`.

9. **Optimized dimensions:** 2172 × 724, preserved without crop, resizing, stretching or upscaling. WebP quality 82, effort 6.

10. **Optimized size:** 143,292 bytes (approximately 140 KiB). The source remains high enough resolution for the existing desktop header; the application retains responsive Next Image sizing.

11. **Provenance:** created November 5, 2026 using the built-in OpenAI `image_gen` tool. This is decorative AI-generated imagery, not an actual GymFlow person/facility photograph or a represented stock-source license. Original SHA-256 `2B3FA3AC55298408C0E94C6E6B8E1D8BB2C6482138E77CF89B285BB56077C725`; WebP SHA-256 `A37C68FB2BF4F7A1C972F2A7AFC816CDD9E24E0F422FAE29BEB7D0FBEFE82230`.

12. **Exact prompt:** preserved verbatim in [PROGRAMS_SOURCE.md](../../public/img/discovery/PROGRAMS_SOURCE.md), with original path, dimensions, encoding and both hashes. No second image was generated during task recovery.

13. **Exact changed files:** `libs/components/common/DiscoveryPageBanner.tsx`; `scss/discovery-page-banner.scss`; `public/img/discovery/programs-training.webp`; `public/img/discovery/PROGRAMS_SOURCE.md`; `scripts/test-discovery-headers.cjs`; this report, `docs/ai/FD_1D_PROGRAMS_IMAGERY.md`.

14. **Banner structural changes:** none. Only the Programs image-map entry changes. Title, eyebrow, description, breadcrumb, markup, image priority, `sizes`, empty alt text and all existing EN/KR/RU copy remain intact. No focusable decorative media or new UI.

15. **Overlay:** Programs joins the existing discovery-family overlay rules. This retains a strongly dark left text zone while reducing the previous uniform dark wash over the right training scene. The restrained warm lower treatment and mobile readability scrims match the family. Gyms/Trainers rule declarations are unchanged.

16. **Desktop crop:** `object-fit: cover; object-position: center 50%`. The 3:1 source preserves substantially more vertical context than the old 3:2 file; the complete exercise pose remains visible at 1440px, with the head, hands and kettlebell clear of the copy.

17. **Tablet crop:** the same centered `cover` framing. At 1024 × 340 the source almost matches the rendered aspect ratio, so nearly the full scene is visible without extreme positioning or extra zoom.

18. **Mobile crop:** Programs-specific `80% 50%` below 768px. It selects the training bay on the right, retains the athlete's head, kettlebell and squat stance, and keeps the existing left-aligned copy readable. No scale transform or mobile height increase.

19. **Banner height before/after (EN):** 1440px — 388.796875px / 388.796875px; 1024px — 340px / 340px; 390px — 320px / 320px. No height, padding, typography, grid or spacing declaration changed. Existing locale-dependent wrapping remains supported.

20. **Content below unchanged:** no Programs page edit. Heading, name search, quick filters, sidebar/drawer, count, sort and card/grid geometry are preserved. Native previews use nine real ProgramCard components with deterministic isolated data to compare content outside the banner.

21. **ProgramCard unchanged:** no card component/style/image-source/size/content/Like handler change. The old dumbbell asset is not replaced in other uses. Real card rectangles remain identical in the native comparison.

22. **Search/filter/sort/pagination unchanged:** no application handler, inquiry, route, URL, query or state change. The existing 13-check listing suite passes. Its readiness wait now requires pagination to be enabled before clicking: the original test could click the existing disabled loading control after a search request started. No assertion or application loading behavior was removed, and no timeout was extended.

23. **Home unchanged:** no Navbar, Hero, Category, Discover Programs, Meet Trainers, Community or Home layout/style edit. Existing Home-ending behavior checks passed. Native comparison covers upper Home section/card geometry plus Hero and ending captures.

24. **Approved Closing/Footer unchanged:** `FinalCta.tsx`, its SCSS, Home Footer SCSS, shared Footer and layout files remain untouched. Their copy, crop, section boundary, navigation and dimensions remain frozen.

25. **Gyms banner unchanged:** image-map value, asset bytes, crop positions and overlay declarations remain unchanged. Native comparison includes the actual listing viewport at all three widths.

26. **Trainers banner unchanged:** image-map value, asset bytes, crop/scale positions and overlay declarations remain unchanged. Native comparison includes the actual listing viewport at all three widths. TrainerCard is untouched.

27. **GraphQL/auth/business unchanged:** no Apollo/GraphQL operation or option, auth/session/refresh/logout, authorization/role, reservation, TrainerGymAccess, backend, account/detail/community/help/workspace/admin or bottom-navigation change. No production access, database mutation, seed, migration, deployment or push. All previews/tests use local isolated fixture responses.

28. **1440px inspection:** wide, sharp gym environment; a small training subject on the right; calm left text zone; complete exercise pose visible without an oversized face. Existing title and transition into Find Your Perfect Program remain in place.

29. **1024px inspection:** the full gym/training composition remains useful, with a modest subject scale and readable copy. The unchanged 340px header leads into the same content geometry.

30. **390px inspection:** meaningful training scene with the head and exercise pose in frame, no extreme zoom, readable title/description/breadcrumb, unchanged 320px EN header and unchanged Navbar. No additional control or animation.

31. **Horizontal overflow:** none in the 27 listing locale/width cases or six Home/Footer cases. Document width stays within the viewport, title/breadcrumb fit inside the banner, and existing content start positions are preserved.

32. **Focused tests:** `yarn node scripts/test-discovery-headers.cjs` — 13 passed after the test readiness correction; `yarn node scripts/test-home-ending.cjs` — 12 passed, including Community loading/error/empty/Retry, localized closing and 72 Footer locale/role/device/variant combinations. No real API/database is used. Initial pagination failures were traced to clicking a disabled loading button and are not hidden as a passing run.

33. **Visual regression:** passed all 27 listing cases and six Home/Footer cases. At 1440/1024/390, Programs banner/title/breadcrumb, search controls, headings and nine real ProgramCard rectangles are identical to the pre-task baseline. Programs Navbar and all content pixels outside the banner match exactly; full Gyms/Trainers viewport pixels also match. Home upper-section/card geometry, Hero pixels, approved Community/Closing/Footer capture pixels and non-Home Footer pixels match. Initial captures showed photo resampling differences despite unchanged geometry; deterministic software rendering and synchronized local image decoding resolved them without an application/UI change or relaxed pixel assertion. The initial lazy-image capture wait was corrected only in the temporary harness. These are actual component/compiled-SCSS previews with fixture data, not full running-app/backend E2E or human approval.

34. **Typecheck:** `yarn typecheck` passed (`tsc --noEmit --incremental false`).

35. **Scoped lint:** `yarn lint --no-cache --file libs/components/common/DiscoveryPageBanner.tsx` passed without ESLint warnings/errors. Existing Next lint deprecation/workspace-root notices remain. Task-scoped `git diff --check` passed; the protected translation's pre-existing whitespace is preserved.

36. **Protected translation SHA-256 before/after:** `C57B28C4F5AF88E38688F1BFE3289710EEDA2E387C0F50E1A060BEBFD771502A`. The original modification remains unchanged, unstaged and excluded from the task commit.

37. **G7C-B status/hashes:** all seven existing `deploy/linux/` candidates match the pre-task inventory, remain untracked/unstaged/uncommitted, and were not restored/deleted/modified. Full hashes appear below.

38. **Git status:** six task files form one focused commit. Expected post-commit status is only ` M public/locales/en/common.json` and `?? deploy/`, with an empty staging area; final exact status is verified in the handoff response.

39. **Commit:** `feat: upgrade programs banner imagery`; generated hash is supplied in the final handoff. Previous commits remain intact; no amend or push.

40. **Remaining human QA:** first open `/program` at desktop 1440px and judge the training image, pose realism, subject scale, sharpness, left text contrast and transition below. Then inspect at 390px for the crop, head/stance visibility, copy, breadcrumb and content start. Optionally inspect 1024px and briefly confirm Home Closing/Footer plus Gyms/Trainers remain familiar. Do not declare final visual PASS until the user approves; no later phase is started.

Native listing evidence: `%TEMP%/gymflow-fd1d-5wUoxs/` (before, using read-only `09fa70c` banner component/SCSS) and `%TEMP%/gymflow-fd1d-1v6XaR/` (after). Both include `geometry.json` and Programs before/after captures at each width; after captures additionally cover EN/KR/RU. Home/Footer evidence: `%TEMP%/gymflow-fd1c-rOInoZ/` (before) and `%TEMP%/gymflow-fd1c-44csPZ/` (after). The screenshots are temporary local QA artifacts. One batched visual inspection covered the final banner at all three widths; capture debugging did not change its design.

| Preserved `deploy/linux/` file | Before = after SHA-256 |
| --- | --- |
| `.gitattributes` | `A79691A93B46E49CE460C26EF22AFCC03D6ECA1E63BF2EDBC20E96159510F6C9` |
| `frontend-build.env.example` | `F739121BA7166E9780D38E42804F5B8899D9B9EC5A590F6EE5FBA8435511BDCF` |
| `gymflow-frontend.service` | `A1D76218625F3A90772F0428BBA316DBDEE436003225E60DB2E3F6756D582F85` |
| `README.md` | `049C7DB15CEA0615F5A03A55E2345118F66661536E4E1C83DCB0B84104D27CF3` |
| `test-package.cjs` | `813088C3A6BE4B15A63E0DE77237A80171E55E5B7215DDAFB21BA5168CB360C5` |
| `validate-graphql.cjs` | `78963FB4981193DD0F3E3B842601B897A2C903137F0C1D277E0C3535997DF44D` |
| `VALIDATION.md` | `5122657A4255E508025DD0308FF4A6F0CA39EEE700AB472A76A11BFE78D6DB3E` |

FD-1D PROGRAMS CINEMATIC IMAGERY — READY FOR HUMAN VISUAL QA
