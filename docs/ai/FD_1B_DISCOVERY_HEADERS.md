# FD-1B cinematic discovery headers

Implemented on `modification`, starting at `ddd983f`. Automated validation is complete; human visual approval is pending. No backend changes, API/database writes, production access, push or deployment.

1. **Programs inspected:** `pages/program/index.tsx`, `libs/components/program/ProgramCard.tsx`, `libs/components/program/Filter.tsx`, `libs/program.ts`, and `scss/pc/program/program.scss`. Existing discovery search, quick filters, sidebar/drawer, sorting, result states and pagination remain in place.
2. **Gyms inspected:** `pages/gym/index.tsx`, `libs/components/gym/GymCard.tsx`, `libs/components/gym/GymFilters.tsx`, `libs/gym.ts`, and `scss/pc/gym/catalog.scss`. Existing name search, location/amenity filters, drawer, cards, counts, sorting and pagination remain in place.
3. **Trainers inspected:** `pages/trainer/index.tsx`, `libs/components/common/TrainerCard.tsx`, `libs/program.ts`, and `scss/pc/trainer/trainer.scss`. Existing nickname search, sorting, pagination, Like/Follow callbacks and state handling remain in place.
4. **Shared integration inspected:** `LayoutBasic.tsx`, `Top.tsx`, `ProgramsNavigation.tsx`, `GlobalProgramSearch.tsx`, main SCSS imports and the approved Home header styling. The corresponding Nestar `LayoutBasic.tsx` was inspected for the navbar/banner/content pattern. No layout or navbar component was edited. Backend migration/decision/frontend context was read before edits.
5. **Media inspected:** the repository image inventory, credited `public/img/fiber/SOURCES.md` library, auth images, and inherited real-estate banner assets. Reused three existing credited WebPs; downloaded/generated no media. Home imagery/video support is untouched.
6. **Exact changed files:**

   - `libs/components/common/DiscoveryPageBanner.tsx` — new
   - `scss/discovery-page-banner.scss` — new
   - `scss/pc/main.scss` — one dedicated stylesheet import
   - `pages/program/index.tsx` — import and banner invocation only
   - `pages/gym/index.tsx` — import and banner invocation only
   - `pages/trainer/index.tsx` — import and banner invocation only
   - `scripts/test-discovery-headers.cjs` — new isolated behavior checks
   - `docs/ai/FD_1B_DISCOVERY_HEADERS.md` — this report

7. **Architecture:** one presentation-only component with explicit `programs`, `gyms`, and `trainers` variants. The component owns localized EN/KR/RU copy, local image selection and breadcrumbs. All new styling targets its unique classes. A direct-child Trainer selector extends only its banner across the existing page gutters, balancing margins to retain the original content spacing and navbar clearance. No new dependencies, queries, effects, controls or motion.
8. **Programs:** PROGRAMS / Training Programs / supplied structured-workouts description / Home > Programs. Uses `strength-dumbbells.webp` (44,674 bytes), a different photograph from Home.
9. **Gyms:** GYMS / Find Your Gym / supplied description with “near you” omitted because geolocation/proximity matching is not established. Uses `pilates-studio.webp` (102,012 bytes) as a safe local studio fallback. This is not the requested final empty modern-gym interior photograph.
10. **Trainers:** TRAINERS / Train with Experts / supplied description with “certified” omitted because verified certification is not established. Uses `strength-lifting.webp` (94,092 bytes) as a safe local individual-training fallback. This is not a trainer/client coaching scene.
11. **Responsive:** 27 native Edge cases: 3 pages × EN/KR/RU × 1440/1024/390. Banner height is approximately 389px desktop, 340px tablet (355px for longer Russian Programs/Trainers text), and 320px mobile. These are shorter than Home. No horizontal overflow, text/breadcrumb containment failures or new content/navbar collisions. Existing navbar border shares the banner boundary on Programs/Gyms. Nine EN before/after comparisons verified identical navbar geometry, card widths/heights/x-positions and control dimensions; listing headings move down by exactly the added banner height.
12. **Accessibility:** each listing retains its existing single semantic h1 and section heading hierarchy; the banner's display title is a paragraph to avoid a duplicate h1 or changes to listing headings/styles. Decorative media has empty alt text and adds no focus target. Breadcrumbs use a localized nav label, ordered list, Home link, current-page marker, underlining and visible keyboard focus. Dark overlays protect white/warm text contrast. There is no banner animation to disable for reduced motion.
13. **Program cards:** component, source styles, images/crops, dimensions, callbacks and grid unchanged. Native page comparisons use the existing Program skeletons; the additional 43-check native suite verifies nine real listing cards at 1440/768/390, mixed landscape/portrait media, 3/2/1 columns, natural peer heights, footer spacing and keyboard focus.
14. **Gym cards:** component/styles/covers/grid unchanged; nine fixture cards per preview have identical before/after dimensions.
15. **Trainer cards:** component/styles/photos/grid unchanged; nine fixture cards per preview have identical before/after dimensions.
16. **Filters/search/pagination:** unchanged implementation. New checks exercise real Programs/Trainers search submission, preserved URL input, sorting, page resets, pagination, and Program quick-filter draft/submit behavior. Existing Gym checks exercise search, location/amenity filtering, sorting, pagination, drawer Apply/Cancel/Escape/backdrop and URL restoration.
17. **GraphQL/data flow:** queries, mutations, inquiry normalization, Apollo options, auth bootstrap, refresh/logout, reservation and TrainerGymAccess logic unchanged. New tests permit only catalog reads through a deterministic in-memory Apollo transport.
18. **Home/Community/Footer:** untouched, including FD-1A files. No changes to detail pages, Help, Admin, My Page or Trainer Workspace. The added stylesheet has no selectors matching those surfaces.
19. **Focused checks:**

   - `yarn node scripts/test-discovery-headers.cjs` — 13 passed.
   - `yarn node scripts/test-gym-catalog.cjs` — 33 groups passed. An initial parallel run failed an immediate drawer-close assertion; a standalone rerun passed all groups without application/test changes.
   - `yarn node scripts/test-home-programs.cjs` — 36 passed.
   - With process-local `GYMFLOW_QA_BROWSER` set to the installed Edge executable, `yarn node scripts/test-home-programs.cjs --browser` — 43 passed, including real listing-card geometry and unchanged Home/Gym Detail/Trainer Detail/Program Detail style checks. The first optional browser invocation lacked that required environment setting; rerunning with it passed without code changes.
   - `yarn node scripts/test-home-discovery.cjs` — 57 passed, including guest/USER/TRAINER navigation, actual layouts, search, locale switching and native tablet-header geometry.
   - Isolated native Edge page preview — 27 localized geometry cases and 9 before/after comparisons passed. Actual listing/header components and compiled project SCSS were rendered with deterministic fixture data; this is not a full running-app/backend E2E pass. No existing database was contacted. One batched visual inspection and one confirmation pass were used.

