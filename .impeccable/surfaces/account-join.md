# Account join auth section

Scope: /account/join only. Mode: Operate. User-approved reference: Страница входа GymFlow в современном стиле.png; visual authority applies only to the authentication section. The existing Header and approved Home Footer are reused, without editing their source or styles. Protected common.json and deploy residuals remain untouched.

## Direction contract

THESIS: A full-width GymFlow authentication page with an editorial form on the left and a believable, people-free fitness environment on the right; no floating card or separate demo shell.

OWN-WORLD: Existing Poppins, #12151d dark, #f8f9fb canvas, selective #eb6753 coral. Subtle input outlines, 8px control corners, strong heading, restrained diagonal image boundary. Existing local gyms-interior.webp asset and its provenance are reused without modification.

STORY: Login and Sign Up share the current form state, validation, error handling, password visibility, submission lock and role/referrer redirects. Registration keeps exactly Nickname, Phone Number, Password, Confirm Password. Google and Naver are disabled UI-ready controls with explicit coming-soon status; OAuth and password recovery are not implemented.

FIRST VIEWPORT: Existing GymFlow header, two-column auth section, then approved Footer. Desktop form is at most 464px wide; photo fills the right half and grows with the form. At 900px and below the same visual becomes a compact 176px strip above the switch/form; gutters become 20px at 767px and below.

FORM: User-pinned auth reference adapted to existing components and supplied copy. No new visual identity, feature, framework, role model or backend behavior. New UI strings use an auth-ui namespace in EN/KR/RU.

FINISH: Typecheck and scoped auth lint/source/runtime verification only, bounded visual inspection if permitted, then human visual QA. User instructs not to commit until visually ready. No full regression, OAuth, deployment/security audit or push.

## Implemented surface

This is a native extension of the existing account page, not a global design-system replacement. The implementation retains the Next.js page, `withLayoutBasic`, existing React state and auth helpers, MUI controls, next-i18next and GraphQL/Apollo request patterns. The corresponding original Nestar join page was inspected; the current GymFlow implementation at `52a6193` is the functional comparison baseline.

Compared with that baseline, the section moves the form to the left and the fitness environment to the right, replaces the separate auth header/footer with the shared GymFlow shell, and adds the requested disabled provider presentation. The section no longer uses the prior person-focused desktop/mobile training images. Header and Footer remain native components: the auth branch in `LayoutBasic.tsx` reuses `ProgramsHeader` within the existing Home header wrapper and `Footer variant="home"` within the approved Home footer wrapper. Their component sources and styles are unchanged; other layout branches are unchanged.

### Layout and visual values

- Desktop uses equal grid columns with a section minimum height of 760px. The form has a 464px maximum width and panel padding of 56px 48px. The image overlaps the division by 80px and uses a diagonal clip, `polygon(14% 0, 100% 0, 100% 100%, 0 100%)`.
- At 901–1199px, panel padding becomes 48px 32px; image overlap becomes 48px with reduced copy sizing. At 900px and below, the section stacks, the image moves above the form, the diagonal is removed, and the image strip has a 176px minimum height. Form padding is 32px 24px 40px. At 767px and below, form padding is 28px 20px 36px and image gutters are 20px.
- Poppins is scoped to the auth section. Form headings use weight 700, `clamp(32px, 3.2vw, 48px)`, line-height 1.15 and letter-spacing −0.035em; mobile headings use 32px. Desktop editorial text uses an italic weight-800 heading with `clamp(34px, 4.1vw, 68px)`, reducing to 24px at 900px and 22px at 767px.
- Canvas is `#f8f9fb`, main text `#12151d`, body copy `#616773`, and coral submit/selected accents `#eb6753`. Text links and focus borders use `#a53425`. The primary submit button uses dark text on coral and no shadow.
- Inputs are 52px high, outlined with `#cbd0da`, and have 8px corners; the submit control is at least 52px high. Password toggles and mode switches retain at least 44px touch targets. Focus-visible buttons/links receive a 2px `#a53425` outline with 4px offset. Inputs receive a coral focus outline and darker border. Error text/borders use `#b42318`.
- Placeholder text is `#69717e` at full opacity on the canvas. The independent review identified its previous 4.28:1 contrast as the sole defect; this color correction raises the calculated ratio to approximately 4.68:1. The same muted color is used for provider divider/status text.

### Image and localization

The decorative `next/image` uses the existing local `/img/discovery/gyms-interior.webp`, empty alt text, cover positioning and dark overlays behind real HTML copy. Desktop positioning is `92% center`; the compact strip uses `right 52%`. The asset is people-free and unchanged. Its [recorded provenance](../../public/img/discovery/SOURCES.md) identifies an AI-generated gym interior created for GymFlow, not a photograph of an actual facility. No new image or remote runtime source was introduced for this page.

New interface copy lives only in the scoped `auth-ui` namespace for EN/KR/RU. Existing shared auth labels and auth-error translations remain in their established namespaces. Locale key parity and localized route responses were checked; visual wrapping of Korean and Russian remains a human QA item. Protected `public/locales/en/common.json` retains its pre-task contents; an existing unrelated working-tree change there is outside this task.

### Preserved behavior and limits

Login keeps Nickname and Password. Registration keeps exactly Nickname, Phone Number, Password and Confirm Password, without adding a role selector or changing signup roles. Existing input state, password visibility, validation limits, mismatch focus/error presentation, submission lock, loading/disabled controls, auth requests, local error handling and role/referrer redirect behavior remain intact. Source comparison confirmed the three handlers are semantically identical to `52a6193`; auth helpers are unchanged.

Google and Naver are disabled buttons with explicit localized coming-soon status. They do not initiate requests. OAuth and password recovery are outside this implementation.

## Verification and evidence limits

The implementation handoff records the following bounded checks:

- Yarn TypeScript check passed. Scoped non-fixing lint passed with zero errors and two existing font warnings in untouched `LayoutBasic` branches.
- The existing auth unit/source script, with backend integration excluded, passed 31 groups. Its minimal fixture expectations were updated for shared shell reuse and the added namespace; backend integration mode was not run.
- Temporary scoped Sass/AST/HTTP checks confirmed handler equivalence, unchanged auth helpers/Header/Footer/other layout branches, locale key parity and EN/KR/RU HTTP 200 responses. These checks are temporary verification, not new test infrastructure.
- Real Chrome full-page captures document both default-English modes at desktop width 1440px and at a mobile viewport of 390×844px, all at DPR 2: [desktop login](../review/auth/desktop-login.png), [desktop signup](../review/auth/desktop-signup.png), [mobile login](../review/auth/mobile-login.png), [mobile signup](../review/auth/mobile-signup.png).

The captures precede the placeholder color-only correction and remain layout evidence; they are not post-fix screenshots. Default-English screen/layout review passed. Independent review found the placeholder contrast issue only; final source review confirmed its correction at approximately 4.68:1 and accepted the implementation for human visual QA. No new post-fix browser capture or full regression is claimed.

Human QA remains for locale wrapping, keyboard focus, loading/error states and live authenticated redirects. No backend changes, OAuth, recovery flow, deployment/security audit, new infrastructure or push was performed. Implementation reached visual readiness before the task commit, honoring the user's instruction to wait until visually ready. The four capture files remain local review artifacts outside the commit.
