# Reply to the external review of BSS Intranet Transfer v23

**From:** Badger Supports, technical owner
**Date:** 5 September 2026
**Concerning:** `_review_materials_codex_2026-09-04`, findings log dated 4 September 2026
**Purpose:** to record where the review's evidence did not reproduce, and to ask that six findings
be substantiated or amended. Everything below was driven, and the reproduction is given with each
item so it can be checked rather than taken on trust.

## Method

Two pristine trees were built with `git archive` — one at `c9cab4b`, the revision live at the time
of this reply, and one at `304b270`, the revision the review itself fixes as its anchor. Checks were
run against both, in one environment, so that a finding reported at `304b270` and re-run later has a
control rather than two variables moving at once. Where a check reproduced on neither tree, that is
stated as a property of the runner; where it reproduced on both, as a property of the code.

## 1 · C-01 (Critical) — the stated mechanism is not in the code, on either half

The finding says reads convert the legacy whole-list keys and **delete the old keys**, and that
"reverted code does not understand the new representation".

**The list half writes the legacy key rather than deleting it.** `netlify/actions/content.mjs:411`
defines `writeCompatCopy()`, whose header reads: "THE COMPATIBILITY COPY — the same list, in the
shape a build published before 3 September 2026 reads, **written beside the map on every save**."
Line 418 is `kvSet(LIST_WHOLE_KEY[kind], out)`. The read path at line 380 converts in memory and
writes nothing. All eleven `kvDel(` call sites in `netlify/` are photo removal, announcement
deletion, shoutout deletion, remembered-token rotation, `ovimg:`, `evimg:` and resource-version
pruning; none touches a legacy list key.

**The training half is a pure fold, and its header names the delete as a defect already removed.**
`netlify/actions/training.mjs` contains **zero** `kvDel(` calls and is byte-identical at `304b270`
and `c9cab4b` (md5 `329b0452aebd810d6e9a636653064c59`). Its header at line 391: "REBUILT 4 September
2026, because the first fix COPIED the override into the plan and then DELETED the key, on an
ordinary member's read. Both halves of that broke the shared contract: a migration may not delete
what it migrated from (backing the release out then leaves a bucket nothing can put back) …
**SO IT IS A FOLD, NOT A MIGRATION. Nothing is written and nothing is removed here.**"

**Migration `013` is `013_alias_acceptance`,** which is not a list conversion.

We accept the general caution — preserve the on-publish snapshot, and do not assume a revert is
data-safe as a rule. We ask that the specific claim be withdrawn or evidenced, because the review's
own recommendation ("add backward-compatible dual reads") describes a backward-compatible dual
**write** that is already deployed, and the README's decision sequence rests on it.

## 2 · H-08 (High) — the five failures belong to the runner, not the revision

`gates/editing.mjs` was driven twice in one environment: **77 passed, 0 failed at `c9cab4b`**, and
**77 passed, 0 failed at `304b270`** — the review's own revision. The review's 72 passed plus 5
failed totals the same 77 cases, so the same corpus ran. The five reported failures are copy/paste
round-trip, cut, undo, rich formatting and stored rich override: clipboard and `execCommand`
semantics that differ between headless builds.

The review's own hedge anticipated this. We ask that the severity be revised accordingly. We do not
claim the editor is proven for a person: neither run used a headed browser with clipboard
permissions, so that remains open on both sides.

## 3 · H-10 (High) — confirmed, with the cause corrected

The gate drift is real and reproduces: `gates/roundtrip.mjs` reports 4 findings at both revisions.
The stated cause is not. The review reads as though the "Use The Full Form" control was renamed to
"Back To The Guided Steps". Both controls exist, on different entry paths. `repo/index.html:379` and
`repo/assets/js/ui/components.js:988` still build "Use The Full Form";
`repo/assets/js/pages/events.js:2655` builds "Back To The Guided Steps" on the path that opens the
full form directly (`events.js:1549`, `if (o.full) openFullForm(...)`). The gate assumes the wizard
entry path and lands on the other one.

## 4 · M-14 (Medium) — the ranking is inverted, and the 610 figure is misattributed

Tab stops were counted with one probe on both trees, signed in, every disclosure closed:

| Screen | `304b270` | `c9cab4b` | DOM nodes at `c9cab4b` |
|---|---|---|---|
| `#/admin/links` | 610 | 211 | 831 (was 2,328) |
| `#/admin/people` | 211 | 116 | 1,229 |
| `#/admin/notice` | 113 | 80 | 770 (was 1,008) |
| `#/admin/contacts` | 155 | 22 | 140 (was 740) |
| `#/module/skills-guide` | 14 | 14 | 3,426 (unchanged) |

**Skills Guide, the screen the finding leads with at 3,426 nodes, is fourteen tab stops** — the
cheapest screen in the set for a keyboard user, on both revisions. **The 610 figure is attributed in
the finding to "all 75 Link disclosures open"; measured, 610 is the closed-state cost.**

## 5 · M-11, M-12, M-13 (Medium) — superseded by the revision that followed the anchor

- **M-11:** `repo/assets/js/app.js` is 2,470,270 bytes and 39,181 lines, not 2,447,922 and 38,858.
- **M-12:** `app.js:32244` `ADMIN_CARD_WIZARD` holds both `training` and `yearsetup`, and the
  handler at line 32229 routes by the declared pane id read from that manifest — the finding's own
  recommended correction, already shipped.
- **M-13:** one `robinalva@wisc.edu` object key remains; the only other occurrence is a comment. The
  impact the finding names is real and now resolved — `gates/ux3.mjs:139` signs in as that address.

We note the review recorded the project state changing during its own work. The anchor `304b270`
was one commit behind local work when the review closed, and is three behind at the date of this
reply.

## 6 · H-07 (High) — accepted, and the cause located

Reproduced exactly: `ops/suite_taxonomy.mjs` returns 10 passed, 1 failed, "team `training`, spill
false". The mechanism is narrower than "derive the team before the SPILL flag":
`netlify/actions/events.mjs:835` carried a comment stating "`e.team` is set on the line above by
deriveTeam()", while `e.spill = normaliseSpill(…, e.team)` sat at line 837 and
`e.team = deriveTeam({…})` at line 844 — nine lines below. The browser Mock has always had the
correct order. Moving the one statement returns the suite to 11 passed, 0 failed. Shipped as
`1ebeaa7`.

## 7 · H-03 (High) — the count needs a run identifier

The scan has returned 76, 77, 75 and 62 across four runs. Thirteen of the most recent reduction were
checks that did not run (ten) and findings on a route the check had been pointed at incorrectly
(three) — `gates/ux3.mjs` at `c9cab4b` line 187 queried
`.rs-chip[data-crit="Confidental"]`, a misspelling of Confidential, so that selector never matched.
The substance of H-03 stands: automated scanning is not a manual conformance review. We ask that the
figure 77 not be cited without naming the run that produced it.

## What we are not disputing

C-02, H-01, H-02, H-04, H-05, H-06, H-09, M-01 through M-10 and L-01, L-02 were either confirmed by
reproduction or are governance matters outside code, and are being taken up under the owners the
review names. H-06 we found wider than stated: `checkRate({ action, username })` receives no client
address at all, so the unauthenticated bucket is one global counter, not one per network.
