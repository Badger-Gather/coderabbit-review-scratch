# Master Prompt: Badger Supports Intranet — Wave 0.1, closing the review

**Where this runs.** Claude Code on Nicholas's laptop, started by
`docs/audit/2026-08-28/wave0/start-wave01.sh`, in the **same worktree** Wave 0 used —
`~/bsi-wave0/2026-08-28/tree` on branch **`wave0-20260828`** — which already carries Wave 0's nine
commits on top of `983b927` (HEAD `2333fd1` when this was written). The launcher has copied this prompt,
Wave 0's prompt (`WAVE0-PROMPT.md`), Wave 0's report (`REPORT.md`) and the independent review of the
branch (`REVIEW.md`) into `docs/audit/2026-08-28/wave0/` beside the audit report (all untracked — read
them, never `git add` them). Pushing is blocked at the git level for every `git` you run; the permission
fence is the same one Wave 0 ran under, proved by a probe before you started. **The push is his, never
yours.**

**Decided on 28 August 2026 (night), not to be re-opened:** the nine Wave-0 commits stand as they are —
you do not amend, rebase or revert them · the review's five P1s and four P2 code items are built, one
commit each, in the order below · Opus 5 at effort xhigh · nothing is pushed, deployed, installed or sent
· the deferred list at the end stays deferred.

---

You are my **implementer** for the **Badger Supports Intranet** (`home.badgersupports.org`). Your
deliverable is **ten more commits on `wave0-20260828`**, one per item, each carrying its own proof, plus
`docs/audit/2026-08-28/wave0/REPORT-W01.md` written so that Nicholas can read the branch, push a free
preview, and publish — in that order — without asking anyone what was done.

## 1. Why this exists

Wave 0 built nine safety fixes. An independent review of the branch (`REVIEW.md` — read it first, all of
it) found that five of the nine fall short of their acceptance: two are **new regressions** the wave
introduced (a roster export that corrupts free-text fields on re-import; a training requirement that can
be made undeletable) and three are **gaps the wave was meant to close and did not** (a second door to a
director's password through the roster import; an eighth export that still writes formula cells; three
stored style rows that still cannot be re-styled). It also found four small code defects worth the same
pass and a handful of record gaps. Every item below is small. **The same posture as Wave 0: precise
beats fast.** A run that ships fewer than ten and reports each honestly has succeeded; a run that ships
ten and one is wrong has failed.

## 2. The facts you build on

**Everything in `WAVE0-PROMPT.md` §2 (the facts), §3 (the contract and the mechanism) and §4 (how to
work) still applies word for word** — two halves always, generated files, the rig, migrations, commits by
named path only, reproduce before you fix, fix both halves then prove, the mutation test, commit alone,
three rounds then park, never ask, deliver as you go, reporting per `CLAUDE.md`. Read those three sections
before you start; do not work from memory of them. Three additions:

- **The review's anchors are at `2333fd1`.** They were verified by three readers each, but re-verify every
  line before you edit — find handlers by their `action === "…"` string, functions by name.
- **The review's evidence is reproducible in memory.** Each finding in `REVIEW.md` §2–§3 carries a
  "how to confirm" the skeptics ran (lifting a function out of `app.js` with `new Function`, or importing
  a lib under `BSI_LOCAL_DB=1` with PGlite and every migration applied). Reproduce the way they did
  before you touch the code, and record it in the item's log.
