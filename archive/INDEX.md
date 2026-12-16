# ARCHIVE — what was removed, and where it is

**This folder is the map to what was removed.** Until 13 September 2026 it held no files; since then it also keeps dated folders of what was retired on purpose — see *Files kept here, not only in git*, below.

Everything named below was removed from the working tree on 18 August 2026 and is in git history at
**`38ee886`**, the last commit before the cleanup. Recover any of it with:

```bash
git show 38ee886:<path>                    # read one file
git checkout 38ee886 -- <path>             # bring one back
git log --diff-filter=D --name-only 38ee886..HEAD   # everything that went, in one list
```

**A file named here is history.** It may be read for evidence — a number, a decision, a rejected
option — but it may not be cited as a current rule. Where it and the live code disagree, the code is
the fact.

## Why an index and not the files

This package has archived by moving before: `_archive-20260814/` held fourteen retired documents and
its own index. That worked, and it still cost 20 tracked files and 800 KB to say "this is not
current". Git already stores every one of those bytes, addressably, forever. A folder of files
nobody may cite is a second copy of the repository's own history, kept in the place people look for
current material.

## Archived 6 October 2026 — finished transfer bundles from `_xfer/` (AM11-13)

`archive/session-20261006-xfer-retired/` — 21 items, 54 files, about 84 MB, moved (never deleted) from `_xfer/` by the
overnight run's reversible-archiving step. **None of it is named** by QUEUE.md, README.md, CLAUDE.md, docs/,
skill-observations/, tools/, ops/, gates/, repo/, netlify/, the run's own records or the outer folder's CLAUDE.md and
FOLDER-MAP.md (checked by `_xfer/overnight-20261004/am11-13/inventory.py`, by name and by any commit hash in a name).
What went: the 16 September session's commit-message drafts, push and patch scripts, `patches2/` and its tarballs,
`p2.tgz`, `audit-20260916-reports.tgz` and `audit-ro/`; the 3 October session's `p-newsletters.tgz`, `quiz-src.tgz`,
`q-0da4b83.patch`, `nl-check/`, `newsletters-commit.sh`, `wtb-polish.md` and `QUEUE.before-wtb18.md` (git history holds
that queue too); `HEAD-at-tar.txt`. The folder's `MANIFEST.tsv` gives every file's original path, new path, size and
sha256 before and after the move (0 mismatches); its README says how to move any of it back. `archive/session-*/` is in
`.gitignore`, so none of it can enter a commit or a build.

