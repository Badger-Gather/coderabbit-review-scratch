# His 1,144 uncommitted lines against the 87-commit series

Read-only comparison, 4 September 2026.

- His diff: `/home/claude/cmp/his.patch` (copy of `…/_xfer/rescue/uncommitted-20260904.patch`)
- Series: `/home/claude/w`, `final-20260904`, 87 commits over `base-his2`

## Where his tree actually sits

His diff's pre-image blobs place his working tree *inside* the series' own lineage, not beside it:

| file | his pre-image | is exactly |
|---|---|---|
| `netlify/lib/merge.mjs` | `f5adbb2` | `48e7057^:netlify/lib/merge.mjs` |
| `netlify/actions/training.mjs` | `cb77376` | `84c054d:netlify/actions/training.mjs` |
| `repo/assets/js/app.js` | `2635721` | not in this repo |
| `ops/suite_lists.mjs` | `2301a27` | not in this repo |

So his DATA-009 work starts from the identical `merge.mjs` the series' `48e7057` starts from. The two
are two fixes for one defect written from one starting point — not a fix and a rebase of it. His
`training.mjs` starts one commit *earlier* than the series' `bd8e17c`, which matters in §C below.

---

# 1. Is his uncommitted work already in the series?

## A · `netlify/lib/merge.mjs` — the `order` field

### A1. The `order` field in the override-map header — **ALREADY IN THE SERIES**

His:

```
 *     { v: 2, rows: { "<id>": { field: value, … } }, added: [ {…row…} ], hidden: { "<id>": 1 },
 *       order: [ "<id>", … ] }
```

Series (`final-20260904:netlify/lib/merge.mjs`, same lines):

```
 *     { v: 2, rows: { "<id>": { field: value, … } }, added: [ {…row…} ], hidden: { "<id>": 1 },
 *       order: [ "<id>", … ] }
```

Character for character identical. Both keep `v: 2`, and both write down the same reason —
his: *"a browser holding a cached app.js would therefore read every `v: 3` map the server wrote
as a WHOLESALE COPY and migrate it"*; the series': *"An id the file GAINS after an order was
stored is not in it and follows the ordered rows"* with the marker untouched.

### A2. Recording the order on save, only when it differs — **ALREADY IN THE SERIES**

His `diffRows` + `orderIfMoved()`:

```js
  const kept = [];
  …
    kept.push(id);
  …
  const order = orderIfMoved(base, kept, added);
  if (order) out.order = order;

function orderIfMoved(base, kept, added) {
  const keptSet = new Set(kept);
  const natural = [];
  for (const id of base.keys()) if (keptSet.has(id)) natural.push(id);
  for (const row of added) natural.push(rowId(row));
  if (natural.length === kept.length && natural.every((id, i) => id === kept[i])) return null;
  return kept.slice();
}
```

Series `diffRows` (inline, no helper):

```js
  /* The ids in the order the save carried them, which is the order the director arranged. */
  const seq = [];
  …
    seq.push(id);
  …
  const natural = [];
  for (const id of base.keys()) if (seen.has(id)) natural.push(id);
  for (const row of added) { const id = rowId(row); if (id) natural.push(id); }
  if (natural.length !== seq.length || natural.some((id, i) => id !== seq[i])) out.order = seq;
```

Same inputs, same comparison, same "absent, not empty" outcome. `kept` vs `seq` is a name.
Behaviourally identical, including for `listMigrate()` — both route through `diffRows`, so a
pre-3-September wholesale copy that carried a reorder converts with its order kept on **both**.

### A3. Applying the order on read — **DIFFERENT APPROACH TO THE SAME DEFECT**

His `mergeList` ends `return applyOrder(out, ov && ov.order);`, and `applyOrder` splits the
natural order into three buckets:

