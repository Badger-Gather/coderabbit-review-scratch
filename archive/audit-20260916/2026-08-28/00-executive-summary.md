# 00 — Executive summary

One page on the health of the Badger Supports Intranet, from an overnight read-only audit of the tree at `983b927` (28 August 2026). Every claim traces to a file+line, a rig command, or a screenshot in this package; the register (`17`) is the index and every detailed report links to it.

## The nine questions (his §31)

**Overall health.** Good, and better than a five-week codebase built by many sessions has any right to be. The core is sound: the permission system holds under direct attack (I drove all 114 actions × 8 principals against the real function and found **zero privilege escalation**), the data model is real tables + typed accessors, consent is append-only, the tests are a genuine integration layer against fresh databases, and the caching/deploy design is textbook. Tier-1 checks pass; the tier-2 "failures" are almost entirely stale test fixtures and check-of-checks, not site defects. The problems are a small number of specific, mostly one-line defects — and one broken feature — not structural rot.

**What works well (preserve).** The action router with boot-time tier/grant assertions (the best mechanism in the system); the append-only consent tables; the fourteen fresh-database suites; the one-request `boot`; the immutable versioned cache + publish-by-push; the preferences discipline (no behavioural tracking, enforced by mechanism); the edit-log redaction; the Drive-link image choice; the hand-built visual identity (Baloo 2 / Caveat / campus icons / ownership colour). Keep all of it.

**Biggest risks.** Three findings are P0 (immediate) — all confirmed on the rig, all small fixes, all reachable by an authenticated **director** (an insider in a ~40-person org): (1) **Prototype pollution** — any director can post `{"__proto__":{"off":true}}` to the training-plan save and **silently blank every member's training** for the life of the function instance (SEC-001; a never-targeted member's list went 2→0 when I drove it); (2) **a `javascript:` URL stored on a directorate-page card** — stored XSS that reaches a super session when a super clicks (SEC-007); (3) **a director resetting any member's or another director's password**, code returned in clear, no expiry — account takeover (AUTH-001). Then at P1: **the SPILL Response Coordinator's desk is broken on the live server** — a one-word typo (`personOf` for `personRow`) makes it fail for everyone, and the demo hides it so no check caught it (SPILL-1); and **a director can save site-wide page wording** though the UI shows the pencil to supers only (AUTH-003). All confirmed on the rig; all small fixes.

**Biggest UX problems.** The Response Coordinator sees "Something went wrong" where their desk should be (the SPILL bug). Two dead controls on the weekly-events view. A handful of institutional words ("directorate", "PSG", "SPILL") with no gloss for a new member. None is systemic — the copy is deliberately curated.

**Biggest technical problems.** One 33,716-line `app.js` mid-transition between two front-end layers and two design systems; the Mock hand-mirrored against the server (which is how the SPILL bug and the events-taxonomy gap hid); one concept living in many files (routes in 6+ lists, three field registries, six wizards). These make future work slower — but the transition is real and half-finished, not abandoned, and **nothing forces a from-scratch rewrite.**

**Security and privacy — material concerns?** Yes, but bounded and fixable: prototype pollution (SEC-001), the stored-XSS (SEC-007), the password-reset takeover (AUTH-001), CSV formula injection in every export (DATA-005), no CSP on the live site (SEC-008), the sign-in path's cost and repeatable per-address lockout (SEC-002), no request-body size limit (SEC-003). Every one is reachable only by an authenticated director or member — there is no anonymous-attacker hole — and the tier system itself holds (the matrix found zero escalation). Privacy is mostly strong — no clinical boxes, disciplined preferences, append-only consent — with two real gaps: the member directory ships payroll-hours and PSG slots to every member on every load (PRIV-001), and no bulk export is logged (AUD-001).

**Architecture — what to centralise/refactor/rebuild/remove/leave.** Leave the router, the consent tables, the suites, the cache, the identity. Refactor (finish the transition): the two front-end layers into one, the hand-mirrored Mock into a generated one, the 6+ route lists into one, the token blocks into `tokens.css`, the file-vs-database seam into an id-keyed merge. Rebuild: nothing from scratch (the `app.js` monolith is scheduled *as* the refactor). Remove: `sheetUrl`, the dead weekly-view controls, the phantom `--evT-*` tokens. Add: a server URL guard, the SPILL fix, a geo check on `resume`, reset-code expiry, a CSV escape, a CSP, a request id, a global error handler, export logging, a production canary, and an operator-transfer note.

