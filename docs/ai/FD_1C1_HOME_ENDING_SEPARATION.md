# FD-1C.1 Home ending separation

The final reference supplied in chat on November 5, 2026 is the composition target: light Community breathing space, a compact photographic closing with copy left and people right, then a separate solid dark Footer. Unrelated screenshot UI, seated poses, legal links and decorative effects are not copied. The existing approved coaching asset is retained as requested.

1. **Starting HEAD:** `aed6789 feat: polish home closing and footer`, branch `modification`. This is a follow-up; existing history is preserved.

2. **Current implementation inspected:** `FinalCta.tsx`, its `final-cta.scss`, Home `footer.scss`, shared `Footer.tsx`, Home/basic/full/booking layout Footer consumers, the previous `FD_1C_HOME_ENDING.md`, and existing Home-ending/Footer regression scripts. The current local coaching image and pre-task native rendering were inspected directly. Backend migration/decision/frontend context and the corresponding legacy Nestar Footer were also read.

3. **Root visual cause:** the closing used an opaque bottom fade into `#12151d`, exactly matching the Footer. Its 547px desktop height, asymmetric bottom padding and the Footer's generous top/copyright spacing prolonged that uninterrupted dark area. The photograph disappeared before the Footer began.

4. **Exact files changed:** `libs/components/homepage/FinalCta.tsx`; `scss/pc/homepage/final-cta.scss`; `scss/pc/homepage/footer.scss`; `scripts/test-home-footer.cjs`; this report, `docs/ai/FD_1C1_HOME_ENDING_SEPARATION.md`.

5. **Closing structure:** retained the same section, accessible heading, two-line localized message, supporting copy and lazy decorative Next Image. Added only the small GymFlow brand accent shown in the reference. No CTA, metric, nested card, new wrapper architecture, rounded floating panel or shadow.

6. **Image strategy:** reused `/img/discovery/trainers-coaching.webp`, 1870 × 841, 79,396 bytes. Its warm gym lighting, quiet left wall and coaching pair on the right support the approved hierarchy without replacement. This is the existing AI-generated decorative scene documented in `public/img/discovery/SOURCES.md`, not an actual GymFlow facility/account photograph. No asset, provenance, dependency, remote source or video changed. Asset SHA-256 remains `80CDC23FE235728533AA7E4E487886DBA2E990EA1C784FCEC68423966906CB6A`.

7. **Crop/position:** retained desktop/tablet `cover` at `78% 25%` and mobile `100% 50%`. Desktop height is now `clamp(340px, 28vw, 420px)` with symmetric 56px vertical padding. A horizontal left scrim protects copy while leaving the right photograph visible through the lower edge. Mobile retains a controlled 440px minimum with the people above the copy and a localized bottom scrim for readability. Neither face is cut by the frame in the inspected 390px view.

8. **Footer structure/styling:** `Footer.tsx` and every destination remain unchanged. Home alone uses established dark `#181a20`, 40px/24px desktop top/bottom padding, and tighter copyright spacing. Mobile uses 32px top padding plus safe-area-aware bottom padding. Brand/Explore/Support layout, role-aware account link, existing copyright, keyboard focus styles and 44px link targets remain. No unsupported legal/social/contact/newsletter link is added.

9. **Visual separation:** the photographic section ends directly at a 1px `#2b303a` Footer boundary, followed by a uniform dark surface. The desktop bottom fade is removed. There is no empty block below the photograph and no white stripe between sections. Home-only selectors preserve shared variants.

10. **Coral decoration:** the approved second headline remains coral; a restrained 28px coral line accompanies the small GymFlow accent. No atmospheric wave or animation is added: the asset's existing warm light supplies sufficient character. The closing remains static under reduced motion as well as normal preferences.

11. **Community unchanged:** no Community component, style, article data/query, engagement metadata, image, destination, dimensions or interaction changed. Its existing light bottom breathing space remains. Native article rectangles matched the pre-task baseline; merge/filter/limits, links, dates, metadata, loading/error Retry/empty checks passed.

12. **Home Hero unchanged:** component, media architecture, height, copy, CTA and styles remain untouched. Eleven Hero behavior checks passed; native Hero/Navbar screenshots matched the baseline pixel-for-pixel at all three widths in the completed comparison.

13. **Categories unchanged:** no component/style/card edit. Native section/card rectangles matched the pre-task baseline; existing Home navigation/layout regression coverage was retained.

14. **ProgramCard unchanged:** no component, dimensions, grid, crop, Like behavior, query or destination change. Native upper-Home rectangles matched; the existing 43-check real-card/responsive regression suite passed.

15. **TrainerCard unchanged:** no TrainerCard, TopTrainerCard, Meet Trainers or corresponding style change. Native section/card rectangles matched the baseline.

16. **Programs/Gyms/Trainers unchanged:** no listing page, cinematic header, banner image, filter, sort, pagination, search or card/grid change. Thirteen discovery-header/listing checks passed. Native header/banner geometry matched at all widths; Programs header/Footer screenshots were pixel-identical. Programs background replacement remains a separate future task.

17. **Non-Home Footer unchanged:** shared Footer/layout files are unedited. Three compiled-style checks verified that default/programs variants receive no changed computed styles. Native header/banner/Footer/link rectangles matched across nine non-Home component contexts at three widths: Programs, Gyms, Trainers, Community, Help, Gym Detail, Trainer Detail, Program Detail and Booking.

18. **GraphQL/auth/business unchanged:** no Apollo document/options, routing implementation, auth/bootstrap/refresh/logout, role/security, reservation, TrainerGymAccess or backend change. No production access, application database mutation, push or deployment. Preview/test responses are isolated local fixtures, not a running-backend E2E test.

