# Test results — badger-gather-kit

## v1.5.0 — Tier 3 run — 10 December 2026

**Run:** 10 December 2026 · the Playwright suite (`tests/`) in worktree `wt-kit-phase0-landing` on branch `character-v1.1` at the merged release tree (`2a099eb`: motion merge `c4af8b7`, foundations merge `2a099eb`). Kit version 1.5.0 (`VERSION`, registry `kitVersion`) — the animation/design adoption's motion primitives and typography/colour foundations. Full record: `~/workspace/KIT-1.5.0-RELEASE-HANDOFF-2026-12-10.md`.

**Result: 211 passed, 0 failed** — the run's summary line was "211 passed (2.3m)". The v1.4.0 record was 187 passed; growth is the motion components' tests and remedy journeys (203 at the remedied motion tip) plus the foundations tests (204 on the pre-rebase foundations tip, which stacked on the pre-remedy motion tip).

Registry check at the release tree: no findings (44 components). Token discipline on the four new component CSS files + `tokens/tokens.css`: no findings. Duplicate scan at assembly: 0 cross-file duplicated 5-line windows in the new source (gallery generated pages excluded).

---

## v1.4.0 — Tier 3 run — 9 December 2026

**Run:** 9 December 2026 · the Playwright suite (`tests/`, Playwright 1.65.0 per `tests/package.json`) in worktree `wt-kit-phase0-landing` on branch `character-v1.1`, run after each of the five landings and again at the release tree. Kit version 1.4.0 (`VERSION`, registry `kitVersion`) — the kit-pattern investigation's five fix branches: document-centre, editor port, text provenance, rendered proof, language gates. Full landing record: `~/workspace/KIT-BRANCH-LANDINGS-HANDOFF-2026-12-09.md`.

**Result: 187 passed, 0 failed** — the final run's summary line was "187 passed (2.0m)". The v1.3.0 record was 170 passed. Per-landing runs on the same line: baseline at `973d6aa` (v1.3.0 + the Gather document-centre commit) 174 passed, 0 failed; after document-centre 177; after the editor port 187; after text provenance 187; after rendered proof 187; after language gates 187. One run at the language-gates tree showed a single `toHaveText` failure; the identical tree re-ran 187 passed, 0 failed, and the final release run is also clean — recorded here as a flake, not suppressed (the failing test's name was not captured; the two clean re-runs at the same tree are the evidence).

Registry check after every landing and at the release tree: no findings (40 components, from the document-centre landing onward). Gates over the kit's in-repo Gather site (`node gates/run-gates.mjs sites/badger-gather`) at the merged line: all sections run, exit 0 by design — the new copy gate reports in the standard run (467 keyed texts scanned, 14 allowlisted, 6 helper-text candidates, plus duplication findings on that older site snapshot — report-only work items, as designed); Vale 3.9.5 resolved from `~/.local/bin/vale` and ran; the text-provenance and unstyled-markup sections report in sequence. The site-pages rig has its own harness (`tests/site-pages/`) and is exercised against a named site tree, not in this suite — its branch proof stands (56 passed against the production Gather tree).

---

## v1.3.0 — Tier 3 run — 9 December 2026

**Run:** 9 December 2026 · `node gates/validate.mjs full` (Tier 3: Tier 1 + the Playwright suite) in worktree `wt-kit-phase0-merge` on branch `kit-phase0-merge-2026-12-09`, after `npm install` in `tests/` and at the kit root (Playwright 1.65.0 per `tests/package.json`). Kit version 1.3.0 (`VERSION`, registry `kitVersion`) — the Phase 0 merge: the 17 kit-gap fix branches in the audit's order, the records branch (F12 plus the D3/D5 adoption records), and `kit-smol-toml-2026-12-09` (D6) stacked on F4.

**Result: 170 passed, 0 failed** — the Playwright suite's own summary line was "170 passed (1.7m)". The v1.2.0 record was 159 passed; the growth is the admitted components' tests (safety-exit F9a, read-state F9b) and F9c's segmented additions. The gallery index baselines (desktop + mobile) were regenerated in the landing commit that names the visual change — the index now lists safety-exit and read-state; the diff image was read before regenerating and shows only the two inserted cards and the reflow below them. No other baselines changed in this merge.

