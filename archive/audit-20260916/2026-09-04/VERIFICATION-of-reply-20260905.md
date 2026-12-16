# Verification of the reply to the external review

**Reviewed file:** `docs/audit/2026-09-04/REPLY-to-external-review-20260905.md`  
**Verification date:** 5 September 2026  
**Review status:** Read-only verification; the reviewed reply was not changed.

## Verdict

The reply is **not verified as written**. It contains strong and well-supported corrections, but three material factual errors and several overstatements should be corrected before it is relied upon or sent as an authoritative response.

## Material corrections required

### 1. M-14: the 610 figure is the open-disclosure count

Lines 68–82 reverse the evidence. An independent exact-revision probe measured `#/admin/links` as follows:

| Revision | Disclosures closed | Disclosures open |
|---|---:|---:|
| `304b270` | 85 tab stops | 610 tab stops |
| `c9cab4b` | 36 tab stops | 211 tab stops |

`REPORT-batch6-paging.md` records the same result. The external review attributed 610 potential tab stops to all 75 disclosures being open, which was correct. The reply's counter counted controls inside closed `<details>` elements even though they were not keyboard-reachable.

Skills Guide having 14 visible tab stops also does not dispose of M-14's separate concern about parsing, memory, image fetching, DOM size, or navigation performance. Those costs require their own measurements.

### 2. H-10: a pristine `c9cab4b` tree reports five findings

Lines 58–66 say `gates/roundtrip.mjs` reported four findings at both revisions. Fresh `git archive` controls produced:

- `304b270`: 8 of 12 flows round-tripped; 4 findings.
- `c9cab4b`: 7 of 12 flows round-tripped; 5 findings.

The fifth `c9cab4b` finding is the contact-row disclosure drift subsequently repaired by `0c34d60`. The four original event and announcement findings reproduce at both revisions, and the reply's explanation of the event entry-path problem is correct. The count becomes four at `c9cab4b` only if the later gate repair is combined with that application revision, which is not a pristine `c9cab4b` tree.

### 3. The stated live revision was already stale

Lines 12–16 call `c9cab4b` the revision live at the time of the reply. Netlify's deployment record shows:

- `c9cab4b` published 4 September at 22:58 UTC.
- `1ebeaa7` published 5 September at 00:04 UTC.
- `29c2482` published 5 September at 00:32 UTC.
- `eb78487` published 5 September at 02:38 UTC.

The reply itself says the H-07 fix shipped as `1ebeaa7`, so `c9cab4b` was no longer live by the reply's own stated cutoff. It should be described as the comparison revision used when testing began, followed by a separately timestamped final repository and deployment state. Lines 93–95 require the same correction.

## Important qualifications

### C-01: the original finding should be withdrawn, but the reply's explanation needs precision

The central correction is valid: at the audit's `304b270` anchor, list reads convert only in memory, do not delete the legacy list keys, and saves write both the override map and the compatibility copy. The original C-01 rollback finding was therefore wrong as stated and should be withdrawn or substantially rewritten.

However, the training implementation is not entirely deletion-free. On an explicit director save, `dropReqNoteOverrides()` deletes matching `req:<id>:note` properties from the `overrides` map and writes that map back. This is compatible because the same words are stored in `training_plan`, which both relevant builds can read—not because no deletion occurs. Searching only for `kvDel(` misses this property deletion. The reported eleven matches also include the `kvDel` function definition, leaving ten actual call sites.

The reply should state that backward-compatible dual reads **and** dual writes are present; a dual write does not merely “describe” a requested dual read.

### H-08: environment sensitivity is confirmed, but severity reduction is not yet established

The response's 77/0 controls show that the five failures were not caused by the code difference between `304b270` and `c9cab4b`. Fresh controls on this Mac, using Playwright 1.62.1 and Chromium 151, nevertheless returned 72 passed and 5 failed at both revisions—the same five failures reported by the external review.

The supported conclusion is that the gate is environment-sensitive and insufficiently calibrated. It does not prove that the editor fails for a person, but it also does not establish that the finding's severity should be lowered. Headed testing with supported clipboard permissions remains necessary.

### H-03: identify the runs behind every count

Lines 107–114 ask the reviewer to identify the run behind 77, while citing 76, 77, 75, and 62 without identifying all four revisions, environments, and transcripts. The external findings log already ties 77 to the `304b270` tier-2 run. The reply should similarly identify every comparison run.

The ten removed items should also be described as repeated harness findings from one unexercised state, not ten distinct checks.

### M-11 was updated, not superseded

The original 2,447,922-byte and 38,858-line figures are exact for `304b270`. The reply's 2,470,270-byte and 39,181-line figures are exact for `c9cab4b`. This is a dated update, not a supersession of M-11: the maintainability concern remains and the module grew. M-12 and M-13 can be marked resolved after the audit anchor, but M-11 should be separated from them.

## Administrative corrections

- The purpose says six findings, but the reply challenges or requests amendment of eight IDs across six challenge sections.
- If this is intended as an official Badger Supports response, identify the human sender and whether student leadership approved it. “Badger Supports, technical owner” does not establish organizational authority or approval.

## Portions verified

- C-01's original list-read and deletion mechanism was wrong and should be withdrawn or rewritten.
- H-07 was correctly reproduced, corrected in `1ebeaa7`, and deployed.
- M-12 and M-13 were resolved after the audit anchor.
- H-10's explanation of the incorrect event entry path is correct, notwithstanding the inaccurate comparative count.
- H-08 is demonstrably environment-dependent.

## Repository and deployment snapshot used

At the final status check, local `HEAD`, GitHub `main`, and Netlify all resolved to `eb78487d1b547e7e7e4a96eda1158ad28814a858`. Netlify deploy `6a9b808dfc712300081d367e` was published at 02:38 UTC on 5 September 2026.
