# Porting his 1,144 uncommitted lines into the verified series

Written 4 September 2026, against `final-20260904` at `0be893f` (87 commits over `base-his2`).
Five commits, one per item. Nothing else in his diff was applied.

His diff: `/home/claude/w/out/fix3/his.patch` (copy of
`…/_xfer/rescue/uncommitted-20260904.patch`). The read-only analysis that settled what is
duplicated and what is unique: `/home/claude/cmp/COMPARISON.md`.

| # | commit | what it gives a member or a director |
|---|---|---|
| 1 | `23ded60` | a link or contact whose id is an ordinary JavaScript name appears on the page |
| 2 | `a3c369d` | a reason reworded on the page reads back as the words that were typed |
| 3 | `6e74b83` | a reason cleared on the page stays cleared |
| 4 | `d643599` | a link a commit adds at the top of the registry reads at the top of the page |
| 5 | `0df5a96` | the nine things an arrangement has to survive are asserted |

---

## 1 · The prototype-name divergence in the Mock — `23ded60`

**Unique to his tree.** `netlify/lib/merge.mjs` holds its "have I already taken this row" sets
in `new Set()`. The Mock and client half in `repo/assets/js/app.js` held the same sets in a
plain `{}` — `seen` in `listOvDiffRows()` and, after the series' own `48e7057` rewrite,
`picked` in `listOvMerge()`. A plain object inherits `Object.prototype`, so `seen["toString"]`
is a function and answers truthy before anything has been seen, and the same for `valueOf`,
`hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable`, `toLocaleString` and `__proto__`.
The row was read as a duplicate and dropped on the browser half while the server kept it. It
is reachable: a link's id is `cell(iId) || slug(label)` in `adminImportLinks`, in both halves,
neither of which looks at the id. Nothing in the series touched it — the single live
divergence between the two halves in his whole diff.

**Ported.** Both lines are `Object.create(null)`, which is his fix. `hidden`/`hide` on the same
lines stay plain objects deliberately, and the comment says why: they are plain objects on the
server too and both halves read them identically, so changing one half would open a divergence
rather than close one.

**Proof — a real differential run.** `ops/p19_listparity.mjs`, new, lifts the browser's list
helpers out of the shipped source and runs them beside the server's over a built corpus. The id
pool contains `__proto__`, `constructor`, `prototype`, `toString`, `hasOwnProperty`, `valueOf`,
`isPrototypeOf`, `propertyIsEnumerable` and `toLocaleString` beside ordinary ids; saves carry
duplicates, hides, drops, additions and reorders; and every map either half produces is read
back by both halves against the file as it stands **and** against a file a deploy has moved.
Fixed seed, 60,000 scenarios, 8 comparisons each.

```
before   489,298 of 600,000 compared cases disagreed with netlify/lib/merge.mjs
after    0 of 600,000  —  17 passed, 0 failed
```

Registered in `ops/check.mjs`'s source pass in the same edit as the file.

**Mutation.** Reverting `picked` alone: 396,356 of 600,000 disagreed, and the run reddens under
`the two halves agree on every one of 600,000 compared cases`, `a row whose id is `toString` is
painted by the browser, not dropped`, `and the server and the browser paint the same rows in the
same order`, `and one reorder of it stores one arrangement, not two`, and the four named rows
`hasOwnProperty`, `valueOf`, `constructor`, `__proto__`. Reverting both lines: 489,298.

**Found by the run and deliberately NOT fixed.** With duplicate ids allowed in the *shipped*
list, 28,360 of 600,000 cases still disagreed, all of them one difference: the server's
`diffRows()` builds `new Map(rows.map(…))`, where a repeated key keeps the **last** row, while
the browser's `listOvDiffRows()` and the server's own `mergeList()` both keep the **first**.
That is the server disagreeing with itself on a live data path, not a Mock divergence; settling
it is a change to both halves with its own evidence, and it is out of this pass's scope. The
generator therefore models a module JSON as it actually is — authored, unique-id (12 contacts,
75 links, 4 workshops, no duplicate) — and the file's header records the measurement so nobody
thinks the corpus was shaped to hide something. Saved lists still carry duplicates.

---

## 2 · `noteFromPage()` — `a3c369d`

**Unique to his tree.** Nothing in the series flattens a page edit. The page draws the reason
through `ed("req:<id>:note", …)`, which escapes, and `repo/assets/js/editor.js` records an
in-page edit as `el.innerHTML` — so what comes back is the escape, not the sentence. The
shipped `brand` note is `Review Badger Supports Brand & Style Basics`; one edit on the page
made that `…Brand &amp; Style…`, the series' fold handed that to the training pane's
Description box and, on the next pane save, into `plan.note`, where `ed()` escaped it again. An
in-page edit can carry markup too, because a browser toolbar can bold a word.

