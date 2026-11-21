# Account join auth section

Scope: /account/join only. Mode: Operate. User-approved reference: Страница входа GymFlow в современном стиле.png; visual authority applies only to the authentication section. The existing Header and approved Home Footer are reused, without editing their source or styles. Protected common.json and deploy residuals remain untouched.

## Direction contract

THESIS: A full-width GymFlow authentication page with an editorial form on the left and a believable, people-free fitness environment on the right; no floating card or separate demo shell.

OWN-WORLD: Existing Poppins, #12151d dark, #f8f9fb canvas, selective #eb6753 coral. Subtle input outlines, 8px control corners, strong heading, restrained diagonal image boundary. Existing local gyms-interior.webp asset and its provenance are reused without modification.

STORY: Ordinary Login and Sign Up retain their password flow, validation, error handling, password visibility, submission lock and role/referrer redirects. Ordinary registration keeps exactly Nickname, Phone Number, Password, Confirm Password. Google now starts backend OAuth; first-time Google users complete Nickname and Phone Number in the same form, without password fields. Naver remains disabled with coming-soon status. Password recovery is not implemented.

FIRST VIEWPORT: Existing GymFlow header, two-column auth section, then approved Footer. Desktop form is at most 464px wide; photo fills the right half and grows with the form. At 900px and below the same visual becomes a compact 176px strip above the switch/form; gutters become 20px at 767px and below.

FORM: User-pinned auth reference adapted to existing components and supplied copy. The Google OAuth extension preserves this approved composition and shared shell, adding only the necessary provider/onboarding behavior. New UI strings use the auth-ui namespace in EN/KR/RU; no new visual identity or session framework is introduced.

FINISH: Focused typecheck/lint/auth validation and human Google-flow QA only. The OAuth brief permits isolated local implementation commits; no broad regression, deployment/security audit, Naver implementation or push. No current OAuth screenshot verification or real provider-flow success is claimed.

## Implemented surface

This is a native extension of the existing account page, not a global design-system replacement. The implementation retains the Next.js page, `withLayoutBasic`, MUI controls, next-i18next and GraphQL/Apollo request patterns. The corresponding original Nestar join page was inspected for the earlier redesign; `52a6193` is that redesign's historical functional comparison baseline, not an equivalence claim for the later OAuth extension.

The earlier redesign moved the form to the left and the fitness environment to the right, replaced the separate auth header/footer with the shared GymFlow shell, and initially presented disabled providers. It removed the prior person-focused desktop/mobile training images. Header and Footer remain native components: the auth branch in `LayoutBasic.tsx` reuses `ProgramsHeader` within the existing Home header wrapper and `Footer variant="home"` within the approved Home footer wrapper. The OAuth extension does not alter the composition, shared shell, their component sources/styles or other layout branches.

### Layout and visual values

- Desktop uses equal grid columns with a section minimum height of 760px. The form has a 464px maximum width and panel padding of 56px 48px. The image overlaps the division by 80px and uses a diagonal clip, `polygon(14% 0, 100% 0, 100% 100%, 0 100%)`.
- At 901–1199px, panel padding becomes 48px 32px; image overlap becomes 48px with reduced copy sizing. At 900px and below, the section stacks, the image moves above the form, the diagonal is removed, and the image strip has a 176px minimum height. Form padding is 32px 24px 40px. At 767px and below, form padding is 28px 20px 36px and image gutters are 20px.
- Poppins is scoped to the auth section. Form headings use weight 700, `clamp(32px, 3.2vw, 48px)`, line-height 1.15 and letter-spacing −0.035em; mobile headings use 32px. Desktop editorial text uses an italic weight-800 heading with `clamp(34px, 4.1vw, 68px)`, reducing to 24px at 900px and 22px at 767px.
- Canvas is `#f8f9fb`, main text `#12151d`, body copy `#616773`, and coral submit/selected accents `#eb6753`. Text links and focus borders use `#a53425`. The primary submit button uses dark text on coral and no shadow.
- Inputs are 52px high, outlined with `#cbd0da`, and have 8px corners; the submit control is at least 52px high. Password toggles and mode switches retain at least 44px touch targets. Focus-visible buttons/links receive a 2px `#a53425` outline with 4px offset. Inputs receive a coral focus outline and darker border. Error text/borders use `#b42318`.
- Placeholder text is `#69717e` at full opacity on the canvas. The independent review identified its previous 4.28:1 contrast as the sole defect; this color correction raises the calculated ratio to approximately 4.68:1. The same muted color is used for provider divider/status text.
- The OAuth extension adds one explicit enabled provider text color, `#12151d`, for Google. Naver retains its disabled styling. Existing control geometry, image treatment and responsive values remain unchanged.

### Image and localization