```js
  const lead = [];
  const behind = new Map();
  let anchor = null;
  for (const row of rows) {
    const id = rowId(row);
    if (named.has(id)) { anchor = id; continue; }
    if (anchor === null) lead.push(row);
    else { if (!behind.has(anchor)) behind.set(anchor, []); behind.get(anchor).push(row); }
  }
  const trailing = behind.get(anchor) || [];
  behind.delete(anchor);
```

Header: *"BEFORE every ranked row in the file — it goes to the FRONT of the whole list; AFTER
every ranked row in the file — it goes to the BACK; BETWEEN two of them — it follows the ranked
row it was shipped behind, wherever that row has been moved to."*

Series `mergeList`, one rule:

```js
  /* THE STORED ARRANGEMENT FIRST, then everything it does not name, in the file's own order.
     An id the arrangement names that no longer exists is skipped rather than drawn as a hole. */
  const seq = [], seen = new Set();
  for (const id of (ov && Array.isArray(ov.order) ? ov.order : [])) {
    const k = String(id);
    if (byId.has(k) && !seen.has(k)) { seen.add(k); seq.push(k); }
  }
  for (const id of natural) if (!seen.has(id)) { seen.add(id); seq.push(id); }
```

Commit `48e7057`'s own defence: *"it follows the arranged rows, because the alternative is
guessing where a director would have put a row they have never seen."*

**How they differ:** only in where a row the stored order does *not* name lands. See §2(i).

### A4. His "the two halves are not level" warning paragraph — **NOT IN THE SERIES, and obsolete**

```
 * SO THE HALF THAT IS HERE IS INERT, AND IT IS WORSE THAN INERT: IT ERASES ITSELF. …
 * WHAT IS OWED, precisely: repo/assets/js/app.js's listOvDiffRows() must gather the same `kept`
 * list … This paragraph is what a person deletes when it does.
```

The series ships both halves in one commit; his own later hunks ship the mirror too. The
paragraph is describing a state that neither tree is in. Nothing replaces it because nothing
needs to.

## B · `repo/assets/js/app.js`

### B1. The `order` mirror — **ALREADY IN THE SERIES** (`48e7057`)

His `listOrderIfMoved()` / `var kept = []` / `if (moved) out.order = moved;` against the series':

```js
    var natural = [];
    order.forEach(function (id) { if (seen[id]) natural.push(id); });
    added.forEach(function (row) { var id = listRowIdOf(row); if (id) natural.push(id); });
    var same = natural.length === seq.length;
    if (same) for (var q = 0; q < natural.length; q++) if (natural[q] !== seq[q]) { same = false; break; }
    if (!same) out.order = seq;
```

Same behaviour. (His uses `Object.create(null)` for `keptSet`; the series uses `seen`/`natural`
arrays and never indexes a bare object with an unknown id here, so the two agree.)

### B2. `listApplyOrder()` in `listOvMerge` — **DIFFERENT APPROACH** (mirror of A3, same difference)

### B3. DATA-009b — `seen = Object.create(null)` — **NOT IN THE SERIES**

His:

```js
    var rows = {}, added = [], hidden = {}, seen = Object.create(null);
```
```js
    var map = (ov && ov.rows) || {}, hide = (ov && ov.hidden) || {}, out = [], seen = Object.create(null);
```

with the finding stated: *"59,688 of 637,222 compared cases disagreed with netlify/lib/merge.mjs
… A plain `{}` inherits Object.prototype, so `seen["toString"]` is a FUNCTION and answers truthy
before anything has been seen"*, and *"2,040 disagreeing order fields in the same run"*.

The series' version of those exact two lines (`final-20260904:repo/assets/js/app.js:2965` and
`:3029`):

```js
    var rows = {}, added = [], hidden = {}, seen = {};
```
```js
    var seq = [], picked = {};
    …
    natural.forEach(function (id) { if (!picked[id]) { picked[id] = 1; seq.push(id); } });
```

