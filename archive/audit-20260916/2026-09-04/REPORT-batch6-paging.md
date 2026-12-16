# REPORT — batch 6, first item

**Tree:** `batch6-paging`  **Commit at start:** `ccb788c`
(verified with `git rev-parse --abbrev-ref HEAD && git rev-parse --short HEAD`)

Nothing outside `/home/claude/wb6` was written except one throwaway extract of `ccb788c` in the
session scratchpad, used as the BEFORE tree so the same scripts could be run against it. No push,
no deploy.

Three commits:

| | commit | what a member or a director now gets |
|---|---|---|
| 1 | `965b6b7` | one page of rows on the four screens that cost a keyboard user, and a button saying how many are left |
| 2 | `86f402b` | the sparkle on the Start of Year card opens the Start of Year wizard |
| 3 | `d3193e3` | the demo has an Executive Director again, and a check that would have caught its absence |

Patches: `out/b6/patches/` — 3 files.

---

## The measurement, before and after

`out/b6/measure.mjs` — written for this item, driving a real Chromium, following
`gates/render.mjs`'s idioms rather than inventing a second way to open the site (the resolved
chromium path, the refold-every-run rule, its sign-in, its `#spot-skip` dismissal, its `guard()`
wrapper, and stdout is the result). It re-derives the four numbers `out/b6/MEASURE.md` defines,
over the same 66 addresses in `gates/routes.json`.

**The four screens, as the super sees them at 1280px:**

| screen | nodes | tab stops as it paints | with disclosures open | longest list |
|---|---|---|---|---|
| `#/admin/links` | 2328 -> **831** | 85 -> **36** | 610 -> **211** | 75 -> 25 drawn |
| `#/admin/people` | 1211 -> **1229** | 211 -> **116** | 211 -> **116** | 49 -> 50 rows, 25 drawn |
| `#/admin/notice` | 1008 -> **770** | 63 -> **48** | 153 -> **104** | 41 sections -> 25 drawn |
| `#/admin/contacts` | 740 -> **140** | 22 -> 22 | 153 -> **22** | 12 rows, all drawn |

`#/admin/people` gains eighteen nodes and loses ninety-five Tab stops: twelve of the eighteen are
the fiftieth roster row that item 3 added, the rest are the count line and the button.

**Every other address, both accounts.** 66 addresses x 2 accounts = 132 measurements before and
132 after. **Nine changed for the super, three for the member, and every one is explained:**

| address | nodes | tab | disclosures open | longest | why |
|---|---|---|---|---|---|
| `#/admin/resources` | 247->248 | 39->39 | 39->39 | 25->25 | the empty `#rsx-page` slot; the pane's behaviour is unchanged |
| `#/admin/trainingrecords` | 734->747 | 59->60 | 59->60 | 47->48 | one more active account — item 3 |
| `#/area/executive` | 212->218 | 29->31 | 29->31 | 4->4 | the Executive Director exists again — item 3 |
| `#/module/people` | 519->526 | 56->57 | 82->83 | 17->17 | one more person card — item 3 |
| `#/person/robinalva@wisc.edu` | 104->106 | 12->12 | 12->12 | 3->3 | it paints the Executive Director now — item 3 |

The other 57 addresses are identical in all four numbers. For the **member**, only the three
item-3 rows move (`#/area/executive`, `#/module/people`, `#/person/robinalva@wisc.edu`); the
other 63 are identical. Raw: `measure.before.super.json`, `measure.after.super.json`,
`measure.before.member.json`, `measure.after.member.json`.

**No address that used to paint its primary control fails to.** `gates/render.mjs`, all four
widths, before (against the extracted base) and after:

```
[R1] 390 / 768 / 1024 / 1280 px — 66 of 66 addresses reached, 66 painted visible text
[R2] 0 console errors     [R3] 117 primary controls measured at each width, 468 in total
[R4] 0 zero-height text elements                                     no findings
```

Identical before and after, line for line.

