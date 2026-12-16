# HANDOFF — Database → git, written 28 August 2026, 06:54 CDT

> **CLOSED on the evening of 28 August 2026 — this note is history from §1 down.** The cleanup ran
> (11:38 UTC; four `maintenance:db-to-git-20260828` rows; `contacts_list` and `linkRegistry` gone;
> one text override left) and the three follow-ups are live at `983b927` = `origin/main`. `.db.env`
> is back at the package root, so §5's `_to_delete/` line is out of date. Still owed: ruling 7 (he
> presses "adopt the shipped notice" twice — no `notice_versions` row after 25 Aug) and the two
> queued fixes DBGIT-1 / DBGIT-2 in `QUEUE.md`. Everything else this note left behind is folded into
> the overnight audit — `docs/audit/2026-08-28/OVERNIGHT-AUDIT-PROMPT.md` §7a and leads L26–L32 —
> and the current handoff is `docs/audit/2026-08-28/HANDOFF-20260828.md` §0. Do not paste the block
> below into a new session.

**Paste this into a new session to continue:**

> Read `_run/db-to-git-20260828/HANDOFF.md` in the intranet folder and take it from its "Where
> it stands" section. Nicholas's eleven rulings in §3 are settled — do not re-open them. The
> database is reached with the string in `_to_delete/.db.env` (§5). Every write to the live site
> or its database is a line Nicholas pastes, never something the session runs.

---

## 1. Where it stands — three facts, each checked, and how to re-check

**Batch one is live.** Commit `938cfc8` (on top of `653d2d7`), Netlify deploy `6a910817`,
published 04:01 UTC on 28 August, pushed by Nicholas's other session from the command block in
this folder's REPORT. Re-check: `https://home.badgersupports.org/modules/help.json` must contain
"Open Payroll"; `https://home.badgersupports.org/modules/contacts.json` must contain rows
c12 to c16. Both did at 04:06 UTC.

**The database cleanup has NOT run.** Checked 04:06 UTC: `kv.overrides` still carries 91 wording
edits, `kv.contacts_list` (8 rows) and `kv.linkRegistry` (70 entries) still exist, and the change
history has no `maintenance:db-to-git-20260828` rows. Until it runs, the saved edits win over the
files: the footer still says "Privacy and Terms", the SPILL contacts and addresses are still
hidden, the Executive page still says "Who Leads Badger Supports". Re-check with the plan run in
§2 — it prints what it would remove without touching anything.

**The three follow-ups are built, verified, and NOT pushed.** `apply2.mjs` (§4) changes
`repo/assets/js/app.js` in three places; plan run on Nicholas's Mac against `938cfc8`: 4 to apply,
0 refused. Tier-1 checks on the edited tree match the pristine tree except the two lines already
known (the map, which his machine regenerates, and the payroll-address drift line).

**The notice button has not been pressed.** No new row in `notice_versions` after 25 August.

## 2. What Nicholas does next — in this order, because the order matters

```zsh
export PGURL="$(sed -n 's/^NETLIFY_DATABASE_URL=//p' _to_delete/.db.env)"
node _run/db-to-git-20260828/kv-cleanup.mjs
node _run/db-to-git-20260828/kv-cleanup.mjs --apply
node _run/db-to-git-20260828/apply2.mjs --apply
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
npm run build
python3 tools/make_map.py --html
git add MAP.md repo/assets/js/app.js repo/assets/js/copy-index.js netlify/lib/builtin-admintext.mjs _run/db-to-git-20260828/apply2.mjs _run/db-to-git-20260828/HANDOFF.md skill-observations/log.md
git commit -m "Open Payroll opens a new tab; the Business rail drops the deleted Partnerships row; the Home strip says Concerns"
git push origin HEAD:main
```

Then, on the admin notice pane, "adopt the shipped notice" once for the privacy notice and once
for the AI policy (ruling 7).

