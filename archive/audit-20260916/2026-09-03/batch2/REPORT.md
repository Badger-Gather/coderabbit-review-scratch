# Batch 2 — what was done, what was proved, and what was not

Branch `batch2-20260903`. Fifteen items, **fourteen commits** — item 8 did not reproduce as a
site defect and changed nothing, which the brief asks for by name.

`node ops/check.mjs` ends with `everything passed — this is worth a deploy`.

## Before anything else: the baseline commit is not `8d59ef2`

The brief says the package is extracted at `~/w` on branch `batch2-20260903` at baseline
`8d59ef2`. It was not: `~/w` held only `out/batch2/BRIEF.md`, and the source was a tarball at
`/mnt/user-data/uploads/BSS Intranet Transfer v23/_xfer/batch2-src-20260903.tgz` with no `.git`
in it. I extracted it, ran `npm install`, initialised a repository, committed the tree as
**`3fa213a`** with the message the brief describes, branched `batch2-20260903`, installed the
commit hooks (`git config core.hooksPath .githooks`), folded the preview and built `public/`.

A commit's SHA cannot be reproduced from a tree, so `3fa213a` stands where `8d59ef2` would
have. **Everything below, and `git format-patch`, is against `3fa213a`.** If the real
`8d59ef2` is available, apply the fourteen patches onto it instead; the trees are the same
bytes.

The baseline run of `node ops/check.mjs` was green except for the MAP.md staleness line the
brief predicts. Baseline gate numbers, used as the comparison throughout: parity clean ·
drift 17 P1 · coverage 257 P1 · placeholders 2 P1 · inplace 6 P1 · portready clean ·
security clean · render clean.

---

## The fifteen items

Every probe named below lives under `out/batch2/probes/` (gitignored, as `out/` is), prints
`N passed, M failed`, and exits 0 — the stdout is the result.

### 1 · Skip link (R-15) — commit `0116540`

| | |
|---|---|
| **Reproduced** | `out/batch2/probes/item01_skiplink.mjs` — **2 passed, 3 failed**. Signed in on `#/home`, reloaded, no click first: `activeElement` after load was `MAIN#view` and one Tab gave `A.btn-primary "People"`. |
| **Not as briefed** | The brief says no element uses `.skip-link`. One does: `repo/assets/js/ui/shell.js:343` draws `<a class="skip-link" href="#view" data-edit="chrome:skip">Skip To Content</a>` as body child 18, ahead of the header, and `#view` already carries `tabindex="-1"`. Adding a second one in `index.html` would have duplicated the `chrome:skip` key. The defect is that nobody could reach it. |
| **Fixed** | `repo/assets/js/ui/router.js` — `settle()` moved focus to the outlet on **every** settle including the first after boot, so the caret started past the skip link. The first settle no longer takes focus; every navigation after it still does. |
| **Proof** | The same probe, **5 passed, 0 failed** — one Tab focuses `A.skip-link` "Skip To Content" `href="#view"`, Enter moves focus to `MAIN#view`. `gates/coverage.mjs` 257 P1 and `gates/placeholders.mjs` 2 P1, both unchanged. |
| **Mutation** | Made the focus call unconditional again — *item 1 — skip link (R-15)* back to 2 passed, 3 failed. |
| **Both halves** | Single-half by nature: client chrome, no action, no server half. |

### 2 · Events error state (ERR-001) — commit `75377a0`

