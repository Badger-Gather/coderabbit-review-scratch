# PH-2 · Shown/Hidden switches for every training, in Admin under Training

**Built in `/home/claude/v23`. No git here and nothing committed — the deliverable is the changed
files plus this report.** Check verdict at the end: **`everything passed — this is worth a deploy`**.

**Two later rulings from the orchestrator are folded in and are marked ► where they changed
something:** the file list gained `netlify/functions/api.mjs` (for the boot fold this report had
raised as a blocker) and `repo/modules/registry.json` (for the `competencies` entry only). The
DEVIATION section below is now RESOLVED; the competencies evidence is re-run and replaced.

**A review round followed** (`/tmp/REVIEW-phishing-port.md`, verdict BLOCK: 1 P0 · 2 P1 · 7 P2). Six
findings were licensed for fix and all six are fixed; the changes are folded into the sections below
and listed one by one in **FIX ROUND, post-review** at the end. The file list gained
`docs/directorates/business.md` and `tools/phishing_sheet.py` for two one-line stale-reference fixes.

---

## WHAT CHANGED

### Hand-edited — six files

**`repo/assets/js/app.js`** — six separate pieces, all in the one file the item names:

| Where | What | Why |
|---|---|---|
| `EDIT_LABELS` (~l.1285) | `"adminSetModuleVisibility": "Training pages"`, in the same position as its twin | `ops/p5_editlog.mjs` compares this map to `netlify/lib/editlog.mjs`'s `LABEL` as JSON, **key order included**. Adding the label on the server alone turned that suite red; this is the other half. |
| the demo seed (~l.4506) and `store()` (~l.4763) | `module_visibility: {}` seeded, and `s.module_visibility = s.module_visibility \|\| {}` backfilled on the way in | The Mock seeds an **empty** store, per the brief: an absent id means the file's flag still answers, so a seeded state would be a flip nobody made. The backfill is for a demo store written before today — `store()` is this half's one choke point in. |
| the Mock's `boot` handler (~l.5765) | `module_visibility: s.module_visibility \|\| {}` in the reply | ► **The READ, in the bootstrap payload.** The same field the backend adds, from the same store, at the same tier — that block sits above the shared `if (!rec.admin)` line, which is what `user` means in that dispatcher. A standalone `moduleVisibility` action existed for one iteration and was **removed from both halves** when the field joined `boot`: nothing called it any more, and an action nobody calls is a second way to ask one question and the first thing to drift. Live actions: **116 → 115**. |
| the Mock, below the director gate (~l.8506) | `action === "adminSetModuleVisibility"`, inside `return (function () { … })();`, with the super refusal on its own first line | The WRITE half. Position is the permission; the inline lift is what `gates/parity.mjs` reads. Refusals are the server's, word for word. No tier word appears in any comment between handlers. |
| the Mock's site-snapshot `STORES`/`LABELS` (~l.7820) | `"module_visibility"` / `"Training page visibility"` | Same edit as `SITE_STORES` on the server — a store an action writes and a restore point does not carry is a change nobody can undo. |
| `applyModuleVisibility()` (~l.10800) and `loadServerData()` | the boot merge, inside the `boot` handler | ► Merges `r.module_visibility` onto `DATA.registry.modules[].hidden` **before first paint** — inside the one call `afterSignedIn()` already waits on, so no listing is ever drawn from the file's flag and corrected a round trip later. The shipped defaults are captured once into `MODULE_FILE_HIDDEN` before anything is applied, so a flip back to the file's own state has something to return to. `applyModuleVisibility(null)` on the failure path: the repo copy is the documented fallback. |
| `buildSearchIndex()` (both loops) | `if (m.hidden && GATED_MODULE[m.id]) return;` | The listing the flag was never enforced in — the item's own *Why*. Destinations **and** passages, so a hidden page cannot be listed by a paragraph instead of by its name. ► **Narrowed to the governed six** after review (P1-1): a bare `m.hidden` also took `help`, `legal`, `changelog`, `design-system` and `initiatives` out of search, and nothing on the site could put them back. |
| `dpModuleList()` (~l.15702) | the hardcoded `competencies` → Wellness union **deleted**, and the comment that justified it | ► P0-1. That union existed because the row carried `area: ""`; the ruling gave it `area: "wellness"`, so `modulesOf("wellness")` returned it too and the concat listed the training **twice**. `modulesOf()` alone is the list. |
| `modvisAssigned()` / new `modvisModuleOf()` (~l.28175) | the requirement→module lookup, and `spill` as an assignment shape | ► P2-1 wrinkle. `ai-use` names module `ai-policy`; without the mapping, hiding a signable policy assigned to everyone asked nothing. `assign: { spill: true }` is how the SPILL policy ships and it means somebody owes it. |
| the Mock's id check (~l.8529) | `!GATED_MODULE[mvId]` → `!Object.prototype.hasOwnProperty.call(GATED_MODULE, mvId)` | ► P2-5. A truthiness test on an object literal accepted `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `valueOf`, `isPrototypeOf`, all of which the server refuses. A refusal divergence is what iron rule 2 is about. |
| `ADMIN_PANES` (~l.26800), `renderAdmin()` dispatch, the delegated click handler | the `trainingpages` pane entry, `if (p.id === "trainingpages") return adminTrainingPages(p);`, and `[data-modvis]` | The card joins the training group beside Items and Records. `superOnly: true`, matching the action's tier. **No `wizard: true`** — Training Items holds the ✨. |
| `adminTrainingPages()` and friends (~l.28160) | the pane: `modvisList` · `modvisRow` · `modvisDraw` · `modvisSet` · `modvisFlip` | One row per gated training: ownership colour, title, Shown / Hidden. |

**`netlify/actions/content.mjs`**
- imports `GATED_CONTENT` beside `gatedContentOf`; `MODULE_VIS_IDS = Object.keys(GATED_CONTENT)` and
  `MODULE_VIS_STATES` declared above `contentRoutes` (it is an object literal, so a `const` cannot
  sit inside it). **The closed set is derived, never typed.**
- ► **no read action of its own** — the field rides in `boot`; the comment above the write action
  says so, and says why, so nobody adds a second door back.
