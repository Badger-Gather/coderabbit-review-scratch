# Wave 0.1 — the morning report

Ten fixes, ten commits, on `wave0-20260828` on top of Wave 0's nine (`2333fd1`). Nothing was
pushed, deployed, installed or sent. `npm run check` ends **`everything passed`**.

This wave answers the independent review of the branch (`REVIEW.md`). Every one of its five P1s
and four P2 code items is built. Each was reproduced first — the way the review's own skeptics
reproduced it — then fixed in both halves, proved by a check that fails on `2333fd1`, and
deliberately broken again to prove the check would have caught it.

**Two things in here are corrections to Wave 0's own report rather than new work, and they are
in §3 rather than buried: one of Wave 0's two claimed mutations does not actually bite, and
another reddens six cases where the report says seven.**

---

## 1 · What was built

| # | review id | commit | What a member or a director now gets | Proof |
|---|---|---|---|---|
| W01-1 | P1-5 | `4f4c7a0` | A training called "Prototype" or "Constructor" can be assigned, hidden and removed like any other. Wave 0's key guard made those two names permanent: the row landed on **every member's** list and no director could touch it again. | `suite_safety`, 8 cases. Before: the delete refused with *"“prototype” is not a name this site can store"*. The demo half lifted and run (`logs/w01-1-mockrepro-1032.txt`): `2333fd1` mints `prototype`, the fix mints `prototype-2`. Mutation — remove the seeding — reddens those 8 and nothing else. |
| W01-2 | P1-1 | `c7176f8` | A director cannot set another director's password by uploading two columns. It also stops that upload destroying a reset code a super admin issued minutes earlier. | `suite_safety`, 10 cases. Before: `{ok:true, imported:1}`, the planted password signed the director in, and the super's code was dead. The `adminImportPeople` matrix axis re-driven (`logs/w01-2-matrix-1114.txt`): `director → director` moved `SET → LEFT`. Mutation — the old narrow condition — reddens exactly 3. |
| W01-3 | P1-2, §3 W0-7 | `df8cbd4` | Every spreadsheet the site hands you opens as words — including "Save one person", which is not demo code and was writing live formula cells from a member's own free text. | `p16` now finds quoters by **what they do**, not by one anchor: **7 quoter bodies at `2333fd1`, of which 2 carried the rule; 2 now, both agreeing.** The eighth export driven end to end. The four demo exports driven in the folded preview with a planted `=` title (`logs/w01-3-preview-1205.txt`, 12/0). Mutation — point the person download at the wrong quoter — named twice by `p16`. |
| W01-4 | P1-3 | `8caa2a3` | A roster you download and upload again keeps everybody's handle as they typed it. Wave 0's export escape was arriving back and being **stored**: `@katiebell` became `'@katiebell` on that member's own profile. | `suite_safety`, 21 cases incl. two round trips, events and resources. `p13` now builds its file through the real quoter — it could not see this before. Mutation — the strip made a pass-through, which is `2333fd1` exactly — reddens 7 suite cases, `p16` and `p13`. |
| W01-5 | P1-4 | `6da42ba` | A colour or size set on one of the three elements stuck since 7 August now saves. The click used to throw in the browser, silently, and revert at the next render. | `setStyle` lifted out of `editor.js` and run under its own `"use strict"` (`logs/w01-5-repro-1425.txt`): `TypeError: Cannot create property 'color' on string '[object Object]'`, `markDirty` never ran. 15/0 after. Two mutations, one per half, each reddening only its own. |
| W01-6 | §3 W0-2 | `15df517` | A directorate card can only send you where the site itself would. `//evil.com` painted as a live **same-tab** link — no `noopener`, no new tab, no sign you had left. | `p14`: 6 new cases. Before, `href="//evil.com"` verbatim. Mutation — restore the `/` clause, which is `2333fd1`'s line — reddens exactly those 6. |
| W01-7 | §3 W0-2, RIG-DEAD-2 | `cfe6869` | A check that crashes is reported as a failure. `p2_registry` had been dead for some time and tier 1 called it `ok` — including in the 28 August baseline this whole audit rests on. | Before: exit 1, dies at case 7, prints no `FAIL`. After: exit 0, **18 passed**, and `npm run check` lists it green for real. The acceptance's scratch crashing check run under `check.mjs`'s own **lifted** verdict line (`logs/w01-7-crashprobe-1556.txt`). Mutation — drop `r.ok &&` — reddens the case that names it. |
| W01-8 | §3 W0-8 | `d1a0a61` | The picture rule the site enforces and the policy it reports now agree. A picture on `www.badgersupports.org` — the form the public site uses — is accepted and stored today and would have stopped loading the day the header is enforced. | The walk now **records what it requested** and fails a count over a source nobody asked for. The rig requests `www.instagram.com` and `lh3.googleusercontent.com` and reports **0** (`logs/w01-8-final-1812.txt`). Mutation — remove `lh3` from `img-src` — moves the rig from **0 to 4**, naming the picture on four addresses. Still report-only; no enforcing header anywhere. |
| W01-9 | §3 W0-1 | `552052f` | Only a super admin decides who sits at the SPILL coordinator desk. Any director could put themselves there in one request — against the 24 August ruling. | `suite_safety`, 13 cases. Before: the director's own `spillRole` stored and `spillDesk` answered them `{ok:true}`. New matrix axis (`logs/w01-9-matrix-1930.txt`): director/areadir `SET → LEFT` on self and on others, desk `refused`; super unchanged. Mutation — the rule never blocks — reddens exactly 8. |
| W01-10 | record | `aeccb91` | `QUEUE.md`'s DBGIT-2 line names the commit that built it. The link/icon cases now send a **number** and assert the stored type, so the wrong fix they guard against no longer passes them. | Queue-integrity check accepts the edit. Two new isolating mutations for W0-6, below. |