Tier 1 sections of the same run: registry check — no findings (39 components; the AGENTS.md count was corrected 37 → 39 at landing, as the check directed); spec validation — all specs valid; token discipline — 1 finding: `components/read-state/component.css:14` carries a coloured accent bar (`border-top-color` in a programme/status colour), F2's R5 check catching F9b's component — a cross-branch finding recorded here as a work item for a follow-up fix, not fixed in the merge (Phase 0 boundary: no fix branch's content is rewritten); language checks — 45 findings (22 undefined-variable, 7 product-name, 16 document-reference), all pre-existing on `character-v1.1`: the same counts and files appear when the language suite is run directly on pristine `6d581c3`, and they print in validate's output now because F1 makes validate print the suite's full output with per-check counts. The placeholder-integrity check (F16) reports no findings, and the locked-files hard gate passes.

Gates over the kit's own sites (`node gates/run-gates.mjs sites/<site>`, same day): all six built sites complete with summaries — badger-gather 777 items checked, 72 findings (24 accepted, 48 live); lakeshore-choir 497 / 64 (20 accepted, 44 live); spill-demo 180 / 17 live; choir-admin 230 / 14 live; harbourview-library 321 / 18 live; campus-cycles 311 / 16 live. The live findings are the audit §E work items, reported, not suppressed. A non-kit-shaped target (`sites/directions`, no `site.config.json`) prints NOT CHECKED, as F1 requires.

---

## v1.2.0 — Tier 3 run — 8 December 2026

**Run:** 8 December 2026 · `node gates/validate.mjs full` (Tier 3: Tier 1 + the Playwright suite) in worktree `wt-kit-gap-records` on branch `kit-gap-records-2026-12-08`, after `npm install` in `tests/` (Playwright 1.65.0 per `tests/package.json`). Kit version 1.2.0 (`VERSION`, registry `kitVersion`).

**Result: 159 passed, 0 failed** — the Playwright suite's own summary line was "159 passed (6.3m)". No snapshots were updated and no baselines changed in this run.

Tier 1 sections of the same run: registry check — no findings (37 components; the extended check now also covering the AGENTS.md count, one gallery page per component, registry journeys in the test specs, and `docs/COMPONENT-INDEX.md` against a regenerated index); spec validation — all specs valid; language checks — no findings, all locked files agree with their approval records; token discipline — `validate.mjs` prints only the last 3 lines of that check (the audit's Finding 1), and the 3 lines shown were the known sub-nav 3px off-scale class recorded in `gates/KNOWN-FINDINGS.md`.

Note: a first Tier 3 attempt in this worktree could not start the Playwright web server because port 8931 was already in use by another worktree's test server; the recorded run above is the second attempt, run after the port freed, and it completed green.

---

## Design-judgment pass run — 3 December 2026

**Result: 116 passed, 0 failed** — after regenerating the visual baselines for the five gallery pages the pass intentionally changed (hero-panel: eyebrow pill removed; hero-media: eyebrow removed, real photographs, screenshot variant added; product-demo: real screenshot, checkmark markers removed; comparison + index: gallery-notes reflow from the registry regeneration). The baseline commit names these visual changes. Axe clean across the gallery, including the new hero variants.
Gates: anti-patterns + edit-keys clean on all five design directions (`sites/directions/`); anti-patterns reports the untouched union/harbour/gather demos' remaining eyebrows as findings, as designed.
Directions rendered and read back at desktop, full-page, close-up, and mobile (`review-shots/design-*`). The pass's own critique is `DESIGN-REVIEW.md` — it scores the work at roughly 55% of Nicholas's standard, against his 30% for the previous iteration.

---

## character-v1.1 branch run — 3 December 2026

**Result: 53 passed, 0 failed** — Playwright 1.65.0, Chromium headless shell 1254, same pinned environment as v1.0.0. All 30 visual baselines were regenerated in this change (the commit carrying them names the visual change: the character rebuild recorded in `CHARACTER.md`) and then confirmed green in a second clean run with no snapshot updates. Axe: 15/15 pages clean. Journeys: 7/7. Aria snapshot: 1/1.

Gates (`node gates/run-gates.mjs` on the kit and on both demo sites): secret scan and pointer-drift clean everywhere; both sites' configs valid, edit keys and Tier-1 editability coverage clean. Token discipline reports only the documented known classes (`gates/KNOWN-FINDINGS.md`), plus two classes added this run with reasons: Connect's 14px glass blur in header-nav, and SPILL's real radii inside its theme file.

Rendered self-review: fresh screenshots in `review-shots/` (gallery components, choir desktop + mobile, SPILL product page desktop + mobile, dark-mode panels and toasts), read back against the product screenshots in `~/workspace/badger-gather/kit-discovery/shots/`. Verdict in the branch handover. Two fixes came out of it: SPILL theme panel radius 28px → 24px, and a dark-mode defect the light-only baselines could not catch — theme files' light accent tints overrode the dark layer on source order, and status colours had no dark re-pointing, leaving near-white text on pale tints. Fixed in tokens.css (dark selector raised to `html[data-theme="dark"]`; status text/backgrounds and focus re-pointed for dark) and verified by screenshot; the suite re-ran green afterwards (53 passed).

---

# Test results — badger-gather-kit v1.0.0

**Run:** 3 December 2026 · Playwright 1.65.0 (pinned), Chromium headless shell 1254, this machine (the kit's pinned baseline environment). Server: `python3 -m http.server` over the kit root; fixture: `gallery/`.

**Result: 53 passed, 0 failed** — confirmed in a second, clean run with no snapshot updates.

| Layer | Coverage | Result |
|---|---|---|
| Axe (WCAG 2.0/2.1/2.2 A/AA tags) | 15 gallery pages (13 components + tokens + index) | 15 passed |
| Visual baselines | 15 pages × desktop (1280) + mobile (390), full-page | 30 passed (baselines created this run — initial creation for v1.0.0) |
| Functional journeys | tabs keyboard, accordion, mobile-nav toggle + Escape, dialog confirm + focus return, wizard steps, toast, form error tying | 7 passed |
| Aria snapshot | segmented-control tablist | 1 passed |

## Defects found by this suite and fixed before tagging

1. **buttons-links** — the loading state's `opacity: 0.75` dropped its label below AA contrast (axe `color-contrast`). Opacity removed; the spinner + `aria-busy` carry the state.
2. **mobile-nav** — Escape closed the panel only when focus was inside it; after a click, focus sits on the toggle. The toggle now handles Escape too.

Both fixes are in the components; the affected baselines were regenerated in the same change, and the full suite re-run green. Baseline governance (tests/README.md) applies from here: no baseline changes without a commit message naming the visual change.

## Self-review fixes after the first green run

The rendered self-review (screenshots in `review-shots/`, read back) found three faults the tests could not: generated pages had no base reset (browser body margin showed through), the templates' `k-section` had no matching component CSS after the section pattern was folded into programme-panels, and template footers reused header nav markup. Fixes: `tokens/base.css` added and linked by every template, `.k-section` completed in programme-panels (with a gallery example), and a plain footer nav in the templates. Baselines regenerated for the affected pages; the full suite re-ran **53 passed** afterwards, and the scaffold's gates report only the documented known-noise findings.