20. **Typecheck:** `yarn typecheck` passed (`tsc --noEmit --incremental false`).
21. **Scoped lint:** passed for the new component and all three listing routes. The pre-existing Trainer page font-link warning remains; no new banner warnings. Next lint also reports its existing deprecation/workspace-root notices.
22. **Protected file:** `public/locales/en/common.json` SHA-256 before and after is `C57B28C4F5AF88E38688F1BFE3289710EEDA2E387C0F50E1A060BEBFD771502A`. Its existing modification is preserved byte-for-byte and excluded from staging/commit.
23. **G7C-B:** all seven existing files under `deploy/linux/` match their initial SHA-256 inventory. They remain untracked, unstaged and uncommitted: `.gitattributes`, `frontend-build.env.example`, `gymflow-frontend.service`, `README.md`, `test-package.cjs`, `validate-graphql.cjs`, and `VALIDATION.md`.
24. **Git state:** the task's eight files form one focused frontend commit. The intended post-commit working tree contains only the pre-existing ` M public/locales/en/common.json` and `?? deploy/`; staging is empty. Final identity/status are verified and reported in the handoff response.
25. **Commit:** `feat: add cinematic discovery page headers`; exact commit hash is reported in the handoff response. No push.
26. **Human judgment still required:** inspect Programs, Gyms and Trainers at desktop, then 390px (also inspect 1024px). Review cinematic treatment, copy wrapping, photography/focal crop, navbar connection and the transition to unchanged listings. Automated checks do not constitute human approval.

## Final photography requirements

The Gyms and Trainers photographs are explicitly local fallbacks, not final asset approval. Supply licensed, optimized landscape WebPs, ideally 1920×720 (at least 1600×600), approximately 200KB or less each:

- **Gyms:** premium modern gym interior with professional equipment, no dominant close-up person; preserve readable negative space on the left.
- **Trainers:** trainer and client visibly working together in a coaching scene, subjects primarily center-right with room for the left-aligned title.

Both should tolerate a roughly 3.7:1 desktop banner crop and a narrower 390×320 mobile crop. Separate mobile crops may be needed if subjects cannot remain readable. Programs uses an existing credited workout photograph; confirm its crop during human review as well. Asset replacement is a later scoped change, not permission to redesign cards.

## Human QA procedure

Use the existing local frontend and development API configuration; no production access or data creation is needed. Visit `/program`, `/gym`, and `/trainer` (with the app's existing locale prefix as applicable). At 1440px, check the navbar, banner and current listing in that order. Repeat at 1024px and 390px. Switch EN/KR/RU and verify wrapping. Tab to each banner Home breadcrumb and verify its visible focus and destination. Exercise existing search/filter/sort/pagination controls and check that URL input and cards retain current behavior. Use an existing authenticated session for navbar review; banner behavior is independent of role.

Local native-preview evidence for this run: `%TEMP%/gymflow-fd1b-E7pZ14/geometry.json` and `confirm-{program,gym,trainer}-{1440,1024,390}.png`. Baseline: `%TEMP%/gymflow-fd1b-60wsWg/geometry.json`. These previews do not replace the running-app human review.

FD-1B CINEMATIC DISCOVERY HEADERS — READY FOR HUMAN VISUAL QA
