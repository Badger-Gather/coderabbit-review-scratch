# H-03 — the four ux3 run identifiers, and the two measured after them

Runtime: Claude Code on Nicholas's Mac, in this repository, overnight run of 5–6 September 2026 (the
Mac's clock read 5 Sep 02:44–02:59 CDT while the gate ran). Pile 4 of
`docs/audit/2026-09-05/HANDOFF-OVERNIGHT-20260905.md`. Decisions: `DECISIONS-overnight.md`, section
"Pile 4". Every figure below sits above the gate's own transcript, pasted whole in §5.

**What was asked.** The reply to the external review (`docs/audit/2026-09-05/REPLY-to-external-review-20260905-v2.md`
§7) undertook not to cite the figures **76, 77, 75 and 62** from `gates/ux3.mjs` without naming the run
that produced each. This file names them: the revision, the copy of the gate, who first measured it and
where, and the transcript of a re-run on one machine at that exact revision.

## 1 · Method

Each revision was unpacked with `git archive` into its own tree under `~/bsi-overnight/20260905/ux3/<rev>/`,
outside the repository, with the repository's `node_modules` symlinked in. The preview was folded from
that tree's own `repo/`, and that tree's own `gates/ux3.mjs` was run against it — so a figure is measured
with the gate as it stood when the figure was first reported, never with today's gate on yesterday's
site. Scripts and logs: `run.sh` / `run.log` (five revisions) and `run2.sh` / `run2.log` (the sixth, plus
the roundtrip gate at HEAD). The runs were made once and are not repeated here; this file reads them.

One environment for all six:

| | |
|---|---|
| machine | Nicholas's Mac, macOS 26.5 (25F71) |
| node | v24.18.0 |
| playwright | 1.62.1 (Chromium 151.0.7922.34, the browser Playwright installed itself) |
| python | 3.9.6, `repo/scripts/fold_preview.py` |
| gate | `gates/ux3.mjs` at each revision — two distinct copies, see the sha column |

`git diff --stat` across the six revisions confirms the gate has exactly two versions in this range:
`a93b476` is byte-identical at `c50f49c`, `304b270` and `1ebeaa7`; `29c2482` rewrote it (50 insertions,
24 deletions) and `3b1c0ae` is byte-identical at `29c2482`, `eb78487` and `de75914`.

## 2 · The runs, named