**Ported** to `netlify/actions/training.mjs` and mirrored as `mockNoteFromPage()` in
`repo/assets/js/app.js`: tags out (the inline ones vanish so `Read the <b>policy</b>.` does not
become `Read the policy .`, every other tag becomes one space so `Do this.<br>Then that.` does
not run together), the six entities `ed()` and contenteditable produce decoded in **one** pass,
then `sanitizeHTML().slice(0, 2000)` and a whitespace collapse. The one-pass rule is his and is
load-bearing: a director who deliberately types `&quot;` on the page gets those six characters
back, exactly as they would from the pane, because an escaped `&amp;` and a typed `&amp;` are
the same seven bytes and a silent rewrite of somebody's words is not a repair.

**Proof.** Reproduced first against the series tree with the tests added: **21 failed**,
including `an ampersand that came back escaped from the page is a plain `&` again` printing
`"Review Badger Supports Brand &amp; Style Basics"`. After: **182 passed, 0 failed** on a fresh
rig. The tests drive the real `trainingPlan` route for the ampersand, the toolbar's tags, the
`<br>`, the contenteditable `<div>`, the one-pass decode, a `&lt;script&gt;` the decode brings
back, the non-breaking space, the fixed point over three folds, and the 2,000 cap — then LIFT
BOTH FLATTENERS out of the two shipped sources and run them over one 18-case corpus, each case
folded twice, with the server's `sanitizeHTML` held constant.

**Mutation.** Decoding the entities twice instead of once — his rejected alternative — reddens
`the decode is ONE pass: `&amp;quot;` becomes `&quot;` and stops there` (printing
`"She said \"yes\"."`) and, separately, `the two halves flatten all 18 cases to the same bytes,
twice over`.

---

## 3 · Blank-note-as-deletion — `6e74b83`

**Unique to his tree.** The series' fold kept `|| !String(body).trim()`, so clearing the reason
on the page was ignored and the old words repainted.

**Ported**, both halves: `body == null` and nothing else. The pane means the opposite by the
same gesture — `adminSaveTrainingPlan` stores a blank note as written — and two doors into one
stored sentence cannot mean different things by an empty box. His own concession is carried in
the comment and asserted in the suite rather than left to be discovered: `allDefs()` and
`resolveFor()` resolve a note as `entry.note || def.note`, so a cleared sentence falls back to
the shipped definition's words for a built-in that has some (`brand` does, `compliance` does
not) — through **either** door, which is the sense in which the two now agree. Making a blank
stick needs `adminImportTrainingPlan`'s "an absent cell is unmentioned, not blank" rule first,
or the next spreadsheet upload blanks every note on the site.

**Proof.** Reproduced against the tree with item 2 already in it: **4 failed**, `clearing the
reason on the page clears it, instead of repainting the old words` printing `"the plan's own
note"`. After: **189 passed, 0 failed**.

**Mutation.** Restoring the refusal as `|| body === ""` reddens that line and the two that read
the requirement back off the resolved list.

---

## 4 · Top/mid-file insert placement, with the series' hidden-row rule kept — `d643599`

**Unique to his tree.** The series' `mergeList()` put the stored arrangement first and then
every row it does not name after it, in the file's own order. A link added at the top of
`repo/modules/link-registry.json` therefore read at position 76 on any site whose director had
ever pressed Move Up.

**Ported**, both halves: his three-bucket walk. A row the file ships **before** every ranked row
goes to the front, one it ships **after** every ranked row goes to the back, and one **between**
two of them follows the ranked row it was shipped behind, wherever the director has since moved
that row to. Both single rules are wrong at one end, and the comment says which end.

**And the series' hidden-row rule is kept**, where his diff is wrong and `48e7057` is right: the
Links pane paints hidden rows and Move Up can move them, so the save carries every row on screen
— `var sending = reg.entries;` — because a row left out of the save is a row left out of the
arrangement, and on the next read it would come back somewhere the director did not put it. The
two are proved in one test, because they have to hold at once.

**Proof.** Reproduced first: `a row a commit inserts at the TOP of the file reads FIRST` failed
with the new row at position 76, and the mid-file insert at 75 — while the four hidden-row
assertions already passed, which is the half not to break. After: **202 passed, 0 failed**,
`B5`'s own `and a row a commit adds to the file still arrives, after the arrangement` included.
`ops/p19_listparity.mjs` still agrees on all 600,000 compared cases, half of which read a stored
map back against a file a deploy has moved — so the two halves got one placement, not two.

**Mutations.** Putting the unnamed rows back at the end reddens the top-insert and mid-insert
lines with the same position numbers as the reproduction. Filtering hidden rows out of the Links
save reddens `and the Links pane still sends EVERY row it is showing, hidden ones included`.

---

## 5 · His nine test assertions — `0df5a96`

Two of the nine — the mid-file insert and the top-of-file insert — landed with the placement
they prove, in `d643599`. The other seven are here, and every case the series already had is
kept:

