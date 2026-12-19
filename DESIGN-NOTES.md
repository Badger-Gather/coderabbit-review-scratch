# DESIGN-NOTES — design-judgment pass on character-v1.1

Nicholas's verdict on the refinement iteration (3 Dec 2026, evening): functionally
improved, visually ≈30% of the expected standard. Not approval. No merge, no tag,
no release request. This pass is about design judgment, not more components.

Milestones (updated as work lands):

- [x] Read AGENTS.md, CHARACTER.md, REFINEMENT-NOTES.md, research/REGISTER.md (RA-01…RA-06 all still Nicholas's; none touched by this pass).
- [x] research/DESIGN-REFERENCES.md — 29 rendered sites, per-site techniques + 15-technique synthesis + conventions-to-avoid; honest methods note (text fetch, layout inferred).
- [x] Icon library: Lucide adopted (ISC + Feather MIT subset), 36 SVGs vendored at pinned 1.87.0 in assets/icons-lucide/, evaluation in research/ICON-EVALUATION.md, catalog record appended (51 records).
- [x] Choir photography: 10 images via Openverse (CC BY ×6, CC BY-SA ×2, CC0 ×2), MEDIA-RECORD.md complete; two are a real Madison choir.
- [x] docs/ANTI-PATTERNS.md (AP-01…AP-18) + gates/check-anti-patterns.mjs wired into run-gates (report-only; flags the old Gather demo honestly).
- [x] Kit defaults changed: eyebrow pill removed from hero-panel/hero-media/builder templates/Gather+choir sections (kicker = unboxed real information only); illustrations retired as a default (assets/README); hero-media gains the screenshot-led variant; product-demo example is a real screenshot.
- [x] docs/COMPOSITION.md v2 + tokens/layout.css primitives (open / contained / band / rail / figfull / index). CHARACTER R6 amended with the reasoning recorded.
- [x] Art-direction briefs: gather-a/b/c written; choir briefs with their directions.
- [x] Directions built: Gather A/B/C + Choir A (photography-led) + Choir B (poster) — homepage + interior each, desktop/full/close-up/mobile shots in review-shots/design-*, all read back. Faults found in review and fixed: hero screenshot proportions (crops), Gather C hero button contrast, missing programme-panels CSS in directions, product-demo checkmarks, Gather A demo containment + closing band.
- [x] Product screenshots in assets/media/products/ with MEDIA-RECORD.md; Gather directions + builder sections use them (cropped derivatives for frames).
- [x] Editability demonstrated on Gather A: editor-demo.js toolbar (hero variant switch via registry variant blocks, hero image replace with alt+caption, section hide/show, section reorder); screenshots design-editor-*. Every direction page passes the edit-key gate.
- [x] Playwright: 116 passed, 0 failed. Baselines regenerated only for the five intentionally changed gallery pages, in the commit naming the visual changes.
- [x] DESIGN-REVIEW.md — twelve passes, acceptance questions answered, score ~55% vs the 30% baseline, weaknesses named (photo resolution, band-button contrast, two-page directions, demo editor ≠ production Tier 2).
- [x] Staged commits on character-v1.1 (see git log). No merge, no tag.

Standing constraints: tokens only in component CSS; every user-visible text editable
(data-edit-key) at Tier 1+; gates report, never block; no production site touched;
direction demos live inside the kit repo as review artefacts and link kit CSS directly
(the vendoring rule binds shipped sites, not in-repo review builds — recorded here so
the exception is explicit, not silent).