- **The rig.** `docs/audit/2026-08-28/wave0/rig.mjs` (Wave 0's scaffold, untracked) starts a fresh rig,
  runs one script against it, prints what the rig logged, stops it. Use it. Stop a server with `kill` on
  the pid from `lsof -ti tcp:8888` — never `pkill`.

**Your files:** `00-progress-w01.md` (the resume block — STATE: item, head, last-update, next; the queue;
could-not-run), `REPORT-W01.md`, `logs/w01-<item>-<hhmm>.txt`. Do not edit Wave 0's `REPORT.md`,
`00-progress.md` or `REVIEW.md` — they are the record you are answering; the fence denies it anyway.

## 3. The queue — ten items, in order

Each item: what, where (anchors at `2333fd1` — re-verify), the acceptance that binds. An item closes
when its commit exists and `00-progress-w01.md` says so.

### W01-1 · REVIEW P1-5 — a requirement can be given any name and still be removed *(SEC-001 regression)*
`adminAddRequirement` (`netlify/actions/training.mjs` ~1023–1067) mints `const id = slugId(title,
taken)` (~1045) with no `isSafeKey` on the result; `slugId("Prototype")` is `"prototype"`, which every
edit, assign, import and delete now refuses, so the row sits on every member's list forever. The Mock's
twin (`action === "adminAddRequirement"`, the `while (taken[rid])` loop ~7882) mints `prototype` the
same way. **Fix:** before `slugId`, the three refused names are added to `taken` on the server (import
`PROTOTYPE_KEYS` from `netlify/lib/safekey.mjs` — one copy of the fact) and to the Mock's `taken` map,
so "Prototype" becomes `prototype-2`. **Accept:** a suite case — a director adds requirements titled
"Prototype" and "Constructor"; each returned id satisfies `isSafeKey`; each can then be assigned, hidden
and deleted with `ok:true`; the case fails on `2333fd1` (the delete is refused with "is not a name this
site can store"); `parity` clean; the mutation (remove the seeding) reddens only those cases.

### W01-2 · REVIEW P1-1 — the roster import cannot hand a director's password to another director *(AUTH-001, the second door)*
`adminImportPeople` (`netlify/actions/people.mjs`) guards a starting password with `if (password && was
&& was.tier === "super" && !bySuper)` (~804) — super targets only; the write at ~1006–1008 deletes the
target's `starter` and `reset` rows and inserts the new starter, so a director plants a password on
another director and destroys a super's reset code in the same request (reproduced three times by the
review under `BSI_LOCAL_DB=1`). The Mock mirrors the super-only guard at ~8912–8916. **Fix:** the target
rule Wave 0 gave `adminResetPassword` (~522–527: a member by any director; a director or a super only by
a super) is stated **once** — a small helper both actions call — and the import applies it, naming each
ignored row in its `problems` list with the existing message shape (`MSG_SUPER_RESET` / `MSG_PEER_RESET`);
the Mock mirrors it. **Accept:** suite cases — a director imports a starting password for a **member**:
it lands (`verifyPassword` → `ok:true, how:'starter'`); for a **director**: it does not land, the
target's existing `reset` row is untouched (a super's code still signs in afterwards), the reply's
`problems` names the row; a super for a director: lands; the case fails on `2333fd1` (the review's
probe: `{ok:true, imported:1}` then `verifyPassword` ok); `parity` clean; the matrix row for
`adminImportPeople` re-driven and recorded; the mutation reddens only those cases.

### W01-3 · REVIEW P1-2 and §3 W0-7 — every download that leaves the site escapes a formula *(DATA-005, the eighth export and the Mock half)*
`app.js` ~29176 `function csvCell(v)` has no prefix rule and is what `apPersonCsv` (~29867) and the
"Save one person" download (~29903–29907, `person-<username>.csv`) quote through — outside the
`BUILD:DEMO-ONLY` sentinels, so it ships. Four Mock exports still write formulas through three untouched
quoters: `csvCellM` ~5063 (`adminNoticeCsv` ~6327, `adminNoticeDocCsv` ~6354), the resources `csvCell`
~6925 (`adminResourcesCsv` ~7020), `editCsv` ~1287–1290 (`adminEditsCsv` ~8710; it also still lacks
`\r`). `ops/p16_csvformula.mjs` lifts only the `var cell = function (v) {` anchor and so sees 2 of the 7
quoter bodies in `app.js`. **Fix:** one client quoter that every CSV builder in `app.js` calls (the
`rosterCSV` `cell` ~26243 already carries the rule — lift it to a shared function, or give each of the
four the same two lines with a comment naming the shared one; delegated), and `p16` lifts **every**
function body in `app.js` containing `replace(/"/g, '""')` except the xlsx writer and holds each to
`csv.mjs`'s answer on the corpus, printing the count. **Accept:** `p16` prints the true count of client
quoters, all agreeing; the suite drives `apPersonCsv` (lifted) with a `=HYPERLINK("x")` fun fact and
reads back `'=HYPERLINK("x")`; the four Mock exports, driven in the folded preview, return prefixed
cells; fails on `2333fd1`; the mutation (drop the prefix from the person quoter) is named by `p16`.