Both are plain objects read bare (`seen[id]`, `!picked[id]`). The server halves are
`const seen = new Set();` and `const seq = [], seen = new Set();`. **The divergence he
measured is still in the series**, in `listOvDiffRows` under the name `seen` and in the
series' rewritten `listOvMerge` under the name `picked`.

### B4. The `.step-reason` keyed render — **ALREADY IN THE SERIES** (`d16ab29`)

His:

```js
      (r.note && !brief ? ed("req:" + r.id + ":note", r.note, "p", "step-reason") : "") +
```

Series, `final-20260904:repo/assets/js/app.js:28406`:

```js
      (r.note && !brief ? ed("req:" + r.id + ":note", r.note, "p", "step-reason") : "") +
```

Identical line, identical diagnosis (`d16ab29`: *"autoStampRun() minted a key out of where the
element SITS: \"auto:module/training:div2>div2>div2>div>p\""*). The series adds one thing his
does not: *"The pane's own save now refreshes this browser's edit layer as well, because the key
it just dropped on the server was still in memory here."*

## C · `netlify/actions/training.mjs` — IA-L30b

His diff rewrites `adoptReqNoteOverrides()` (adopt → write → delete the key, on every
`readPlan()`). The series **deleted that function** in `bd8e17c` and replaced it with a pure fold.

### C1. `noteFromPage()` — the tag/entity flattening — **NOT IN THE SERIES**

His:

```js
const NOTE_ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'",
                        "&nbsp;": " ", "&#160;": " " };
…
function noteFromPage(body) {
  const flat = String(body == null ? "" : body)
    .replace(/<[^>]*>/g, (t) => (NOTE_INLINE.test(t) ? "" : " "))
    .replace(NOTE_ENTITY_RE, (e) => NOTE_ENTITIES[e]);
  return sanitizeHTML(flat).replace(/\s+/g, " ").trim().slice(0, 2000);
}
```

The series' whole fold:

```js
    if (!isSafeKey(m[1]) || body == null || !String(body).trim()) continue;
    plan[m[1]] = Object.assign({}, plan[m[1]] || {}, { note: String(body) });
```

`String(body)`, no flattening anywhere in the series (`grep noteFromPage|NOTE_ENTIT` on both
halves of `final-20260904`: nothing). The ingredients of the defect are all still present in the
series: `ed()` is `if (!raw) body = esc(body);`, and `editor.js:1096` is
`function recordText(el) { … state.data.text[k] = el.innerHTML; markDirty(); }`.

### C2. An emptied sentence is a deletion — **NOT IN THE SERIES**

His removes the truthiness test and says why: *"Two doors into one stored sentence cannot mean
different things by an empty box, so the truthiness test is gone. `body != null` stays."*

```js
    if (!isSafeKey(id) || body == null) continue;
```

The series keeps it — `|| !String(body).trim()) continue;` — so clearing the reason on the page
is ignored and the old words repaint.

### C3. The whole-bucket write on a read — **DIFFERENT APPROACH TO THE SAME DEFECT**

His (b) replaces `kvSet("overrides", ov)` with two narrow statements:

