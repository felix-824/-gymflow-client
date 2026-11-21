# Home footer

Scope: Footer.tsx home variant and its scoped stylesheet. Mode: Persuade/wayfinding.
Approved reference: C:/Users/lenovo/Downloads/Футер GymFlow с красными акцентами.png.
The reference is visual evidence, not authority for external destinations.

## Direction contract

THESIS: End Home with the approved spacious dark fitness footer, four distinct content columns and a quiet legal bar.

OWN-WORLD: Existing Poppins, GymFlow mark, #eb6753 coral and 1280px container. Solid near-black surface without imagery, short coral heading rules, outlined store badges and circular social marks. The user's November 22 refinement removes the reference's background image and gives app/social more horizontal space.

STORY: Visitors find Programs, Gyms, Trainers, Community, their role-aware account destination and Help. App-store/social areas are explicitly Coming soon, as approved by the user. Policy labels have no invented destinations. Help replaces the unverified reference email.

FIRST VIEWPORT: Brand left, Explore and Support centered, app and social block right separated by a vertical rule. Bottom divider, copyright, policy labels and working back-to-top button. Tablet groups app/social below navigation; mobile stacks content with two navigation columns and bottom-navigation clearance.

FORM: User-approved composition adapted within the existing Home surface; no new visual identity or concept selection. Context launcher unavailable because its engine is not installed and its cache is outside writable roots.

FINISH: Source finish review passed with no material findings. The scoped implementation is documented below; visual acceptance remains pending. This extension does not establish a project-wide visual identity or authorize global design-system artifacts.

Verification boundary: CUA stopped browser access because it could not confidently determine Chrome's current URL. No further browser automation is permitted in this turn. Source/DOM/Sass verification cannot establish visual fidelity. Existing photograph provenance remains in public/img/discovery/SOURCES.md; no new raster shipped. No project-wide design-system changes are authorized.

## Implementation record

This record covers only the Home branch of `libs/components/Footer.tsx` and `scss/pc/homepage/footer.scss`. The existing default and Programs footer variants are outside this surface. No `PRODUCT.md`, `DESIGN.md` or global token sidecar was introduced.

### Incumbent comparison

The footer reuses Home's Poppins family, coral accent (`#eb6753`) and centered maximum content width (`1280px`). `scss/pc/homepage/final-cta.scss` pairs those type, accent and width choices with a dark image overlay; `discover-programs.scss`, `explore-categories.scss` and `community-highlights.scss` also use the same family/accent/container vocabulary. `FinalCta.tsx` remains the preceding closing statement with the existing coaching image; the footer now has a solid dark background and supplies wayfinding rather than another primary CTA.

The footer's darker base (`#0d0f12`, compared with FinalCta's `#12151d`), decorative coral arc, four-column composition and outlined store badges are local surface choices. Its tablet reflow begins at `1099px`; FinalCta's intermediate padding change begins at `1023px`. These differences are recorded as scoped adaptations, not new global tokens or breakpoints. No material drift from the incumbent type, accent, asset or route system was identified in source comparison; the rendered transition between sections remains unverified.

### Observed values and states

- Surface: near-black base (`#0d0f12`); main text (`#f6f6f7`); description/legal text (`#c9c9cf`); navigation (`#d8d8dc`); status text (`#b7b7bf`). Top border (`#292b30`), section dividers (`#3b3c41`) and store outlines (`#65666b`) establish separation without a card shadow.
- Type: Poppins/sans-serif throughout. Brand (`34px`, weight `700`, `-0.03em`); column headings (`20px`, weight `600`, line height `1.4`); app heading (`23px`, weight `700`); body/navigation (`15px`); legal (`12px`); status (`11px`). Brand and app headings reduce to `30px` and `22px` on mobile.
- Desktop geometry: outer padding (`76px 32px 30px`); main grid proportions (`1.25fr / 0.65fr / 0.6fr / 2fr`) with a `36px` gap; connect block inset (`32px`) and left divider; legal row top margin (`48px`) and divider inset (`22px`). Navigation heading rules are `38px` wide and `3px` high. The decorative arc is a quiet `3px` coral stroke at `0.3` opacity, without its previous tinted fill.
- Shapes: store badges have `12px` corners and a `60px` minimum height; social marks and the back-to-top button are `44px` circles. The existing GymFlow SVG mark renders at `48px` square.
- Interaction: links gain a coral underline on hover. Working links and the back-to-top button have a `2px` coral focus outline with `5px` offset. Back-to-top uses smooth scrolling unless reduced motion is requested, then scrolls immediately. Store badges, social marks and policy labels remain noninteractive, with localized Coming soon status; no destinations were invented.