**Parked: none.** All ten are committed.

**Both halves, everywhere.** `gates/parity.mjs` is clean at every commit. W01-6 and W01-7 are
single-half by nature (a browser renderer; the check runner) and say so.

---

## 2 · Decisions I made for you, and how to reverse each

**W01-3 · one client quoter became two, not one.** `csvFileCell` writes a cell a person will
open; `csvWireCell` writes one only this site reads. *Basis:* the same function was quoting the
"Save one person" **download** and the one-row file the add-a-person form **posts back to the
server**. Giving both the apostrophe would not have kept one out of a spreadsheet — it would have
put one into somebody's stored fun fact, and a director typing a phone number beginning `+` would
have had `'+1 608 555 0100` saved against them. `p16` holds the wire quoter to the backend's rule
*with the prefix removed*, so it is an assertion rather than an exemption, and asserts by name
which builder reaches which. *Reverse:* point `oneRowCsv` and `evWorkbookToCsv` at `csvFileCell`
and delete `csvWireCell` — but land W01-4's reader first or member data will carry apostrophes.

**W01-4 · the strip is at the readers, not in `parseCsv`.** *Basis:* a parser's job is to say
what bytes a file holds; this says what a value *means*. Putting it in `parseCsv` would have been
one edit instead of eight — and would have pre-empted the notice-wording importer, which is the
one door that holds the stored text beside the uploaded one and can therefore keep an apostrophe
somebody genuinely typed. That importer keeps its extra condition and calls the shared rule for
the rest. *Reverse:* move `csvUncell` into `parseCsv` and drop the call sites; you lose the
notice importer's refinement.

**W01-4 · `readCell` in the field registry deliberately does NOT strip**, and `p16` asserts it.
*Basis:* `readCell` serves two callers — the roster **import**, whose cells come from a file, and
`adminSavePerson`, whose values come from the edit-a-person **form**. An apostrophe a director
typed into a form box is theirs. The obvious place to put a reader rule is the reader, and that
would have been wrong here. *Reverse:* the assertion in `p16` §3c names it.