- `adminSetModuleVisibility` — tier `super`, mirroring how `adminSaveOverrides` declares and enforces
  it. Returns `_log: { target, summary, prev, next }`; the router strips `_log` before replying.
- `SITE_STORES` gains `"module_visibility"`; `SITE_LABELS` gains `"Training page visibility"`.

**`netlify/lib/editlog.mjs`** — `LABEL` gains `adminSetModuleVisibility: "Training pages"`, placed
after `adminSaveArea` (position is load-bearing, see above).

**`gates/routes.json`** — `"#/admin/trainingpages"` joins the admin walk exactly the way
`trainingrecords` is listed, with a `notes` entry in the same shape.

**► `netlify/functions/api.mjs`** — the comment's permission argument was rewritten after review
(P1-2): it named a `moduleVisibility` action that no longer exists, so the only recorded
justification for the one field this edit adds to a signed-in payload pointed at nothing. It now
argues from what is true — `boot` is tier `user`, and the store only decides what a member is
offered — and records that the standalone read was removed when the field landed here. `boot.run()` gains
`const modvis = (await kvGet("module_visibility", {})) || {};` beside the saved-wording read, and
`module_visibility: modvis,` in the reply. `kvGet` was already imported (line 48), so no new import.
Read directly rather than through a composed handler, unlike the four stamped `SETS`: this is one kv
row with no stamp and no field to unwrap. **Tier unchanged** — `boot` may only ever compose `user`,
and the store is `user`-readable by the same argument the saved wording makes, so nobody reads a byte
here they could not read otherwise, and a signed-out caller still gets no boot answer at all.

**► `docs/directorates/business.md`** (line 95) and **► `tools/phishing_sheet.py`** (line 8) — the
old training name → `Avoid Phishing`, one line each, nothing else in either file. P2-6. The third
survivor the review names, `gates/portready.mjs:120`, is not on the file list and is untouched.

**► `repo/modules/registry.json`** — the `competencies` entry ONLY: `"area": ""` → `"area": "wellness"`,
and its `"status": "soon"` line deleted. **`"hidden": true` kept.** Owner's ruling of 3 September 2026:
Listening and Leadership Competencies gets a home. Nothing else in the file moved, and the phishing
entry PH-1 owns was not touched.

### Not touched, and deliberately

- `repo/modules/phishing.json`, and the registry's phishing `title`/`desc`/`hidden` — PH-1 owns them.
- `ops/p7_tiers.mjs` — inspected: it carries **no** expected-action or per-action manifest. It imports
  `ROUTES_TIER_REPORT` and calibrates `assertTiers()` against fabricated tables. Nothing to join.
  (It now reports `116 live actions` instead of 114, and passes 8/8.)
- `repo/index.html` — no new sprite symbol needed; the card reuses `i-book`, which Training Items
  already uses.
- `repo/assets/css/*` — **not on the file list**, so the pane uses only existing classes:
  `.trn-list` / `.trn-row` / `.trn-tile` / `.trn-body` / `.trn-title` / `.trn-acts` / `.wiz-pick`.
  The two-state control is literally the `data-trnsetstate` shape (a `.wiz-pick` group of two
  `aria-pressed` buttons).

### Wording that shipped

| Where | String |
|---|---|
| card title / nav / note | `Training Pages` · `Pages` · `Choose which trainings members see listed.` |
| the control | `Shown — members see it listed` · `Hidden — members do not see it listed` |
| toasts | `Shown.` · `Hidden.` |
| the confirm | title `Hide {name}?` · body `Members still see its requirement on the Training page.` · footer `Keep It Shown` · `Hide` |
| refusals | `Unable to Save. Choose a training page.` · `Unable to Save. "{name}" is not a training page.` · `Unable to Save. A training page is either shown or hidden.` · `Unable to Save. Try again.` |

No helper text anywhere. Nothing says Withdraw, Delete, Visible or Invisible — asserted, not assumed
(`/tmp/PH2-accept2.mjs`). Every new member- or admin-readable string ships through `edt()`/`edb()`/
`ed()`/`edf()`/`fmt()` with a stable key; the pane sits inside the `ADMIN-TEXT` region, so its keys
regenerate into `builtin-admintext.mjs`.

---

## RESOLVED — what was a deviation is now built as the item specifies

**The read rides in the bootstrap payload, as the item and the brief require.** This section
previously recorded a deviation and named `netlify/functions/api.mjs` as the blocker; the
orchestrator's ruling licensed that file for exactly that edit, and it is done.

**What landed** — the edit this report specified, unchanged:

- `netlify/functions/api.mjs`, `boot.run()`: `const modvis = (await kvGet("module_visibility", {})) || {};`
  beside the saved-wording read, and `module_visibility: modvis,` in the reply. `kvGet` was already
  imported (line 48). **Tier unchanged** — `boot` may only ever compose `user`, and this store is
  `user`-readable by the same argument the saved wording makes.
- The Mock's `boot` handler: `module_visibility: s.module_visibility || {}`, same field, same shape,
  same position above the shared director gate.
- `repo/assets/js/app.js`: the parallel `loadModuleVisibility()` is **gone** — from the cold-load
  `Promise.all` and from the file (0 occurrences) — and `applyModuleVisibility(r.module_visibility)`
  now sits inside `loadServerData()`'s success branch, with `applyModuleVisibility(null)` on its
  failure branch.

**Two things got better than the interim version, and both are worth naming.**

*One request, not two.* The cold load is back to `Promise.all([loadServerData(), warmRouteData(h)])`.
`ops/p12_localfirst.mjs` — "progress held on the device, and **one boot request**" — passes 27/27.

*Three sign-in paths, not one.* The merge is inside `loadServerData()`, and that function is called
from **three** places (`afterSignedIn()` and two more `Promise.all([loadServerData(), warmRouteData(dest)])`
sites at ~l.13397 and ~l.19314). The interim version patched only `afterSignedIn()`, so the other two
paths would have painted from the file's flag. Folding it into `boot` closed that without anybody
having to notice it.

