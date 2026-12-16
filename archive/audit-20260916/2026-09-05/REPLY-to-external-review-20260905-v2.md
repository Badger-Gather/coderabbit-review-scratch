# Reply to the external review of BSS Intranet Transfer v23

**From:** Nicholas Sinn, Board Alumni Advisor (technical), Badger Supports
**Date:** 5 September 2026
**Concerning:** `_review_materials_codex_2026-09-04`, findings log dated 4 September 2026
**Scope of this reply:** a technical response on the code findings only. It is not a Board position,
and the governance findings (C-02, H-01, H-02, M-03, M-04, M-05, M-06) are with the owners the
review names, not with me.

**This supersedes the draft dated 5 September 2026 at
`docs/audit/2026-09-04/REPLY-to-external-review-20260905.md`, which was never sent.** That draft was
verified internally before sending, three of its claims did not survive, and this version corrects
them. What changed is listed in the last section rather than left for the reader to find.

**Purpose:** to record where the review's evidence did not reproduce, to withdraw two of my own
earlier counters, and to ask that **eight findings** — C-01, H-03, H-08, H-10, M-11, M-12, M-13,
M-14 — be substantiated or amended across the six sections below. Everything here was driven, and
the reproduction is given with each item so it can be checked rather than taken on trust.

## Method, and the revisions

Two pristine trees were built with `git archive` — one at `304b270`, the revision the review fixes
as its anchor, and one at `c9cab4b`, **the comparison revision used when this testing began.**
`c9cab4b` was not live when this reply was written and should not be read as though it were: three
further commits shipped the same evening.

| commit | pushed to `main` (UTC) | what it was |
|---|---|---|
| `304b270` | 4 Sep 17:01 | the review's anchor |
| `c9cab4b` | 4 Sep 22:57 | the comparison revision below |
| `1ebeaa7` | 5 Sep 00:04 | the H-07 fix |
| `29c2482` | 5 Sep 00:32 | four repaired checks |
| `eb78487` | 5 Sep 02:38 | **live at the date of this reply** |

Checks were run against both trees in one environment, so that a finding reported at `304b270` and
re-run later has a control rather than two variables moving at once. That environment is stated
where its result is disputed, because in one case it turned out to be the whole story.

## 1 · C-01 (Critical) — the stated mechanism is not in the code, but the code is not deletion-free

The finding says reads convert the legacy whole-list keys and **delete the old keys**, and that
"reverted code does not understand the new representation".

**The list half writes the legacy key rather than deleting it.** `netlify/actions/content.mjs:411`
defines `writeCompatCopy()`, whose header reads: "THE COMPATIBILITY COPY — the same list, in the
shape a build published before 3 September 2026 reads, **written beside the map on every save**."
Line 418 is `kvSet(LIST_WHOLE_KEY[kind], out)`. The read path at line 380 converts in memory and
writes nothing. `grep -rn 'kvDel(' netlify/` returns eleven lines, one of which is the definition at
`netlify/lib/store.mjs:30`; the **ten** call sites are photo removal (two), announcement and
shoutout deletion, `ovimg:`, resource-version pruning (two), event deletion, `evimg:` and
remembered-token rotation. None touches a legacy list key.

**The training half is a fold on the read path and not a migration.** `netlify/actions/training.mjs`
contains zero `kvDel(` calls and is byte-identical at `304b270` and `c9cab4b` (md5
`329b0452aebd810d6e9a636653064c59`). Its header at line 391 — scoped to the read path — says: "SO IT
IS A FOLD, NOT A MIGRATION. Nothing is written and nothing is removed here."

**We correct our own earlier draft on the next point, because it overstated this.** The file is not
deletion-free. On an explicit director save, `dropReqNoteOverrides()` at `training.mjs:557` deletes
matching `req:<id>:note` properties from the `overrides` map and writes that map back; it is called
at line 1030. That is a property delete rather than a `kvDel(`, which is why a search for `kvDel(`
does not surface it. It is backward-compatible because the same words are stored in `training_plan`,
which both relevant builds read — not because nothing is removed.

**What we ask.** The specific rollback claim is not supported by the code at the anchor, because the
compatibility copy is written on every save. We ask that it be withdrawn or evidenced. We accept the
general caution in full — preserve the on-publish snapshot, and do not assume a revert is data-safe
as a rule. We note that the review's own recommendation, "add backward-compatible dual reads",
describes a dual **write** that is already deployed alongside the dual read.

## 2 · H-08 (High) — the gate is environment-dependent, and we withdraw the severity ask