| assertion | mutation that reddens it |
|---|---|
| a row a commit REMOVES does not break the arrangement | `mergeList` stops skipping a name the file no longer has |
| and there is no hole in it where the removed id used to be | the same |
| an arrangement stale in BOTH directions at once loses nothing | the same, and separately: a row the arrangement does not name is dropped |
| the whole store is still a fraction of the list it describes | the store keeps whole rows again — 15,634 B of override against 13,572 B of list |
| the client's own `listOvIsMap()` still tests `/v\.v === 2/` | `listOvIsMap()` stops testing it |
| an override map with NO order reads in the FILE's order | the no-order branch stops emitting the file's own order |
| a reordered wholesale copy migrates with the order kept | the order is written only when absence means a hide |

The version marker is asserted twice — `ov.v === 2` on what the save wrote, and the source read
of `v.v === 2` in `app.js` — because if that line changes shape, the argument for not bumping
has changed with it and somebody has to look. `B6`'s stored map is now a real one, with a row
reworded and a row taken off the site under the arrangement, so the legacy assertion has
something to be about. The no-hole line is asserted on the **rows**, not their ids, because
reading the ids is exactly what would crash, and a check that crashed reads like a check that
found nothing.

**Proof.** 218 passed, 0 failed on a fresh rig. Seven mutations, each reddening the line it
belongs to.

---

## What is in his diff and was deliberately NOT ported

- **`merge.mjs` — `orderIfMoved()` as a named helper, with `kept` and `out.order`.** The series
  already does exactly this inline in `diffRows()` under the name `seq`; behaviour identical,
  including through `listMigrate`. A rename is not a port.
- **`merge.mjs` — `applyOrder()` as a separate function taking rows.** The algorithm is ported
  verbatim in behaviour, inline in `mergeList()` and walking ids rather than row objects,
  because the series' `mergeList` already builds `byId` and `natural` and a second row-walking
  helper would be a second copy of that.
- **`merge.mjs` — the "THE TWO ARE NOT LEVEL … THE HALF THAT IS HERE IS INERT, AND IT IS WORSE
  THAN INERT: IT ERASES ITSELF" paragraph.** It describes a tree in which the `app.js` mirror is
  absent. Neither his diff nor the series is that tree; it would be stale the day it landed.
- **`merge.mjs` — the rejected `at:`/`index:` alternative and the "an order is a value, not an
  address" argument.** The series' header already carries the id-not-position ruling that these
  defend, in its own shorter words. The one part of that prose that was load-bearing and missing
  — the two-edges argument for keeping the placement rules apart — is ported into `mergeList()`,
  and the measured 990 B / 13.5 KB figure is now an assertion rather than a sentence.
- **`app.js` — `listOrderIfMoved()` and the `kept`/`out.order` mirror.** Already shipped by the
  series' `48e7057`, with the same "only when it differs" rule.
- **`app.js` — the `.step-reason` keyed render and its long comment.** Already in the series
  byte-identical (`d16ab29`), which additionally refreshes this browser's edit layer on the
  pane's own save — something his own note lists as owed.
- **`training.mjs` — the whole `adoptReqNoteOverrides()` rewrite (adopt → write → delete).** The
  series deleted that function in `bd8e17c` and replaced it with a pure fold. Porting the
  rewrite would put a migration back on a member's read.
- **`training.mjs` (b) — the two narrow `jsonb` writes replacing `kvSet("overrides", ov)`, and
  the plan-first ordering.** A correct fix for a whole-bucket clobber that no longer exists: the
  series' fold writes nothing at all on a read, which also keeps the release backable-out
  (shared contract rules 1 and 2). A read that writes nothing beats a read that writes narrowly.
- **`training.mjs` — the `writes` array and the `had !== note` "only a real change is written"
  guard.** Nothing is written on a read, so there is nothing to guard.
- **`training.mjs` (c) — the false "somebody else changed this" analysis, which he documents as
  unclosable in that file.** The series takes the fourth way he did not have at his base: it
  never removes the key on a read, so `mergeBucket()` never sees a base pointing at an absent
  key. Porting the paragraph would document a dialog that no longer fires.
- **`suite_lists.mjs` — "a save that moved nothing stores no order", the reorder round trip,
  "putting the order back removes the field", and the appended-row case.** The series' leg B5
  covers all four, for all three list kinds rather than contacts or links alone. His versions
  were dropped in favour of the wider ones already there.
- **`suite_lists.mjs` — his leg A driving the DATA-009 battery over HTTP.** The reorder round
  trip is already driven over the rig in leg A and through the real routes in B5. The
  file-moves-under-a-stored-order battery needs a shipped list a deploy WOULD have produced, and
  the shipped file cannot be edited at runtime — so it is in-process, in B6, which is where the
  series already puts that technique.

## What is left dirty in the working tree, on purpose

`MAP.md` is regenerated (it was 530 lines stale at `0be893f`, which is the only thing
`node ops/check.mjs` failed on before any of this work) and is not committed, per the standing
rule. `preview/`, `public/` and `out/` are untouched by the commits.