### I am challenging one number in MEASURE.md

**`#/admin/notice` does not measure 470 Tab stops with its disclosures open. It measures 153.**

Everything else in that table reproduces exactly — `#/admin/links` 2328 / 85 / 610 / 75,
`#/admin/people` 1211 / 211 / 49, `#/admin/contacts` 740 / 22 / 153 / 12,
`#/module/skills-guide` 3426 / 14 / 40, and `#/admin/notice`'s **63** as it paints. Only the
disclosures-open figure for that one screen does not.

It cannot be a count of Tab stops, and here is why rather than an assertion:
`out/b6/probe-notice.mjs` counts every element on that screen that any reading of "focusable"
would admit — `a[href]`, `button`, `input`, `select`, `textarea`, `summary`, `[tabindex]` and
every `contenteditable` host — and the answer is **156** for the whole screen, folds open or
closed. 470 is three times the number of candidates that exist. The measured composition:
43 `<summary>` + 47 `<input>` + 41 `.rt-editor` (contenteditable) + 14 `<a>` + 9 `<button>` +
1 `<select>` + 1 `<textarea>`, one Tab stop deducted for the material-change radio pair = **155**,
and two of those are hidden as the screen paints, giving **153**.

MEASURE.md's own note beside the number says it comes from "41 `contenteditable` rich-text
editors" — and the arithmetic that lands on 470 is 155 real stops plus the **325 elements that
live INSIDE those 41 editing hosts**, minus the 8 anchors counted in both: 472, or 470 once the
radio pair and a hidden control come out. Those 317 paragraphs, list items and `<strong>`s are
not Tab stops: Chromium reports `tabIndex === -1` for every one of them (probed — 8 of 325 report
`>= 0`, and all 8 are anchors, focusable in their own right). Tab enters a rich-text box **once**.

This matters for the work rather than for the record: it changes what the job on that screen is.
The 41-section wording editor is still the right thing to page — it is 127 of the screen's 153
stops — but the acceptance list is not, and the reason is below.

---

## Item 1 — paging on the four screens

### Reproduced

`out/b6/verify.mjs`, driven in Chromium against an extract of `ccb788c` — the same file, the same
assertions, one `BSI_ROOT` apart: **8 passed, 21 failed** (`verify.before.txt`). `#/admin/links`
drew 75 rows and had no count and no button; `#/admin/people` had no `#ros-rows` and no cap;
`#/admin/notice` had no `#anot-secs` paging; `#/admin/contacts` had built **144 form controls**
across twelve rows before anybody opened one.

### Built

**One mechanism, and it is the one that already existed.** `#/admin/resources` has paged since
15 August 2026 — a count line and a "Show n more" button under the rows, twenty-five at a time —
and that is itself the admin half of the member finder's `find-more-btn` / `FIND_PAGE`. Its count,
its button, its page size and its three live copy keys moved into two functions,
`pageFootHTML()` and `pageMoreWire()`, and that pane now calls them like everybody else. One
screen's copy became five screens' one. **No new paging mechanism was written, and the finder's
own remains the finder's** — it pages a grouped, folded, map-linked list and generalising it would
have been the second mechanism, not the avoidance of one.

**No new copy key exists.** `app:rsx:count`, `app:rsx:count-matching` and `app:rsx:show-more` are
the LIVE keys the resources pane's sentences already carried; carrying them across rather than
re-keying is what keeps a director's stored override of "Show 25 more" working, and it is the rule
`app:paintPlanEditor:due` already follows in this file. Measured after: `gates/coverage.mjs`
**267 P1**, `gates/placeholders.mjs` **2 P1** — the base figures, unmoved.

