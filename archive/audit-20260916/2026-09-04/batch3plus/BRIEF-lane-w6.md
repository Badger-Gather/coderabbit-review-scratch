# Lane 6 — the file-versus-database seam (his ruling), whole-site backup, dead tokens, two small accessibility items

**Absolute paths only. Work only in `/home/claude/w6`** — a git repository on branch `lane-w6`, tip `a3ca766`
(the batch-3 tip). Three other lanes are editing sibling copies at the same time: `/home/claude/w5a` owns the
admin pane FORMS and `components.wizard()`; `/home/claude/w5b` owns the three overlays, Hide/undo, the People
and Training list rows, "Loading…" placeholders and `help.json`; `/home/claude/w4` owns `gates/` and `ops/`
(you may ADD a suite under `ops/` and a row to `ops/check.mjs`; touch nothing else there). **You own
`netlify/actions/content.mjs`'s contacts/links/workshops saves and their Mock twins, the client's merge of
file and database for those lists, the site snapshot/restore, `design-system.json`, the Resource Finder rail
arrows, and the training note.** Your patches are rebased onto the others later: keep every edit local, never
reformat or move a function.

Read `/home/claude/w6/CLAUDE.md`, `/home/claude/w6/docs/ARCHITECTURE.md` §3 (the seam), then
`/home/claude/w/out/batch2/REPORT.md` (read-only; the model for your report). `npm install` is done; the
preview is folded; `public/` is built; Chromium at `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. Reproduce
first on `ops/dev.mjs` (the real function against a throwaway database) for anything server-side; both
halves for every server change and `gates/parity.mjs` clean; mutation-test; no time estimates anywhere; one
commit per item, message = one plain sentence about what a member or director now gets, blank line, evidence.

## Items

1. **DATA-002 — the seam. Nicholas's ruling, 3 Sep 2026: "the FILE wins; the editor writes only
   differences."** Today `adminSaveContacts`, `adminSaveLinks` and `adminSaveWorkshops` store the WHOLE list
   (`kvSet("contacts_list", …)`, `kvSet("linkRegistry", …)`, …) and the client replaces the shipped file with
   the copy, so any row added to `contacts.json`/`link-registry.json` by commit after a director's save never
   reaches the live site (this lost the SPILL contacts on 24–28 Aug; the live database held no such copy on
   31 Aug, but the Links pencil saves again since the cleanup, so the trap is armed). Build the ruling:
   (a) the server stores a per-row override map keyed by the row's id — added rows, changed fields, and a
   `hidden` set — never the whole list; (b) the client merges FILE + overrides on read, id-keyed: every
   shipped row shows unless hidden, an override's fields win, added rows follow; (c) a shipped row can be
   hidden, never deleted (the Hide-never-delete rule); (d) an OLD wholesale copy, if one is ever present, is
   read once, diffed against the shipped file, converted to overrides and the wholesale key removed — a
   migration in code, both halves, proved with a seeded wholesale row; (e) the editor UI is unchanged for the
   director. Read `netlify/lib/merge.mjs` (the id-keyed three-way merge the text overrides already use) and
   reuse its shape. Prove: suites on `ops/dev.mjs` — a director hides one shipped row and edits another; a row
   is then ADDED to the shipped file (simulate by editing the module JSON in the rig) and appears live without
   any database change; the wholesale-copy migration converts and removes; parity clean. Mutation: make the
   client take the copy wholesale again and the added-row case reddens.
2. **B-06 — a whole-site backup a student can restore.** The snapshot today covers twelve stores and not
   people, sign-ins, progress, announcements or images, with no pre-write diff. Extend the download to every
   store (never a password hash — the roster export already knows which columns travel; reuse its field
   registry), and give restore a dry-run that prints what WOULD change (rows added / changed / removed per
   store) before anything is written, plus a restore point taken automatically before it writes.
   `adminRollbackEvents` stays `tier: "admin"` by ruling — keep the same tier for the whole-site restore and
   say so. Both halves. Write the restore steps into `docs/RUNBOOK-backend.md` under a new heading (no new
   document). Prove: suite — snapshot, change three stores, dry-run lists exactly those, restore, byte-equal.
3. **DS-001 — dead event-colour tokens.** `design-system.json` names `evT`/`evR` groups (six and seven) that
   are declared nowhere; `intranet.css:2588` reads `var(--evT,currentColor)` with a fallback. Event colour is
   ownership colour (`--own-*`), so remove the two groups from `design-system.json`, the swatch reader that
   paints them, and the dead `var(--evT…)` read; do not add tokens. Prove: the Design System page renders no
   empty swatches; `gates/render.mjs` clean; `grep -- --evT repo/` → 0.
4. **A11Y-004 — the Resource Finder's paging arrows.** `app.js` `.rf-arrow` buttons are `tabindex="-1"
   aria-hidden="true"`, so a screen-reader user never learns there are more topics. Either keep them hidden
   and announce "n more topics" on the rail (a live region or the rail's accessible description), or name them
   ("Previous topics" / "More topics") and return them to the tab order — pick one and say why. Prove: probe
   reading the accessibility tree.
5. **IA-L30 — a requirement's note lives in two layers.** `kv.training_plan` (admin pane) and the page's
   `req:*:note` override; the pane cannot see the page's version. The plan is the source; the page renders
   it; an existing page override, where one exists, is copied into the plan once (both halves, same shape as
   item 1(d)) and the page stops reading `req:*:note`. Prove: suite + render probe; mutation reddens.
6. **Found by the 3 Sep review, small:** `--signup-none-edge: #E6DDD0` in `tokens.css` is the pre-27-Aug
   hairline value — decide whether it is a border (then `var(--line)`) or a status-pill edge (then leave and
   comment); `.ys-step` is styled and rendered nowhere — delete the rule if nothing paints it.

## When you finish
Refold + rebuild; commit regenerated files with their source; `node ops/check.mjs` ends `everything passed`
(local `python3 tools/make_map.py`, never committed). `git format-patch a3ca766..HEAD -o
/home/claude/w6/out/w6/patches`. Write `/home/claude/w6/out/w6/REPORT.md` in batch 2's shape (tree + base
first; per item reproduced / fixed / proof / mutation / both halves; `unverified`; "Decisions I made for you,
and how to reverse each"; "Found, not fixed"). Final message to me: the commit list, the last three lines of
the final check, the patch count, the report path — nothing else. No pushes, no deploys. Nothing shipped
reads as unfinished.
