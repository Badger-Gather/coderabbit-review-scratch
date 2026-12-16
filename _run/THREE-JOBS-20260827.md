# Three jobs, in this order — visual refresh, cleanup, loading shapes

Paste this whole file into a fresh Claude Code session at the package root. It is the only
project document this run reads.

**Read this file. Do not read `RUN.md`, `QUEUE.md`, `BUILD-STATE.md`, `MAP.md`, `SOY-*.md`,
`HANDOFF-*.md`, `CONSOLIDATION-*.md` or anything in `docs/`.** They are accurate and they are
about other work, and every one of them costs accuracy on this one. `CLAUDE.md` loads itself;
its eight rules bind, and rule 6 is why this run never pushes.

---

## Why this run exists, and the order

Three bodies of work are waiting and they have to happen in this order, because each one makes
the next cheaper:

1. **The visual refresh.** Nicholas chose a look on 27 August and the port plan is written and
   not executed. It touches every stylesheet. Doing it first means the cleanup deletes what the
   port actually left behind, rather than guessing.
2. **The cleanup.** The package root has accumulated a large untracked pile; the folder carries
   dead copies. Doing it after the port means nothing is deleted that the port still needed.
3. **The loading shapes.** Twenty of twenty-six pages share one grey placeholder that does not
   look like them. Doing it last means the shapes are measured against the refreshed pages, not
   against pages that are about to change underneath them.

**Thorough beats fast. There is no deadline; quality is the constraint.** Nothing reaches
members until Nicholas pushes, and he does that himself.

## What is already settled — do not re-open

Ruled by Nicholas, 27 August 2026:

- **The look is option 1, Clean, plus the page-colour wash.** Warm off-white paper, one step
  less rounding, quieter shadows, and the five colour-owning pages opening with a soft wash of
  their own colour. **Craft Nights stays orange.** **Titles keep today's font** — the brand
  headline face was offered and not taken.
- **Every page gets a loading shape of its own**, measured against the page it stands in for.
- **The run works on its own branch.** Other sessions edit this repo.
- **A fix that will not prove itself is kept, marked UNPROVEN in the log, and the run carries
  on** — it is not reverted and it does not stop the run.
- **A page taller than the screen gets a placeholder one screen tall**, not one page tall.

## What is true right now — verified 27 August, re-check before relying on it

- `origin/main` is the branch called `loading-states-20260819`. **Never merge into `main`
  literally** — local `main` is stale and doing that reverts everything since.
- The live site is at build `vca7245aa325c` and carries 26 folded wording edits. 88 saved
  wording edits and 23 saved picture swaps still live only in the database.
- **`gates/render.mjs` is clean** — 71 of 71 addresses paint, 0 console errors, 2,143 keys and
  none carrying two texts. The four duplicate-key P0s that had been red for a week are gone.
- **One change is on disk and not committed**: `repo/assets/js/app.js` carries the split that
  made render clean. Job 0 below commits it. It is proven; do not redo it.
- `npm run check`'s other arms: coverage 257 P1 against a 234 baseline from 31 July (long
  standing, not blocking), placeholders 2 P1, parity 2 P2, portready and security clean.
- **Both browser gates refold the preview on every run.** `gates/render.mjs` and
  `gates/skeleton.mjs` do it themselves; nothing else does. If this run touches another browser
  gate, refold before trusting it.
- **The build cannot run through the laptop bridge** — it renames `public/` and the bridge
  refuses that. Work in the session container:

```bash
tar --exclude=node_modules --exclude=.git --exclude=public -czf /tmp/p.tgz . && \
  mkdir -p ~/w && tar -xzf /tmp/p.tgz -C ~/w && cd ~/w && npm install
```

## How this run works

**Branch first, before anything else.**

```bash
git checkout -b refresh-and-shapes-20260827
```

**One batch, one commit, no stopping.** For each batch: make the change, refold, run the checks
that batch touches, write the result into `_run/RUN-LOG.md`, commit, move on. Do not ask
permission between batches. **Do not push** — publishing is Nicholas's, in person, and it costs
credits. Collect every push line for him at the end of the run.

**Stop only for these**: something that would spend money, change DNS, deploy, or reach members
· a change that would delete or overwrite work outside this run's files · a check that cannot
start. Everything else is yours to decide, end to end.

**A screenshot comparison is a real step, not a formality.** Phases B and C below are invisible
by definition — if a comparison shows a change, the change is a defect, not a bonus.

---

# The jobs

## Job 0 — commit what is already on disk

`repo/assets/js/app.js` carries the module-title split: the long page heading keeps
`module:<id>:title`, the short menu label got `module:<id>:nav` at four render sites, and the
visually-hidden Lead label stopped carrying its colon inside the stamped element. Render is
clean with it. Commit it on its own, first, so nothing later is entangled with it.

*Landed when:* the tree is clean and `node gates/render.mjs` still reports no findings.

## Job 1 — the visual refresh

**The whole plan is written in the folder beside this one**: `../Intranet Visual Refresh
20260827/`. Read `REFRESH-BRIEFING.md` first, then `5-PORT-PLAN.md`, then `4-TOKENS-AND-
CONSOLIDATION.md` for the exact values. `2-CURRENT-SYSTEM-AUDIT.md` has the counts.
**Do not re-derive any of it and do not re-open the four answered questions.**