**The standalone read action is removed from BOTH halves.** Per the ruling: keep it only if something
still calls it. Nothing does — `grep` for `api("moduleVisibility"` in `repo/assets/js/` returns
nothing. The pane's own `applyModuleVisibility(r.visibility)` reads the **write** action's reply
(`adminSetModuleVisibility` returns `{ ok, visibility }`), which is a different action and is
untouched. So `moduleVisibility` is gone from `netlify/actions/content.mjs` and from the Mock, with a
comment above the write action saying it existed and why it went, so nobody adds a second door back.

**Live action count: 116 → 115.** `node ops/p7_tiers.mjs` →
`8 passed, 0 failed — 115 live actions, every one declaring a real tier`. `gates/parity.mjs` stays
clean, with no new orphan on either side.

---

## EVERY ACCEPT LINE, WITH EVIDENCE

All browser evidence is DOM-text read off the running page, driven with Playwright
(`/opt/pw-browsers/chromium`) against `node ops/dev.mjs --seed` on `http://127.0.0.1:8888`, signed in as
`director@wisc.edu / local-demo-1` (super) with the notice accepted the way `ops/p11_sixfeatures.mjs`
accepts it. Drivers are scratch, under `/tmp`, and are **not** added to any gate list.

### 1 · Flip phishing hidden→shown → three listings, no rebuild; flip back → gone; address renders both ways

`node /tmp/PH2-accept1.mjs` — **12 passed, 0 failed**, driven **through the pane**, never through the API.
► **The driver was strengthened after review**: it now COUNTS the anchors on the area page pointing at
the module and asserts exactly one, instead of asking whether the page's text contains the title. The
old assertion was satisfied by a duplicate, which is how a training listed twice was recorded as a
pass — the reviewer's method, adopted, and it is what proves P0-1 fixed rather than moved.

```
  ok   the pane flips it to Shown            toast: Shown.
  ok   showing never opens a dialog
  ok   shown: in the area page list          (#/area/business names "Avoid Phishing")
  ok   shown: listed EXACTLY ONCE on the area page — counted, not matched on words
  ok   shown: in the sub-nav row             (a.sub-link href === "#/module/phishing")
  ok   shown: in the search overlay results  (#search-results carries that href)
  ok   shown: its own address renders
  ok   the pane flips it to Hidden           toast: Hidden.
  ok   hidden: gone from the area page list
  ok   hidden: gone from the sub-nav row
  ok   hidden: gone from the search overlay results
  ok   hidden: its own address STILL renders
```

No reload and no rebuild happens anywhere in that run — the flip repaints the client that made it.

**► Listening and Leadership — the same round trip, and it is now a real one.** The owner's ruling of
3 September 2026 gave the training a home: its registry row carries `area: "wellness"` and no
`status: "soon"`, so all three listings and its own page are observable. The same driver, pointed at
Wellness & Support:

```
$ MODID=competencies MODAREA=wellness NEEDLE="Listening and Leadership Competencies" \
    node /tmp/PH2-accept1.mjs
  ok   the pane flips it to Shown            toast: Shown.
  ok   showing never opens a dialog
  ok   shown: in the area page list          (#/area/wellness names it)
  ok   shown: listed EXACTLY ONCE on the area page — counted, not matched on words
  ok   shown: in the sub-nav row             (a.sub-link href === "#/module/competencies")
  ok   shown: in the search overlay results
  ok   shown: its own address renders
  ok   the pane flips it to Hidden           toast: Hidden.
  ok   hidden: gone from the area page list
  ok   hidden: gone from the sub-nav row
  ok   hidden: gone from the search overlay results
  ok   hidden: its own address STILL renders
12 passed, 0 failed
```

`Page Not Found` is gone with `status: "soon"` — `/tmp/PH2-accept2.mjs` reads the page both ways and
gets the same real screen each time:

```
  #/module/competencies while SHOWN  reads: "Wellness & Support Listening and Leadership Competencies …"
  #/module/competencies while HIDDEN reads: "Wellness & Support Listening and Leadership Competencies …"
  ok   competencies: its own address renders the training while shown
  ok   competencies: its own address STILL renders while hidden
  ok   competencies: its address answers IDENTICALLY shown and hidden — the switch does not change reachability
```

This is the round trip the item's *Why* named: the hidden competencies track was offered by site
search and by nothing else. It is now out of all three listings while hidden, in all three while
shown, and reachable by its address either way.

### 2 · A member is refused; a non-super admin is refused server-side and meets no dead button

`/tmp/PH2-accept2.mjs`, driving the API with a cookie-bearing session, and the pane in a browser.
Both accounts were created through the existing admin flow (`adminImportPeople`, the `makeAccount`
helper copied from `ops/suite_safety.mjs`):

```
  ok   a signed-in MEMBER calling adminSetModuleVisibility is refused
         member was told: "This page is for directors."
  ok   a member's own boot payload still CARRIES module_visibility — it decides what they are offered
  ok   a signed-in DIRECTOR who is not super is refused SERVER-SIDE
         director was told: "This is a super admin job."
  ok   a non-super director is redirected away from the pane rather than shown a control they cannot use
  ok   and the Training group does not offer them the card either — no dead button anywhere
```

The pane is `superOnly: true`, which is the site's settled answer to a dead button and the pairing
Restore Points, Import Roster and People Finder already carry: the tier is the permission, and a
director never meets a control they cannot use. The card is absent from `#/admin/section/training`
for them, and `#/admin/trainingpages` redirects.

### 3 · SITE_STORES mutation — see MUTATION RUNS below. Both halves cited.

### 4 · Boot-merge stub mutation — see MUTATION RUNS below. Both halves cited.

### 5 · Full `node ops/check.mjs` green, pre-existing counts, parity clean — see CHECK VERDICT below.

### 6 · The edit log carries one row per flip: actor, training id, prev and next

`/tmp/PH2-accept2.mjs` prints them straight out of the dev database via `adminEdits`:

