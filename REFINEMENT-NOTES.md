# Refinement pass — milestone notes (branch character-v1.1)

Nicholas approved the character direction 3 Dec 2026 ("substantial
improvement") but not the release: **no merge, no tag**. This file is the
running record; an entry is added as each numbered pass lands, so an
interruption loses nothing.

## Setup — merges (done)

- Merged `main` (v1.0.1, the coloured-bars fix) into character-v1.1
  (b305283). Conflicts in programme-panels/toast-status CSS resolved to
  the character versions — they already carry the no-bars rule in the new
  visual layer (colour in full outline + tint, R5); tokens.md keeps both
  the character "texture" category and v1.0.1's explicit no-bars bullet;
  choir KIT-VERSION/site copies and programme-panels baselines took the
  character side (the choir site is regenerated in Pass 4 anyway).
- Merged `language-system` (40b01a1) into character-v1.1 (e77cbfe) —
  clean; all `language/` content is in.
- Suite re-run after both merges: **53 passed, 0 failed** (Playwright
  1.65.0). Gallery regenerated, no drift.

## Pass 1 — research + gap analysis (done)

- Research child delivered `RESEARCH-SOURCES.md`: Part A — composition
  principles from Webflow, Framer, WordPress block patterns, Shopify
  OS 2.0, Carbon, Material, USWDS (primary sources, verdicts for this
  stack; Carbon's spacing citation rests on its 2x Grid page — noted in
  the file). Part B — per-product completeness evidence from the
  comparative inventory and the discovery screenshots.
- `REFINEMENT-RESEARCH.md` written: the ten shared habits that make the
  products feel complete; the external convergence (tokens → sections →
  ordered page compositions; Shopify's JSON template is the closest
  external match to the kit's model); nine gaps (G1–G9) mapped to the
  passes that close them.

## Pass 2 — section library (done)

- 18 new components, each with the README contract plus a Content
  section from the language system: section-shell (contained/open/band
  primitives), hero-media (split collage + band heroes, with variant
  blocks for the editor), section-split, product-demo, showcase-tabs
  (ARIA tabs, journey-tested), section-editorial, process-steps (path
  tracker + timeline), stats-band, comparison, resource-collection,
  event-list, team-directory, announcement-bar, faq-section (accordion
  given a section home), gallery-grid, cta-band, sub-nav, admin-shell
  (tool search journey-tested).
- Imagery system started: `assets/` — an ink-drawn icon sprite (20
  icons) and flat illustrations in the family hand, with the rules in
  `assets/README.md` (no hotlinks; illustrations never captioned as
  photographs).
- Builder: `sectionPages` in the site spec — a page is an ordered list
  of named fragments from `builder/sections/`, each wrapped in a
  `[data-k-section]` element; schema enums extended (31 components, 6
  themes, `admin` page); `sync.mjs` vendors `assets/`.
- `docs/COMPOSITION.md`: contained/open/band rule, rhythm and density,
  seven page archetypes, identity-through-composition, honesty
  furniture, mobile stacking.
- Suite after Pass 2: **110 passed, 0 failed** — axe clean on all 31
  gallery pages; new baselines for the 18 new components; hero-panel
  and programme-panels-mobile baselines changed by the Pass 3 type
  changes below and are committed under that name.

## Pass 3 — typography (done)

- Tokens: `--text-450` (21px editorial lede), `--leading-snug`,
  `--leading-relaxed`, `--measure-narrow`; `--text-100` annotated
  labels/chips/captions only, never body copy.
- Three compositions in `tokens/base.css`: display (default),
  editorial (`.k-prose` — relaxed leading, lede, tied headings),
  operational (`.k-prose--operational` — denser working text), plus the
  opt-in poster composition (`.k-type-poster`, Public's voice) for
  themes that carry it.
- Eyebrow restraint: the hero eyebrow chip is now sentence case at
  `--text-200`; uppercase is reserved for the poster voice and status
  labels. Rule written in `tokens/tokens.md` ("Type rules").
- Mobile: display sizes step down one notch under 40rem; body size
  never steps down.

## Pass 4 — demo sites (in progress)

- Five sites generated through the builder from specs in `sites/specs/`:
  Lakeshore Community Choir (completed: home/join/about/visit + contact,
  working multi-step join wizard), Badger Gather (corporate redesign
  draft: home/products/plans/about + billing, legal, contact), Campus
  Cycles Collective (union theme), Harbourview Public Library (harbour
  theme), Choir Admin (admin-shell portal, demo sign-in state). The v1
  choir site is archived at `sites/_archive/lakeshore-choir-v1/`.
- Editability driven to the standard: site gates report **0** unkeyed
  texts on all five sites; language hardcoded-text findings reduced to
  the recorded chrome classes (page titles, template-owned 404/billing
  text, the editor's own UI text) — the same classes the language
  system's v1 RESULTS.md records.
- Defect found by screenshot review and fixed at kit level: a spec that
  omitted programme-panels/section-shell produced uncontained pages
  (Harbourview). The builder now treats both as substrate (like
  buttons-links) — see Pass 6, composition review.

## Pass 5 — editing demo (in progress)

- `editing/demo-editor/` + `builder/templates/editor.html`: generated
  into the choir and Badger Gather sites. Add/remove/reorder/hide
  sections, variant switching, split flip, text editing by edit-key,
  image replacement from the kit asset set, theme switching, preview
  mode, localStorage versions with restore. Boundary intact: the editor
  addresses only `[data-k-section]` and `[data-edit-key]`.

## Pass 6 — review passes (done; nine passes, kit-level fixes only)

1. **Component quality.** All 31 components carry the README contract
   (Purpose/Source/Configuration/States/Accessibility/Content/Do not);
   the registry check verifies registry ↔ disk ↔ schema ↔ gallery ↔
   tests agree — clean. Interactive components all have journeys.
2. **Page composition.** Screenshot review of every demo homepage and
   key interiors against COMPOSITION.md. One structural defect found:
   Harbourview rendered uncontained because its spec omitted
   programme-panels/section-shell. Kit-level fix: both are now builder
   substrate (always vendored, like buttons-links) — a spec can no
   longer produce an uncontained page by omission.
3. **Brand identity.** Five identities verified side by side: choir
   (lilac, Baloo, Public-craft warmth), corporate (red family voice,
   contained panels), union (green-800 poster voice, loose bands),
   harbour (navy poster + band hero, square institutional rhythm),
   admin (choir identity at operational density). No two are mistakable
   for each other; identity is carried by type voice and composition,
   not colour alone.
4. **Content and wording.** Language gates run on all five sites:
   product-names and undefined-variables clean; hardcoded-text
   findings reduced to the recorded chrome classes (page titles,
   template-owned 404/billing text, the editor's own UI text — the
   same classes the language system's v1 RESULTS.md records). Real
   fault found and fixed: demo copy used the British "organisation"
   spelling — corrected to en-US "organization" throughout the
   fragments, specs, and editor template (STYLE-GUIDE DEC-L6). Placeholder grep: zero
   "First thing"/"Product Name" strings in any demo.
5. **Interactive function.** Suite journeys pass (tabs incl.
   showcase-tabs, accordion in its section wrapper, wizard steps,
   admin search, dialog focus, toast, mobile nav). The comparison
   table's mobile transform was replaced with a clip pattern (the
   -9999px technique is gone).
6. **Editing.** The most serious defect of the pass, found by the
   screenshot review after a scripted workout had passed: the editor
   template carried `id="ed-preview"` twice — on the "Hide editor"
   button and on the preview stage — so `getElementById` returned the
   button and the editor injected the whole page into it; the preview
   pane rendered blank while DOM-level assertions (which found the
   misplaced nodes) reported success. Kit-level fix: the button is now
   `ed-previewbtn` (template + editor.js), and the workout —
   `tests/editor.spec.mjs` — is scoped to the preview stage and
   asserts rendered geometry (the hero heading visible, inside the
   pane), so this class of failure cannot pass again. Verified after
   the fix, in the test and in a re-shot preview: 7 sections load with
   registry component labels; move-down reorders (choir-hero →
   choir-stats first); hide marks hidden; remove takes 7 → 6; saving
   then restoring a version returns 6 → 7. Boundary intact throughout.
7. **Responsive.** Mobile baselines for all 31 components; demo
   homepages shot at 390px (Pass 7 set); the path tracker turns
   vertical, rails become rows, tables become headed blocks.
8. **Accessibility.** Axe (WCAG 2.0/2.1/2.2 A+AA) clean on all 31
   gallery pages AND on nine demo pages — which caught what the
   gallery could not: **the union theme's green pair measured
   4.26–4.48:1, under AA.** Kit-level fix: new `--palette-green-800`
   (#086233); the union theme re-pointed to it; re-scan clean. The
   suite now carries `tests/themes.spec.mjs` — one axe scan per theme
   over the demo sites, with a 200-status guard so a missing page can
   never pass vacuously (the SPILL demo entry initially did exactly
   that, and the guard is the fix).
9. **Reusability.** Registry derivations regenerate deterministically
   (re-running generate.mjs is a no-op); upgrade-preview verified
   against a real vendored site; benchmarks (Pass 12) record the
   before/after task shapes. Remaining manual seam, recorded honestly:
   editor controls are manifest-driven, not yet registry-generated
   (register RD-01).

Suite after Pass 6: **115 passed, 0 failed** (110 gallery + 5 theme).

## Pass 7 — previews (done)

- Preview set in `review-shots/` (fresh filenames, every image read
  back before this handoff): desktop + mobile homepages for all five
  demos (`preview-*-home-{desktop,mobile}-2026-12-03-*.png`), interiors
  (choir join, Badger Gather products/plans/billing), the expanded
  gallery index + showcase-tabs page, the editor in action
  (`preview-editor-desktop-2026-12-03-0119.png`), a mobile close-up of
  the plans table, and three labelled side-by-side comparisons against
  product screens from the discovery captures (Public ↔ choir,
  SPILL portal ↔ Choir Admin, SPILL public home ↔ Badger Gather draft;
  labelled "PRODUCT SCREEN" — the captures carry their own
  prototype/preview banners, and the labels do not overstate them).
- The screenshot review earned its keep three times in this pass:
  (1) the editor's blank preview pane (duplicate `id="ed-preview"` —
  recorded under Pass 6); (2) the Badger Gather billing form rendering
  raw because the spec omitted schema-form — schema-form is now
  builder substrate in init, sync, and upgrade-preview, so the billing
  and form templates can no longer ship unstyled fields; (3) the
  comparison table's mobile layout — the desktop 24% first-column rule
  leaked into the block layout and value cells lost their column
  names. Fixed in the component: mobile row headings are full width,
  and cells carry `data-label` column names (a contract addition,
  recorded in the component README; the comparison mobile baseline was
  regenerated in the closing commit, which names this change).
- Also fixed while proofing the previews: the choir copy's remaining
  British spellings (neighbors/neighborhood now en-US). Harbourview's
  "harbour" follows its own name (Harbourview, Harbour Road) and stays.

## Close-out state (3 December 2026)

- Suite: **116 passed, 0 failed** (110 gallery + 5 theme axe + 1 editor
  workout). `node gates/validate.mjs fast` clean; registry check clean.
- Branch `character-v1.1` only. No merge, no tag, no deploy, no product
  changes — per the brief. Release decisions sit in
  `research/REGISTER.md` as Request approval (RA-01…RA-06).
- To open the previews locally: serve this worktree
  (`python3 -m http.server` in the worktree root) and open
  `sites/<name>/` — the editor pages require http, not file://.

## Benchmarking assignment (Nicholas, 3 Dec 2026, folded in)

Full text: `~/workspace/badger-gather/kit-discovery/BENCHMARKING-ASSIGNMENT.md`.
Governing objectives: speed, accuracy, continuity. Implementation, not
another recommendations report. Same hard limits (no merge, no tag).

## Pass 8 — external benchmarking catalog (done)

- `research/` built: `catalog.json` (50 structured records: name, URL,
  purpose, license + restrictions with flags, date/release reviewed,
  maintenance status, relevant files, patterns, strengths/limits,
  application, adoption decision), `SOURCES.md` (deep dives on the ten
  priority projects), `SCAN.md` (the 30–50 repo scan that selected
  them), `tools/fetch-github.mjs` (unauthenticated, cached under
  `research/.cache/`; no retrieved code executed or copied).
- Licensing provenance recorded per record. Flags that matter:
  Gutenberg is GPL-2.0-or-later (study ideas only); USWDS is public
  domain with named per-asset exceptions; Shoelace's repo reports
  archived; webcomponents/gold-standard is archived and unlicensed.
  Adoption decisions per record: 2 adopt-dependency (both already in
  the kit's dev harness — Playwright, axe-core), the rest adapt-pattern
  or study-only; the catalog itself resolved nothing consequential —
  those items sit in the register as Request approval. `research/` in the kit repo: structured records per
  source + a 30–50 repo scan; deep dives on Gutenberg, Dawn, Payload,
  USWDS, GOV.UK Frontend, Storybook, Backstage, Playwright, Vale,
  Lighthouse. Provenance and licensing tracked from the start; retrieved
  code never executed and never enters production code.

## Pass 9 — component registry (centrepiece)

- Not started. One machine-readable definition per component/section;
  gallery, docs, builder validation, editor controls, and test
  fixtures generated or derived from it where feasible in this pass.

## Pass 10 — decisions discoverability

- Not started. Index/search over ADRs, CHARACTER.md, the language
  decisions register, and lessons; mechanical decisions encoded as
  schemas/tests/gates where they are not already.

## Pass 11 — tiered validation

- Not started. Fast targeted checks vs full validation as documented
  standard commands, built on the existing gates (report-never-block
  except the existing hard gates).

## Pass 12 — benchmarks

- Not started. Before/after measures on representative tasks, recorded
  honestly with limitations in `research/BENCHMARKS.md`.

## Pass 13 — research-to-implementation register (done)

- `research/REGISTER.md`: 7 Implement-now (all landed in this pass:
  registry, section-page composition, pattern vocabulary, decisions
  search, tiered validation, upgrade preview, benchmarks), 3
  Prototypes (demo editor, Vale config, Lighthouse), 6 Request
  approval (GitHub remote creation, Vale binary adoption, production
  Tier 2 editor, adopting kit output into any of the three products,
  any copying of catalogued implementation code, the v1.1 release),
  4 Defer, 6 Reject with reasons. Nothing in Request approval was
  implemented. `research/REGISTER.md`: every significant opportunity
  classified Implement now / Prototype / Request approval / Defer /
  Reject. Consequential architecture, licensing, or identity changes
  are "Request approval" — recorded, not implemented.

## Pass 14 — kit update path

- Not started. An upgrade-preview for vendored sites: what a new kit
  version would change, without overwriting client content, branding,
  or overrides.