**W01-4 · the residual, stated.** A value someone genuinely typed as an apostrophe followed by a
formula character — `'=x`, meant that way — loses the apostrophe on a round trip. It buys back
every Instagram handle, every `- none -` majors cell and every `+`-leading phone number on the
roster. It does **not** accumulate: an apostrophe is not itself a formula character, so a second
export does not add a second one. *Reverse:* `csvUncell` in `netlify/lib/csv.mjs`.

**W01-7 · `p2_registry`'s temp copy rewrites its imports rather than copying files beside it.**
*Basis:* a list of files to copy is a list somebody has to maintain, and the failure when they do
not is this exact bug again. Rewriting every relative import to the real library needs no list and
resolves transitively. What the check still proves is unchanged: `fields.mjs` is the only file
edited. *Reverse:* the `rewired` line in `ops/p2_registry.mjs`.

**W01-8 · the walk both seeds and asserts.** *Basis:* the acceptance offered either. Seeding alone
leaves the same silent-zero failure if the seed later stops working, so the walk now records every
request by origin and reports a count over an unrequested source as not a measurement. The seed is
an announcement posted **through the site's own action**, so what the walk sees is what the site
would really render. *Reverse:* `THIRD_PARTY_EXPECTED` and the seed block in `csp-walk.mjs`
(untracked scaffolding — not part of the branch).

**W01-9 · ignore-and-report, not refuse.** *Basis:* the People pane posts a person's whole record
back on every save, so a director's ordinary save always carries `spillRole` at its stored value.
Refusing the request would break the pane for every director on every save to stop something the
reply can simply decline to do. An **unchanged** value is not an attempt and is not reported; only
a value that would really move is dropped and named in `ignored`. Asserted both ways.
*Reverse:* `coreTonedBlocked` in `netlify/actions/people.mjs` — return a refusal instead of a skip.

**W01-9 · the rule keys on `tone: "core"`, not on `spillRole`.** *Basis:* `tone` is how the
registry says what kind of value a field holds, and the second core-toned field added next July
would otherwise arrive with this hole already in it. *Reverse:* the same predicate.

---

## 3 · The record Wave 0's report promised

### (a) The key-write sites Wave 0 left alone

Wave 0's report says "the other sixteen were left alone and are listed in the commit's
reasoning". They are not listed there; the review re-derived them and named **thirteen**. I have
verified all thirteen against the tree as it stands. **I cannot account for the other three and
am not going to invent them:** Wave 0's arithmetic was 24 read − 8 guarded = 16, and no record
anywhere names more than thirteen. Either the count of 24 or the count of 8 is off by three.

| # | site | why it is safe |
|---|---|---|
| 1 | `people.mjs` `adminMarkYearSetup` — `done[id]` | `SHEET_IDS.has(id)` refuses anything not one of the six area sheets, before the write. |
| 2 | `content.mjs` `savePrefObject` — `prefs[key]` | A two-name allow-list, `["homeLayout","homeResources"]`, refused by name. |
| 3 | `content.mjs` `adminSaveQuiz` — `store[key]` | `/^[a-z0-9-]+:[a-z0-9-]+$/`. None of the three refused names contains a colon. |
| 4 | `content.mjs` `adminSaveArea` — `areas[areaId]` | The **router** refuses first: `api.mjs` rejects any `tier: "area"` action whose `body.area` is not in `AREA_IDS`, before dispatch. |
| 5–6 | `content.mjs` `setLeafValue` — `doc[field]`, `entry[field]` | Reached only after `leafKeys.has(key)`, an allow-list derived from the document being edited. |
| 7–9 | `events.mjs` — `e[c]`, `w[c]`, `out[c]` | `for (const c of known)`, where `known` comes from `matchColumns()` — the intersection of the file's header with the code's own column list. `c` is always a name from the code. |
| 10 | `content.mjs` `csvToResources` — `it[c]` | Same shape: `c = canon(h)` from `RES_COLS`. |
| 11 | `content.mjs` `adminSetLinkVisibility` — the `hidden` map | Stronger than the review's "boolean": every incoming id is checked against the stored registry and an unknown one **refuses the whole save**; the loop then iterates the stored entries, reading the body map rather than writing it. |
| 12 | `progress.mjs` `notesFor` — `out[joinKey(r)]` | Not body-keyed at all. `r` is a database row; the key is `module_id:item_id` read back out of Postgres. |
| 13 | `api.mjs` — `ROUTES[action]` | `Object.prototype.hasOwnProperty.call(ROUTES, …)` before dispatch. |

