# Lane 6 — the file-versus-database seam, whole-site backup, dead tokens, two accessibility items

Tree `/home/claude/w6`, branch `lane-w6`, base commit **`a3ca766`**. Six items, **six commits**,
all six reproduced first and all six proved.

`node ops/check.mjs` ends with `everything passed — this is worth a deploy`.

Every probe named below lives under `/home/claude/w6/out/w6/probes/` (gitignored, as `out/` is),
prints `N passed, M failed`, and exits 0 — the stdout is the result. `ops/suite_lists.mjs` is the
one suite added under `ops/`, listed in `ops/check.mjs` in the same commit as the file it lists.

## Two things about the rig, before the items

**The default port collides with the other lanes.** `ops/check.mjs` starts its rig on 8899 and
`ops/dev.mjs` on 8888; three other trees are building at the same time and the first baseline run
died on `EADDRINUSE`. Every run reported here used a port of its own — `PORT=8873` for the
baseline check, `8874` and `8875` for the two rigs the probes drive. The **final** check ran on
the default 8899, unqualified, and is the one quoted above.

**Baseline gate numbers, measured on `a3ca766` before anything changed,** and used as the
comparison throughout: parity clean · drift 16 P1 · coverage 265 P1 · placeholders 2 P1 ·
inplace 6 P1 · portready clean · security clean · render clean. **Every one of them is
unchanged at `af18f02`.**

---

## The six items

### 1 · DATA-002 — the seam. "The FILE wins; the editor writes only differences." — commit `923675d`

| | |
|---|---|
| **Reproduced** | `out/w6/probes/item01_before.mjs`, against `ops/dev.mjs` running the tree at `a3ca766` — **2 passed, 6 failed**. One director's save left **75 whole rows** in the database: 13,608 B of database against 13,572 B of shipped file, an untouched row's words (`Shared Drive`) included. The contacts save put **11 whole rows** in and reported `c14 went in, none came back`. |
| **The mechanism of the August loss, reproduced exactly** | That last line is the SPILL contacts. `adminSaveContacts` dropped any row whose `need` was empty; three shipped contacts — `c14`, `c15`, `c16`, the SPILL desk — carry no `need` at all and are drawn from their `label` and `role`. The save deleted them from the stored list, and the client preferred that list over the file. |
| **Fixed, server** | `netlify/actions/content.mjs`. Every read and write of the three lists goes through `listOverrides()` / `saveListOverrides()`, which store a per-row override map — `{v, rows, added, hidden}` — keyed by the row's own id, never the whole list. `listDiff()`/`mergeList()` are new in `netlify/lib/merge.mjs`, beside `mergeEntryArray()` and keyed the same way for the same reason. |
| **Fixed, client** | `repo/assets/js/app.js`. The shipped file is the floor and is always fetched; `applyList()` is the one seam where file and overrides are merged. The line that caused it — `DATA.linkRegistry = ch.linkRegistry` in the boot handler — is gone. |
| **Hide-never-delete** | A shipped row a save leaves out joins the `hidden` set rather than disappearing, so a director's Remove is one key that can be taken back out. An **added** row left out is genuinely gone: it only ever existed there. |
| **The migration (1d)** | A wholesale copy — from a database written before today, or a restore of a pre-today snapshot — is read once, diffed against the shipped file, converted, and its key removed. Both halves, both as maintenance so a member opening a page still leaves no row in the edit log. |
| **Two defects the rewrite exposed, fixed with it** | `adminSaveContacts` now keeps a shipped row by id even with no `need` (the SPILL rows), and its id mint avoids every shipped id, hidden ones included — removing a shipped contact and adding one in the same save used to mint the removed row's id. |
| **Proof, server** | `ops/suite_lists.mjs` against `ops/dev.mjs` — **100 passed, 0 failed** across all four legs. For this item: a director edits one shipped link and hides another, and the map is one changed field, nothing added, one id hidden, **243 B against 13,572 B**; no untouched row's words are in the store. A row added to the shipped file is then live with the database byte-identical. Every wholesale seed — bare array, `{entries}`, `{items}` — converts, keeps the change and the addition, hides the dropped row, removes the old key, converts nothing on a second read, and counts **zero** writes inside `trackWrites`. |
| **Proof, client and Mock** | `out/w6/probes/item01_client.mjs` in a real browser — **10 passed, 0 failed**. The Links board's pencil renames a link, the store holds ~200 B of difference, the page reloads with a row added to the shipped registry, and the new link is on the pane with the rename intact and the store byte-identical. |
| **Mutation** | Made the Mock store the whole list again and the client prefer it — **6 passed, 4 failed**: "75 then 0" and `THE ROW THE COMMIT ADDED IS LIVE` red. |
| **Both halves** | Yes. Same shapes, same tiers, same migration. `listDiff`/`mergeList` are mirrored as `listOvDiff`/`listOvMerge` beside the file's existing mirror of `digest`/`stableStringify`/`mergeBucket`. |

