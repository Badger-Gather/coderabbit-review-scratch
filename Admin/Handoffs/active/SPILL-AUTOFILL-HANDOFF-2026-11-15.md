# SPILL screening auto-fill — handoff (15 November 2026)

**Status: built, verified, committed. Not merged, not pushed.** It joins a later SPILL publish set on top of highlights v2, and the screenshots below go to Nicholas for approval under the SPILL visual-changes rule before it ships.

- Branch: `spill-screening-autofill-2026-11-15`, single commit `826c330`, directly on highlights v2 tip `cf8fe4b`.
- Worktree (Mac): `Badger SPILL/badger-spill/_work/wt-screening-autofill-2026-11-15`.
- Spec: `~/workspace/SPILL-AUTOFILL-PROPOSAL-2026-11-15.md` (decisions D1–D4 ruled there; optional tool only).

## What was built

1. **Filler module** — `site/shared/autofill.mjs` (new, pure, beside the matcher). Input: original text + `highlightSpans` output + per-span decisions (fill/keep) + whether tier 2 is included. Output: the filled text + a change map (each change: original span, exact replacement, tier, kind) + kept / possible-left / could-not-fill lists. Only highlighted spans change; every other character is identical, and `revertText` rebuilds the original byte for byte (proven by the battery on every case). Stand-ins per the proposal's table: relationship word where a disclosure phrase supplies it, else a fitted generic ("someone" / "a friend", possessives → "their"); the same person takes the same stand-in throughout a text; hall → "my residence hall"; street address → "where I live" / "my building" fitted to the sentence; room → "my room"; ZIP, SSN, card, IP and long digit runs deleted; contact details per D1. Grammar: possessive reattachment, a/an agreement guard, sentence-start capitalisation of stand-ins.
2. **Editor wiring** — `site/assets/js/lib/autofill-editor.js` (new controller) + a `marks` option and `repaint` handle added to `lib/highlight-editor.js` (default shading behaviour unchanged when unused). Surfaces: the coordinator screening editor (`portal/coordinator.js`) and the practice editor only (`portal/supporter.js` — `editorSection` takes an opt-in `autofill` flag that only `practiceDetail` passes; the live response editor is untouched). The bar carries the Auto-fill button, the "Also Fill Possible Details" checkbox, the result line (replaced · kept · possible left · could not be filled), and Revert All. Changed regions take a third style (success tint + ring); clicking one opens its panel with the original text and **Restore This One**. Clicking any highlighted detail opens the same panel with **Keep** / **Fill**. The counts are tappable: each cycles through its details, selecting the text, ringing the region in the backdrop, and opening its panel.
3. **Audit** — when a fill ran, the screening save (`coord.screen`) carries an `autofill` summary; `netlify/lib/domain/cases.mjs` sanitises it (counts clamped 0–500, kept kinds filtered to a fixed kind list, malformed data dropped) and merges it into the existing `screening_saved` case event, which already records who and when. No reason field exists anywhere.
4. **Copy** — 19 new keys through the copy system (`portal.autofill.*`, `coord.screen.autofill`, `supporter.response.autofill`); short verb/noun labels; no helper text added.
5. **CSS** — `portal.css`: `mark.hl-changed`, `mark.hl-kept` (dashed outline over the tier shading), `mark.hl-ring`, matching swatches, and the bar/line/panel styles, using the theme's existing colour variables.

## Spec compliance

- **D1 (contact deletion):** email, phone, handle and link are deleted together with the phrase that introduces them where the matcher knows one ("my email is …", "my snap is …"); after a modal the verb phrase survives and only the preposition + value go ("You can call me at 608-…" → "You can call me in the evening"); otherwise the value is deleted and the spacing closed up. No bracketed markers anywhere.
- **D2 (tier 2 off by default):** possible details are left as written and stay highlighted; the result line counts them as "Possible Details Left". The "Also Fill Possible Details" checkbox includes them in a run, and any one of them can be filled on its own from its panel.
- **D3 (keep):** any definite detail can be kept with one click on it, before or after a fill. Kept details keep their tier shading under a dashed outline, are counted in the result line, and their kinds (never the values, never a reason) are recorded on the `screening_saved` event at submit.
- **D4 / optional only:** nothing runs on open, nothing is required, and the editors behave exactly as before until the button is pressed. The original text is held untouched in memory until submit; Revert All restores it exactly; hand edits after a fill are tracked through the change map (an edit that touches a tracked region drops that region from tracking rather than guessing).