**The pager is declared INSIDE the ADMIN-TEXT region**, and finding that out is the one thing in
this item that a check would not have caught. Written where it belongs on the page — beside
`filterRow()` — the build stripped nothing from it and `netlify/lib/builtin-admintext.mjs` lost
`app:rsx:count`, `app:rsx:count-matching` and `app:rsx:show-more`: three strings that have never
been in the published bundle would have become readable by a signed-out visitor, with every gate
still green. The bundle split is positional (the `ADMIN-TEXT:BEGIN`/`END` markers), so the block
moved inside them. The regenerated bundle now carries the same 1,193 keys with the same 1,193
values as the base commit; three of them are first in the object instead of in the middle, and
that reordering is the whole of its diff. It is committed with commit 1, the source change that
caused it.

### How a director reaches a row that is not on the first page — per screen

* **`#/admin/people` — by typing into the search that is already there.** `filterRow("ros", ...)`
  draws `#ros-q` plus a directorate `<select>` and a role `<select>`; `wireFilter("ros", ...)` wires
  them. **Every row stays in the document** and the cap decides how many of the MATCHING ones are
  drawn — that is why the cap lives in `wireFilter()` and not in the pane. A pager that sliced the
  array would leave the search box searching one page.
  *Proved, not asserted:* the harness reads the first row the cap is holding back, types that
  person's name, and the row appears; the filter's own count then reads `1 of 50` — fifty, the
  whole table, not twenty-five. Clearing the search puts the cap back at 25.
* **`#/admin/links` — three pages, two presses.** No search box existed and none was added; the
  button under the list names the number remaining ("Show 25 more"), and after a press **the caret
  lands on the first row that was not there a moment ago**, so a keyboard user does not restart at
  the top of the screen. A row you press Move Down on stays on screen: the cap rises to keep it,
  the line `adminResources()` already carried for a row you have just added.
* **`#/admin/notice` — two pages, one press**, and the second page is APPENDED rather than the
  form redrawn. A redraw would replace all 41 rich-text boxes and take unsaved typing with it;
  asserted by typing into section 1, pressing the button, and reading it back.
* **`#/admin/contacts` — there is no page two,** and that is the case where paging cannot serve.
  Twelve rows is under one page. Its 153 stops are not a long list: they are twelve editors built
  before anybody opened one. It now builds a row's editor when the row is opened — which is
  `adminResources()`'s own `rowHTML`/`fillRow` arrangement, on the row class `.ct-edit` that is
  named after this pane, and not a new mechanism. 153 -> 22. The pager is wired there too, at the
  same page size, so the thirty-first need a director adds behaves like the thirty-first resource.

### The one-pane shape

No new page-level control, no helper text under a control. What each screen gains is the count
line and the button the resources pane already had, in the list's own slot. The count lines carry
`data-nostamp` for the reason that pane already gave: the numbers are computed, and a stamp would
offer a director the chance to edit a number the page recalculates.

### No server action, per screen — confirmed

* `#/admin/links` — `adminSaveLinks` still receives `{ registry: { entries: <every entry> },
  remove: [...] }`. The pager slices what is DRAWN; `reg.entries` is whole, `readRows()` reads only
  rendered rows and a row that is not rendered is a row nobody edited.
* `#/admin/people` — no write path touched at all. Every row is in the table; the cap is a class.
* `#/admin/notice` — `readNoticeForm()` already stepped over a field with no element in the
  document (`if (!hEl || !bEl) return;`), keeping the stored words; a section on page two is
  exactly that state. `noticeFieldDomIndex()` and `refreshNoticeFieldsFromDoc()` already guard the
  same way. `adminSaveNotice`'s payload is unchanged, `baseSha256` included.
* `#/admin/contacts` — `adminSaveContacts` still receives every row; `readRows()` now reads the
  rows that have an editor, which is the set that could have been edited.

`gates/parity.mjs` — **clean**. `node ops/p7_tiers.mjs` (every action declares who may call it) —
13 passed, 0 failed. Nothing was added to either half.

### Proof, and its mutation

```
out/b6/verify.mjs   base tree (ccb788c, extracted):   8 passed, 21 failed
                    this tree:                       33 passed,  0 failed
```

Mutations, each applied to the working tree, run, and reverted (`app.js` byte-identical after,
checked with `diff`):