### (b) The Mock's reset code has no clock-based expiry

The demo half stores a reset code and never ages it out. Wave 0's `012_reset_expiry` and
`RESET_CODE_TTL_HOURS` are server-side only. This is by design — the Mock has no clock and no
migration — and it means the demo will accept a code the live site would refuse. Wave 0's commit
body says the Mock has the expiry; it does not.

### (c) The three mutation runs, re-done — and two of them do not say what Wave 0 said

**W0-4, mutation 1 (the target rule) — holds.** `logs/w01-record-w0-4-mutation-target.txt`:
returning the rule to super-only reddens 4 named cases and nothing else.

**W0-4, mutation 2 (the expiry) — DOES NOT BITE.**
`logs/w01-record-w0-4-mutation-expiry.txt`: `RESET_CODE_TTL_HOURS` widened from 12 hours to ten
years, and `p15_resetexpiry` stays **10 passed, 0 failed**. `p15` writes its own rows at
`hoursFromNow(±1)` and asks `verifyPassword` about those; it never calls `resetCodeExpiry()`, the
function that reads the constant, and never reads the `INTERVAL` in the migration. Its only
assertion about the constant is that it is a positive number. So Wave 0's *"two mutations, each
failing only its own names"* is true of one of them. This is exactly what `REVIEW.md` §3 W0-4
predicted, and the comments in `auth.mjs` and `012/migration.sql` that name `p15` as the thing
that would fail are still wrong. **Not fixed here** — see §4.

**W0-6 — two mutations now, each isolating one clause.** Wave 0's mutation log was byte-identical
to its repro log, so whatever was mutated was equivalent to reverting the fix.
- `logs/w01-record-w0-6-mutation-a.txt` — drop `group === "styles"`: reddens **1** case, the new
  "an object sent as a link is still stored as text".
- `logs/w01-record-w0-6-mutation-b.txt` — measure the ceiling on `String(s)` again: reddens **2**,
  both about the oversized style.

**W0-7 — the true count is six, not seven.** `logs/w01-record-w0-7-mutation.txt`: dropping `=`
from the formula list reddens **six** named cases, listed in the log. Wave 0's report says seven;
the review predicted six.

### (d) The link/icon cases now send a number

They sent strings, so the wrong fix they guard against — dropping `String()` from all three
buckets rather than from `styles` alone — passed them. They now send `42` and `7` and assert
`typeof === "string"`, plus an object under `links`, which is the case that isolates the
`group === "styles"` clause. In `aeccb91`.

---

## 4 · Seen, not touched

**New, found by this wave:**

- **`ops/p15_resetexpiry.mjs` does not test the reset window.** Suggested id **RIG-DEAD-3**. See
  §3(c). The remedy the review named still applies: either make `p15` derive its timestamps from
  `resetCodeExpiry()` and read the migration's `INTERVAL`, or reword the two comments that claim
  it does. Outside this wave's ten items; reproduce with the log named above.
- **Wave 0's "sixteen left-alone sites" cannot be reconciled to thirteen.** See §3(a).
- **The folded preview never loads an `lh3` picture**, so the preview's CSP count says nothing
  about `img-src`'s third-party sources. The walk now prints this rather than hiding it. The rig
  covers it.
- **The Instagram embed pulls `scontent-*.cdninstagram.com` and `static.cdninstagram.com`**, which
  the policy does not name. They are loaded *inside* the iframe, so they answer to the frame's own
  context and not to ours — no violation was reported for them on either surface. Worth knowing
  before anyone tightens `frame-src`.