19. **1440px result:** closing reduced from approximately 547px to 403px; Footer from 402px to 339px. Copy is left-aligned with coral second line; both people and gym equipment remain visible on the right through the bottom edge. The distinct Footer begins immediately after the photograph.

20. **1024px result:** closing reduced from 440px to 340px; Footer is approximately 339px. Copy remains separate from the pair, the gym remains visible, and the Footer retains balanced columns.

21. **390px result:** closing remains 440px in EN/KR/RU previews; Footer is approximately 472px. Both faces remain visible above naturally wrapping copy; the coral second line remains prominent. Footer brand precedes two navigation columns and the copyright row. Home has no fixed bottom navigation to obscure it; non-Home bottom navigation is unchanged.

22. **Overflow:** no horizontal overflow in all 36 native cases. Headings remain within the closing, Footer links remain inside the viewport with 44px targets, and closing/Footer boundaries are adjacent without overlap. Decorative media creates no focus target. Existing Footer focus and hover styles remain.

23. **Focused tests:** `yarn node scripts/test-home-ending.cjs` — 12 behavior groups passed, including EN/KR/RU and 72 Footer locale/role/device/variant combinations; `yarn node scripts/test-home-footer.cjs` — three style/isolation checks passed; `yarn node scripts/test-home-programs.cjs --browser` with the existing local Edge executable — 43 checks passed; `yarn node scripts/test-home-hero.cjs` — 11 passed; `yarn node scripts/test-discovery-headers.cjs` — 13 passed; standalone `yarn node scripts/test-home-discovery.cjs` — 57 passed, including actual layout order, Categories/search, role-aware navigation and mobile bottom-navigation destinations.

24. **Visual regression:** native comparison passed 36 cases against the fresh `aed6789` baseline: nine Home locale/width cases plus 27 non-Home contexts. Upper Home/category/program/trainer/Community card geometry remained identical; Hero/Navbar and Programs captures matched pixel-for-pixel at 1440/1024/390. Initial temporary preview execution exhausted Node's heap; its unbounded Buffer assertion output was replaced with bounded equality, and the full rerun passed without another application/UI edit. One batched visual inspection covered desktop/tablet/mobile; no further polish loop was performed. This is automated component/compiled-SCSS evidence and agent inspection, not human visual approval.

25. **Typecheck:** `yarn typecheck` passed (`tsc --noEmit --incremental false`).

26. **Scoped lint:** `yarn lint --no-cache --file libs/components/homepage/FinalCta.tsx` passed with no ESLint warnings/errors. Existing Next lint deprecation/workspace-root notices remain. Task-scoped `git diff --check` passed; the pre-existing protected translation whitespace is left intact.

27. **Protected translation before/after:** SHA-256 `C57B28C4F5AF88E38688F1BFE3289710EEDA2E387C0F50E1A060BEBFD771502A` in both inventories. Its original modification is preserved, unstaged and excluded from the commit.

28. **G7C-B candidates:** all seven files under `deploy/linux/` match the pre-task SHA-256 inventory, remain untracked/unstaged/uncommitted, and were not modified, restored or deleted. Exact hashes are listed below.

29. **Git status:** task files form one focused commit. The intended post-commit working tree is only ` M public/locales/en/common.json` and `?? deploy/`, with the staging area empty; final exact status is verified in the handoff response.

30. **Commit:** `fix: separate home closing from footer`. Its generated hash is supplied in the final handoff. No amend, reset, rebase, push or deployment.

31. **Remaining human visual QA:** first inspect Home desktop, Community → Closing → Footer, against the supplied reference. Then inspect Home at 390px for copy/people crop, section boundary, column rhythm and copyright clearance; inspect 1024px as an intermediate check. Finally visit one non-Home public page (Programs is the native baseline) and confirm its Footer appearance/links remain familiar. Human visual PASS is not claimed; no next phase is started.

Native evidence: pre-task `%TEMP%/gymflow-fd1c-ZPAKF7/geometry.json`; completed comparison `%TEMP%/gymflow-fd1c-aaU1OG/geometry.json`, `after-home-{1440,1024,390}.png`, `after-hero-{1440,1024,390}.png`, and `after-program-{1440,1024,390}.png`. These are temporary local artifacts, not committed media.

| Preserved `deploy/linux/` file | Before = after SHA-256 |
| --- | --- |
| `.gitattributes` | `A79691A93B46E49CE460C26EF22AFCC03D6ECA1E63BF2EDBC20E96159510F6C9` |
| `frontend-build.env.example` | `F739121BA7166E9780D38E42804F5B8899D9B9EC5A590F6EE5FBA8435511BDCF` |
| `gymflow-frontend.service` | `A1D76218625F3A90772F0428BBA316DBDEE436003225E60DB2E3F6756D582F85` |
| `README.md` | `049C7DB15CEA0615F5A03A55E2345118F66661536E4E1C83DCB0B84104D27CF3` |
| `test-package.cjs` | `813088C3A6BE4B15A63E0DE77237A80171E55E5B7215DDAFB21BA5168CB360C5` |
| `validate-graphql.cjs` | `78963FB4981193DD0F3E3B842601B897A2C903137F0C1D277E0C3535997DF44D` |
| `VALIDATION.md` | `5122657A4255E508025DD0308FF4A6F0CA39EEE700AB472A76A11BFE78D6DB3E` |

FD-1C.1 APPROVED HOME ENDING — READY FOR HUMAN VISUAL QA
