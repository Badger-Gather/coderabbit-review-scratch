# REVIEW — PH-1 (phishing content port) + PH-2 (Shown/Hidden switches)

**VERDICT: SHIP — on `/home/claude/v23b`, rebased onto b8e835c**

Round 3, after the rebase onto the owner's new HEAD. **All five conflict resolutions are correct,
batch 2's work survives underneath ours in every one of them, and the search filter composes with
`inMemberSearch()` without a double negation or an ordering bug.** Round 1's 1 P0 and 2 P1s stayed
fixed across the rebase; the round-2 verification carries over because every other line of ours
landed byte-identical. **0 P0 · 0 P1 · 5 P2 standing**, all five unchanged on b8e835c — every one is
a ruling for Nicholas or a release-note line for PH-3, and none blocks the publish.

I changed nothing in any tree; every build, server and driver ran against copies under my
scratchpad.

---

# REBASE VERIFICATION — b8e835c

### 1 · The change set — exactly what was licensed, nothing more

`diff -rq --exclude=node_modules --exclude=preview --exclude=public --exclude=_xfer
--exclude=archive` between `/home/claude/v23b-pristine` and `/home/claude/v23b`:

```
docs/directorates/business.md · gates/portready.mjs · gates/routes.json
netlify/actions/content.mjs · netlify/functions/api.mjs · netlify/lib/editlog.mjs
repo/assets/js/app.js · repo/modules/phishing.json · repo/modules/registry.json
tools/phishing_sheet.py                                              <- the TEN sources
netlify/lib/builtin-admintext.mjs · netlify/lib/builtin-content.mjs
repo/assets/js/copy-index.js                                         <- the THREE regenerated movers
Only in v23b/docs: history   ->  docs/history/20260903/phishing-port/  (4 files, 136 KB)
```

**Ten sources + three regenerated movers + the one history folder. No other file, and no new file.**
The history folder holds `PH1-report.md`, `PH2-report.md`, `REVIEW-phishing-port.md` and
`COMMIT-MSG.txt`; the commit message is accurate about what shipped and carries the right trailers.

### 2 · The five conflict hunks, read in context

All five resolve **additively**, with batch 2's change intact underneath:

| # | Batch 2's change | What I read in `v23b` |
|---|---|---|
| 1 | the Mock's snapshot lists lose the **workbook store** | `STORES` ends `"training_plan", "training_custom", "module_visibility"];` and `LABELS` ends `training_custom: "Added training", module_visibility: "Training page visibility" };` — **`sheet_url` is not resurrected anywhere**: `grep -n sheet_url` over `content.mjs` and `app.js` finds it only inside batch 2's own explanatory comment |
| 2 | `if (!inMemberSearch(m)) return;   /* PRIV-002 — see above */` in the destinations loop | their line and its trailing comment survive **byte-identical**; ours sits on the next line |
| 3 | the same guard, under their two-line *"the SECOND walk"* comment, in the passages loop | same: their `if (!m ...  m.status === "soon" ... m.type === "external" ...) return;`, their comment and their `inMemberSearch` line are all untouched, ours added after |
| 4 | `SITE_STORES` loses `"sheet_url"` | ends `"training_plan", "training_custom",` then our `"module_visibility",` |
| 5 | `SITE_LABELS` loses `sheet_url` | ends `training_custom: "Added training",` then our `module_visibility: "Training page visibility",` |

**The composition is sound.** Both guards are independent early `return`s, so neither can re-admit
what the other drops and their order cannot change the result — and the pre-rebase merged form
(`if (!m || (m.hidden && …) || m.status === "soon" …)`) has been split back out, which leaves the
two loops' tests **byte-identical to each other**, exactly as the comment promises.

I then pinned down the blast radius from the data rather than the prose. Our guard can only ever
remove `hidden ∩ GATED_MODULE`, and on both trees that set is **exactly `{competencies, phishing}`**.
On b8e835c those same two rows still carry `status: "soon"`, so `if (m.status === "soon") return;`
already excluded them from both loops. **Therefore, for every viewer — member or admin — while both
switches are Hidden the candidate's index is identical to batch-2 HEAD's**; the only difference
appears when a super flips one Shown, which is the feature. And `inMemberSearch()`'s own
discriminators (`adminOnly`, which is only `changelog`, and `design-system`) are **not** in
`GATED_MODULE`, so our test is `false` for both and cannot weaken PRIV-002.

### 3 · The spot-drive on `ops/dev.mjs` from `v23b`

My anchor-counting driver, driven through the pane (candidate on :8891, batch-2 HEAD on :8892):

```
   phishing      flip Shown  -> cards linking #/module/phishing on #/area/business: 1
   competencies  flip Shown  -> cards on #/area/wellness: 1 · sub-nav links: 1
   2 passed, 0 failed
   phishing      hidden -> 0 search hit(s) · shown -> 1 search hit(s)
   competencies  hidden -> 0 search hit(s) · shown -> 1 search hit(s)
```

and the four probes are **identical on both servers**, same top hit and same first five results:

| query | b8e835c HEAD (:8892) | rebased candidate (:8891) |
|---|---|---|
| `Help` | `#/module/help` **present**, top hit | **present**, top hit |
| `Privacy` | `#/module/legal` **present**, top hit | **present**, top hit |
| `Design System` | `#/module/design-system` **present** | **present** |
| `Initiatives` | `#/module/initiatives` **present** | **present** |

Help is still searchable. The confirm dialog re-driven on the rebase: **14 passed, 0 failed** —
`ai-policy`, `spill-ai-policy`, `compliance` and `skills-guide` each name the consequence once and
declining leaves them Shown; `phishing` and `competencies` still ask nothing. The Mock half,
re-driven in the rebased folded preview over `file://`: **15 passed, 0 failed** — all six prototype
keys refused with the server's exact sentence.

*Honest note on method:* my member-side search driver would not hold a member session through its
own sign-in on **either** server, so the member path is proven by the set argument above (computed
from both registries) plus the admin-side probes, not by a member drive. The failure was my
harness and it failed identically on both trees.