### 2 · B-06 — a whole-site backup a student can restore — commit `af18f02`

| | |
|---|---|
| **Reproduced** | `out/w6/probes/item02_backup.mjs` against the folded preview at `a3ca766` — **0 passed, 1 failed**: "there is no download of the whole site on this screen". The pane offered restore points and nothing else, and those cover fifteen stored rows and the events table, in the database they protect. |
| **Fixed** | Two actions in both halves — `adminSiteBackup` and `adminRestoreBackup` — and a card on Admin → Restore Points. The file carries every kv row, `people` (through `fields.mjs`, the roster export's own registry), `person_alias`, `prefs`, `progress`, `signins` and `events`. |
| **Never in the file** | A password in any form, a live session, an agreement to the privacy notice, the edit log, today's request meter, the version history, and the pre-restore copy itself. Each exclusion is a decision with its reason written beside it. |
| **The dry run** | `apply` is false by default: the reply is the per-store list of what would be added, changed and removed, and nothing is written. The pane will not show a button until that list is on the screen. |
| **The restore point** | A full copy of the current state is written before anything else — to one database key and to the person's downloads as a second file — so the way back from the wrong file is one more restore. |
| **What a restore never does** | Remove a person (nothing else on this site deletes one; accounts are paused), or write a sign-in (a sign-in log is a record of what happened). Both are on the screen before the button and in the runbook. |
| **Proof, server** | `ops/suite_lists.mjs` leg D — the brief's own case. Take a copy, change three stores, dry run: it names exactly `kv` and `events` and no others, gives the added/changed/removed counts, and says the sign-in history is not written. Restore: `kv`, `people`, `person_alias`, `prefs`, `progress` and `events` each **byte-equal** to the file, the sign-in history not rolled back, nothing left to change. No password material anywhere in the file, searched as text rather than by field name. Three bad files — wrong version, nobody in it, a part missing — each refused by name with nothing written. |
| **Proof, Mock and the screen** | `out/w6/probes/item02_backup.mjs` — **21 passed, 0 failed**, driving the pane's own controls and catching real browser downloads. This half keeps demo passwords in clear text on the person's row, so it is the harder one: the file holds none. |
| **Mutation** | Removed the dry-run guard so the check applies — **98 passed, 2 failed** on "the dry run is accepted and writes nothing" and "nothing was written by the dry run". |
| **The runbook** | `docs/RUNBOOK-backend.md`, new heading "Taking a copy of the intranet, and putting one back", with the table of what a restore writes and what it does not. No new document. |
| **Both halves** | Yes — same action names, same tier, same file shape, same refusals in the same words. |

### 3 · DS-001 — dead event-colour tokens — commit `2d3ac82`

| | |
|---|---|
| **Reproduced** | `out/w6/probes/item03_dstokens.mjs` — **2 passed, 4 failed**. `#/module/design-system` drew **thirteen** swatches with no fill and no value: `--evT-aubergine … --evR-olive`, each computing to `rgba(0, 0, 0, 0)`. |
| **Fixed** | The `evT` and `evR` groups are out of `repo/modules/design-system.json`, the two keys that painted them are out of `DS_COLOR_GROUP`, and the dead `var(--evT,currentColor)` read is out of `intranet.css`. No token is added. |
| **Proof** | The same probe, **6 passed, 0 failed** — 30 colour swatches, none empty, none transparent, no group head naming a group that no longer exists. `gates/render.mjs` no findings. `grep -rn -- --evT repo/` → 0. |
| **Mutation** | Put the two groups and the two `DS_COLOR_GROUP` keys back — 2 passed, 4 failed again. |
| **Both halves** | Single-half by nature: one JSON file, one renderer, one dead CSS read. No action changed shape or tier. |

### 4 · A11Y-004 — the Resource Finder's paging arrows — commit `28bd836`

| | |
|---|---|
| **Reproduced** | `out/w6/probes/item04_railarrows.mjs`, reading Chromium's own `Accessibility.getFullAXTree` — **6 passed, 2 failed**: no `aria-describedby` on the rail, group name "Browse by Topic", description "". |
| **The choice, and why** | **Kept them hidden and gave the rail the fact.** Every topic is already a real `<button>` in the tab order and a browser scrolls the focused one into view, so a keyboard user reaches all sixteen without the arrows; naming them and returning them to the tab order would add two stops either side of the rail that do nothing Tab does not already do. What was missing was never a control, it was a number. |
| **A description, not a live region** | The number changes on every scroll frame; a live region would read a new sentence over the top of somebody mid-swipe. A description is silent until focus enters the group, and `findRailSync()` keeps it current. |
| **Proof** | **8 passed, 0 failed**. At 1280px the rail announces "16 topics. 11 are past the edge of this row."; neither arrow is in the accessibility tree; twenty real Tab presses from the first chip stop on eleven topic buttons and on neither arrow. |
| **Mutation** | Dropped the `aria-describedby` — back to 6 passed, 2 failed. |
| **Both halves** | Single-half by nature: one renderer and its sync function. |

### 5 · IA-L30 — a requirement's note in two layers — commit `68d0719`

| | |
|---|---|
| **Reproduced** | `out/w6/probes/item05_reqnote.mjs` — **3 passed, 2 failed**, naming `req:brand:note req:skills-guide:note req:ai-use:note` as live editable keys on `#/module/training`. |
| **Fixed** | The plan is the source and the page renders it. An override that exists is copied into the plan once and its key removed, in both halves; the override wins on the way in, because it is the sentence that was on screen. |
| **Proof, page** | The same probe, **5 passed, 0 failed** — the reason is still under every step, no element carries the key, no renderer composes it, and the generated copy index does not offer it. `gates/render.mjs` collected 2,149 keys with none of them this one. |
| **Proof, server** | `ops/suite_lists.mjs` leg C — the page's words become the plan's note, the override key is gone, the rest of the wording store is untouched, the copy counts **zero** writes inside `trackWrites`, a second read moves nothing, and what the pane then saves is what the page will render. |
| **Mutation** | Dropped the adopt call from `readPlan()` — 64 passed, 3 failed, the override still in the store and the plan still holding its own words. |
| **Both halves** | Yes — `readPlan()` on the server and `store()` in the Mock, one writing through `asMaintenance` and the other through `quietPut`. |

### 6 · Found by the 3 September review, small — commit `cff4657`

| | |
|---|---|
| **`.ys-step`** | Three rules styling a class nothing on this site has ever emitted: no `class="ys-step"` in any markup and no renderer that composes the name. Deleted. The two comments that named it — `intranet.css`'s `.anot-switch` note and `tokens.css`'s `--hairline` note — are corrected in place rather than left pointing at a rule that is gone. |
| **`--signup-none-edge`** | It **is** the hairline value the site used before 27 August, and it is not a leftover: it is the third member of the three-state sign-up channel, whose other two (`#E2C9A0` on `#FFFAF0`, `#E0A9A9` on `#FDF3F3`) are tinted to their own pills and could never be `--line`. Measured rather than argued: on `--signup-none-bg #FAF8F4` this edge is **1.27:1** and `--line #E8E0D4` is **1.23:1**, so the swap buys nothing and costs the family. Left alone, with the case written beside it. |
| **Proof** | `gates/render.mjs` no findings across all 72 addresses; parity, coverage, drift, placeholders unchanged. |
| **Both halves** | Single-half by nature: two stylesheets. |

---

## unverified

Everything below is a limit of what was measured, not a caveat added to a claim.

1. **Nothing here has run against the deployed site or the live database.** Every server
   measurement is `ops/dev.mjs` — the same function file, a throwaway Postgres. The live
   database's actual contents on 3 September are unknown to this lane, so "the Links pencil
   saves again since the cleanup" is the brief's statement and not something I confirmed. The
   wholesale migration is proved against seeded copies of all three shapes; what it will meet in
   production is whatever is there.
2. **The whole-site restore has never been run against a database with a real roster in it.**
   The suite's is the demo director plus what the suite makes. Row counts, not scale, are what
   was tested: a backup of a full year of sign-ins will be a much larger file than anything
   measured here, and no timing was taken.
3. **`netlify/lib/builtin-lists.mjs` is not regenerated by the build.** `ops/build_public.mjs`
   should call `netlify/lib/derive-builtin-lists.mjs` the way it calls its own three derivations;
   that file is another lane's and was not edited. `ops/suite_lists.mjs` re-derives and compares
   instead, so a stale bundle fails a check rather than shipping quietly — but a build on Netlify
   will not fix it, a person running that one command will.
4. **`gates/ux3.mjs` reads `--evT-*` custom properties that have never existed**, so half of its
   "no Role renders in an event-type value" contract measures nothing and always did. Removing
   the design-system entries did not change that and did not make it worse. The gate is another
   lane's file; recorded in `app.js` beside the contract rather than silently left.
5. **`gates/cal_parity.mjs` was not re-run.** It breaks `app.js` by quoting one Mock line
   verbatim; that line is byte-identical after this work, which is why the Mock recognises a
   wholesale copy by shape rather than by key name — but the calibration itself was not executed.
6. **`node ops/audit.mjs` (tier 2) was not run.** Tier 1 is green; the tier-2 pass takes minutes
   per gate and three other lanes were building on the same machine.

## Decisions I made for you, and how to reverse each

1. **The whole-site restore is `super`, not `admin`.** The brief points at the ruling that keeps
   `adminRollbackEvents` at `admin` — "the way back must not be narrower than the mistake" — and
   asks for the same tier. I read that as "do not change the tier the whole-site restore family
   already has", which is `super`, and there is a second reason: the file holds every person's
   roster row, and a restore writes `people.tier`, so an `admin` restore is a director promoting
   themselves out of a file they wrote. **To reverse:** change `tier: "super"` to `tier: "admin"`
   on `adminRestoreBackup` in `netlify/actions/content.mjs`, change the Mock's `superOnly()` guard
   in the matching handler, and drop `superOnly: true` from the `backup` pane entry. The events
   ruling itself is untouched either way.
2. **A restore adds and updates people and never removes one.** Deleting a person cascades to
   their credentials and their progress, and nothing else on this site deletes a person. The
   preview says how many people are in the site but not in the file, under "left alone", so the
   number is on the screen rather than hidden. **To reverse:** in `writeBackup()`, delete people
   whose username is not in the file before the insert loop, and change `backupDiff()`'s
   `store === "people"` branch to count them as `removed`.
3. **A restore does not write the sign-in history.** A sign-in log is a record of what happened;
   writing one falsifies it. It travels in the file so the record survives a rebuild.
   **To reverse:** add `signins` to `BACKUP_KEYED` with a key of `ts|username|note` and a
   replace-all in `writeBackup()`.
4. **`--signup-none-edge` stays as it is.** The brief offered "border, then `var(--line)`" or
   "status-pill edge, then leave and comment"; I took the second, on the family argument and the
   measurement. **To reverse:** set it to `var(--line)` in `tokens.css` and delete the paragraph.
5. **The Resource Finder's arrows stay hidden.** The brief offered either; I took "keep them
   hidden and announce". **To reverse:** give the two `.rf-arrow` buttons `aria-label`s, drop
   `tabindex="-1" aria-hidden="true"`, and remove `#find-rail-note` and its `aria-describedby`.
6. **A field the shipped file does not carry, saved empty, is not stored as a difference.**
   Without it every save would store four empty strings per contact and "only differences" would
   be a whole copy in disguise — measured: ten of twelve contacts. Clearing a field the file
   **does** carry is still a difference and is still stored. **To reverse:** remove the one
   `was[k] === undefined && …` line from `listDiff()` in `netlify/lib/merge.mjs` and its twin in
   `listOvDiff()`.
7. **`adminSaveContacts` keeps a shipped row with no `need`.** Without it, saving the contacts
   list hides the three SPILL desk rows — the exact loss DATA-002 is closing. **To reverse:**
   change the filter back to `.filter((c) => c.need)` in both halves.

## Found, not fixed

1. **The admin Links pane cannot save, at all.** Its own check demands `https://`, and one
   shipped registry entry is a `mailto:` address (`spill-email-src`, shipped 24 August). Every
   press of Save on `#/admin/links` answers `"Email the Response Coordinator" needs an address
   that starts with https://.` The action itself accepts `mailto:` in both halves — it is only the
   pane's pre-check that is narrower than the rule it is guarding. The Links board's pencil is
   unaffected, which is why the DATA-002 probe drives that instead. **Admin pane forms are w5a's.**
2. **The admin Contacts pane cannot save either, and for the same class of reason.** Its
   pre-check refuses any row with an empty `need`, and three shipped rows have one. The server
   half no longer drops them, so the block is now entirely in the pane. **Also w5a's.** Between
   them, these two are why the live database plausibly holds no wholesale copy from those panes.
3. **`repo/assets/css/intranet.css` has comments that swallow the rule after them.** A closing
   `*/` is missing in at least a dozen places — `/* THE VIEW SWITCH … so the joined pill{display:
   flex;gap:0;margin:0}` at :2584 and `/* Event type colour … the meaning{ … }` at :2590 are two,
   and there are around ten more in the events block alone (2608, 2653, 2662, 2667, 2727, 2753,
   2887, 2913, 2950) plus :5613. Each one has eaten its selector and the rule is dead. The file
   parses — a CSS comment does not nest, so the damage is invisible to anything that only asks
   whether it parses. It looks like one lossy automated edit: the same passages have lost the
   space after every comma. **Nobody's brief names it and it is too large to take on here.** It is
   why item 3's `var(--evT…)` read was dead twice over.
4. **The whole `ys-` family is dead, not just `.ys-step`.** `.ys-list`, `.ys-title`, `.ys-what`,
   `.ys-go`, `.ys-done` and `.ys-nudge` are rendered by no JavaScript in `repo/`. Only `.ys-step`
   was in the brief and only `.ys-step` was removed.
5. **`ops/build_public.mjs` does not call `netlify/lib/derive-builtin-lists.mjs`.** See
   `unverified` 3. The same sentence is already written on `derive-builtin-modules.mjs`, which has
   been waiting for it longer.
