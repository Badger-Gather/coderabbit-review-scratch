# Madison landmarks — parked 13 September 2026

**Parked on Nicholas's instruction. Deliberately not in any queue**, neither the root `QUEUE.md`
nor `seasonal-themes/QUEUE.md`. Nothing here is waiting on anyone. It is here to be picked up when
he asks for it and not before.

Nothing in this folder is live. The site does not read any of it.

## What is here

| File | What it is |
|---|---|
| `flamingo-red.png` | The drawing that was archived out of `repo/assets/img/`. 960×480, opaque white background, 65.3% stroke consistency. Never drawn by the site |
| `landmark-review-20260913.html` | The visual review. All eleven kept drawings at the real watermark treatment, the flamingo shown beside `animals-red.png` at 10% and at full ink, the caption change, and the measurement table. 215 KB, opens in a browser |
| `BSS-PREVIEW-flamingo-20260913.html` | The whole intranet with `flamingo-red.png` **injected into the sign-in gallery** so it can be seen in place. Preview only — it carries a banner saying so, and the file is not in the repo. 10 MB |
| `BSS-PREVIEW-20260913.html` | The same intranet without the injection, built from the tree on 13 September. Halloween switchable from the toolbar at the bottom |
| `_season-verify-20260913.html` | The build `season-tools/verify.mjs` was run against for the 45-assertion pass |
| `_orphan-base-20260913.html` | An intermediate the preview builder could not clean up, because deletion is refused through the bridge. No value; kept only because nothing is deleted |

## Where this stopped

The last thing asked and not answered: **how the flamingo looks on the actual site, not on a sheet.**
`BSS-PREVIEW-flamingo-20260913.html` is the build made to answer that — open it and reload the sign-in
page until the caption reads "Flamingos — PREVIEW ONLY".

One observation from the single screenshot taken before this was parked, and it is **unverified against
the other surfaces**: on the sign-in card the white background does **not** show, because that card is
already white. The opaque-background finding was measured on the file, and it is true of the file; where
it actually reaches a reader depends on the surface, and the surfaces were not all checked. The item
watermark on a card, and any cream surface, are the cases still unmeasured.

## What was settled, and is not open

Committed on branch `madison-measure-20260913`, and written up in `docs/MADISON-LANDMARKS.md` and
`seasonal-themes/HANDOFF-20260913.md`:

- The set's numbers: 480×240, transparent, 2 px modal stroke, 0.49–1.30% of the ink box, 78.7–92.6% of
  runs within ±1 of the drawing's own modal stroke.
- Seven of the eleven drawings identify a directorate through `LINK_TEAM` in `app.js`; the sign-in
  gallery captions every one of them. The proposal to retire five was wrong and is dead.
- The sign-in caption `app:signin:landmark-lady` reads "Wisconsin", not "Lady Forward".
- The Noun Project's 3.0–3.5% stroke does not transfer to this set. Structure yes, number no.