Why this order: the cleanup deletes the database copies of words that are now in the files; it
refuses to run until the live help page carries the batch (it does), so it can run now. The
follow-ups are a second, separate commit. Fold before build (the build reads the copy index the
fold writes; Netlify's build never folds). Map after `git add` (it counts tracked files).

What he should see afterwards: footer "Privacy, Terms & Accessibility"; three SPILL rows in the
People / Need Finder and five SPILL addresses on the Links page; "Your Executive Team" on the
Executive page; "Director Team" on every directorate page; "Open Payroll" opening a new tab;
two contact cards on the Business Development page; "Concerns" on the Home strip button.

## 3. His eleven rulings of 28 August — settled, not to be re-asked

1. The footer legal link reads "Privacy, Terms & Accessibility" (the 24 August ruling stands); the
   3 August edit "Privacy and Terms" is removed.
2. Quizzes: only the reworded Eligibility question moves into the file; answer order is the file's.
3. The contact file = the live edits and removals + the three SPILL rows + the injury contact
   (c12); the database copy is deleted so the file is the only list.
4. "Director Team" on all six directorate pages.
5. The two hidden admin panes (Area Pages, Training Content) and the Executive handbook card are
   deleted from the site — queued as DBGIT-1 in `QUEUE.md`, not built.
6. The style-save bug is its own small fix — queued as DBGIT-2, not built.
7. He presses "adopt the shipped notice" for the privacy notice and the AI policy.
8. The injury contact shows name and role only; her address stays out of files and database.
9. "Open Payroll" opens in a new tab, like every other outside button (apply2).
10. The Business Development page shows two contact cards; the dead Partnerships reference goes
    (apply2).
11. The Home strip button says "Concerns" (apply2). The Password / Access Sheet stays under
    Executive — that is what his 24 August owner change means.

## 4. This folder

| File | What it is | State |
|---|---|---|
| `REPORT.md` | The audit: what moves, what leaves, what stays, nine side findings | Read it before touching anything here |
| `apply.mjs` | 42 anchored file edits (batch one) | **Applied and live** at `938cfc8`; running it again reports "42 already in place" |
| `kv-cleanup.mjs` | Removes the database copies; deploy guard, digest guard, backup, logs itself | **Not run** |
| `snapshot-20260828.json` | Digests of every override the cleanup may remove, plus the three whole lists as read on 28 Aug | Read by the cleanup; a key whose live value differs is refused, not deleted |
| `ovimg-20260828.json` | The 23 picture links as in the database | Read by apply.mjs to refresh `picture-overrides.json` (done) |
| `apply2.mjs` | The three follow-ups (rulings 9–11) | **Not run** |
| `HANDOFF.md` | This file | — |

Both scripts refuse an edit whose source text has moved and print one line per edit; a run that
changes nothing prints "already in place". The cleanup writes a backup of every row it touches to
`~/bss-db-backup-<time>.json` before its first write and records itself in the site's change
history as `maintenance:db-to-git-20260828`, so the old values are recoverable two ways.

## 5. Reaching the database

The connection string is `NETLIFY_DATABASE_URL` in `.db.env`. **Another session moved that file to
`_to_delete/.db.env` on 28 August before pushing**, so the cleanup no longer finds it on its own;
the first line in §2 exports it without printing it. Port 5432 is blocked from the session
container and the laptop VM; the Neon HTTPS `/sql` endpoint on 443 answers from both — the
scripts use it, nothing needs installing. Reads need nobody's approval; every write is his.

## 6. Traps this work found, for whoever builds next

- **A whole-list database copy hides every row added to the file after it** (`contacts_list`,
  `linkRegistry`; the site swaps the list wholesale). Any session that adds a row to
  `contacts.json` or `link-registry.json` diffs the live row against the file by id before
  claiming the row is live. Observation 214.
- **The style bucket stores "[object Object]"** — `adminSaveOverrides` runs `String()` over links,
  icons and styles alike. Every style a director saved since 7 August is gone. DBGIT-2.
  Observation 216.
- **Two layers on the training page**: requirement notes live in the training plan (Training pane)
  and as in-page edits; the page shows the edit, the pane shows the plan. The cleanup sets the
  plan notes to the page's words; the two-layer shape remains.
- **The payroll address is now a literal in `help.json` and `jobaids.json`**; `gates/drift.mjs`
  reports it (P1, not blocking). The proper fix is a `ref` lookup for help-page buttons, as
  `links.json` items already have.
- **The live event types are not the code's defaults** (`craftnight`, `dogsoncall`,
  `navigatinghousing`, `spill` vs `craft`, `peergroup`, `hub`, `sstraining`), so no check tests
  the taxonomy production has. Unruled; a separate change to both halves plus the demo events.
- **A smoke test wrote to production on 31 July** (`smoke.key`). The audit was moved to a local
  copy on 25 August; the row goes with the cleanup.
- **`_run/` is tracked.** Nothing written here may name a member; the snapshot holds digests, not
  text, for that reason.

## 7. Where the record lives

- Project memory: `intranet-db-to-git-20260828.md` (the audit, the rulings, the state) and the
  index line under "Intranet — open rounds".
- Observation log: entries 214, 215, 216 (`skill-observations/log.md`).
- Queue: `QUEUE.md` → `BLK-DBGIT`, items DBGIT-1 and DBGIT-2.
- The other session's deploy notes: commit `938cfc8`'s message, and the allow-list line it added to
  `tools/precommit_check.py` (apply.mjs quotes two university office addresses already in the
  compliance module).
