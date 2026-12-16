# Lane F2 — the seam: reversibility, and the saves behind it

**Tree `/home/claude/f2`, branch `lane-f2`, base commit `060074a` ("Base: integration tip
1b527e4") — the base the brief names as `1b527e4`, which is what that commit records.** Six
commits on top. `node ops/check.mjs` ends `everything passed — this is worth a deploy`.
`MAP.md` was regenerated locally with `python3 tools/make_map.py` and is left uncommitted.

| | |
|---|---|
| Commits | `028770b` `8a46f50` `ad96bbc` `d36f127` `adeac51` `47d3826` |
| Patches | `out/f2/patches/` — six |
| Evidence | `out/f2/evidence/` — every run recorded, none committed |
| Final check | 40 checks, 0 FAIL, `everything passed — this is worth a deploy` |
| Gates | parity clean (0 P0, 0 P1) · coverage **266** P1 against a 268 baseline · placeholders 2 P1, unchanged |

---

## Item 1 — [DECISIVE] no migration deletes what it migrated from, and none runs on a member's read

**Commit `028770b`.** Contract rules 1 and 2.

**Reproduced first.** `out/f2/evidence/01-repro-server.txt` drives the real routes against a
throwaway database:

```
1a · a member's page load deletes the wholesale key
  before the read   linkRegistry = {"entries":[{"id":"public-site",…
  after  the read   linkRegistry = null
  VERDICT: the old key is deleted on a MEMBER's read: YES — rules 1 and 2 both broken
1b · a director's edit under the batch is invisible to the pre-batch reader
  VERDICT: after a revert the pre-batch reader reads linkRegistry and gets NOTHING
1c · training.mjs deletes every req:<id>:note on a member's read
  before: {"app:home:title":"Home","req:compliance:note":"THE WORDS ONLY THE PAGE COULD SEE"}
  after : {"app:home:title":"Home"}
```

`03-repro-mock.txt` reproduces both in a browser against the demo store: the wholesale copy is
overwritten in place on the first sign-in, and the `req:` override is deleted.

**Fixed.**

* `listOverrides()` reads the override map first and a wholesale copy second, converts the copy
  **in memory**, stores nothing and removes nothing. No `asMaintenance`, because there is no
  write at all.
* `saveListOverrides()` — a director's write, which is where a migration belongs — stores the
  map **and, beside it, a compatibility copy** of the list under the old key, in the shape a
  build published before 3 September reads. That is what makes the release reversible.
* `training.mjs` folds a `req:<id>:note` override over the plan on read, writing nothing. The
  only thing that removes one is `dropReqNoteOverrides()`, called after
  `adminSaveTrainingPlan` has stored the plan — a director rewriting that exact sentence, whose
  words then live in the plan, which is what both builds fall back to.
* The Mock keeps two slots per list (`links_ov` beside `linkRegistry`, and so on), reads them in
  the same order, converts nothing on a read, and its site restore point now carries both. It
  also stops deleting `req:` keys in `store()`.

**Proof — the round trip, run.** `out/f2/evidence/22-roundtrip-final.txt`, **12 passed, 0
failed**: apply, edit as a director (rename a link, add one, take one off, reword a contact, add
one, remove one, retitle a workshop, hide one, rewrite a requirement's reason in the pane), then
read the same database through the pre-batch reading code, then save under it and roll forward.

```
STEP 3 — does the pre-batch reader see every edit?
  ok   links · the renamed link keeps its new label
  ok   links · the link the director added is there
  ok   links · the link the director took off the site is off it
  ok   links · the order the director set is the order stored
  ok   contacts · the reworded need keeps its new words
  ok   contacts · the SPILL desk and the injury row are still there
  ok   workshops · the hidden workshop is flagged hidden for the old renderer
  ok   training · the reason the director rewrote is what the pre-batch page renders
STEP 4 — a Save under the REVERTED code, then rolling forward again
  ok   rolling forward does NOT destroy the edits made under the release
```

`ops/suite_lists.mjs` carries the same proof as a committed check: leg B now asserts the old key
is **left where it is** and that the read stored nothing at all, and a new leg B2 edits as a
director and reads back through the pre-batch reader.

**Mutation** (`05-mutations-item1.txt`), each under its own name:

| Mutation | Result |
|---|---|
| the migration deletes the old key again | 8 failed — "the old contacts_list key is LEFT WHERE IT IS", ×3 lists, plus the edit-log assertion |
| a save stops writing the compatibility copy | 6 failed — "the PRE-RELEASE reader, reading only *, sees the edit", ×3 |
| the note fold deletes the override key again | 3 failed — "the page override is STILL THERE — a read removes nothing" |

**Both halves** — `netlify/actions/content.mjs`, `netlify/actions/training.mjs` and the Mock in
`repo/assets/js/app.js`. `gates/parity.mjs` clean.

---

## Item 2 — Remove on the Link Registry (finding 5)

**Commit `8a46f50`.** Contract rule 5.

**Reproduced** (`01-repro-server.txt`): "the pane pressed Remove on *Canva Templates* and saved.
ok = true · stored hidden set: {} · VERDICT: the row is back on the site, not hidden: YES — a
no-op under *Changes Saved*".

**Fixed.** `adminSaveLinks` no longer replaces `ov.hidden` with the previously stored set;
`saveListOverrides` has lost the `keepHidden` argument entirely. His 15 August ruling still
holds where it always did — the loop above restores every carried row's flag from storage, so
this action still cannot **un**-hide. The pane keeps a hidden row on the list, marked
"· hidden from the site", with a sentence saying a super admin can put it back; the button says
**Hide** on a row the site ships and **Remove** on a row a director added; and the pane repaints
from what the server stored.

**Proof.** `08-suite-lists-item2.txt` — a new leg B3 in `ops/suite_lists.mjs`, seven assertions
including "an admin-tier save still cannot un-hide it" and "a row a director ADDED and then
removed is gone, not hidden". `09-pane-links-after.txt` drives the pane in a browser: the button
reads "Hide", the row stays marked across a save and a revisit, and the member's Links page
paints 27 links and no longer names the hidden one. `23-links-editor.txt` drives the super
admin's *Which links appear* dialog, which calls this action: hide and un-hide both still work.

**Mutation** (`10-mutation-item2.txt`): putting the hidden-set replacement back — 3 failed,
"and it records the hide the Remove made".

**Both halves.**

---

## Item 3 — the floor under a save that stores differences (finding 6)

**Commit `ad96bbc`.** Contract rule 3.

**Reproduced** (`01-repro-server.txt`):

```
adminSaveContacts([]) → ok = true
hidden ids: ["c1","c2","c3","c5","c6","c8","c9","c12","c13","c14","c15","c16"]
contacts still showing site-wide: 0 of 12
the injury row c12 and the SPILL desk c14: [["c12",true],["c14",true]]
a SHORT contacts save (1 row) → ok = true  hides 11 shipped rows
```

**Fixed.** A shared `listFloor()` runs before every save of the three lists. A row that is
showing, is missing from the save, and is named by nobody is refused — by count and by name. A
row comes off the site by being **named**: `remove: [id]`, which is what the panes' Remove and
Hide send and what the two CSV importers send for the rows their sheet dropped. At least one row
shows afterwards, on all three lists; contacts never had that rule. Only a shipped id is ever
flagged hidden. An empty list is answered by the floor rather than "Nothing to save.", so a
director meets one sentence for one mistake.

**Proof.** `11-suite-lists-item3.txt` — a new leg B4 running the whole rule over all three lists,
plus "the SPILL desk and the work-injury row are showing" after it.
`12-pane-contacts-after.txt` drives the pane: one Remove takes one row off; emptying the list is
refused with "Unable to Save. Leave at least one contact showing." — the Mock's own half of the
rule.

**Mutation** (`13-mutation-item3.txt`): taking the floor back out of `adminSaveContacts` — 8
failed.

**Both halves.** The floor also found four of this repo's own probes doing what finding 6
describes; see commit `47d3826` below.

---

## Item 4 — order is a field in the override map (finding 7)

**Commit `d36f127`.** Contract rule 4.

**Reproduced** (`01-repro-server.txt`): "sent `[c2,c1,c3,c5]` … read back `[c1,c2,c3,c5]` —
VERDICT: the order snaps back: YES — Move Up did nothing", and the same on links.

**Fixed.** The map gains an `order` field, stored **only** when the saved sequence differs from
the one the merge would produce anyway — so a save that moved nothing still stores nothing.
`mergeList` emits the stored arrangement first and everything it does not name after, in the
file's own order, so a row a commit adds to a module JSON still arrives with no database change.
The Links pane sends every row in the order they are on screen and validates the rows that show.

**Proof.** `14-suite-lists-item4.txt` — a new leg B5 over all three lists, including "a row a
commit adds to the file still arrives, after the arrangement" and "moving it back leaves no
arrangement stored". `16-pane-order-after.txt` drives both panes in a browser: the order survives
the save and the next visit, the Links pane repaints, and the member's Links page paints the
moved link first.

**Mutation** (`17-mutations-item4.txt`): not recording the arrangement — 6 failed; ignoring it on
the way out — 3 failed.

**Both halves**, plus `netlify/lib/merge.mjs`.

---

## Item 5 — the requirement's reason gets its copy key back (finding 16)

**Commit `adeac51`.**

**Reproduced** (`02-repro-page.txt`), in a browser on `#/module/training`:

```
  req=brand         data-edit="auto:module/training:div2>div2>div2>div>p"
  req=skills-guide  data-edit="auto:module/training:div2>div2>div3>div>p"
  req=ai-use        data-edit="auto:module/training:div2>div2>div4>div>p"
  the sibling .req-due carries data-nostamp: true
  VERDICT: reasons stamped with a POSITIONAL auto key: 3 of 3
```

**Fixed.** `ed("req:" + r.id + ":note", r.note, "p", "step-reason")` is back. It is safe to have
back because item 1 made the two layers one fact. The pane's own save also refreshes this
browser's edit layer, because the key the server had just dropped was still in memory here.

**Proof.** `18-req-note-after.txt`: every reason carries its own requirement's key; a rewrite on
the page is what the pane's Description field reads; a rewrite in the pane is what the page
renders, under the same key. `20-suite-lists-item5.txt` adds two committed source assertions
about the call site, and leg C proves both directions on the server.

**Mutation** (`19-mutation-item5.txt`): putting the bare paragraph back — the browser run goes
false on all three, with the page showing one sentence under a positional key while the pane
shows another; and the named check fails 2.

**Both halves** — the renderer is client-side; the server and Mock halves of the fold were item 1.

---

## unverified

1. **The pre-batch reader is a reconstruction, not the real old file.** This worktree's base
   *is* the batch tip, so the 54 commits cannot be reverted here and the old code cannot be run.
   `out/f2/evidence/roundtrip.mjs` writes the pre-batch reader out literally from the code the
   preflight review quotes — `kvGet("linkRegistry")`, `kvGet("contacts_list")`,
   `kvGet("workshops")`, the answer replacing the shipped file, and
   `ed("req:<id>:note", plan.note)`. **Somebody should run this round trip once against a real
   checkout of the pre-batch tree before the push.** It is the one assertion in this lane that
   rests on a reading of the review rather than on running the code it describes.
2. **Nothing ran against the live site or a real Postgres.** Everything is PGlite in-process or
   `ops/dev.mjs` on 8902. The HTTP driver's per-statement behaviour, the function execution
   limit and the 1 MB body ceiling are untouched by this lane and untested by it.
3. **`ops/audit.mjs` (tier 2) was not run** — only `ops/check.mjs`, which is what the brief asks
   for. The audit's own runner classifies a crash as `ok` (finding 4), which is lane F4's.
4. **The floor's unnamed-absence branch is not reachable from any pane any more**, which is the
   point of the fix, so in the browser it is proved only by the branch beside it
   (leave-one-showing). The unnamed branch is driven on the server, over all three lists, in
   leg B4.
5. **The compatibility copy's effect on a whole-site backup was measured, not tested end to
   end** — about 22 KB and three more kv rows. `adminSiteBackup` and `adminRestoreBackup` are
   lane F1's, and both already carry the old and new keys in `SITE_STORES`.
6. **A director editing a requirement's reason on the page while another director edits it in
   the pane** was not driven. The two writes go to different stores and the second read wins;
   nothing in this lane makes that worse, and nothing in it makes it better.

---

## Decisions I made for you, and how to reverse each

1. **A save now writes the list twice — the override map, and a compatibility copy under the old
   key.** This is what makes the release reversible, and it is a real cost: about 22 KB more in
   the database and in every backup, and one more `kvSet` per save. *To reverse:* delete the
   `writeCompatCopy()` call in `saveListOverrides()` (and `mockListSetOv`'s tail). Reversibility
   goes with it, so do not do this until the old keys are removed deliberately, which is the
   separate later step nobody takes today.
2. **Precedence flipped: the override map now wins over a wholesale copy.** Yesterday's code had
   it the other way round. The consequence, stated plainly: a Save made while this release is
   **rolled back** writes only the old key, and rolling forward again does not carry it — the
   map wins. Nothing is destroyed (the round trip's step 4 asserts that), but that one edit is
   not adopted. *To reverse for one list:* clear its `*_ov` key and the next read takes the
   wholesale copy. *To reverse in code:* swap the two reads in `listOverrides()` — but then a
   restore of a post-3-September backup would prefer whichever copy is older.
3. **`adminSaveLinks` may now hide by absence, which his 15 August ruling forbade.** It still
   cannot un-hide. Without this, Remove on the Link Registry has no working implementation at
   admin tier at all, which is finding 5. *To reverse:* put `keepHidden` back and give the pane
   a super-only Remove instead.
4. **The refusal message when a save would hide rows nobody named is one sentence for all three
   lists**, `srv:lists:absent-with-no-remove`, rather than three. *To reverse:* split the key
   three ways in `listFloor()` and its Mock twin.
5. **An empty list is no longer "Nothing to save." on links and workshops** — it is the floor's
   sentence, which says what would have come off. "Nothing to save." now means a body carrying
   no list at all. *To reverse:* restore the `|| !length` half of each guard.
6. **A requirement's reason is editable on the page again.** It could have been closed the other
   way, with `data-nostamp`, making the pane the only place to edit it. The brief asked for the
   key, and the two-layer risk is closed by the fold rather than by taking the control away.
   *To reverse:* replace the `ed(…)` call with a `<p class="step-reason" data-nostamp>` and drop
   the two source assertions in `ops/suite_lists.mjs` leg C.
7. **`adminSaveTrainingPlan` removes a `req:<id>:note` override key.** It is the only removal
   anywhere in this lane. It is safe because the words the director just typed are in the plan
   in the same request, and the plan's note is what both builds fall back to. *To reverse:*
   delete the `dropReqNoteOverrides(noteIds)` call — the page then keeps showing the old
   sentence over the new one, which is the bug.
8. **The Mock's site restore point now names this half's own slots** — `contacts`, `workshops`
   and the three `_ov` keys. It listed `contacts_list`, a name this half has never used, so that
   entry read as null every time and neither list was ever in a demo restore point.
   *To reverse:* restore the old `STORES` array in `repo/assets/js/app.js`.
9. **The four probes in commit `47d3826` were changed rather than exempted.** Each was sending a
   registry of one row, which under DATA-002 hides seventy-five links. *To reverse:* revert that
   commit and add an exemption to the floor instead — which would be a limit with a hole in it.

---

## Found, not fixed

1. **`ensureBuiltInTraining()` deletes plan rows on an ordinary member's read**
   (`netlify/actions/training.mjs`, the `fromRoster` loop). It is the same shape as the two the
   review named — a migration that deletes, on the read path — for the four requirements the
   deleted roster importer created. It is not in this brief's item 1, which names
   `training.mjs:400-419`, and the review did not raise it. Survivable, because a revert simply
   would not show those rows; still a bucket a revert cannot put back.
2. **The Mock's whole-site restore point still does not carry `resources` versions or the
   `spillDesk`, `weeklyMeetings`, `eventImages` and `areaContent` stores** that the server's
   `SITE_STORES` does not carry either. Out of scope; named because I was in that list.
3. **A contacts row whose id does not match `^c\d+$` is re-minted by `adminSaveContacts`**, so
   its old id looks to the floor like a row being taken off the site. The CSV importer names
   those ids, so it is fine; a future caller that does not would meet a refusal it did not
   expect. Noted in `ops/suite_lists.mjs` where the suite's own seed had to learn it.
4. **`gates/coverage.mjs` reads a `fmt()` default out of the call site literally**, so a message
   written as two string halves joined with `+` counts as uncovered copy. I wrote one that way
   and joined it back into one literal. Nothing else in either half does this today.
5. **The 1 MB request body and the whole-site restore (findings 1, 2, 8, 13) are untouched.**
   Lane F1's. This lane made the backup about 22 KB larger, which is recorded in `CONTRACT.md`.

---

## The row I appended to CONTRACT.md

> A compatibility copy of each of the three editable lists, written beside its override map on
> every director's save so this release can be backed out · about 22 KB across `contacts_list`,
> `linkRegistry` and `workshops` (3.0, 13.6 and 5.1 KB of shipped rows, measured 4 September
> 2026) · `netlify/actions/content.mjs` writeCompatCopy(), and its twin mockListSetOv() in
> `repo/assets/js/app.js` · lane f2 · 4 September 2026. It is not a new limit, but it lands
> inside two that other lanes own: the 1 MB request body the whole-site restore already exceeds,
> and the size of the backup file itself. Removing the old key is the separate, later step that
> takes it back out again, and it is deliberately not taken here.