**Target state.** The current architecture with the transitions finished and the ~15 gaps closed: one rendering path, a generated Mock so the demo cannot diverge from production, one route table, one permission registry, typed `kv` accessors, a report-only-then-enforced CSP, and a server-driven regression matrix. Experientially: the same friendly tracker, with the SPILL desk working, no dead controls, a terminology gloss, and coloured section grounds (contrast-checked) for hierarchy.

**Recommended first move.** Ship Wave 0 — the confirmed small safety fixes — in one publishable batch, led by the three P0s: refuse a `__proto__`-shaped key before the training-plan write (SEC-001), validate the area-card URL on the server (SEC-007), and gate the password reset by target tier (AUTH-001, which also wants a reset-expiry migration). Add the SPILL one-word fix (SPILL-1), the `resume` geo check (AUTH-002), the typed styles store (DATA-001), and the CSV formula escape (DATA-005). Most are one line each; together they close every confirmed member- and org-facing risk this audit found, and none touches the architecture.

---

## Morning report (his §11)

### 1. What was examined
- **Environment pinned** (`00-progress.md`): `983b927`, level with `origin/main`; the last push (06:48 CDT) predates this run.
- **Rig run:** tier 1 `everything passed` (14 backend suites + 8 gates); tier 2 exit 1 (24 clean; the 3 blocking are stale fixtures + check-of-checks; 2 SIGKILLed, which damaged 4 source files — restored). `ux3` 43 P1 read.
- **Driven against the real function (not the Mock):** the **permission matrix** — 114 actions × 8 principals, 912 cells (`logs/matrix-0840.txt`); **eight exploit probes** (`logs/sec-probes-0842.txt`) + a corrected SEC-001 re-drive (`logs/sec001-confirm-0853.txt`); **six edge-case probes** (`logs/edge-probes-0846.txt`).
- **P9 adversarial self-check:** a fresh-context subagent re-drove the ten highest-priority findings + the matrix negative against the tree and the rig. **11 checked, 1 changed:** it caught that SEC-001 had been wrongly recorded "not reproduced" (my probe's payload was dropped by `JSON.stringify`); I re-confirmed the corrected exploit myself and promoted SEC-001 to P0. Everything else survived.
- **Drove every screen in the browser:** 77 addresses × {1280, 390, 320}, signed in as a director — 154/154 paint, **zero console errors**, a **site-wide contrast sweep** (`logs/walk-*.txt`, `shots/`).
- **Read** the router, all four action files, all ~24 `netlify/lib` modules, the eleven migrations, the route chain, the admin dispatcher, the registry, every module JSON, the ui layer, the gates, and the six governing docs.
- **Result:** ~48 register findings (3 P0), of which **9 confirmed on the rig**, 1 confirmed false positive; the rest source-verified or measured.

### 2. Every decision taken on your behalf (full entries in `19-decision-log.md`)
1. Untracked files present at copy time were treated as pre-existing, not this session's, and not opened (reversible: compare `status-at-start.txt`).
2. Denied compound-shell forms were replaced by single commands, not worked around (no capability lost).
3. The tier-2 pass was run once; its SIGKILL-damaged source files were restored to HEAD with `git restore` (the alternative — `--repair` — could re-run for minutes).
4. "Every route" = every address the code serves, not just the 71 in the gate manifest.
5. Screenshots at four widths for all, wider set for the worst offenders (not eight widths everywhere).
6. Un-reproducible leads recorded as "requires controlled testing" with the test written out, never silently dropped. *(SEC-001 I first recorded "not reproduced" from a probe whose payload `JSON.stringify` dropped; the P9 adversarial pass caught it and I re-confirmed it as a real P0 — the process worked as intended.)*

### 3. Unable to test safely — what it would take
A 768/1024 tablet pass and a print pass (owed widths); a manual keyboard/screen-reader pass (no axe in the tree); a 500-item linearity measurement; the per-request statement count (`x-sql-count` needs an env var a command here cannot set); whether `BOOTSTRAP_SECRET` is still set in production (**your** Netlify check); whether the shipped hero photos give white text enough contrast (the photos are member content, not in the copy); the live signed-in screens (§7a — **your** look, listed below).

### 4. What failed
The tier-2 audit pass exited 1: three blocking findings that are **stale test fixtures and check-of-checks** (corroborated by `docs/WORK.md`'s own list), not site defects, and two calibrations SIGKILLed at their timeout — which left four source files broken. I restored them to HEAD and refolded; the repo source is back to `983b927` byte-for-byte.

### 5. Nothing was changed by you — measured (not asserted)

`git diff --stat` at end of run — **the only two tracked files touched, both expected:**
```
 .claude/settings.json     | 113 ---------------------------------  (removed by start.sh)
 skill-observations/log.md |  33 +++++++++++                        (pre-existing local edit)
```
No file under `repo/`, `netlify/`, `ops/`, `gates/`, `tools/` or `docs/*.md` is modified — the four source files the SIGKILLed calibrations broke were restored to HEAD (`git restore`) and the tree refolded, so `repo/` is byte-for-byte `983b927`.

`git status --porcelain` untracked: `docs/audit/` (this report, synced back), the pre-existing untracked items (`_decisions/`, `docs/history/…`, `skill-observations/skill-usage.tsv`, `tools/__pycache__/`, `tools/phishing_sheet.py`, `tools/training_sheet.py` — all present at copy time, D1), and **two rig leftovers I could not delete** (`rm` denied): `repo/assets/js/app.js.calbak` and `_skel/cal-report.json` — the SIGKILLed `cal_roundtrip`/`cal_rules` outputs; harmless, and outside the copy-back (the script returns only `docs/audit/2026-08-28/`).

`git reflog show origin/main` newest: `983b927 … 2026-08-28 06:48:17 -0500 update by push` — **predates this run's 08:14 start; nothing was pushed.** `git remote -v`: `origin … DISABLED (push)`. **No push was possible from the copy** (the push URL is dead at the git level), and the real package was never opened (the Read tool is denied its path; everything was done in `~/bsi-audit/2026-08-28/tree`).

### 6. Five things you do next
1. Read `19-decision-log.md` and reverse anything you disagree with.
2. Approve and ship the Wave-0 safety batch — the four one-line fixes plus the CSV escape — as one publishable change.
3. Check the Netlify environment: is `BOOTSTRAP_SECRET` still set? If yes, delete it.
4. Do the signed-in look this audit could not: the Home strip button reads "Concerns", Business Development shows two contact cards, Help's "Open Payroll" opens a new tab, the footer says "Privacy, Terms & Accessibility", the Executive page says "Your Executive Team" and the six directorate pages "Director Team".
5. Decide the two policy questions: should a director be able to save page wording (AUTH-003), and press "adopt the shipped notice" twice for the privacy and SPILL-AI documents (unminted since the file edits).

```
# Wave 0, once approved — the fixes, not commands to run tonight:
#   spillDesk: personOf -> personRow           (netlify/actions/content.mjs)
#   adminSaveArea: normalizeWebUrl(card.url)    (netlify/actions/content.mjs + Mock)
#   resume: apply the geoFrom() US-only rule    (netlify/functions/api.mjs + Mock)
#   adminSaveOverrides styles: store the object (netlify/actions/content.mjs + Mock)
#   csv.mjs csvCell: prefix-escape = + - @ tab  (netlify/lib/csv.mjs)
git push origin HEAD:main   # yours to run, in person, after review — a paid build
```

---

**Did this run pay for something a skill or `CLAUDE.md` should hold?** Yes — one reproduction recipe worth keeping: *a server handler that throws is invisible to `gates/parity.mjs` (shapes/tiers only) and to the fold (which hides the missing-data branch), so a one-word server typo like `personOf`/`personRow` ships green; the cheap catch is a server-driven "call every action once and assert `ok`" smoke, which found it in one line.* That is TEST-001, and it belongs in the framework's "parity is proved only on branches the rig enters" note (observation 206's neighbour).
