# Lane 4 — the rig. No member-facing change, no paid build (gates/, ops/, docs/CHECKS.md only)

**Absolute paths only. Work only in `/home/claude/w4`** — a git repository on branch `lane-w4`, tip `a3ca766`
(the batch-3 tip). Three other lanes are editing sibling copies of this tree at the same time
(`/home/claude/w5a` admin-pane wizards in `app.js`; `/home/claude/w5b` dialogs, undo, bulk actions, loading
placeholders in `app.js`/`index.html`; `/home/claude/w6` the contacts/links seam and backups in `netlify/` and
`app.js`). **You do not touch `repo/` or `netlify/` at all**, except to add a suite under `ops/`; if a gate you
repair needs a `data-*` hook in `repo/`, record it in "Found, not fixed" instead of adding it. Your patches
are rebased onto theirs later, so keep every edit local and never reformat a file.

Read `/home/claude/w4/CLAUDE.md`, `/home/claude/w4/docs/CHECKS.md`, `/home/claude/w4/gates/README.md` and
`/home/claude/w/out/batch2/REPORT.md` (read-only; the model for your report). `npm install` is done; the
preview is folded; `public/` is built; Chromium at `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`.

Rules: a check's result is its stdout, never its exit code · every new or repaired check is mutation-tested
(break the thing, confirm the check reddens UNDER ITS OWN NAME) and, where it patches a source file, restores in
a `finally`, writes a `.calbak`, and the runners refuse to start while the marker exists · no mirror
assertions · a calibration that cannot find its anchor is a FINDING at failure severity, not a skip · when a
check is red because the design changed, re-derive it from the sentence it defends — never adjust a
threshold to restore green; if the sentence is no longer true, retire the check in place with a dated note ·
`node a.mjs b.mjs` runs only `a.mjs` · long commands under `setsid nohup … > log 2>&1 &`, polled · no
`pkill -f` · no time estimates in anything you write · one commit per item, message = one plain sentence
about what a future session now gets, blank line, evidence.

## Items

1. **TEST-001 — a tier-1 smoke that calls every action once against the real function.** `gates/parity.mjs`
   proves shapes and tiers only; a server handler that throws (`personOf`, 28 Aug) shipped green. Write
   `ops/suite_matrix.mjs` (or a `p*_` source check — pick the shape `ops/check.mjs` already runs and say why):
   start `ops/dev.mjs`, create one principal per tier (anon · member · director · area director · super)
   from the fixtures, call EVERY route in `netlify/functions/api.mjs`'s route table once per principal with a
   minimal valid body, and assert two things per cell: the verdict matches the declared tier (refused below
   it, not refused at or above it), and no reply is the generic "Something went wrong" (a thrown handler).
   Derive the route list from the code (`ROUTES`), never a hand list. Mind `ops/p2_smoke.mjs`'s rate-ceiling
   lesson (batch 3 item 16 — read what it did). Register it in `ops/check.mjs`. Prove: mutation — introduce a
   one-word throw in one handler and the suite names it.
2. **TEST-002 — the stale fixtures.** `gates/roundtrip.mjs` (6 of 12 flows), `gates/editing.mjs`,
   `gates/cal_inplace.mjs` (0 of 6 anchors), `gates/cal_rules.mjs`: anchors the events de-duplication and the
   publish-form move removed. For each: repoint to the equivalent subject where one exists; where the subject
   is gone, RETIRE the case in place with a dated note naming what removed it. Prove: each gate prints a tally
   again; `node ops/audit.mjs --id=<gate>` for each, before and after, numbers in the commit.
3. **TEST-003 — calibrations that damage the tree when killed.** `cal_roundtrip` and `cal_rules` were
   SIGKILLed at their 6-minute timeout on 28 Aug and left four tracked files broken. Give every `cal_*.mjs`
   that patches a source file a `.calbak` + `--repair` path (as `cal_roundtrip` has), make `ops/audit.mjs` run
   `--repair` for a check it kills, and raise the timeout for the two known-slow ones. Prove: kill one
   deliberately (`timeout -s KILL`) and show the tree is byte-identical after the runner's repair.
4. **`gates/rules.mjs` is dead** — it waits 15 s for `#view .hero` (`rules.mjs:125`) and throws uncaught.
   Replace the wait with a ready signal the router exposes (find what `gates/render.mjs` waits on), and make
   the throw a named finding. Prove: `node ops/audit.mjs --id=rules` prints a tally.
5. **ARCH-L31 — no check runs against the taxonomy production holds.** Live event types are `craftnight`,
   `dogsoncall`, `navigatinghousing`, `spill`, plus Workshop/Tabling/Social/Training/Meeting/Outreach; the
   code's defaults differ (`craft`, `peergroup`, `hub`, `sstraining`…). Write a suite that SEEDS a taxonomy of
   the live shape through the real action (`adminSaveEventTypes` or whatever the action is — read the code)
   and then drives the SPILL-training path that went empty on 25 Aug. Do NOT change the default lists — that
   is a data decision for Nicholas; name it in "Found, not fixed".
6. **RESP-001 — tablet widths.** Add 768 and 1024 to the render walk's widths (`gates/routes.json` /
   `gates/render.mjs`) so the two-column area pages and the admin rows are walked there. Prove: the walk runs
   at four widths and reports per width; record any new finding it produces WITHOUT fixing it (that is a
   `repo/` change and belongs to another lane).
7. **`gates/honest.mjs` reports 2 P0 (H6e, H5) on every run.** Read both. If the check is right, fix the
   thing it names (gates/ops only); if the sentence it defends is no longer true, retire that case in place
   with a dated note. Prove: `node ops/audit.mjs --id=honest` before and after.
8. **`docs/CHECKS.md`** — correct only the sentences your items change (the "green by assumption" three, the
   tier-1 list, the `norevert`/container paragraph if you touched it). No counts in prose: point at `MAP.md`.

## When you finish
`node ops/check.mjs` ends `everything passed` (after a local `python3 tools/make_map.py`, uncommitted; never
commit `MAP.md`). `git format-patch a3ca766..HEAD -o /home/claude/w4/out/w4/patches`. Write
`/home/claude/w4/out/w4/REPORT.md` in batch 2's shape: tree + base first; per item reproduced / fixed / proof /
mutation; `unverified`; "Decisions I made for you, and how to reverse each"; "Found, not fixed". Final message
to me: `git log --oneline a3ca766..HEAD`, the last three lines of the final check, the patch count, the report
path — nothing else.