```
2026-09-03T08:44:57Z  director@wisc.edu  [super]  Training pages  target=competencies  prev={"competencies":"shown"}   next={"competencies":"hidden"}
2026-09-03T08:44:52Z  director@wisc.edu  [super]  Training pages  target=competencies  prev={"competencies":null}      next={"competencies":"shown"}
2026-09-03T08:44:29Z  director@wisc.edu  [super]  Training pages  target=phishing      prev={"phishing":"shown"}       next={"phishing":"hidden"}
2026-09-03T08:44:29Z  director@wisc.edu  [super]  Training pages  target=phishing      prev={"phishing":"hidden"}      next={"phishing":"shown"}
```

`prev: null` is the id having no entry yet — the shipped default still answering — kept distinct from
an explicit `"shown"` on purpose, so a reader can tell the first flip from a later one.

### Extra — the confirm dialog, and the Mock half

**The dialog** (`/tmp/PH2-accept2.mjs`, on `compliance`, whose requirement is Active and assigned to
everyone). Read off the open `<dialog>`:

```
  title: "Hide Organizational & GSSF Compliance?"
  body:  "Members still see its requirement on the Training page."
  foot:  ["Keep It Shown","Hide"]
  ok   the dialog names the consequence once, and says nothing else
  ok   nothing in it says Withdraw, Delete, Visible or Invisible
  ok   declining the dialog leaves it Shown
```

It is the **one shared dialog** (`appDialog`, id `modvis-dlg`). Showing never asks; hiding a training
with no live requirement never asks (`phishing` has none in the shipped plan, and Accept 1 asserts
`showing never opens a dialog`).

► **And it now asks on the two signable policy documents too** (`/tmp/PH2-dialog.mjs`, added after
review). Their requirement ids differ from their module ids — `ai-use` names module `ai-policy`,
`spill-ai-use` names `spill-ai-policy` — and the first lookup matched on the module the site thinks
you can *walk*, so hiding a policy assigned to everyone flipped with no confirm at all:

```
$ node /tmp/PH2-dialog.mjs
  ok   hiding compliance (requirement id === module id) opens the confirm
         title: "Hide Organizational & GSSF Compliance?"
  ok   hiding ai-policy (requirement `ai-use`, everyone except spill) opens the confirm
         title: "Hide AI Use Policy?"
  ok   hiding spill-ai-policy (requirement `spill-ai-use`, assign {spill:true}) opens the confirm
         title: "Hide Badger SPILL AI Policy?"
  ok   hiding phishing — no requirement in the shipped plan — asks nothing
10 passed, 0 failed
```

Each one names the consequence once and declining leaves the page Shown.

**Two of the pane's six rows are signable policy documents, and that is worth saying out loud.**
`MODULE_VIS_IDS` is `Object.keys(GATED_CONTENT)`, and `ai-policy` and `spill-ai-policy` are
`type: "notice-doc"`, not trainings — so a super admin can de-list a policy members are expected to
find and sign. The item licensed this ("the six gated trainings") and the review is right that the
first report did not name it. Nothing breaks: the page still renders by its address with its sign
control, and `noticeState` is unaffected. With the fix above, hiding either of them now asks first.

**The Mock half** (`node /tmp/PH2-mock.mjs`, against the folded preview over `file://`, where the demo
dispatcher *is* the backend) — **7 passed, 0 failed**: six rows, each with its owning directorate's
accent written as `--acc/--acc-ink/--acc-tint/--tint` (`competencies` correctly carries none and falls
through to grey), a flip accepted and repainted, persisted under `module_visibility` in the demo store,
and the area page and sub-nav gaining then losing the row with no reload.

---

## GENERATED-FILE TABLE

The same ten-file table PH-1 used, checksummed before any edit and after the final
`derive-builtin-modules` + fold + build. **Two movers, both expected; eight unchanged.**

| File | Before → after | Moved? | Why |
|---|---|---|---|
| `repo/assets/js/copy-index.js` | `0f848ec0…` → `47b51dcd…` | **moved** | Written by the fold. Expected: the pane's new `edt()/edb()/ed()/edf()` keys join the copy index. |
| `netlify/lib/builtin-admintext.mjs` | `4a5a5269…` → `843e0d48…` | **moved** | Written by `ops/build_public.mjs` from the ADMIN-TEXT region. Expected: 13 new keys — `app:top:training-pages`, `app:top:pages`, `app:top:training-pages-note`, `app:modvis:shown`, `app:modvis:hidden`, `app:modvis:list`, `app:modvis:not-saved`, `app:modvis:now-hidden`, `app:modvis:now-shown`, `app:modvis:confirm-title`, `app:modvis:confirm-body`, `app:modvis:keep`, `app:modvis:hide`. |
| `netlify/lib/builtin-content.mjs` | `07e066e2…` | unchanged | **Must not move — it did not.** No module JSON was touched; the registry edit is metadata, not content. |
| `repo/assets/js/img-manifest.js` | `d5eb865f…` | unchanged | No images. |
| `repo/modules/resources.json` | `da0d5f9b…` | unchanged | No resource terms. |
| `netlify/lib/builtin-training.mjs` | `de955a3e…` | unchanged | No requirement changed. |
| `netlify/lib/builtin-homecards.mjs` | `7fc82df6…` | unchanged | No home card. |
| `netlify/lib/builtin-notice.mjs` | `f09e8367…` | unchanged | No notice document. |
| `netlify/lib/builtin-modules.mjs` | `dc7b89c0…` | ► unchanged, **and the registry WAS edited** | `node netlify/lib/derive-builtin-modules.mjs` was run after the `competencies` edit and reported `already up to date — skills-guide 40 · competencies 40 · compliance 77 · phishing 21`. It derives the **step count per gated module** from `repo/modules/*.json`; it does not read `area` or `status`, so a registry row's home and its `soon` flag cannot reach it. Checked rather than assumed, because the ruling asked whether it moved. |
| `MAP.md` | `9ba29cb3…` | unchanged **here** | No tracked file was added or removed, so the tree half is unchanged. It now counts **115 actions against MAP.md's 114** (116 at the interim stage, back to 115 once the
standalone read action was removed), and `python3 tools/make_map.py --check --strict` still says `MAP OK` because it cannot judge staleness with no `.git`. **Regenerate on his machine after `git add`** — same note PH-1 carried. |

`preview/*.html` and `public/` also regenerate and are not committed.

---

## CHECK VERDICT

