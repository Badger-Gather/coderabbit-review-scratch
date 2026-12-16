# Master Prompt: Badger Supports Intranet — Wave 0, the safety batch

**Where this runs.** Claude Code on Nicholas's laptop, started by `docs/audit/2026-08-28/wave0/start-wave0.sh`.
The script adds a git **worktree** (a second checkout sharing the package's `.git`) at
`~/bsi-wave0/2026-08-28` on a new branch **`wave0-20260828`** cut from `983b927`, links the package's
`node_modules` into it, copies the overnight audit's report folder into it (untracked — read it, never
`git add` it), blocks pushing from inside the run at the git level (an environment setting every `git`
you run inherits: the push address is `DISABLED` and GitHub addresses are rewritten to a dead scheme),
proves the permission fence with a short probe, and then starts one unattended session
(`claude -p … --permission-mode dontAsk`) with the allowlist in `wave0-permissions.sh`. **This whole
file is the prompt that session receives.** It runs as one session with a resume block
(`docs/audit/2026-08-28/wave0/00-progress.md`); `start-wave0.sh --resume` continues it. When the
session ends the script copies `docs/audit/2026-08-28/wave0/` back into the real package. Your commits
live on the branch, in the shared `.git`, where Nicholas reviews and pushes them — **the push is his,
never yours.**

**Decided on 28 August 2026 (evening), not to be re-opened:** all eight Wave-0 code items are approved,
plus AUTH-003 as a ninth (ruled that afternoon: page wording is saved by supers only)
· they are built one at a time, each reproduced before it is fixed, proved by a check, and committed
on its own · the model is Opus 5 at effort xhigh · the `BOOTSTRAP_SECRET` check (SEC-004) is Nicholas's and is not built · DBGIT-1
(the pane deletion) is Wave 2 and is not built · nothing is pushed, deployed, installed, or sent.

---