```js
      await sql`UPDATE kv
                   SET value = jsonb_set(value, '{text}', (value -> 'text') - ${k}::text,
```

diagnosing: *"It now runs on the read after every in-page edit of a note — and on ANY member's
ordinary page load, because the bucket is global — so a director's wording save landing anywhere
inside that window was overwritten by a snapshot taken before it."*

The series removes the write entirely (`bd8e17c`): *"SO IT IS A FOLD, NOT A MIGRATION. Nothing
is written and nothing is removed here."* `foldReqNoteOverrides()` returns `plan` and touches no
row. The only remover is a director's pane save (`dropReqNoteOverrides`), which *does* still use
whole-bucket `kvSet("overrides", ov)` — but on a director's explicit write, not on a member's read.

### C4. The false "somebody else changed this" dialog — **the series closes what he documents as unclosable here**

His: *"IT CANNOT HONESTLY BE CLOSED IN THIS FILE, and the three ways of trying are each worse."*
The series takes the fourth way he did not have available at his base: it never removes the key
on a read, so `mergeBucket()` never sees a base pointing at an absent key.

## D · `ops/suite_lists.mjs`

The series' `48e7057` adds leg **B5** (`ops/suite_lists.mjs:601-649`); his adds a DATA-009 leg A
and a leg B addendum. Overlap and gaps:

| his assertion | series |
|---|---|
| a save that moved nothing stores no order | **ALREADY** (`a ${kind} save that moved nothing stores no order`), for all three kinds; his covers contacts only in leg A |
| a reorder over HTTP is stored and read back | **ALREADY** (`a ${kind} Move Up is accepted` … `and the list a member sees keeps it`) |
| putting the order back removes the field | **ALREADY** (`moving it back leaves no arrangement stored`) |
| a row a deploy **appends** lands last | **ALREADY** (`and a row a commit adds to the file still arrives, after the arrangement`) |
| a row a deploy **inserts mid-file** follows its file neighbour | **NOT IN THE SERIES** — and the series' behaviour is different, so it could not pass there |
| a row a deploy inserts at the **top** goes first | **NOT IN THE SERIES** — same |
| a row a deploy **removes** does not break the order | **NOT IN THE SERIES** |
| no **hole** where a removed id was (`every((e) => e && e.id != null)`) | **NOT IN THE SERIES** |
| stale in **both directions at once** | **NOT IN THE SERIES** |
| the override is a **fraction** of the list (`< …length / 4`) | **NOT IN THE SERIES** |
| the client's `listOvIsMap()` still tests `/v\.v === 2/` (source assertion) | **NOT IN THE SERIES** |
| a legacy map with **no order** still reads in file order | **NOT IN THE SERIES** |
| a **wholesale copy that carried a reorder** migrates with the order kept | **behaviour ALREADY** (both route `listMigrate` → `diffRows`); **test NOT IN THE SERIES** |

---

# 2. Where they differ, which is better?

## (i) A director reorders a list that a commit has since added a row to

File `[a,b,c]`, order stored `[c,a,b]`:

| the commit does | his | series |
|---|---|---|
| appends `d` → `[a,b,c,d]` | `c a b d` | `c a b d` — **identical** |
| inserts `d` mid-file → `[a,d,b,c]` | `c a d b` | `c a b d` |
| inserts `d` at top → `[d,a,b,c]` | `d c a b` | `c a b d` |

**His is better, on the case he names and the series does not test.** His:

> *"Appending EVERY unnamed row to the end (the other single rule) buries a link added at the
> TOP of repo/modules/link-registry.json — the one everybody needs — at the bottom of 75 rows,
> on the one site whose director had ever pressed Move Up."*

That is the series' behaviour exactly. The series is not *wrong* — its rule is honest about not
knowing, and the ordinary case for all three of these files (ids increment, rows are appended) is
identical in both. But where they differ, his preserves the file author's placement and the
series discards it. Neither is a data-loss defect: every row arrives in both.

## (ii) A hidden row in the middle of an arrangement — **the series is right and his is wrong**

The Links pane paints hidden rows (`paint()` maps all of `reg.entries`; Remove sets
`e.hidden = true` and keeps the row), and Move Up/Down can move them. His diff does not touch
the save, so it keeps the line at `48e7057^:repo/assets/js/app.js:34780`:

```js
      var sending = reg.entries.filter(function (e) { return !e.hidden; });
```

So a hidden row's on-screen position is never sent, never reaches `kept`, and never enters
`order`. On the next read his `applyOrder` re-anchors it behind its **file** predecessor. The
director moved it; it comes back somewhere else. That is the same defect DATA-009 exists to
close, left open for every list with a hidden row in it.

The series changes exactly that line, in `48e7057`:

```js
      /* EVERY ROW GOES, IN THE ORDER THEY ARE ON SCREEN — a hidden one included, because the
         arrangement is now stored and a row left out of the save would be left out of it
         (finding 7). What takes a link off the site is `remove`, named below, not an absence.
         VALIDATED OVER THE ROWS THAT SHOW, though: a row a director has already hidden must not
         be able to refuse a save they cannot then complete. */
      var sending = reg.entries;
      var checking = reg.entries.filter(function (e) { return !e.hidden; });
```

(Contacts is unaffected in both: it hides by absence plus an explicit `remove` list, so a hidden
contact is not on the pane to be arranged.)

## (iii) Two sessions save an order concurrently — **equivalent, and both lose one**

Neither touches `netlify/actions/content.mjs`, whose save is a whole-map replace with no digest
and no compare-and-swap:

```js
async function saveListOverrides(kind, list, hide) {
  const ov = listDiff(shippedList(kind), list);
  …
  await kvSet(LIST_OV_KEY[kind], ov);
```

and `merge.mjs`'s own header, unchanged in both: *"NO DIGEST HERE, unlike mergeBucket() above."*
Last save wins; the loser's reorder is silently replaced, with no conflict dialog, in both.

## (iv) The stored order names an id the file no longer has — **equivalent, both correct**

His: `if (!id || named.has(id) || !at.has(id)) continue;`
Series: `if (byId.has(k) && !seen.has(k)) { seen.add(k); seq.push(k); }`

Both skip the missing name, keep the rest of the arrangement, and emit exactly the rows the file
now ships with no `undefined` hole. His suite asserts the no-hole property explicitly; the
series' does not, but the code has it.

## (v) A row whose id is `toString` — **his is right, the series is wrong, unopposed**

Server keeps such a row (`new Set()`); the series' browser half drops it
(`seen[id]` / `picked[id]` truthy against `Object.prototype`) and paints a list the server did not
send. His:

> *"A director who types `toString` in that column gets a row the server stores and serves and
> this file silently refuses to paint: a stored row invisible on the live site, which is the
> 24–28 August list disappearance arriving through the one door every gate for it watches from
> the other side."*

Reachable: `cell(iId) || slug(label)` in `adminImportLinks`, in both `app.js` and
`netlify/actions/content.mjs`, neither of which checks the id. `isSafeKey` does not help —
`PROTOTYPE_KEYS` is `["__proto__", "constructor", "prototype"]` only, and `listOvMerge` does not
call it at all.

## (vi) A note edited on the page, then read in the training pane — **his is right; the series has a milder version of the same defect**

The series' loop is a fixed point *on the page* (the edit layer writes the stored value into
`innerHTML` and reads the same bytes back), so his "one more layer on every visit" does not
happen there — that compounding is a property of his own adopt-and-delete design, which the
series deleted. But the series still stores an escape as if it were words: the first page edit
records `Brand &amp; Style Basics`, the fold hands that to the pane's Description box and to
`plan.note` on the next pane save, and `ed()` escapes it again. The director reads `&amp;` where
the member reads `&`. His `noteFromPage()` is the only thing in either tree that removes it.

## (vii) The write on the read path — **the series is better**

His narrow `jsonb` statements are a correct fix for the whole-bucket clobber. The series removes
the write and the delete altogether, which also removes the edit-log row on a member's page load
and keeps the release backable-out — the thing `bd8e17c` exists for. A read that writes nothing
beats a read that writes narrowly.

---

# 3. What is LOST if `main` is reset to `origin/main` and the 87 applied

## Lost, but the series does the same thing another way

1. **`merge.mjs` — `orderIfMoved()`, `kept`, `out.order`** (his lines 316-412 of the patch).
   Records the arrangement on save, only when it differs. Series: `seq` + the inline natural
   comparison in `diffRows`. Same behaviour, including through `listMigrate`.
2. **`merge.mjs` — `applyOrder()` called from `mergeList`.** Series: the `seq`/`seen` walk in
   `mergeList`. Identical for append, for a removed id, and for a map with no `order`; different
   for a mid-file or top-of-file insert (see 2(i) and the "nothing replaces it" list below).
3. **`app.js` — `listOrderIfMoved()`, `listApplyOrder()`, the `kept`/`out.order` mirror.**
   Series: `48e7057` ships the same mirror.
4. **`app.js` — the `.step-reason` keyed render.** Series: `d16ab29` ships the byte-identical
   line, plus the edit-layer refresh his own note lists as owed.
5. **`training.mjs` (b) — the narrow `jsonb` writes and the plan-first ordering.** Series:
   `bd8e17c` removes the write entirely. Solved, better.
6. **`training.mjs` (c) — the false-conflict analysis.** Series: closed by not removing the key
   on a read.
7. **`suite_lists.mjs` — "a save that moved nothing stores no order", the HTTP reorder round
   trip, "putting it back removes the field", and the appended-row case.** Series: leg B5 covers
   all four, and for all three list kinds rather than one.

## Lost, and nothing replaces it

1. **`app.js` — DATA-009b, `seen = Object.create(null)` in `listOvDiffRows` and `listOvMerge`.**
   Nothing in the series touches it; the series' `listOvMerge` rewrite reintroduces the same
   hazard under the name `picked`. Effect: a stored row whose id is `toString`, `valueOf`,
   `hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable` or `toLocaleString` is served by the
   server and silently not painted by the browser, and the browser stores an `order` missing that
   id while the server stores one containing it. **The single most valuable unique thing in his
   diff, and the only one that is a live divergence between the two halves.**
2. **`training.mjs` — `noteFromPage()`, `NOTE_ENTITIES`, `NOTE_ENTITY_RE`, `NOTE_INLINE`.**
   Nothing in the series flattens a page edit. A reason reworded on the page keeps one escape
   layer and any toolbar markup, visible to the director in the pane's Description box and made
   durable in `plan.note` by the next pane save.
3. **`training.mjs` — "an emptied sentence is a deletion" (`body != null` alone).** The series
   keeps `!String(body).trim()`, so clearing the reason on the page does nothing and the old
   words repaint. (His own note concedes the deletion still falls through to `def.note`, so this
   is a partial gain, not a whole one.)
4. **Placement of a row a commit inserts at the TOP or in the MIDDLE of a module JSON, on a list
   a director has arranged.** His puts it where the file put it; the series puts it after the
   whole arrangement. A new link added at the top of `repo/modules/link-registry.json` reads at
   position 76 instead of 1 on any site whose director has ever pressed Move Up.
5. **`suite_lists.mjs` — the whole "the file moves under a stored order" battery.** Mid-file
   insert, top-of-file insert, a removed ranked id, the no-hole assertion, stale-in-both-
   directions, the byte-size proof that an order is not a copy of the list, the
   `/v\.v === 2/` source assertion that guards the reason the version marker did not move, the
   legacy-map-with-no-order regression, and the leg-B migration of a reordered wholesale copy.
   Nine assertions the series has no equivalent for. The migration *behaviour* survives; the
   test that would catch its removal does not.
6. **The prose.** His DATA-009 header carries the rejected `at:`/`index:` alternative, the
   "an order is a value, not an address" argument, the exhaustive-symmetry argument for keeping
   the two edges apart, and the measured 990 B / 13.5 KB figure. The series carries its own
   shorter version of the ruling but not these.

## Lost and worth losing

His `merge.mjs` paragraph *"SO THE HALF THAT IS HERE IS INERT, AND IT IS WORSE THAN INERT: IT
ERASES ITSELF"* describes a tree in which the `app.js` mirror is absent. Neither his diff (whose
later hunks add it) nor the series is that tree. It would be stale the day it landed.