### Responsive implementation

At `1099px` and below, padding becomes `56px 24px 28px`; the brand and navigation use three columns, while app/social move into a two-column full-width row with a top divider. At `767px` and below, the brand spans the full width, Explore and Support retain two columns, and app/social stack. Mobile padding is `40px 20px calc(100px + env(safe-area-inset-bottom, 0px))` for bottom-navigation clearance. Navigation links retain `44px` minimum heights. Store badges use equal flexible grid tracks with a `146px` minimum (bounded by container width), `12px` gaps and equal rows of at least `64px`; the shared Coming soon label is centered below the whole pair. The inherited app-area top divider/padding is removed only on mobile so the existing `32px` main-grid gap supplies section spacing. Follow begins `32px` after the app area; fixed `44px` social items retain the existing wrapping list. Legal content wraps at full width with its status on a separate row and its decorative dot hidden; the back-to-top button follows in normal flow, aligned right. Text wrapping protects narrow columns in source; actual rendered layout remains for human visual QA.

### Routes and asset provenance

Working destinations reuse `/`, `/program`, `/gym`, `/trainer`, `/community?articleCategory=FREE`, `/help` and `/about`. Account navigation retains the existing Apollo `userVar` and active-admin decision for `/_admin` versus `/mypage`. Help replaces the reference's unverified email. EN/KR/RU footer copy uses the existing locale pattern.

The footer no longer references `/img/discovery/gyms-interior.webp` at any breakpoint; its image layer and associated overlays were removed. The shared image and its provenance in `public/img/discovery/SOURCES.md` remain available to other surfaces. The existing `/img/logo/gymflow-mark.svg`, installed MUI icons and inline vector marks are retained; no replacement imagery or new raster asset was introduced.

## Reviewer verdict and remaining boundary

Source finish review: passed with no material findings. Documentation comparison found no material system drift requiring repair. Visual acceptance: pending. Browser access was blocked by CUA's inability to confidently determine Chrome's current URL, and no permitted screenshots were available. This record does not claim pixel fidelity, verified responsive rendering, or human approval of the image. Resume visual acceptance only when browser inspection is permitted; no source changes to unrelated surfaces are implied by this handoff.

Implementation validation reported by the coordinating agent: full Yarn typecheck passed; non-fixing Footer lint had no errors and two existing warnings in the unchanged default variant. Sass/JSDOM isolation checks passed at widths `1440`, `768` and `390`. Temporary React/MUI static-render checks passed 24 language/device/account combinations (EN/KR/RU, desktop/mobile and guest/USER/TRAINER/ADMIN), confirmed default/Programs output identical to HEAD, preserved hrefs and noninteractive unavailable destinations, and verified back-to-top/reduced-motion behavior. The temporary script was removed. These checks support source and behavior correctness, not visual acceptance.

November 22 visual refinement: stylesheet-only implementation removes the image, widens the desktop app/social column, reduces its divider inset and quiets the coral arc. Component markup, content, routes, event handlers and existing tablet/mobile reflow rules are unchanged. Yarn typecheck and the existing focused footer Sass/JSDOM checks at 1440/768/390px passed, as did scoped diff whitespace checks. Ready for human visual QA; no broad test run or browser acceptance is claimed for this refinement.

November 22 mobile final polish supersedes the earlier pending-desktop status: the user HUMAN APPROVED the desktop Footer at `aaa0a0c`. All implementation changes in this phase are confined to `@media (max-width: 767px)`. Desktop/tablet declarations, component markup, content, routes, authentication, other sections, `public/locales/en/common.json` and `deploy/` are preserved. Mobile visual QA remains pending; no new imagery, dependencies, sections or features are introduced.

Focused mobile-polish validation passed: existing Footer Sass/JSDOM isolation checks at 1440/768/390px; temporary Footer-only checks confirmed active compiled CSS identical to `aaa0a0c` at 768/1024/1100/1440/1920px and verified mobile grid/status/spacing/wrapping/normal-flow control styles at 280/320/360/390/430/767px. The Footer component remains byte-identical to the approved base. JSDOM does not establish rendered geometry or visual acceptance. Temporary checks were removed; no broad tests, project-wide typecheck, browser automation or push was performed. FOOTER MOBILE POLISH — READY FOR HUMAN VISUAL QA.