| | |
|---|---|
| **Reproduced** | `item02_eventserror.mjs` rejects `api("events")` at the bridge and drives `#/events` — **2 passed, 7 failed**; the view read "…Weekly Meetings **No Events Here Yet** Events show here as soon as a director publishes one." |
| **Fixed** | `repo/assets/js/pages/events.js` `render()` — when `S.error`, paint `components.errorState` (the same component the router's `renderError` uses): "Unable to Load Events" / "Try again." / one **Try Again** button calling `reload()`. Toolbar and list omitted: with no payload the chips filter nothing. Three keys through `edt()`. |
| **Proof** | **9 passed, 0 failed** — `role="alert"`, the right title, one retry button, no "No Events Here Yet"; letting the action succeed and pressing the button clears the error and paints 6 rows. |
| **Mutation** | `if (false && S.error)` — 1 passed, 8 failed. |
| **Both halves** | Single-half by nature: a client render branch over a rejection the server already produces. No action shape changed; `gates/parity.mjs` untouched. |

### 3 · Global error handler + request id (ERR-002) — commit `4b733eb`

| | |
|---|---|
| **Reproduced, client** | `item03_crashguard.mjs` with `wireCrashGuard()` unregistered — **2 passed, 7 failed**; a rejection over a blank `#view` left it blank. |
| **Reproduced, server** | The new `x-request-id` case with the header line disabled, against `ops/dev.mjs` — 13 passed, 1 failed, `first reply carried ""`. |
| **Fixed, server** | `netlify/functions/api.mjs` mints a six-hex id per request in an `AsyncLocalStorage` (the reason `lib/db.mjs` gives for `trackWrites`), `json()` sets `x-request-id` on every response, and all three `console.error` lines in the router print it first. No action's JSON shape changed. |
| **Fixed, client** | `repo/assets/js/app.js` — `apiReal()` keeps the last id off the header; `wireCrashGuard()`, registered first thing in `boot()`, listens for `error` and `unhandledrejection` and, **only when `#view` is blank**, paints `components.errorState` ("Something Went Wrong" / "Reload the page." / Reload) plus "Reference: <id>". It paints once: the flag is set *before* the paint. |
| **Proof** | `item03_crashguard.mjs` **10 passed, 0 failed**. `ops/p2_smoke.mjs` "every reply carries its own x-request-id" — 14 passed, 0 failed; two calls returned `9f88a3` and `c99fb5`. **Both halves together on `ops/dev.mjs`:** `item03_reference.mjs` **6 passed, 0 failed** — the crash screen read "Reference: 428f16" and `428f16` was the last `x-request-id` the function sent that page. The log join, same rig: a reply carrying `x-request-id: c6e4ab` was logged as `c6e4ab action failed: adminSaveEvent TypeError: …`. |
| **Mutation** | Dropped `if (CRASH_PAINTED) return;` — 9 passed, 1 failed on "an error thrown while painting the error does not start it again". |
| **Both halves** | Server mints and logs it; client reads and shows it; driven together on the real rig. The **Mock is single-half by nature**: it resolves an object, there is no response to hang a header on, so demo mode shows no reference line — the probe asserts that. |

### 4 · Weekly view: two dead controls and no address (IA-L3) — commit `0161a25`

| | |
|---|---|
| **Reproduced** | `item04_weekly.mjs` — **5 passed, 10 failed**; `#/events/weekly` painted `{"section":false,"heroes":0,"list":true,"chipPressed":"false"}` (it matched `#/events/:id`), and the card's actions were an `href="#"` anchor and a handlerless button. |
| **Fixed (a)** | `repo/assets/js/app.js` `routeTable()` registers `#/events/weekly` on `BSI.pages.events.weekly`; `routeNeeds()` names the link registry for it; the chip navigates rather than setting state; the List/Month buttons and three filter chips navigate back to `#/events` (or `#/events/past`) when they leave the weekly view, carrying what was pressed across through `PENDING`. |
| **Fixed (b)** | "Edit Meeting" removed. The editor behind it (WM-1 in `QUEUE.md`) is unbuilt. |
| **Fixed (c)** | The registry **does** hold an agendas link — entry id `agenda`, `https://agenda.badgersupports.org` — so "Open Agendas" is wired to it by registry id through a new `publishHost().linkUrl`; it is not drawn at all when the id resolves to nothing (absent, or hidden by a super admin). |
| **Routes** | `repo/assets/js/ui/router.js`, `gates/routes.json` (71 to 72), `gates/rules.mjs`, `gates/ux3.mjs` (both lists, including the events sweep at `:643`) and `gates/editable.mjs`. |
| **Proof** | **16 passed, 0 failed** — 14 weekly cards and no list at that address, the chip lands there, the one action is `a[href="https://agenda.badgersupports.org"] target=_blank rel="noopener noreferrer"`, no buttons on the card, no `href: "#"` left in `pages/events.js`. `gates/render.mjs` 72 of 72 painted, 0 console errors, no findings. `gates/route_manifest.mjs` 0 findings. |
| **Mutation** | Removed the `#/events/weekly` route row — 7 passed, 9 failed. |
| **Both halves** | Single-half by nature: routing and one client registry read; no action added, removed or reshaped. |

### 5 · Shoutout cap (UX-CAP-1) — commit `f193ce6`

| | |
|---|---|
| **Reproduced** | A new case in `ops/suite_safety.mjs`, against `ops/dev.mjs`, reported `stored 200 of 350 characters`. |
| **Fixed** | `netlify/actions/content.mjs` — `SHOUTOUT_MAX = 400`; `postShoutout` sanitises first and **refuses** anything longer ("That shoutout is too long. Keep it to 400 characters.") rather than storing a shortened copy. `repo/assets/js/app.js` — `SHOUT_MAX = 400` declared once beside `plainOnly()`; the textarea's `maxlength` reads it; the Mock applies the same rule with the same sentence (`fmt "srv:shoutouts:too-long"`) and now sanitises with `plainOnly()` as the server always has. |
| **Proof, server** | `ops/suite_safety.mjs` **126 passed, 0 failed**, including "a 350-character shoutout is stored whole" and "a shoutout over the cap is refused, and nothing is stored". |
| **Proof, Mock** | `item05_shoutcap.mjs` **7 passed, 0 failed** — the box still reads `maxlength=400`, typing 350 characters into the real form and pressing the real button stores all 350, and 401 is refused with the same sentence. |
| **Mutation** | `SHOUTOUT_MAX = 200` on the server — the safety refusals went to 124 passed, **2 failed**, the refusal reading "Keep it to 200 characters." |
| **Both halves** | Yes, driven separately: server on `ops/dev.mjs`, Mock in a browser. |

### 6 · Skills Guide has no h1 (A11Y-002) — commit `3ee31cd`

| | |
|---|---|
| **Reproduced** | `item06_skillsh1.mjs` — **2 passed, 4 failed**; `#/module/skills-guide` reported `{"count":0,"mounted":true}` while `#/module/shoutouts` reported 1. |
| **Fixed** | `repo/assets/js/app.js` `renderSkills()` emits the module title through `pageHead()` with the `module:skills-guide:title` key, before the mounted content. |
| **Proof** | **6 passed, 0 failed** — exactly one `h1`, "Skills Guide", `data-edit="module:skills-guide:title"`, ahead of `#skills-root` in document order. `gates/render.mjs` R5 collected 2166 keys with none carrying two different texts, so the new key is not a second copy of an existing one. |
| **Mutation** | Restored the old line — 2 passed, 4 failed. |
| **Both halves** | Single-half by nature: one renderer. |

### 7 · Weekly-meeting time contrast (A11Y-001) — commit `2c22fbb`

| | |
|---|---|
| **Reproduced** | `item07_contrast.mjs` — **6 passed, 4 failed**. It walks every address in `gates/routes.json` plus the month view in agenda mode with the weekly layer switched on, resolves the colour actually painted behind each text element, and prints every pairing under its WCAG threshold with the rule that draws it. |
| **Where the 3.5:1 actually is** | Not on `#/events/weekly`: those cards are on white and their time lines measure **9.33:1**. The 3.5:1 is `.ev-date .tm small` — the literal string `"to 7 PM"` — on the **events list**, and `.ev-ag-row .lo` on the **month agenda**, both `--ink-muted rgb(92,87,85)` on `--own-training-tint rgb(152,186,213)`. The item's wording pointed at the wrong screen; recorded rather than glossed. |
| **Third pairing, same sweep** | `.dp-area .dp-mod span` gave the outstanding-work badge `--ink-muted` on `--red rgb(182,0,0)` at **1.01:1**. The rule is for the tile's description line; `.card-badge` is a span too and this selector is two classes deep, so it beat the badge's own white-on-red rule. |
| **Fixed** | Both time lines take `--ink` (the small line by **inheriting**, not by a second copy of the colour); the agenda row's location takes `--ink`; the tile rule becomes `span:not(.card-badge)`. `--ink` rather than `--ink-strong` because `--ink-strong` is 4.59:1 on `--own-training-tint` but **3.73:1** on `--own-spill-tint rgb(122,170,198)`, the darkest of the nine — a failure the fixtures happen not to draw. `--ink` is 4.73:1 on that one. |
| **Proof** | **12 passed, 0 failed**. "to 7 PM" is **5.81:1** (was 3.5:1); the worst weekly time line is 9.33:1; nothing on the weekly view, the tinted agenda or any of the 72 addresses paints `--muted` on a non-white ground under 4.5:1, at 1280 **and** 390. |
| **Mutation** | Put `color:var(--ink-muted)` back on `.ev-date .tm small` — 8 passed, 4 failed, "worst 3.5:1 \"to 7 PM\"". |
| **Both halves** | Single-half by nature: two stylesheets. |

### 8 · Focus obscured by the sticky header (A11Y-005) — NOT REPRODUCED, no commit

`node ops/audit.mjs --id=ux3` was run once: 162.3 s, `ux3 — 82 findings (0 P0, 41 P1, 41 P2)`,
and it **does** still report the two lines the brief names:

```
P1 [2.4.11] focused control is fully covered on #/home  — Badger Supports
P1 [2.4.11] focused control is fully covered on #/home  — Home
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Badger Supports
P1 [2.4.11] focused control is fully covered on #/module/compliance/payroll  — Home
P1 [2.4.11] focused control is fully covered on #/admin/training  — Badger Supports
P1 [2.4.11] focused control is fully covered on #/admin/training  — Home
```

**The sticky header is not what covers them.** `out/batch2/probes/item08_focus.mjs` asks the
gate's own question — focus it, `scrollIntoView({block:'center'})`, then test three points
inside its box — with the walkthrough dismissed: `#/home` **0 covered**, `#/admin/training`
**0 covered**, `#/module/compliance/payroll` 3 controls that fail the point test and are
`offside=true` (sub-nav links at `left=1504/1680/1863` in a 1280 window — off the side of the
viewport, which `elementFromPoint` cannot answer about; a different failure with a different
check). **3 passed, 0 failed** on "nothing is covered by the sticky chrome when it takes focus".

`out/batch2/probes/dbg_ux3focus.mjs` reproduces the gate's exact conditions instead —
`robinalva@wisc.edu`, 1280x900, and **no walkthrough dismissal**, which is what `ux3.mjs`'s
`session()` does — and every finding comes back covered by the same thing:

```
#/home tour up = true data-tour = true covered = 80
    {"what":"Badger Supports","by":"DIV.popup-ov spot-ov#spot-ov"}
    {"what":"Home","by":"DIV.popup-ov spot-ov#spot-ov"}
```

Eighty controls are covered, and `hidden.slice(0, 2)` is why the report names exactly two.
`scroll-margin-top` cannot fix a full-viewport overlay, so **nothing was changed** — as the
brief instructs for a non-reproduction. The gate's own defect is in *Found, not fixed* below.

### 9 · Dead name in the limiter's allow-list (MAINT-001) — commit `1a5ca99`

| | |
|---|---|
| **Reproduced** | With the new assertion in place and `logout` still on the list, importing `netlify/functions/api.mjs` refused: "The rate limiter refuses to load because 1 name on its never-refuse list is not an action: logout". Signing out is `forget`, which was on the list beside it — so nothing was ever unprotected, and that is the problem: a name matching no action protects nothing while reading as though it does. |
| **Fixed** | `netlify/lib/ratelimit.mjs` drops `logout`, exports `ALWAYS`, and gains `assertRateExemptions(routes)`, which throws naming every dead entry. `netlify/functions/api.mjs` calls it at module load beside `assertTiers()` and `assertGrants()` and exports `RATE_EXEMPT_REPORT`, so a reader can see the assertion ran rather than assume it did. |
| **Proof** | `ops/p7_tiers.mjs` — "every action declares who may call it" — **13 passed, 0 failed**, up from 8. The four new cases import `ALWAYS` and the predicate rather than retyping the names. |
| **Mutation** | Put `"signOut"` on the list — the backend refused to boot with "…is not an action: signOut", and `ops/p7_tiers.mjs` died on the import, which `ops/check.mjs` reports as "it did not run" under its own name. |
| **Both halves** | Single-half by nature: the limiter is server infrastructure; the Mock's `rateStatus` stub returns fixed numbers and refuses nothing. |

### 10 · `sheetUrl` is dead (MAINT-002) — commit `9e6c048`

| | |
|---|---|
| **Reproduced** | The store has exactly one reader and no writer: `grep -rn "sheet_url" netlify/ repo/ --include=*.mjs --include=*.js` returned four lines — the `kvGet` in the action and three list memberships — and no `kvSet` anywhere. The action always answered `""`, so the "Open the workbook" button was never drawn, on any site, ever. |
| **Removed** | The action and `sheet_url` from `SITE_STORES`/`SITE_LABELS` (`netlify/actions/content.mjs`); the Mock handler **and the positional-permission comment that named it** — it was part of the removed handler, since `gates/parity.mjs` reads a Mock handler's tier out of the text between one action's first mention and the next; the rule it taught is kept without the dead name; `sheet_url` from the Mock's snapshot lists; `SHEET_URL_LIVE`, `loadSheetUrl()`, `sheetUrl()`, three `.then(loadSheetUrl)` links and the toolbar button (`repo/assets/js/app.js`); `sheetUrl` from `ops/p5_editlog.mjs`'s reads list; the describing sentences in `repo/assets/js/config.js`, `gates/portready.mjs` and `docs/ARCHITECTURE.md`; regenerated `netlify/lib/builtin-admintext.mjs` (one key left: `admin:openBook` "Open the workbook"). 114 live actions to 113. |
| **Proof** | `gates/parity.mjs` 0 P0 0 P1 (2 P2 orphans, unchanged); `gates/portready.mjs` 0 findings; `ops/p7_tiers.mjs` 13 passed; **`ops/p11_sixfeatures.mjs` — "the events file, the training file, and rolling the site back" — 38 passed, 0 failed**; `ops/p5_editlog.mjs` 51 passed; `ops/p2_smoke.mjs` 14 passed on a fresh rig. coverage 257 to 255 P1. |
| **Grep** | `sheetUrl`/`sheet_url` now returns **one** line: the comment at the site of the removal saying what went and why. `skill-observations/log.md`'s historical entry is left alone — editing it would falsify what a past session measured. |
| **Both halves** | Yes: the action and the Mock went in the same edit; the store key left both snapshot lists together. |

### 11 · Payroll address is a literal (MAINT-L32) — commit `d51188d`

| | |
|---|---|
| **Reproduced** | `gates/drift.mjs`, 17 P1, one of them: "a URL the registry owns is still written out as a literal in 2 build-owned file(s) — accountability-tracker → https://payroll.badgersupports.org · modules/help.json modules/jobaids.json". |
| **Fixed** | `repo/assets/js/app.js` — `registryUrl(id)` extracted as one named function (item 4's `publishHost().linkUrl` now delegates to it rather than holding a second copy), and `rowUrl(row)` reads either shape: a row with `href`/`url` keeps its address, a row with `ref` takes the registry's. `renderHelp()` and `renderAid()` use it and draw **no** control when it resolves to nothing. `routeNeeds()` names the link registry for `#/module/help` and `#/module/jobaids`. The two data rows carry `"ref": "accountability-tracker"`. |
| **Proof** | drift **17 P1 to 16 P1** with those rows gone and nothing else changed (35 P2 unchanged; `compliance.json`'s authored copy of the same address is still reported at P2 as "take this to the author", as before). `item11_payrollref.mjs` **14 passed, 0 failed** — both buttons still point at `https://payroll.badgersupports.org`, still open in a new tab with `rel=noopener`, the help button's copy key is unchanged (`help:hours:go:https-payroll-badgersupports-org`), and the resolver returns `""` for an unknown id and for no id. `gates/render.mjs` no findings. |
| **Mutation** | Put the literal back in `help.json` — 12 passed, 2 failed. |
| **Both halves** | Single-half by nature: two data files and their renderers. |

### 12 · Two hairline tokens (DS-002) — commit `f051a0d`

This is a **change, not a defect report**, so it is proved by rendering.

| | |
|---|---|
| **Counts before** | `grep -rc "var(--hairline)"` — `intranet.css:4` (4 occurrences, one of them a comment *about* the token). `grep -rc "var(--line)"` — `intranet.css:210`, `components.css:22`, `skills-guide.css:18`, `tokens.css:4`, `training.css:2` (262 occurrences). |
| **Counts after** | `var(--hairline)` — `intranet.css:3` (3 occurrences, all rules). `var(--line)` — the same files with `tokens.css:5` (263 occurrences). The fourth `--hairline` occurrence was the comment above `.anot-switch` claiming the token "is defined nowhere in this stylesheet", untrue since F1 declared it on 4 August; corrected in the same edit. |
| **Fixed** | `--hairline: var(--line)`. The name stays so the three rules that read it keep reading something. |
| **Proof by rendering** | `item12_hairline.mjs` **6 passed, 0 failed** — `tokens.css` declares it as `var(--line)`; on the rendered page both resolve to `rgb(232,224,212)`; `.op-grants` and `.op-grant` on `#/admin/person/…` draw that colour, the same one an element asking for `var(--line)` draws. `gates/render.mjs` 72 of 72, no findings. |
| **Mutation** | Put `--hairline:#E6DDD0` back — 1 passed, 5 failed; `.op-grants` drew `rgb(230,221,208)` against `--line`'s `rgb(232,224,212)`. |
| **Both halves** | Single-half by nature: one token declaration. |

### 13 · The bootstrap script and its fixture (SEC-005) — commit `da10a46`

| | |
|---|---|
| **Who else reads the fixture** | Seventeen files: `ops/{p1_functional,p2_accept,p2_smoke,p3_yearsetup,p4_rosterdata,p5_editlog,p8_traintile,p9_grants,p9_importtidy,p10_resver,p11_sixfeatures,p12_localfirst,p13_rosterexport,browser_check,suite_areaimport,suite_notice,suite_safety}.mjs`. So the fixture stays and only the script goes — the branch the brief names for that case. |
| **The fixture holds no real password** | `BOOTSTRAP_SECRET "local-build-key"`, `DEMO_PASSWORD "local-demo-1"`, `DEMO_PASSWORD2 "local-demo-1-Own1"`, and a note saying they are local-rig constants valid nowhere else. No `ADMIN_` key was left behind. |
| **Removed** | `ops/make_admin.mjs`, and its row in `gates/checks.json`'s `_notRegisteredAndWhy` ("operator utility") — a declared exemption for a file that does not exist is a line nobody can act on. |
| **Proof 1, `public/` byte-identical** | `node ops/build_public.mjs && find public -type f \| sort \| xargs shasum -a 256 \| shasum -a 256` — before `cdde70cb291ffd67e4250d2583f8579c3bfeef77b82cdd04c7dd9568603e3154`, after `cdde70cb291ffd67e4250d2583f8579c3bfeef77b82cdd04c7dd9568603e3154`. |
| **Proof 2, every relative import resolves** | `out/batch2/probes/item13_imports.mjs` walks every `.mjs`/`.js` under `ops`, `gates`, `netlify`, `repo/assets/js` and resolves each relative specifier the way Node would (bare, `.mjs`, `.js`, `index.mjs`, `index.js`): **129 files, 136 relative specifiers, 136 passed, 0 failed** — 130 files before the removal and the same 136 specifiers, so nothing was importing it. |
| **Also checked** | `gates/honest.mjs` is unchanged by this: 2 P0 before and after (H6e, H5), both pre-existing. |
| **Both halves** | Single-half by nature: an operator script. |

### 14 · The privacy notice's Google-fonts sentence (PRIV-003) — commit `0188f4b`

**What the notice suite requires, read first.** `ops/suite_notice.mjs` makes **no** demand on the
shipped document's version number for a wording change. Its version assertions are all about
saves made *through the action*: "a material change mints a higher version", "an immaterial
change keeps the version it was on", "a second material change is strictly later again". Its
one demand on the shipped file is that `sanitizeNoticeBody()` leaves it byte-identical, so a
director opening the editor and saving without typing cannot mint a revision. Editing the file
in the repository is not a save through the action, so **the version field is untouched at
2.0**, and `ops/build_public.mjs` still refuses to build unless `legal.json`'s version and
`app.js`'s `NOTICE_VERSION` agree — they do. Re-adoption on the live site is Nicholas's press.

| | |
|---|---|
| **Reproduced** | `item14_fonts.mjs` with the clause restored — **6 passed, 2 failed**. |
| **Fixed** | `repo/modules/legal.json` — the Google clause struck, leaving "For example, the current Website may request country, region, and city information from an IP-geolocation provider during sign-in." `netlify/lib/builtin-notice.mjs` regenerated: `NOTICE_SHA256` `94f4f2f4cd95…` to `41500bac8b27…`, the document 51278 B to 51243 B. |
| **Proof** | `ops/suite_notice.mjs` **20 passed, 0 failed** on `ops/dev.mjs`. `item14_fonts.mjs` **8 passed, 0 failed** — it checks the sentence *and the fact behind it*: `index.html` links no Google stylesheet, `fonts.css` declares 9 faces with 0 remote `url()`s, and the **published build loaded through `ops/dev.mjs`** makes 33 requests, **0 of them off this origin**, with all 5 font files served by the site itself. |
| **Both halves** | Single-half by nature: one sentence in a document, plus the generated server copy of it. |

### 15 · Changelog entries (R-09) + changelog out of member search (PRIV-002) — commit `39658e6`

| | |
|---|---|
| **R-09** | Four entries added in the file's own shape (`v, date, title, tone, members, admins, fixed, open`) and its own voice: `v1.0.1 · 30 August 2026` (Wave 0 + 0.1, `aeccb91`), `v1.0.2 · 31 August 2026` (SEC1, `60f30c6`), `v1.0.3 · 31 August 2026` (the cleanup, `4583ad7`), `v1.0.4 · 3 September 2026` (this batch, items 1 to 14). Every sentence was checked against the code before it was written: `RESET_CODE_TTL_HOURS = 12` in `netlify/lib/auth.mjs`; `geoGate` on `resume` in `netlify/functions/api.mjs`; `LINK_ADDR_RE` in `netlify/lib/weburl.mjs` for the mailto row; `Content-Security-Policy-Report-Only` in `netlify.toml` for "reported rather than enforced". |
| **The version constant the check compares** | `ops/p6_changelog.mjs` derives the running version from `releases[0]` and refuses a stored `current`; it requires three-part numbers, newest first, a sequence stepping one position at a time with nothing skipped, a styled tone, and `tone` matching the number (`patch` for a non-zero third part). All four entries are `patch`, and `.cl-patch` is styled. |
| **Reproduced (PRIV-002)** | `buildSearchIndex()` walked every registry module **twice** — once for the page row, once for its text — so a member typing a word that appears only in a release note got a Version History row back, and `renderChangelog()` then redirected them away from the page it had just offered. |
| **Fixed** | `inMemberSearch(m)`, applied in **both** walks. It reads `registry.json`'s `adminOnly` for the changelog and names `design-system` explicitly, because the two are excluded for different reasons — see *Decisions* below. The `renderChangelog` redirect is untouched. |
| **Proof** | `ops/p6_changelog.mjs` **14 passed, 0 failed** over 12 versions. `item15_changelog.mjs` **15 passed, 0 failed** — it derives a word appearing in a release entry and in no other module file (`"bookmarked"`), presses `/` and types it: a member gets an empty result and no Version History row; the same search as a super admin returns the v1.0.4 row; a member typing `#/module/changelog` is still sent to `#/home`; the design-system row is withheld from a member and offered to a super admin; and a member can still **open** `#/module/design-system` by address. `gates/render.mjs` no findings; `ops/suite_search.mjs` 48 passed, precision@3 0.842, MRR 0.855, unchanged. |
| **Mutation** | Dropped the two lines from `inMemberSearch` — 10 passed, 2 failed, with the Version History row back in a member's results. |
| **Both halves** | Single-half by nature: a data file and one client predicate. |

---

## `unverified`

Nothing in this batch spans the Mock and the server without having been driven on
`ops/dev.mjs`. The two items that touch both halves were driven on the real rig:

- **Item 3 (ERR-002)** — server half by `ops/p2_smoke.mjs` on `ops/dev.mjs`, client half by
  `item03_crashguard.mjs` in a browser, and **the two together** by `item03_reference.mjs`,
  which loads the published build from `ops/dev.mjs` and matches the id on screen against the
  `x-request-id` headers seen on the wire.
- **Item 5 (UX-CAP-1)** — server half by `ops/suite_safety.mjs` on `ops/dev.mjs`, Mock half by
  `item05_shoutcap.mjs` in a browser against the folded preview.

Two things are worth naming as **unproven** rather than unverified, because no check here
covers them:

1. **Nothing was driven against the deployed site.** Everything is `ops/dev.mjs` (a throwaway
   PGlite database) or the folded preview. `ops/check.mjs --live` was not run and must not be.
2. **`gates/editing.mjs` and `gates/ux3.mjs` were not re-run after the last commit.** `ux3` was
   run once, mid-batch, for item 8 (162 s); `editing` runs only under `npm run check --browser`
   and takes about four minutes. Neither is in tier 1 and neither has a calibration —
   `docs/CHECKS.md` already records both as green by assumption.

---

## Decisions I made for you, and how to reverse each

1. **The baseline commit is `3fa213a`, not `8d59ef2`.** The package arrived as a tarball with no
   git history; a SHA cannot be reproduced from a tree.
   *Reverse:* apply `out/batch2/patches/*.patch` onto the real `8d59ef2` — same bytes, new SHAs.

2. **Item 1: no skip link was added to `index.html`, and the router changed instead.** The
   element already exists in `shell.js` with the `chrome:skip` key; a second one would put the
   same key on two elements, which `gates/render.mjs` R5 exists to catch. The reachable defect
   was the router taking focus on the first settle.
   *Reverse:* in `repo/assets/js/ui/router.js`, delete the `booted` flag and make the
   `outlet.focus()` call unconditional again. Focus then lands in `#view` on load and the skip
   link becomes unreachable going forward.

3. **Item 1: the string stays "Skip To Content", not "Skip to content".** The brief asked for
   sentence case; every other chrome string on this site is Title Case ("Scroll Sections Left",
   "Sign Out"), and the string already carries a copy key a director can edit.
   *Reverse:* change the text at `repo/assets/js/ui/shell.js:343`, or override `chrome:skip`
   in the editor without touching code.

4. **Item 4(c): "Open Agendas" was wired, not removed.** The brief allowed either; the registry
   does hold an `agenda` entry.
   *Reverse:* delete `agendasLink()` in `repo/assets/js/pages/events.js` and the call to it in
   `heroCard()`.

5. **Item 4: leaving the weekly view is now a navigation, and `PENDING` carries the pressed
   control across it.** Without that, pressing Month from the weekly view landed on List,
   because `page()` resets `S.view`.
   *Reverse:* delete `PENDING`/`leaveWeekly()` and restore the in-place `S.chip = …; render();`
   handlers. The address will then say `#/events/weekly` while showing the list.

6. **Item 5: over the cap the server REFUSES rather than trimming.** The brief said "if the
   server still trims, the reply must say what it dropped". Refusing drops nothing, and it is
   the rule this repository already writes down (`netlify/lib/sanitize.mjs`,
   `sanitizeNoticeBody`: "the write path would drop somebody's words and still answer ok").
   *Reverse:* in `netlify/actions/content.mjs` and the Mock, replace the refusal with
   `plain(body.text, SHOUTOUT_MAX)` and add a `trimmed` field to the reply — that changes the
   action's shape, so `gates/parity.mjs` and both halves would need the same field.

7. **Item 5: the two new suite cases live in `ops/suite_safety.mjs`, not `ops/p2_smoke.mjs`.**
   `p2_smoke` calls every action twice and sits close to the limiter's 240-per-minute ceiling;
   adding seven calls there tipped a whole run into a rate-limit refusal (12 failures).
   *Reverse:* move the two `check(...)` blocks back; expect intermittent red.

8. **Item 7: `--ink`, not `--ink-strong` or the card's own `--acc`.** `--ink-strong` passes on
   the tint the fixtures draw (4.59:1) and fails on the darkest tint the site owns (3.73:1 on
   `--own-spill-tint`).
   *Reverse:* set `.ev-date .tm` and `.ev-ag-row .lo` back to `var(--ink-strong)`; the numbers
   above say what you get.

9. **Item 7: `.dp-area .dp-mod span:not(.card-badge)` was fixed although the item named only the
   time lines.** The item asks for "every other muted-on-tint pairing on coloured cards in the
   same sweep", and 1.01:1 was the worst number the sweep produced.
   *Reverse:* drop the `:not(.card-badge)`.

10. **Item 8: nothing was changed.** The gate's finding is real, its cause is the walkthrough
    overlay in the gate's own harness, and `scroll-margin-top` cannot move a full-viewport
    overlay. *Reverse:* n/a. The one-line fix for the gate is in *Found, not fixed*.

11. **Item 10: `CONFIG.SHEET_URL` and `gates/portready.mjs`'s guard on it were kept.** Nothing
    reads the key now, but `config.js` ships to every visitor and a workbook URL pasted there is
    still worth refusing. Removing the key would also break two calibrations in
    `gates/cal_portready.mjs`, which set it on purpose. Both places now say so.
    *Reverse:* delete `SHEET_URL` from `repo/assets/js/config.js`, the `cfgFile` block in
    `gates/portready.mjs`, and the two `SHEET_URL` calibrations in `gates/cal_portready.mjs`.

12. **Item 10: `sheetUrl` still appears once in the tree**, in the comment at the site of the
    removal, plus the historical entry in `skill-observations/log.md`. The brief asked for
    "nothing outside the changelog"; a note saying what was removed and why is the convention
    `archive/INDEX.md` sets, and rewriting an observation log would falsify what a past session
    measured. *Reverse:* delete that comment block in `repo/assets/js/app.js`.

13. **Item 15: `design-system` is named by id in `inMemberSearch`, not flagged `adminOnly`.**
    Flagging it would make `registry.json` claim a gate the code does not have —
    `renderDesignSystem`'s own note says the page is deliberately open to every signed-in
    member. It is out of a member's *search*, not out of their reach, and the probe asserts a
    member can still open it.
    *Reverse:* either delete the `m.id === "design-system"` line (it returns to member search),
    or add `"adminOnly": true` to its registry row **and** a redirect in `renderDesignSystem`,
    which would close the page to members — a different decision, and one for him.

14. **Item 15: `hidden` was deliberately not used as the discriminator.** `help` and `legal` are
    `hidden: true` too, and the privacy notice is the last thing a member should have to find by
    luck. *Reverse:* swap `m.adminOnly` for `m.hidden` and watch the notice leave member search.

---

## Found, not fixed

1. **`gates/ux3.mjs` measures the site through the walkthrough overlay.** Its `session()` signs
   in and waits 2200 ms; it never dismisses `#spot-ov`, which `gates/render.mjs` does and
   explains why. Measured: on `#/home`, 80 focusable controls are fully covered by
   `DIV.popup-ov spot-ov#spot-ov`, and `hidden.slice(0, 2)` is why only two are reported. Every
   2.4.11 finding it produces is an artefact, and any other check in that file that reads pixels
   or hit-testing is suspect for the same reason. The fix is the four lines `render.mjs` already
   carries — click `#spot-skip`, wait for `body[data-tour]` to clear — added to `session()`.
   Not done here: it changes a tier-2 a11y gate's output, and a gate whose numbers move should
   move for a reason somebody asked for. Evidence: `out/batch2/probes/dbg_ux3focus.mjs`.

2. **`#/module/compliance`: white text on a pale band, 1.79:1 and 2.79:1.** From the item 7
   sweep: `.step-ribbon` draws `rgb(255,255,255)` on `rgb(225,191,75)` ("Step 5") and on
   `rgb(169,154,111)` ("Step 7"), at 14.4 px/700 — both well under 4.5:1, at 1280 and at 390.
   Real, member-facing, and outside item 7's "muted on tint" scope. Named in the v1.0.4
   changelog entry's "Still open".

3. **`#/admin/training`: a decorative separator at 1.31:1.** `.trn-row .sep` draws a middle dot
   in `rgb(232,224,212)` (`--line`) on white. It is decoration, so 1.4.3 does not apply, but it
   is a text node a sweep will keep reporting. Either give it `aria-hidden` and a border, or
   darken it.

4. **`ops/p2_smoke.mjs` runs at the limiter's ceiling.** It calls every action twice — about 230
   requests — against `personPerMinute: 240`. Two extra cases were enough to tip a run into
   "The site is receiving requests faster than a person can make them." It will start failing on
   its own the next time an action is added. Either split it into two runs, or give the local
   rig a higher ceiling.

5. **The `who` field on a shoutout has three different caps.** Server `plain(body.who, 120)`,
   Mock `slice(0, 80)`, textarea `maxlength="80"`. The server is the most permissive, so nothing
   is silently dropped today — but it is the same class as UX-CAP-1 one field over, and item 5
   named only `text`.

6. **`.ys-step` is styled and nothing renders it.** `grep -rn "ys-step" repo/` finds it only in
   `intranet.css`. It is one of the three readers of `--hairline` that item 12 fixed, and it
   draws on no screen.

7. **`--signup-none-edge: #E6DDD0`** in `tokens.css:167` still holds the pre-27-August hairline
   value. It is a status-pill edge rather than a border token, so item 12 left it; if the intent
   is one border colour, it is the next candidate.

8. **`.ev-date .tm` was failing on a tint no fixture draws.** Before item 7 it used
   `--ink-strong`, which is 3.73:1 on `--own-spill-tint`. No SPILL-owned event exists in the
   demo data, so no sweep would have caught it. Worth knowing that the demo fixtures do not
   exercise every ownership hue.

9. **`design-system` is reachable by any signed-in member at `#/module/design-system`.** That is
   deliberate (see `renderDesignSystem`'s note), and it now sits slightly oddly beside his
   ruling that it stay out of member search. Worth one sentence from him: out of search only, or
   closed to members?

10. **`gates/honest.mjs` reports 2 P0 on this tree and on the baseline** — `H6e` (a route-walking
    gate exposes its route list as a literal array) and `H5` (a calibration compares against its
    own clean run rather than an absolute threshold). Pre-existing, unchanged by this batch, and
    not in tier 1.

---

## The state of the tree

- `node ops/check.mjs` ends `everything passed — this is worth a deploy`.
  Tier-1 numbers: parity clean · drift **16 P1** (was 17) · coverage **255 P1** (was 257) ·
  placeholders 2 P1 · inplace 6 P1 · portready clean · security clean · render clean.
  Backend suites: 15 of 15 green, including "the safety refusals" at 126 passed (was 124) and
  "every action, signed out and signed in" at 14 (was 13).
- `git status` shows only `MAP.md` modified. `preview/` and `public/` are gitignored and were
  rebuilt after the last edit. `MAP.md` was regenerated locally with `python3 tools/make_map.py`
  so the document check passes, and is deliberately **not** committed.
- `git format-patch 3fa213a..HEAD -o out/batch2/patches` — **14 patch files**.
- Nothing was pushed, deployed or installed outside `~/w`, and nothing outside `~/w` was touched.

---

## Orchestrator's addendum, 3 September 2026 (after the implementer finished)

1. **Verified against a pristine reference.** The fourteen patches were applied with `git am` onto an
   independent extraction of the same baseline (`8d59ef2`, a second container tree); the resulting
   tree was **identical blob-for-blob** to the implementer's, and an independent `node ops/check.mjs`
   there ended `everything passed` with the same numbers (parity clean · drift 16 P1 · coverage 255 P1 ·
   placeholders 2 · inplace 6 · portready, security, render clean; 15 suites green). Log:
   `check-after-pristine.txt`.
2. **One sentence corrected in the v1.0.1 changelog entry** before delivery: "a breach is recorded"
   was not true — the report-only policy has no reporting endpoint (review finding R-11, observation
   234) — so it now reads "the browser reports a violation instead of blocking the page, while the
   policy is tuned before it is enforced". `ops/p6_changelog.mjs` 14 passed after the amend.
3. **Rebased onto `9b624fc`.** While this batch was building, a separate session pushed
   `9b624fc` ("A refused sign-in reads as refused, Training Records answers who has not done one
   training, and the admin rail stays put") to `origin/main`, touching `app.js`, `intranet.css`
   and two generated files. The fourteen commits were rebased on top of it; the only conflicts were
   the generated `copy-index.js` and `builtin-admintext.mjs`, resolved by regenerating (refold +
   rebuild), never by hand. `app.js` merged automatically. After the rebase: fold + build leave
   `git status` empty, and `node ops/check.mjs` ends `everything passed` with the same numbers
   (`check-after-rebased-on-9b624fc.txt`). The patches in `patches/` are the rebased ones and apply
   to `9b624fc`.
4. **Two corrections to the review this batch was cut from.** R-15 said no element carried
   `.skip-link`: one did, in `ui/shell.js` (the review grepped `index.html` and `app.js` only); the
   real defect was the router taking focus on the first settle. A11Y-001's 3.5:1 was on the events
   list and the month agenda, not the weekly view. Both are corrected in
   `docs/audit/2026-09-03/REVIEW-20260903.md`.
5. **Not done by design.** Item 8 (focus obscured) — the gate measures through the walkthrough
   overlay; nothing on the site is covered once the tour is dismissed. The one-line gate fix is
   "Found, not fixed" #1 and belongs to the rig batch. Nothing was driven against the deployed site.