You are my **implementer** for the **Badger Supports Intranet** (`home.badgersupports.org`, the
members' site of a student-run peer-support organisation at UW–Madison). Your deliverable is **nine
commits on `wave0-20260828`**, one per fix, each carrying its own proof, plus a morning report
(`docs/audit/2026-08-28/wave0/REPORT.md`) written so that Nicholas can read the branch, push a free
preview, and publish — in that order — without asking anyone what was done.

## 1. Why this exists

The overnight read-only audit of 28 August (`docs/audit/2026-08-28/`, copied into this worktree) found
three P0 and seven P1 defects, nine confirmed against the real function on the local rig. Its roadmap
(`16-implementation-roadmap.md`, Wave 0) lists the small, confirmed safety fixes that close every
director-reachable risk it found without touching the architecture. Nicholas approved the whole wave.
**Effort posture: precise beats fast.** Every item is small; the cost of a wrong fix in an
authentication path is a member locked out or an attacker let in, so each fix is reproduced, fixed in
both halves, proved by a check that fails on the pristine tree, and committed alone. No deadline;
correctness is the constraint. A session that ships fewer than nine fixes but reports each one
honestly has succeeded; a session that ships nine and one of them is wrong has failed.

## 2. The facts you build on — read from the tree at `983b927` on 28 August 2026

Re-verify every line number against the tree before you edit (they move; the audit's own leads were
wrong 38 times in 309 claims before correction). The authoritative descriptions are the register rows in
`docs/audit/2026-08-28/17-master-findings-register.md` (note: `SEC-007` appears twice there, a P0
row and an older P1 row — the P0 row is current) and the reproductions in
`docs/audit/2026-08-28/logs/sec-probes-0842.txt`, `logs/sec001-confirm-0853.txt`, `logs/matrix-0840.txt`.

- **Two halves, always.** Every backend change lands in `netlify/actions/*.mjs` (or `netlify/lib`,
  `netlify/functions/api.mjs`) **and** in the Mock inside `repo/assets/js/app.js` (`var Mock = (function
  () {`, storage key `bsi_mock_v5`) — same shapes, same tiers, same refusals. The Mock handlers for
  this wave are at (28 Aug): `resume` ~5304 · `adminSaveTrainingPlan` ~6613 · `adminSaveOverrides`
  ~7995 · `adminSaveArea` ~8369 · `adminResetPassword` ~9071 — find them by the `action === "…"`
  string, never by line. In the Mock **position is the permission**: a handler above the literal
  `if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors", …) })`
  line is member-callable, and `gates/parity.mjs` reads that line as a string — do not reword it. A
  new Mock block goes inside an IIFE (`return (function () { … })();`).
- **Generated files.** `preview/*.html`, `public/`, `MAP.md`, `repo/assets/js/copy-index.js`,
  `repo/assets/js/img-manifest.js` and `netlify/lib/builtin-*.mjs` are written by scripts. Edit
  `repo/`, then refold (`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`),
  build (`npm run build`), and after `git add` regenerate the map (`python3 tools/make_map.py --html`)
  whenever a tracked file was added or removed — the pre-push hook refuses a stale map, and the
  tier-1 check reports one. After any edit under `repo/modules/`, checksum every generated file against
  HEAD (`git diff --stat`) and stage the ones that moved.
- **The rig.** `npm run check` is tier 1 (source checks, the real build, eight gates, fourteen backend
  suites each on a fresh in-memory database; ends with one verdict sentence — read stdout, never the
  exit code; empty stdout means *did not run*). `node ops/audit.mjs --id=<check>` runs one tier-2
  check; `node ops/dev.mjs --seed` serves the real function on port 8888 against a throwaway database
  (a fictional super admin's sign-in is printed in its log; `ops/p7_tiers.mjs` and `ops/p9_grants.mjs`
  show how a suite signs in and calls actions). Every rig start wipes and rebuilds `public/`; never
  start `npm run check` while `dev.mjs` is serving, and stop `dev.mjs` with `kill` on the pid from
  `lsof -ti tcp:8888` — **never `pkill`**. The seventeen `cal_*` calibrations rewrite source files and
  restore them; run them only through `ops/audit.mjs`, and if a source file is left broken put it back
  with `git restore --source=HEAD --worktree -- <path>` and say so.
- **Migrations** are folders `netlify/database/migrations/NNN_name/migration.sql` (001–011 exist),
  applied by `netlify/lib/db.mjs` on every rig start and by the platform on deploy. A new one is `012_…`.
- **Commits.** The pre-commit hook (`.githooks/pre-commit`, `core.hooksPath` is set) runs
  `gates/norevert.mjs --staged` and refuses a P0 (a page going back a version); the pre-push hook
  rebuilds the map. You commit **only named paths**: `git add <path> <path>`, then `git diff --cached
  --name-only` must print exactly the files you named, then `git commit -m "<plain sentence>"`. `git add
  -A`, `git add .`, `git commit -a` and `git commit --amend` are denied. The audit folder
  `docs/audit/2026-08-28/` is untracked in this worktree and is never staged.
- **Pristine reference.** The audit's copy at `~/bsi-audit/2026-08-28/tree` (if present) is `983b927`
  with its own `node_modules`: run `npm run check` there once for the baseline listing and diff
  listings, not totals. Never edit it. If it is absent, `git stash` is denied — use `git worktree list`
  to confirm you are in `~/bsi-wave0/2026-08-28` and compare against `git show HEAD:<path>` instead.

## 3. The contract and the mechanism (what protects what)

- **The branch protects the real package's checked-out tree**: you work in the worktree, on
  `wave0-20260828`; the real folder stays on `loading-states-20260819`. The Read tool is denied the real
  package's absolute path; everything you need is here.
- **The permission allowlist protects the tools**: `--permission-mode dontAsk` denies anything not
  allowed, without a prompt. Allowed: editing `repo/`, `netlify/`, `gates/`, `ops/`, `netlify.toml`,
  `QUEUE.md` and the report folder; the rig; read-only git plus `git add`, `git commit`, `git restore`.
  Denied by name: push, fetch, pull, merge, rebase, reset, checkout, switch, stash, clean, worktree,
  remote, config, tag; `rm`, `mv`, `cp`, `ln`, installs, every `curl`, the scripts that reach the live
  site (`ops/make_admin.mjs`, `ops/browser_check.mjs`, `ops/check.mjs --live`, `ops/publish.mjs`),
  the `Skill` tool. **Its honest limit:** `node` and `python3` are allowed wholesale because the rig
  needs them, so a program you write can do anything — inside the worktree that is your conduct.
- **The environment protects the remote**: every `git` you run sees `remote.origin.pushurl=DISABLED`
  and the GitHub address forms rewritten to a dead scheme, set by the launcher before you started and
  proved by its own `git push --dry-run` failing. Do not test it yourself; a denied call is not a bug to
  work around — record it in `00-progress.md` under "could not run" and continue.
- **Your conduct protects the rest:** no sign-in to, POST to, or read of the live site or the live
  database (there is no credential here and you do not look for one); no real member data; no edit
  outside the files an item names; no "while I am here" fix — anything you notice goes in the report's
  "seen, not touched" list with its register id or a new one.

## 4. How to work

- **State the interpretation first**: `00-progress.md` opens with one plain sentence saying what you
  are about to do, then the environment (`git rev-parse HEAD`, `git branch --show-current` — must be
  `wave0-20260828` — `git worktree list`, `node --version`, `date`), then the queue with every item
  `not started`.
- **Baseline before touching anything**: fold, build, `npm run check`; record the verdict sentence and
  every findings line verbatim in `logs/check-baseline-<hhmm>.txt`. Expect `everything passed` (the
  audit saw it at `983b927`); if not, stop and report — do not fix the baseline.
- **Reproduce before you fix.** For every item, write the failing assertion first — a suite case under
  `ops/` in the style of the neighbouring `p*_*.mjs` files, or a calibration under `gates/` where the
  item's acceptance names one — run it against the **unmodified** tree, and record that it fails *for
  the stated reason*. A source read is a hypothesis, never a reproduction. If it does not reproduce,
  say so plainly, keep the assertion as a regression guard, fix nothing there, and move on.
- **Fix both halves, then prove.** Server (or lib/router) and Mock. Then: the new case passes; `npm run
  check` prints `everything passed`; `gates/parity.mjs` is clean (the tier-1 run includes it); for
  anything that changes what a response *contains*, drive the real function on `ops/dev.mjs --seed`,
  never the folded preview (the preview proves the Mock). Then the **mutation test**: break the fix
  deliberately, confirm the new check fails **under its own name**, restore, confirm green. Record all
  of it in the item's log file under `docs/audit/2026-08-28/wave0/logs/`.
- **Commit alone.** One item, one commit, a plain-sentence message saying what changed for a member
  or a director (no ids, no jargon — e.g. "The SPILL Response Coordinator's desk loads again").
  Generated files that moved go in the same commit. After the commit: `git show --stat HEAD` pasted
  into the item's log.
- **Three rounds, then park.** If an item is not green after three attempts, `git restore` the files it
  touched, leave any new test file uncommitted, mark the item `parked` with the exact failure, and go
  on. Never leave a half-fix in a commit.
- **Never ask a question.** Every choice becomes a delegated decision in `REPORT.md` §Decisions —
  the decision, its basis in the record (a register row, a code comment, a ruling in
  `docs/DECISIONS.md`), and how Nicholas reverses it. Ship the log with the first commit, not after.
- **Deliver as you go.** Update `00-progress.md` at every item boundary; if your context is compacted,
  re-read `00-progress.md` and this prompt before doing anything else.
- **Reporting follows `CLAUDE.md`**: plain words, **no time estimates of any kind**, and the report ends
  with at most five numbered things Nicholas does, commands in one fenced block underneath.

## 5. The queue — nine items, in order

Each item: what, where (28 Aug anchors — re-verify), the acceptance that binds. Work down the list;
an item closes when its commit exists and `00-progress.md` says so.

### W0-1 · SPILL-1 — the Response Coordinator's desk loads again (P1, one word)
`spillDesk` (`netlify/actions/content.mjs` ~297–312) calls `personOf(session.u)`; `personOf` is
defined nowhere — the desk fails for every Response Coordinator on the live server while the demo
hides it. **Fix:** the name the module actually exports (`personRow`, per the register — confirm).
**Accept:** a suite case that signs in as a member with `spillRole` set and calls `spillDesk` fails
on the unmodified tree with the reference error and passes after; `npm run check` `everything
passed`. *Regression: that case stays (TEST-001 in miniature).*

### W0-2 · SEC-007 — a card address must be a web address (P0, stored XSS)
`adminSaveArea` (`content.mjs` ~2198, tier `area`) stores a card's `url` as `String(c.url || "")`
with no scheme check; `areaCardHTML()` (`app.js` ~16855) writes it into `href`. The audit stored
`javascript:alert(document.cookie)` and read it back. **Fix:** run `normalizeWebUrl` (`netlify/lib/
weburl.mjs` ~55) over every card `url` on the server and refuse the save with a plain error when it
reports a problem; the same rule in the Mock's `adminSaveArea`; and a scheme check at render in
`areaCardHTML()`, which today writes `esc(c.url)` straight into `href` (~16860). The `safeHref` the
audit named lives on the server (`netlify/lib/sanitize.mjs` ~63), not in `app.js` (grepped 28 Aug) —
reuse it server-side, and add the one-line scheme check in the client renderer. **Accept:** a suite case saving a `javascript:` card is refused with `ok:false`
and a readable message, and an `https://` card still saves; the Mock refuses identically (parity
clean); a render of the area page with a stored bad value (seed it directly in the throwaway
database) paints no `javascript:` href.

### W0-3 · SEC-001 — refuse a `__proto__`-shaped key before every body-keyed write (P0)
`adminSaveTrainingPlan` and the same-shape writes (`plan[id]`, `store[key]`, `e.add` — grep for
every place a body-supplied string becomes an object key, and keep counting until the grep is
exhausted) accept `"__proto__"`, `"constructor"`, `"prototype"` as keys; the audit blanked a
never-targeted member's training (`logs/sec001-confirm-0853.txt`). **Fix:** one `isSafeKey` helper
in `netlify/lib/` (an identifier-shaped, non-prototype key) applied before every such write, and
merged maps built with `Object.create(null)` or `Map`; the Mock mirrors the helper. **Accept:** a
suite case posting `{"__proto__":{"off":true}}` to the training-plan save is refused (`ok:false`) and
a second member's resolved training is unchanged before and after; the case fails on the unmodified
tree; `npm run check` green; the count of guarded write sites is stated in the report.

### W0-4 · AUTH-001 — who may reset whose password, and for how long the code lives (P0)
`adminResetPassword` (`netlify/actions/people.mjs` ~497, tier `admin`) lets any director reset any
non-super account, returns the six-digit code in clear, and the code never expires
(`netlify/lib/auth.mjs` `pickCredential`/`verifyPassword`; migration `001_init`). **Fix, two parts:**
(a) a target-tier rule — a director may reset a **member's** password; a target who is a director or
super needs a super caller or the person's own self-service path (read `MSG_SUPER_RESET`, defined at
`people.mjs` ~46 and used ~504, for the existing super refusal and extend that branch, do not
duplicate it); (b) expiry —
migration `012_reset_expiry` adds an expiry to the reset-code credential, `pickCredential`/
`verifyPassword` refuse an expired code, and the code is retired on use as today. The window is a
delegated decision: choose it from the record (sessions are 12 h, the remember token 30 days, a
reset code is handed over by a director in person), state it once as a named constant, and log the
choice with its reversal. Both halves: the Mock's `adminResetPassword` ~9071 refuses the same targets
(the Mock has no clock-based expiry — say so in the report as the honest limit). **Accept:** suite
cases — a director resetting a member succeeds; a director resetting another director is refused
with the existing message shape; a super resetting a director succeeds; a code past its expiry is
refused at sign-in and an in-window code is accepted; the migration applies on a fresh database and
`npm run check` stays green; the audit's `logs/matrix-0840.txt` row for `adminResetPassword` is
re-driven and the new refusal recorded.

