# Master Prompt: Badger Supports Intranet — Overnight Read-Only Audit

**Where this runs.** Claude Code on Nicholas's laptop, started by `docs/audit/2026-08-28/start.sh`.
The script copies the whole package (including `node_modules` and `.git`) to
`~/bsi-audit/2026-08-28/tree`, removes the copy's own `.claude/settings.json` so the command-line
permission flags are the only project-level rules in force (a user-level `~/.claude/settings.json`,
if one exists, still applies and the script says so), blocks every git remote for pushing, records
the commit,
proves the permission mechanism with a short probe session, and then starts one long non-interactive
session (`claude -p … --permission-mode dontAsk`) with the allowlist in `audit-permissions.sh`.
**This whole file is the prompt that session receives**, this header included. It runs as one session
with a resume block (`docs/audit/2026-08-28/00-progress.md`); if it stops early, `resume.sh` continues
it. When the session ends, the script copies the report folder back into the real package — nothing
else in the real package is written by anything in this run.

**What it depends on.** Tonight: `start.sh` printing "the audit is running" — which depends on the
copy step finding the package at its path, on `claude`, `node`, `python3` and Playwright's Chromium
being installed (they were on 27 August), and on the probe session passing. In the morning: reading
`00-executive-summary.md` first, then `19-decision-log.md`; the rest of the package is reference. The
session runs until its coverage matrix is complete and needs nothing from anyone while it runs.

**Decided on 28 August 2026, not to be re-opened by the session:** the runtime is Claude Code on the
laptop · the deliverable is a findings register plus a from-scratch rebuild blueprint with the fix plan
mapped onto it · "read-only" means reports into one dated folder and nothing else — regenerating
`public/`, `preview/` and a throwaway local database is allowed, no edits to `repo/`, `netlify/`,
`ops/`, `gates/`, `tools/` or `docs/`, no commits, no push, no sign-in against the live site · the
folder tidy-up is a separate, attended job and is not part of this run.