### 4 · `api.mjs` and `portready.mjs` — still only our blocks

`diff -u` against `v23b-pristine`: **`api.mjs` is one hunk, additions only** — the comment, the
`kvGet("module_visibility", {})` read and `module_visibility: modvis,`. **`portready.mjs` is one
hunk, additions only** — the single `priya.venkatesan@wisc.edu` Map entry. `routes.json` is one
address plus one note; `editlog.mjs` is one label plus its comment.

### 5 · Everything else of ours landed byte-identical

I extracted every `+` line from my round-2 diff and from the rebase diff and compared the two sets:
**331 vs 332 added lines, and the only differences are the five conflict areas above.** The boot
merge (`applyModuleVisibility`, `MODULE_FILE_HIDDEN`, the failure fallback), the Mock write handler
with its `hasOwnProperty` set test, `ADMIN_PANES`, the dispatch, the pane and its helpers, and the
delegated click handler are all byte-for-byte what I verified in round 2 — so that verification
carries over. The deletion sets match too, and `dpModuleList()` is still the fixed one-liner
`var all = modulesOf(id);`.

### 6 · Content and invariants, re-derived on the rebase

- `repo/modules/phishing.json` md5 `10f2294d…` — **identical to the tree I verified in full**;
  leaf walk against `v23b-pristine`: 461 leaves both sides, **231 changed, 0 added, 0 removed**.
- Registry, parsed entry by entry against the **new** pristine: 26 entries, same order, still
  exactly two differing — `phishing` (title/desc/status) and `competencies` (area/status).
- The two edit-log label maps: **44 keys each, identical including order**, ours at index 13 on
  both — the invariant `ops/p5_editlog.mjs` asserts, and batch 2 touched that suite.
- `ADMIN_TEXT`: batch 2's **1014 keys all present, none removed, none altered**, exactly our 13
  added → 1027.
- Generated files: on a copy I re-ran the fold + `ops/build_public.mjs` +
  `derive-builtin-modules.mjs` and md5-diffed the nine — **zero diff**, nothing stale.
- `gates/parity.mjs`: **0 P0, 0 P1**, and the two P2 orphan lists are byte-for-byte
  `v23b-pristine`'s. `ops/p7_tiers.mjs`: **13 passed, 0 failed — 114 live actions**.

### 7 · Full `ops/check.mjs`, both sides, on copies

| | b8e835c pristine | rebased candidate |
|---|---|---|
| verdict | `everything passed — this is worth a deploy` | `everything passed — this is worth a deploy` |
| parity · portready · security · render | clean | clean |
| drift | 16 P1 | **16 P1** (unchanged) |
| coverage | 255 P1 | **258 P1** (+3 — our three label-map values) |
| placeholders · inplace | 2 P1 · 6 P1 | **2 P1 · 6 P1** (unchanged) |
| MAP | 990 files, 113 actions | 995 files, 114 actions |
| published output | 4473 KB -> 2458 KB | 4494 KB -> 2464 KB |

I ran the baseline myself rather than quoting one: the three-line delta is exactly the history
records plus the sheet, our one action, and our three label-map strings.

**One housekeeping note.** `docs/history/20260903/phishing-port/REVIEW-phishing-port.md` is
byte-identical to this file *as it stood before this section was added* — whoever makes the commit
should re-copy it so the archived review is the one that covers the rebase.

**The five standing P2s are unchanged on b8e835c**, re-checked rather than assumed:
`ops/p11_sixfeatures.mjs` still has only its negative snapshot assertion and `ops/p11_siteroll.mjs`
still does not exist (P2-2); the restore loop still `continue`s on a key an older snapshot lacks
(P2-3); `#/module/competencies` still starts rendering at publish (P2-4); `changelog.json` still
carries no row for the rename — 0 occurrences of either title (P2-6); and the
`priya.venkatesan@wisc.edu` declaration is untouched (P2-7).

---

# POST-FIX VERIFICATION

*(Round 2, on `/home/claude/v23`. Every line of this verification carries over to the rebase — see
REBASE VERIFICATION §5.)*

Everything below is mine — my drivers, my counts, run against the updated tree. Where the fix
round's report makes a claim, I re-derived it rather than reading it.

### 1 · P0-1 — the duplicate on the Wellness area page · **FIXED**

The fix deletes the hardcoded `competencies → wellness` union in `dpModuleList()` outright
(`repo/assets/js/app.js:15720–15738`), leaving `var all = modulesOf(id);`. `!m.hidden` is not lost:
`modulesOf()` enforces it for every caller.

My anchor-counting driver (`REVIEW-dup.mjs` — counts `.dp-mods .dp-mod[href="#/module/<id>"]`,
never `innerText.includes`), driven **through the pane** on `ops/dev.mjs`:

```
   flip -> {"before":"hidden","after":"shown"}
   cards linking #/module/competencies on #/area/wellness: 1
   sub-nav links to #/module/competencies: 1
  ok   competencies is listed EXACTLY ONCE on the Wellness area page
   cards linking #/module/phishing on #/area/business: 1        (control)
  2 passed, 0 failed
```

Search, counted the same way (`REVIEW-search2.mjs`): `competencies` shown → **exactly 1** search
hit; hidden → 0. So one card, one sub-nav link, one search result. PH-2 Accept 1 is now genuinely
met for both trainings.

### 2 · P1-1 — the search blast radius · **FIXED**

`if (m.hidden) return;` became `if (m.hidden && GATED_MODULE[m.id]) return;` in **both** loops
(`app.js:12727` destinations, `:12776` passages) — the two tests are byte-identical to each other,
which is what stops a page being findable by its middle and not by its name.

Same driver, same four queries, run against **pristine HEAD on :8898** and the **candidate on
:8899**, and the two answers now agree line for line:

| query | pristine HEAD | candidate |
|---|---|---|
| `Help` | `#/module/help` present: **true** (top hit) | **true** (top hit) |
| `Privacy` | `#/module/legal` present: **true** (top hit) | **true** (top hit) |
| `Design System` | `#/module/design-system` present: **true** | **true** |
| `Initiatives` | `#/module/initiatives` present: **true** | **true** |