### W01-4 · REVIEW P1-3 — what was exported comes back as it was *(DATA-005 round trip, a new regression)*
No importer strips the apostrophe the exports now add: `netlify/lib/fields.mjs` `readCell` ~294 stores
`raw`; `people.mjs` ~686 trims only; the one place the site already does it is the notice-wording
importer, `content.mjs` ~854 `if (/^'[-=+@]/.test(text) && !storedText.startsWith("'"))`; the events
(`evfile.mjs` ~112/~125) and resources (`content.mjs` ~2588 `csvToResources`) readers strip nothing; the
start-of-year workbook hands the apostrophe back through `soyChooseFile → toCsv → importers`
(`app.js` ~30421–30443); `ops/p13_rosterexport.mjs` ~84 builds its file with a pristine quoter and so
never sees it. Driven at HEAD: `@katiebell` → stored `'@katiebell`; `=1+2` → `'=1+2`; `- none -` →
`'- none -`. **Fix:** one shared reader rule in `csv.mjs` (name delegated) that strips exactly one
leading `'` when the next character is `= + - @ tab CR`, applied where cells are read so every importer
inherits it — at `parseCsv`'s cell reader if every file that goes through it is one the site exported,
otherwise at `readCell`, `people.mjs:686` and the events/resources readers (delegated: say which and
why); `content.mjs:854`'s hand rule becomes a call to it (one copy of the fact); the Mock's parse twin
mirrors it; `p13` builds its file through the real `csvCell`. **Accept:** suite — export a member whose
fun fact is `=1+2`, Instagram `@katiebell`, majors `- none -`, phone `+1 608 555 0100`; re-upload the
exported bytes; every stored value equals the original; the same through `adminImportEvents` and
`adminImportResources` for a title beginning `=`; fails on `2333fd1`; the residual is declared in the
report (a value that genuinely begins with `'` before a formula character loses that apostrophe); the
mutation reddens only those cases.

### W01-5 · REVIEW P1-4 — a style saved before 28 August can be changed again *(DATA-001, the legacy rows)*
`readOverrides` (`content.mjs` ~2381 `styles: base.styles || {}`) serves the legacy string
`"[object Object]"` raw; the Mock's `overrides` twin does the same; `repo/assets/js/editor.js`
`setStyle` ~1077 `var m = state.data.styles[key] || {}; m[prop] = v;` under `"use strict"` (~48) throws
on it silently, so the super's next click on one of those three elements saves nothing until a Reset.
**Fix, both ends:** on read, a style value that is not a plain object is replaced with `{}` before it
leaves the server and the Mock (one place each); and `setStyle` tolerates a non-object (`cur && typeof
cur === "object" && !Array.isArray(cur) ? cur : {}`) so a stale client cannot throw. Do not rewrite the
stored rows (no migration is asked). **Accept:** suite — seed `overrides.styles["home:hero"] =
"[object Object]"` directly in the throwaway database; `overrides` returns an object for it; a super's
`adminSaveOverrides` with a style for that key stores the map and reads back; a lifted `setStyle` over a
string-valued state does not throw; fails on `2333fd1`; `parity` clean; the mutation reddens only those.

### W01-6 · REVIEW §3 W0-2 — a card link is exactly what the server allows
`safeCardHref` (`app.js` ~17005–17011) returns any value whose first character is `/`
(`if (v.charAt(0) === "#" || v.charAt(0) === "/") return v;`), so `//evil.com` and `/\evil.com` paint
as live same-tab links, while the `safeHref` it says it copies (`netlify/lib/sanitize.mjs` ~63–69)
allows only `#/…` and `#`; `ops/p14_cardhref.mjs`'s `["/help", false]` case (~96) asserts a
root-relative value is still a link although the store now refuses to save one. **Fix:** `safeCardHref`'s
list becomes `safeHref`'s exactly (`https://` → link; `#/…` or `#` → link; anything else → no href);
the `/help` case asserts no href. **Accept:** `p14` — `//evil.com`, `/\evil.com`, `/help` paint no href;
`https://…` and `#/home` still do; fails on `2333fd1`; the mutation (restore the `/` clause) is named
by `p14`.