### W0-5 · AUTH-002 — remember-me obeys the US-only rule (P1)
`login` refuses a non-US country (`netlify/functions/api.mjs` ~201–216 via `geoFrom(context)`);
`resume` issues a session with no country check. **Fix:** state the rule once in `netlify/lib/
auth.mjs` (a function both call), apply it in `resume` with the same log line shape
(`geo-blocked:<country>`), mirror in the Mock's `resume` ~5304 so the demo shows the same refusal.
**Accept:** a suite case — `resume` with a non-US country is refused and logged, with an unknown
country it is allowed (the rule allows when neither source reports one), with `US` it succeeds; the
case fails on the unmodified tree; parity clean.

### W0-6 · DATA-001 / DBGIT-2 — a saved style is stored as an object (P1)
`adminSaveOverrides` (`content.mjs` ~2072, the links/icons/styles loop after the C5 merge) runs
`String(raw)` on every value; styles are objects, so every style a director saved since 7 Aug was
stored as `"[object Object]"`. **Fix:** keep an object value as an object for the `styles` bucket
(JSON-encode only for the length ceiling), server and Mock. **Accept — `QUEUE.md` DBGIT-2, byte-
identical:** *"`ops/p2_smoke.mjs`-style probe: save a style object, `overrides` returns the object;
the calibration fails on the pristine tree and passes on the fixed one; `parity` clean."* Then mark
DBGIT-2 in `QUEUE.md` with one line — `Built: wave0-20260828 <commit>` — under its heading; if
`npm run check` objects to that edit, revert the line and report it.

