**FD-1A — Home cinematic hero. Automated validation complete; human visual approval remains pending.**

Starting branch/HEAD: `modification`, `0efbd56` (fix: harden refresh edge cases). This phase changes only the public Home hero and its focused test coverage. No FD-1B work is included.

Inspected: `libs/components/homepage/HomeHero.tsx`, `scss/pc/homepage/home-top.scss`, `libs/components/layout/LayoutHome.tsx`, `pages/index.tsx`, `libs/components/program/ProgramsNavigation.tsx`, `libs/components/homepage/ExploreCategories.tsx`, the existing Home test scripts, `public/img/fiber/SOURCES.md`, the local strength photographs, and `public/video/ads.mov`. The original Nestar Home layout and the required migration documents were read for architectural context. Navbar/search remain shared dependencies; their implementations were not changed.

Changed files:

- `libs/components/homepage/HomeHero.tsx`
- `libs/components/homepage/HomeHeroMedia.tsx`
- `scss/pc/homepage/home-top.scss`
- `scripts/test-home-hero.cjs`
- `scripts/test-home-discovery.cjs`
- `docs/ai/FD_1A_HOME_HERO.md`

**Composition and responsive behavior**

The existing dark/coral palette, Poppins typography, translated headline/supporting copy and both links remain. English intentionally breaks as “Find your” / “stronger self.”; other translations keep natural wrapping. The hero is taller, with a revised athlete crop, restrained desaturation and dark directional overlays. The existing Home navbar receives only a subtle border-color adjustment inside the Home scope; its structure, controls, positioning, active states, routing and handlers stay intact.

The desktop hero uses a content-safe min-height of clamp(550px, 44vw, 650px), rather than a fixed clipping height. Measured at 1440px: approximately 634px; at 1024px: 550px. The existing 80px navbar sits above it. At 390px the hero is 560px below the existing 68px navbar, with a taller poster crop above the copy and two full-width 52px CTA rows. Content can grow for longer translations. English copy and CTAs remain inside the hero with no cropping at the required sizes.

All new/changed hero selectors remain nested under `.home-top-experience`; shared card/grid/filter styles were not edited. ProgramCard, TrainerCard, Gym and Community cards remain unchanged. `LayoutHome.tsx` and `pages/index.tsx` were not edited. The lower Home order remains Categories → Programs → Trainers → Community → Final CTA, with the existing footer unchanged. The first section remains immediately after the hero in document flow.

**Current media and future video contract**

The current page remains image-based. The existing `/img/fiber/strength-barbell.webp` is retained as the priority-loaded decorative poster; it is 172,592 bytes with source credit already recorded in `public/img/fiber/SOURCES.md`. No image was downloaded, generated, replaced or duplicated.

One legacy movie exists: `public/video/ads.mov`, 26,245,524 bytes. It is not an approved, optimized Home hero asset and has no reviewed hero delivery contract. It was not used or changed. No approved production-ready MP4/WebM hero was found.

The new optional media component stays inactive unless video sources are explicitly provided. There are no speculative requests, missing-video URLs or extra media controls on the current page. Future approved local sources can be supplied through the HomeHero `videoSources` prop:

```tsx
const heroVideoSources = [
  { src: '/video/home-hero.webm', type: 'video/webm' },
  { src: '/video/home-hero.mp4', type: 'video/mp4' },
] as const;

<HomeHero videoSources={heroVideoSources} />
```

Recommended final files: `public/video/home-hero.webm` and `public/video/home-hero.mp4`. Supply licensed/approved training footage, a quiet 8–12-second seamless loop, no audio track, approximately 1280×720 at 24/30fps, optimized WebM plus H.264 MP4 with fast-start metadata. Target no more than roughly 2 MB per encoding; review visible quality and actual delivery cost before activation. Frame the athlete for the right-side cover crop and leave quiet space behind the copy. A matching approved still can later replace the poster through the component's single poster constant; recommended path `public/img/hero/home-hero-poster.webp`, with its provenance recorded. These final video/still files are recommendations, not assets added in FD-1A.

