# Lane 5b — dialogs that trap focus, undo instead of a second click, bulk actions, the last loading placeholders, a glossary

**Absolute paths only. Work only in `/home/claude/w5b`** — a git repository on branch `lane-w5b`, tip
`a3ca766` (the batch-3 tip). Three other lanes are editing sibling copies at the same time:
`/home/claude/w5a` owns the admin pane FORMS and `components.wizard()`; `/home/claude/w6` owns
`netlify/actions/content.mjs` contacts/links/workshops saves, the client contacts/links merge, backup/restore
and `design-system.json`; `/home/claude/w4` owns `gates/` and `ops/`. **You own the three overlays in
`index.html`, the Hide controls, the People and Training LIST rows, the "Loading…" placeholders and
`help.json`.** Do not touch a pane form, `components.wizard()`, a server action in `content.mjs`, or a gate;
if you need one, write it in "Found, not fixed". Your patches are rebased onto the others later: keep every
edit local, never reformat or move a function.

Read `/home/claude/w5b/CLAUDE.md`, then `/home/claude/w/out/batch2/REPORT.md` (read-only; the model for your
report), then the design rules in `/home/claude/w5b/docs/WORK.md` ("THE ONE PANE SHAPE", "Hidden, never
deleted", the announcements exception). `npm install` is done; the preview is folded; `public/` is built;
Chromium at `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. Reproduce first; mutation-test every fix; every
string through `edt()`; `gates/coverage.mjs`/`placeholders.mjs` P1 counts must not rise; both halves for any
server change (there should be none — say so per item); no helper text; errors read
failed-action-then-recovery; no time estimates anywhere.

## Items

1. **A11Y-003 — three "modal" overlays do not trap focus.** `repo/index.html:314` `#search-ov`, `:326`
   `#popup-ov`, `:404` `#spot-ov` are `<div role="dialog" aria-modal="true">` toggled by class; the native
   `<dialog>`s elsewhere (`#arr-ov`, `#evc-ov`, `#pw-dlg`, `components.dialog()`) trap. Convert the three to
   native `<dialog>` + `showModal()`/`close()`; before moving a component under a new root, list the CSS custom
   properties its rules read and confirm each is declared at or above the new mount (the framework's
   "CSS rules that cost a session"); keep `#spot-skip` and every `data-edit` key. Prove: a probe that Tabs from
   inside each open overlay and never lands behind it; Escape closes; `gates/render.mjs` clean at 1280/390;
   `node ops/audit.mjs --id=ux3` before and after (its numbers in the commit).
2. **B-02 — undo instead of a second click for Hide.** `twoStep()` guards four sites (`app.js` ~`:17467,
   :17470` area cards/tabs, `~:18296` shoutouts, `~:29352` announcements). Hide acts at once and shows a toast
   with **Undo** (unhide — the server already keeps hidden rows); the two-step STAYS on the announcements
   Remove, which really deletes (a ruled exception — do not touch it). Prove: probe — Hide, Undo, the row is
   back; the announcement Remove still asks twice.
3. **B-03 — bulk actions on the People and Training lists.** "Select All" exists only inside Import and Tidy.
   Add a checkbox per row and a contextual bar (People: Assign training · Set directorate · Deactivate;
   Training: Assign · Waive) that loops the EXISTING per-row actions — no new server action, so no parity
   change; Deactivate keeps a confirm (destructive), the rest offer Undo through the same per-row actions.
   The bar reads "n selected". Respect the one-pane shape (one page-level action on the title row; the bar
   appears only when something is selected). Prove: probe — select three, assign, three rows change; Undo
   reverts; keyboard-only selection works.
4. **R-16 — the ten remaining "Loading…" placeholders.** `grep -n "Loading…" repo/assets/js/app.js` (10).
   The loading-states plan (`docs/`, 19 Aug): the shimmer, area pages first, NO guard. Replace each with the
   existing skeleton component. Prove with the hold-and-release technique the framework's recipes describe
   (a held `api()` shows the skeleton; release paints the data) on at least two of the ten.
5. **UX-TERM — a gloss on first use.** "Directorate", "PSG", "SPILL", "Tidy", "Restore points" carry no gloss
   anywhere a new member reads. In `repo/modules/help.json` add one plain sentence per term where the term
   first appears, and on the site a one-time gloss where each first appears on Home or the area pages (a
   `<abbr title>` or a first-use parenthesis — pick one, say why). Copy follows the site's voice: short,
   Title Case labels, no helper text under controls. Prove: render + the copy gates unchanged.
6. **If the dialog work leaves room — B-08, a command palette on the rebuilt search overlay.** ⌘/Ctrl-K opens
   the same overlay; for a signed-in director it also lists action rows ("Post an announcement", "Add a
   person", "Open Admin › People") filtered by the tier; the existing visible search button is the way in for
   everyone else. Skip cleanly if items 1–5 used the session; say so.

## When you finish
Refold + rebuild; commit regenerated files with their source; `node ops/check.mjs` ends `everything passed`
(local `python3 tools/make_map.py`, never committed). `git format-patch a3ca766..HEAD -o
/home/claude/w5b/out/w5b/patches`. Write `/home/claude/w5b/out/w5b/REPORT.md` in batch 2's shape. Final
message to me: the commit list, the last three lines of the final check, the patch count, the report path —
nothing else. No pushes, no deploys. Nothing shipped reads as unfinished.
