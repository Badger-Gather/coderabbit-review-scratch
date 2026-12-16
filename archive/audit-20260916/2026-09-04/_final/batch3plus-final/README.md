# Batch 3 + lanes + the fixes for your preflight review — re-cut, 4 September 2026

**One command:**

    bash "docs/audit/2026-09-04/batch3plus-v2/apply.sh"

It refuses unless `origin/main` is still `4b25af8`; saves your 56 held commits on a dated branch so
nothing is lost; resets `main` to origin; applies **92 commits**; records the batch; regenerates `MAP.md`.
**It stops before the push**, because your own verdict says to take a restore point on the live site first.

## You were right to hold it

Your review found 20 defects that survived adversarial verification, and the decisive one — a push with no
cheap undo — was correct. All 20 are fixed. Two of them were mine in a way worth naming: the 1 MB body
ceiling and the whole-site restore were built by two lanes that never read each other's work, and each
lane's own suite passed. **That is now a shared contract file (`CONTRACT.md`) that every lane reads before it
writes code**, with the limits, and ten rules including "no migration deletes what it migrated from" and "no
migration runs on a member's read".

It caught the next one immediately: integrating these fixes, three suites went red because one lane removed
an import as its last caller went while another added ten calls to it — git merged both cleanly.
`COLLISION-REPORT.md` has the diagnosis, and the rule it produced: **`node --check` proves syntax, not
resolution.**

## What changed since the version you held

| Your finding | What it is now |
|---|---|
| Decisive — the push cannot be undone | No migration deletes what it converted, and none runs on a member's read. Proved by doing it: apply, edit as a director, revert the reading code, confirm every edit is still there |
| 1, 2, 8, 13 — the restore can never accept a real backup, and is not atomic | The backup travels in parts, the restore is resumable and takes its own restore point before the first write, and both are proved on a database seeded to a realistic size — the near-empty database was the reason the old suite passed |
| 9, 14 — the backup carries remember-me tokens; a restore does not end sessions | Neither now |
| 5, 6, 7 — Remove is a no-op; a short Contacts save hides everything; order is not stored | Remove hides and stays hidden; a save that names nothing is refused with what it would have hidden; order is a field in the map |
| 3 — the bulk checkbox breaks the Training grid | The checkbox is a column of the row; measured at 390, 768, 1024, 1280 |
| 10, 11, 15, 18 — the draft dies before the write; the Undo button never leaves | The draft outlives a refused write; the button leaves the DOM; a truncated draft says so |
| 12 — Bulk Deactivate suspends the actor | It excludes the actor and stops rather than continuing |
| 4 — a crashed gate reports green | Fixed and calibrated by crashing every check in the registry in turn, not just the one named |
| 16, 17, 19 — copy key, blank subtitle, log injection | All three |

## Also in this cut, because you asked while it was building

**Icons no longer drop to their own line** — `.ic` had no `display`, so the global `svg{display:block}` put
every icon in a sentence or a link on a line of its own; four selectors had been patched, everywhere else
was still broken. Seven in normal flow before, none now, and the gap is on the correct side of a leading
and a trailing icon.

**The Wednesday 5:00 Group names Tatiana Mamalakis as Lead and Nora McCormick as Contact.** A tie on the
top role returned nothing at all; a director's manual setting never saved; and setting one group's lead
cleared the names on every other group — that last one was found while fixing the first two. The tie-break
is highest role, then surname: it gives your answer, and it is my inference from your one example, so say
the word if you want a different one.

**Text stopping short of its container is measured, not guessed, and the choice is yours.** `p` is capped
at 62 characters while `.page` is 1120px, so Terms leaves 442px of dead space — 41% of the card. Both ways
to fix it are rendered side by side in `WIDTH-PREVIEW.html` with the real page and the measured line length
under each. Nothing was applied: it is a design ruling. The five worst screens are in `REPORT-visual-v2.md`.

**26 more visual defects were found by looking at every screen** (81 addresses × 4 widths × 2 principals,
694 screenshots) and none of them are fixed here — `REPORT-visual-v3.md` ranks them. The top three: three
red count badges floating over the hero on two directorate pages; 11 of 12 Resource cards silently cutting
their tags away; and 67 of 81 addresses carrying text below the site's own 14px floor, including the
crisis-line phone numbers.


## Your uncommitted work is in this series now — nothing is lost by applying it

You stopped the previous script because `git reset --hard` would have destroyed 859 uncommitted lines that
a branch does not cover. You were right, and the script is rewritten: it now **refuses** on a dirty tree, on
a recent write by another session, and off `4b25af8`, and it **does not push** — its header and its body
finally say the same thing. Run it and watch it refuse; that is the proof.

Then the work itself was compared line by line (`COMPARISON-his-uncommitted-vs-series.md`). Most of it is the
same fix the series already carries — your session and my lane produced the same design independently, down
to "record the order only when it differs from the natural one". **Five things were yours alone, and all five
are now ported** (`PORT-REPORT.md`):

- **A live divergence between the two halves of the site.** The Mock used bare object literals where the
  server uses a Set, so a link or contact whose id is an ordinary JavaScript name — `toString`, `valueOf`,
  `hasOwnProperty` — was stored and served by the server and silently left off the page by the browser.
  Measured across 600,000 compared cases: **489,298 disagreed before, 0 after.**
- `noteFromPage()`, and clearing a requirement's reason making it stay cleared.
- A row a commit adds at the *top* of a registry now reads at the top, rather than being buried under
  seventy-five rows on any site whose director has ever pressed Move Up — your placement, which is better
  than mine. Combined with the series' hidden-row behaviour, which is better than yours; both are asserted
  in one test.
- Your nine assertions, kept alongside the series' own.

## Verified

Applied with `git am` onto an independent extraction of `4b25af8`: all 92 clean, the resulting tree
identical blob-for-blob to the built one, a fold and a build leave nothing changed, and `node ops/check.mjs`
there ends `everything passed` — **43 checks and suites, 0 failures** (`check-pristine-92.txt`). My first
attempt at that verification silently proved nothing, because the base failed to build and the check ran on
the old tree; `check-before-collision-fix.txt` is the run that caught the import collision.