The decorative `next/image` uses the existing local `/img/discovery/gyms-interior.webp`, empty alt text, cover positioning and dark overlays behind real HTML copy. Desktop positioning is `92% center`; the compact strip uses `right 52%`. The asset is people-free and unchanged. Its [recorded provenance](../../public/img/discovery/SOURCES.md) identifies an AI-generated gym interior created for GymFlow, not a photograph of an actual facility. No new image or remote runtime source was introduced for this page.

New interface copy, including Google completion and bounded failure messages, lives only in the scoped `auth-ui` namespace for EN/KR/RU. Provider status now refers only to Naver coming soon. Existing shared auth labels and auth-error translations remain in their established namespaces. The earlier redesign checked locale key parity and localized route responses; current localized OAuth wrapping remains a human QA item. Protected `public/locales/en/common.json` retains its pre-task contents; an existing unrelated working-tree change there is outside this task.

### Preserved behavior and limits

Ordinary Login keeps Nickname and Password. Ordinary registration keeps exactly Nickname, Phone Number, Password and Confirm Password, without adding a role selector or changing signup roles. Its password validation, mismatch focus/error presentation, visibility controls, auth requests and local error handling remain. The OAuth extension adds checking/onboarding state and extends submission/mode guards, so the earlier three-handler equivalence to `52a6193` and unchanged-helper result apply only to the historical redesign.

Google is enabled outside auth-busy states and navigates to backend `/auth/google` with locale/referrer context. The new helper waits for existing logout work and uses the existing auth lock/logout request before leaving, preventing an older session's cookie work from overlapping the provider callback. On return, authentication restores through the existing refresh/getMyMember path, populates existing user state, emits the existing cross-tab login signal and uses `roleAuthDestination`. The existing access JWT, HttpOnly refresh session, backend `createSession()` and GymFlow logout remain the session architecture.

First-time Google users return to the same approved form with localized completion title/copy, Nickname and Phone Number only, and the existing submit control. Completion sends those two values to the backend; no password, phone or email is fabricated. A constrained same-origin success redirect returns through auth restoration. Known completion failures use bounded localized messages for nickname/phone collisions, linked identity, expiry or invalid input; unexpected failures use a generic message. Google identity does not automatically link password accounts by email. Existing Google members retain their role; new Google accounts are USER.

Naver remains disabled and explicitly coming soon. Password recovery and explicit password/Google account linking remain outside this delivery.

## Verification and evidence limits

Current Google OAuth extension handoff:

- Backend typecheck and scoped new-module lint passed. Seventy-seven focused disposable-Mongo auth/OAuth tests passed with Google stubbed; they do not verify Google's live service.
- Frontend typecheck passed, along with 31 existing auth groups and five new Google UI/helper groups using React/JSDOM and mock transport.
- Independent finish review returned **Ship for Human QA**, with no material defect found in the scoped source review. No current browser/screenshot result is claimed; real provider interoperability remains unverified.
- Local read-only smoke checks returned HTTP 200 for API health and the frontend join route. The API Google start route returned the expected bounded error redirect while provider configuration is missing.
- All four required backend environment values were missing at handoff: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `AUTH_FRONTEND_ORIGIN`. They belong in the backend `.env`; credentials must stay backend-only. Live Google flow QA remains blocked until they are supplied and the application is restarted.

Historical redesign evidence, retained for traceability:

- Yarn typecheck and scoped non-fixing lint passed (zero errors, two existing font warnings in untouched layout branches). The earlier auth script passed 31 groups without backend integration.
- Temporary Sass/AST/HTTP checks confirmed the then-current three-handler equivalence, unchanged helpers/shared shell/other layout branches, locale key parity and EN/KR/RU HTTP 200 responses. These are historical results, not current OAuth checks.
- Real Chrome full-page captures showed the earlier default-English Login/Sign Up at desktop width 1440px and mobile viewport 390×844px, all at DPR 2: [desktop login](../review/auth/desktop-login.png), [desktop signup](../review/auth/desktop-signup.png), [mobile login](../review/auth/mobile-login.png), [mobile signup](../review/auth/mobile-signup.png). The files remain local review artifacts outside the redesign commit.

Those captures precede both the placeholder color-only correction and the Google OAuth extension. They document the approved layout history, not the current enabled Google button, onboarding or OAuth states. Earlier default-English layout review passed; final source review accepted the placeholder correction at approximately 4.68:1 for human QA. No post-fix/current screenshot verification or broad regression is claimed.

Human QA remains for real Google authorization/callback, existing-member restoration, first-time completion, localized wrapping, focus/loading/errors, role/referrer routing and shared logout/cross-tab behavior. No Google Cloud changes, Naver implementation, recovery flow, deployment/security audit or push are part of this extension.