**Deferred, from the review, with its ids — all of `REVIEW.md` §4:** a leading LF is quoted but
not prefixed · no `report-to`, so an enforcing step has no data source · the walk signs in as a
super, not a director · only Chromium is walked · `script-src-attr 'unsafe-inline'` stays · the
browser forgets a remembered device on a refusal while the server keeps it · a director resetting
**their own** password is told it is "another director's" · `bareMap` still has no callers · the
Mock's `mergeNoticeDoc` twin did not get the guard its server twin got (inert) · `gates/parity.mjs`
proves the Mock's super refusals by text presence.

**Deferred, decided before this run:** SEC-004 (`BOOTSTRAP_SECRET` — yours, on Netlify) ·
DBGIT-1 (Wave 2) · Waves 1–6.

---

## 5 · Nothing outside the wave changed — measured

```
git log --oneline 2333fd1..HEAD      10 commits, one per item (listed in §1)
git status --porcelain               ?? docs/audit/     (this report folder, untracked, never staged)
                                     ?? node_modules    (the launcher's symlink)
git diff --stat 2333fd1 HEAD         17 files, 1426 insertions, 195 deletions
```

Seventeen files: six under `netlify/`, `netlify.toml`, six under `ops/`, `repo/assets/js/app.js`,
`repo/assets/js/editor.js`, `QUEUE.md` (the one line W01-10 asks for) and `MAP.md`, which is
generated and was regenerated whenever it moved. Nothing outside `netlify/`, `repo/`, `ops/`,
`netlify.toml`, `QUEUE.md` and `MAP.md` was touched. Wave 0's nine commits were not amended,
rebased or reverted.

**Nothing was pushed.** The launcher disabled the push address before this session started. I did
not test the fence myself and `git remote -v` is denied by the allowlist — it is recorded under
"could not run" in `00-progress-w01.md` rather than worked around.

**The real package's checkout was never opened.** All work was in the worktree at
`~/bsi-wave0/2026-08-28/tree`; the package folder stayed on `loading-states-20260819`.

**No live site, no live database, no real member data.** Every account in every test is fictional
and lives only in a throwaway in-memory database that is gone when the process ends.

---

## 6 · What you do

1. Read the ten commit messages — each says what a member or a director now gets.
2. Push the branch as a free preview, then look at five things on it: a training called
   "Prototype" can be deleted; a director's roster upload cannot set another director's password;
   the "Save one person" download opens with an apostrophe on a formula cell; a roster exported
   and re-uploaded keeps an Instagram handle as typed; a colour can be set on the Home hero.
3. Check that a director cannot make themselves the SPILL Response Coordinator — the People pane
   should save normally and simply not move that one field.
4. Publish, then bring today's branch level.
5. Check the Netlify environment for `BOOTSTRAP_SECRET` and delete it if it is still set — that is
   SEC-004, yours, and it was deliberately not built here.

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 2333fd1..wave0-20260828            # this run's commits, newest first
git log --oneline 983b927..wave0-20260828            # the whole branch — Wave 0 and Wave 0.1
git diff --stat 983b927 wave0-20260828               # every file the branch touches
git push origin wave0-20260828                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only wave0-20260828                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-wave0/2026-08-28/tree"                   # when you are done with the copy
```

Paths that trigger a paid build when this lands on `main`: `repo`, `netlify`, `netlify.toml`,
`ops`. `QUEUE.md` and `MAP.md` do not.

---

## 7 · Did this run pay for something a skill or `CLAUDE.md` should hold?

Yes, one thing: **a mutation test is only evidence if you watch it go red — and the run that
proves it must be saved beside the claim.** Wave 0 reported two mutations for W0-4; one of them
does not fail anything, and nobody could tell because no log was kept. Its W0-6 mutation log was
byte-identical to its repro log, which means the "mutation" was reverting the fix. `CLAUDE.md`
already says a check's result is its stdout and never its exit code; the missing sentence is the
same idea one step further — *a mutation that reddens nothing has disproved the check, not the
code, and the file that shows it is part of the deliverable.*