| mutation | what reddened | what stayed green |
|---|---|---|
| `ADM_PAGE` 25 -> 500 | "draws one page of rows" on links, people and notice, and their count lines | contacts' "12 of 12 shown" — the honest answer for a list under one page |
| contacts' `fillRow()` called at paint instead of on open | "no row has built its editor before anybody opened one" (`filled: 12`) | everything else |

---

## Item 2 — the Start of Year sparkle

### Reproduced

Driven on the base tree: pressing the sparkle on the Start of Year tool card gives
`{"hash":"#/admin/yearsetup","dialog":false,"title":""}`. The address moved and no wizard opened —
the click fell through to the enclosing anchor, exactly as the brief says.

### Built

`app.js:32092` matched `[data-wizard="training"]` literally while `app.js:29873` draws that button
for **every** pane whose `paneHasWizard()` is true. The handler now keys off the pane the button
names, through one table — `ADMIN_CARD_WIZARD`, pane id -> opener — and **`paneHasWizard()` now
requires both the `wizard: true` flag and an entry in that table.** That is what makes "a sparkle
that opens nothing" structurally impossible rather than merely discouraged, which is what that
function's own comment already claimed. A pane with a flag and no opener draws no sparkle at all,
and the handler does not `preventDefault()` in that case, so the card still behaves as a card.

**Start of Year goes to its pane first, and that is the fix rather than a way round it.**
`soyOpenWizard()` reads `SOY`, which `#/admin/yearsetup` builds (it is `null` until `soyReset()`),
and its "back to the full form" calls `soyPaint()`, which writes into `#soy-sheets`. Opened over
the section screen it would read a null state and its way back would land nowhere. Its opener sets
a one-shot flag and navigates; the pane opens the wizard once it has painted and hands it the
pane's own sparkle as the origin, so closing it returns the caret to a control that is on screen.

**Every other `data-wizard` surface, checked.** The attribute is written in exactly one place
(`app.js:29873`) and read in exactly one place (the handler) — `grep -rn "data-wizard" repo/`
returns those two lines and nothing else. Two panes declare `wizard: true`, `training` and
`yearsetup`; both are in the table. The other seven `components.wizard({` call sites are opened by
their own panes' sparkle buttons and never by a card.

Two stale sentences went with it, both named by MEASURE.md: `docs/ADMIN-DASHBOARD.md` said
`training` was "the first and, as of 18 August 2026, the only pane that declares it", and
`app.js:34874` said the pane's own sparkle was "the only way into the wizard today" — untrue since
the card appeared on 26 August. The guide now says adding a step-by-step is two edits and says why
an opener may need its pane.

### Proof, and its mutation

```
base tree:  FAIL  pressing it opens the Start of Year wizard   {"dialog":false}
this tree:  ok    pressing it opens the Start of Year wizard
            ok    ...on the pane the wizard belongs to, so its way back exists
            ok    the Training card's sparkle still opens Set Up A Training where it stands
```

Mutation: putting `[data-wizard="training"]` back as the selector reddens exactly the Start of Year
assertion and leaves the Training one green. Reverted.

---

## Item 3 — `robinalva@wisc.edu` declared twice

### Reproduced

Two ways. In the source: `app.js:3941` and `app.js:5045`, both `"name": "Robin Alvarado"`, one key.
In the browser, on the base tree: `#/person/robinalva@wisc.edu` paints *"Robin Alvarado ADVISOR
Alumni Advisor - Advisor"* and the roster holds no Executive Director at all.

### Built

The Alumni Advisor is a **second person**, not a second copy of the first — everything outside
`profile` was a verbatim copy of the Executive Director's entry, `tier` included. They are
**Yarrow Mercado at `yarrowmerc@wisc.edu`** now, invented the same way as the other forty-six and
added to `gates/portready.mjs`'s `DEMO_ACCOUNTS` in the same edit, which is where adding a name is
meant to be a deliberate act. The Executive Director keeps the id `gates/routes.json`,
`gates/ux3.mjs` and `ops/suite_search.mjs` already use.

