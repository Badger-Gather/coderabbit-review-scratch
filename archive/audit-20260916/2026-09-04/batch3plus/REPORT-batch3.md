# Batch 3 — what was done, what was proved, and what was not

Tree `/home/claude/w`, branch `batch3-20260903`, base commit **`41bb704`** (batch 2's tip).
Eighteen items, **eighteen commits**, in the brief's order.

`node ops/check.mjs` ends with `everything passed — this is worth a deploy`.

Two of the brief's factual claims did not hold. Both were grepped to exhaustion before the
sentence that replaced them was written, both are corrected in the code, and both are named again
under "Found, not fixed": `docs/` describes no 1 July simulation to re-run (item 9), and
`ops/audit.mjs` has no CSP walk (item 14).

---

## The eighteen items

Every probe named below lives under `/home/claude/w/out/batch3/probes/` (gitignored, as `out/`
is), prints `N passed, M failed`, and exits 0 — the stdout is the result. Every run's log is in
`/home/claude/w/out/batch3/logs/`. Suites named `ops/*.mjs` run against `ops/dev.mjs` — the real
Netlify function over HTTP against a throwaway PGlite database — unless the row says otherwise.

### 1 · Double submit creates duplicates (DATA-006) — commit `53757e9`

| | |
|---|---|
| **Reproduced** | Ten new cases in `ops/suite_safety.mjs` on `ops/dev.mjs` — **128 passed, 9 failed**: two events, two announcements, two shoutouts, and both `double-press-refresher` and `double-press-refresher-2` in the catalogue. |
| **Fixed** | `netlify/lib/idem.mjs` — the predicate (`IDEMPOTENT_CREATES`: `postShoutout`, `adminPostAnnouncement`, `adminAddRequirement`, and `adminSaveEvent` **only when `!event.id`**), the ten-minute window, the key shape `idem:<action>:<user>:<key>`. `netlify/functions/api.mjs` calls it inside the `trackWrites` block under `asMaintenance`, so a replay writes no edit-log row. `netlify/lib/auth.mjs` gained a fourth housekeeping sweep beside the rate counters and the dead sessions. Client: the four forms mint a key when they open and a fresh one after a create lands; the two plain forms disable the button while the request is out (`whileSubmitting`), the two wizards close their dialog before they call. |
| **Proof** | The same ten cases, **137 passed, 0 failed**. Mock: `item01_doublesubmit.mjs` **10 passed, 0 failed**. |
| **Mutation** | Server: none needed — the nine reproductions above are the same assertions. Mock: replay lookup replaced with `null` → *item 1* 7 passed, 3 failed. Button: `whileSubmitting` left enabled → *item 1* 8 passed, 2 failed, two presses of the real form storing two shoutouts. That second mutation measures the honest limit written into `idem.mjs`: the key closes a repeat arriving after the first was answered; the disabled control closes two presses in flight at once. |
| **Both halves** | Yes. Server driven on `ops/dev.mjs`, Mock driven in a browser. Two defects found while building it: `jsonb` reorders object keys, so the remembered reply is stored as a **string**; and the Mock's `adminSaveEvent` answers by re-entering the dispatcher, so a rule written at one handler's exit was walked past by that tail call — the dispatcher is now **wrapped** (`mockDispatch`), one entrance and one exit. |
| **Shape decision** | A `kv` row, not a table. A migration is the honest shape for something with a schema, a lifetime and readers; this has none of the three, is read once, dies in minutes, and is swept by housekeeping that already exists. |

### 2 · Sign-in flood, and housekeeping on the failure path (SEC-002) — commit `57fb696`

| | |
|---|---|
| **Reproduced** | Statement cost measured first, not asserted: `item02_sqlcount.mjs` on `ops/dev.mjs` with `BSI_COUNT_SQL=1`, reading `x-sql-count`. A refused sign-in cost **10 statements**. Seven new cases in `ops/suite_safety.mjs` had nothing to refuse them before the ceiling existed. |
| **Fixed** | (a) `checkLoginFlood(ip)` in `netlify/lib/ratelimit.mjs`, called first of everything in `login`, ahead of the lockout and the account lookup. **Sixty a minute** — `LIMITS.anonPerMinute`, the figure this limiter already declares for signed-out traffic, rather than a second number invented for this door; eighteen times the rate the existing fifty-per-network lockout tolerates, and it clears itself inside a minute. (b) The four housekeeping DELETEs in `netlify/lib/auth.mjs` now ride a **successful** sign-in only (`if (!ok) return;` above the trims). (c) The per-address five-in-fifteen lock is untouched. |
| **Proof** | **144 passed, 0 failed** (`ops/suite_safety.mjs`, which forges `x-forwarded-for` so the rule can be reached at all). Cost after: **7 statements** — four trims off the failure path, one counter bump on. |
| **Mutation** | `checkLoginFlood` made to return `null` for every network → 141 passed, 3 failed, under "past the ceiling the network is refused, in the ceiling's own words", "and it refuses a correct password too", "a refused flood attempt writes no sign-in row". |
| **Both halves** | Single half by nature, and the reason MAINT-001 already gave: the limiter is server infrastructure, the Mock has no network, and its `rateStatus` stub refuses nothing. No action added, removed or reshaped; `gates/parity.mjs` clean. |
| **Decided, as the brief asked** | **The ceiling refuses a correct password too.** It is checked before the password is, which is the only reason it is cheap, and a ceiling that let the right password through would tell an attacker which guess was right. A refusal writes nothing to the sign-in log — a refusal that logged would restore the cost it removes and let an attacker fill the table on demand. |

### 3 · No request-body ceiling (SEC-003) — commit `425b153`

| | |
|---|---|
| **Reproduced** | Three new cases in `ops/suite_safety.mjs` with the two checks removed — **146 passed, 2 failed**. The 2 MB body is deliberately invalid JSON and came back `"Unknown action."`: the parse-failure branch, which is the proof it was read *and parsed*. |
| **Fixed** | `netlify/functions/api.mjs` — `BODY_MAX_BYTES = 1024 * 1024`. **One megabyte, from what the site sends**: the largest legitimate body is a roster CSV or a picture, and `netlify/lib/store.mjs` caps a picture at `IMG_MAX_CHARS = 260,000` base64 characters (about 254 KB); a megabyte is four times that. Checked twice and neither check parses: `content-length` before a byte is read, and the decoded text **in bytes, not UTF-16 units** before `JSON.parse`, because a chunked request declares no length. 413 with the ordinary `{ok:false,error}` body. The platform's own 6 MB edge cap is written beside it with what it means: above 6 MB the edge answers and nobody sees a sentence this site wrote. |
| **Proof** | **148 passed, 0 failed** — the 2 MB body answered in the ceiling's own words, a 900 KB body still reaching the router, and an event carrying a picture at the site's 254 KB cap still saving. |
| **Mutation** | The reproduction above is the mutation: both checks removed, the same two named cases redden. |
| **Both halves** | Single half by nature: a property of the HTTP endpoint. The Mock is a function call in the same page with no request and no body. |

### 4 · Cross-site requests (SEC-CSRF) — commit `a084ce1`

| | |
|---|---|
| **Reproduced** | Five new cases in `ops/suite_safety.mjs` with the check disabled — **150 passed, 3 failed**: the cross-site read answered `{"ok":true}` and the cross-site write added a shoutout (5 → 6). |
| **Fixed** | `fromAnotherSite(req)` in `netlify/functions/api.mjs`. Refused when `Sec-Fetch-Site` reads `cross-site`, or when `Origin` is present and is not the origin this function was reached at — **read off `req.url`**, not configured, so it is right on the deployed site, on a deploy preview and on the local rig with no third copy of an address to keep in step. Neither header present ⇒ allowed: every browser in use sends `Sec-Fetch-Site`, so what omits both is a script, and refusing those would break every test on this project to close nothing. That limit is written beside the check rather than left to be discovered. |
| **Proof** | **153 passed, 0 failed**. The whole of the rest of that file, which sends neither header, is the evidence that absence still works. `node ops/check.mjs` on this state: parity clean, render clean, fifteen suites green. |
| **Mutation** | The reproduction above. |
| **Both halves** | Single half by nature: the Mock is a function call in the same page and has no request headers to read. `gates/parity.mjs` clean. |

### 5 · Exports leave no trace (AUD-001) — commit `e551ca9`

| | |
|---|---|
| **Reproduced** | 30 new cases in `ops/p5_editlog.mjs` on `ops/dev.mjs` with `exported` forced false — **57 passed, 25 failed**. |
| **Fixed** | `_log: { export: true, … }` — the router's existing opt-in, `exported` beside `refused` in `netlify/functions/api.mjs`. A read cannot opt in by accident: a read that returns no flag gets no row. `netlify/lib/editlog.mjs` gained six LABEL entries and an `isExport` branch whose fallback is **`{ exported: true }` and never the request body**, so a handler that opts in and forgets to say what to record stores that a file was taken and nothing about what was in it. The six get written labels — "The roster, downloaded", "Sign-in addresses revealed" — because "Roster export" and "Signins ips" do not say the thing a reader of this log has to notice. |
| **Proof** | **82 passed, 0 failed** (was 51 before this item). Mock: `item05_exportlog.mjs` **31 passed, 0 failed** — each of the six writing exactly one row with a count and none of the file, and the four panes beside them still moving the log by 0. |
| **Mutation** | Mock: `exported = false` in `done()` → 13 passed, 18 failed. |
| **Both halves** | Yes. Server on `ops/dev.mjs`, Mock in a browser. |
| **p5's expectation, as the brief asked** | **"reads leave no trace" is unchanged and its READS list is untouched** — none of the six was ever in it. The list is *panes*: `adminRoster` still leaves nothing while `adminRosterExport` now leaves a row; likewise `adminSignins`/`adminSigninsIps`. One assertion *did* change: "both halves keep signing in out of the log" quoted the whole Mock condition including `PUTS > putsAtStart`; it now names only the guard it is about, because the other half of that expression has its own assertion four lines below and quoting it twice cost a false name. |

### 6 · Every member receives every member's hours and PSG slot (PRIV-001) — commit `a6e9334`

| | |
|---|---|
| **Reproduced** | Twelve new cases in `ops/suite_safety.mjs` on `ops/dev.mjs`, driven as three principals, with `privateFor()` returning the row untouched — **160 passed, 3 failed**, a member reading another member's `"minHours":"4","maxHours":"9"` and their group. |
| **Fixed** | `privateFor(row)` in `netlify/actions/content.mjs`; `directory` is now `async run({ session })` and reads its caller. Below director, every row but the caller's own comes back with hours and peer support group **blanked, not deleted**, so both tiers get one reply shape and no renderer finds `undefined` where a string was. Directors and supers get the shape they always got — it is the roster they administer. |
| **Proof** | **163 passed, 0 failed**, including that `boot` hands a member exactly the rows the action does. Render: `item06_directory.mjs` **14 passed, 0 failed** — a member is sent 0 of the 22 attendees' groups and all 23 of the runners'; a director is sent all 45; both screens draw the same thing for both tiers (six tiles, "Monday 5:00 · Lead Jamie Ashford · 4 facilitators", 53 rows on the People page). Before: a member was sent 41 sets of hours, 45 groups and 45 facilitator flags. |
| **Mutation** | The reproduction above. |
| **Both halves** | Yes. `mockDirectory(s, who, full)` and `mockDirectoryPrivate` in `repo/assets/js/app.js` — `mockDirectory` now takes *who* and *whether they are an admin*, so `boot` and `directory` cannot answer two different questions. |
| **Narrowed deliberately** | The item asked for the **facilitator flag** to go as well. It stays, and the reason is measured, not argued — see decision 1 below. |

### 7 · A merged account held at the notice (DATA-003) — commit `4f74c6b`

| | |
|---|---|
| **Reproduced** | Eight new cases in `ops/suite_notice.mjs` on `ops/dev.mjs` with the call removed — **24 passed, 5 failed**: the kept account answered "Please read and agree to the privacy notice and terms before continuing." with `accept: true` on an ordinary action, while the assertion that names the contradiction printed "the pane says agreed, the gate says agree first". Two screens, one person, opposite answers, and nothing on the site could release them. |
| **Fixed** | **A row, not a third reader.** `carryAcceptancesForward(absorbed, keep)` in `netlify/lib/notice.mjs`, called inside the merge before the delete. Resolving at read time would write the alias rule into `latestAcceptance` **and** into `readSession`'s subquery — a fourth and fifth copy of a rule that already lives in `resolveUsername()` and `acceptanceIndex()` — and `readSession` is the one query on this backend that runs on every authenticated request. A new row is also the only shape available: migration `008_acceptance` enforces append-only with a trigger that refuses UPDATE, DELETE and TRUNCATE. The copy carries the original version, text hash, timestamp, address, browser and assent method, and is written **only when it is newer**, so a merge can never make an agreement older than it was. |
| **Repair for merges already done** | `netlify/database/migrations/013_alias_acceptance/migration.sql` — the same statement over every existing alias, idempotent on replay (every migration replays on each cold start of the local rig). The pattern `010_person_area` set: a one-time port, not a second copy of the rule in force. |
| **Proof** | **29 passed, 0 failed**. Backfill: `item07_backfill.mjs` **8 passed, 0 failed** on a throwaway database with every migration applied — it carries the original date, keeps the absorbed address's row, writes nothing on a second replay, and does not overwrite an account that has since agreed to something newer. Mock: `item07_mockmerge.mjs` **7 passed, 0 failed**. |
| **Mutation** | `movedAcc = 0` → 4 passed, 3 failed, under the same three names. |
| **Both halves** | Yes. `netlify/lib/notice.mjs` + `netlify/actions/people.mjs` (one call, with a count on `moved`), and `mockCarryAcceptances` in `repo/assets/js/app.js` — same rule, same shape, same count. |

### 8 · Merge leftovers (DATA-004) — commit `e230bd5`

| | |
|---|---|
| **Reproduced** | Seven new cases in `ops/suite_safety.mjs` on `ops/dev.mjs` with the block removed — **167 passed, 3 failed**: the merge reporting `"photo":"","remembered":0` and the kept account coming back from `directory` with 0 characters of photo. |
| **Why the cascade never reached them** | `kv` has no foreign key to `people` and cannot have one — it is a key/value table whose keys are strings. `photo:<absorbed>` was up to 24,000 characters of somebody's face under a name the site no longer knows; `rem:<hash>` was a remembered device for an account that no longer exists, and a dead credential that survives is still a credential in a copy of the database. |
| **Fixed** | Inside the merge in `netlify/actions/people.mjs`: the photo **moves** to the kept account when it has none (the merge already fills empty fields from the absorbed record; a photo is one more of them) and is **deleted** otherwise, because a second face for one person is not a fallback. The remember tokens are swept by the account named **inside** the row (`value ->> 'u'`), because the key is a hash of the token and nothing about it can be matched on. `moved` gained `photo` and `remembered`, so the reply says which of the two happened and how many devices were swept. The comment above the delete claimed cascades took the remember tokens: they are not rows in `sessions`, they never cascaded, and the sentence read as though the job was done — corrected in place. |
| **Proof** | **170 passed, 0 failed**, including the other branch: a kept account that already has a photo keeps its own. Mock: `item08_mockleftovers.mjs` **6 passed, 0 failed**. |
| **Mutation** | Photo branch made unreachable and the token sweep emptied → 3 passed, 3 failed, under the same three names. |
| **Both halves** | Yes. `netlify/actions/people.mjs` and the Mock's own `adminMergePeople`. |
| **What the check can and cannot see** | The `kv` rows are read back **through the site**, not through SQL, and the suite says which assertion actually discriminates: the photo does, through `directory`; the remember row cannot, because nothing on the site can see one and `resume` refuses a merged account's token either way. What the sweep is for is a copy of the database, and the count on the merge's own reply is what says it ran. |

### 9 · The academic year flips at server midnight (DATA-008) — commit `6288b12`

| | |
|---|---|
| **Reproduced** | Fourteen new cases in `ops/p3_yearsetup.mjs` driving **both halves** with an injected clock — the server's function imported, the client's **lifted out of `app.js` and run**, the way p17 and p18 lift theirs. With the host-clock rule restored in both: **34 passed, 7 failed**, and 23:59 on 30 June in Madison answered 2027. |
| **What it cost a member** | Netlify runs UTC, so the year turned over at 19:00 on 30 June in Madison: five hours in which the site showed the new year's empty progress to somebody sitting in the office on the last evening of the old one, and a completion ticked in that window was filed under the wrong year for ever, because the year is part of the key, not a label on a screen. On the client it was worse — the browser's own zone decided, so a member on a phone set to London saw the flip eleven hours early and disagreed with the server about which bag their ticks belonged in. |
| **Fixed** | Both halves ask the zone database for `America/Chicago`, which is what events have done since `netlify/lib/evtime.mjs` was written; that file's reasoning — "Netlify runs UTC; a developer's machine does not" — was always this function's reasoning too. The zone name has one home per side: `netlify/lib/store.mjs` imports `TZ` from `evtime.mjs`; `repo/assets/js/app.js` declares `SITE_TZ` once and the Mock's `MOCK_TZ` and the events date formatter read it. |
| **A second copy found by the grep** | `netlify/functions/api.mjs` carried its **own** `acadYear()`, byte for byte the same, and `sessionPayload` and `me` answered from it while every progress read and write answered from `store.mjs`'s. Two copies of a rule are two rules, and this pair would have disagreed for five hours on 1 July — the payload naming one year and the bag keyed by the other. There is one now. |
| **Proof** | **41 passed, 0 failed**, including the **winter** boundary, where the offset is six hours rather than five and a rule with a hardcoded number would have passed July and failed January. `ops/p1_functional.mjs` and `ops/p3_yearsetup.mjs` both computed their own year expectation from `new Date().getMonth()` — the *host's* zone — so they agreed with the server by accident on a UTC build machine; both now compute it from `America/Chicago`, in the suite, without importing the function under test. 22 passed and 41 passed. |
| **Mutation** | The reproduction above: the host-clock rule restored in both halves. |
| **Both halves** | Yes, and both driven — but **by import and by lift, not over HTTP**. See `unverified` #1. |
| **The brief's "1 July simulation"** | Does not exist. Grepped "simulat", "1 July" and "rollover" across `docs/`, `QUEUE.md` and `README.md`: the only thing there is `ops/p3_yearsetup.mjs`'s own "it is scoped to the academic year, which follows the July rule", which is the assertion updated above and still passes. `docs/ARCHITECTURE.md` said `month >= 7 ? y : y-1` with no zone — struck and corrected in place, with the date and what was believed before it. |

### 10 · Quiz text stored as HTML and printed as letters (R-12) — commit `4eccb52`

| | |
|---|---|
| **Reproduced, server** | Four new cases in `ops/suite_safety.mjs` on `ops/dev.mjs` with the question back on `sanitizeHTML` — **172 passed, 2 failed**, the store holding `"Which <strong>form</strong> records a shift you covered?"`. |
| **Reproduced, render** | `item10_quizplain.mjs` saves a question through the Mock, **reloads the page the way a member would** (`QUIZ_OV` is filled once at boot, so a quiz saved mid-session is not on screen), walks to the check at `#/module/compliance/overview` and reads what is painted. With the Mock's question back on `sanitizeHTML` — **2 passed, 5 failed**, the page reading `"Which <strong>form</strong> records a shift you covered?"` and `"Food &amp; Shelter — which desk?"`. |
| **Fixed** | All **five** text fields on a question — the question, the options, the explanation, the per-option feedback and the source — go through `plainOnly()` in both halves. The escape on output stays: this is the belt, not a replacement for the braces. It fixes the **ampersand** too: `sanitizeHTML` turned "Food & Shelter" into "Food &amp; Shelter" *in the store*, so the page showed the entity. That negative is asserted in both new checks, because a rule that deleted everything would pass every markup case and quietly reword the site. |
| **Proof** | Server **174 passed, 0 failed**. Render **7 passed, 0 failed** — the page gains no tag (32 brackets against 32 for an ordinary question), the letters are not there either, and the ampersand survives. |
| **Mutation** | The two reproductions above. |
| **Both halves** | Yes. `netlify/actions/content.mjs` and the Mock's `adminSaveQuiz`, the same five fields, the same helper each half already had. |
| **Migration** | None needed, and the assumption **checked rather than carried**. Live `quizov` was empty on the 31 August read. What a value stored before today would do is read off the code: it keeps its tags in the store, `quizHTML()` escapes it, and it appears as letters on the page — the same thing this item fixes, never anything that runs — and it becomes plain the next time a director saves that module. The mutation run above is what that looks like on screen. |

### 11 · `edfb()` has both of `edf()`'s holes (R-13) — commit `5ce7726`

| | |
|---|---|
| **Reproduced** | `ops/p17_storedtext.mjs` already **lifted** `edfb` and never ran it. With the old body restored — the whole-tag strip and the raw substitution — **196 passed, 15 failed**, ten of them "edfb, an injected value" and five "edfb, a saved template", each naming the payload that got through. |
| **The two holes** | The override branch stripped **whole tags only** — `/<[^>]*>/` needs a closing bracket to match, so a saved value ending `Test<img src=x onerror=alert(1) ` came through intact and found its `>` in the markup that follows it on the page. And injected values were substituted with **no cleaning at all**, so eleven call sites' safety rested on every one of them escaping what it passed — exactly the assumption `edt()` was found violating. `edf()` was closed on 31 August and its own note beside it said `edfb` still had both, and filed it. |
| **Fixed** | Both closed with `plainOnly()`, in the same shape `edf()` uses, so the two cannot drift into disagreeing about what a tag is. `markup` is the declared opt-out — the same word in the same position — and the two home-strip call sites that bold the training count inside the sentence now say so. |
| **Proof** | p17 **178 → 213 passed, 0 failed**. It now runs both branches over the same ten-payload corpus the rest of the file uses, checks the opt-out still hands `<b>4</b>` back whole and cleans the identical value when it is *not* declared, checks an ordinary value and an unsupplied placeholder are untouched, and **reads every call site out of the shipped file** — a bracket in the template or in the values has to be declared, and a declaration without a bracket is a finding too. Same mechanism the file already applies to `edt()`'s thousand defaults. `ops/p18_templatetext.mjs`, which owns the same rule for `edf()`'s templates, unchanged at 118 passed. |
| **Mutation** | The reproduction above. |
| **Both halves** | Single half by nature: `edfb` is a client render helper. The server's own `fmt()` is a different function with no override branch and no element. |

### 12 · Links tiles paint a stored address with no allow-list (R-14) — commit `88cbbf5`

| | |
|---|---|
| **Reproduced** | `item12_linkhref.mjs` writes the **shipped** registry into the demo store with two of the entries the page actually draws pointed at `javascript:alert(1)` and `data:text/html,<script>…`, reloads, and reads every anchor on both views. With the five sinks back on the bare value — **9 passed, 4 failed**, the page carrying live `javascript:alert(1)` and `data:text/html,<script>alert(1)</script>` hrefs in Board and in List. |
| **Fixed** | All five sinks go through `safeCardHref()` — the one function this site already has for the question (http, https, mailto, or an address inside this one page). `esc()` is an **escaper, not an allow-list**: it makes a value safe to sit inside an attribute and says nothing about what the attribute then does, so `javascript:alert(1)` survived it unchanged and ran on click. A value `safeCardHref` will not allow is drawn as **plain text**, with the outward arrow left off, exactly as `areaCardHTML()` has done since SEC-007 two thousand lines up. A dead link that reads as words is a director's mistake to see and fix; a live one is a member's browser running somebody else's instruction. The five: the tile itself, a fold's title, a child inside a fold, the pinned row on the List view, and the A–Z index. |
| **Proof** | **13 passed, 0 failed** — no dangerous href in either view, both entries still on the page as plain text, and 24 https and 1 mailto still drawn as links (51 and 1 on the List view). `gates/render.mjs` no findings, 2167 keys, none carrying two texts. |
| **Mutation** | The reproduction above. |
| **Why the sink and not the door** | The save rule already refuses this: `adminSaveLinks` answers "Row 1 needs an id, a label, and an address starting with https:// or mailto:." — measured on the first run of the probe, which is why the probe puts the value in the store directly. The sink has to be safe anyway: a value can arrive from a migration, a restored backup, an importer written next year, or a save rule somebody loosens, and SEC-007's argument is that a rule enforced only at the door stops working the day somebody opens a window. |
| **Both halves** | Single half by nature: one renderer. No action added, removed or reshaped. |
| **Address correction** | `#/links` is *Page Not Found*; the Links page is `#/module/links`. |

### 13 · Two admin signposts and a card hidden by a database row (DBGIT-1) — commit `8a6d2ba`

| | |
|---|---|
| **Reproduced** | Three ids in `kv.overrides.blocks.hidden` on the live database — `pane:areapages`, `pane:trainingcontent`, `doc:handbook` — had held the three off the site since 31 July. A decision stored in a row is a decision any rebuild of those screens could silently undo, and nobody would see it happen. Ruled 28 August: delete them from the site, so the decision lives in the code that ships. |
| **Fixed** | The two panes were **signposts**, not screens: they carried a `route:` field and sent a director to the page where the editing happens. The entries are gone from `ADMIN_PANES` and the **redirects stay**, beside the other retired addresses in the admin dispatch — `#/admin/areapages` → `#/home`, `#/admin/trainingcontent` → `#/module/compliance`. Deleting an entry without its redirect is the defect the three signposts hit on 3 August 2026: the lookup returns `undefined` and a real address is silently swapped for the landing page. `changelog` is the one signpost left. The handbook card is gone from `EXEC_DOCS`; the `team-handbook` link-registry entry stays, still on the Links page and still reachable. |
| **The grep, exhausted** | `gates/routes.json`'s source note; `gates/route-exemptions.json` (five exemption lists and the `gapsOwned` entry justifying them); `gates/cal_route_manifest.mjs`, whose RM3 calibration **used `areapages`** — an address with no pane behind it fires RM2, so the case moved to a signpost that still exists; `repo/assets/css/intranet.css`, whose `.adm-signpost` comment pointed at a function and a tile pattern none of which exists now, struck and corrected in place; and `ops/p17_storedtext.mjs`, whose Executive payload **rode on `team-handbook`** — with that card deleted no card would have been drawn and eleven assertions would have gone on passing about nothing, so the payload moved to `ai`. `ops/override_keys.mjs` needed no edit: it parses `ADMIN_PANES` rather than keeping a list. |
| **Proof** | `item13_signposts.mjs` **10 passed, 0 failed**. Both old addresses land on `#/home` and `#/module/compliance` and neither 404s; the content section offers ten panes and neither of the two; the Executive page draws `doc:constitution` and `doc:ai` and no `doc:handbook` — **and still does with `blocks.hidden` emptied**, which is the assertion that says the card is gone because the code no longer draws it rather than because a row says so. `gates/route_manifest.mjs` 0 findings (22 panes, 20 render, 1 signpost, 1 hidden, 6 redirects); `gates/cal_route_manifest.mjs` 6/6 confirmed; `gates/render.mjs` no findings; `ops/p17_storedtext.mjs` 213 passed (was 211) with two new cases naming the deleted card; `gates/honest.mjs` 36 findings (2 P0, 28 P1, 6 P2) before and after. |
| **Mutation** | The `blocks.hidden`-emptied case is the mutation that discriminates: it is the only way to tell "gone from the code" from "hidden by a row". |
| **Both halves** | Single half by nature: admin chrome and a document card, no action. |
| **`QUEUE.md`** | DBGIT-1 marked the way DBGIT-2 is, and it says plainly what is **not** done: step 3, clearing the three ids from `blocks.hidden` on the live database, is a write to production and is not this batch's. The hide is harmless either way now, because the code draws none of the three. The queue-integrity check accepts the edit. |

### 14 · The report-only content policy reports to nobody (R-11) — commit `8c84ec4`

| | |
|---|---|
| **Reproduced** | `netlify.toml` carried a report-only policy naming **no endpoint at all**. The instruction written beside it — "deploy, leave it a week, read the reports" — was one nobody could carry out: the reports were on forty members' laptops, in their own consoles, and this project could not see one of them. |
| **Fixed** | `report-uri /api` on the policy, and `dispatch` in `netlify/functions/api.mjs` answers a POST whose content-type is `application/csp-report` or `application/reports+json` with **204 and no body**, writing **one** line to the function log: the request id, the violated directive, what was blocked, the page it happened on. Nothing else — a report carries the referrer, source file, line, column, a sample of the script and the whole original policy, and none of that is worth writing about every member's browser extensions into a log this project keeps. Both wire shapes are read, because two generations of the standard are in the field and reading one keeps half the reports out of the log. |
| **Placement, and why** | A branch in the router, not a second function — the architecture allows one, so it costs one content-type test on a path that already reads the body. No session, no route, counted against the anonymous limiter like any signed-out POST; over that ceiling the report is **dropped rather than refused**, because the ceiling is on how much this can write to the log, not on whether a browser may report. It sits **below** the cross-site check and the size ceiling on purpose: the report-uri is same-origin, so a real report is never refused, and one that *is* cross-site is somebody else's page posting fabricated reports at this log. Capped at 2 KB with an ellipsis and at most five lines per POST: a blocked URI can be a `data:` URL the length of an image, and the `reports+json` shape is an array a page in a loop can fill. |
| **Proof** | `item14_cspreport.mjs` imports the handler and calls it with a real `Request`, capturing `console.error` — a suite on the other side of an HTTP connection cannot see a log line. **15 passed, 0 failed**: 204 with an empty body, exactly one line, the request id in front, the directive/blocked/page in it, and none of the referrer, original policy, source file or script sample; the newer shape in the same line shape; an 8,000-character blocked URI capped at 2 KB and ellipsised with the body nowhere in the log; a body that is not JSON named and not quoted; forty violations in one POST bounded to five lines; an ordinary request still answered as an action. Over the wire: four new cases in `ops/suite_safety.mjs` on `ops/dev.mjs`, **178 passed, 0 failed**, including that `netlify.toml`'s policy actually names this endpoint — a policy naming an endpoint that answers nothing, or an endpoint nothing reports to, is half a feature either way. |
| **Mutation** | Branch disabled → **4 passed, 11 failed**. |
| **Both halves** | Single half by nature: a browser reports to an HTTP endpoint; the Mock is a function call in the same page. |
| **The brief's second reader** | **There is no CSP walk in `ops/audit.mjs`.** Grepped "csp" and "content-security" across `ops/`, `gates/` and `repo/scripts/` on 3 September 2026: nothing in this repository reads this header except `ops/dev.mjs`, which replays `[[headers]]` onto the local rig without inspecting them. The comment beside the header says that plainly and names what a second reader would have to be, rather than claiming one exists. |

### 15 · The accessibility gate measures through the walkthrough overlay — commit `9c90b5d`

| | |
|---|---|
| **Reproduced** | Batch 2 measured the cause: on `#/home`, 80 focusable controls fully covered by `DIV.popup-ov spot-ov#spot-ov`, with `hidden.slice(0, 2)` the reason only two were ever printed. `#spot-ov` is not a `<dialog>`: it is a full-viewport layer that intercepts every click and hover beneath it, so any check in that file that reads pixels or hit-testing was measuring through it. |
| **Fixed** | The four lines `gates/render.mjs` has carried since 24 August 2026, **copied rather than reinvented** — including the reason its own comment gives for the order: `body[data-tour]` marks the whole walk now, so waiting on it before dismissing would burn the timeout and dismiss nothing. Dismiss, then wait. |
| **Proof** | `node ops/audit.mjs --id=ux3`, before **158.9 s, 84 findings (0 P0, 43 P1, 41 P2)**, after **158.7 s, 80 findings (0 P0, 39 P1, 41 P2)**. P2 unchanged at 41. |
| **Why four and not six** | The six overlay artefacts are gone (2.4.11 on `#/home` ×2, `#/module/compliance/payroll` ×2, `#/admin/training` ×2) and **two real ones appear in their place**: 2.4.11 on `#/module/compliance/payroll` — "Communications" and "Space & Inventory". Those are the sub-nav links batch 2's own probe measured at left = 1504/1680/1863 in a 1280 window — off the side of the viewport, not under an overlay, and previously crowded out by the noise. They are in "Found, not fixed" below: they belong to whoever fixes that sub-nav's overflow, not to the gate. Every other rule's count is identical: 16 contrast, 6 icon-only, 4 event type, 4 `--evT-*` token, 2 finder search box, 2 filtered, 2 empty, 1 overlapping siblings. |
| **Mutation** | The before run is the mutation: the four lines removed, the six artefacts return. |
| **Both halves** | Single half by nature: a gate's own harness. |

### 16 · `ops/p2_smoke.mjs` runs at the limiter's ceiling — commit `b173858`

| | |
|---|---|
| **Reproduced** | Measured: **246 requests** against a per-minute ceiling of **240**. It has been passing on nothing but timing — the counter is bucketed by the minute, so whether a run trips depends on where in a minute it starts — and batch 2 tipped a whole run over by adding two cases. When it trips it fails as a dozen unrelated assertions about actions that answered perfectly well, and nothing in the output says "rate limit". Three consecutive runs with the multiplier at 1, which is the tree exactly as it was, **all passed** at 246 against 240: that is the honest shape of this defect — not reproducible on demand, reproducible on the wrong minute. Forced instead: with the rig ceiling at 120 the new case reads "2 of 246 were refused by the rate limiter, starting with adminWithdrawEvent" — 13 passed, 2 failed. |
| **Fixed** | **The ceiling is raised for the rig, not the suite split.** The suite's whole value is that it walks the entire action surface as *one* caller in one session — signed out, as a member, as a director. Two runs would prove two halves separately and would double the rig's time, because `ops/check.mjs` gives every suite a database of its own. |
| **The variable** | `BSI_LOCAL_DB`, and **deliberately not a new one**. A new `BSI_RATE_CEILING` is a variable somebody can set in production by mistake, silently. This one cannot be: it is the flag that points the backend at a Postgres compiled into the process, so a production deploy carrying it has no roster, no accounts and no data at all. The switch that raises the ceiling is the switch that makes the site obviously not production. Twenty times, and **only the per-minute burst**: the day and site ceilings are the credit protection, they are never reached by a suite, and a rig that could not reach them would be a rig that cannot test them. The sign-in flood ceiling from SEC-002 is untouched — it is a security control whose own suite has to be able to reach it, and no rig signs in sixty times a minute. |
| **And the cliff is named now** | `p2_smoke` counts its own requests and watches every reply for the `rateLimited` flag the router puts on that refusal and on nothing else, so a run that trips says so in one sentence instead of in twelve assertions about the wrong thing. |
| **Proof** | `node ops/check.mjs` **twice in a row**, both ending "everything passed — this is worth a deploy", 0 FAIL lines in either (`logs/item16-checkA.txt`, `item16-checkB.txt`). `ops/p2_smoke.mjs` 15 passed, 0 failed, reporting 246 requests. |
| **Mutation** | Rig ceiling forced to 120 (above). |
| **Both halves** | Single half by nature: the limiter is server infrastructure and the suite is a test. |

### 17 · The shoutout `who` field has three caps (UX-CAP-2) — commit `b3d8fba`

| | |
|---|---|
| **Reproduced** | Three new cases in `ops/suite_safety.mjs` on `ops/dev.mjs` with the 120-character truncation restored — **179 passed, 2 failed**, an 81-character name stored and answered `ok`. |
| **Fixed** | Eighty, because that is what the box has always promised, and **refused rather than shortened**, in the sentence shape UX-CAP-1 set for the text: "That name is too long. Keep it to 80 characters." The number is declared once per half — `SHOUTOUT_WHO_MAX` in `netlify/actions/content.mjs`, `SHOUT_WHO_MAX` in `repo/assets/js/app.js` — and the input's `maxlength` reads the client's copy instead of carrying an 80 of its own. Both halves measure the **sanitised** name, not the raw body, so a name that only goes over because of markup the writer strips is not refused for a length it does not have. |
| **Proof** | Server **181 passed, 0 failed**. Mock and the box: `item17_whocap.mjs` **8 passed, 0 failed** — the input still reads `maxlength=80`, an 80-character name typed into the real box and posted through the real button comes back whole, 81 is refused with the same sentence, nothing is stored, and no shoutout in the store carries a name over the cap. |
| **Mutation** | The reproduction above. |
| **Both halves** | Yes. |
| **Was anything ever dropped?** | No. The server was the most permissive of the three, so nothing typed into the form was silently lost — but a direct call storing 120 characters produced a shoutout the demo could not have made and the box would not accept, which is the same class as UX-CAP-1 one field over. |

### 18 · Two compliance step ribbons draw white on a pale band (A11Y-003) — commit `a3ca766`

| | |
|---|---|
| **Reproduced** | `item18_ribbon.mjs` walks every address in `gates/routes.json` at 1280 and 390, finds every `.step-ribbon` anywhere in the tree, resolves the ground by climbing to the first opaque ancestor, and measures. Before: **5 passed, 3 failed** — 1.79:1 `rgb(255,255,255)` on `rgb(225,191,75)` ("Step 5") and 2.79:1 on `rgb(169,154,111)` ("Step 7"), `#/module/compliance`, at both widths. Batch 2's numbers exactly. |
| **Fixed** | **The hue is kept and the text moves** — colour is ownership on this site, so darkening somebody's band is not on the table. `--acc-on` resolves to `--ink-on-acc` (white) for every component, so a component landing somewhere with no owner gets the readable default rather than nothing. `accOnVar(hex)` in `app.js` measures the WCAG relative luminance at the **three** places a data hue becomes inline CSS — the training step card, the module wrapper, the home directory card — and emits `--acc-on:var(--ink-on-acc-light)` only when white would fail. **Derived, never hand-picked**: two ribbons named in a stylesheet would be right today and wrong the day a director authors a third pale colour. `accOnVar` writes no hex — it reads a hex the data already carries and answers with a `var()` the palette declares. |
| **The second token, measured** | `--ink-on-acc-light` is `#262423`, measured over **every** authored band, not the two that were reported: 4.85 on `#33A093` · 5.55 on `#A99A6F` · 6.18 on `#7AAAC6` · 7.59 on `#98BAD5` · 8.65 on `#E1BF4B`, and 15.45 on white. `--ink` (#393737) was tried first and reaches only 4.25 on `#A99A6F` and 3.71 on `#33A093`; `--ink-strong` (#4A4644) only 3.35. That is why this is its own token and not the body ink. |
| **Proof** | **8 passed, 0 failed** — 24 distinct ribbon paintings across 72 addresses at two widths, **worst 4.88:1**, largest ribbon 14.4px (so 4.5:1 is the floor that applies, not 3:1). The two pale bands now read 5.55:1 and 8.65:1 in `rgb(38,36,35)` **and are still exactly `rgb(169,154,111)` and `rgb(225,191,75)`** — the hue did not move, which is the other half of the rule. |
| **The done state, driven** | A finished ribbon must stay white on the done green whatever its card's accent is, so `.step-ribbon.is-done` restates `--ink-on-acc`. The demo store has no finished step, so asserting over an empty set would be an assertion about nothing: the probe finds a ribbon on a pale card, records the ink, adds `is-done`, and reads the computed style back — `rgb(38,36,35)` → `rgb(255,255,255)` on `rgb(44,91,66)`. Before the fix that control **fails**, because the ink was already white and there is nothing to distinguish. |
| **Mutation** | The before run above, with `.step-ribbon{color:var(--white)}` restored. |
| **Both halves** | Single half by nature: tokens and one render helper. |
| **A gate caught the first draft** | The explanatory comment above `accOnVar` restated the five band hexes, and `gates/drift.mjs`'s token ratchet counts hex literals in `app.js` **without stripping JS comments** (its CSS half strips them). The count went 5 → 9 and the ratchet fired P0. Rather than change a gate to let my own change through, the comment now **cites** the palette in `tokens.css` instead of repeating it — which is CLAUDE.md rule 3 anyway. Count back to 5, the baseline's own number. See "Found, not fixed" #6. |

---

## `unverified`

Nothing in this batch changes a server rule without that rule having been driven on `ops/dev.mjs`
— with **one** exception, named first because it is the one the brief's wording asks about:

1. **Item 9 (DATA-008) was driven by import and by lift, not over HTTP.** The academic-year rule
   spans both halves, and both halves were exercised with an injected clock — but the server's
   `acadYear()` was **imported** into `ops/p3_yearsetup.mjs` and the client's was **lifted out of
   `app.js` and run** in the suite process. Neither was driven through `ops/dev.mjs`, because the
   clock cannot be injected into a running server process from outside it, and a boundary that
   only exists at 00:00 Chicago on 1 July cannot be waited for. What is therefore *not* proved
   end-to-end: that the value `sessionPayload` puts on the wire and the key a progress write uses
   agree **on the deployed function**, at the boundary. They are now the same function in one
   file, which is an argument, not a measurement. Closing it would need a rig that accepts an
   injected clock through an environment variable — a rig change, not this item's.

2. **Item 14's log line was proved by import, not over the wire.** That is a property of the
   thing rather than a gap: a suite on the other side of an HTTP connection cannot see
   `console.error`. The 204, the empty body, both content types, the limiter counting it, and
   `netlify.toml` naming the endpoint **were** driven on `ops/dev.mjs` (four cases in
   `ops/suite_safety.mjs`).

Four more are worth naming as **unproven** rather than unverified, because no check here covers
them:

3. **Nothing was driven against the deployed site.** Everything is `ops/dev.mjs` (a throwaway
   PGlite database) or the folded preview. `ops/check.mjs --live` was not run and must not be.

4. **Migration `013_alias_acceptance` has met PGlite only.** `item07_backfill.mjs` applies every
   migration to a throwaway database and proves the statement is correct and idempotent on
   replay. It has never met the live Postgres, nor a live table with real aliases in it. It is a
   single `INSERT … SELECT` guarded by `NOT EXISTS`, so a replay writes nothing — but the first
   run on production is a first run.

5. **`gates/editing.mjs` was not run.** It runs only under `npm run check --browser`, is not in
   tier 1, and has no calibration. `gates/ux3.mjs` **was** run, twice, for item 15.

6. **The Mock and the server were never driven against each other**, for any item — they cannot
   be. The Mock exists so the site works with no backend, and a page talking to `ops/dev.mjs` is
   not running the Mock at all. Every two-half item above was driven once per half — the server
   on `ops/dev.mjs`, the Mock in a browser against the folded preview — and `gates/parity.mjs` is
   what holds the two shapes together. It is clean.

---

## Decisions I made for you, and how to reverse each

1. **Item 6: the facilitator flag stays on other people's rows**, where the item asked for it to
   go with the hours and the slot. The reason is measured, not argued: with the flag and the slot
   blanked on every other row, the Peer Support Groups card on `#/area/wellness` — a page every
   member can open — draws a member's own group as a tile reading "0 facilitators" and "Lead: Not
   Set", and a member in no group gets "No Peer Support Groups Are Set Up Yet", which is false
   (`item06_directory.mjs` run against that variant: member 0 tiles, empty state present). That
   card is **built** from facilitators — it groups by slot, counts them, and resolves the lead and
   the Wellness contact from among them — and it has printed those names to every member since
   15 August 2026 by his own ruling. Who *runs* a group is a role this site publishes; who
   *attends* one is the private fact, and that is what now stops leaving the server.
   *Reverse:* drop the `psgRuns()` branch in `privateFor()` and its Mock twin. That returns the
   item's literal reading, and the three false statements above with it.

2. **Item 4 covers reads as well as writes.** A list of "the read-only ones" is the class of list
   this repository has paid for repeatedly, and it goes wrong silently the day somebody adds a
   write to a read. Nothing is lost: no reply here carries a CORS header, so a page on another
   site can never read one word of one — the only thing a cross-site request can buy is its side
   effect, which is what is refused. *Reverse:* give `fromAnotherSite` a declared read set.

3. **Item 2's ceiling refuses a correct password.** Stated in full in the item's row.
   *Reverse:* move `checkLoginFlood` below the credential check — which costs a database read per
   attempt, the thing it exists to remove, and tells an attacker which guess was right.

4. **Item 1 is a `kv` row, not a table.** *Reverse:* a migration with an `idem` table, a
   `created_at` index and a sweep — worth it only if idempotency ever needs to be queried,
   reported on, or held for longer than minutes.

5. **Item 1's window is ten minutes.** Long enough for a retry, a reconnect and an impatient
   second press; short enough that a director who genuinely wants a second identical shoutout an
   hour later gets one. *Reverse:* `IDEM_WINDOW_MIN` in `netlify/lib/idem.mjs` — one number, both
   halves read it.

6. **Item 7 carries the acceptance forward at merge time instead of resolving aliases at read
   time.** Stated in full in the item's row; it keeps `readSession`'s per-request subquery
   untouched. *Reverse:* delete `carryAcceptancesForward` and its call, and teach
   `latestAcceptance()` **and** `readSession()`'s subquery to resolve aliases — a fourth and fifth
   copy of a rule that already exists twice.

7. **Item 8 deletes the absorbed photo when the kept account already has one.** A second face for
   one person is not a fallback, and keeping it would leave exactly the orphan row this item
   removes. *Reverse:* change the `else` branch to leave the row; nothing else moves.

8. **Item 16 raises the rig's per-minute burst twentyfold off `BSI_LOCAL_DB`.** Stated in full in
   the item's row. *Reverse:* `RIG_BURST_MULTIPLIER = 1` in `netlify/lib/ratelimit.mjs` — the tree
   exactly as it was, and `p2_smoke` back to passing on the minute it happens to start in.

9. **Item 13 leaves the three ids in the live `blocks.hidden`.** Clearing them is a write to
   production. The code now draws none of the three, and the probe proves that with the row
   emptied, so the hide is harmless either way. *Reverse:* it is step 3 of DBGIT-1 in `QUEUE.md`,
   written out there, and it is Nicholas's to run.

10. **Item 18 introduces a second ink token rather than reusing `--ink`.** `--ink` reaches only
    4.25:1 on `#A99A6F` and 3.71 on `#33A093`; `--ink-strong` only 3.35. A token that fails the
    floor it exists to meet is worse than no token. *Reverse:* point `--ink-on-acc-light` at
    `var(--ink)` and watch two bands drop back under AA.

11. **Item 18's comment cites the palette instead of restating it.** Forced by `gates/drift.mjs`'s
    token ratchet, and right anyway under CLAUDE.md rule 3. *Reverse:* strip JS comments in
    `tokenDriftInAppJs` the way `tokenDriftInCss` already strips CSS comments — see "Found, not
    fixed" #6 — and the hexes can then be written in two places.

12. **Item 5's six labels are written, not derived.** "Roster export" and "Signins ips" do not say
    the thing a reader of this log has to notice. *Reverse:* delete the six `LABEL` entries and
    let the derivation run.

13. **Item 14 drops a report over the anonymous ceiling rather than refusing it.** The ceiling is
    on how much this can write to the log, not on whether a browser may report. *Reverse:* return
    the limiter's refusal instead of 204 — and accept that a browser will retry.

---

## Found, not fixed

1. **`#/module/compliance/payroll`'s sub-nav runs off the side of the viewport.** Item 15's own
   result: with the overlay gone, 2.4.11 reports "Communications" and "Space & Inventory" as
   focused-but-covered, and batch 2's probe measured those links at left = 1504/1680/1863 in a
   1280 window. A real finding on a real screen. It belongs to whoever fixes that sub-nav's
   overflow — a layout change on a page nothing in this brief asked me to touch.

2. **`gates/honest.mjs` reports 2 P0 on this tree and on the baseline** — `H6e` (a route-walking
   gate exposes its route list as a literal array) and `H5` (a calibration compares against its
   own clean run rather than an absolute threshold). Pre-existing, unchanged by this batch, not in
   tier 1. Measured identical before and after item 13, the item most likely to have moved it.

3. **`gates/drift.mjs`'s token ratchet does not strip JS comments, and its dated baseline is
   stale.** `tokenDriftInCss` strips CSS comments; `tokenDriftInAppJs` does not, so the same prose
   in the same repository is a finding in one file and not in another — which is what caught
   item 18's first draft. Separately, the ratchet's dated baseline is **6** (set 2026-08-02) while
   this tree and the baseline tree both measure **5**, so the "count may only go down" rule is
   being enforced against a number one higher than the truth. Neither was touched: a gate whose
   numbers move should move for a reason somebody asked for. Recompute command, from the file:
   `BSI_ROOT=$PWD node gates/drift.mjs`.

4. **`ops/p2_smoke.mjs` will reach the raised ceiling too, eventually.** 246 requests against
   4,800 is comfortable, and the new named assertion means the next run to trip will say so in one
   sentence. But the underlying shape — one suite, one caller, one minute, growing with every
   action added — is unchanged. The next time it matters, splitting is the answer, not a bigger
   multiplier.

5. **`adminSaveLinks` and `safeCardHref` disagree by one scheme, and nothing checks that they
   agree.** The save rule allows `https://`, `mailto:` and an in-site address; `safeCardHref`
   allows those plus `http://`. The disagreement is in the safe direction today (a value the door
   refuses cannot be stored, and one already stored is drawn as text), but it is worth one
   assertion if anyone ever loosens either.

6. **The demo fixtures do not exercise every ownership hue.** Batch 2 found `.ev-date .tm` failing
   on a tint no fixture draws. Item 18 is the same risk in reverse: its sweep measured 24 distinct
   ribbon paintings across eight distinct bands, which is every band the shipped module files
   author — but a hue a director authors next year is measured by `accOnVar` at run time and by
   nothing at check time. That is the argument for deriving it rather than listing it, and also
   the reason no check can promise the next hue.

7. **`#/admin/training`: a decorative separator at 1.31:1.** `.trn-row .sep` draws a middle dot in
   `--line` on white. Decoration, so 1.4.3 does not apply, but it is a text node a sweep will keep
   reporting. Carried over from batch 2, untouched.

8. **`.ys-step` is styled and nothing renders it**, and **`--signup-none-edge: #E6DDD0`** still
   holds the pre-27-August hairline value. Both carried over from batch 2's list; neither was in
   this brief and neither was touched.

---

## The state of the tree

- `node ops/check.mjs` ends **`everything passed — this is worth a deploy`**
  (`out/batch3/logs/final-check3.txt`).
  Tier-1 gates: parity **clean** · drift **16 P1, 0 P0** (16 at batch 2's tip too — the token
  ratchet is back at its measured 5 after item 18's comment was cited rather than repeated) ·
  coverage **265 P1** (was 255) · placeholders **2 P1** (unchanged) · inplace **6 P1**
  (unchanged) · portready **clean** · security **clean** · render **clean** ·
  route_manifest **0 findings**.
  Backend suites: **15 of 15 green**, including "the safety refusals" at **181 passed** (was 126
  at batch 2's tip), "the edit log — and that reads leave no trace" at **82** (was 51), "what a
  director's saved text may put on a member's page" at **213** (was 178), "the start-of-year
  checklist" at **41** (was 34), "the privacy notice" at **29** (was 24), "every action, signed
  out and signed in" at **15** (was 14).
- `git status` shows only **`MAP.md`** modified. `preview/` and `public/` are gitignored and were
  refolded and rebuilt after the last edit. `MAP.md` was regenerated locally with
  `python3 tools/make_map.py` so the document check passes, and is deliberately **not** committed.
- `docs/audit/` was not touched.
- `git format-patch 41bb704..HEAD -o /home/claude/w/out/batch3/patches` — **18 patch files**, one
  per item, in the brief's order.
- Nothing was pushed, deployed or installed. Nothing outside `/home/claude/w` was written except
  scratch files under this session's own scratchpad directory.

### One thing for Nicholas

Item 13 finished in the code but not in the database: three ids are still sitting in
`kv.overrides.blocks.hidden` on the live site. They now hide three things the code no longer
draws, so they change nothing — but they are the last of DBGIT-1, they are a write to production,
and they are written out as step 3 of that entry in `QUEUE.md`.