`node ops/check.mjs`, full run against the final tree **after the fix round**, captured to
`/tmp/PH2-check.log`:

```
everything passed — this is worth a deploy
```

Baseline (`/tmp/PH2-check-before.log`, taken before any edit) said the same. The not-blocking counts:

| Gate | Baseline | Now | |
|---|---|---|---|
| drift | 17 P1 | **17 P1** | unchanged |
| coverage | 257 P1 | **260 P1** | **+3, mine, explained below** |
| placeholders | 2 P1 | **2 P1** | unchanged |
| inplace | 6 P1 | **6 P1** | unchanged |
| parity | clean | **clean** | 0 P0, 0 P1; the two P2 orphan lines are the same pre-existing ones and name none of my actions |

**The three new coverage findings, named:**

```
app.js:1299   "Training pages"              — the EDIT_LABELS entry
app.js:7822   "Training page visibility"    — the Mock's site-snapshot LABELS entry
backend:2898  "Training page visibility"    — SITE_LABELS in netlify/actions/content.mjs
```

All three are **label-map values**, and every one of their 43 + 12 + 12 siblings in those same three
object literals is already uncovered for the same reason: `gates/coverage.mjs` does not recognise a
label map as a category. Closing them means widening a category in that gate, which is not on this
item's file list. Nothing else moved: the pane's own copy is fully keyed.

Two earlier drafts cost more and were reduced rather than explained away — the `|| "That"` fallback in
both halves' refusals became its own keyed sentence (`Unable to Save. Choose a training page.`), which
took the delta from +4 to +2 before the `EDIT_LABELS` fix added the third.

`ops/p7_tiers.mjs`: 8 passed, 0 failed — *115 live actions, every one declaring a real tier*
(116 at the interim stage; the standalone read action came out when the field joined `boot`).
`gates/route_manifest.mjs`: 0 findings; corpus now 25 panes (21 render), 28 admin addresses.
`ops/p12_localfirst.mjs` — *progress held on the device, and **one boot request*** — 27 passed,
0 failed, run on its own against `ops/dev.mjs` as well as inside the suite above.
**The six post-review fixes moved none of these counts** — drift 17, coverage 260, placeholders 2,
inplace 6, parity clean, render clean, all 15 database suites 0 failed, exactly as before them.

---

## MUTATION RUNS — both halves of each

### A · `SITE_STORES` (Accept 3)

**First, the honest part: nothing in this harness guards that list.** The item says
`ops/p11_sixfeatures.mjs` "refuses a key an action writes that the snapshot does not cover", and
`netlify/actions/content.mjs`'s own comment names `ops/p11_siteroll.mjs`. **`ops/p11_siteroll.mjs` does
not exist in this tree**, and p11_sixfeatures was measured both ways:

```
with    "module_visibility" in SITE_STORES → p11_sixfeatures: 38 passed, 0 failed
without "module_visibility" in SITE_STORES → p11_sixfeatures: 38 passed, 0 failed
```

So the suite the item names does not discriminate. `ops/p11_sixfeatures.mjs` is read-only on this item,
so the consequence was driven instead, in a scratch driver: a restore point taken before a flip must
put the flip back.

**Broken half** — `"module_visibility"` commented out of `SITE_STORES`, rebuilt, dev restarted:

```
$ node /tmp/PH2-sitestores.mjs
  ok   the store says shown before the restore point
  ok   a restore point saves
  ok   the store says hidden after the change
 FAIL  the rollback preview NAMES "module_visibility" among the stores that would move — the key is in SITE_STORES
         SITE_STORES does not carry "module_visibility", so a restore point does not see it: []
  ok   the site rolls back
 FAIL  restoring puts "module_visibility" back to what the restore point held — a store an action
       writes and a restore point does not carry is a change nobody can undo
         after the restore the store says {"phishing":"hidden"}; it should say {"phishing":"shown"}
4 passed, 2 failed
```

Both failures **name the key**.

**Restored half** — file restored from a byte-for-byte copy (`md5sum` compared, identical), rebuilt:

```
$ node /tmp/PH2-sitestores.mjs
6 passed, 0 failed
```

### B · The boot merge (Accept 4)

Driver kept at **`/tmp/PH2-roundtrip.mjs`**, as the brief requires. It is the only check that goes red
if the merge is stubbed — every other part of PH-2 works without it, because a flip repaints the client
that made it. It flips in the pane, **reloads**, and asserts both the pane and the area page.

**Healthy half** (before the mutation):

```
$ node /tmp/PH2-roundtrip.mjs
  ok   the store says shown
  ok   THE BOOT MERGE: after a reload the pane still reads Shown — module_visibility was merged onto
       DATA.registry.modules[].hidden before first paint
  ok   THE BOOT MERGE: after a reload the area page lists it — the merge reached the listing, not just the pane
  ok   the store says hidden
  ok   THE BOOT MERGE: after a reload the pane still reads Hidden
  ok   THE BOOT MERGE: after a reload the area page does NOT list it
6 passed, 0 failed
```

**Broken half** — the merge call commented out
(`/* PH-2 MUTATION, TEMPORARY: applyModuleVisibility(r && r.ok ? r.visibility : null); */`), refolded,
rebuilt, dev restarted:

```
$ node /tmp/PH2-roundtrip.mjs
  ok   the store says shown
 FAIL  THE BOOT MERGE: after a reload the pane still reads Shown — module_visibility was merged onto
       DATA.registry.modules[].hidden before first paint
         the pane reads hidden; the store says {"phishing":"shown"}
 FAIL  THE BOOT MERGE: after a reload the area page lists it — the merge reached the listing, not just the pane
         #/area/business does not name "Avoid Phishing" after a reload, so the stored state never
         reached DATA.registry.modules[].hidden
 FAIL  the store says hidden
3 passed, 3 failed
```

The two assertions that fire first **name the merge**, not a downstream symptom. (The third is a
knock-on: with the merge stubbed the pane already read `hidden`, so the second flip was a no-op click.)

**Restored** — `app.js` restored from a byte-for-byte copy (`md5sum` compared, identical), refolded,
rebuilt, dev restarted, re-run: **6 passed, 0 failed**. No `PH-2 MUTATION` marker survives anywhere in
the tree (grepped).