**Kept on purpose, and why:** `_xfer/audit-20260916/` and `_xfer/sweep-20261005/` (the queue cites both as sources);
`compass-baseline-5777e1e.tgz` and `compass-staged-8c1c0a0/` (BC-01's baseline and staging evidence); `nl/`,
`newsletters-writeback.tgz` and `patches/` (named by the outer CLAUDE.md, the queue or the docs); `goals-preview-20261002/`
(the goals port plan); "Connect round" (his handoff of 3 Oct, holding the live wording from before the rename — recovery
material); "Newsletter setup" (his handoff, holding the feeder's key file — sensitive, and his to retire); the run's own
`overnight-20261004/` and its brief's backup; `GOALS-PREVIEW-20261002.html` and `shots-goals-20261002/` (README.md and
the goals port plan cite them); `Target_Receipts_Annotated_for_PG_Rebate.pdf` (not intranet material — left where it is,
as the amendment says); `.codex/` and `AGENTS.md` (another session's).

## Archived 16 September 2026 — the admin-panels and resource-tracker session

`archive/session-20260916-admin-round/` — 128 MB in three folders, all of it script output and
none of it source. Six preview pages from the September rounds (42 MB), two failed-build
leftovers the bridge could not delete (16 MB), and the session's own scratch: two transfer
tarballs, the commit message that became `b496af0`, and the push script that ran it.

**The second, third and fourth commits from that session landed** as `d34cdb5`, `24b2e9b` and
`af97c9f` — their messages and push scripts are still in `_xfer/`, and nothing there is needed
any more.

**It is kept rather than deleted** on his standing rule, and because opening an old preview beats
rebuilding one. Its own `README.md` says how each part is remade. Nothing here is citable as a
rule; the commit is the fact.

## Archived 16 September 2026 — the starter kit

`archive/starter-kit-20260916/` — 31 files: one config schema, three config files, four scripts,
five documents and two skills with their references.

**Why it is here.** It is an extraction that was still in progress when the tree was pushed on
16 September 2026 — Nicholas's instruction that day, "ignore the starter kit, archive it". Nothing
in the shipped site, the backend or any check reads it, so moving it changed no behaviour; what it
changed is that the root of the tree no longer advertises a way in that is not finished yet.

**What it was for.** Turning this system into a different organisation's intranet from one config
file. `org.config.json` carries the values the code still hard-codes, including the academic-year
boundary that `netlify/lib/store.mjs` names in its own comment.

**To resume it,** move the folder back to `starter-kit/` at the root and re-run
`python3 tools/make_map.py --html`; nothing else points at it.

`archive/starter-kit-fixtures-20260916/` is its test fixtures and was already here.

## What went

| Removed | Count | Why | Where it lives now |
|---|---:|---|---|
| `ops/_probe_*.mjs`, `gates/_probe_*.mjs`, `_shot_*` | 114 | one-off drives of finished rounds; 24 sampled, none ran clean — `docs/CHECKS.md` has the measurement | git |
| `ops/_rev/`, `gates/_timing/` | 29 | a one-session review sweep and a timing harness, neither invoked | git |
| `gates/verify_v8.mjs` + 5 low-value gates + their calibrations | 9 | crashes, duplicates `integrity`, or checks style rather than breakage | git |
| `ops/sdd/*.yml` + `tools/sdd_brief.py` + `tools/sdd_check.py` | 116 | the orchestrated-build brief/report ledger. The build style it served was replaced by "small, complete, published" | git; the evidence images stay in `ops/sdd/evidence/` |
| `_archive-20260814/`, `docs/history/`, `REBUILD/`, `home-training-rebuild/`, `8.11 Build Session/` | 106 | superseded documents and finished-project design reports | git |
| `shots-notice/`, `shots-p2/`, `shots-adminfix/`, `shots-alldone/` | 33 | round screenshots; `ops/sdd/evidence/` keeps the ones that prove a shipped fix | git |
| the lock cluster — `BUILD-LOCK.md`, `tools/{lock,cal_lock,session_guard,skill_guard,state_header}.py`, `.claude/commands/{lock,phase,status}.md`, two hooks | 12 | none of it ran. Its wiring lived in an untracked script and a gitignored settings file, and the session header it produced had printed nothing since `BUILD-STATE.md` was archived on 14 August | git |
| `scripts/`, `copy-export/`, the re-key tools, `make_manifest.py`, `check_links.mjs`, `verify_picture_button.mjs`, `ask-ledger.html`, `ops/push_watch.sh` | 26 | one-round helpers whose round finished | git |
| `repo/CLAUDE.md`, `repo/docs/{GO-LIVE-CHECKLIST,GUIDE-SYNC,SHEET-STRUCTURE}.md` | 4 | duplicate rules, and three documents describing the retired Google Sheets backend | git |
| `docs/PHASE*`, `docs/MASTER-PROMPT-SESSION-SAFETY`, `docs/NAMES-IN-HISTORY`, `docs/skills/`, one duplicate `.pptx` draft | 7 | superseded phase records and a skill copy that belongs to the account, not the site | git |

## Taken out of history, 11 September 2026

Not removed from the working tree but from the WIP snapshot on branch `apple-design-stage0`, on
Nicholas's ruling (`docs/DECISIONS.md`, 2026-09-11). **They are not in this repository's history,
so a fresh clone cannot recover them.** They are in three places on the laptop that holds the
package: on disk at their own paths, ignored by `.gitignore`; copied with their paths and SHA-256 sums
to `_preserve-stage0-closeout-20260911/` beside the repository; and in the local branch
`backup/stage0-closeout-pre` (`911582f`), which is never pushed.

| Taken out | Count | Why |
|---|---:|---|
| `docs/audit/2026-09-04/batch3plus-v2/patches/*.patch` | 87 | an earlier cut of `_final/batch3plus-final/patches`, which stays tracked |
| `docs/audit/2026-09-04/batch3plus/patches/*.patch` | 54 | an earlier cut of the same series |
| `docs/audit/2026-09-04/fix-*.patch` | 6 | working patches beside the 4 September reports |
| `docs/history/20260825/**/*.gif`, `*.zip` | 4 | two compliance-email GIFs and two archives |

```bash
git show backup/stage0-closeout-pre:<path>     # read one, on the laptop that has the branch
```

## What was deliberately kept

| Kept | Why |
|---|---|
| `ops/sdd/evidence/*.jpg` | screenshots proving specific shipped fixes. One was lost once by living only in an ephemeral container |
| `docs/sources/` — the legal, AI-use and phishing sources, the competencies lessons, the campus-map and resource-finder data | authored material a shipped page or module was written from, and inputs two generators still read |
| `docs/signin-rebuild/` | `docs/PREVIEW-STANDARD.md` names it as the one preview that ported without rework |
| `QUEUE.md` | still holds live acceptance criteria, and `tools/queue_integrity.py` baselines against it |
| `brand/` | the brand masters. The site's copies under `repo/assets/img/` are derived from these |
| `ADMIN-PREVIEW.html`, `ADMIN-CARDS-PREVIEW.html` | named by path in `tools/precommit_check.py` and `tools/fold_admin_preview.py` |
| `where.json` | read by `repo/scripts/resolve_where.mjs` and `repo/scripts/export_copy.py` |


---

## Files kept here, not only in git

**Standing rule from Nicholas, 13 September 2026: archive, never delete.** The section above explains
why this folder normally holds no files, and that reasoning still stands for the 18 August cleanup. It
does not override a direct instruction. Anything retired from here on is *moved* into a dated folder
below and stays on disk; whatever of it git tracks is also recoverable from git.

| Folder | Holds | Retired from | Why |
|---|---|---|---|
| `madison-landmarks-20260913/` | `flamingo-red.png`, the visual review sheet, and four preview builds that git ignores and that exist only on the machine that built them | `repo/assets/img/`, `preview/` | 960x480 where the landmark set is 480x240; 100% opaque with a white background where every original is transparent, which paints a white rectangle over the card it watermarks; 65.3% of ink runs within +/-1 of its modal stroke against 78.7-92.6% for the set. Nothing on the site drew it, and `animals-red.png` already holds two better flamingos in the captioned sign-in gallery. Measured 13 September 2026 — `docs/MADISON-LANDMARKS.md` and `seasonal-themes/HANDOFF-20260913.md` carry the numbers. **Parked, not queued**, on Nicholas's instruction; the folder's own `README.md` says where it stopped. |

## Files kept here — starter-kit fixtures, 16 September 2026

`starter-kit-fixtures-20260916/` holds the throwaway config that `starter-kit/scripts/fork.mjs`
was verified against. Its live successor is `starter-kit/org.config.example.json`. It is kept
because the numbers in `starter-kit/docs/TRANSFER-MAP.md` were measured with it as the input.

## Skills before the 3 October 2026 update

`skills-20261003/skills-before-20261003.tgz` holds `badger-intranet-design`, `badger-intranet-framework`
and `audit-rig` exactly as the account served them on 3 October 2026, reference folders included,
before the open observation queue was folded into them. Kept because a saved skill proposal replaces
the skill, and it was not verified that the reference files survive that.

`skills-20261003/run/` holds the working files of that session: the queue and observation log as they
stood before it wrote to them (`QUEUE-before-*.md`, `log-before-20261003.md`), the disposition table it
applied to 68 observations, and two file listings it measured from. Kept so every edit the session made to
`QUEUE.md` (items SK3OCT-1 to SK3OCT-6) and `skill-observations/log.md` (observations 352–358) can be diffed
against its starting point.

## Skills before the 5 October 2026 sync (AM11-15)

`skills-20261005/claude-code/` holds `audit-rig`, `badger-intranet-design` and `pptx` exactly as they stood in
`~/.claude/skills/` on the run's Mac before amendment 11's skill sync replaced them — `audit-rig` with the account's
3 Oct rewrite, the other two with merges of both sides. `SHA256SUMS` (sha256 `900727b0ac57b8a2b1b423f7d135d2a7b65fd188f1a0df5b874e22460523da9a`) lists every file.
SKILL.md before → after: `audit-rig` `3b239b2b199c…` → `0eef501cce1c…`, `badger-intranet-design` `83004a0c00db…` →
`3f56bfa488fb…`, `pptx` `9147fa5f5bd2…` → `56398e0c43e9…`. Kept because a merge is a judgment and these are what it
judged from. `SYNC-20261005.md` is the per-skill table as written that night; the live copy, and the account's install
list, are in `_xfer/overnight-20261004/skill-sync/`. Recover a skill with `cp -R archive/skills-20261005/claude-code/<skill> ~/.claude/skills/`.

## Badger Compass questions retired 6 October 2026 (AM12-10)

`compass-20261006/archived-questions.json` — 40 questions taken out of `repo/modules/compass-bank.json` by his answer of
6 October 2026 (amendment 12): the 39 `building-address` questions ("Which building is at 716 Langdon St.?") and the one
`building-alias` question, because Find That Building! matches a map location to a building name and nothing pairs a
street address with a name. Kept whole, with their stamps and versions, so any of them can be read or put back by hand;
`ops/compass_buildings.mjs` no longer writes either kind, so a re-run cannot bring them back.

## The Organizational Design's "not yet confirmed" notice, retired 6 October 2026 (AM12-8)

`org-20261006/unconfirmed-notice.md` — the maintainers-only notice "From the 12 Mar 2026 design, not yet confirmed against
current records. Only maintainers see this." and the grey dots it keyed, taken off the Organizational Design by his
amendment 12 (§2.8). The two strings with their edit keys, the code that drew them and the three rules that styled
them, as they stood; the `design.confirmed` record they read is kept, and Admin's org wizard still maintains it.

## A retired measured figure, 6 October 2026 (SWP-18)

`gates-20261006/measured-retired-figures.json` — `verify_v8_checks`, taken out of `gates/measured.json` because the suite it
counted (`gates/verify_v8.mjs`) was deleted on 18 August and the check that read it (H9 in `gates/honest.mjs`) is retired
with it. Kept whole so the two can return together.

## Badger Compass crisis-resource questions, retired 16 October 2026 (DEC-COMPASS-CRISIS)

`compass-20261016/crisis-questions.json` — the six Sort the Support questions taken out of
`repo/modules/compass-bank.json` by his ruling of 16 October 2026, "Keep them out for good": each named a crisis line, a
warm line, survivor advocacy or suicide-loss support, and had been held as a draft since 6 October (AM12-10). Kept whole,
with their stamps, versions and the `hold` they carried, so any of them can be read. `ops/suite_compass.mjs` refuses a
bank question that touches a crisis line or emergency resource, so a generator re-run cannot bring one back.

## Four retired test files, 20 October 2026 (Q10a, Q10b, Q10d)

`tests-20261020/` — four files moved out of `ops/` by his answers of 20 October 2026, kept whole so any of them can be
read or moved back.

- `p2_smoke.mjs` — every action, signed out and as one super admin. `ops/suite_matrix.mjs` already ran every action as
  five callers. The two things only p2_smoke asserted moved into suite_matrix first, word for word, and each was made
  to fail once against a deliberate break: a signed-out refusal carries the `auth: true` flag that signs the browser
  out, and fourteen round trips (a preference, progress, an announcement, an event, the roster, the edit layer, quick
  checks, the request id and more). Its three headline lines — unknown, threw, ungated — were printed but never
  counted, so they could not fail a run.
- `p1_lockout.mjs` — mistyped passwords until the fifteen-minute sign-in lockout tripped. No tier ever ran it, because
  anything that signed in after it was testing the lockout. The five-wrong-tries lock is proved by
  `ops/suite_safety.mjs` on its own fictional account. **The fifteen-minute expiry is checked by nothing now.**
- `_probe_backup_pane.mjs` — a one-off probe of the backup pane, run by nothing.
- `p4_rosterdata.mjs` — what the roster upload does to real-world values (dates, graduation terms, a phone in
  three shapes). Its 44 checks now run at the end of `ops/p2_accept.mjs`, after that suite's re-seed, which saves a
  server start. Its own closing re-seed had been refused on every run, unchecked: by then it had added two people
  and the bootstrap allows two. The merged suite was made to fail once against a deliberate break.

Each holds only the fictional demo accounts it signed in as; `tools/precommit_check.py` names the four files. To move
one back: `mv archive/tests-20261020/<file> ops/`, restore its row in `gates/checks.json` `_notRegisteredAndWhy` and its
name in the precommit allow list, and add it to `SUITES` in `ops/check.mjs` if it should run.

## Archived 23 November 2026 — root clutter from the repository organisation pass

`archive/root-clutter-20261123/` — five files moved (never deleted) out of the repository root,
where they sat beside `README.md` with no explanation:

- `ADMIN-PREVIEW.html`, `ADMIN-CARDS-PREVIEW.html`, `PRAIRIE-DRAWINGS.html` — preview pages from
  finished design work.
- `_fold_preview_solo.py`, `verify_tracker.cjs` — one-off scripts from finished work.

Nothing in `ops/`, `gates/`, `netlify/` or the commit hooks names any of them; the two preview
pages keep their named allowance in `tools/precommit_check.py` at their new paths. To bring one
back: `git mv archive/root-clutter-20261123/<file> ./<file>`, then re-run
`python3 tools/make_map.py`.

Three root files the same pass considered and left in place: `HALLOWEEN-THEME-NOTE.md`,
`season-wiring.patch` and `where.json`. The standing seasonal-theme instructions
(`seasonal-themes/instructions/halloween.md`, `seasonal-themes/README.md`) treat both as live
working files — the note is the halloween theme's specification, and the patch is applied at
activation — so they are not history and do not belong in this folder. Whether they move into
`seasonal-themes/` is the owner's call.

`where.json` stays at the root for a different reason: it is a working file, not clutter.
`repo/scripts/resolve_where.mjs` writes it there, and the copy-export tools
(`repo/scripts/export_copy.py`, `tools/export_copy_review.py`) read it there.

## Badger Compass questions retired 28 November 2026

`compass-20261128/retired-questions.json` — the two Sort the Support boards `sort-b39168d3` and `sort-cc1cee08`, taken
out of `repo/modules/compass-bank.json` by his ruling of 28 November 2026: the catalog changed the modality of their
cards until no answer key or choice of groups could make either board fair — on the first, every card is in-person now,
so its Online group can hold none of them; on the second, the cards use only in person and by phone between them and no
card has both, so a group stays empty and no card sits in two groups. Each was rebuilt with different cards in the same
sitting (`sort-77c12849` and `sort-9da0b4bc`, drafts in the bank, branch
`connect-compass-sort-rebuild-2026-11-28`). Kept whole, with their stamps and versions, so either can be read or put
back by hand.