| figure | revision | gate blob | first measured by, where | cited in | re-run here (run.log) |
|---:|---|---|---|---|---|
| **76** | `c50f49c` (4 Sep 01:01 CDT) | `a93b476` | the external reviewer (Codex), 4 Sep, standalone gate in "an isolated archive of `c50f49c`" on the reviewed workstation — Node 24.18, npm 11.16, Python 3.9.6 by its own record, the same versions as this Mac | `_review_materials_codex_2026-09-04/03-reproduction-and-validation.md` §"Historical local committed HEAD" | **76 findings (0 P0, 37 P1, 39 P2)** — reproduced exactly |
| **77** | `304b270` (4 Sep 11:56 CDT, the review's anchor) | `a93b476` | the external reviewer (Codex), 4 Sep, inside `node ops/audit.mjs` (31 tier-2 checks run in parallel) in "the isolated exact-revision clone" | same file §"Tier-2 deep audit — blocking result"; `08-unresolved-questions.md` Q-18; `09-prioritized-improvement-plan.md` | **77 findings (0 P0, 37 P1, 40 P2)** — reproduced exactly |
| **75** | `1ebeaa7` (4 Sep 18:55 CDT), the parent of `29c2482` | `a93b476` | the cloud Claude Code session named in the trailer of `1ebeaa7`, `29c2482` and `eb78487` (`session_014RLBLEjA1Bu5fj4Y9Ufnt8`), 4 Sep; no transcript of that session is in the repository | `29c2482`'s commit message: "75 findings -> 62, and nothing new appeared"; reply §7 | **75 findings (0 P0, 37 P1, 38 P2)** — reproduced exactly |
| **62** | `29c2482` (4 Sep 19:26 CDT) | `3b1c0ae` | the same cloud session, 4 Sep, on the tree that commit produced | `29c2482`'s message; `HANDOFF-20260905.md` §2 and reply §7, both of which place it at `eb78487` — see §3 | **62 findings (0 P0, 27 P1, 35 P2)** — reproduced exactly, at `29c2482` |
| 58 | `eb78487` (4 Sep 21:37 CDT, live at the date of the reply) | `3b1c0ae` | this run, 5–6 Sep, this Mac | new | **58 findings (0 P0, 23 P1, 35 P2)** |
| 58 | `de75914` (HEAD after pile 3) | `3b1c0ae` | this run, 5–6 Sep, this Mac | new | **58 findings (0 P0, 23 P1, 35 P2)** — transcript byte-identical to `eb78487`'s |

The two reviewer figures reproduce to the line on this machine, which is the reviewer's own workstation
by the versions it recorded. The 75 and 62 were first measured in a cloud sandbox and reproduce to the
line here too, so for `gates/ux3.mjs` the environment did not move the count — unlike `gates/editing.mjs`
in H-08, where it was the whole story.

## 3 · Every step between the figures, read from `diff` of consecutive transcripts

**76 → 77 (`c50f49c` → `304b270`), +1.** One P2 line appears:
`[2.5.8] target under 24px on #/module/links — Find all links at link@309x18`. Nothing else moved.

**77 → 75 (`304b270` → `1ebeaa7`), −2.** Three "page runs long" P2 lines on `#/admin/links` (5884px),
`#/admin/notice` (3902px) and `#/admin/people` (7707px) leave; `#/admin/notice` returns at 3268px, still
over its 2700 cap, so the net is two fewer. `c9cab4b` sits between these revisions and is the commit that
paged the link registry, the roster and the notice ("meets one page of rows and a button saying how many
are left"). `#/events/weekly`'s height moved 4195 → 4244 and stays listed.

**75 → 62 (`1ebeaa7` → `29c2482`), −13.** Ten P1 lines that each said a check did not run — two `[gate]`
lines for `#res-q missing at #/module/resources` and eight `[contract]` lines about `ev-t-*` classes and
`--evT-*` tokens on the four event routes — and three P2 target-size lines on `resources:empty` (the phone
numbers that stop rendering once the nothing-matches state is genuinely reached). That is the "ten checks
that did not run and three on a route the check had been pointed at incorrectly" the reply's §7 describes,
and it is `29c2482`'s own account of itself.

**62 → 58 (`29c2482` → `eb78487`), −4.** Exactly four P1 contrast lines leave:

```
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.4"
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.3"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
```

These are the four items `eb78487`'s own message says it fixed — "a patch release's version number and
the training screen's separator dot can be read again: both were painted in the hairline border colour
at about 1.2 to 1". **So 62 is the figure at `29c2482`, the tree before that fix.** The reply's sentence
"the current figure at `eb78487` is 62 findings" and the `HANDOFF-20260905.md` §2 row that reads the same
carry the pre-fix number; the same handoff row says in its next clause that the four contrast items "were
real and are fixed", which is consistent with 58 and not with 62. Neither number has been adjusted: 62 is
recorded where it was measured, and 58 where it was measured.

**58 → 58 (`eb78487` → `de75914`), 0.** The transcripts are byte-identical. Pile 3's deletion of fifteen
dead declaration blocks inside comments in `intranet.css` changed nothing this gate can see, which is
what pile 3's rule-listing measurement (2,738 rules before and after) predicted.

## 4 · The known false positives, counted rather than carried

The reply and the handoff both say 22 known false positives at the 62 figure: "twelve `rf-arrow` items
built `tabindex="-1" aria-hidden="true"` at `app.js:25535` and `:25540`, and ten on `#/area/*` where the
gate misreads white-on-charcoal." Counted in the transcripts:

```
$ for r in c50f49c 304b270 1ebeaa7 29c2482 eb78487 de75914; do grep -c 'rf-arrow' $r/ux3.txt; grep -c '#/area/' $r/ux3.txt; done
c50f49c  rf-arrow=10  area=10
304b270  rf-arrow=10  area=10
1ebeaa7  rf-arrow=10  area=10
29c2482  rf-arrow=10  area=10
eb78487  rf-arrow=10  area=10
de75914  rf-arrow=10  area=10
```

**Ten `rf-arrow` lines, not twelve, in every one of the six transcripts** — five resource routes
(`#/resources`, `#/resources/c/mental_emotional_health`, `#/resources/s/food`, `resources:filtered`,
`resources:empty`) times the two arrows. The build site is as stated: `app.js:25535` and `:25540` render
both buttons with `tabindex="-1" aria-hidden="true"`, so they are not in the accessibility tree and the
`App#5` icon-only finding is a false positive. The ten `#/area/*` lines are the five directorate pages
times an H1 and a P, each reported at 1.07 : 1, which is the gate reading the charcoal band's text
against the page background rather than the band. **The known false positives therefore number 20, not
22.** No run with twelve `rf-arrow` lines exists among the six; if one surfaces, its transcript names it.

At `eb78487` and HEAD the 23 P1 lines decompose as 10 `rf-arrow` + 10 `#/area/*` + 3 others: two
`[2.4.11] focused control is fully covered on #/module/compliance/payroll` and one `[layout] two siblings
are drawn on top of each other on #/admin/person/blairholl@wisc.edu`. The 35 P2 lines are untouched by
the false-positive accounting.

## 5 · What this file does not claim

- No transcript of the cloud session that first measured 75 and 62 exists in the repository. Their
  identifiers are the commit `29c2482` and its parent, the session trailer those commits carry, and the
  re-runs below. The reviewer's own transcripts sit in the untracked
  `_review_materials_codex_2026-09-04/` folder, cited above by section.
- The gate drove 162 route visits per run (its stderr timing lines) across the routes `gates/ux3.mjs`
  lists and the admin routes it takes from `gates/routes.json`; how the 264 screen measurements the
  handoff cites are counted is the gate's business and is not re-derived here.
- The roundtrip gate at HEAD, run in the same batch, ended
  `8/12 flows round-tripped · 4 findings · 6 flows not yet testable`. The handoff said to expect
  "4/12 findings" and to read the line; the line says four findings across the eight flows that ran, and
  six flows the gate cannot yet drive. Its transcript is `~/bsi-overnight/20260905/ux3/roundtrip-HEAD.txt`.

## 6 · The transcripts, whole

Each block is `<rev>/ux3.txt` as the gate wrote it, under the `run.log` or `run2.log` lines for that
revision (archive time, gate blob sha, fold result, wall time). The last line of each block is the gate's
own total.

### `c50f49c`

```
=== c50f49c === archived 2026-09-05 02:44:18; ux3.mjs sha: a93b476b7aa1f237521baac45596c81cc0c9c611
fold exit 0 · preview bytes 10119676
ux3 exit 0 · 152s · last line: 76 findings (0 P0, 37 P1, 39 P2)
```

```
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [contract] no event type on #/events carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/past carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/past, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/weekly carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/weekly, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/evseed1 carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/evseed1, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.4"
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.3"
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4195px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/links  — 5884px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3902px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/people  — 7707px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

76 findings (0 P0, 37 P1, 39 P2)
```

### `304b270`

```
=== 304b270 === archived 2026-09-05 02:46:51; ux3.mjs sha: a93b476b7aa1f237521baac45596c81cc0c9c611
fold exit 0 · preview bytes 10217538
ux3 exit 0 · 151s · last line: 77 findings (0 P0, 37 P1, 40 P2)
```

```
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [contract] no event type on #/events carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/past carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/past, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/weekly carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/weekly, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/evseed1 carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/evseed1, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.4"
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.3"
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/module/links  — Find all links at link@309x18
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4195px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/links  — 5884px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3902px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/people  — 7707px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

77 findings (0 P0, 37 P1, 40 P2)
```

### `1ebeaa7`

```
=== 1ebeaa7 === archived 2026-09-05 02:49:23; ux3.mjs sha: a93b476b7aa1f237521baac45596c81cc0c9c611
fold exit 0 · preview bytes 10239886
ux3 exit 0 · 151s · last line: 75 findings (0 P0, 37 P1, 38 P2)
```

```
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [contract] no event type on #/events carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/past carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/past, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/weekly carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/weekly, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [contract] no event type on #/events/evseed1 carries an ev-t-* class, so this check did not run  — a selector that matches nothing is a finding, not a pass
P1 [contract] no --evT-* token resolved on #/events/evseed1, so the Roles check did not run  — a check that cannot read its own reference values is not a pass
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.4"
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.3"
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [gate] the Resource Finder search box never rendered, so its nothing-matches state was not driven  — #res-q missing at #/module/resources
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/module/links  — Find all links at link@309x18
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:empty  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:empty  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4244px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3268px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

75 findings (0 P0, 37 P1, 38 P2)
```

### `29c2482`

```
=== 29c2482 === archived 2026-09-05 02:56:52; ux3.mjs sha: 3b1c0ae8a269817ad61576e0f058868c554b09dd
fold exit 0 · preview bytes 10242593
ux3 exit 0 · 72s · last line: 62 findings (0 P0, 27 P1, 35 P2)
```

```
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.4"
P1 [1.4.3] contrast below AA on #/module/changelog  — SPAN 1.22<4.5 "v1.0.3"
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P1 [1.4.3] contrast below AA on #/admin/training  — SPAN 1.31<4.5 "·"
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/module/links  — Find all links at link@309x18
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4244px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3268px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

62 findings (0 P0, 27 P1, 35 P2)
```

### `eb78487`

```
=== eb78487 === archived 2026-09-05 02:51:56; ux3.mjs sha: 3b1c0ae8a269817ad61576e0f058868c554b09dd
fold exit 0 · preview bytes 10241817
ux3 exit 0 · 71s · last line: 58 findings (0 P0, 23 P1, 35 P2)
```

```
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/module/links  — Find all links at link@309x18
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4244px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3268px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

58 findings (0 P0, 23 P1, 35 P2)
```

### `de75914`

```
=== de75914 === archived 2026-09-05 02:53:08; ux3.mjs sha: 3b1c0ae8a269817ad61576e0f058868c554b09dd
fold exit 0 · preview bytes 10243568
ux3 exit 0 · 71s · last line: 58 findings (0 P0, 23 P1, 35 P2)
```

```
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Communications
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Space & Inventory
P1 [layout] two siblings are drawn on top of each other on #/admin/person/blairholl@wisc.edu  — card :: muted over scope-note
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/c/mental_emotional_health  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on #/resources/s/food  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:filtered  — rf-arrow rf-arrow-r
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-l
P1 [App#5] icon-only control with no name on resources:empty  — rf-arrow rf-arrow-r
P1 [1.4.3] contrast below AA on #/area/engagement  — H1 1.07<3 "Engagement"
P1 [1.4.3] contrast below AA on #/area/engagement  — P 1.07<4.5 "Engagement manages the"
P1 [1.4.3] contrast below AA on #/area/programs  — H1 1.07<3 "Programs"
P1 [1.4.3] contrast below AA on #/area/programs  — P 1.07<4.5 "Programs manages Works"
P1 [1.4.3] contrast below AA on #/area/wellness  — H1 1.07<3 "Wellness & Support"
P1 [1.4.3] contrast below AA on #/area/wellness  — P 1.07<4.5 "Wellness & Support ove"
P1 [1.4.3] contrast below AA on #/area/business  — H1 1.07<3 "Business Development"
P1 [1.4.3] contrast below AA on #/area/business  — P 1.07<4.5 "Business Development o"
P1 [1.4.3] contrast below AA on #/area/executive  — H1 1.07<3 "Executive"
P1 [1.4.3] contrast below AA on #/area/executive  — P 1.07<4.5 "The Executive Board se"
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/home  — Open@63x23
P2 [2.5.8] target under 24px on #/module/links  — Find all links at link@309x18
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on #/resources/c/mental_emotional_health  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-442-8815@94x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-258-3160@92x22
P2 [2.5.8] target under 24px on #/resources/s/food  — 608-241-1574@88x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-852-9533@94x22
P2 [2.5.8] target under 24px on resources:filtered  — 608-265-5600@96x22
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/notice  — ?@206x18
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aoife Donnelly@109x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Aubrey Rasmussen@143x23
P2 [2.5.8] target under 24px on #/admin/trainingrecords  — Bellamy Sandoval@132x23
P2 [2.4.2] document title does not name the page on #/resources  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/c/mental_emotional_health  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on #/resources/s/food  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:filtered  — Badger Supports Intranet
P2 [2.4.2] document title does not name the page on resources:empty  — Badger Supports Intranet
P2 [App#9] junk-drawer nav label  — Resources
P2 [NN/g] page runs long with no way through on #/module/legal  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/design-system  — 13728px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/module/changelog  — 10820px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/events/weekly  — 4244px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/module/legal/a11y  — 18677px, cap 6300 (has a filter or jump list)
P2 [NN/g] page runs long with no way through on #/admin/notice  — 3268px, cap 2700 (prose)
P2 [NN/g] page runs long with no way through on #/admin/person/blairholl@wisc.edu  — 3759px, cap 2700 (prose)

58 findings (0 P0, 23 P1, 35 P2)
```