and the first five results are the same list on both. Meanwhile the two pages the switch does
govern stay governed:

```
   phishing      hidden -> 0 search hit(s) · shown -> 1 search hit(s)
   competencies  hidden -> 0 search hit(s) · shown -> 1 search hit(s)
```

`#/module/help` is findable again, which matters because it is linked from nowhere else.

### 3 · P1-2 — the comment that argued from a deleted action · **FIXED**

`diff -u` of `netlify/functions/api.mjs` against pristine is **still one contiguous hunk in
`boot.run()`** and nothing else: a comment, `const modvis = (await kvGet("module_visibility", {})) || {};`,
and `module_visibility: modvis,` in the reply. The rewritten comment argues from
`boot` being tier `user` and from what the store is, and records that a standalone read existed and
was removed — which is what `netlify/actions/content.mjs` already says. My grep:
`grep -rn moduleVisibility netlify/ repo/assets/js/ gates/ ops/`, minus `adminSetModuleVisibility`,
returns **zero lines**. The two files no longer contradict each other.

### 4 · P2-1's confirm wrinkle — hiding a signable policy asked nothing · **FIXED**

New `modvisModuleOf()` resolves a requirement to its registry page (`reqModuleOf()` first, then the
requirement's own `module`, then its `id`, each checked against the registry), and `modvisAssigned()`
learned `assign: { spill: true }`. My own dialog driver pressed **Hidden** on all six rows, read the
open `<dialog>`, then **declined**:

```
ai-policy        "Hide AI Use Policy? Members still see its requirement on the Training page."
                 buttons ["Keep It Shown","Hide"] · declining left it Shown
spill-ai-policy  "Hide Badger SPILL AI Policy? …"      same, declining left it Shown
compliance       "Hide Organizational & GSSF Compliance? …"   same
skills-guide     "Hide Skills Guide? …"                        same
phishing         dialog opened = false   (nobody owes it — correct)
competencies     dialog opened = false   (nobody owes it — correct)
14 passed, 0 failed
```

Nothing in any dialog says Withdraw, Delete, Visible or Invisible.

**On `assign: { spill: true }` specifically — it changed how the pane READS, and nothing else.**
I reconstructed the exact fix-round delta (patched pristine with my round-1 diff, then diffed against
the current file): six hunks, 100 changed lines, and the two pane hunks add only
`modvisAssigned()`'s extra `|| a.spill` term and the new read-only `modvisModuleOf()`. Neither
function assigns to anything; both are reached only from `modvisReq()` → `modvisFlip()`, which is
the confirm decision. `repo/modules/training.json` — where `spill-ai-use` ships as
`assign: {"spill": true}` — is **not in the change set at all** (mtime still 28 August), and no kv
plan store is touched. `a.spill` is also not a new idea: it is the site's own existing rule at
`app.js:877` (`appliesTo()`), with its twin named in `netlify/actions/training.mjs`. **No stored
requirement data moved.**

### 5 · P2-5 — the Mock accepted ids the server refuses · **FIXED**

`if (!GATED_MODULE[mvId])` → `if (!Object.prototype.hasOwnProperty.call(GATED_MODULE, mvId))`.
Driven in the **folded preview over `file://`**, where the demo dispatcher really is the backend
(`REVIEW-mock.mjs`, signed in as the demo super):

```
  ok   Mock refuses id "__proto__"        ...with the server's sentence
  ok   Mock refuses id "constructor"      ...with the server's sentence
  ok   Mock refuses id "toString"         ...with the server's sentence
  ok   Mock refuses id "hasOwnProperty"   ...with the server's sentence
  ok   Mock refuses id "valueOf"          ...with the server's sentence
  ok   Mock refuses id "isPrototypeOf"    ...with the server's sentence
  ok   Mock still accepts a real id · Mock refuses an unknown ordinary id
   Mock store after: {"phishing":"shown"}
  15 passed, 0 failed
```

"The server's sentence" is asserted as an exact string equality against
`Unable to Save. "<id>" is not a training page.` — the same sentence I confirmed the server sends.
Re-running my server-side crafted-id driver on the updated tree: all eight bad ids and five of six
bad states refused, nothing but real registry ids in the store. (`state: ["shown"]` is still
accepted on both halves — `String(["shown"]) === "shown"` — and still only ever stores a validated
string. Checked again; still benign; still not a finding.)

### 6 · P2-6 — the two stale names · **FIXED, and only those two lines**

`diff -u` against pristine on each file: **one line each, nothing else.**
`docs/directorates/business.md:95` — "Spotting a Phishing Email" → "Avoid Phishing".
`tools/phishing_sheet.py:8` — the same, in the module docstring. To prove the tool's behaviour did
not move with its docstring, I re-ran `python3 tools/phishing_sheet.py export` on the updated tree
and `cmp`'d it against my round-1 export: **byte-identical**, so PH-1's whole content proof stands
unchanged. `grep -rn "Spotting a Phishing Email" docs tools repo netlify` → **zero hits**; the only
survivor in the tree is `gates/portready.mjs:120`, a dated historical note about when that
declaration block was added, which is accurate and correctly untouched.

### 7 · The change set — no new file

```
Only in /home/claude/v23: _xfer          (container-only, out of scope)
Only in /home/claude/v23: archive        (container-only, out of scope)
docs/directorates/business.md            ← named in the review
gates/portready.mjs · gates/routes.json
netlify/actions/content.mjs · netlify/functions/api.mjs
netlify/lib/builtin-admintext.mjs · netlify/lib/builtin-content.mjs · netlify/lib/editlog.mjs
repo/assets/js/app.js · repo/assets/js/copy-index.js
repo/modules/phishing.json · repo/modules/registry.json
tools/phishing_sheet.py                  ← named in the review
```

**Nothing beyond the eleven plus those two.** `gates/portready.mjs`, `gates/routes.json` and
`netlify/lib/editlog.mjs` are unchanged from round 1 (one Map entry, one address + one note, one
label). `repo/modules/phishing.json` (md5 `10f2294d…`) and `repo/modules/registry.json` were not
touched by the fix round at all — mtimes 07:21 and 13:13 against fix-round mtimes of 16:15–16:17 —
so the whole PH-1 content verification carries over intact, and my parsed entry-by-entry registry
diff re-run returns the same two entries and the same fields.

### 8 · Full `ops/check.mjs` on a copy — green

Run on a fresh copy of the updated tree (my first attempt died on `EADDRINUSE` because my **own**
dev server held :8899 — my fault, not the tree's; re-run with the ports free):

```
  ok   the code map still matches the tree  — MAP OK — 955 files, 115 actions, 26 modules
  ok   parity  — clean          ok   drift  — 17 P1 (not blocking)
  ok   coverage  — 260 P1       ok   placeholders  — 2 P1      ok   inplace  — 6 P1
  ok   portready  — clean       ok   security  — clean         ok   render  — clean
  [all 15 database suites ok, 0 failed]
everything passed — this is worth a deploy
```

Same not-blocking counts as before the fix round. Separately: `node gates/parity.mjs` on the
candidate is **0 P0, 0 P1**, with the same two pre-existing P2 orphan lists as pristine; and I
re-ran the fold + `ops/build_public.mjs` + `derive-builtin-modules.mjs` on a copy and md5-diffed the
ten committed generated files against the tree — **zero diff**, `copy-index.js` still 1973 entries
at the same checksum, so the fix round introduced no new copy keys and nothing generated is stale.

I also re-confirmed, hunk by hunk, that the fix round did **not** disturb the parts I passed in
round 1: the boot-merge hunk (`applyModuleVisibility`, `MODULE_FILE_HIDDEN`, the failure fallback)
and the delegated click handler are byte-identical to what I verified then — only their line offsets
moved. Tier enforcement re-driven with real accounts: member → *"This page is for directors."*,
plain director → *"This is a super admin job."*, both boots still carrying `module_visibility`, boot
reply still exactly one key wider than HEAD.

---

# STILL OPEN — five P2 notes, none of them blocking

1. **Nothing in the repo guards `SITE_STORES`** (round-1 P2-2). `ops/p11_sixfeatures.mjs` has no
   positive coverage assertion — I read it again — so PH-2's Accept line 3 remains unsatisfiable as
   written, and the scratch driver that did prove the consequence is not committed. Carried in the
   report's NOTES_FOR_NEXT; needs a small static check that retires something under the rig's own
   no-new-gate rule.
2. **A restore point taken before this ships will not restore training-page visibility**
   (round-1 P2-3). `content.mjs:1954` skips a key the snapshot does not carry. A release-note line.
3. **`#/module/competencies` starts rendering for every signed-in member at publish**, with no
   switch flipped and no changelog row (round-1 P2-4) — deleting `status: "soon"` cleared the guard
   at `app.js:18122`. It stays out of every listing, so nothing is member-*visible* until the switch
   is flipped, but it is a change to what an address does and it is not in PH-3's Accept.
4. **No changelog row records the rename or the rewrite** (the surviving half of round-1 P2-6).
   PH-1's Accept line 3 said stray hits of the old name should live "only in
   `repo/modules/changelog.json` history rows"; that file has **0** occurrences, so the line holds
   only vacuously. Whether the members-facing changelog should carry "Spotting a Phishing Email →
   Avoid Phishing" is Nicholas's call, not this item's.
5. **`priya.venkatesan@wisc.edu` is on a real institutional domain, declared FICTIONAL in
   `gates/portready.mjs`** (round-1 P2-7). The training copy states the person is fictional and the
   3 Sep ruling is recorded, but the repo goes public on push — worth his own eyes at PH-3.

Two smaller things worth a sentence each, neither a finding:

- The pane is still titled **Training Pages** with the note *"Choose which trainings members see
  listed."* while two of its six rows are signable policy documents (AI Use Policy, Badger SPILL AI
  Policy). The dangerous half of round-1 P2-1 is fixed — hiding either now opens the confirm — and
  the report now names the two rows in its evidence, so this is only a wording question.
- After the narrowing, the eight ungated hidden pages (`help`, `legal`, `changelog`,
  `design-system`, `initiatives`, `bizdev`, `governance`, `programs-playbook`) are once again out of
  every area list but present in search — HEAD's own behaviour, now a recorded ruling rather than an
  accident. And `dpModuleList` now depends entirely on `competencies.area === "wellness"`: reverting
  that one registry cell would drop the training off the Wellness page with nothing to catch it. The
  deleted union's comment says so; worth remembering.

---

# ROUND 1 — THE ORIGINAL REVIEW, KEPT AS THE RECORD

*Everything below is the review as written before the fix round. Findings P0-1, P1-1, P1-2, P2-1's
confirm wrinkle, P2-5 and P2-6's two file references are now **FIXED** and verified above; the five
notes listed under STILL OPEN are the ones that stand.*

## 1 · SECURITY — clean

I could not find a way through. Recorded so the next reader does not re-derive it:

- **The tier is enforced in the real dispatcher, not only declared.** `netlify/functions/api.mjs:781`
  — `if (route.tier === "super" && session.t !== "super") return json({ ok: false, error: MSG.superOnly });`
  — runs generically before any handler, after the session and notice gates, and it is **not**
  reachable by a grant (`assertGrants()` refuses to start the backend if a grant names a super
  action; the grant check at :778 only widens tiers below super). `adminSetModuleVisibility`
  declares `tier: "super"` (`netlify/actions/content.mjs:2314`) and joins `ROUTES` via
  `...contentRoutes` (`api.mjs:618`), so `assertTiers()` covers it — `ops/p7_tiers.mjs` re-run:
  **8 passed, 0 failed — 115 live actions**.
- **Empirically confirmed with real accounts** (my own driver, real member and plain-director
  accounts created through `adminImportPeople`): a MEMBER is refused *"This page is for directors."*;
  a plain DIRECTOR is refused *"This is a super admin job."* — byte-identical to `MSG.directors`
  and `MSG.superOnly`, and identical to the Mock's own refusal string at `app.js:8514`.
- **No crafted id or state reaches kv.** Driven against a live `ops/dev.mjs` as the super admin,
  the server refused every one of `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `""`,
  `"phishing "` (trailing space), `"PHISHING"`, and a 5 000-character id; and states `"Shown"`,
  `"SHOWN"`, `""`, `"true"`, `{a:1}`. After all of them the store still held only real registry
  ids. The closed set is an **array** (`MODULE_VIS_IDS = Object.keys(GATED_CONTENT)`), checked with
  `indexOf`, so inherited `Object.prototype` keys cannot pass. Payload size is irrelevant: only one
  of two literal strings is ever written, against at most six keys.
  (`state: ["shown"]` is *accepted* — `String(["shown"]) === "shown"` — but what gets stored is the
  validated string, and the Mock coerces identically. Checked; benign; not a finding.)
- **Nothing else rode along in `api.mjs`.** The whole diff is one contiguous block in `boot.run()`:
  a comment, `const modvis = (await kvGet("module_visibility", {})) || {};`, and
  `module_visibility: modvis,` in the reply. No other line in the file differs. `boot` is tier
  `user`, so a signed-out caller still gets nothing; a member's boot reply keys are
  `changed fields itemNotes items module_visibility ok overrides people prefs stamps templateCsv year`
  — one key more than HEAD, and it is the intended one.
- `toast()` uses `textContent`, so the id echoed back in
  `'Unable to Save. "{name}" is not a training page.'` cannot inject; the pane escapes with `esc()`
  throughout, and `trnAccStyle()` escapes the accent it writes into `style=`.

## 2 · PARITY — clean

- `gates/parity.mjs` re-run on the candidate: **0 P0, 0 P1, 2 P2**, and the two P2 orphan lists are
  byte-for-byte the ones the pristine tree already prints. Counts move 114 → 115 on both halves.
- The Mock handler (`app.js:8493`) sits at index 8493, well below the shared director gate at
  `app.js:6251` (`if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors"…`)
  — which is the literal `gates/parity.mjs:154` searches for — so `mockTier` reads it as `admin`,
  and the super lift on the handler's first line contains the phrase *"super admin"*, which
  promotes it to `super`. Nothing in the handler's window matches `dirArea|AREA_IDS|areaOf|areaFor`,
  so it cannot be mis-read as `area`. Both halves therefore report `super`; check 2b is silent.
- The boot field is mirrored at `app.js:5783`, above the same gate line — tier `user` on both sides.
- No tier word sits in a comment *between* handlers: the new comment lives **inside** the new
  handler's own IIFE, so the preceding handler's window is unaffected.
- Refusal wording is identical string-for-string across the two halves for all four refusals
  (super, no id, unknown id, bad state), and all four are keyed (`srv:auth:this-is-a-super-admin`,
  `srv:modvis:*`).
- `SITE_STORES`/`SITE_LABELS` (`content.mjs:2858`, `:2890`) and the Mock's snapshot
  `STORES`/`LABELS` (`app.js:7809`, `:7822`) both carry `module_visibility` /
  `"Training page visibility"`.

## 3 · CORRECTNESS — mostly good; see P0 and P1-1

Verified good:

- **The merge is before first paint.** `applyModuleVisibility(r.module_visibility)` sits inside
  `loadServerData()`'s success branch (`app.js:10765`), which `afterSignedIn()` awaits in
  `Promise.all([loadServerData(), warmRouteData(h)])` before `skelDone(h, afterSignInPaint)` calls
  `route()`. The other two `Promise.all([loadServerData(), …])` sites (`:13397`, `:19314`) get it for
  free. `DATA.registry` is always populated first — `afterSignedIn()` is only ever called inside
  `loadJSON("modules/registry.json").then(...)` (`app.js:10645`) — so `MODULE_FILE_HIDDEN` can never
  be captured from an empty registry.
- **Failure falls back to the file.** `applyModuleVisibility(null)` on the rejection branch; and a
  `ok:false` boot returns before the merge, leaving the file's flags in place. Both are the
  documented default.
- **`MODULE_FILE_HIDDEN` is captured once**, lazily, on the first merge, before any flip can have
  happened, and `applyModuleVisibility` is the only writer of `m.hidden`.
- **`buildSearchIndex()` filters in both loops** — destinations (`app.js:12711`) and passages
  (`:12756`).
- **The repaint path works.** `modvisSet()` merges the write action's own `visibility` reply,
  rebuilds the index, redraws the pane and toasts; every other listing is drawn by `route()` from
  the same rows. I drove a flip through the pane and watched `#/area/business` gain and lose the
  phishing card with no reload and no rebuild.
- **The edit-log row is right.** Read straight out of the dev database via `adminEdits`:
  `{"who":"director@wisc.edu","label":"Training pages","target":"phishing","summary":"phishing: hidden → shown","prev":{"phishing":"hidden"},"next":{"phishing":"shown"}}`.
  `_log` is stripped from the reply (asserted, not assumed).
- **`superOnly` is honoured generically** at `app.js:27544` — a non-super typing
  `#/admin/trainingpages` is redirected, and `myPanes()` withholds the card. No dead button.

## 4 · THE CONTENT PORT — clean

Re-derived from scratch, not taken from the report:

- `python3 tools/phishing_sheet.py export` against **both** trees. The sheet's `Current text` matches
  the **pristine** export on all 334 rows (so the sheet was cut from HEAD); the sheet's `New text`
  matches the **candidate** export on all **319** non-blank rows, byte for byte, 0 missing,
  0 mismatched; the 15 blank-`New text` rows are byte-identical old→new.
- My own leaf walk of `phishing.json`: **461 leaves both sides, 231 changed, 0 added, 0 removed,
  0 list-length changes.** The only link fields that moved are the two `.note` strings; both
  `.target` and both `.text` are untouched — so the two message links still render through
  `mailLinkHTML()` as `<button>`, never `<a href>`.
- **8+ leaves read by eye** against the sheet, across every conversion form:
  `purposeHtml` (paragraphs + `<ul>` + a `mailto:` anchor), `ackHtml` (paragraphs + `<ul>`),
  `source` (plain), `modules[0].sections[3].mail.bodyHtml` (`<br>` signature block),
  `modules[1].sections[3].mail.bodyHtml` (`{{l1}}` restored from `[link 1]`, `&amp;` escaped),
  `modules[2].sections[1].html` (numbered lines with `<strong>Report Suspicious</strong>` bolded
  exactly where the original bolded it), `modules[0].quiz[0].q`,
  `modules[0].sections[3].mail.subject`, `modules[0].sections[3].intro`,
  `modules[0].sections[3].options[1]`, `modules[0].sections[3].whyWrong[0]`,
  `modules[1].quiz[2].options[2]`, `modules[1].quiz[2].whyWrong[0]`,
  `modules[2].sections[3].mail.fromName`. Every one matches the sheet's `New text` after the
  expected reading-form→HTML conversion.
- **Ids and answers unchanged.** I re-ran the implementer's own `/tmp/PH1-answers.py` with pristine
  as OLD: module ids identical, mail letters `B B / B C C / B`, quiz letters `B B B / B C C / C B B`,
  15 items, PASS. Independently, all 32 "Correct answer" rows in the sheet carry `New text` equal to
  `Current text` — the sheet asked for no letter change at all.
- **Registry, parsed and compared entry by entry** (26 entries, same order, top-level keys `home`,
  `areas`, `modules`, `gallery` unchanged): exactly two entries differ.
  `phishing` — `title`, `desc`, `status` removed (`hidden: true` kept).
  `competencies` — `area` `""` → `"wellness"`, `status` removed (`hidden: true` kept).
  Nothing else in the file moved.
- **Committed generated files are in sync with their sources.** I copied the tree, re-ran
  `fold_preview.py` + `ops/build_public.mjs` + `derive-builtin-modules.mjs`, and md5'd the ten-file
  table: **zero diff**. `builtin-admintext.mjs` gained exactly the 13 new keys, changed none and
  removed none; `copy-index.js` gained the same 13 (plus two neighbours re-keyed by the compressor).
- `grep -rn "Spotting a Phishing Email" repo netlify` → **0 hits.**

---

# FINDINGS

## P0 — blocks

### P0-1 · **[FIXED — verified round 2]** Flipping Listening and Leadership to Shown lists it **twice** on the Wellness area page
**Files:** `repo/modules/registry.json` (the `competencies` entry) · `repo/assets/js/app.js:15702–15712`
(`dpModuleList`)

`dpModuleList(id)` unions two lists:

```js
var mods = modulesOf(id);                       // area === id, and not hidden
/* competencies has `area: ""` in the site map, so it is on NO page today. ... */
var extra = (DATA.registry.modules || []).filter(function (m) {
  return m.id === "competencies" && id === "wellness" && !m.hidden;
});
var all = mods.concat(extra);                   // no dedupe
```

That hardcoded `extra` exists **because** `competencies` had `area: ""`. PH-2's registry edit gave
it `area: "wellness"`, so `modulesOf("wellness")` now returns it too and the concat yields it twice.

**Failing scenario, driven, not reasoned:** sign in as the demo super on `ops/dev.mjs`, open
`#/admin/trainingpages`, click **Shown** on *Listening and Leadership Competencies*, open
`#/area/wellness`. Counting anchors rather than looking for the words:

```
   cards linking #/module/competencies on #/area/wellness: 2
   sub-nav links to #/module/competencies: 1
 FAIL  competencies is listed EXACTLY ONCE on the Wellness area page   (count = 2)
   cards linking #/module/phishing on #/area/business: 1               (control, ok)
```

On the pristine registry the same forced-visible simulation yields one card. This is **PH-2 Accept
line 1** — "flip → it appears in the Business area list … Same round trip once for Listening and
Leadership" — and it is not met. `/tmp/PH2-accept1.mjs:43` asserts
`document.getElementById("view").innerText.includes(needle)`, which a duplicate satisfies, so the
report records this round trip as **11 passed, 0 failed**. The report is wrong on this line, and it
is the item's headline behaviour.

The comment three lines above the bug (*"competencies has `area: ""` in the site map, so it is on
NO page today"*) is now false and is the thing that should have been read before the registry row
moved.

---

## P1 — fix, or get a ruling, before the push

### P1-1 · **[FIXED — verified round 2]** Site search silently loses five member-facing pages, and the PH-2 switch can only bring two of them back
**File:** `repo/assets/js/app.js:12704–12712` and `:12750–12757` (`buildSearchIndex`)

`if (m.hidden) return;` is exactly what PH-2 Build step 4 asks for, and it is correctly implemented
in both loops. The blast radius is the problem: **ten** registry rows carry `hidden: true` —
`programs-playbook · competencies · bizdev · governance · phishing · initiatives · help · legal ·
changelog · design-system` — and only **two** of them (`phishing`, `competencies`) have a row in the
new pane. The other eight cannot be restored without a code push.

**Failing scenario, measured before and after** (my driver, same script, against `ops/dev.mjs` on the
pristine tree and on the candidate, signed in as the demo super):

| query | HEAD (pristine) returns | candidate returns |
|---|---|---|
| `Help` | `#/module/help` (top hit), `#/module/initiatives`, `#/module/changelog`, `#/module/design-system` | none of them |
| `Privacy` | `#/module/legal` ×4 (top hit) | none |
| `Design System` | `#/module/design-system` (top hit) | none |
| `Initiatives` | `#/module/initiatives` (top hit) | none |

**`#/module/help` has no link anywhere on the site.** `grep -rn "module/help"` across
`repo/assets/js/`, `repo/index.html` and `repo/modules/*.json` finds only a placeholder string and a
comment in `editor.js`. Search was its only route; after this it is reachable only by typing the
address. `#/module/legal` keeps its footer link (`app.js:10435`, `:13317`) and `#/module/changelog`
keeps its admin signpost and one link inside `help.json`, so those two degrade rather than
disappear.

The implementer disclosed the ten-page list in NOTES_FOR_NEXT #3 and called it the item's own ruling
— which is fair — but the decision was never actually put to the owner, and PH-3 ships it to every
member. Either exempt the ungated pages from the new filter, give Help a link, or take the ruling
explicitly before pushing.

### P1-2 · **[FIXED — verified round 2]** The new `api.mjs` comment's permission argument names an action that does not exist
**File:** `netlify/functions/api.mjs:403` and `:407`

```
SAME TIER, so boot's own rule is unchanged. `moduleVisibility` in netlify/actions/content.mjs
is tier `user` and this action is tier `user`; nobody reads a byte here they could not read
by calling that action a moment later …
READ DIRECTLY rather than through ROUTES.moduleVisibility.run(ctx), unlike the four stamped SETS
```

`grep -rn moduleVisibility` over `netlify/`, `repo/assets/js/`, `gates/` and `ops/` returns **only
these two comment lines**. The standalone read action was removed from both halves — and
`netlify/actions/content.mjs:2306–2308`, added in the same edit, says so: *"There is deliberately NO
read action of its own: one was written and then removed when the field joined `boot`."*

**Failing scenario:** the next person auditing why a `user`-tier field rides in `boot` reads the
router's own comment, goes looking for `ROUTES.moduleVisibility`, and finds nothing — so the only
recorded justification for the one field this edit adds to a signed-in payload is unverifiable, and
the two files contradict each other about whether an action exists. Zero runtime impact; the tier
itself is correct and independently defensible (`boot` is `user`, the store decides what a member is
offered). Two sentences to rewrite.

---

## P2 — note

**P2-1 · [CONFIRM WRINKLE FIXED — verified round 2; the wording note stands] The "Training Pages" pane can hide the two signable policy documents, and neither report
says so.** `MODULE_VIS_IDS = Object.keys(GATED_CONTENT)` is six ids, and two of them are
`type: "notice-doc"`, not trainings. The pane renders, verbatim:

```
   skills-guide       Skills Guide
   competencies       Listening and Leadership Competencies
   compliance         Organizational & GSSF Compliance
   phishing           Avoid Phishing
   ai-policy          AI Use Policy
   spill-ai-policy    Badger SPILL AI Policy
```

under the title *Training Pages* and the note *"Choose which trainings members see listed."* I drove
it: hiding `ai-policy` removes `#/module/ai-policy` from `#/area/business`, the sub-nav and search;
the page still renders by address with its *"I have read and agree to this policy."* control, and
`noticeState` is unaffected — so nothing breaks, but a super admin can quietly de-list a policy
members are expected to find and sign, with no confirm (these carry no training requirement, so
`modvisFlip` never opens the dialog). The item's own words ("the six gated trainings") licensed
this; the report should have named the two rows.

**P2-2 · [STILL OPEN] PH-2 Accept line 3 is unsatisfiable, and nothing in the repo guards `SITE_STORES`.**
Confirmed by reading `ops/p11_sixfeatures.mjs`: its only assertion about the snapshot is the
*negative* one at :143–145 (`people|progress|session|password` must **not** appear). There is no
positive coverage assertion, so adding or removing `module_visibility` cannot change its result.
`netlify/actions/content.mjs:2856`'s own comment names `ops/p11_siteroll.mjs`, which does not exist
in this tree. The implementer disclosed this and proved the consequence with a scratch driver
instead; the driver is not committed, so the gap survives this slice.

**P2-3 · [STILL OPEN] A restore point taken before this ships will not restore training-page visibility.**
`content.mjs:1954–1956` — `if (!Object.prototype.hasOwnProperty.call(target.data, k)) continue;`.
Rolling back to any snapshot older than this deploy leaves whatever the switch currently says,
silently, while every other store moves. Consistent with how the codebase treats new stores; worth
a line in the release note.

**P2-4 · [STILL OPEN] `#/module/competencies` changes from "Page Not Found" to a live training page for every
signed-in member at publish, with no switch flipped.** Deleting `status: "soon"` from the
`competencies` row clears the guard at `app.js:18122`. `hidden: true` keeps it out of every listing,
and the item's own rule is that a hidden page stays reachable by its address — but this is a
member-visible change to what an address does, it arrives with PH-3, it is not in PH-3's Accept, and
no changelog row records it.

**P2-5 · [FIXED — verified round 2] The Mock accepts ids the server refuses.** `app.js:8521` uses `if (!GATED_MODULE[mvId])`,
a truthiness test on an object literal, so every inherited `Object.prototype` key passes:
`__proto__`, `constructor`, `toString`, `hasOwnProperty`, `valueOf`, `isPrototypeOf` all return
truthy and get written into the demo store, where the server's `MODULE_VIS_IDS.indexOf(...) === -1`
refuses all of them (I ran both checks side by side). Demo store only, never a member's data, and
`applyModuleVisibility` ignores ids with no registry row — but it is a refusal divergence between
the two halves, which is what iron rule 2 is about. Same pattern already exists at `app.js:6192`,
so it is not new; `MODULE_VIS_IDS.indexOf(mvId) === -1` (or `Object.prototype.hasOwnProperty.call`)
closes it.

**P2-6 · [FILE REFERENCES FIXED — verified round 2; the changelog half stands] Stale references left by the rename.** `docs/directorates/business.md:95` and
`tools/phishing_sheet.py:8` still say "Spotting a Phishing Email" — the PH-1 report enumerates the
other survivors (`QUEUE.md`, `MAP.md`/`MAP.html`, the CSV, the `portready.mjs` comment) but misses
`business.md`. Related and correctly disclosed: PH-1's Accept line 3 premise is false —
`repo/modules/changelog.json` contains **0** occurrences of the old title, so "hits only changelog
history rows" holds only vacuously, and no changelog row records the rename or the rewrite.
`app.js:15704`'s comment about `competencies` having `area: ""` is now false (see P0-1).

**P2-7 · [STILL OPEN] `priya.venkatesan@wisc.edu` is a real institutional domain, declared FICTIONAL.** Introduced
by the sheet's own new text (`modules[0].sections[3].intro` and `[5].intro`), which states in the
copy that Priya Venkatesan is fictional, and declared in `gates/portready.mjs` under the recorded
3 Sep ruling. `gates/portready.mjs` is otherwise byte-identical to HEAD — one `Map` entry, no
restructuring. The repo goes public on push, so this is the one PH-1 line worth Nicholas confirming
with his own eyes at PH-3 rather than inheriting from a gate declaration.

---

# WHAT I RE-RAN, AND WHAT I GOT

Everything below was run by me in this session. Builds, servers and drivers ran against **copies**
of the trees in my scratchpad; `/home/claude/v23` and `/home/claude/v23-pristine` are byte-unchanged
(re-verified with `diff -rq` at the end).

| # | What | Result |
|---|---|---|
| 1 | `diff -rq --exclude=node_modules --exclude=preview --exclude=public` on the two trees | exactly the eleven files named in the brief, plus `_xfer/` and `archive/INDEX.md` |
| 2 | `node gates/portready.mjs` (candidate) — **PH-1's headline evidence claim** | `0 findings (0 P0, 0 P1, 0 P2)` — *"no findings — nothing this gate watches is blocking a push"* |
| 3 | `node gates/parity.mjs` on **both** trees | candidate `0 P0, 0 P1, 2 P2`; pristine the same two P2 orphan lists. Counts 114 → 115 both halves |
| 4 | `node ops/p7_tiers.mjs` — **PH-2's "8/8, 115 live actions" claim** | `8 passed, 0 failed — 115 live actions, every one declaring a real tier` |
| 5 | **Full `node ops/check.mjs`** on a copy of the candidate | `everything passed — this is worth a deploy`; `drift 17 P1 · coverage 260 P1 · placeholders 2 P1 · inplace 6 P1`; parity/security/portready/render clean; all 15 database suites 0 failed; `MAP OK — 955 files, 115 actions, 26 modules` (MAP.md still records 114 — regenerates on his machine, as both reports say) |
| 6 | Regenerated the ten committed generated files on a copy (`fold_preview.py`, `ops/build_public.mjs`, `derive-builtin-modules.mjs`) and md5-diffed | **zero diff** — the committed generated files match their sources |
| 7 | `tools/phishing_sheet.py export` on **both** trees + my own round-trip comparison — **PH-1's Accept 1** | sheet `Current text` = pristine export on 334/334; sheet `New text` = candidate export on **319/319** applied rows, 0 missing, 0 mismatched; 15 blank rows byte-identical; **231** export rows differ old→new |
| 8 | My own leaf walk of `phishing.json` old vs new | 461 leaves both sides, **231 changed, 0 added, 0 removed**; only the two link `.note` fields moved, `.target`/`.text` untouched |
| 9 | `python3 /tmp/PH1-answers.py <pristine> <candidate>` — **PH-1's Accept 2**, their own script | `PASS` — module ids identical, mail `B B / B C C / B`, quiz `B B B / B C C / C B B`, 15 items |
| 10 | Parsed registry diff, entry by entry (my script) | 26 entries, same order; only `phishing` (title/desc/status) and `competencies` (area/status) differ; `hidden: true` kept on both |
| 11 | `grep -rn "Spotting a Phishing Email" repo netlify` — **PH-1's Accept 3** | 0 hits. `changelog.json` also 0 — the accept line's premise does not hold (P2-6) |
| 12 | 15 leaves read by eye against the sheet, spanning every conversion form | all match after the expected reading-form→HTML conversion |
| 13 | Live browser driver, candidate copy on `ops/dev.mjs`: flip through the pane, then **count** anchors on the area page | **`#/area/wellness` = 2 cards for competencies** (P0-1); `#/area/business` = 1 card for phishing |
| 14 | Live browser driver: crafted ids and states against the real server as super | all eight bad ids and five of six bad states refused by name; store never polluted; boot reply gained exactly one key |
| 15 | Live browser driver: real member + real plain-director accounts (`adminImportPeople`) — **PH-2's Accept 2** | member → *"This page is for directors."*; director → *"This is a super admin job."*; both boots still carry `module_visibility` |
| 16 | Live: two flips, then `adminEdits` — **PH-2's Accept 6** | rows carry actor, label `Training pages`, `target`, `prev`, `next`, and `_log` is absent from the action's own reply |
| 17 | Live: hide `ai-policy`, then re-read `#/area/business`, `#/module/ai-policy` and `noticeState` | de-listed everywhere; page and its sign control still render by address; `noticeState` unaffected (P2-1) |
| 18 | Same search driver against **pristine** (port 8898) and **candidate** (port 8899) | the before/after table in P1-1 |
| 19 | Read `ops/p11_sixfeatures.mjs` — **PH-2's disclosed gap** | confirmed: its only snapshot assertion is negative; it cannot discriminate on `SITE_STORES` (P2-2) |
| 20 | `node` repro of `GATED_MODULE[k]` vs `MODULE_VIS_IDS.indexOf(k)` for prototype keys | Mock accepts all six, server refuses all six (P2-5) |

**On the reports' honesty.** Both are unusually straight. Every PH-1 claim I re-ran came back exactly
as written, including the two it volunteers against itself (the changelog premise, and `gates/quiz.mjs`
never covering `phishing.json`). PH-2's `SITE_STORES` disclosure is correct and I confirmed it from
source; its check verdict, coverage delta (+3, all three label-map values), generated-file table and
edit-log evidence all reproduce. The one place PH-2 records something that is not true is Accept
line 1 for `competencies` — recorded as 11/11 passed when the area page shows the training twice —
and the cause is an assertion that looks for the words rather than counting the cards. Neither
report mentions that two of the pane's six rows are signable policy documents.