`repo/modules/contacts.json`'s "Board Advisor" row resolves through the **title**
(`match: ["board advisor", "alumni advisor"]`), never the address, so the People Finder lands on
the same post it always did — driven, and it now names a person rather than falling back to the
role text.

### And a check

`ops/p20_seedkeys.mjs` parses the ten shipped browser files with acorn and fails on any object
literal that declares the same key twice, naming the file, the line, and the line the first one is
on. Listed in `ops/check.mjs` in the same edit — a check that exists and is not listed reads
exactly like a check that found nothing. `--calibrate` injects the seed's own shape in memory,
requires this check to report it, and then requires the real file to pass: **3 passed, 0 failed**.

```
before the fix:  0 passed, 1 failed — app.js:5045 declares "robinalva@wisc.edu" a second time...
after:           1 passed, 0 failed
```

**It found eight more on its first run,** all in the same seed: the eight Badger SPILL profiles
added on 24 August 2026 each declare `minHrs` and `maxHrs` twice — an empty pair, then the real
one. The real values already won, so nothing on screen changes; sixteen dead lines are gone and
the literal now says what a reader would count.

The seed's own comment said "39 INVENTED people" and there are 47 — true of the 27 July 2026 swap
and untrue since Badger SPILL. Counted and corrected: 47 entries, 47 distinct keys, plus the three
fictional accounts below them — 50 accounts, 48 of them active.

### Proof

```
base tree:  FAIL  #/person/robinalva@wisc.edu paints the Executive Director
            FAIL  the Alumni Advisor is on the roster under an address of their own
            FAIL  the Board Advisor contact still resolves to a person on the roster
this tree:  all three ok, and the Executive Director is on the roster exactly once
```

Mutation: the base tree IS the mutation for this one — the duplicate key present, the same three
assertions red, restored by the fix. The check's own `--calibrate` re-injects it in memory and
requires the finding.

---

## Both halves

**No backend change was made, so there is no second half to land.** No action was added, renamed,
retiered or given a new shape; `netlify/actions/*.mjs` is untouched and so is the Mock's action
table inside `app.js`. `gates/parity.mjs` reports **clean** and `ops/p7_tiers.mjs` 13 passed,
0 failed after the change, as before it.

The one generated backend file that moved, `netlify/lib/builtin-admintext.mjs`, is derived from
`app.js` by `ops/build_public.mjs` and carries the same 1,193 keys with the same 1,193 values as
at `ccb788c`; only their order in the object changed. It is committed with the source that
reordered it.

---

## The final check

`node ops/check.mjs`, full transcript in `out/b6/check.after.txt`. Last three lines:

```
  ok   the peer support group's lead and Wellness & Support contact  — 50 passed, 0 failed
  ok   a copy of the whole intranet, taken and put back  — 96 passed, 0 failed

1 check(s) failed — nothing should be deployed
```

**The one failure is the one the brief said to expect, recorded rather than chased:**

```
 FAIL  the code map still matches the tree  — P1  MAP.md is stale — 529 line(s) differ from the tree.
        Run: python3 tools/make_map.py
```

It fails at `ccb788c` too — **520 lines** there, measured by running
`python3 tools/make_map.py --check --strict` inside the extracted base. The committed `MAP.md` was
written from Nicholas's full tree (it says *1016 tracked files, 114 backend actions, 71 routes*);
this tree has **455**, and regenerating here rewrites the map to describe the partial copy — it
drops `docs/` from 598 files to 25 and deletes rows for files that exist on his machine. **So I
regenerated it, read the diff, and put it back.** The tracked file list did change — commit 3 adds
`ops/p20_seedkeys.mjs` — so the map does need one regeneration, on the tree that has all 1,187
files, with one command.