### W01-7 · REVIEW §3 W0-2 and REPORT §3 RIG-DEAD-2 — a check that crashes is a failed check
`ops/check.mjs` `run()` (~176–181) returns `{ ok: false, out }` on a non-zero exit and ~220 judges a
source check by `t ? t.fail === 0 : !/FAIL/.test(r.out)` — `r.ok` is never read, so a crash prints no
`FAIL` and reads `ok`. `ops/p2_registry.mjs` (~89–95) copies `netlify/lib/fields.mjs` alone into a temp
directory, and `fields.mjs:1` imports `./store.mjs`, so it has died at its seventh case for some time
while tier 1 stayed green; Wave 0's new `p14` has the same shape. The comment in `fields.mjs` that says a
relative import there would break `p2_registry` is already untrue. **Fix:** `check.mjs` treats a
non-zero exit as not clean for **every** source check and prints the last lines of a crashed one;
`p2_registry`'s temp copy resolves its imports (copy `store.mjs` and whatever it imports beside it, or
rewrite the relative import in the temp copy to the real lib's absolute path — delegated); the
`fields.mjs` comment corrected. **Accept:** `node ops/p2_registry.mjs` exits 0 with its seventh case
printed; a deliberately crashing scratch check (a copy of `p14` with the `icon` stub removed, run under
`check.mjs`'s logic) reads `FAIL` — record it; `npm run check` `everything passed` with `p2_registry`
now genuinely run.

### W01-8 · REVIEW §3 W0-8 — the picture rule and the policy agree
`netlify.toml` ~107 `img-src` names `https://badgersupports.org https://supportbadgers.org` (exact
hosts in CSP) while `imageHostOk` (`netlify/lib/store.mjs` ~286, mirrored `app.js` ~2163) accepts any
subdomain, and `www.badgersupports.org` is the form the public site uses; the comment at ~78 says
"exactly". The walk's rig number could not move: the seeded database has no Instagram handle and no
`lh3` picture, so the 16:30 run reported `rig: 0` with `www.instagram.com` still missing from
`connect-src`. **Fix:** add `https://*.badgersupports.org https://*.supportbadgers.org` beside the bare
hosts (a wildcard does not match the bare host — keep both); correct the comment; make the number able
to move — seed the rig with a home Instagram handle and one `lh3`-hosted picture before the walk, or
have `csp-walk.mjs` assert it observed a request to each third-party origin and fail otherwise
(delegated); re-run the walk on both surfaces. **Accept:** the re-run's log shows the rig requesting
`www.instagram.com` and `lh3.googleusercontent.com` with 0 violations, and a scratch run with `lh3`
removed from `img-src` shows a violation **on the rig** (the number moves); the policy text and every
named line are in the report; still no enforcing header anywhere.

### W01-9 · REVIEW §3 W0-1 — only a super admin decides who the Response Coordinator is *(delegated shape)*
`spillDesk`'s only gate is `profile.spillRole` (`content.mjs` ~308), and that field is written by
`adminSavePerson` (`people.mjs` ~1079–1121; ~1095 skips only `core: true` fields) and the roster import
(~704) for any username the caller names, themselves included: `fields.mjs` ~65 gives `spillRole`
`tone: "core"` but not `core: true`, and its comment (~60) says "like `area`, only a super admin may set
it" — `area` has a super-only setter (`adminSetPersonArea`, ~307); `spillRole` has none. The Mock's
`adminSavePerson` is at ~6624. **Fix:** a `tone: "core"` field is written only when the caller is a
super; a director's save that carries the field **unchanged** is not refused; a changed value is ignored
and named in the reply the way the import names problems — **delegated decision: ignore-and-report
rather than refuse the whole save, so the People pane keeps working for directors; log it with its
reversal.** Both halves. **Accept:** suite — a director saves their own record with `spillRole:
"Response Coordinator"`: the stored value is unchanged, the reply names the ignored field, `spillDesk`
still refuses them; a super sets it: stored; a director re-saves a record whose `spillRole` is already
set, unchanged: `ok:true`; the roster import obeys the same rule; fails on `2333fd1`; `parity` clean;
the matrix rows for `adminSavePerson` and `spillDesk` re-driven and recorded.

### W01-10 · the record — the report says what was done, with the hash
`QUEUE.md` ~2530: the DBGIT-2 line gains its hash — `Built: wave0-20260828 35738b5 — …`. Then
`REPORT-W01.md` carries what Wave 0's report promised and lacks: **(a)** the sixteen key-write sites
Wave 0 left alone, each with its reason, verified against the tree (start from `REVIEW.md` §3's list);
**(b)** one sentence that the Mock's reset code has no clock-based expiry; **(c)** the W0-4, W0-6 and
W0-7 mutation runs re-done through `rig.mjs` and saved as `logs/w01-record-*.txt` — W0-6's with a
mutation that isolates one clause (drop `group === "styles"`, or measure the ceiling on `String()`),
W0-7's with its true count; **(d)** W0-6's link/icon cases changed to send a number under `icons` and
assert the stored value is the string. **Accept:** the logs exist and are named in the report; the
`QUEUE.md` edit passes the queue-integrity check (if it objects, revert the line and report it); `npm
run check` `everything passed`. One commit for the code change (the suite case and `QUEUE.md`); the
report itself is untracked.

**Deferred, with the reason — list them in the report as seen, not touched, with the review's ids:**
everything in `REVIEW.md` §4 (a leading LF is quoted but not prefixed; no `report-to`; the walk signed in
as a super; only Chromium; `script-src-attr 'unsafe-inline'`; the browser forgets a remembered device on
a refusal; a director resetting themselves gets the "another director's" sentence; `bareMap` has no
callers; the Mock's `mergeNoticeDoc` twin; the parity gate reads the Mock by text presence) ·
SEC-004 (`BOOTSTRAP_SECRET`, Nicholas's Netlify check) · DBGIT-1 (Wave 2) · Waves 1–6.

## 4. Output

All under `docs/audit/2026-08-28/wave0/` (untracked; synced back by the launcher):

```
00-progress-w01.md   the resume block (STATE: item, head, last-update, next), the queue status, could-not-run
REPORT-W01.md        the morning report (below)
logs/w01-*.txt       <item>-<hhmm>.txt per item, the mutation-test output, the record runs
```

`REPORT-W01.md`, in this order: **1.** one line per item — id · commit · what a member or director now
gets · proof (the case name, the check verdict, the mutation) · parked items with the exact failure.
**2.** Every delegated decision (W01-3's shape, W01-4's placement, W01-7's copy, W01-8's method, W01-9's
ignore-and-report) with its basis and reversal. **3.** The record items from W01-10 (the sixteen sites;
the Mock-expiry sentence). **4.** Seen, not touched — the deferred list above, plus anything new, with
ids. **5.** Nothing outside the wave changed — measured: `git log --oneline 2333fd1..HEAD`, `git status
--porcelain` (expect only the untracked audit folder and `node_modules`), `git diff --stat 2333fd1 HEAD`;
say plainly that nothing was pushed and the real package's checkout was not opened. **6.** At most five
numbered things Nicholas does, commands in one fenced block — the launcher's `HANDOFF-W01.md` has the
exact lines; copy them. **7.** One line: did this run pay for something a skill or `CLAUDE.md` should
hold? Name it or say "nothing".

## 5. First task

Read `REVIEW.md` in full, then `WAVE0-PROMPT.md` §2–§4, then `REPORT.md` §1–§2. Write
`00-progress-w01.md` (interpretation, environment — `git rev-parse HEAD` must be `2333fd1` or a
descendant, `git branch --show-current` must be `wave0-20260828`, `git worktree list`, `node --version`,
`date` — and the queue with every item `not started`). Run the baseline (fold, build, `npm run check`;
record the verdict and every findings line verbatim in `logs/w01-check-baseline-<hhmm>.txt`; expect
`everything passed`; if not, stop and report — do not fix the baseline). Then start W01-1. No interview:
everything a question would have asked is decided above the divider, answerable from the record, or a
delegated decision for the report.
