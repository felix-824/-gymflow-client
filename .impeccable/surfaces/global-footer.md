# Global Footer migration

Base: `b26c0ca`, branch `modification`. This is integration of the human-approved Home Footer, not a redesign. The approved markup, assets, typography, spacing, colors, store/social Coming soon states, legal bar and reduced-motion-aware back-to-top behavior are the visual authority.

## Pre-edit inventory

Canonical implementation: `libs/components/Footer.tsx`, `variant="home"`, styled by `scss/pc/homepage/footer.scss`. Already used by `/` through LayoutHome and `/account/join` through LayoutBasic. There is no duplicated page-level site Footer.

Legacy implementations: `variant="programs"` (`.programs-footer`) and the default branch (`.footer-container`) in that same component. Injected through LayoutBasic, LayoutFull and LayoutBooking. Existing legacy CSS remains scoped to those retired classes; page-specific shell rules require compatibility checks.

| Route / category | Before migration | Integration / intentional exception |
| --- | --- | --- |
| `/` | Approved Home Footer | Preserve output exactly |
| `/account/join` | Approved Home Footer | Preserve auth and Footer output |
| `/about`, `/help` | Programs | Canonical Footer |
| `/program`, `/gym`, `/gym/detail` | Programs | Canonical Footer |
| `/trainer` | Default desktop, default/Programs compact branches | Canonical Footer in both wrappers |
| `/trainer/detail` | Default | Canonical Footer |
| `/community`, `/community/detail`, `/member` | Programs | Canonical Footer |
| `/program/detail` | Default at >=768px / wide-UA branch | Canonical where already present; compact branch intentionally omits Footer and CSS hides the wide-UA Footer below 768px |
| `/program/booking` | Programs | Canonical desktop/tablet; preserve existing hidden Footer below 768px |
| `/mypage` and `?category=myProfile`, USER/guest | Programs | Canonical desktop/tablet; preserve mobile-hidden account Footer |
| `/mypage?category=myProfile`, TRAINER | Programs workspace | Canonical where visible; preserve existing mobile-hidden Footer |
| `/mypage?category=myBookings`, `/mypage/review` | Programs | Canonical desktop/tablet; preserve mobile-hidden Footer |
| `/mypage?category=myFavorites`, `myArticles`, `writeArticle`, `editArticle` | Programs | Canonical desktop/tablet; preserve mobile-hidden Footer |
| `/mypage?category=followers`, `followings`, `trainerApplication`, `recentlyVisited` | Programs | Canonical Footer |
| `/mypage?category=trainerSchedule`, `gymAccess` | Programs workspace | Canonical Footer |
| `/mypage?category=trainerReservations`, `trainerDashboard`, `myPrograms` | Programs workspace | Canonical desktop/tablet; preserve mobile-hidden Footer inherited from reservations shell |
| `/mypage?category=addProgram`, TRAINER | Programs workspace | Canonical desktop/tablet; preserve inherited mobile-hidden Footer |
| `/mypage?category=addProgram`, other role | Default fallback | Canonical wherever fallback previously rendered it; no authorization change |
| `/mypage?category=<invalid>` | Programs recovery shell | Canonical Footer |
| `/mypage` / `?category=myProfile`, active ADMIN | No Footer, redirect/access bridge | Preserve omission |
| `/cs` | Permanent localized redirect to `/help` | No page Footer to migrate |
| `/_admin`, `/_admin/profile`, `/_admin/users`, `/_admin/programs`, `/_admin/community` | No site Footer | Preserve admin shell |
| `/_admin/gyms`, `/_admin/gyms/detail`, `/_admin/gym-access`, `/_admin/gym-access/detail`, `/_admin/trainer-applications`, `/_admin/trainer-applications/detail` | No site Footer | Preserve admin shell |
| `/_admin/cs/faq`, `/_admin/cs/inquiry`, `/_admin/cs/notice` | Alias of admin index, no site Footer | Preserve omission |

`pages/_app.tsx` and `_document.tsx` are infrastructure, not additional routes. The `<footer className="gym-editor-actions">` in the admin Gym editor is a form action region, not a site Footer; it is outside scope.

## Migration contract

Keep one canonical Footer implementation. Layouts retain their existing conditions and place exactly one Footer after their main content, using the existing Home shell class. Use a div shell around the semantic `<footer>` to avoid nested Footer landmarks. Retain existing min-height and mobile omission rules. Add only shell compatibility overrides needed to neutralize legacy wrapper padding/background; do not change approved Footer design declarations. No backend, auth, Header, locale, deployment, dependency or page-business-logic changes.

## Completed integration and evidence

- Removed both legacy render branches from `libs/components/Footer.tsx`; LayoutHome, LayoutBasic, LayoutFull and LayoutBooking now render the same component without variant props.
- Preserved the approved JSX and internal SCSS declarations. Qualified the Footer style root with its shared shell to prevent page-wide heading, paragraph, link and focus rules from leaking into it. Neutralized legacy shell padding/background without overriding mobile visibility.
- Restricted Trainer Gym Access's paragraph rule to `.gym-access-workspace`; its `72ch` content limit must not constrain Footer status text. Workspace markup and behavior are unchanged.
- Updated the four existing checks whose Footer variant/link expectations changed, and added `scripts/test-global-footer.cjs` for this migration.
- `yarn typecheck`: PASS. Scoped Next lint for Footer and all four layouts: PASS, with four existing custom-font warnings in unchanged layout Head links.
- `yarn node scripts/test-global-footer.cjs`: PASS. Approved markup matches the base in 48 locale/role/viewport combinations. At 390px, 29 route-role shells remain visible and 37 remain hidden/omitted; at 768/1024/1440px, 65 remain visible and one remains omitted. Checks cover canonical heading/paragraph styles, content order, single landmark, shell cascade, links, preserved Header/bottom-navigation counts and both back-to-top motion preferences.
- `yarn node scripts/test-home-footer.cjs`: PASS at 390/768/1440px.
- Live Chrome inspection covered Help and Trainer listing Footer integration at 390/768/1024/1440px. It exposed Help's broad heading rule; the shared selector containment corrects it, with final mobile typography confirmed live. Trainer back-to-top returned to the page top. Browser preview/window resizing was unstable; the complete final four-width route matrix is DOM/CSS validation, not a rendered geometry assertion.
- Human visual acceptance remains pending, including authenticated content and detail-page scenarios. No broad regression suite or production build was run. No push.