Everything else is green: source checks including the new one, the published build and its leak
audit, the finder's answers, parity, drift (16 P1, its base figure), coverage (267 P1, its base
figure), placeholders (2 P1, its base figure), inplace, portready, security, render, and all
seventeen backend suites against a fresh database each.

---

## unverified

Everything here was inferred, not watched.

* **What these screens cost on the real roster of about forty.** `#/admin/people` draws 25 rows
  whatever the roster holds, so its 116 Tab stops are roster-independent now — that part is
  measured. What is not: how many pages a forty-person roster makes (two), and what
  `#/admin/trainingrecords` and `#/admin/notice`'s acceptance list cost there. The real roster is
  never committed (site rule 4) and I have no reading of the production database.
* **The live `#/admin/links` count.** 75 is the shipped registry and what a database with no
  override serves. A director who has saved the registry changes it, and a saved registry with
  more than 75 rows makes four pages rather than three. No reading of production.
* **A director (non-super) was not driven.** Both browser harnesses sign in as the demo super and
  the demo member, as MEASURE.md's did. `#/admin/contacts` and `#/admin/yearsetup` are
  `superOnly` panes, so an ordinary director never reaches two of the four screens this item
  changed, and the Start of Year card is not on their section screen at all. That is read off the
  pane declarations, not measured.
* **Whether a director's stored override of `app:rsx:show-more` survives the move.** The key is
  unchanged and `edf()` consults `kv:overrides` first, which is the mechanism; no override was
  saved and re-read to watch it happen.
* **The published bundle's behaviour after the block moved inside the ADMIN-TEXT region.** The
  generated `builtin-admintext.mjs` is asserted key-for-key and value-for-value against
  `ccb788c`, and `ops/build_public.mjs`'s own guards (a stripped key may not also appear outside
  the region) passed. `ops/_probe_admintext.mjs`, which drives the published build under
  `ops/dev.mjs` signed out and signed in, was NOT run — it is a tier-2 probe and
  `node ops/check.mjs` does not include it.
* **`#/admin/notice`'s 153 with every fold open** is computed by lifting the closed-`<details>`
  exclusion, not by opening 43 folds and counting what the browser then does. The composition
  behind it (156 candidate elements, 325 elements inside the editing hosts, 8 of them focusable)
  IS measured, by `out/b6/probe-notice.mjs`.

---

## Decisions I made for you, and how to reverse each

1. **One page size, 25, for every admin list that pages.** It is the number
   `#/admin/resources` has used since it was written, so adopting it changed nothing on that
   screen. *Reverse:* `ADM_PAGE` in `repo/assets/js/app.js` — one number, five screens.
2. **No search box was added to `#/admin/links`, `#/admin/notice` or `#/admin/contacts`.** The
   one-pane shape says no new page-level control, and none of them makes more than three pages, so
   the button under the list is the whole route to a later row. *Reverse:* the sibling pane's
   `search-row` + `#rsx-q` is nine lines and `pageFootHTML()`'s `filtered` argument already
   exists for it.
3. **"Select everyone shown" on `#/admin/people` now means the twenty-five on screen, not all
   fifty.** The label is still literally true and the count line under the table says
   "25 of 50 shown", but a director who wants a bulk action over the whole roster presses
   "Show 25 more" first. *Reverse:* `selWire()`'s `[data-bulkall]` branch skips a row carrying
   `.hide`; making it read the filter's hit test instead would tick rows nobody can see, which is
   why it was not done.
4. **`#/admin/contacts` builds a row's editor when the row is opened.** Paging cannot help a list
   of twelve; this is what its 153 stops were made of, and it is the sibling pane's own
   arrangement rather than something new. *Reverse:* `fillRow(row)` unconditionally in `wire()`
   restores the old behaviour in one line.