**► After the boot fold, the healthy run was repeated and is still 6/6** — this time with the merge
reading `r.module_visibility` off the boot payload rather than a second request. **The mutation pair
above was NOT re-broken**: the stub proved what it had to prove about `applyModuleVisibility()`, and
that function and its assertions are unchanged; only where its argument comes from moved. Re-breaking
a proven calibration to watch it fail again buys nothing and risks leaving a stub behind.

---

## UNVERIFIED

*Two entries that stood here are gone, both closed by the rulings of 3 September 2026: the bootstrap
payload (the read now rides in `boot` — see RESOLVED) and Listening and Leadership's three listings
(its registry row has a home and no `soon` flag — see Accept 1).*

1. **The deployed site.** Everything here is `ops/dev.mjs` and the folded preview. Nothing was pushed;
   PH-3 is the publish and it is his.
2. **A director who is a `super` in one directorate only.** Not a state this site has — the tiers are
   member / director / area-scoped-director / super — so "non-super admin" was proven with a plain
   director, which is the case the item means.
3. **Screenshots.** Evidence is DOM text and computed attributes read off the running page rather than
   images; the brief allows either.

---

## NOTES_FOR_NEXT

1. **`MAP.md` is stale by one action.** 114 → 115. Regenerate with
   `python3 tools/make_map.py --html` on his machine after `git add`, in the same commit — the
   container has no `.git`, so the staleness arm cannot judge it here.
2. **Two comments in the tree name a check that does not exist.** `netlify/actions/content.mjs`
   (above `SITE_STORES`) says `ops/p11_siteroll.mjs` fails when an action writes a key the snapshot does
   not cover; that file is not in this tree, and `ops/p11_sixfeatures.mjs` — which the QUEUE item names
   instead — was measured and does not discriminate. **Nothing guards `SITE_STORES`.** That is a real
   gap and it is one small static check (read the `kvSet("…")` literals out of
   `netlify/actions/*.mjs`, require each to appear in `SITE_STORES` or in a named exemption). It should
   retire something under the rig's own no-new-gate rule; the honest candidate is the sentence in the
   comment, which currently reads as coverage.
3. **Search loses exactly the two pages the switch can put back — no more.** `buildSearchIndex()`
   now honours `hidden` **only for the six ids the Training Pages pane governs**, so `phishing` and
   `competencies` leave the search box while Hidden and return the moment he flips them Shown. The
   first cut of this honoured `hidden` for every row and took five more member-facing pages with it
   (`help`, `legal`, `changelog`, `design-system`, `initiatives`) — none of which has a row in the
   pane, and `#/module/help` is linked from nowhere, so search was its only route. Caught in review,
   ruled and narrowed; measured before and after with `/tmp/PH2-search.mjs`. The other three hidden
   rows (`bizdev`, `governance`, `programs-playbook`) are `soon` stubs and were never in search on
   HEAD either — asserted, so a change that starts indexing stubs is caught.
4. **PH-3 unchanged by this.** Both trainings stay hidden after the publish: `hidden: true` is still
   on the `phishing` and `competencies` rows and this store is empty until somebody flips it. He
   unveils each with the switch — which is the whole point of PH-2 landing before PH-3.
5. **Listening and Leadership is now a Wellness & Support page, and nothing announces it.** Its
   registry row moved from no directorate to `wellness` on the owner's ruling. Nobody sees it until it
   is flipped Shown, so there is no member-facing surprise — but the Wellness & Support area page will
   gain a card the first time it is, and that is a page the W&S team may want to look at first.
6. **One stale reference survives and is not on any file list.** `gates/portready.mjs:120` still
   says "Spotting a Phishing Email" inside a comment. `docs/directorates/business.md` and
   `tools/phishing_sheet.py` were licensed and are fixed; that third one needs a line of its own.
   Related, and PH-1's own report already volunteered it: **no changelog row records the rename or
   the rewrite** — `repo/modules/changelog.json` has zero occurrences of either title, so PH-1's
   Accept line 3 ("hits only changelog history rows") holds only vacuously.
7. **Two more things arrive with PH-3 that are not in PH-3's Accept**, both raised in review and both
   real: a restore point taken before this ships will not restore training-page visibility (a new
   store is absent from every older snapshot, so a rollback leaves the switch where it is while
   everything else moves), and `#/module/competencies` changes from "Page Not Found" to a live page
   for every signed-in member the moment the publish lands, with no switch flipped — because the
   ruling deleted its `soon` flag. `hidden: true` keeps it out of every listing, so nobody stumbles
   on it, but the address behaves differently and no changelog row says so.
8. **Scratch files, all under `/tmp`, none committed:** `PH2-roundtrip.mjs` (kept by name, as required),
   `PH2-accept1.mjs`, `PH2-accept2.mjs`, `PH2-sitestores.mjs`, `PH2-mock.mjs`, `PH2-search.mjs`,
   `PH2-dialog.mjs`, the `PH2-dbg*.mjs` throwaways, `PH2-check.log`, `PH2-check-before.log`, `PH2-gen-before.txt`, `PH2-gen-after.txt`,
   `PH2-cov-final.txt`.

---

## FIX ROUND, post-review

Against `/tmp/REVIEW-phishing-port.md` (verdict BLOCK: 1 P0 · 2 P1 · 7 P2). Six findings were
licensed for fix. **All six fixed; none blocked.** The review's other findings are recorded in
NOTES_FOR_NEXT rather than fixed, because each is a ruling or a file this item does not open.