Work its phases in its own order, each phase its own batch and its own commit:

- **A — pin the baseline.** Re-run the standard checks so the walk starts green, and write the
  four known deviations into the log so nobody discovers them mid-port.
- **B — the two pre-port clean-ups.** Merge the duplicate card and button declarations, rename
  the three clashing border names. **Pixel-identical, or it is wrong.**
- **C — one token world.** Fold the older sheet's 103 sole-authority decisions into
  `repo/assets/css/tokens.css`, then snap the ~210 raw colours and hand-typed values to tokens,
  file by file, screenshot-comparing after each. **Invisible by definition.** The Skills Guide
  is excluded here. Anything that refuses to snap goes on a list for Nicholas, never a silent
  fix. This is the large phase and what makes it large is 103 + 535 separate decisions.
- **D — turn the look on.** The chosen values land in the token file, and the page-colour wash
  lands beside them as one rule over the five colour-owning pages. **This is the visible one.**
  The comparison must show the intended differences and nothing else. Check the People screen by
  eye — purple wash over purple ownership is the one place the wash could go wrong.
- **E — the type pass.** Widen the small-caps label tracking to a token, give the find bar its
  corner token. Nothing else; the font work was not taken.
- **G — the Skills Guide.** Fence it under its own root class, map its private names to shared
  tokens, drop its id-selectors to classes, then let the new look in. Late and alone because it
  is four hundred of the heaviest selectors on one screen.
- **I — accessibility and function.** Run the full suite, then hand-check the four things
  automation is weakest at: focus visibility on the new surfaces, the editor overlay, print, and
  the evening tint.

**Phase F is a habit, not a batch** — adopt the shared builders on any screen you open for
another reason, never open a screen only for that. **Phase H is not planned**; leave it.

**Phase J belongs to Job 2**, below — its deletions are cleanup and they are safer once
everything above has landed.

*Landed when:* the checks are green, the screenshot comparison for D shows only intended
differences, and the log names every value that refused to snap.

## Job 2 — the cleanup

- **Phase J of the port plan**: delete the declarations phases B–G left empty, each carrying the
  project's two proofs — the built site is byte-identical, and every reference still resolves.
- **The package root.** `git status` shows a large untracked pile — build scripts, `COMMIT-*.txt`
  notes, `SOY-*` files, preview folders. Sort it: anything that is a record goes to
  `docs/history/`, anything that is scratch goes to `_to_delete/`, anything still used gets
  tracked. **The reading-budget check names ten top-level documents that nothing declares** —
  that check going green is how you know this landed.
- **The dead copies.** `_to_delete/` holds about 31 MB, and there are five `public.stale-*`
  folders. Neither this run nor the bridge can delete a file; move what should go into
  `_to_delete/` and tell Nicholas it is his to empty.

*Landed when:* `node ops/check.mjs`'s reading-budget arm reports no undeclared documents, and
the log lists what was moved and what he still has to delete himself.

## Job 3 — the loading shapes

**The whole plan is already written**: read `_skel/SKELETON-RUN.md` and work its batches. It has
its own numbered batch list, its own acceptance criteria, and the measured baseline. Two things
change because it now runs after the refresh:

- **Re-run `node gates/skeleton.mjs` before starting it.** Its baseline of 106 findings was
  measured on 27 August against the old look; the refresh changes heights everywhere, so the
  numbers in that file are stale by design. Write the fresh baseline into the log and work from
  that.
- Its Batch 0 — the one missing word in the demo half of `app.js` — is unchanged and still comes
  first; nothing about the refresh touches it.

*Landed when:* `node gates/skeleton.mjs` reports no SK1 findings and no SK4, SK5 or SK6 findings,
and `node gates/cal_skeleton.mjs` still confirms 8 of 8.

---

## Closing ritual

1. `_run/RUN-LOG.md` holds one line per batch: what changed, the checks before and after, and
   every `UNPROVEN` with its numbers.
2. Collect every push line Nicholas needs to run, in order, in one fenced block at the end of the
   log. **The run pushes nothing.**
3. Answer one question in the log, in one line: **did anything this run paid for — a
   reproduction recipe, a defect class, a gotcha that cost real time — belong in a skill or in
   project memory rather than only here?** Name what should change, or write "nothing".
4. Report to Nicholas in plain words, no file names in the explanation, and **at most five
   numbered things he does next**, each an action of his. Commands in a fenced block below them.
   **No time estimates of any kind.**

## Coverage — every ask this file answers

| the ask | where it is answered |
|---|---|
| add the intranet visual refresh project | Job 1, pointing at the folder beside this one |
| do it first | the order at the top, and Job 1 before Jobs 2 and 3 |
| then continue the cleanup | Job 2 |
| then the skeleton work | Job 3 |
| one command to start from fresh | the line at the top of this file |
| commit batch by batch without stopping | How this run works |
| own branch, other sessions are writing | How this run works |
| every page gets its own loading shape | Job 3, and `_skel/SKELETON-RUN.md` |

If you were asked for something you cannot find a row for, it belongs in this table — say so
rather than working around it.