5. **The Alumni Advisor became Yarrow Mercado at `yarrowmerc@wisc.edu`, tier `member`.** The
   Executive Director keeps `robinalva@wisc.edu` because that id is load-bearing in three gates.
   The tier was `super` only because the whole entry was a copy of the Executive Director's; an
   advisor is not an officer of this site, and the demo's two super admins are now the two the
   seed chose. *Reverse:* one word in `repo/assets/js/app.js`, plus the address in
   `gates/portready.mjs`. **If you would rather the Advisor kept the old address and the Executive
   Director took the new one, that is the same edit with the two keys swapped** — but every gate
   that walks `#/person/robinalva@wisc.edu` would then be walking the Advisor again.
6. **`MAP.md` was regenerated, read, and put back.** Committing this tree's map would replace the
   description of your 1,187 files with a description of these 455. *Reverse:* nothing to
   reverse — run the one command on your own tree.
7. **`repo/assets/js/copy-index.js` was left at its committed bytes.** See "Found, not fixed".

---

## Found, not fixed

1. **`repo/assets/js/copy-index.js` is committed stale — and it is not this batch's doing.**
   `git status` is clean at `ccb788c`, but folding regenerates it with `n: 2152` where the
   committed bytes say `n: 2148`. I proved it is unrelated to this work: the file this tree
   regenerates is **byte-identical (md5 `71c2a173...`) to the file the extracted base regenerates**,
   before any of my three commits. Four copy keys exist in `repo/` that the committed index does
   not carry. Harmless to the live site because publishing rebuilds it; it means a reader diffing
   the tree after any build sees a change they did not make. I restored it rather than put an
   unexplained generated-file change inside a commit whose message is about something else.
   `MEASURE.md` recorded the same thing as its DEFECT 4 and made the same choice.
2. **`MAP.md` is stale at the base commit** — 520 lines there, 529 now (the nine are commit 3's
   new file and the counts it shifts). One command on your full tree.
3. **`app.js:29893` and `:33012` still name a server gate that does not exist.** Both say "the
   server's `withSuper_` is the real gate". There is no `withSuper_` anywhere in `netlify/`; the
   super check is `netlify/functions/api.mjs:1076`. Behaviour is correct, the sentence a reader
   would follow is not. MEASURE.md's DEFECT 5, left alone because it belongs to none of the three
   items and a comment-only change would have muddied a commit message.
4. **`wireFilter()`'s count line is unkeyed copy.** `shown + " of " + rows.length` and the bare
   `" people"` are assembled from fragments, so the sentence exists nowhere as a string and no
   route can reword it — the same defect the resources pane's count line was fixed for on
   29 August 2026. It is one of `gates/coverage.mjs`'s 267 and it is on two screens
   (`#/admin/people`, `#/admin/trainingrecords`).
5. **`ops/p20_seedkeys.mjs` does not cover the JSON under `repo/modules/`.** `JSON.parse` drops a
   duplicate key exactly as silently as a JavaScript object literal does, and catching it there
   needs a tokenizer rather than a parser. The gap is stated in the check's own header rather than
   left to be discovered.
6. **`#/module/skills-guide` is still the largest screen on the site** — 3,426 nodes, 40 lesson
   panels all built up front, 73 `<img>` and 450 `<svg>`, and 14 Tab stops. Untouched, correctly:
   it is the screen the measurement showed costs a keyboard user nothing, and this item was about
   what a keyboard user pays.

---

## What is in `out/b6/`

| file | what it is |
|---|---|
| `measure.mjs` | the measurement, before and after — the four numbers over every address |
| `verify.mjs` | the three items, driven; same file against the base tree and this one |
| `probe-notice.mjs` | the one-address probe behind the challenge to MEASURE.md's 470 |
| `measure.before.*.json` / `.txt` | the base numbers, super and member |
| `measure.after.*.json` / `.txt` | this tree's numbers, super and member |
| `verify.before.txt` / `verify.after.txt` / `verify.mutated.txt` | 8/21, 33/0, and the mutation run |
| `render.before.txt` / `render.after.txt` | `gates/render.mjs`, all four widths, both trees |
| `check.after.txt` | the full `node ops/check.mjs` transcript |
| `patches/` | `git format-patch ccb788c..HEAD` — three files |
