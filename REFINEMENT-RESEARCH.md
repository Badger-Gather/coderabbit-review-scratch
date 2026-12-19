# Refinement research — what "complete" means, and what the kit lacked

Pass 1 of the refinement pass, 3 December 2026. Sources: the research file `RESEARCH-SOURCES.md` (Part A: primary sources on composition architecture — Webflow, Framer, WordPress block patterns, Shopify OS 2.0, Carbon, Material, USWDS; Part B: per-product completeness evidence from `~/workspace/badger-gather/kit-discovery/COMPARATIVE-INVENTORY.md` and the discovery screenshots), plus CHARACTER.md and the kit as built at v1.0.1/character-v1.1.

## 1. What makes the three products feel complete

The products do not share a look; they share habits. From Part B's evidence:

1. **Every page is an assembly of named blocks in bordered containers.** Nothing floats undesigned; even SPILL's quietest page frames its work. The assembly is visible in the screenshots: Public's panels, Connect's cards, SPILL's bordered sections.
2. **Status is always a word plus a colour.** Done/Now/Pending, Open/Full, stage names — a reader never decodes colour alone.
3. **One filtering pattern everywhere** (segmented controls, filter pills, stage tabs) — learned once, used everywhere.
4. **Counts make work visible before a click** (queue counts, "Showing 22 of 86", roster numbers on cards).
5. **Empty states name the cause and the next actor** — no blank panels.
6. **One primary action per card or section**; the hierarchy never argues with itself.
7. **Honesty and safety furniture is part of the composition** — prototype banners, the "Confidential, Not Anonymous" card, the Safety Exit, demonstration labels. Trust is designed in, not added as copy.
8. **Each homepage does one job completely** — Public showcases, SPILL starts the intake, Connect is the work dashboard. Completeness is depth in one job, not breadth across all.
9. **Imagery follows the audience** — Public photography-led, SPILL mascot-only, Connect avatars sparingly. Density follows the job — Connect densest, SPILL sparsest.
10. **Mobile is the same components stacked** — no second design.

## 2. What external practice confirms (Part A, condensed)

All seven systems converge on one architecture: **tokens/settings at the bottom, reusable sections/patterns in the middle, page templates as ordered compositions at the top, content stored separately from rendering.** Verdicts applied to this kit:

- **Shopify OS 2.0 is the closest match to the kit's model** — its JSON template is pure data (an ordered list of section instances + settings, no markup), with settings at exactly three levels (theme / section / block). Adopted: the builder now treats a page as an ordered list of named section instances (`sectionPages` in the site spec), and the editing demonstration addresses sections as instances.
- **WordPress contributes the synced/unsynced distinction** — shared chrome (header, footer, announcement) that stays identical everywhere vs page sections inserted as free instances. The kit already behaves this way (templates vs fragments); the distinction is now named in `docs/COMPOSITION.md`.
- **Contained vs full-bleed is, in every source, a named deliberate variant** (Webflow's section-without-container, Carbon's full-width grid, USWDS without `grid-container`) — never per-page improvisation. Adopted as the contained/open/band rule (section-shell + COMPOSITION §2).
- **Spacing is everywhere two-tier** (inside components vs between sections) and token-based; density is a stated choice. Adopted as COMPOSITION §3 and the operational prose composition.
- **Pattern libraries are categorised by job, not appearance** (WordPress: banner, call to action, team). The kit's section library follows: hero-media, event-list, team-directory, comparison — names are jobs.

## 3. What the kit lacked (gap analysis, kit at character-v1.1 before this pass)

| # | Gap | Evidence | Pass that closes it |
|---|---|---|---|
| G1 | No section-level vocabulary: 13 components were controls and shells, so a "page" was hero + card grid + form. Pages could not be composed, only stacked. | v1 templates; the rejected corporate directions | 2 — 18 section components + builder `sectionPages` |
| G2 | No composition rules: contained vs open, rhythm, focal point, archetypes existed only as habits in the products. | SYSTEM-PROPOSAL; inventory | 2 — `docs/COMPOSITION.md` |
| G3 | No imagery system: no icons, no illustrations, no photo treatments beyond hero-panel. The products' warmth is partly pictorial; the kit shipped cold. | Character pass handoff (recorded gap) | 2/4 — `assets/` (icon sprite + illustrations) + hero-media/gallery treatments |
| G4 | Type system had one composition and spent uppercase freely: eyebrow chips shouted at every section; 13px text was one token away from body copy. | Brief §"refine typography" | 3 — three compositions, floors, eyebrow rationing, mobile step-down |
| G5 | Demos were placeholders wearing a theme: "First thing / Second thing" on the flagship template; the one real demo (choir) was thin. | templates/home.html; sites/lakeshore-choir | 4 — five builder-generated demos with real fictional content |
| G6 | Editing was a contract, never a sight: Tier 1/2 existed as documents; no one could watch a section be added, moved, hidden, or restored. | editing/ (contract + engine only) | 5 — demo-editor surface on the choir + corporate demos |
| G7 | Only three themes, and identity risked being a colour swap: corporate/choir/spill shared layout habits entirely. | themes/ | 4 — harbour + union themes defined by type voice and composition habits |
| G8 | No admin/portal surface: the products' most-used screens are authenticated, and the kit had no shell for them. | Inventory (Connect admin, SPILL queue) | 2/4 — admin-shell + the admin portal demo |
| G9 | Language system lived beside the kit, not in it: components had no Content sections; demos were not written under it. | language-system branch (merged this pass) | 2/4 — every new component README carries a Content section; demos written under the style guide |

## 4. What this pass adds (map to the brief)

Pass 2: the section library (18 components), the composition standard, the builder's section mechanism. Pass 3: the type refinement. Pass 4: five demo sites through the builder, the imagery set, two new themes. Pass 5: the editing demonstration. Pass 6: the nine review passes, documented in REFINEMENT-NOTES.md. Pass 7: previews, including side-by-side comparisons against the real product screens.

The approval criterion from the brief stands: this pass is not presented for release approval until the kit consistently generates complete, distinctive, accessible, professionally written, readily editable websites comparable to the three products.