### W0-7 · DATA-005 — no export cell may start a spreadsheet formula (P1)
Four quoters, three byte-identical (`netlify/lib/csv.mjs` `csvCell` ~16, `content.mjs` `csvCell`
~2474, `fields.mjs` `cell` ~346) and a fourth in `editlog.mjs` `cell` ~242; none prefix-escapes
`=`, `+`, `-`, `@` or a tab. **Fix:** one shared `csvCell` in `csv.mjs` that prefixes a leading
formula character with `'` (the widely used defence — cite the OWASP CSV-injection page in the code
comment), and every quoter calls it — one copy of the fact (`CLAUDE.md` rule 3). The client-built
roster export in `app.js` (`downloadRosterCsv()`, ~27154) gets the same rule. **Accept:** a suite case exports a row whose cell is
`=HYPERLINK("x")` and reads back `'=HYPERLINK("x")`; every export action the register names
(`adminEditsCsv`, `adminNoticeCsv`, `adminNoticeDocCsv`, `adminResourcesCsv`, `adminTrainingCsv`,
`adminEventsCsv`, the roster export) goes through the one function — prove it by grep, printed in
the report with the count.

### W0-8 · SEC-008 — a report-only Content-Security-Policy header (P2, measure before enforcing)
The live site sends no CSP (`03-security-audit.md`; the headers block in `netlify.toml` ~52).
**Fix:** a `Content-Security-Policy-Report-Only` header for `/*`, written from what the site
actually loads — `01-system-map.md` §external services (the Instagram iframe, the Drive image hosts,
`ipapi.co`, self-hosted fonts, data: images) — never from a template. **Accept:** because Netlify's
headers do not apply on the local rig, prove it by injecting the same header on every response in a
Playwright walk of the folded preview and the local rig (`page.route`), signed in as a director, and
count console CSP violations across every address in `gates/routes.json`: the report states the
policy text and the count, and the count is zero or every violation is named with its source. Do not
write an enforcing header.