When enabled, video is local, muted, autoplaying, looping and playsInline, with no native controls. Sources are mounted only at widths of at least 960px with no reduced-motion preference, no reported data saver, and no reported slow-2g/2g connection. The poster remains mounted underneath, video becomes visible only once playing, and unsupported/unavailable media or rejected autoplay returns to the poster. Playback is paused during cleanup. A small native pause/resume button with EN/KR/RU accessible labels appears only after optional video playback starts. Decorative media is hidden from accessibility APIs and excluded from keyboard focus.

Mobile/tablet below 960px and reduced-motion users receive the static poster without video sources being mounted. Changing the motion preference during playback pauses/removes video and its controls. The headline is immediately visible; the previous entrance animation was removed, avoiding an opacity-delayed heading. Existing CTA hover/active motion remains conditional on no reduced-motion preference. No animation library, third-party player, remote media dependency or new package was added.

The existing image uses Next Image priority/sizes with a reserved hero layout. Static CSS filters/overlays do not add asset weight. `preload="none"` is used for optional video; enabling autoplay still intentionally fetches video on eligible devices, so an approved clip must meet its budget and receive performance review before activation.

**Validation and limits**

| Check | Result |
| --- | --- |
| Frontend typecheck | Passed |
| Hero component scoped lint | Passed, no warnings/errors |
| Hero/media semantics and lifecycle | 11 checks passed |
| Existing Home discovery/navbar/search/CTA suite | 57 checks passed |
| Existing Home Programs/card regression suite | 36 checks passed |
| Existing Home footer surface suite | 3 checks passed |
| Focused suite total | 107 checks passed |

Commands: `yarn typecheck`; `yarn lint --no-cache --file libs/components/homepage/HomeHero.tsx --file libs/components/homepage/HomeHeroMedia.tsx`; `yarn node scripts/test-home-hero.cjs`; and the three existing `test-home-discovery.cjs`, `test-home-programs.cjs`, `test-home-footer.cjs` scripts.

The Home discovery suite's test-only TS loader now accepts the JSON imports used by the current navbar. This corrects an existing harness gap; it does not change application behavior. The suite covers guest/USER/TRAINER navbar destinations, account controls, language switching, keyboard focus, mobile navigation, Global Program Search, URL filters/history, tablet header containment, and lower Home section order. The Programs suite verifies existing card presentation and interactions at desktop/tablet/mobile sizes; the footer suite confirms unchanged surfaces and variants.

Native Edge previews used actual hero/header markup and compiled project SCSS through a temporary local server with no API or database connection. The localized geometry confirmation includes the app's actual MUI CssBaseline, the unchanged first Home section, EN/KR/RU and reduced/no-preference motion. Required/mobile/tablet/desktop widths are 390, 768, 1024, 1440 and 1920px: 30 locale/width/motion cases, plus six additional 320px hero-containment probes. These checks cover loaded poster, visible heading, CTA minimum touch size and containment, fixed header width, section flow, static default media and reduced-motion animation behavior. This isolated component preview is not a new full-app end-to-end or production-build claim.

Semantic/lifecycle tests simulate future configured media; they do not claim that an approved real clip has been tested. Current media is the existing still. Human review is required for the final crop, dark treatment, type hierarchy, perceived hero height, mobile composition and transition to Categories. Visual design is not declared PASS from automated tests.

**Preservation and Git**

No GraphQL document, Apollo/auth/session/logout code, reservation/TrainerGymAccess flow, role rule, routing/query behavior, navbar implementation, Global Program Search implementation, card component, lower Home section or backend file changed. No unsupported statistics, story CTA or new product data were introduced. No backend updates, database operations, production access or push occurred.

Protected `public/locales/en/common.json` SHA-256, before = after:

```text
C57B28C4F5AF88E38688F1BFE3289710EEDA2E387C0F50E1A060BEBFD771502A
```

All seven existing frontend G7C-B files under `deploy/` remain byte-identical, untracked, unstaged and uncommitted. The original common.json modification remains untouched. After the single focused FD-1A commit, expected working-tree status is only ` M public/locales/en/common.json` and `?? deploy/`; staging is empty. The final task response records the commit hash and before/after inventory confirmation.

FD-1A HOME CINEMATIC HERO — READY FOR HUMAN VISUAL QA