| Finding | What changed | Re-run evidence |
|---|---|---|
| **P0-1** · flipping Listening and Leadership Shown listed it **twice** on the Wellness area page | `repo/assets/js/app.js` `dpModuleList()`: the hardcoded `competencies → wellness` union and the comment that justified it are **deleted**. That union existed only because the row carried `area: ""`; the ruling gave it a real home, so `modulesOf()` returns it like any other module and the concat was a duplicate. `!m.hidden` in the deleted filter is not lost — `modulesOf()` enforces `hidden` for every caller, once. | `/tmp/PH2-accept1.mjs` strengthened to **count anchors** per module id on the area page and assert exactly 1 — the reviewer's method. Competencies in Wellness: **12 passed, 0 failed**, including `shown: listed EXACTLY ONCE on the area page`. Phishing in Business, the control: **12 passed, 0 failed**. |
| **P1-1** · site search silently lost five member-facing pages the switch cannot bring back | `buildSearchIndex()`, **both** loops: `if (m.hidden) return;` → `if (m.hidden && GATED_MODULE[m.id]) return;`. The filter narrows to the six ids the pane governs; a page whose visibility nobody can change is searchable exactly as on HEAD. The two tests are kept identical on purpose — a difference between them is a page findable by its middle and not by its name. | `/tmp/PH2-search.mjs` — **14 passed, 0 failed**. The reviewer's four queries answer as they did on HEAD: `Help` → help · initiatives · changelog · design-system; `Privacy` → legal; `Design System` → design-system; `Initiatives` → initiatives. `phishing` and `competencies` stay out while Hidden and appear once Shown. `bizdev`/`governance`/`programs-playbook` asserted **absent** — they are `soon` stubs and were never indexed on HEAD either, so the review's "ten pages" is six. |
| **P1-2** · the new `api.mjs` comment argued from an action that no longer exists | Both sentences rewritten. The field is tier `user` because **`boot` is tier `user`** and because of what the store is — one object saying which training pages are listed to members, carrying no roster, no progress and no wording. The comment now also records that a standalone read existed for a day and was removed when the field landed here, which is what `netlify/actions/content.mjs` already says above the write action. | `grep -rn moduleVisibility netlify/ repo/assets/js/ gates/ ops/` (excluding `adminSetModuleVisibility`) → **0 hits**. The two files no longer contradict each other. |
| **P2-1 wrinkle** · hiding a signable policy assigned to everyone asked nothing | New `modvisModuleOf()`: `reqModuleOf()` is asked first, then the requirement's own `module` field, then its `id`, each checked against the registry. `reqModuleOf()` answers a narrower question — is there something *walkable* behind this requirement — and returns `""` for rows whose `module` field plainly names a page. `modvisAssigned()` also learned `assign: { spill: true }`, which is how the SPILL policy ships and which `assignSummary()` renders as "Unassigned". | `/tmp/PH2-dialog.mjs` — **10 passed, 0 failed**. `ai-policy` (requirement `ai-use`) and `spill-ai-policy` (requirement `spill-ai-use`) now open the confirm; `compliance` still does; `phishing`, which nobody owes, still asks nothing. Each names the consequence once; declining leaves the page Shown. |
| **P2-5** · the Mock accepted ids the server refuses | `if (!GATED_MODULE[mvId])` → `if (!Object.prototype.hasOwnProperty.call(GATED_MODULE, mvId))` — a set test, matching what the server's `MODULE_VIS_IDS.indexOf()` asks, with the same refusal sentence. | Side-by-side repro re-run: `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `valueOf`, `isPrototypeOf` were `true` in the old Mock and `false` in the server; they are now `false` in both. `phishing` `true` in both, `nope` `false` in both. **No divergence left.** |
| **P2-6** · stale references left by the rename | `docs/directorates/business.md:95` and `tools/phishing_sheet.py:8` → `Avoid Phishing`. One line each, nothing else in either file. | `grep -rn "Spotting a Phishing Email" docs tools repo netlify` → only `gates/portready.mjs:120`, which is not on the file list and is untouched. Recorded in NOTES_FOR_NEXT #6. |

**Not fixed, and why** — every one is either a ruling or outside the licensed files, and each is now
carried in NOTES_FOR_NEXT rather than left in a review nobody re-reads: **P2-2** nothing guards
`SITE_STORES` (note 2 — needs a small static check that retires something); **P2-3** an older restore
point will not restore visibility and **P2-4** `#/module/competencies` starts rendering at publish
(both note 7 — release-note lines for PH-3); **P2-7** the `priya.venkatesan@wisc.edu` domain is PH-1's
and is for Nicholas's own eyes at PH-3. **P2-1's main point** — that two of the pane's six rows are
signable policy documents — is now named in the Accept evidence above, which is what the review asked
for.

**What did NOT change, checked rather than assumed:** the generated-file table (same two movers, same
checksums — `derive-builtin-modules.mjs` reports `already up to date`, so `builtin-modules.mjs` is
still not a mover), `gates/parity.mjs` (0 P0, 0 P1, the same two pre-existing P2 orphan lists), and
the mutation pair for the boot merge, which stays proven and was **not** re-broken: the stub proved
what it had to about `applyModuleVisibility()`, and neither that function nor its assertions moved.

---

## REBASED ONTO b8e835c

The owner's repo moved while this was built: a concurrent session landed fifteen commits ("batch 2",
HEAD `b8e835c`) touching `app.js`, `content.mjs`, `api.mjs`, `portready.mjs`, `routes.json` and the
generated files. **This change set is rebased onto theirs, never delivered over it.** Everything
below was done in `/home/claude/v23b` (their working tree at `b8e835c`); `/home/claude/v23` and
`/home/claude/v23-pristine` are reference only and were not written to.

The ten SOURCE files were re-applied as a patch (old-pristine → our build); generated files were
deliberately excluded and regenerated on top of batch 2 instead.

### Applied clean — no hand-resolution

`repo/modules/phishing.json` · `repo/modules/registry.json` · `netlify/lib/editlog.mjs` ·
`docs/directorates/business.md` · `tools/phishing_sheet.py` — no offset at all.
`netlify/functions/api.mjs` (offset 19) · `gates/portready.mjs` · `gates/routes.json` (offset 1) ·
and eleven of `app.js`'s fourteen hunks and three of `content.mjs`'s five — offsets only, meaning
batch 2 moved lines above ours and nothing else.

### Five conflicts, all resolved by intent — 2 files, 5 hunks