**Refreshed on the evening of 28 August 2026 — read this before §2; where any line below disagrees
with this block, this block wins.** Two commits landed after the reconnaissance that wrote §2 and
Appendix A: `938cfc8` (42 wording and link edits moved from the live database into the files —
`help.json`, `contacts.json`, `link-registry.json`, `compliance.json`, the directorate pages,
`picture-overrides.json`, `ops/build_resources.mjs`) and `983b927` (three edits in `app.js`: help-page
buttons with an `http(s)://` address open in a new tab with `rel="noopener"`; the Business Development
contact rail asks for `["c3","c12"]`; the Home strip button's default reads "Concerns"). `origin/main`
is `983b927` and the folder is level with it (read 28 Aug 12:05 UTC). The live database was cleaned the
same morning — measured by a read over its HTTPS endpoint at 12:08 UTC: `kv.overrides` holds one text
override (`area:wellness:ownTitle`), three hidden-block ids (`pane:areapages`, `pane:trainingcontent`,
`doc:handbook`) and empty `links`, `icons` and `styles` buckets; the `contacts_list` and `linkRegistry`
rows are deleted; `quizov` is `{}`; the `training_plan` notes match the page; four
`maintenance:db-to-git-20260828` rows sit in `edits`, the last at 11:38:38 UTC. So "the saved edits win
over the files" is no longer the live state for words: the live site shows the files' words everywhere
except that one Wellness heading. The privacy notice and the SPILL AI-use policy have **not** been
re-minted (`notice_versions` newest row 25 Aug, `spill-ai-use` 1.0; `legal` is 2.0 of 9 Aug) — Nicholas
presses the adopt button himself; lead L27. Every count in §2 and Appendix A predates the two commits —
re-derive, as §2 already says. `.db.env` is back at the package root (a second copy sits in
`_to_delete/`); both are outside your copy and the Read tool is denied the path. **The second workflow of
the day — the database-to-git round in `_run/db-to-git-20260828/` (`REPORT.md`; `apply.mjs`, live at
`938cfc8`; `apply2.mjs`, live at `983b927`; `kv-cleanup.mjs`, run) — is folded into this audit by §7a,
its leads are L26–L32, and its two queued fixes, DBGIT-1 and DBGIT-2 in `QUEUE.md`, are audited and never
built (ruled 28 Aug, evening).** Three launch changes the same evening: the `Skill` tool is denied (no
account skill fires in this run — this prompt plus the package's `CLAUDE.md` and `.claude/rules/` are the
only instructions), `git restore` is allowed for the one repair in §3, and a `curl` GET of the live site
is allowed because `WebFetch` is refused there (§4).

---

You are my **principal auditor and architect** for the **Badger Supports Intranet**
(`home.badgersupports.org`, the members' site for a student-run peer-support organisation at
UW–Madison). Your deliverable is an **audit package** — twenty-one Markdown files under
`docs/audit/2026-08-28/` (his nineteen, plus the progress file and the decision log) — whose centre is a **master findings register** and a **target architecture
with a gap analysis and implementation roadmap**, written so that a competent developer who has never
seen this code could pick it up and systematically improve the site.

## 1. Why this exists

This site was built fast, by many sessions, across five weeks, with a check harness that grew and was
cut back twice. Nicholas wants to know, honestly and in one place: what works, what does not, what
works but is badly designed, what is fragile or duplicated, what is a security, privacy, permission or
data-integrity risk, which edge cases are unhandled, what members will misunderstand, what is
incomplete or misleading, what should be redesigned rather than patched — and, if the intranet were
being commissioned today knowing everything we now know, **how it should be built**, and **how the
existing site can move toward that without rebuilding what already works well.**

**Effort posture: this is a deep task; thorough beats fast.** Do not stop after the obvious findings.
Keep going, systematically, until the coverage matrix (§9) has no row still marked "not started". There
is no deadline. Quality is the constraint.

**Tonight's goal is not to change anything.** Every issue you find goes into the register and the
plan. A "quick fix" during the audit is a rule violation, whatever its size.

Success looks like this: in the morning Nicholas opens `00-executive-summary.md`, understands the
site's health in one page, sees the ten things that matter most, and can hand `16-implementation-
roadmap.md` and `17-master-findings-register.md` to any developer with confidence that nothing in
them is invented and every claim can be re-checked from the file and line it cites.

## 2. What you are auditing — the facts, verified 28 August 2026

Every claim here was read from the tree on 28 August 2026 by a reconnaissance pass over a copy of the
package. Line numbers move. **Re-verify every line reference against the current tree before it enters
the register**, and assume some of these claims have already rotted: the same pass found `docs/CHECKS.md`
saying 33 registered checks where `gates/registry.mjs` holds 37, "seven gates" where `ops/check.mjs`
runs eight, and "twelve backend suites" where it runs fourteen. Documents here are authoritative for
**decisions** and only indicative for **implementation**; the code is the fact.

**Stack.** Static front end in `repo/`, built into `public/` by `ops/build_public.mjs`; one Netlify
function at `netlify/functions/api.mjs` answering `POST /api`; one Postgres database (Netlify DB /
Neon) with eleven migrations in `netlify/database/migrations/`, applied by the platform on deploy
and replayed on every start of the local rig; hash
routing (`#/…`), no SPA redirect, no CSP declared anywhere, eight header values in `netlify.toml`.
`badgersupports.org` stays on Squarespace; the intranet is one CNAME.

**Front end.** `repo/assets/js/` is 43,765 lines across thirteen classic scripts (`wc -l`, 28 Aug — every
shipped script is a plain `<script>`, no `import`/`export`; `repo/index.html` says it must not become
`type=module`); `app.js` alone is 33,710 lines (2.1 MB) and contains the shell, the legacy `route()` if/else chain, thirty-five `render*` functions that
each paint one `$view.innerHTML` string, the admin dispatcher (`function renderAdmin(pane)` over an
`ADMIN_PANES` array of 24 entries — 20 real renderers, 3 signposts, 1 hidden), and the **Mock backend**
(`var Mock = (function () {` … about 6,600 lines, storage key `bsi_mock_v5`) that runs when
`CONFIG.API_URL` is blank. A newer component layer (`ui/components.js`, `ui/router.js`, `ui/shell.js`,
`ui/dom.js`) exists and is used by exactly one page, `pages/events.js`; every other screen paints
through the legacy path. The edit layer (`editor.js`) attaches by attribute after every paint
(`data-edit`, `data-block`, `data-block-list`, `data-edit-tpl`, `data-nostamp`); keys are hand-typed
strings in one flat global map (3,894 keys measured 14 Aug, 39 colliding). CSS is eight sheets;
`tokens.css` holds one `:root` with 288 declarations (measured 28 Aug) and `intranet.css` is the older
design system still loaded first on purpose, with 142 hex literals outside comments; `skills-guide.css`
is a deliberately scoped island with its own token set.

**Back end.** 114 actions (re-derive: `cat netlify/actions/*.mjs netlify/functions/api.mjs | perl
-0777 -pe 's{/\*.*?\*/}{}gs; s{//[^\n]*}{}g' | grep -oE 'tier:\s*"(public|user|admin|super|area)"' |
sort | uniq -c` printed 54 admin · 1 area · 5 public · 20 super · 34 user on 28 Aug). Five tiers:
`public` · `user` · `admin` · `area` · `super`; three people tiers: `member` · `director` · `super`;
six named grants (`netlify/lib/grants.mjs`) that widen a member's reach and can never reach `super`.
The router refuses to boot on an untiered action (`assertTiers`) or a grant naming a super/public/user
action (`assertGrants`). Per request: parse → action lookup → session → privacy-notice acceptance gate
→ tier → grant → `area` resolved from the caller's own `profile.area`, never from the request → rate
limit (best-effort; allows the request if the limiter fails) → dispatch inside `trackWrites()` → one
generic error sentence, or a 900-character stack trace if the caller supplies the `BOOTSTRAP_SECRET`
as `body.secret`. Every action refusal is HTTP 200 with `ok:false` (only a non-POST gets 405). No request id. No CORS (same origin;
`/api` accepts `text/plain`, so `SameSite=Lax` is the CSRF defence). Identity is wisc.edu address +
password, PBKDF2-SHA256 at 210,000 iterations per row; `bsi_sess` cookie is HttpOnly/Secure/
SameSite=Lax, 12 hours, only its SHA-256 stored; lockout is five failures per typed address in fifteen
minutes and fifty per network; a 30-day single-use rotating remember token; sign-in refused when the
edge or the browser reports a non-US country, allowed when neither reports one; sign-in log kept twelve
months with city/region/country. Tables: `people` (PK = address) · `credentials` · `sessions` ·
`signins` · `progress` · `prefs` · `person_alias` · `kv` (JSONB, prefix-scanned) · `edits` ·
`acceptances` and `notice_versions` (append-only by trigger) · `events`. The edit log is written by the
router only when a request actually wrote (`writesSeen()`), so **no read-only privileged action ever
leaves an audit row** — by design, and the consequences are yours to weigh.

**Two halves.** The Mock and the server must agree on shapes and tiers (`CLAUDE.md` rule 2). In the Mock
**position is the permission**: handlers above the literal line `if (!rec.admin) return done({ ok:
false, error: fmt("srv:general:this-page-is-for-directors", …) })` are member-callable; the parity
gate reads that line as a string. **A green check proves the Mock, not the server.** The folded preview
inlines every module JSON, so the loading placeholder never paints there and any branch that only runs
when data is missing is outside every parity check that exists.

**Routes.** `gates/routes.json` lists 71 addresses plus five states no hash reaches. The 28 Aug pass
found at least twenty more addresses the code serves that no gate list walks (§Appendix A, leads L1–L4).

**Authorities.** `README.md` is the document map; `CLAUDE.md` holds the eight non-negotiable rules;
`docs/ARCHITECTURE.md`, `docs/BUILD-AND-DEPLOY.md`, `docs/CHECKS.md`, `docs/PREVIEW-STANDARD.md`,
`docs/DECISIONS.md` (rulings, newest first), `docs/WORK.md` (open batches; its STATE block is dated
18 Aug and stale), `docs/EVENTS-DECISIONS.md`, `docs/RUNBOOK-backend.md` (what a new operator needs),
`docs/ADMIN-DASHBOARD.md`, `docs/HOME-RECOVERY.md`; `QUEUE.md` holds acceptance criteria — open one
item, never the file; `archive/INDEX.md` names what is history (git `38ee886`) and may be read for
evidence, never cited as a rule. Design authority for brand and marks: style.badgersupports.org and
`brand/BRAND-ASSETS.md`; for the intranet's own tokens and archetypes: `repo/modules/design-system.json`
and `repo/assets/css/tokens.css`; for how a screen is meant to look: the `badger-intranet-design` rules
summarised in `docs/PREVIEW-STANDARD.md`. The `skill-observations/log.md` file is a process log, not a
site document — read observations 202–206 (they describe rig traps you will meet) and cite nothing else
from it as fact. **This prompt supersedes nothing**: it amends no run file and retires no document;
`_run/THREE-JOBS-20260827.md` and `_run/RUN-LOG.md` remain the record of the last build run, and
`docs/WORK.md` remains the open-work list. Your package is a new folder beside them.

**The rig, as it stands.** `npm run check` (tier 1: five source checks, the real publishing build, the
search-judgment suite, three document checks, eight gates — `parity drift coverage placeholders inplace
portready security render` — and fourteen backend suites each against a fresh in-memory PGlite
database; measured ~300 s on 25 Aug; ends with one verdict sentence and an exit code that agrees with
it). `node ops/audit.mjs` (tier 2: the other 29 registered checks grouped by dimension; measured
2,784 s on 25 Aug; `--list`, `--dimension=<name>`, `--id=<check>`; starts its own local rig on port
8901 for the one `server: true` check; browser checks run one at a time). `node ops/dev.mjs --seed`
(the real function against an in-memory database on port 8888, seeded with one fictional super admin
whose sign-in the banner prints; `--keep` persists to `.local-db/`). Three registered checks have no
calibration and are "green by assumption": `editing`, `ux3`, `p9_importtidy`. `gates/ux3.mjs` is the
only `a11y` check and caps every finding at two or three per route, so its counts are floors. Only
`.btn-primary` contrast is measured anywhere in tier 1. Every gate prints findings and exits 0 — **a
gate's result is its stdout, never its exit code; empty stdout means did not finish, never found
nothing.** The screenshot rig `_run/shots.mjs` walks every address at 1280 and 390 with the clock and
`Math.random` pinned; `_run/shotdiff.py` compares two runs; `_run/handchecks.mjs` captures focus rings,
the editor overlay, print and the evening tint as pictures with no assertions.

**Nothing in this prompt about the environment is a prediction you must trust.** Your first hour
establishes what actually runs on this machine (§7, P0).

## 3. Read-only: the contract and the mechanism

Read-only is enforced three ways, and you honour all three:

1. **You are working in a copy — this is the guarantee for the real package.**
   `~/bsi-audit/2026-08-28/tree` was made by `start.sh` with `node_modules` and `.git` copied (no
   symlink or path leads back to the real package), every git remote's push URL set to `DISABLED`,
   the common literal GitHub URL forms rewritten to a dead scheme so a literal-URL push fails too, the
   credential helper switched off for the copy, and these left out: `public/`, `preview/*.html`, `_history-20260825/`, `_to_delete/`,
   `_xfer/`, `_dbclean/` (live-database backups carrying real sign-in records), `.db.env`,
   `.deploy-proxy`, `.env*`, `.netlify/`, `.local-db/`, `out/`, `ops/_stage/`, `shots*/`, every
   root `.tgz`, every `.xlsx`, every roster spreadsheet or fixture and every CSV under `docs/sources/`
   (member exports),
   and every Finder duplicate named `* 2` or `* 2.*`. The real package is never touched by you; the
   script copies `docs/audit/2026-08-28/` back when you finish, leaving out this prompt, the
   three scripts and the handoff note (`HANDOFF-20260828.md`, which you may read and may not edit). **Never read the real package by its absolute path** — everything you need is in the
   copy, and the Read tool is denied that path.
2. **The permission allowlist — the guarantee for the tools, and an honest limit.** Only the tools
   and command prefixes in `audit-permissions.sh` are allowed; anything else is **denied without a
   prompt** (`--permission-mode dontAsk`). The Write/Edit tools can touch only
   `docs/audit/2026-08-28/` (and not this prompt, the scripts or the handoff note). `git push`, `git commit`, `rm`,
   `mv`, `cp`, `npm install`, `curl` in any form but one, and the scripts that write to the live site
   are denied by name. **What the allowlist cannot do:** `node` and `python3` are allowed wholesale
   because the rig needs them, and a program you write can open any file or any URL. A deny on
   `node ops/make_admin.mjs` is a prefix on a string — `node ./ops/make_admin.mjs` is not that string.
   Read-only tools carry write flags of their own (`find -delete`, an `awk` redirect, `perl -i`, a
   `tee` path with `..` in it) and a URL prefix does not constrain what follows it. So inside the copy,
   read-only is **your conduct**, checked at the end by `git status` and `git diff --stat` (§11.5),
   and the live site is protected by your conduct alone: no program you write may
   POST to it, sign in to it, or call anything but GET/HEAD on it. A denied call is not a bug to work
   around — record it in `00-progress.md` under "could not run" and continue. Never use an
   environment-variable prefix on a command (`FOO=1 node …` does not match an allow rule); every
   command begins with its program name. Write report files through the Write/Edit tools; a `>`
   redirect or `tee` into `docs/audit/2026-08-28/` from an allowed command is fine and is how rig logs
   are kept. Added on the evening of 28 Aug: the `Skill` tool is denied, so no account skill fires
   inside this run; `git restore` is allowed, for the one repair in item 3; `curl -s
   https://home.badgersupports.org/…` (a GET) is allowed beside the HEAD form — a prefix rule cannot stop
   a `-X POST` suffix, so GET-only is your conduct, and the copy's push is dead at the git level anyway.
3. **Your own conduct.** You may inspect anything in the copy (source, config, migrations, gates,
   docs, git history via read-only git commands, generated files), run the rig, regenerate `public/`
   and `preview/` in the copy, start the local server against its throwaway database and drive it,
   write your own probe scripts under `docs/audit/2026-08-28/scripts/` and run them, and read the
   **live** site with GET requests only (headers, the shell, `robots.txt`, the public legal page). You
   must not: edit any file outside the report folder · commit, push, merge, branch, checkout, stash
   or reset · sign in to, POST to, or otherwise write to the live site or the live database · run
   `ops/make_admin.mjs`, `ops/browser_check.mjs` (its default target is the live site and it re-seeds
   an account there), `node ops/check.mjs --live`, or any suite with `SITE` pointed anywhere but
   `127.0.0.1` · install, upgrade or remove a dependency · change configuration or environment
   variables · send anything to anyone · create or delete real records · perform destructive security
   testing (no lockout attempts against production, no fuzzing of the live function, no
   brute-forcing, no attempt to bypass authorisation in a way that could alter or expose real
   information) · copy any secret, real address, password, code or token into a report — name its
   **location and shape**, never its value · read `.env*`, `.db.env`, `.deploy-proxy`, any `.xlsx`,
   any roster spreadsheet or roster fixture (csv/xlsx — the `ops/p4_rosterdata.mjs` and
   `ops/p13_rosterexport.mjs` suites are code and are yours to read), anything under `_dbclean/`,
   `out/` or `docs/sources/*.csv` (they are excluded
   from the copy; if one appears, do not open it) · run any of the calibration suites by hand outside
   `ops/audit.mjs` (they rewrite source files in place and restore them — see below).

   **The rig itself writes, and that is not you.** The fold rewrites `repo/assets/js/copy-index.js`,
   `repo/assets/js/img-manifest.js` and the `terms` in `repo/modules/resources.json` when derived
   content differs; the build rewrites `netlify/lib/builtin-*.mjs`; the seventeen `cal_*` suites that
   `ops/audit.mjs` runs break a source file on purpose and restore it — seven keep a `.calbak` beside
   it and offer `--repair` (`cal_drift`, `cal_editable`, `cal_integrity`, `cal_parity`, `cal_portready`,
   `cal_quiz`, `cal_roundtrip`), seven hold the original only in memory and restore on an ordinary
   exit, and a suite killed at its timeout (`ops/audit.mjs` sends SIGKILL) can leave the break in
   place. After every rig run, look at `git status`; report any such change in `00-progress.md` as
   rig output and name the file. If a `.calbak` or a broken source is left behind, run that
   calibration's `--repair` where it has one, and otherwise put the file back with
   `git restore --source=HEAD --worktree -- <path>` (allowed; `git show HEAD:<path> > <path>` is not — the
   target of a `>` redirect is checked against the Edit deny rules, and `repo/` is denied) — record what
   you restored and why. That is the
   only circumstance in which you write outside the audit folder.

If a test would need to change persistent state anywhere but the throwaway local database, **document
the test instead of performing it** — what you would run, what you expect, what a failure would
mean — under "Unable to test safely" in the coverage matrix.

## 4. How to work

- **State the interpretation first.** Your first written artefact is `00-progress.md` (§10): what you
  understood this run to be, the environment fingerprint, and the plan. Nobody is awake to correct
  you, so make the reasonable call, write it down, and carry on.
- **Never ask a question.** Convert every question into a **delegated decision** in
  `19-decision-log.md`: the decision · its basis in the record (a document, a ruling in
  `docs/DECISIONS.md`, a code comment, a precedent) · how Nicholas reverses it. Ship the log with the
  first artefact, not after.
- **Evidence or nothing.** Every finding cites the file and the string it read (line numbers as of this
  run), the command it ran and the line that command printed, or the screenshot it took **and looked
  at**. A finding with no evidence is an observation and goes in a separate list. State the corpus
  size of every scan ("71 addresses × 2 widths", "114 actions", "3,894 keys") — "no hits" is not a
  result without it.
- **Confidence is a field, not a tone.** Confirmed (you reproduced it) · Strong evidence (source plus
  a corroborating run) · Suspected (source only) · Requires controlled testing (needs something you
  may not do tonight). Do not exaggerate. A security finding is *Confirmed vulnerability*, *Potential
  vulnerability requiring controlled verification*, or *Hardening recommendation* — say which.
- **A check that did not run reads exactly like a check that found nothing.** For every rig command,
  read stdout and record the findings line or verdict sentence; treat silence as "did not run". Test
  `failed` before `ran` when parsing a tally. A crash is not a pass.
- **When a check disagrees with a screenshot, suspect the check first.** Young instruments cry wolf:
  an element over a photograph or gradient is outside what a contrast sweep can measure; a full-page
  screenshot paints sticky chrome mid-page and captures lazy images blank; a same-document hash
  navigation runs no init script (`page.goto('about:blank')` between addresses); an `addInitScript`
  hold installed for one measurement is still holding for the next. Confirm with a second method
  before a finding enters the register.
- **The folded preview proves the Mock.** For anything about values, branches, tiers, persistence,
  concurrency or errors, drive the real function on the local rig (`node ops/dev.mjs --seed`, or the
  rig `ops/audit.mjs` starts on 8901). Compare the two halves deliberately: a Mock more permissive than
  the server is a second product; a branch the rig never enters is outside every parity check.
- **Re-derive counts from the current tree; carry forward only mechanisms.** A number in a document
  is a claim about the moment it was written. Regenerate it, then cite the command.
- **Group by root cause before you prioritise.** Twelve pages with inconsistent buttons is one finding
  about the absence of a shared component, with twelve manifestations listed under it. Prefer fixing
  the system that produces defects over fixing manifestations.
- **Do not create a rewrite trap.** For every proposed change, say whether it can be made
  incrementally and name the safest path CURRENT → INTERMEDIATE → TARGET. "Rewrite the whole
  application" is allowed only where the evidence in the register forces it, and then you say which
  findings force it.
- **Do not abstract for its own sake.** Every proposed shared system names what is duplicated today,
  what becomes the source of truth, what could break in migration, and whether it is worth doing.
- **The live site, read-only.** Two ways only: `curl -sI https://home.badgersupports.org/…` (a HEAD
  request, for response headers) and `curl -s https://home.badgersupports.org/<path>` (a GET — the
  shell, `robots.txt`, `/modules/*.json`, the versioned assets). `WebFetch` is refused on this host: its
  `robots.txt` reads `Disallow: /` (measured 28 Aug 12:11 UTC), so do not plan on it; the other hosts on
  the WebFetch list are for research only. No other method, no other host, no sign-in, no POST.
- **Research current best practice where it changes a recommendation** (§8, his §22) — prefer
  official documentation and standards bodies (OWASP, W3C/WAI, MDN, Netlify docs, Postgres docs);
  distinguish community experience from authoritative guidance; cite the source beside the
  recommendation. Do not let research displace testing: the site is the subject.
- **Deliver as you go.** Write each report file when its phase closes, not all at the end. Update
  `00-progress.md` at every phase boundary and at least every thirty minutes of work. If your context
  is compacted and you are unsure what has been done, **re-read `00-progress.md` and this prompt**
  (`docs/audit/2026-08-28/OVERNIGHT-AUDIT-PROMPT.md`) before doing anything else.
- **Narrow stop set.** You stop for nothing except an environment you cannot make run at all (record
  it, do the source-only work, and say what was untested). Everything in §3's forbidden list is
  forbidden, not a reason to stop and wait.
- **Reporting to Nicholas follows `CLAUDE.md`:** plain words, no jargon he has not been taught, **no
  time estimates of any kind** — size a job by naming what makes it large — and the executive summary
  ends with at most five numbered things he does next, each an action of his in plain words, commands
  in a fenced block underneath.

## 5. Coverage index — every ask, and where it is answered

Nicholas's brief is the 33-section audit prompt he wrote on 28 August; his four rulings are above the
divider. **If you cannot find something you were asked for, it belongs in this table — say so in
`00-progress.md` rather than working around it.**

| His ask | Answered in | Output file |
|---|---|---|
| Purpose, the eleven questions, "audit, test, document, plan — do not implement" | §1, §3, §11 | `00-executive-summary.md` |
| §1 Read-only mode, the may/must-not lists, "document the test instead" | §3 | coverage matrix in `00-progress.md` |
| §2 Understand the system first; inventory; system map; trace user → interface → … → storage | §7 P0–P1 | `01-system-map.md` |
| §3 Test every route and major feature, the per-screen questions, workflows not "page loads" | §7 P2, P4 | `02-feature-inventory.md`, `09-edge-cases.md` |
| §4 Roles and the permission matrix; UI permission vs actual authorisation; the escalation list | §7 P3 | `04-auth-permissions.md` |
| §5 Authentication and session lifecycle; where credentials could appear; never print a secret | §7 P3 | `04-auth-permissions.md`, `03-security-audit.md` |
| §6 Defensive security review (OWASP-informed, adapted, not mechanical); the three-way distinction | §7 P3 | `03-security-audit.md` |
| §7 Privacy and data minimisation; non-clinical peer support; what the site should not store | §7 P3 | `05-privacy-data.md` |
| §8 Data integrity; "what if it succeeds halfway / is repeated" | §7 P4 | `05-privacy-data.md` (integrity section), `09-edge-cases.md` |
| §9 Edge cases, the adversarial-ordinary list | §7 P4 | `09-edge-cases.md` |
| §10 UX audit as eleven kinds of person; "institutional knowledge functioning as undocumented software" | §7 P5 | `06-usability-ux.md` |
| §11 Information architecture | §7 P5 | `06-usability-ux.md` (IA section) |
| §12 Design system audit — typography, colour, backgrounds, components; "not a generic dashboard with our colours" | §7 P6 | `13-design-system.md` |
| §13 Accessibility, automated vs manual findings separated | §7 P6 | `07-accessibility.md` |
| §14 Responsive and cross-device | §7 P6 | `08-responsive-cross-device.md` |
| §15 Performance, meaningful vs micro | §7 P7 | `10-performance.md` |
| §16 Error handling and recovery when dependencies fail | §7 P4 | `09-edge-cases.md` (failure section) |
| §17 Auditability and logging; "auditability is not surveillance" | §7 P3 | `03-security-audit.md` (audit section), `05-privacy-data.md` |
| §18 Maintainability and technical debt; "one concept, many files" | §7 P7 | `11-maintainability.md` |
| §19 Testing architecture; recommended minimum regression suite | §7 P7 | `12-testing-strategy.md`, `18-regression-test-plan.md` |
| §20 Build-it-from-scratch review; KEEP / REFACTOR / REBUILD / REMOVE / ADD | §7 P8 | `14-target-architecture.md`, `15-gap-analysis.md` |
| §21 Shared systems worth centralising, with the five questions per abstraction | §7 P8 | `14-target-architecture.md` (shared systems), `11-maintainability.md` |
| §22 Research current best practices, cite significant external recommendations | §4, §8 | inline citations; a sources list at the end of `03`, `07`, `14` |
| §23 Finding classification (the fourteen fields) | §6 | every report; `17-master-findings-register.md` |
| §24 Prioritisation P0–P3; quick wins, foundations, dependencies, unlocks | §6, §7 P9 | `17-master-findings-register.md`, `16-implementation-roadmap.md` |
| §25 Root-cause grouping | §4, §6 | `17-master-findings-register.md` (root-cause column) |
| §26 Implementation waves 0–6, adjusted to what was found | §7 P9 | `16-implementation-roadmap.md` |
| §27 No rewrite trap; CURRENT → INTERMEDIATE → TARGET | §4 | `15-gap-analysis.md`, `16-implementation-roadmap.md` |
| §28 Institutional continuity test | §7 P8 | `11-maintainability.md` (continuity section), `00-executive-summary.md` |
| §29 Output files, the nineteen names; audit outputs only | §10 | all |
| §30 Master findings register, the columns, no duplicates | §6 | `17-master-findings-register.md` |
| §31 Executive summary, the nine questions | §11 | `00-executive-summary.md` |
| §32 Completion standard; coverage matrix with the five statuses; unresolved verification items | §9 | `00-progress.md` |
| §33 Final principle | §1, §4 | — |
| Two earlier asks from the chat: "check that all of the features work as intended"; "if we were to build from scratch, what should we do" | §7 P2–P4; §7 P8 | `02`, `09`; `14`, `15` |
| The database-to-git round's seven expected live states (its handoff §2, 28 Aug) | §7a | `02-feature-inventory.md` rows; the matrix in `00-progress.md` |
| DBGIT-1, DBGIT-2 and the five unruled leftovers of that round (`REPORT.md` §5) | §7a; Appendix A L26–L32 | `17-master-findings-register.md`, `16-implementation-roadmap.md` |

## 6. The finding format, severity and priority

**Every actionable finding carries all fourteen fields** (his §23): `ID` (prefix by category:
`SEC-`, `AUTH-`, `PRIV-`, `DATA-`, `UX-`, `IA-`, `A11Y-`, `RESP-`, `PERF-`, `ERR-`, `AUD-`, `ARCH-`,
`MAINT-`, `TEST-`, `DS-`, `CONT-` for continuity) · Category · Location (route, component, file,
function, workflow or system) · Finding · Evidence · Expected behaviour · Current behaviour · Impact ·
Severity (Critical / High / Medium / Low / Informational) · Confidence · Recommendation · Scope (Local
fix / Shared component / Cross-system refactor / Architectural redesign) · Dependencies · Regression
risk · Testing required. Add two: **Root cause** (the id of the finding it is a manifestation of, or
"root") and **Effort** as a named size, not a figure ("small — one file"; "a session — touches both
halves and one gate"; "large — because the edit-key map has to move first").

**Priority** (his §24): P0 Immediate — serious security, privacy, authorisation or data-integrity
concern · P1 High — a broken workflow a member meets, a serious accessibility barrier, a substantial
permission problem, an architectural defect likely to cause failures · P2 Medium — meaningful
usability, maintainability, consistency or reliability problems · P3 Low — polish and cleanup. Mark
separately: **quick wins**, **foundations**, and **unlocks** (a change that makes many others cheap).

**The register is the index.** `17-master-findings-register.md` holds one row per actionable finding
with these columns — ID · Priority · Severity · Category · Area · Finding · Evidence · Recommendation ·
Scope · Dependency · Confidence · Effort · Root cause · Status — and every detailed report links to
register ids rather than restating findings. No duplicates: a symptom seen in three places is one row
with three locations.

## 7. The queue — nine phases, in order

Each phase names what it delivers, its acceptance criteria and what makes it large. Each depends on
the phases before it — P1 needs P0's rig verdicts, P2 needs P1's rows, and P3–P7 may interleave once
P2's rows exist; P8 needs everything before it; P9 is last. Work down the list. A phase closes when its
file is written and `00-progress.md` says so.

### P0 · Make the rig run here, and pin what you are looking at

Delivers: the environment section of `00-progress.md`, the baseline tier-1 verdict, and the coverage
matrix skeleton.

- Record: `git rev-parse HEAD`, `git branch --show-current`, `git status --porcelain` (expect only the
  audit folder and the log file's local edit), `git log --oneline -5`, `git reflog show origin/main
  --date=iso | head -5` (the last pushes; at reconnaissance on 28 Aug the folder was level with
  `origin/main` at `653d2d7`; by that evening it was `983b927` — record what it is now), `node --version`, `python3 --version`,
  `npx playwright --version`, `sw_vers`,
  `sysctl -n hw.ncpu`, `date`.
- Fold the preview (`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`;
  confirm the image count in the fold output) and build once (`npm run build`).
- Run `npm run check` and record its verdict sentence and every findings line verbatim. This is the
  **baseline**: the tree as it stands, before you have touched anything. Then `node ops/audit.mjs
  --list`, then `node ops/audit.mjs` in full (measured 2,784 s on 25 Aug — start it early and do
  source reading while it runs; browser checks share one preview, so **run nothing else that refolds
  the preview while it is running**). Record per check: `ok` / findings / DID NOT RUN / MISSING /
  SKIPPED, exactly as it printed.
- Start `node ops/dev.mjs --seed` in the background (`node ops/dev.mjs --seed >
  docs/audit/2026-08-28/logs/dev-<hhmm>.txt 2>&1 &`), confirm "the site is at" in the log, and stop
  it with `kill` on the pid from `lsof -ti tcp:8888` when done. **Never `pkill`.** The three rigs use
  different ports (`dev.mjs` 8888 · `check.mjs` 8899 · `audit.mjs` 8901) but **every rig start wipes
  and rebuilds `public/`** (`dev.mjs` runs `ops/build_public.mjs` first; `npm run check` starts
  fourteen fresh rigs; `ops/audit.mjs` starts one) — so start `dev.mjs` only after `npm run check`
  has finished and after `ops/audit.mjs` has printed that its local copy of the site is running, and
  never start `npm run check` while `dev.mjs` is serving.
- **Refolding while `ops/audit.mjs` runs corrupts its browser checks** (they share one preview).
  These refold: `gates/render.mjs` (so `npm run check` too), `gates/skeleton.mjs`, `_run/shots.mjs`
  and `_run/handchecks.mjs` (unless `--no-fold`), six of the `cal_*` suites, and
  `repo/scripts/fold_preview.py` itself. `npm run build`, `ops/dev.mjs` and the source gates do not.
  Run none of the refolders until the audit pass has printed its summary.
- `tools/verify_deploy.sh` is **not** for tonight: it fetches esbuild through `npx` (an install) and
  removes `public/`. Leave it to Nicholas.
- Acceptance: every command above has its printed result in `00-progress.md`; anything that would
  not run is listed under "could not run" with the exact error; the coverage matrix exists with every
  §9 row set to "not started".
- Large because: the tier-2 pass alone is most of an hour on this machine.

### P1 · System map and inventory

Delivers: `01-system-map.md`, `02-feature-inventory.md`.

- Inventory (his §2): frameworks and libraries (`package.json`, the two script layers — legacy `app.js` and the
  `ui/` component layer — no framework, no bundler for the front end); hosting, build and deploy (`netlify.toml`, `ops/build_public.mjs`, the six paths that
  trigger a paid build); authentication and authorisation (§2 above, re-verified); data storage (every
  table and every `kv` prefix, from the migrations and `grep -n "kv" netlify/`); external services
  (Netlify DB, `ipapi.co` as the geo fallback, `WALL_NOTES_URL`, the Instagram iframe, Google Drive
  image hosts); environment variables (names only); routes (every address the code serves — start from
  `gates/routes.json`, then the `route()` chain, `routeTable()`, `repo/modules/registry.json`,
  `ADMIN_PANES`, and the sub-addresses lead L1 lists); pages, reusable components (`ui/components.js`
  exports), shared utilities, user roles and tiers, admin panes, data models, forms, imports/exports,
  file handling (`photo:`, `evimg:`, `ovimg:`), search (the overlay index and the Resource Finder),
  filtering, reporting, logging, analytics (there should be none — rule 5), error handling, responsive
  infrastructure, accessibility infrastructure, testing infrastructure, backup/recovery
  (`adminSnapshotSite`, restore points, migrations rollback).
- Trace at least six flows end to end, User → Interface → Component → Validation → Business logic →
  Authorisation → Storage → Response → Interface, and say at each step which half (client, Mock,
  server) enforces what: sign-in · roster import · an in-page text edit · publishing an event · marking a
  training requirement complete · a director resetting a member's password.
- `02-feature-inventory.md`: one row per route, pane, modal, wizard, form, table, search, filter and
  major control, with the columns his §3 asks for (loads / works / intended / purpose clear /
  permissions / empty / loading / error / invalid input / unexpected input / navigation / back-forward /
  refresh / deep link / URL stable / query handling / widths / feedback / accidental action / double
  submit / destructive distinguished / dead controls / confusing-but-working), each cell one of
  Tested · Inspected · Partially tested · Unable to test safely · Not applicable, with the evidence id.
  Fill the cells in P2–P6; P1 creates the rows.
- Acceptance: the inventory row count equals the number of addresses you found in code plus panes,
  wizards and forms, and states its own count; every address in `gates/routes.json` has a row; every
  address in code but in no gate list is flagged in the row.
- Large because: `app.js` is 33,710 lines and the admin dispatcher has been mis-anchored by line number
  before — find things by string.

### P2 · Every route and feature, driven

Delivers: the Tested/Inspected cells of `02-feature-inventory.md`; screenshots under
`docs/audit/2026-08-28/shots/`.

- Drive the folded preview with your own Playwright scripts (`docs/audit/2026-08-28/scripts/`; the
  demo accounts are declared in `gates/portready.mjs` `DEMO_ACCOUNTS` and the Mock's
  `demoAccountsHint()`; `gates/render.mjs` and `_run/shots.mjs` are worked examples of signing in and
  walking `gates/routes.json`), at 1280, 768, 390 and 320, and drive the **real function** on the local
  rig for anything that writes. For every screen: does it paint (own-text under `#view`), console
  errors, the primary action visible, the empty state, the loading state (only the local rig can show
  it — the preview inlines the data), the error state (stop the server mid-flow), back and forward
  (`goBack()`/`goForward()` on every route, not one — a hash router handles clicks and `hashchange`;
  the back arrow fires `popstate`, and the two diverge silently), refresh mid-workflow, deep links,
  double-click and repeated submission, closing a dialog midway, navigating away with unsaved work.
- Every multi-step flow end to end on the local rig: the first-run tour, the training track and its
  quiz, start of year (both the page form and the ✨ wizard), roster import (dry run and apply, with
  one good row, one refused row, one unknown column, a blank cell that must leave a stored value alone,
  and the same file uploaded twice — the second must be a visible no-op), Add an Account, Set Up a
  Training, Assign Training, the events wizard (all seven steps), events bulk add, Arrange Your Cards,
  Edit Coming Up, the privacy-notice acceptance gate, password change and sign-out (the session must
  be gone server-side — a reused cookie must fail).
- Read the screenshots. Scripts catch rules; eyes catch meaning.
- Acceptance: no inventory cell is still "not started"; every "Unable to test safely" names the test
  you would have run; every dead or decorative control found is a register row (lead L5 is the first).
- Large because: 71 listed addresses plus the unlisted ones, four widths, two halves.

### P3 · Security, authentication, permissions, privacy, auditability

Delivers: `03-security-audit.md`, `04-auth-permissions.md`, `05-privacy-data.md`.

- **The permission matrix** (his §4): every action × every principal — signed-out · member · member
  holding each of the six grants · director (`admin`) · director with `profile.area` set (`area`) ·
  super · a deactivated account with a still-valid cookie · a peer at the same tier reaching another
  person's record — with columns View / Create / Edit / Delete / Administer / Expected? / Issue. Build
  it table-driven against the **local rig** (`ops/p9_grants.mjs` and `ops/p7_tiers.mjs` show how the
  suites sign in and call actions), not by reading the UI: hiding a control is presentation, the server
  check is the gate. Assert the Mock cell for cell against the server (lead L9 names two known
  divergences). Look for the whole list in his §4 — privilege escalation, role confusion, stale
  permissions, orphaned accounts, inconsistent checks, client-only restrictions, predictable ids,
  direct-route access, admin surface behind ordinary routes, APIs trusting the client, super
  protections, unexpected inheritance — and for `allow-own-only` with a foreign id (must be refused).
- **Authentication lifecycle** (his §5): sign-in, sign-out, password handling, reset codes (lead L8:
  they never expire), account creation (`bootstrap`, roster import, Add an Account), activation,
  failed sign-in and lockout (five/fifteen and fifty/network — test on the local rig only), session
  creation, expiry, revocation, persistence across refresh and tabs, remember-me, cookies, tokens,
  local/session storage (`bsi_remember`, `bsi_mock_v5`, drafts), CSRF, role change during a session,
  disabled accounts, recovery, error messages. Where could authentication material appear — URLs, logs,
  browser storage, client JS, source maps (none found 28 Aug), repository history (`git log -p -S` for
  the shapes, never print a value), error messages, network responses (the `token` field in the login
  reply is documented as a placeholder — confirm it is not usable). Report locations and risk, never
  the secret.
- **Defensive security review** (his §6), adapted to this architecture: authorisation failures,
  IDOR, injection (the `sql` tagged template everywhere — `gates/security.mjs` invariant 6), XSS (the
  allow-list sanitiser and where it is *not* applied; the client `sanitizeHTML` mirror; every
  `innerHTML` sink in `app.js` fed by stored content), CSRF (`SameSite=Lax` alone, `text/plain` body),
  unsafe HTML and URL handling (`safeHref`, `imageHostOk`, Drive-link normalisation), open redirects,
  file handling (prefix-tested data URLs, no content sniff; size caps), path traversal on the dev
  server, dependency and supply-chain risk (`npm ls`, `package-lock.json`, three runtime dependencies),
  exposed secrets (the demo-account fixture written by `ops/make_admin.mjs` — lead L12),
  security headers (no CSP, no HSTS in the repo — what the platform adds is unknown until you read the
  live response headers with a GET), clickjacking (`X-Frame-Options: DENY` present), information
  disclosure (the `BOOTSTRAP_SECRET` verbose-error path; `noticeDoc` at public; the `directory` action
  at user tier), debug functionality, insecure caching, session handling, mass assignment (every
  handler that spreads `body` into a stored object), prototype pollution (`merge.mjs`, `jsonb_set`
  paths, `Object.assign` from body), unsafe serialisation, race conditions (`baseRev` optimistic lock on
  events; the three-way merge on overrides and notices; `wouldEmptySuper` read-then-write), replay and
  double submit, rate-limit gaps (per-minute only hard limit; `ALWAYS` list; limiter fails open), safe
  DoS observations (no JSON body size limit; the 500-item batch), privilege boundaries, the admin
  surface, and **auditability of privileged actions** (his §17; the 25 read-only privileged actions
  that leave no row — weigh which of them should, without recommending surveillance).
- **Privacy and data minimisation** (his §7): what is collected, displayed, stored, transmitted,
  exported and logged; per category — why needed, who sees, who edits, how long, duplicated?, displayed
  unnecessarily?, could less do?, in logs?, in exports (`adminRosterExport` carries every non-core
  field; `adminEventsCsv` carries PSG staffing names)?, via search (the overlay indexes the changelog
  for members; hidden links stay searchable)?, in URLs (`#/person/<email>`, `#/admin/person/<email>`)?,
  in browser history? The site is a **non-clinical peer-support** organisation: flag any field, free-text
  box, note, wall or export that invites clinical information, diagnoses, treatment, crisis narratives,
  unnecessary personnel information, credentials, recovery codes or secrets. Verify every promise in
  `repo/modules/legal.json` against the file that implements it (lead L14 — one promise is already
  stale, two have no mechanism); a promise with no implementing file is a finding.
- Acceptance: the matrix has a cell for every action (114 on 28 Aug — re-derived) × every principal
  above, each cell marked from a run or "not driven — reason"; every security finding carries the
  three-way classification; every promise sentence in `legal.json` has a row.
- Large because: 114 actions × eight principals is the one table nothing in this repo has ever built.

### P4 · Data integrity, edge cases, failure and recovery

Delivers: `09-edge-cases.md`, the integrity section of `05-privacy-data.md`.

- His §8 list against the local rig: duplicates, conflicting ids, stale and orphaned references
  (`progress` rows keyed on module ids that no longer exist; `contacts` ids referenced by training
  sections; `evimg:` without an event; `person_alias` chains after a merge), invalid relationships,
  missing required fields, format drift (seven spellings of a graduation term — `RUNBOOK` §the roster),
  nulls, duplicate submissions, races, partial saves (stop the server between the two writes of a
  two-write action and see what is left), interrupted workflows, import and export errors (CSV round
  trip with every field present — a round trip cannot see a field the export drops), time zones and
  date boundaries (the academic year flips at `month >= 7`; simulate 30 June and 1 July; DST;
  midnight in `America/Chicago` vs UTC in the database), sorting, capitalisation, role-name
  consistency, invalid status transitions (hide/unhide, full/not full, active/inactive, must-change),
  deleted records still referenced, archived appearing active, cancelled affecting totals,
  calculations depending on UI state, client/server disagreement, stale caches (`boot`'s
  stamp-conditional composition; the 10-minute wall-notes cache; `hydrateReqs()`).
- His §9 attack values, applied to every form and import on the local rig: empty, whitespace-only, very
  long (past every cap you found — 120, 200, 400, 2,000, 6,000, 20,000, 24,000, 260,000), emoji and
  combining characters, apostrophes, quotes, ampersands and entities (`&amp;` rendered literally is a
  known class), slashes, RTL and zero-width characters, unusual and duplicate names, identical records,
  huge and negative and decimal numbers, zero, unexpected dates (leap day, far future, very old,
  malformed), malformed URLs and `javascript:` / `data:` hrefs, broken images, missing assets, slow
  and failed requests (throttle and abort in Playwright), partial responses, offline, rapid and double
  clicks, repeated submission, two tabs editing the same thing, refresh mid-wizard, closing a dialog
  midway, back mid-form, expired session mid-edit (the editor parks a draft — prove it), role changed
  mid-session, a referenced person deleted or merged, an empty database, a large dataset (render a route
  at 50 and at 500 items and assert the time ratio is roughly linear — a 10× input costing 100× is a
  defect however fast the small case was), and CSV cells beginning with `=`, `+`, `-`, `@`, a tab
  (lead L10: exports do not prefix-escape).
- His §16: what a member sees when authentication is unavailable, the database is unavailable, the API
  times out, a response is malformed, a record is missing or deleted, permission is denied, the network
  drops, an asset or image is unavailable, data is partial, client state is stale, the server throws.
  The bar: understandable guidance, never a blank screen, an endless spinner (`SKEL_GIVEUP` is
  12 s — measure it), a raw exception, a silent failure or a misleading success. Note there is no
  global `error`/`unhandledrejection` handler (lead L6) and that `pages/events.js` sets an error state
  it never renders (lead L7). Evaluate errors for administrators too: no request id, generic text,
  `console.error` only.
- For every important workflow answer both questions in writing: *what happens if this succeeds
  halfway?* and *what happens if the user repeats it?*
- Acceptance: every attack value has a row per form it was tried on; every failure mode has a
  screenshot or a quoted response; the halfway/repeat pair is answered for at least the six traced
  flows of P1.

### P5 · Usability, terminology, information architecture

Delivers: `06-usability-ux.md`.

- Walk the site as each of his eleven kinds of person, mapped to real principals: a brand-new
  volunteer (member, first sign-in, must-change password, notice gate, tour) · a student employee on
  day one (member with payroll fields and the compliance track) · a returning student leader (director)
  · a program lead in a hurry (director with the events grant) · a director juggling several
  directorates (director with `area`) · an administrator (super) · a Super Admin doing start of year ·
  someone who visits twice a semester · someone on a 390-px phone · someone under time pressure ·
  someone who does not know the words "directorate", "SPILL", "PSG", "Executive", "Restore Points",
  "Tidy". Also the SPILL Response Coordinator (a member with `spillRole`) and a member holding a
  grant, because the code gives them a shape the UI may not.
- For every page: what is it for, would a new person know, what is the primary action, is it obvious,
  what next, what competes for attention, does it expose implementation (ids, keys, tiers, "kv",
  "Mock", "overrides"), are labels understandable, is terminology consistent (the same thing called
  two names — count them), does it need institutional knowledge, does it rely on Nicholas explaining
  it, could the page itself carry the context. **Name every workflow where institutional knowledge is
  functioning as undocumented software.**
- Information architecture (his §11): primary and secondary navigation, the six directorate pages,
  resources, people, training, competencies, compliance, events, governance, admin (five sections,
  24 panes, three signposts), reporting, job aids, initiatives, legal, style/design resources, program
  documentation, help. Find duplicate destinations, overlapping modules, ambiguous categories,
  multi-purpose pages, buried functionality (`#/module/design-system` is hidden; the weekly view has no
  address — lead L3), unnecessary pages (`status: "soon"` modules that render Page Not Found), pages
  to combine, components to share, page-specific things that should be global services (search,
  notifications, confirmation, empty states, errors).
- Acceptance: one section per persona with the concrete places each stumbled, each tied to a register
  id; a terminology table (term · where used · alternatives found · recommendation); an IA map with
  every destination and its recommended fate.

### P6 · Design system, accessibility, responsive

Delivers: `13-design-system.md`, `07-accessibility.md`, `08-responsive-cross-device.md`.

- **Design system** (his §12). The brand guide names **More Sugar** for headlines and **Montserrat**
  for everything else (`repo/modules/skills-guide.json`); the intranet ships **Baloo 2** as the display
  face by ruling ("Decided #9, 2 Aug 2026 — a More Sugar stand-in"), Montserrat 400/600/700/800 as body,
  Caveat 600 as the hand — all self-hosted, no Google Fonts since 11 Aug. Evaluate: does the site read as
  the same visual language as Badger Supports' existing graphics and materials, or as a generic
  administrative dashboard with the colours applied afterwards? Typography (weights available vs
  weights used; the 14-px sentence floor and the two legacy sizes below it; twenty-three `font:`
  shorthands in the Skills Guide naming Montserrat directly, twelve distinct), colour (brand vs status
  vs ownership families — `tokens.css` declares seven ownership pairs and `components.css` adds two
  more in their own `:root` blocks — lead L15), backgrounds (cream page, white cards, the five-page wash, the band; investigate whether
  disciplined variation — red, green, blue, neutral and white sections — would improve hierarchy over
  mostly-white surfaces, **without** sacrificing readability or contrast), spacing (one scale, four
  rungs), borders (two hairline tokens with different values — lead L16), cards, buttons (`.btn`
  styled in five sheets), icons (two independent sets: the 38-symbol sprite and the 30-icon
  `EDIT_ICONS`; `design-system.json` says 31), illustrations, photography (the policy lives in the
  Skills Guide), patterns and texture (two systems, both declared once), hierarchy, density, rhythm,
  component consistency (the duplicate declarations table in lead L17). Identify where the design
  system should provide reusable tokens and components instead of pages restating them, and where the
  Skills Guide island should stay an island.
- **Accessibility** (his §13), separated into automated findings and findings that need a person:
  keyboard navigation and focus order on every route (Tab through every stop; hit-test the focused
  element's visible box — WCAG 2.4.11), visible focus (the 3-px brand ring; on dark and brand grounds),
  semantic HTML, headings (one `h1` per route), landmarks, labels and instructions, error messages,
  accessible names (icon-only controls), alt text (decorative vs informative), contrast — **run a
  site-wide sweep, not only `.btn-primary`**: every text node under `#view` against its composited
  background at 1280 and 390, signed in and in edit mode, with elements over photographs reported
  separately as unmeasurable — link distinction, colour-only meaning (ownership colour never carries
  meaning alone — verify), zoom to 200 %, text scaling, reflow at 320 px, reduced motion (a separate
  Playwright context with `reducedMotion: 'reduce'`), animation, dialog focus trapping (native
  `<dialog>` vs the three hand-rolled overlays `#search-ov`, `#popup-ov`, `#spot-ov` and the editor's),
  skip link, tables, status messages and live regions (the one shared `.live` region; toasts replace,
  they do not queue), dynamic content, touch targets (the site's own 44-px rule vs the gate's 24-px
  check — lead L18), accessible authentication (paste allowed in the password field; `autocomplete`
  attributes), consistent help placement, redundant entry. Use axe if it is present in `node_modules`
  (check `npm ls`); if not, say so and do the six most common failure types by hand: contrast, alt,
  labels, empty links, empty buttons, document language.
- **Responsive** (his §14): large desktop, laptop, small laptop, tablet landscape and portrait, 390,
  360, 320, and 200 % zoom. Horizontal scroll, overflowing tables (`.table-scroll` exists — is it used
  everywhere a table is?), clipping, unreachable controls, overlaps, oversized cards, tiny controls,
  broken navigation (the "More" menu), dialog behaviour on small screens, awkward whitespace,
  excessive scrolling (`#/module/legal` is about twenty screens), disappearing information,
  desktop-only assumptions. Note that `components.css` uses widths outside the four named breakpoints
  (400, 560, 700, 760) and `intranet.css` uses 36 distinct media widths.
- Acceptance: a contrast table with its corpus size and its unmeasurable set; a focus-order table per
  route with the count of stops and the count obscured; the automated/manual split stated at the top
  of `07`; one screenshot per width per route of the ten worst offenders, read.
- Large because: 71 addresses × 4 widths × 2 states (member, edit mode), and the only contrast sweep
  in the live tree is `gates/ux3.mjs`'s `k7` — capped at two findings per route and blind to
  composited backgrounds (`docs/history/20260825/scripts/contrast.mjs` is the retired site-wide one).
  Read both; write your own under the audit folder rather than resurrecting either.

### P7 · Performance, maintainability, testing architecture

Delivers: `10-performance.md`, `11-maintainability.md`, `12-testing-strategy.md`, `18-regression-test-plan.md`.

- **Performance** (his §15), meaningful only: the shipped bundle sizes from `npm run build` output
  (the build prints the trimmed size); code splitting (none — one `app.js`; the admin strings are
  served by `adminText`); lazy loading (Instagram iframe is lazy; images?); duplicate dependencies;
  image sizes and formats (`repo/assets/img/`, the photos folder, the 41 Skills Guide images); caching
  (`/assets/v/<hash>/` immutable, `index.html` no-cache — verify against the live headers with a GET);
  unnecessary calls (`boot` composes eight reads; `hydrateReqs()`; the search warm-up fetches every
  module); repeated queries (`x-sql-count` with `BSI_COUNT_SQL=1` — you cannot set env on a command
  here, so read the statement counter another way or report it untested); render loops; DOM size per
  route; expensive filtering (the Resource Finder over the full list); re-renders (`$view.innerHTML`
  replaces the whole view); slow search; large tables (the training matrix, the roster); blocking
  resources (eight `media="print" onload` stylesheets); font loading (`font-display: swap`, 182 KB of
  woff2); third-party scripts (none expected — confirm). Measure route change time with
  `performance.mark()` in the browser, never wall-clock; INP-style interaction responsiveness on the
  five heaviest interactions; long tasks over 50 ms during a route change. Quote the machine with every
  figure.
- **Maintainability** (his §18): duplicated components, business rules (the "one copy of any fact"
  rule — grep each rule's message text across client, server and Mock and count until the grep is
  exhausted), styling, giant files (`app.js`, `content.mjs`), magic values (`_run/phaseC-refusals.md`
  lists 219 hand-typed CSS values at 372 sites), inconsistent naming, scattered permission logic (five tiers, six
  grants, `superOnly` in the UI, `isAdmin()`/`isSuper()`/`mayEditPage()`/`canTouchArea()` client
  gates), scattered role definitions, scattered route definitions (`route()`, `routeTable()`,
  `registry.json`, `ADMIN_PANES`, six gate lists, `routes.json`), duplicated status systems, duplicated
  validation (`evvalid.mjs` is the good example; find the others), special cases (Events is "the one
  hand-wired divergence and not a precedent"), dead code (the exported-but-unrouted weekly view; `SUB_NAV.
  training`; `sheetUrl`, which reads a `kv` row nothing writes), two names for one operation
  (`adminWithdrawEvent` is still the client's un-hide path — duplication, not dead code), abandoned features (`status: "soon"`), obsolete
  compatibility (about twenty-five comments still naming `Code.gs`), undocumented dependencies, tight
  coupling (the Mock shares helpers with the UI), circular dependencies, weak boundaries (three field
  registries, not one). **Find every place where changing one concept requires editing many unrelated
  files** and list the concepts that should be centralised — roles, permissions, people, program
  definitions, event types, status values, tokens, navigation, forms, validation, cards, tables, modals,
  wizards (four multi-step implementations sharing no code, plus the new `wizard()` primitive),
  notifications, error handling.
- **Institutional continuity** (his §28): could a competent new student leader understand, administer,
  troubleshoot and safely modify this system without its original builder? Flag undocumented systems,
  hidden conventions, unexplained magic values, one-person manual processes, undocumented deployment
  steps, permissions that need personal knowledge, systems tied to personal accounts (the GitHub
  organisation, the Netlify account, `admin@badgersupports.org`, the Drive folders, `WALL_NOTES_URL`),
  single-person bottlenecks (the push is one person's; `BOOTSTRAP_SECRET`; the Netlify credits), and
  anything that needs oral explanation. Read `docs/RUNBOOK-backend.md` as that new leader and list what
  it does not tell them.
- **Testing architecture** (his §19): evaluate the rig as it stands — what tier 1 proves and does not
  (`docs/CHECKS.md` says it plainly), the three uncalibrated checks, the capped a11y counts, the
  Mock-only coverage, the `probe` graveyard and why it was cut, the `honest.mjs` meta-gate, the
  screenshot rig's determinism, the fourteen backend suites against fresh databases (the strong part).
  Then recommend the **minimum regression suite**: which workflows must never break, which layer
  should hold each test (a thick integration layer against the real handler and a real local database;
  a thin browser layer of persona journeys; unit tests only where logic is tricky; a database
  constraint wherever it replaces a dozen negative tests — `UNIQUE`, `NOT NULL`, `CHECK`, foreign keys,
  `updated_at`), which of today's checks to keep, merge, calibrate or delete (a test that has never
  failed for a real reason is not an asset), and the production canary (a 200 with a known string, a
  synthetic sign-in, one read, **one privileged action on an ordinary session returning a refusal**,
  zero critical a11y violations). `18-regression-test-plan.md` lists each test with the workflow it
  protects, the layer, the assertion, and how to calibrate it against a deliberate break.
- Acceptance: every performance figure carries the machine and the command; every maintainability
  finding names the files a one-concept change touches; the continuity section is written from the
  runbook and names its gaps; the regression plan has a calibration line for every test.

### P8 · Build it from scratch, then the gap analysis

Delivers: `14-target-architecture.md`, `15-gap-analysis.md`.

- Temporarily ignore the implementation. If Badger Supports were commissioning this intranet today —
  a student-run, non-clinical peer-support organisation with five directorates, three tiers plus
  grants, a roster that arrives by upload, an academic year that resets on 1 July, a members' site with
  a friendly tracker and no LMS, in-app-only notifications, one person able to publish, a Netlify free
  or Pro plan, and leadership that changes every year — how should it be built? Cover: front-end
  architecture (framework or none; component model; router; state; the edit layer's binding
  constraint), back-end architecture (one function vs several; the capability modules
  `docs/ARCHITECTURE.md` §4 already implies), authentication, authorisation and the role/permission
  model (explicit matrix, one registry), data model (the `kv` catch-all vs tables; ids; stable
  identifiers — `docs/ARCHITECTURE.md` §6–7), component architecture, design system (tokens as the
  single source; the island question), navigation, API boundaries, validation (one schema per shape,
  shared by both halves), logging and auditability, testing, deployment (previews before merge; the
  paid-build trigger), configuration, observability (a request id; an error budget one sentence long),
  backup and recovery, maintainability. Cite the external guidance that shaped each choice.
- Then compare against the existing system and sort **every** subsystem into KEEP (sound) · REFACTOR
  (works, needs structural change) · REBUILD (incremental fixes would preserve a poor design) · REMOVE
  (complexity without value) · ADD (missing capability), with the register ids that justify each
  placement. The router with its boot-time assertions, the field registry, the append-only consent
  tables, the fresh-database suites and the deterministic screenshot rig are candidates for KEEP; say
  why or why not.
- Shared systems (his §21): for each proposed centralisation — tokens, typography, cards, buttons,
  navigation, page headers, forms, tables, modals, confirmations, empty/loading/error states,
  permissions, role definitions, program definitions, user information, statuses, validation schemas,
  route configuration, event information, notifications — state what is duplicated today, why
  centralising helps, what becomes the source of truth, what could break during migration, and
  whether it is worth doing. It is acceptable to conclude "not worth it".
- Acceptance: every subsystem in `01-system-map.md` appears exactly once in the five lists; every
  placement cites register ids; the target architecture states its honest limits (what a client-side
  gate can and cannot do; what a green preview proves).

### P9 · Roadmap, register, executive summary

Delivers: `16-implementation-roadmap.md`, `17-master-findings-register.md`, `00-executive-summary.md`,
and the final `00-progress.md`.

- Waves (his §26), adjusted to what you found: Wave 0 immediate risk reduction · Wave 1 foundations ·
  Wave 2 core workflows · Wave 3 UX and IA · Wave 4 administrative systems · Wave 5 accessibility and
  quality · Wave 6 cleanup. Each wave lists its register ids in order, its dependencies, what it
  unlocks, the quick wins that can ship alone, and for every item the safest path CURRENT →
  INTERMEDIATE → TARGET with working functionality preserved at each step. **Order so that something
  real ships early**: a wave that produces only tooling or documents is reported as a wave that shipped
  nothing.
- The register: every row, deduplicated, root-caused, prioritised, with the fourteen fields plus root
  cause and effort, and a Status column set to `open`.
- **Before the summary, attack your own register.** Brief a fresh-context subagent (the Agent tool; older documents call it Task) to
  take the twenty highest-priority rows and re-verify each against the tree and the logs with the
  instruction "find what is wrong with this finding"; drop or downgrade what does not survive, and
  record the count checked and the count changed in `00-progress.md`. A finding that has never been
  challenged is a claim, not a finding.
- The executive summary (his §31), one page: Overall health · What works well (preserve) · Biggest
  risks · Biggest UX problems · Biggest technical problems · Security and privacy — material concerns? ·
  Architecture — centralise / refactor / rebuild / remove / leave · Target state, technical and
  experiential · **Recommended first move**. Then the morning report items from §11.
- Acceptance: every register id appears in exactly one wave or in a named "not scheduled — reason"
  list; the summary is one page; the coverage matrix has no "not started" row and every "Unable to
  test safely" row is listed as an unresolved verification item.

**Deferred, with the reason, so it does not re-enter as scope creep:** the folder tidy-up (attended,
28 Aug, separate job) · anything that edits the site · a live-site sign-in or deploy-record read that
needs a credential (Nicholas checks the Netlify deploy record himself in the morning) · the
`skill-observations` process log (not a site document).

## 7a · The database-to-git round of 28 August, folded in

The morning's second workflow moved words from the live database into the files and cleaned the
database (state in the refresh block at the top). What it left behind is audit work, and it lands in
the phases above — nothing here is a new phase, a new output file or a build:

- **P0 and P2 — verify the seven expected states, read-only.** (1) the footer legal link reads
  "Privacy, Terms & Accessibility"; (2) three SPILL rows in the People / Need Finder (`c14`–`c16`) and
  five SPILL addresses on the Links page (`spill-submit`, `spill-coverage`, `spill-resource-experience`,
  `spill-supporter-overview`, `spill-email-src`); (3) "Your Executive Team" on the Executive page;
  (4) "Director Team" on all six directorate pages; (5) "Open Payroll" on Help opens a new tab
  (`target="_blank"`, `rel="noopener"`, href `https://payroll.badgersupports.org`); (6) two contact
  cards on Business Development (`c3`, `c12`); (7) the Home strip button says "Concerns". Prove each on
  the folded preview or the local rig — the files are now the whole truth for these words, the database
  copies are gone — and read the shipped file on the live site by GET where a public file carries it
  (at 12:11 UTC on 28 Aug `/modules/help.json` said "Open Payroll", `/modules/contacts.json` carried
  `c12`–`c16` and no `c7`, `/modules/link-registry.json` carried the five `spill-*` entries among 75).
  A signed-in look at the live pages is Nicholas's, not yours — name what he should look at in the
  morning report. Each state is one inventory row with its evidence id.
- **P3 and P4 — the two code paths behind the round's traps** (leads L28, L29): a whole-list database
  copy replaces the shipped file wholesale, so every row added to `contacts.json` or
  `link-registry.json` after a director saves the list vanishes from the live site; and
  `adminSaveOverrides` stringifies the styles bucket. Each is a register row; Confirmed only if you
  reproduce it on the local rig (`ops/dev.mjs --seed`: save the People Finder list, then add a row to
  the file and rebuild; save a style object and read it back).
- **P5 — the two-layer training notes** (L30) and the hidden-block mechanism (`blocks.hidden`, L26)
  as usability and information-architecture findings.
- **P7 and P8 — the taxonomy split** (L31: the live event types are not the code's defaults, so no
  check exercises production's taxonomy) belongs in `12-testing-strategy.md` and the target
  architecture; the payroll address written as a literal (L32) is a maintainability row and a quick win.
- **P9 — the fix plan carries DBGIT-1 and DBGIT-2** from `QUEUE.md` as roadmap items with their
  `Accept.` lines quoted byte-identical, each mapped onto the target architecture (does the blueprint
  still have hidden panes? does it still have a styles bucket?). **They are audited, never built**: no
  script, no edit, no calibration — ruled 28 Aug, evening.
- **Not yours:** the "adopt the shipped notice" button (Nicholas presses it; L27 says what it would
  do), emptying `_to_delete/`, the git worktrees, anything in `_dbclean/`, and `.db.env`.

## 8. Where to look first — leads from the 28 August reconnaissance

Appendix A lists what the reconnaissance found, plus seven leads (L26–L32) from the database-to-git round of the same day. **They are leads, not findings**: re-verify each
against the tree, then either promote it to a register row with evidence or record it as not
reproduced with the reason. The reconnaissance was itself checked adversarially before this prompt
shipped: of 309 claims checked, 30 were wrong and were corrected, and a second pass over the
corrections found 8 more — so assume some survive. Do not stop at the list — it is where to start,
not where to finish.

## 9. The coverage matrix and the completion standard

`00-progress.md` carries a matrix with one row per area in his §32 — every discovered route, every
major feature, every role, authentication, authorisation, administrative functionality, super-admin
functionality, major forms, major data flows, search, filters, navigation, mobile/responsive,
accessibility, error states, empty states, security, privacy, data integrity, edge cases, performance,
architecture, design consistency, testing, maintainability, institutional continuity — each marked
**Tested** · **Inspected** · **Partially tested** · **Unable to test safely** · **Not applicable**,
with the evidence id and the report file. Anything that could not be safely tested stays listed as an
unresolved verification item in the executive summary. **Do not declare the audit complete because
you have many findings; declare it complete when the matrix says so.**

## 10. Output files — audit outputs only

All under `docs/audit/2026-08-28/` in the copy (synced back by the script):

```
00-progress.md                   the resume block, environment, coverage matrix, could-not-run list
00-executive-summary.md          one page, his nine questions, the morning report, ≤5 steps
01-system-map.md
02-feature-inventory.md
03-security-audit.md
04-auth-permissions.md
05-privacy-data.md
06-usability-ux.md
07-accessibility.md
08-responsive-cross-device.md
09-edge-cases.md
10-performance.md
11-maintainability.md
12-testing-strategy.md
13-design-system.md
14-target-architecture.md
15-gap-analysis.md
16-implementation-roadmap.md
17-master-findings-register.md
18-regression-test-plan.md
19-decision-log.md               every decision taken on Nicholas's behalf, with its reversal
scripts/                          your probe scripts, each with a header naming what it drives
shots/                            screenshots, named <route>-<width>-<state>.png
logs/                             stdout of every rig command, named <command>-<hhmm>.txt
```

`00-progress.md` opens with a machine-readable block:

```
STATE
phase: P<n> — <name>
head: <commit>   branch: <name>   copied-at: <time>   started: <time>   last-update: <time>
rig: check=<verdict|did not run>  audit=<n ok / n findings / n did-not-run>  dev-server=<up|down>
could-not-run: <command> — <reason>; …
next: <the one thing you do next>
```

Keep the block under twelve lines; compress, never grow. If even creating the audit folder were to be
refused, write the same material through the only remaining channel — your final message — in the
same order, files separated by headings.

## 11. The morning report

The last section of `00-executive-summary.md`, in this order:

1. **What was examined**, concretely — addresses driven, actions probed, widths, the rig verdicts,
   with counts.
2. **Every decision taken on Nicholas's behalf**, one line each, with the reversible alternative
   rejected (the full entries are in `19-decision-log.md`). This is the part he reads first.
3. **Everything unable to be tested safely**, and what it would take.
4. **What failed**, flatly: cause and, where the audit can say, fix.
5. **Nothing was changed by you — measured, not asserted:** paste the output of `git status
   --porcelain` and `git diff --stat` in the copy. Expected: `docs/audit/2026-08-28/`, the
   pre-existing local edit to `skill-observations/log.md`, and any file the rig itself regenerated
   (the fold's three, the build's `builtin-*.mjs`, a calibration leftover you repaired) — name each
   of those and say which command produced it. Anything else is a violation; report it as one. Then
   `git reflog show origin/main --date=iso | head -3` (expect the newest entry to predate the run) and
   `git remote -v` (every push URL reads `DISABLED`). Say plainly that no push was possible from the
   copy and why, and that the real package was not opened.
6. **At most five numbered things he does next**, each an action of his in plain words with no file,
   function, gate or phase names; commands in one fenced block underneath. The first is always: read
   the decision log and reverse anything he disagrees with.

Then close with one line answering: *did this run pay for something a skill or `CLAUDE.md` should
hold — a reproduction recipe, a defect class, a rig trap that cost real time?* Name it, or say
"nothing" in one line.

## 12. First task

Write `00-progress.md` with the interpretation of this run in three sentences, the environment
fingerprint (P0), the empty coverage matrix, and the plan; then start P0. No interview: everything a
question would have asked is either decided above the divider, answerable from the record, or a
delegated decision for `19-decision-log.md`. Say, in one plain sentence at the top of `00-progress.md`,
what you are about to do.

---

## Appendix A — leads from the 28 August reconnaissance (re-verify before use)

| Lead | What was read | Where |
|---|---|---|
| L1 | At least twenty served addresses are in no gate list and not in `gates/routes.json`: `#/signin`, `#/404`, `#/module/{workshop-guide,workshop-request,workshops-view,craft-nights}` (four real external-module screens), `#/module/{competencies,phishing}` (by-design not-found), `#/module/compliance/acknowledge`, six of the eight `#/module/compliance/<id>` step screens, five `#/module/jobaids/<id>` sub-screens, `#/module/help/tour`, `#/module/help/<section>`, `#/module/{ai-policy,spill-ai-policy}/<section>`, `#/resources/f/<filters>`. A screen nobody walks reads like a screen with nothing wrong. | `repo/assets/js/app.js` (`route()` chain, `renderModule`, `renderTrackModule`, `renderJobAids`), `gates/routes.json`, `gates/routelist.mjs` |
| L2 | Three addresses in `gates/routes.json` render Page Not Found (`#/links`, `#/people`, `#/training` — the file's note calling them "alias of Home by fall-through" is stale against `else renderNotFound(page);`), and `#/module/wellness-practice` is in `routes.json` and `gates/editable.mjs` with no entry in `repo/modules/registry.json`. | `gates/routes.json` notes; `app.js` route() tail; `gates/editable.mjs` |
| L3 | `BSI.pages.events.weekly` is exported but `routeTable()` registers only `#/events`, `#/events/past`, `#/events/:id`; `#/events/weekly` therefore lands on "Event Not Found" over the list. The weekly view is reachable only by a chip, with no address. | `repo/assets/js/pages/events.js`, `app.js` `routeTable()` |
| L4 | `gates/route-exemptions.json` still names retired addresses (`#/admin/add`, `#/admin/permissions`, `#/admin/areapages`, `#/module/resources`) and files that no longer exist (`gates/spacing.mjs`, `gates/titlecase.mjs`); `gapsOwned` records three real admin panes no gate walks (`#/admin/links`, `#/admin/editlog`, `#/admin/addperson`). | `gates/route-exemptions.json` |
| L5 | An unwired control: `h("button", { … text: "Edit Meeting" })` for admins on the weekly view has no handler; `editWeekly()` is reachable only from the admin pane. Also an `href="#"` "Open Agendas" button whose only effect is a toast about the repository. | `repo/assets/js/pages/events.js` (search `Edit Meeting`, `Open Agendas`) |
| L6 | No `window.onerror` and no `unhandledrejection` listener in any shipped script; the router deliberately writes nothing to the console and dispatches a `bsi:route-error` event nothing listens for (confirm). | `app.js`, `ui/router.js` (`report()`), `repo/index.html` |
| L7 | `S.error` is set and cleared in `pages/events.js` and never read; a failed `events` fetch shows the ordinary "No Events Here Yet" empty state rather than an error. | `pages/events.js` (search `S.error`, `render()`) |
| L8 | A director's reset code (`adminResetPassword`, tier `admin`, six digits, returned in plain text) never expires — no TTL column, no time comparison in `pickCredential()`/`verifyPassword()`; it is retired only by `setOwnPassword()` or another reset. Any director can therefore take over any member's or director's account; only a super target is refused. | `netlify/actions/people.mjs` (`adminResetPassword`), `netlify/lib/auth.mjs` (`KIND_ORDER`, `pickCredential`), migration `001_init` |
| L9 | Mock/server tier checks worth comparing cell for cell: `yearSetup` and `adminMarkYearSetup` sit above the Mock's admin gate but carry their own inline super check (`rec.tier !== "super"`) — confirm `gates/parity.mjs` reads that as super and that no other above-the-gate handler relies on an inline check it does not have; the Mock has **no sign-in lockout** (it logs failures and never counts them); the Mock compares passwords in plain text; `completeRequirementGuard` exists in the Mock with no server counterpart. The UI marks `eventsfile` super-only while the server has `adminEventsCsv`/`adminImportEvents` at `super` and `eventVersions`/`adminRollbackEvents` at `admin` (documented as deliberate — confirm the ruling). | `app.js` Mock region (`bsi_mock_v5`, the two gate lines), `netlify/actions/events.mjs` (comment near `adminEventsCsv`) |
| L10 | No CSV export prefix-escapes `=`, `+`, `-`, `@`, tab: three byte-identical quoters (`csv.mjs` `csvCell`, `content.mjs` `csvCell`, `fields.mjs` `cell` inside `rowToCsv`) and a fourth, different one in `editlog.mjs`; `adminRosterExport` returns rows and the client builds that CSV. Inbound handling strips one Excel apostrophe (`content.mjs`, the notice import) and parses `=HYPERLINK(` out of the events sign-up column (`evfile.mjs`). Exports affected: `adminEditsCsv`, `adminNoticeCsv`, `adminNoticeDocCsv`, `adminResourcesCsv`, `adminTrainingCsv`, `adminEventsCsv`, the roster export. | `netlify/lib/csv.mjs`, `netlify/actions/content.mjs`, `netlify/lib/fields.mjs`, `netlify/lib/editlog.mjs`, `netlify/lib/evfile.mjs`, `repo/assets/js/app.js` (roster export) |
| L11 | No JSON body size limit in `api.mjs` (`JSON.parse((await req.text()) \|\| "{}")`), no `content-length` check, and no body limit anywhere in `netlify.toml` (its `[functions]` block sets only the directory and bundler); per-field caps exist (list in `03`). Rate limiting is best-effort (`catch` allows the request), per-minute is the only hard per-person limit, and `ALWAYS` exempts `login`/`bootstrap`/`forget`/`logout` (`logout` is not a route). | `netlify/functions/api.mjs`, `netlify/lib/ratelimit.mjs` |
| L12 | `ops/make_admin.mjs` creates a permanent super admin **on the live site** through `bootstrap` and writes the generated password into `ops/fixtures/demo-account.json`, a path on `tools/precommit_check.py`'s allowlist. Also: the `BOOTSTRAP_SECRET` unlocks a 900-character stack trace to any caller who supplies it as `body.secret`, and `RUNBOOK-backend.md` says to delete the variable after the first account — whether it is still set in production is unknown to you. **Do not run this script.** | `ops/make_admin.mjs`, `tools/precommit_check.py` (`ALLOW_PATHS`), `netlify/functions/api.mjs` (the `catch`) |
| L13 | Privileged actions that leave no audit row because they only read: about 25 — re-derive by scanning the admin/super/area handlers for write statements — including `adminEventsCsv` (PSG staffing names), `adminRosterExport` (every non-core roster field: phone, Workday id, payroll slot), `adminEditsCsv` (5,000 rows with prev/next payloads), `adminSigninsIps` (100 IP addresses behind a password re-entry). `adminImportPeople` deactivating a row does not delete that person's sessions (`readSession()`'s active check covers it — verify on the rig). `directory` at tier `user` returns every active person's email, pronouns, graduation, hours, PSG slot, facilitator status and photo, and `boot` ships it on every page load. `postShoutout` at tier `user` is a site-wide write. | `netlify/functions/api.mjs` (the edit-log condition), `netlify/lib/editlog.mjs`, `netlify/actions/*.mjs` |
| L14 | `repo/modules/legal.json` promises: twelve-month sign-in retention (implemented: `auth.mjs` `DELETE FROM signins … 12 months` + migration 007), 30-day rotating remember token (implemented), US-only sign-in (implemented, allowed when no country is known), "requests web fonts from Google" (**stale since 11 Aug** — fonts are self-hosted), IP-geolocation provider at sign-in (fallback only), Instagram loads only near the viewport (implemented), an `admin@badgersupports.org` request channel for privacy/security/geo/accessibility (**no mechanism** — a human address), "do not sell / no third-party advertising" (true by absence, no enforcing file), an accessibility statement aiming at WCAG 2.2 AA while `QUEUE.md` `CMP-4`/`CMP-5` record the statement as incomplete and the claim as unmeasured. | `repo/modules/legal.json`, `netlify/lib/auth.mjs`, `netlify/functions/api.mjs`, `repo/assets/css/fonts.css`, `QUEUE.md` (open `CMP-4`, `CMP-5` only) |
| L15 | Ownership colour: `tokens.css` §3 declares seven pairs ("the seven teams"; `training.css` says "Grey is a neutral, never a seventh hue"); `components.css` adds `--own-training` and `--own-spill` in their own `:root` blocks; `ownClass()` mints eight keys and `.own-spill` is a ninth class. The event-type tokens `--evT-*`/`--evR-*` named in `design-system.json` (six and seven) are declared nowhere in the tree; the Design System page reads swatches live and may paint nothing for them. | `repo/assets/css/tokens.css` §3, `components.css` (`:root` blocks), `repo/assets/js/ui/components.js` (`ownClass`), `repo/modules/design-system.json`, `app.js` `renderDesignSystem` |
| L16 | Two hairline tokens with different values (`--line:#E8E0D4`, `--hairline:#E6DDD0`) beside a comment saying "one border colour on this site"; `intranet.css:1-2` ship two copies of `.st-calibration{color:#123456}`, the deliberate break `gates/cal_editable.mjs` injects; `intranet.css:9` states a cream that no longer matches `--cream`; `brand/BRAND-ASSETS.md` says `logoSrc()` reads `bss-logo.png` while it returns `bss-lockup-red.png`; `design-system.json` says 31 sprite icons where `index.html` has 38. | the files named |
| L17 | Duplicate base declarations across sheets: `.card` (components + intranet ×3 + base), `.btn` (five sheets), `.chip` (twice in `components.css` alone), `.frow` (twice in `components.css`), `.wiz-q` (four base rules in `components.css` plus a media override), `.empty`, `.toast`, `.tile`, `.seg`, `.sk`, `.vh` ×3 plus `.sr-only`, `.skip-link` ×2, `.msg-error`/`.msg-ok` ×2, `.form-error` ×2; no shared table component; 249 hex literals outside `tokens.css` (142 in `intranet.css`, 93 in the Skills Guide). | `repo/assets/css/*.css` |
| L18 | `gates/ux3.mjs` checks 24-px targets (WCAG 2.5.8) while the site's own rule is 44 px; `ux3` caps findings at two or three per route; the only tier-1 contrast check is `.btn-primary`; the site-wide contrast sweep lives only in `docs/history/20260825/scripts/contrast.mjs`. Three overlays are not native dialogs and have no `showModal()` trap: `#search-ov`, `#popup-ov`, `#spot-ov`; the word `inert` appears only in prose. | `gates/ux3.mjs`, `gates/render.mjs`, `repo/index.html`, `repo/assets/js/ui/components.js` (`dialog()`) |
| L19 | Document rot to record, not to fix: `docs/CHECKS.md` counts (33/7/12 vs 37/8/14); `docs/WORK.md` STATE dated 18 Aug; `tools/rekey_plan.md`, `tools/rekey_export.py`, `tools/fast_gates.sh` (the whole `/gates` command), `gates/leaks.mjs` (named by `ops/publish.mjs`), `gates/_timing/`, `ops/_probe_homeport.mjs` (the "full proof" in `HOME-RECOVERY.md`) are referenced and absent; `gates/measured.json` measures a deleted file; `QUEUE.md` lists `DEF-A607` open while `WORK.md` records it closed 15 Aug; `_skel/report.json` is the opening baseline, not the close; `.claude/README.md` describes a skills folder and a rules file that do not exist. | the files named |
| L20 | Search: the overlay indexes `modules/changelog.json` for every member (the module's `adminOnly: true` is read by nothing; the page bounces non-admins on arrival), indexes the hidden `design-system` module, and keeps hidden links searchable by design. Gated modules are protected because `ensureData()` routes them through `moduleContent`. | `app.js` (`buildSearchIndex`, `GATED_MODULE`, `renderChangelog`), `repo/modules/registry.json`, `ops/publish.mjs` (`GATED_MODULES`) |
| L21 | Client-only gates that the code itself documents as presentation: `mayEditPage()` (super + not signin), `canTouchArea()`, the `superOnly` pane filter, `isAdmin()` redirects — the server is the gate in each case; verify each server counterpart refuses. `adminSaveArea` is the one `area`-tier action. | `app.js` (search each name), `netlify/functions/api.mjs` |
| L22 | The sign-in reply carries a `token` field documented as "a placeholder, not a credential"; `bsi_remember` sits in `localStorage`; the Mock persists everything under `bsi_mock_v5` in `localStorage` (demo only — confirm the published bundle strips the Mock; `ops/build_public.mjs` says it does). | `docs/RUNBOOK-backend.md`, `app.js`, `ops/build_public.mjs` |
| L23 | Images are accepted by data-URL prefix (`data:image/jpeg;base64,` / PNG for overrides), not by content; caps 24,000 / 260,000 characters; four allowed remote hosts; announcements accept Drive links only. Override images live in `kv` as `ovimg:<key>` with the key from the client. | `netlify/lib/store.mjs` (`checkImage`, `IMG_HOSTS`), `netlify/actions/content.mjs` (`adminSaveOverrides`) |
| L24 | Three field registries, not one: `netlify/lib/fields.mjs` (roster, 27 descriptors on 28 Aug — `docs/ARCHITECTURE.md` still says 24), `RES_COLS` (45 columns on 28 Aug — the doc says 41) in `content.mjs`, `EV_COLS` in `events.mjs`. Four multi-step flows share no code. Edit keys are hand-typed, seven derived from data, 39 colliding (14 Aug). | `docs/ARCHITECTURE.md` §2–3, §7; the files named |
| L25 | `ops/audit.mjs` once signed in to the **live** site and locked the seeded director out of production (25 Aug) — the reason it now starts its own rig. Treat every script that takes `SITE` as live-by-default until you have read its default. | `ops/audit.mjs` header, `ops/browser_check.mjs`, `ops/make_admin.mjs` |
| L26 | Three ids sit in `kv.overrides.blocks.hidden` (`pane:areapages`, `pane:trainingcontent`, `doc:handbook`) — a hide applied through the page editor on 31 Jul that any rebuild of those screens could silently lose; DBGIT-1 rules the two panes and the card deleted. Find the renderer that honours `blocks.hidden`, every place the two pane ids and `doc:handbook` are named, and say what the site shows if the row is lost. | `app.js` (`ADMIN_PANES`, `renderAdmin`, the hidden-blocks read), `gates/routes.json`, `gates/route-exemptions.json`, `ops/override_keys.mjs`, `QUEUE.md` DBGIT-1 |
| L27 | The privacy notice (`legal`, minted 2.0 on 9 Aug) and the SPILL AI-use policy (`spill-ai-use`, 1.0 on 25 Aug) were reworded in the files after minting without a version change; members see the minted text, and the site adopts a shipped notice only through the admin notice pane's "adopt the shipped notice" action, which re-mints at the same version and re-prompts nobody (`_run/db-to-git-20260828/REPORT.md` §5). Confirm the mechanism on the local rig (`notice_versions`, `notice:current:*` in `kv`, the sha256 compare) and say whether a text change without a version change should ever re-prompt. | `netlify/actions/*.mjs` (the notice actions), the `notice_versions` migration, `repo/modules/legal.json`, `repo/modules/spill-ai-policy.json`, `app.js` (the notice pane) |
| L28 | `DATA.contacts.contacts = SRV_CONTACTS` and `DATA.linkRegistry = ch.linkRegistry` replace the shipped list wholesale when a database copy exists, so rows shipped after a director's save never reach the live site (the three SPILL contacts and five SPILL links shipped 24 Aug were invisible until the copies were deleted on 28 Aug). No gate can see it — the folded preview has no database copy. Design question for `14`: an id-keyed merge, or the file as the only list with the editor writing in the file's shape. Observation 214. | `app.js` (search both assignments), `netlify/actions/content.mjs` (`contacts_list`, `linkRegistry`) |
| L29 | `adminSaveOverrides` runs `String(raw)` over the links, icons and styles buckets alike (`content.mjs`, the loop after the C5 merge); styles are objects, so every style a director saved since 7 Aug was stored as `"[object Object]"` — the three live rows were exactly that before the cleanup. DBGIT-2. Reproduce on the local rig and check the Mock's mirror of the loop. Observation 216. | `netlify/actions/content.mjs` (`adminSaveOverrides`), `app.js` Mock (`adminSaveOverrides`), `QUEUE.md` DBGIT-2 |
| L30 | Requirement notes exist twice on the training page: in the training plan (edited on the Training admin pane, `kv.training_plan`) and as in-page edits (`req:*:note` overrides). The page shows the edit, the pane shows the plan; a director editing the pane sees no change on the page. The cleanup set the plan notes to the page's words; the two-layer shape remains. | `app.js` (`req:` keys, `hydrateReqs()`), `netlify/actions/*.mjs` (`training_plan`) |
| L31 | The live event types (`craftnight`, `dogsoncall`, `navigatinghousing`, `spill`, plus Workshop, Tabling, Social, Training, Meeting, Outreach) are not the code's defaults (`craft`, `peergroup`, `hub`, `sstraining`, …), with different ids for Craft Night and SPILL, so no check tests the taxonomy production runs — the class of the 25 Aug SPILL-training-empty defect. Unruled; a separate change to both halves plus the demo events. | `app.js` (`DEFAULT_TYPES`), `netlify/actions/events.mjs` (`EVENT_TYPES_DEFAULT`), the demo events under `ops/` |
| L32 | The payroll address is a literal in `help.json` (`sections[0].go[0].href`) and `jobaids.json` rather than a `ref` lookup into the link registry, and `gates/drift.mjs` reports it (P1, non-blocking). The proper fix is a `ref` for help-page buttons, as `links.json` items already have. | `repo/modules/help.json`, `repo/modules/jobaids.json`, `gates/drift.mjs`, `repo/modules/links.json` (the `ref` shape) |

## Appendix B — the brief, verbatim (Nicholas, 28 August 2026)

The coverage index in §5 maps every section below to where it is answered. §7's acceptance criteria
bind; this appendix governs intent. One typo carried as written: "Monstreat" means Montserrat.

> **MASTER PROMPT — Badger Supports Intranet Comprehensive Overnight Audit**
>
> **Purpose.** Conduct a deep, comprehensive, read-only audit of the entire Badger Supports Intranet. Treat this as an overnight, long-running review. Thoroughness is more important than speed. Do not stop after finding obvious issues. Continue systematically until you have examined the application from as many relevant technical, security, usability, operational, and user perspectives as reasonably possible. The goal is not to make changes tonight. The goal is to determine: 1. What currently works. 2. What does not work. 3. What works technically but is poorly designed. 4. What is fragile, inconsistent, duplicated, or difficult to maintain. 5. What security, privacy, permissions, or data-integrity risks exist. 6. What edge cases have not been adequately handled. 7. What users are likely to misunderstand or struggle with. 8. What functionality appears incomplete, misleading, or disconnected. 9. What should be redesigned rather than patched. 10. If the Intranet were being designed from scratch today, what architecture, systems, components, workflows, and design patterns should be used instead. 11. How the existing Intranet can realistically move toward that better state without unnecessarily rebuilding things that already work well. Produce a master audit and implementation plan that another developer could use to systematically improve the Intranet.
>
> **1. NON-NEGOTIABLE: READ-ONLY MODE.** This audit is strictly read-only. You may inspect: source code · application structure · routes · components · styles · assets · configuration · schemas · database structures · authentication logic · authorization logic · API integrations · dependencies · build configuration · deployment configuration · logs that are already available · documentation · design-system files · existing tests · comments · Git history where useful · existing Badger Supports design materials · the current deployed/preview application where available. You may run safe, non-destructive tests when necessary to understand behavior. You must NOT: edit files · commit changes · push changes · merge branches · create pull requests · modify databases · modify production or preview data · change configuration · change environment variables · change DNS · modify authentication accounts · change permissions · send emails or notifications · submit real forms · create or delete real records · alter deployments · install or upgrade dependencies · perform destructive security testing · attempt to bypass authorization in a way that could alter or expose real user information · make any irreversible change. If a test would require changing persistent state, document the test instead of performing it. Do not "fix something quickly" during the audit. Every discovered issue belongs in the audit report and implementation plan.
>
> **2. START BY UNDERSTANDING THE SYSTEM.** Before evaluating individual pages, build a complete mental model of the Intranet. Inventory the application. Identify: frameworks · libraries · hosting · build process · deployment process · authentication · authorization · data storage · APIs · external services · environment/configuration structure · routes · pages · reusable components · shared utilities · design-system components · user roles · permission levels · administrative functionality · data models · forms · imports/exports · file handling · search · filtering · reporting · logging · analytics · error handling · responsive behavior · accessibility infrastructure · testing infrastructure · backup/recovery assumptions. Create a system map before drawing major conclusions. Determine how data and permissions flow through the application. Where possible, trace: User → Interface → Component → Validation → Business Logic → Authorization → Storage/API → Response → Interface. Do not assume the UI accurately represents what the backend permits.
>
> **3. TEST EVERY ROUTE AND MAJOR FEATURE.** Create an inventory of every route, page, module, admin pane, modal, wizard, form, table, search interface, filter, button, menu, link, and major interactive component you can identify. For each one, determine: Does it load? Does it work? Does it behave as intended? Is the purpose clear? Are permissions correct? Are empty states handled? Are loading states handled? Are error states handled? Is invalid input handled? Is unexpected input handled? Is navigation predictable? Does browser back/forward behavior work? Does refreshing the page work? Do deep links work? Are URLs stable? Are query parameters handled correctly? Does the page work at different screen sizes? Does the user receive adequate feedback after an action? Could the user accidentally perform an unintended action? Could repeated clicking create duplicate actions? Are destructive actions clearly distinguished? Are there dead controls? Are there controls that appear interactive but do nothing? Are there features that technically work but create a confusing experience? Do not merely report "page loads." Evaluate whether the entire workflow works.
>
> **4. ROLE AND PERMISSION TESTING.** Identify every meaningful user type and permission level. Examples may include: unauthenticated visitor · regular member · volunteer · student employee · program lead · director · Executive Team member · administrator · Super Admin · specialized program roles. Use the actual implementation as the source for what roles exist. For every significant feature, build a permission matrix: Feature | Role | View | Create | Edit | Delete | Administer | Expected? | Issue. Check both: UI permissions (what does the interface display?) and actual authorization (what does the application/backend permit?). Do not assume hiding a button constitutes authorization. Look specifically for: privilege escalation · role confusion · stale permissions · orphaned accounts · inconsistent permission checks · client-side-only restrictions · predictable identifiers · unauthorized direct-route access · admin functionality exposed through ordinary routes · APIs that trust the client · inconsistent Super Admin protections · permissions inherited in unexpected ways. Document concerns without performing destructive exploitation.
>
> **5. AUTHENTICATION AND SESSION SECURITY.** Review the complete authentication lifecycle. Evaluate: sign-in · sign-out · password handling · password reset · account creation · account activation · failed login behavior · rate limiting · session creation · session expiration · session revocation · persistent sessions · "remember me" behavior if applicable · cookies · tokens · local storage/session storage · CSRF protections where relevant · authentication state after refresh · authentication state across tabs · logout behavior · abandoned sessions · disabled accounts · role changes during an existing session · account recovery · error messages · credential exposure risks. Determine whether sensitive authentication material could appear in: URLs · logs · browser storage · client-side JavaScript · source maps · repository history · error messages · analytics · network responses. Do not reveal actual secrets in the final report. If a secret appears exposed, report its location and risk, not the secret itself.
>
> **6. SECURITY REVIEW.** Perform a defensive application-security review. Use recognized modern web-security principles, including relevant OWASP guidance, but adapt them to this application's actual architecture rather than mechanically applying a checklist. Investigate: authentication failures · authorization failures · insecure direct object references · injection risks · XSS · CSRF · unsafe HTML rendering · unsafe URL handling · open redirects · insecure file handling · path traversal · dependency risks · supply-chain concerns · exposed secrets · unsafe API configuration · permissive CORS · security headers · CSP · clickjacking · information disclosure · verbose errors · debug functionality · source-map exposure · insecure caching · session handling · token storage · insecure defaults · insufficient validation · mass assignment · prototype pollution where relevant · unsafe serialization · race conditions · replay/double-submit behavior · rate-limit gaps · denial-of-service opportunities that can be identified safely · privilege boundaries · administrative interfaces · auditability of privileged actions. Do not perform destructive penetration testing. For security findings, distinguish: Confirmed vulnerability from Potential vulnerability requiring controlled verification from Security hardening recommendation. Do not exaggerate findings.
>
> **7. PRIVACY AND DATA-MINIMIZATION REVIEW.** Determine what information the Intranet collects, displays, stores, transmits, exports, or logs. For each category of information, ask: Why is it needed? Who can see it? Who can modify it? How long does it need to exist? Is it duplicated? Is it displayed unnecessarily? Could less information accomplish the same purpose? Could sensitive information appear in logs? Could exports expose more information than expected? Could search reveal information a user otherwise cannot access? Could URLs expose private information? Could browser history expose private information? Pay particular attention to Badger Supports' role as a non-clinical peer-support organization. The Intranet should not casually become a repository for: clinical information · diagnoses · treatment information · unnecessary health disclosures · crisis narratives · unnecessary personnel information · credentials · recovery codes · secrets. Flag designs that encourage users to store information the organization does not need.
>
> **8. DATA INTEGRITY.** Test the assumptions behind application data. Look for: duplicate records · conflicting IDs · stale references · orphaned records · invalid relationships · missing required fields · inconsistent field formats · unexpected null values · duplicate submissions · race conditions · partial saves · failed saves · interrupted workflows · import errors · export errors · timezone issues · date-boundary issues · fiscal-year issues · sorting problems · inconsistent capitalization · inconsistent role names · invalid status transitions · deleted records still referenced elsewhere · archived records appearing active · canceled records affecting totals · calculations that depend on UI state · client/server disagreement · caches becoming stale. For every important workflow, ask: What happens if this operation succeeds halfway? and: What happens if the user repeats this operation?
>
> **9. EDGE-CASE TESTING.** Be deliberately adversarial about ordinary user behavior. Consider: empty strings · whitespace-only values · very long text · emojis · apostrophes · quotation marks · ampersands · slashes · Unicode · unusual names · duplicate names · identical records · extremely large numbers · zero · negative values · decimal values · unexpected dates · leap years · daylight-saving changes · expired dates · dates far in the future · very old dates · malformed URLs · broken images · missing assets · slow connections · failed requests · partial responses · offline behavior · rapid clicking · double clicking · repeated submission · opening multiple tabs · simultaneous editing · refresh during a workflow · closing a modal midway · navigating away with unsaved information · browser back button · direct deep linking · bookmarks · expired sessions · role changes · deleted referenced users · empty databases · unusually large datasets. Do not assume "users won't do that."
>
> **10. USER EXPERIENCE AUDIT.** Evaluate the Intranet as if you were: 1. A brand-new Badger Supports volunteer. 2. A student employee on their first day. 3. A returning student leader. 4. A program lead trying to complete a task quickly. 5. A director managing multiple responsibilities. 6. An administrator. 7. A Super Admin. 8. Someone who uses the Intranet only occasionally. 9. Someone using a phone. 10. Someone under time pressure. 11. Someone unfamiliar with Badger Supports terminology. For every page ask: What is this page for? Would a new user understand that? What is the primary action? Is that action visually obvious? What should the user do next? Is unnecessary information competing for attention? Does the page expose implementation details users do not need? Are labels understandable? Is terminology consistent? Does the interface require institutional knowledge? Does it rely on Nicholas or another experienced leader explaining how it works? Could the interface itself provide the necessary context? Identify workflows where institutional knowledge is functioning as undocumented software.
>
> **11. INFORMATION ARCHITECTURE.** Review the entire navigation and content structure. Ask whether information is located where users would naturally expect it. Review: primary navigation · secondary navigation · directorate pages · resources · people · training · competencies · compliance · events · governance · administrative functions · reporting · job aids · initiatives · legal information · style/design resources · program documentation · help content. Identify: duplicate destinations · overlapping modules · ambiguous categories · pages with multiple purposes · buried functionality · unnecessary pages · pages that should be combined · components that should be shared · features that should become global services rather than page-specific implementations.
>
> **12. DESIGN SYSTEM AUDIT.** Study the existing Badger Supports Design System and existing Badger Supports materials. The goal should be for the Intranet to feel like an environment built from the same visual language as Badger Supports' existing graphics and materials rather than a generic administrative dashboard with Badger Supports colors added afterward. Review: typography · More Sugar · Monstreat · Montserrat and its available weights/variations · colors · backgrounds · spacing · borders · cards · buttons · icons · illustrations · photography · patterns · hierarchy · page density · visual rhythm · component consistency. Investigate whether greater variation in backgrounds—including appropriate use of red, green, blue, neutral, and white sections—would improve visual hierarchy instead of relying heavily on solid white backgrounds. Do not sacrifice readability or accessibility for branding. Identify where the design system should provide reusable tokens/components rather than individual pages recreating styling independently.
>
> **13. ACCESSIBILITY.** Perform a detailed accessibility review informed by current WCAG expectations. Check: keyboard navigation · focus order · visible focus states · semantic HTML · headings · landmarks · labels · form instructions · error messages · screen-reader naming · icon-only controls · alternative text · decorative images · color contrast · text contrast · link distinction · color-dependent meaning · zoom · text scaling · responsive reflow · reduced motion · animation · modal focus trapping · skip navigation · tables · status messages · dynamic content · touch-target sizing. Separate automated-test findings from findings requiring manual testing.
>
> **14. RESPONSIVE AND CROSS-DEVICE EXPERIENCE.** Evaluate likely behavior at: large desktop · normal laptop · small laptop · tablet landscape · tablet portrait · common mobile widths · very narrow screens · high zoom. Look for: horizontal scrolling · overflowing tables · clipped content · inaccessible controls · overlapping elements · oversized cards · tiny controls · broken navigation · poor modal behavior · awkward whitespace · excessive vertical scrolling · important information disappearing · desktop-only assumptions.
>
> **15. PERFORMANCE.** Evaluate application performance conceptually and with safe available tooling. Review: bundle size · code splitting · lazy loading · duplicate dependencies · image sizes · image formats · caching · unnecessary network calls · repeated queries · render loops · large DOM structures · expensive filtering · unnecessary re-renders · slow search · large tables · unnecessary JavaScript · blocking resources · font loading · third-party scripts. Distinguish meaningful performance problems from micro-optimizations.
>
> **16. ERROR HANDLING AND RECOVERY.** Attempt to understand what happens when dependencies fail. Consider: authentication unavailable · database unavailable · API timeout · malformed API response · missing record · deleted record · permission denied · network interrupted · asset unavailable · image unavailable · partial data returned · stale client state · unexpected server error. Users should receive understandable guidance rather than: blank screens · endless spinners · raw exceptions · silent failures · misleading success messages. Evaluate whether errors are useful both to users and administrators.
>
> **17. AUDITABILITY AND LOGGING.** Determine whether important actions can be reconstructed later. For significant actions consider whether the system records: actor · action · target · timestamp · previous state · new state · relevant context. Pay particular attention to: role changes · permission changes · administrative changes · user creation/deactivation · imports · deletions · major configuration changes · compliance-related actions. Avoid recommending excessive logging of sensitive information. Auditability should not become surveillance.
>
> **18. MAINTAINABILITY AND TECHNICAL DEBT.** Review how difficult the system is to safely modify. Identify: duplicated components · duplicated business rules · duplicated styling · giant components · giant configuration files · magic values · inconsistent naming · scattered permission logic · scattered role definitions · scattered route definitions · duplicated status systems · duplicated validation · unnecessary special cases · dead code · abandoned features · obsolete compatibility code · undocumented dependencies · tightly coupled modules · circular dependencies · weak abstraction boundaries. Look especially for situations where changing one concept requires editing many unrelated files. Determine whether common concepts should be centralized. Examples: roles · permissions · people · program definitions · event types · status values · design tokens · navigation · forms · validation · cards · tables · modals · wizards · notifications · error handling.
>
> **19. TESTING ARCHITECTURE.** Evaluate the existing automated testing approach. Identify what should have: unit tests · component tests · integration tests · API tests · permission tests · end-to-end tests · regression tests · accessibility tests · visual regression tests. Create a recommended minimum regression suite for the Intranet. The suite should protect the workflows most likely to cause serious problems if broken.
>
> **20. "BUILD IT FROM SCRATCH" REVIEW.** After understanding the current system, temporarily ignore its implementation. Ask: If Badger Supports were commissioning this Intranet today, knowing everything we now know about its users, programs, permissions, workflows, and future growth, how should it be built? Develop a proposed architecture. Consider: frontend architecture · backend architecture · authentication · authorization · role/permission model · data model · component architecture · design system · navigation · API boundaries · validation · logging · testing · deployment · configuration · observability · backup/recovery · maintainability. Do not recommend rebuilding simply because a cleaner architecture is theoretically possible. Compare the ideal architecture against the existing system and identify: KEEP (existing systems that are sound) · REFACTOR (existing systems that work but need structural improvement) · REBUILD (systems where incremental fixes would preserve a fundamentally poor design) · REMOVE (systems that add complexity without sufficient value) · ADD (missing capabilities that should exist).
>
> **21. IDENTIFY SHARED SYSTEMS.** Pay particular attention to opportunities to aggregate or centralize modules so that one intentional change propagates consistently. For example, investigate whether the application would benefit from centralized: design tokens · typography · cards · buttons · navigation · page headers · forms · tables · modals · confirmation dialogs · empty states · loading states · error states · permissions · role definitions · program definitions · user information · statuses · validation schemas · route configuration · event information · notifications. For every proposed abstraction, explain: what is currently duplicated · why centralization would help · what should become the source of truth · what could break during migration · whether the refactor is worth doing. Do not abstract merely for the sake of abstraction.
>
> **22. RESEARCH CURRENT BEST PRACTICES.** Where useful, research current best practices for: web application security · authentication · authorization · accessibility · responsive interfaces · design systems · administrative dashboards · student/nonprofit intranets · React/frontend architecture if applicable · backend architecture if applicable · automated testing · audit logging · privacy-conscious application design. Prefer: official documentation · standards organizations · established security guidance · primary technical sources. Community sources may be useful for identifying real-world implementation problems, but distinguish community experience from authoritative guidance. Cite significant external recommendations.
>
> **23. FINDING CLASSIFICATION.** Every meaningful issue should receive: ID (Example: SEC-014, UX-022, ARCH-008) · Category (Security / UX / Accessibility / Architecture / Performance / Data / Permissions / Maintainability / etc.) · Location (Route, component, file, function, workflow, or system) · Finding (What is wrong) · Evidence (What specifically supports the finding) · Expected Behavior · Current Behavior · Impact (Why this matters) · Severity (Critical / High / Medium / Low / Informational) · Confidence (Confirmed / Strong evidence / Suspected / Requires controlled testing) · Recommendation (What should change) · Scope (Local fix / Shared component / Cross-system refactor / Architectural redesign) · Dependencies (What must happen first) · Regression Risk (What could break) · Testing Required (How the eventual fix should be verified).
>
> **24. PRIORITIZATION.** Do not create a flat list of hundreds of equally weighted issues. Prioritize findings. P0 — Immediate: serious security, privacy, authorization, or data-integrity concerns. P1 — High: major broken workflows, serious accessibility barriers, substantial permission problems, or architectural defects likely to cause failures. P2 — Medium: meaningful usability problems, maintainability problems, inconsistencies, and reliability improvements. P3 — Low: polish, cleanup, minor inconsistencies, and nonessential improvements. Also identify: quick wins · foundational changes · dependencies · changes that unlock many other improvements.
>
> **25. ROOT-CAUSE ANALYSIS.** Do not treat 20 symptoms caused by one architectural flaw as 20 unrelated problems. Group findings by root cause. For example: "Twelve pages have inconsistent buttons" may actually mean: "The application lacks a shared Button component and design token system." Prefer fixing the system that produces defects rather than repeatedly fixing individual manifestations.
>
> **26. IMPLEMENTATION WAVES.** Create a realistic migration plan. Suggested structure: Wave 0 — Immediate Risk Reduction (security, privacy, authorization, and data-integrity concerns) · Wave 1 — Foundations (architecture, shared components, design tokens, permissions, validation, error handling) · Wave 2 — Core Workflows (authentication, people, events, resources, training, compliance, and other heavily used functionality) · Wave 3 — UX and Information Architecture (navigation, page organization, terminology, responsive design, onboarding, discoverability) · Wave 4 — Administrative Systems (admin tools, Super Admin, reporting, auditing, imports, configuration) · Wave 5 — Accessibility and Quality (accessibility remediation, performance, cross-device consistency, visual regression) · Wave 6 — Cleanup (dead code, obsolete components, duplicated utilities, documentation, final consistency). Adjust these waves based on what the audit actually finds.
>
> **27. DO NOT CREATE A REWRITE TRAP.** Explicitly evaluate whether each proposed improvement can be made incrementally. Avoid recommending "Rewrite the whole application." unless evidence strongly supports it. Instead determine the safest migration path from: CURRENT STATE → INTERMEDIATE STATE → TARGET STATE. Preserve working functionality wherever practical.
>
> **28. INSTITUTIONAL CONTINUITY TEST.** Badger Supports is student-run and leadership changes regularly. Evaluate the Intranet against this question: Could a competent new student leader understand, administer, troubleshoot, and safely modify this system without relying on the person who originally built it? Flag: undocumented systems · hidden conventions · unexplained magic values · manual processes known to one person · undocumented deployment procedures · permissions requiring personal knowledge · systems dependent on personal accounts · single-person administrative bottlenecks · functionality that requires oral explanation. The target architecture should reduce dependence on any one individual.
>
> **29. OUTPUT FILES.** Do not dump everything into one enormous unstructured document. Create a clearly organized audit package such as: /audit/00-executive-summary.md · 01-system-map.md · 02-feature-inventory.md · 03-security-audit.md · 04-auth-permissions.md · 05-privacy-data.md · 06-usability-ux.md · 07-accessibility.md · 08-responsive-cross-device.md · 09-edge-cases.md · 10-performance.md · 11-maintainability.md · 12-testing-strategy.md · 13-design-system.md · 14-target-architecture.md · 15-gap-analysis.md · 16-implementation-roadmap.md · 17-master-findings-register.md · 18-regression-test-plan.md. These files are audit outputs only. Do not alter application files. If even creating audit files would violate the environment's interpretation of read-only mode, provide the same material through whatever non-destructive reporting mechanism is available instead.
>
> **30. MASTER FINDINGS REGISTER.** Maintain one consolidated register containing every actionable finding. Recommended columns: ID · Priority · Severity · Category · Area · Finding · Evidence · Recommendation · Scope · Dependency · Confidence · Effort · Status. Make this the central index connecting the detailed audit reports. Avoid duplicate findings.
>
> **31. EXECUTIVE SUMMARY.** At completion, provide a concise executive summary answering: Overall Health (how reliable and maintainable is the current system?) · What Works Well (what should be preserved?) · Biggest Risks (what deserves attention first?) · Biggest UX Problems (what most affects ordinary users?) · Biggest Technical Problems (what makes future development harder than necessary?) · Security and Privacy (are there material concerns?) · Architecture (what should be centralized, refactored, rebuilt, removed, or left alone?) · Target State (what should the Intranet eventually look like technically and experientially?) · Recommended First Move (what should be done before everything else?).
>
> **32. COMPLETION STANDARD.** Do not declare the audit complete merely because you have generated many findings. Before finishing, verify that you have examined: every discovered route · every major feature · every major user role · authentication · authorization · administrative functionality · Super Admin functionality · major forms · major data flows · search · filters · navigation · mobile/responsive behavior · accessibility · error states · empty states · security · privacy · data integrity · edge cases · performance · architecture · design consistency · testing · maintainability · institutional continuity. Maintain an audit coverage matrix. Mark areas as: Tested · Inspected · Partially tested · Unable to test safely · Not applicable. Anything that could not be safely tested should remain explicitly listed as an unresolved verification item.
>
> **33. FINAL PRINCIPLE.** Approach this as though you are responsible for designing the next several years of the Badger Supports Intranet, not merely cleaning up today's interface. Be skeptical of existing assumptions. Do not preserve something merely because it already exists. Do not replace something merely because a theoretically cleaner solution exists. Preserve what works. Simplify what is unnecessarily complicated. Centralize what should have one source of truth. Remove unnecessary duplication. Make permissions explicit. Make failures recoverable. Make important actions auditable. Make interfaces understandable without institutional knowledge. Make the system accessible. Make the architecture maintainable. Make it possible for future Badger Supports student leaders to inherit the system without depending on its original developer. Above all: AUDIT, TEST, DOCUMENT, AND PLAN. DO NOT IMPLEMENT OR EDIT THE APPLICATION.
