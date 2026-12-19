# Critique — the built site against the approved homepage's standard

Pass run 2026-12-04 over all 14 pages (desktop full-page captures, mobile spot checks on home/Connect/pay), after the site was rebuilt through the builder from the approved study (study-final, approved 2026-12-04). Standard: the homepage's own rules — composition per purpose, restraint copy, exhibit windows a first-time visitor can read, per-product colour spent on names/captions/actions, red bookends.

## Faults found and fixed in this pass

1. **Unstyled chrome (all pages).** The first build's spec omitted `header-nav`, `mobile-nav`, and `footer`, so the header rendered as a bulleted list and the footer as plain stacked links — no pill header, no red closing field. Fixed by naming the three components in the spec; the red bookends now hold on every page.
2. **A full-page capture as an exhibit (products page).** The Public overview exhibit used `public-home.png` (1280×6090) and ran for thousands of pixels — a window so large it stopped being a window. Replaced with the bounded `public-home-crop.png`; the exhibit now shows the hero and the start of Drop In This Week.
3. **Captions that misdescribe their screen (SPILL + Connect exhibits).** `spill-path-detail.png` shows a supporter's six-step path to activation, not "one spill's record" — caption and two alt texts corrected to the screen's actual content. The Connect directory detail was captioned "a member's directory card"; it shows the directory's search and Who to Contact — corrected to "The directory, in detail."
4. **Form fields painted red (found by the site axe run, fixed at kit level).** hero-field's first draft used the bare `.k-field` class family, colliding with schema-form's `.k-field`; every form field on the pay page took the red field's background and its labels failed contrast. hero-field's classes are now namespaced `k-hero-field__*` (recorded in the component README), and the pay page's axe scan is clean.
5. **Dependency CSS not loaded (found by the gallery axe run, fixed at kit level).** The gallery, builder, and sync each took only the components a spec named; hero-field's shot-frame exhibits rendered unstyled in the gallery. All three now expand the registry's declared dependencies (`builder/dependencies.mjs`).

## Judged and left

- **Hero shelf geometry.** A squeezed full-page capture suggested the phone exhibit floated off the shelf baseline; measured in the browser, all three exhibits share bottom = 873px — one baseline, as designed. No change.
- **Plans panel, Standard entry borderless.** Matches the approved study exactly (Standard plain, Extended tinted + outlined). No change.
- **Register page sparseness.** The page is an invitation card + the wizard behind its start button — the products' own wizard pattern. No change.
- **Feature cards' tinted ground.** programme-panels' accent cards carry a light tint with the accent outline — the kit's established card treatment, not a coloured bar. No change.
- **Public exhibit crop edge.** The overview crop ends mid-section ("Drop in This Week" begins at its bottom edge) — reads as a window cut, consistent with the detail-crop convention. No change.

## Standing items the gates report (not faults of this site)

- Token discipline: 34 findings, all pre-existing vendored-kit classes (focus outlines, token definitions, direction themes); none in this build's components.
- Anti-patterns: 1 finding — `k-hero__eyebrow` strings inside editor.html's embedded section-library data (other demo sites' fragments), not in any page this site renders.
- Vale prose lint skipped: the binary is not installed on this machine (kit register item RA-02).