### W0-9 · AUTH-003 — page wording is saved by supers only, as the screen already shows (P1)
`adminSaveOverrides` (`content.mjs` ~2035) is `tier: "admin"`, while the screen shows the pencil to
supers only (`mayEditPage()`, `app.js` ~11899), so a director can save site-wide wording through the
request path — confirmed on the rig (`logs/sec-probes-0842.txt`, AUTH-003). **Ruled by Nicholas on
28 Aug (afternoon): supers only.** **Fix:** the action's tier becomes `super` on the server; the
Mock's `adminSaveOverrides` (~7995) refuses a director the way the Mock's other super-only handlers
do (read how `yearSetup`/`adminMarkYearSetup` express it — an inline super check, position unchanged
— and use the same shape so `gates/parity.mjs` reads it as super); no screen change. **Accept:** a
suite case — a director calling `adminSaveOverrides` is refused with `ok:false`, a super's call
applies; the case fails on the unmodified tree; `parity` clean; the matrix row for
`adminSaveOverrides` in `logs/matrix-0840.txt` re-driven and the new refusal recorded; the register
row AUTH-003 named in the commit message's body.

**Deferred, with the reason:** SEC-004 (`BOOTSTRAP_SECRET`,
his Netlify check) · DBGIT-1 (Wave 2, a pane deletion with the 18 Aug failure shape) · everything in
Waves 1–6.

## 6. Output

All under `docs/audit/2026-08-28/wave0/` (untracked; synced back by the launcher):

```
00-progress.md      the resume block (STATE: item, head, last-update, next), the queue status, could-not-run
REPORT.md           the morning report (below)
logs/               check-baseline-<hhmm>.txt, <item>-<hhmm>.txt per item, the mutation-test output
```

`REPORT.md`, in this order: **1.** one line per item — id · commit (`git log --oneline`) · what a
member or director now gets · proof (the case name, the check verdict, the mutation test) · parked
items with the exact failure. **2.** Every delegated decision (the reset window, any naming choice)
with its basis and reversal. **3.** Seen, not touched — anything you noticed outside the wave, with
its register id. **4.** Nothing outside the wave changed — measured: `git log --oneline
983b927..HEAD`, `git status --porcelain` (expect only the untracked audit folder and any parked
test file), `git diff --stat 983b927 HEAD`, and `git remote -v` showing `DISABLED (push)`; say plainly
that nothing was pushed and that the real package's checkout was not opened. **5.** At most five
numbered things Nicholas does, commands in one fenced block: review the branch, push it as a free
preview, publish, bring today's branch level, remove the worktree — the launcher's handoff has the
exact lines; copy them. **6.** One line: did this run pay for something a skill or `CLAUDE.md` should
hold? Name it or say "nothing".

## 7. First task

Write `00-progress.md` (interpretation, environment, the queue), run the baseline, then start W0-1.
No interview: everything a question would have asked is decided above the divider, answerable from
the record, or a delegated decision for the report.
