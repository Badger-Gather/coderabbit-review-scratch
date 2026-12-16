# Batch 3 + lanes 4/5a/5b/6 + the review fixes — 4 September 2026

**One command, from anywhere:**

    bash "docs/audit/2026-09-04/batch3plus/apply.sh"

It refuses unless you are on `main`, level with `origin/main`, at `4b25af8` — then applies 54 commits,
regenerates `MAP.md`, commits this record, and pushes. A paid build.

## What is in it

54 commits on `4b25af8` (the phishing port), in one series:

| Where it came from | Commits | What it gives |
|---|---|---|
| Batch 3 — hardening | 18 | duplicates on a double-click, a sign-in flood ceiling, a request-body limit, cross-site refusal, exports logged, hours and PSG slot off every member's page load, a merged account past the notice, merge leftovers swept, the year flipping at Chicago midnight, quiz text plain, the block helper's two holes, the Links sink, two hidden signposts deleted, content-policy reports landing in the log, the accessibility gate off the tour overlay, the smoke suite off the rate limit, one shoutout-name cap, readable step ribbons |
| Lane 4 — the rig | 9 | a suite calling all 113 actions × every tier (1,140 assertions), stale fixtures repointed, a killed calibration repairing the tree, the dead rules gate revived, a production-shaped taxonomy under test, four screen widths |
| Lane 5a — wizards | 9 | eight admin jobs as step-by-steps with "Use the full form" keeping every answer, and a draft that survives a reload |
| Lane 5b — dialogs, undo, bulk | 6 | three real dialogs the keyboard cannot escape, Hide with Undo, tick-several-and-act, the last "Loading…", a plain-English gloss, Ctrl-K |
| Lane 6 — the seam, backup | 6 | your ruling built: the file wins, the editor writes only differences; the whole site downloadable with a dry-run restore; dead colour tokens gone |
| Review fixes | 6 | the two blocking defects an independent agent found, plus four smaller ones |

## Read in this order

| File | What it holds |
|---|---|
| `REVIEW-adversarial.md` | An independent agent re-drove the riskiest claims on the merged tree: 2 blocking defects, 6 others |
| `REPORT-reviewfix.md` | The six commits answering all eight |
| `VERIFY-closeout.md` | A second independent agent re-drove all eight — 8 of 8 closed — plus a 264-load walk, 0 console errors, 0 regressions |
| `REPORT-batch3.md` | The 18 hardening items |
| `REPORT-lane4-rig.md` · `REPORT-lane5a-wizards.md` · `REPORT-lane5b-dialogs-undo-bulk.md` · `REPORT-lane6-seam-backup.md` | One per lane |
| `BRIEF-*.md` | What each implementer was told — for auditing what they were and were not asked to do |
| `check-final.txt` | `node ops/check.mjs` on the rebased tree: 40 checks and suites green, 0 FAIL |
| `check-pristine-prerebase.txt` | The same, run on an independent extraction before the rebase onto your phishing commit |

## Two things this pass found that were already live

The Contacts pane refused **every** Save — a shipped row has no `need` value and the browser demanded one
the server does not, the same shape as the Links `mailto:` defect. And seven addresses in the route manifest
painted "Page Not Found" while the walk reported clean. Both fixed, and the walk now fails on a Not Found
page instead of counting it as a working screen.

## Still yours

The largest number of people who ever sign in at once — the new per-network ceiling is 60 a minute, which
fits a room of forty and does not fit eighty. And the last step of the hidden-panes item is a write to the
live database that the code no longer needs.