`gates/editing.mjs` returned **77 passed, 0 failed at `c9cab4b` and 77 passed, 0 failed at
`304b270`**, in one environment. The review's 72 passed plus 5 failed totals the same 77 cases, so
the same corpus ran. Driven again on 5 September on a second machine — Linux `arm64`, Playwright
1.62.1, Chromium 151.0.7922.34, and once more with Playwright's own default binary — the result was
77/0 in all three runs, and four of the five cases the review reports failing appear by name in the
passing output: copy-and-paste round-trip, cut, undo, and rich formatting.

**An internal verification of this reply, run separately, returned 72 passed and 5 failed at both
revisions** on the same Playwright and Chromium version numbers.

So four measurements now exist across three environments and split two to two. **We therefore
withdraw the request to revise H-08's severity: our 77/0 does not support it.** What the split does
establish is that `gates/editing.mjs` is sensitive to something none of us has named, which makes it
an unreliable basis for a severity claim in either direction. We ask instead that H-08 be recorded
as environment-dependent pending a headed run with clipboard permissions, which neither side has
performed. We do not claim the editor is proven for a person.

## 3 · H-10 (High) — confirmed, with the count corrected and the cause corrected

**The count first, because our draft had it wrong.** `gates/roundtrip.mjs` on pristine trees reports
**8 of 12 flows round-tripped and 4 findings at `304b270`**, and **7 of 12 and 5 findings at
`c9cab4b`**. The fifth is `editing a contact row — no .ct-need field in #ct-rows`, the contact-row
disclosure drift repaired afterwards by `0c34d60`. Our earlier "4 findings at both revisions"
combined that later gate repair with the earlier application revision, which is not a pristine tree.

**The stated cause is still not right.** The review reads as though the "Use the Full Form" control
was renamed to "Back To The Guided Steps". Both controls exist, on different entry paths.
`repo/index.html:379` builds "Use the Full Form" and `repo/assets/js/ui/components.js:988` builds
"Use The Full Form" — the two places differ in the capitalisation of one word.
`repo/assets/js/pages/events.js:2655` builds "Back To The Guided Steps" on the path that opens the
full form directly, taken at `events.js:1551`, `if (o.full) { openFullForm(WIZ.st); return; }`. A
second "Use The Full Form" is built at `events.js:1605`. The gate assumes the wizard entry path and
lands on the other one; the drift is real and the four event and announcement findings reproduce at
both revisions.

## 4 · M-14 (Medium) — we withdraw this counter entirely; the review's attribution was correct

**Our draft asserted that 610 was the closed-state cost. It is the open-state cost, and the review
had it right.** A probe following `gates/render.mjs`'s idioms — resolved chromium, the folded
preview over `file://`, its sign-in, its walkthrough dismissal, 1280px — counted tab stops as the
browser produces them, three ways: as the screen paints, with the closed-`<details>` exclusion
lifted, and with every disclosure actually forced open. The second and third agree.

| screen | `304b270` as painted | `304b270` disclosures open | `c9cab4b` as painted | `c9cab4b` open | nodes `304b270` → `c9cab4b` |
|---|---|---|---|---|---|
| `#/admin/links` | 85 | **610** | 36 | **211** | 2,328 → 831 |
| `#/admin/people` | 211 | 211 | 116 | 116 | 1,211 → 1,229 |
| `#/admin/notice` | 63 | 153 | 48 | 104 | 1,008 → 770 |
| `#/admin/contacts` | 22 | 153 | 22 | 22 | 740 → 140 |
| `#/module/skills-guide` | 14 | 14 | 14 | 14 | 3,426 unchanged |

These reproduce our own `MEASURE-batch6.md` of 4 September on all ten figures, which had already
recorded the same thing in words. The draft's table was mislabelled and two of its rows matched no
measurement at all. **M-14's focus-stop evidence stands as the review gave it.**

One observation survives, offered as an addition rather than a challenge: **Skills Guide, the screen
the finding leads with at 3,426 nodes, is fourteen tab stops on both revisions under both counting
rules** — the cheapest screen in the set for a keyboard user. We also accept that this says nothing
about M-14's separate concerns — parsing, memory, image fetching, DOM size and navigation
performance — which we have not measured and do not dispute.

## 5 · M-11 stands; M-12 and M-13 were resolved after the anchor

We asked for these three together, which was the error. They are not the same kind of item.

- **M-11 stands, updated.** `repo/assets/js/app.js` is 2,447,922 bytes and 38,858 lines at
  `304b270` — the review's figures are exact for the review's own anchor — and 2,470,270 bytes and
  39,181 lines at `c9cab4b`. The module grew 22,348 bytes between the two. That strengthens the
  maintainability concern rather than superseding it, and we withdraw the suggestion that it was
  superseded.
