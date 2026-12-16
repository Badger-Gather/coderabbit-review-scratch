# Lane 5a — wizards for the admin jobs Nicholas ruled for on 14 August (repo/assets/js/app.js, admin panes)

**Absolute paths only. Work only in `/home/claude/w5a`** — a git repository on branch `lane-w5a`, tip
`a3ca766` (the batch-3 tip). Three other lanes are editing sibling copies at the same time:
`/home/claude/w5b` owns the three overlays in `index.html` (`#search-ov`, `#popup-ov`, `#spot-ov`), the
Hide/undo controls, the People and Training LIST rows (bulk actions), the "Loading…" placeholders and
`help.json`; `/home/claude/w6` owns `netlify/actions/content.mjs` contacts/links/workshops saves, the client
contacts/links merge, the backup/restore code and `design-system.json`; `/home/claude/w4` owns `gates/` and
`ops/`. **You own the admin pane FORMS and `components.wizard()`.** Do not touch a list row, an overlay, a
server action, or a gate; if you need one, write it in "Found, not fixed". Your patches are rebased onto the
others later: keep every edit local, never reformat or move a function, add new code beside the pane it
serves.

Read `/home/claude/w5a/CLAUDE.md`, then `/home/claude/w5a/docs/WORK.md` — the section "Admin", the seven
rulings of 14 August, and especially **"WIZARDS FOR EVERY RELEVANT AND COMPLICATED ADMIN FUNCTION"**, which
is your specification — then `/home/claude/w/out/batch2/REPORT.md` (read-only; the model for your report).
The two panes that already declare `wizard: true` (`yearsetup` and `training` in `ADMIN_PANES`) and their
✨ toolbar slot are the pattern: read them and `components.wizard()` in `repo/assets/js/ui/components.js`
before writing anything. `npm install` is done; the preview is folded; `public/` is built; Chromium at
`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`.

Design rules that are not negotiable (from the design skill and the 14 Aug rulings): one question per step ·
a progress bar · Back · per-step validation that refuses to advance and says why ON THAT STEP, reading
failed-action-then-recovery ("Unable to Continue. Choose a directorate.") · a review step · confirmation ·
EVERY field the full form has · **"Use the full form", keeping what was typed** (WCAG 3.3.7 Redundant Entry)
· no helper text under a control · one row per field · the ✨ sits in the pane's bottom toolbar and is the
only way in · a wizard that finishes stores EXACTLY the record the full form would (same action, same body).
Every string through `edt()` with a key in the pane's namespace; `gates/coverage.mjs` and
`gates/placeholders.mjs` P1 counts must not rise. Both halves is not your problem — you call the existing
actions, so the Mock already answers.

## Items — one pane per commit, in usage order

1. **Post an announcement.** 2. **Add an event** (the full form's fields, including type and roles; read
`pages/events.js` for what the publish form posts, but the wizard lives in the admin pane). 3. **Add a
person.** 4. **Import a roster** (the review step SHOWS old-beside-new with tick boxes, as the upload already
does — reuse, never re-implement). 5. **Assign training** (the review names people, as the existing
assignments wizard does — if one exists already, make sure it meets the spec above and record what changed).
6. **Resources.** Then, if all six are green: 7. **Contact directory** · 8. **Link addresses**.

9. **Save-and-resume in the primitive.** `components.wizard()` gains a draft: each step's entries saved
through `savePrefObject` (both halves already exist) under a key per pane and person, restored when the ✨ is
pressed again, cleared on finish or on "Discard draft". Do this AFTER the panes so the mutation you test is
"a draft survives a reload".

For each pane, prove with a Playwright probe against the folded preview (signed in as the demo super):
the ✨ opens; an empty required step refuses with the message on that step; Back keeps entries; "Use the full
form" opens the form with every typed value present; a completed run posts the same action body the form
posts (intercept `api()`); `gates/render.mjs` clean. Mutation: remove one step's validation and the probe
names that step.

## When you finish
Refold + rebuild after the last edit; commit regenerated `copy-index.js`/`builtin-admintext.mjs` with the
commit that changed their source; `node ops/check.mjs` ends `everything passed` (local `python3
tools/make_map.py`, never committed). `git format-patch a3ca766..HEAD -o /home/claude/w5a/out/w5a/patches`.
Write `/home/claude/w5a/out/w5a/REPORT.md` in batch 2's shape (tree + base first; per item; `unverified`;
"Decisions I made for you, and how to reverse each"; "Found, not fixed"). Final message to me: the commit
list, the last three lines of the final check, the patch count, the report path — nothing else. No time
estimates anywhere. No pushes, no deploys. Nothing shipped reads as unfinished.