| # | Where | The batch-2 context I merged into | How it was resolved |
|---|---|---|---|
| 1 | `app.js` hunk 5 — the Mock's site-snapshot list | Batch 2 **removed the workbook store**, so their list ends `"training_plan", "training_custom"];` and their `LABELS` ends `training_custom: "Added training" };` — our patch context still carried `"sheet_url"` after it | `"module_visibility"` appended after `training_custom`, and `module_visibility: "Training page visibility"` after `training_custom: "Added training"`. Their removal stands; ours is additive. No collision in meaning. |
| 2 | `app.js` hunk 8 — `buildSearchIndex()` destinations loop | Batch 2 added **PRIV-002**: `if (!inMemberSearch(m)) return;   /* PRIV-002 — see above */` right under `if (m.status === "soon") return;` | Our `if (m.hidden && GATED_MODULE[m.id]) return;` placed **after** theirs, so their check keeps its own comment adjacent. Both filters apply. |
| 3 | `app.js` hunk 9 — the passages loop | Same, under their two-line comment *"the SECOND walk, and the one that actually carried the release notes"* followed by `if (!inMemberSearch(m)) return;` | Same placement, same test, kept byte-identical to the destinations loop. |
| 4 | `content.mjs` hunk 4 — `SITE_STORES` | Batch 2 **removed `"sheet_url"`**; their array ends `"training_plan", "training_custom",` | `"module_visibility"` appended after `training_custom`, comment reworded to say so. |
| 5 | `content.mjs` hunk 5 — `SITE_LABELS` | Same removal; their map ends `training_custom: "Added training",` | `module_visibility: "Training page visibility",` appended. |

**No hunk collided in MEANING**, so nothing was stopped on. Conflicts 2 and 3 are the interesting
pair and they *agree* with us: batch 2's own PRIV-002 comment states, in their words, that
"`hidden` is not the discriminator and must not become one: `help` and `legal` are hidden too, and
the privacy notice is the last thing a member should have to find by luck." That is the same ruling
the review's P1-1 produced here, arrived at independently, and our narrowed
`m.hidden && GATED_MODULE[m.id]` is what satisfies it. The re-landed comment now cites theirs.

**Checked, not assumed, after the rebase:** the two edit-log label maps are still identical
**including key order** (44 keys each, `JSON.stringify` equal) — batch 2 touched `p5_editlog` and
`p7_tiers`, and that invariant is what `p5_editlog` asserts.

### Generated files — regenerated on top of batch 2, never copied across

`derive-builtin-modules.mjs` + the fold + `ops/build_public.mjs` were run in `v23b`. First the
control: the same three commands in `v23b-pristine` reproduce its committed generated files with
**zero diff**, so batch 2's tree was in sync and any movement below is ours.

| File | Moved? | Why |
|---|---|---|
| `repo/assets/js/copy-index.js` | **moved** | the pane's new copy keys |
| `netlify/lib/builtin-content.mjs` | **moved** | PH-1's `phishing.json` rewrite — this rebase carries PH-1 and PH-2 together, so it moves here where it did not in the PH-2-only table above |
| `netlify/lib/builtin-admintext.mjs` | **moved** | the 13 new admin-text keys |
| the other seven | unchanged | as before; `derive-builtin-modules` reports `already up to date` |

**Batch 2's own generated changes survive underneath ours, asserted key by key:** their
`ADMIN_TEXT` has 1014 keys, ours 1027 — **every one of their keys is present, none of their values
changed, and the 13 added are exactly ours** (`app:top:training-pages`, `app:top:pages`,
`app:top:training-pages-note`, and the ten `app:modvis:*`). Their own removal of one key from the
older HEAD survives too.

### Re-verified on b8e835c

| Check | Result |
|---|---|
| flip drive, phishing → Business, **counting anchors** | 12 passed, 0 failed — incl. *listed EXACTLY ONCE* |
| flip drive, competencies → Wellness & Support, **counting anchors** | 12 passed, 0 failed — incl. *listed EXACTLY ONCE* |
| search probes | 14 passed, 0 failed |
| search, candidate vs **batch-2 HEAD itself** (two servers, same script) | `Help` · `Privacy` · `Design System` · `Initiatives` · `Phishing` · `Listening and Leadership` return **byte-identical module hits on both** while the two governed pages are Hidden; the switch adds them when Shown |
| the confirm on ai-policy / spill-ai-policy / compliance | 10 passed, 0 failed |
| boot-merge round trip | 6 passed, 0 failed |
| tiers, edit log, non-super refusals | 24 passed, 0 failed |
| `module_visibility` in the site snapshot | 6 passed, 0 failed |
| the Mock half, in the folded preview | 7 passed, 0 failed |
| `ops/p7_tiers.mjs` | **13 passed, 0 failed — 114 live actions** (batch 2 added assertions and removed actions; 113 + ours) |
| `ops/p12_localfirst.mjs` | **27 passed, 0 failed** |
| `gates/parity.mjs` | **0 P0, 0 P1**, and the two P2 orphan lists are byte-for-byte `v23b-pristine`'s |
| **full `node ops/check.mjs`** → `/tmp/PH2b-check.log` | **`everything passed — this is worth a deploy`** |

**Counts are quoted against a FRESH batch-2 baseline, not the old one** — batch 2 moved several of
them on its own. `node ops/check.mjs` was run on `v23b-pristine` too (`/tmp/PH2b-check-pristine.log`,
also fully green), and the candidate's whole-file diff against it is **three lines**:

```
  the published output   4473 KB -> 2458 KB   ⇒   4494 KB -> 2464 KB    (the rewrite + the pane)
  MAP                    990 files, 113 actions ⇒ 995 files, 114 actions (4 history records + the
                                                                          sheet in _xfer; our action)
  coverage               255 P1               ⇒   258 P1                (our three label-map values)
```

Everything else — drift **16 P1** (batch 2 moved this from 17 on its own), placeholders 2, inplace 6,
parity/security/portready/render clean, all 15 database suites 0 failed — is **identical on both**.

### The final change set

`diff -rq` `v23b-pristine` → `v23b` (excluding `node_modules`, `preview`, `public`, `archive`) names
**seventeen entries and nothing else**: the ten sources, the three regenerated movers, the four run
records added under `docs/history/20260903/phishing-port/`, and `_xfer/` (the owner's sheet, present
in the working tree and absent from a fresh extract — out of scope, as the review also classified it).
No file outside that set was touched.