## Could-not-fill behaviour

A span the filler cannot replace without risking the sentence is left exactly as written, stays highlighted, and is counted as "Could Not Be Filled": stated ages; a name given as a disclosure phrase's value ("my name is X"); a place-phrase value that is neither an address nor a hall; a card/ID number standing as a copula's complement before a clause-starter; a name-like pair that resolves to a place or organisation (e.g. Memorial Union); a PO Box with nothing to fit "my"/"the" against; and any span that cuts a word in two (a near-miss pattern that ran long — e.g. a ZIP+4 whose trailing "on" a letter-O phone pattern captured). The battery pins each of these.

## Recorded deviations from the proposal text

1. The per-detail "pop-up" is an inline panel under the editor bar, not a floating overlay — the shading backdrop's geometry makes a floating panel over the text unreliable; the panel carries the same content (tag, current text, "Originally: …", the action button).
2. Pressing Auto-fill again while a fill session is active treats the current text as the new baseline (the module's round-trip guarantee holds per fill); Revert All then restores that baseline, not the text before the first fill.
3. A per-detail **Fill** runs that detail together with the run's normal tier-1 set (it is the button's fill, scoped by the tier-2 rules), rather than filling that one span in isolation.
4. Deletions do not re-capitalise the word that follows them; the sentence-start capitalisation rule is applied to stand-ins, as specified.

## Verification

- Filler battery `test/screening-autofill.test.mjs` (new): **60/60** — one case per replacement row, grammar cases, same-person consistency, D1 with and without an intro phrase, tier 2 excluded by default / included on request / filled per detail, kept spans untouched, could-not-fill cases, and a revert round-trip asserted on every case.
- Highlights battery: **75/75**, unchanged; the matcher file is untouched.
- `npm run check`: **0 errors, 1 warning** — the standing tutorials-stale warning (portal code changed since the tutorials were recorded); re-recording is left to publish-set assembly, as with highlights v2.
- Core lane: **117/117**. Full gate (`npm test`): **139/141 files**. The two browser-lane failures were baselined against pristine `cf8fe4b` before being treated as unrelated: `test/leave-warning-browser.test.mjs` ("unsent words…") fails identically at the v2 tip in isolation, and `test/safety-exit.test.mjs` passes in isolation on this branch (its gate failure was a timeout under full parallel load). Neither touches this change's code paths.
- Seeded rig (dev server, fictional fixtures only) driven end to end with no page errors: keep-marking, the fill, the counts, the original panel, and the practice fill all verified by eye in the screenshots.

## Screenshots (fictional data, in `~/workspace/shots/`)

- `spill-autofill-screening-before-keep-2026-11-15.png` (+ `-page-` variant) — screening editor before a fill, the email marked Keep (dashed outline, "1 Detail Kept").
- `spill-autofill-screening-after-2026-11-15.png` (+ `-page-` variant) — after the fill: phone deleted, name replaced, email kept, tier-2 details left as written; result line "1 Detail Replaced · 1 Detail Kept · 7 Possible Details Left".
- `spill-autofill-screening-original-panel-2026-11-15.png` — a changed word ("Someone") ringed, its panel showing "Originally: Jordan Rivera" with Restore This One.
- `spill-autofill-practice-after-2026-11-15.png` — the practice editor after a fill ("2 Details Replaced · 2 Possible Details Left").

## Merge notes

- The branch is one commit on `cf8fe4b`; merging after highlights v2 in the publish set should be clean. The files most likely to meet another branch's edits are `site/shared/copy/portal.mjs` (keys appended in three places), `site/assets/css/portal.css` (rules appended at the end), and the two portal pages (small, localised hunks).
- Tutorials: as with v2, `scenes.json` needs one re-record on the merged tree at publish-set assembly.
- The worktree also shows three modified `evidence/email-oneoff/*.png` files — not part of this commit (they changed during the gate runs) and left as they were.