- **M-12 resolved after the anchor.** `app.js:32244` `ADMIN_CARD_WIZARD` holds both `training` and
  `yearsetup`, and the handler at line 32229 routes by the declared pane id read from that manifest
  — the finding's own recommended correction.
- **M-13 resolved after the anchor.** One `robinalva@wisc.edu` object key remains; the only other
  occurrence is a comment. `gates/ux3.mjs:139` signs in as that address.

## 6 · H-07 (High) — accepted, and the cause located

Reproduced exactly: `ops/suite_taxonomy.mjs` returns 10 passed, 1 failed, "team `training`, spill
false". The mechanism is narrower than "derive the team before the SPILL flag":
`netlify/actions/events.mjs:835` carried a comment stating "`e.team` is set on the line above by
deriveTeam()", while `e.spill = normaliseSpill(…, e.team)` sat at line 837 and
`e.team = deriveTeam({…})` at line 844 — nine lines below. The browser Mock has always had the
correct order. Moving the one statement returns the suite to 11 passed, 0 failed. Shipped as
`1ebeaa7` and deployed at 00:04 UTC on 5 September.

Counted before ranking: the defect reproduced on every run and had reached **zero of 26 production
rows**, so no backfill is owed.

## 7 · H-03 (High) — every count needs a run identifier, ours included

`gates/ux3.mjs` has returned 76, 77, 75 and 62 across four runs. Thirteen of the most recent
reduction were checks that did not run (ten) and findings on a route the check had been pointed at
incorrectly (three) — at `c9cab4b`, `gates/ux3.mjs:187` queried
`.rs-chip[data-crit="Confidental"]`, a misspelling of Confidential, so that selector never matched.
The ten are better described as repeated harness findings from one unexercised state than as ten
distinct checks, and we correct our draft on that point.

The substance of H-03 stands: automated scanning is not a manual conformance review. **The ask is
mutual and we accept our half of it.** We ask that the figure 77 not be cited without naming the run
that produced it, and we undertake the same for 76, 75 and 62.

*Added in the overnight run of 5–6 September 2026, replacing two sentences that said the identifiers
were not yet published and placed 62 at `eb78487`.* The four runs are named in
`docs/audit/2026-09-06/H-03-run-identifiers.md`, each with its full transcript, after every revision
was re-driven on one machine (macOS 26.5, Node 24.18.0, Playwright 1.62.1, Chromium 151.0.7922.34)
from a `git archive` tree using that revision's own copy of the gate. **76 is `c50f49c`**, the review's
standalone run, reproduced to the line. **77 is `304b270`**, the review's tier-2 run at its anchor,
reproduced to the line. **75 is `1ebeaa7`** and **62 is `29c2482`**, both first measured in the cloud
session named in those commits' trailers and both reproduced to the line here. Two corrections follow
from the transcripts. The figure this section gave as current at `eb78487` was one commit early: 62 is
the count at `29c2482`, and `eb78487` — whose own message says it fixed the changelog version number and
the training screen's separator dot — measures **58 findings (0 P0, 23 P1, 35 P2)**; the four lines that
left are exactly those contrast items. And the known false positives number **20, not 22**: every
transcript from `c50f49c` onward carries ten `rf-arrow` items, built `tabindex="-1" aria-hidden="true"`
at `app.js:25535` and `:25540` on five resource routes, not twelve, beside the ten `#/area/*` items where
the gate misreads white-on-charcoal. The gate at the revision after this reply, `de75914`, returns the
same 58 lines.

## What we are not disputing

C-02, H-01, H-02, H-04, H-05, H-06, H-09, M-01 through M-10 and L-01, L-02 were either confirmed by
reproduction or are governance matters outside code, and are being taken up under the owners the
review names. H-06 we found **wider** than stated: `checkRate({ action, username })` receives no
client address at all, so the unauthenticated bucket is one global counter, not one per network.

## What changed from the draft of 5 September

| | draft | this reply |
|---|---|---|
| M-14 | 610 called the closed-disclosure cost; the review's ranking called inverted | withdrawn; 610 is the open cost, 85 is the closed one, the review was right |
| H-10 | 4 findings at both revisions | 4 at `304b270`, **5** at pristine `c9cab4b` |
| H-08 | severity revision requested | request withdrawn; four measurements split two-two |
| C-01 | training half described as removing nothing | `dropReqNoteOverrides()` disclosed; dual read **and** dual write |
| M-11 | grouped with M-12/M-13 as superseded | stands, updated; the module grew |
| Live revision | `c9cab4b` called live | `eb78487` is live; `c9cab4b` is the comparison revision |
| Counts | "eleven call sites"; "six findings" | ten call sites; eight IDs across six sections |
| Sender | "Badger Supports, technical owner" | named, with the technical scope stated |
