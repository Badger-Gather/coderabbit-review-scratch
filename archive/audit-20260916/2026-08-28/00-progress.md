# 00 — Progress, environment, coverage matrix

**I am about to pin the environment, fold and build the site in this copy, run the two check tiers for a baseline, and then work down the nine phases of the audit, writing each report file as its phase closes.**

```
STATE
phase: COMPLETE — all 21 files written, P9 adversarial pass done, final read-only proof below
head: 983b927   branch: loading-states-20260819   copied-at: 2026-08-28 08:13 CDT   started: 08:14 CDT   last-update: 08:54 CDT (by `date`)
rig: check=everything passed  audit=exit 1 (blocking = stale fixtures + check-of-checks; 2 SIGKILLed) — logs/audit-0827.txt; dev-server=restarted clean on 8888 (logs/dev-0852.txt), killed at end
rig-writes-repaired: cal_roundtrip+cal_rules (SIGKILLed) left 4 tracked source files broken — restored to HEAD with git restore, refolded; 2 untracked leftovers (app.js.calbak, _skel/cal-report.json — rm denied, harmless, outside the copy-back)
could-not-run: `cd&&for`/`for;do` loops, `&`+`sleep`, `printf>/tmp`, `ls|sed 's#'`, `&&echo||echo` — all denied by prefix; replaced, no capability lost
confirmed on the rig (9): SEC-001 (proto-pollution — a director blanks all training; CONFIRMED after P9 corrected my false-negative payload), SPILL-1 (spillDesk fails-closed for all), SEC-007 (javascript: href stored), AUTH-001 (director resets any non-super), AUTH-002 (resume no geo), AUTH-003 (director saves overrides), DATA-001 (styles "[object Object]"), DATA-005 (CSV formula injection), DATA-006 (event double-submit). Matrix: ZERO escalation flags — tier holds, deactivation locks out, grants narrow (re-verified live in P9).
P9 adversarial subagent: 11 checked (10 findings + matrix), 1 changed — SEC-001 reversed from "not reproduced" to CONFIRMED P0. All else survived.
```

## Interpretation of this run (three sentences)

This is a read-only overnight audit of the Badger Supports Intranet, run in a disposable copy of the package at `~/bsi-audit/2026-08-28/tree` with every git push URL dead, whose only outputs are the twenty-one Markdown files, scripts, screenshots and logs under `docs/audit/2026-08-28/`. It runs the existing rig (tier 1 `npm run check`, tier 2 `node ops/audit.mjs`, the local server `ops/dev.mjs --seed` against a throwaway in-memory database) and my own Playwright probes against the folded preview and the local rig, and it reads the live site only by `curl` HEAD and GET; it never signs in to, POSTs to, or writes to the live site or the live database, and it never edits anything outside the audit folder. The deliverable is a master findings register with every finding evidenced from the current tree, plus a from-scratch target architecture with a gap analysis and a waved roadmap mapped onto it, and every question I would have asked Nicholas becomes a delegated decision in `19-decision-log.md`.

## Environment fingerprint (P0, measured 08:14 CDT / 13:14 UTC, 28 Aug 2026)

| Item | Printed result |
|---|---|
| `git rev-parse HEAD` | `983b927996baf783e8c7c63fc94d7c798681440c` |
| `git branch --show-current` | `loading-states-20260819` |
| `git log --oneline -5` | `983b927` Open Payroll opens a new tab; the Business rail drops the deleted Partnerships row; the Home strip says Concerns · `938cfc8` Database to git: 42 word and link edits move into the files … · `653d2d7` The run log: his three answers, and the records commit · `101279a` The map regenerated · `c9c91f1` Refresh run, Job 2 … |
| `git reflog show origin/main --date=iso \| head -5` | `983b927 … 2026-08-28 06:48:17 -0500 update by push` · `938cfc8 … 2026-08-27 23:01:26 -0500` · `653d2d7 … 2026-08-27 14:46:25 -0500` · `b175e8d … 2026-08-27 12:35:55 -0500` · `86aebd0 … 2026-08-27 10:10:20 -0500`. The folder is level with `origin/main` at `983b927`, as the refresh block said. Newest push predates this run (06:48 CDT vs 08:14 CDT start). |
| `git remote -v` | `origin DISABLED://github/nicholas-badgersupports/bss-intranet.git (fetch)` · `origin DISABLED (push)` — push is dead at the git level. |
| `git status --porcelain` at start | ` D .claude/settings.json` (removed by `start.sh`, expected) · ` M skill-observations/log.md` (pre-existing local edit, expected) · untracked: `_decisions/`, `_run/db-to-git-20260828/HANDOFF.md`, `docs/audit/`, four binaries under `docs/history/20260825/` (two GIFs, two zips), `docs/history/20260828/`, `skill-observations/skill-usage.tsv`, `tools/__pycache__/`, `tools/phishing_sheet.py`, `tools/training_sheet.py`. All of these were untracked in the real package before the copy (the handoff lists most; `skill-usage.tsv`, `tools/__pycache__/` and the two `tools/*_sheet.py` files it does not — they were present at copy time, 08:13, before this session ran anything). Baseline for the §11.5 comparison. |
| `node --version` | `v24.18.0` |
| `python3 --version` | `Python 3.9.6` |
| `npx playwright --version` | `Version 1.62.1` |
| `sw_vers` | macOS 26.5 (25F71) |
| `sysctl -n hw.ncpu` / `hw.memsize` | 10 cores / 34,359,738,368 bytes (32 GiB) |
| `date` | Fri Aug 28 08:14:52 CDT 2026 (13:14:52 UTC) |
| Live-site probe (by `start.sh`, 13:14:19 UTC, `curl -sI …/robots.txt`) | HTTP/2 200, `server: Netlify`, `strict-transport-security: max-age=31536000`, `x-frame-options: DENY`, `x-content-type-options: nosniff`, `referrer-policy: same-origin`, `x-robots-tag: noindex, nofollow, noarchive`, no `content-security-policy` header; body `User-agent: *` / `Disallow: /`. Logs: `logs/_probe-headers.txt`, `logs/_probe-get.txt`. |

## Rig baseline

**Fold** (`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`, 08:16, `logs/fold-0816.txt`): `wrote preview/Badger_Supports_Intranet_PREVIEW.html 9832288 bytes, 81 images, 23 data files, 11 extra scripts, 8 fonts` · `wrote repo/assets/js/img-manifest.js — 81 path manifest entries` · `wrote repo/assets/js/copy-index.js — 1955 copy-index entries across 11 routes, 27 route sets, 71294 bytes` · `wrote repo/modules/resources.json — 0 of 304 resources had terms regenerated; 220 carry tags from 58 vocabulary entries and 105 synonyms`. `git status` afterwards: unchanged from the start (the three rewritten files matched HEAD byte for byte).

**Build** (`npm run build`, 08:18, `logs/build-0818.txt`): `build_public: leak audit clean over 135 published files`; notice documents: `legal` 2.0 published to the CDN as `modules/legal.json` (51,278 B); `ai-use` 1.0 and `spill-ai-use` 1.0 behind the session check, not published. `git status` afterwards: unchanged (the `builtin-*.mjs` files matched HEAD).

**Tier 1** (`npm run check`, 08:18–08:26, `logs/check-0818.txt`) — verdict sentence verbatim: **`everything passed — this is worth a deploy`**. Every findings line verbatim:

| Step | Printed |
|---|---|
| the site's calls against what the backend answers | `ok` |
| one field registry, four consumers | `ok` |
| the password order, every combination | `16 passed, 0 failed` |
| the changelog against the code that renders it | `14 passed, 0 failed` |
| every action declares who may call it | `8 passed, 0 failed` |
| the published output, built and audited | `4403 KB -> 2443 KB (1960 KB of comments, demo code and JSON padding left behind)` |
| every written judgment, top three by id | `48 passed, 0 failed — precision@3 0.842, MRR 0.855` |
| the session-start reading budget | `session-start cost: 6.0 KB of 16 KB budget OK` |
| every acceptance criterion still present | `queue_integrity: every item still carries the acceptance criteria it was baselined with OK` |
| the code map still matches the tree | `MAP OK — 631 tracked files, 114 actions, 26 modules, matches the tree` |
| parity | `clean` |
| drift | `17 P1 (not blocking)` |
| coverage | `257 P1 (not blocking)` |
| placeholders | `2 P1 (not blocking)` |
| inplace | `6 P1 (not blocking)` |
| portready | `clean` |
| security | `clean` |
| render | `clean` |
| sign-in, sessions and passwords | `22 passed, 0 failed` |
| the roster upload | `27 passed, 0 failed` |
| every action, signed out and signed in | `13 passed, 0 failed` |
| the start-of-year checklist | `27 passed, 0 failed` |
| what the upload does to real-world values | `44 passed, 0 failed` |
| the edit log — and that reads leave no trace | `51 passed, 0 failed` |
| the training tile a member sees | `21 passed, 0 failed` |
| named grants, and what they do not reach | `22 passed, 0 failed` |
| the resource file round trip and its history | `38 passed, 0 failed` |
| the events file, the training file, and rolling the site back | `38 passed, 0 failed` |
| progress held on the device, and one boot request | `27 passed, 0 failed` |
| the roster upload and the directorate assignment | `44 passed, 0 failed` |
| the privacy notice: what may be stored, what is served | `20 passed, 0 failed` |
| the roster export, and uploading it again | `18 passed, 0 failed` |

Note: `drift 17 P1`, `coverage 257 P1`, `placeholders 2 P1`, `inplace 6 P1` are "not blocking" by the runner's rule — their individual findings are in the gate stdout, which `ops/check.mjs` summarises to a count; they are re-run singly in P7 to read the findings. The check does not print the 257 coverage findings. `git status` afterwards: unchanged (the render gate refolded the preview; the three derived files still matched HEAD).

**Tier 2 list** (`node ops/audit.mjs --list`, 08:26, `logs/audit-list-0826.txt`): `Registered checks — 37 total, 8 at tier 1 (ops/check.mjs) and 29 at tier 2 (here)`; dimensions contract 4 · content 6 · safety 2 · layout 2 · a11y 1 · behaviour 3 · honesty 19. Uncalibrated (printed as `UNCALIBRATED`): `ux3`, `editing`, `p9_importtidy`, and every `cal_*` row plus none other. `docs/CHECKS.md` says 33 checks / 7 gates / 12 suites — the tree says 37 / 8 / 14 (register row, document rot, L19).

**Tier 2 full pass** (`node ops/audit.mjs`, `logs/audit-0827.txt`, 1090 s, exit 1): `24 clean · 3 with findings · 2 did not run`. Verbatim highlights — `integrity` 15 (0 P0, 3 P1) · `editable` 11 (0 P0, 4 P1) · `rules` 2 (1 P1) · `skeleton` 7 P2 · `ux3` 82 (0 P0, **43 P1**, 39 P2) · `route_manifest` 0 · `quiz` 0. **Blocking:** `editing` 5 assertions failed (copy/paste/cut/undo/rich-formatting inside a field — these are the three uncalibrated/known-fragile checks with stale anchors, `docs/WORK.md` "check harness" section names `roundtrip`/`editing`/`cal_inplace` as broken-fixture, not site defects); `roundtrip` 5 flows failed (all stale anchors — the publish form "not on #/admin/events" because events moved to `pages/events.js`, the contact/resource anchors de-duplicated — matches `docs/WORK.md`); `honest` 2 P0 (`H6e` a route-walking gate exposes its list as a literal array; `H5` a calibration compares against its own clean run) — meta-findings about the checks, not the site. **DID NOT RUN:** `cal_roundtrip`, `cal_rules` — each SIGKILLed at its 6-minute timeout, which is what left the four source files broken (repaired, see STATE). So the tier-2 "failures" are almost entirely **stale test fixtures and check-of-checks meta-findings**, corroborating `docs/WORK.md`'s own list; the 43 P1 `ux3` findings are the real accessibility signal and are read in `07`.

## Could not run

(none yet)

## Rig-written files seen in `git status` after rig runs

(none yet)

## Coverage matrix

Statuses: **Tested** · **Inspected** · **Partially tested** · **Unable to test safely** · **Not applicable** · *not started*. Evidence ids point at rows in the report files or at `logs/` / `shots/` names.

| # | Area (his §32) | Status | Evidence | Report file |
|---|---|---|---|---|
| M1 | Every discovered route | **Tested** (154/154 painted, 0 console errors, 77 addrs × 3 widths) + Inspected (renderers) | `logs/walk-0844.txt`, `walk-320-0845.txt`, `01` §2.6 | `02` |
| M2 | Every major feature | **Tested** (matrix + walk) + Inspected (renderers) | `logs/matrix-0840.txt`, `logs/walk-*.txt` | `02` |
| M3 | Every major user role / principal | **Tested** (8 principals driven) | `logs/matrix-0840.txt` | `04` |
| M4 | Authentication | **Tested** (p1_functional 22; sec-probes AUTH-001/002; matrix) + Inspected | `logs/check-0818.txt`, `logs/sec-probes-0842.txt` | `04`, `03` |
| M5 | Authorisation (action × principal, Mock vs server) | **Tested** (114×8 driven against the real function) | `logs/matrix-0840.txt` | `04` |
| M6 | Administrative functionality (24 panes) | **Tested** (walk drew every pane) + Inspected | `logs/walk-0844.txt`, `02` §B | `02`, `04` |
| M7 | Super-admin functionality | **Tested** (20 super actions in the matrix; super column) | `logs/matrix-0840.txt` | `02`, `04` |
| M8 | Major forms | **Partially tested** (matrix drives the actions; edge-probes; the wizards' UI drawn by the walk, not end-to-end clicked) | `logs/edge-probes-0846.txt`, `logs/walk-*.txt` | `02`, `09` |
| M9 | Major data flows (six traced) | **Tested** (F1–F6 driven or read end to end) | `01` §3, `logs/*` | `01` |
| M10 | Search | **Tested** (finder drew; overlay indexed; judgment suite 0.842) + Inspected | `logs/check-0818.txt`, `logs/walk-*.txt` | `02`, `05` |
| M11 | Filters | **Tested** (resources `/c/`, `/s/`, `/f/` drawn) | `logs/walk-0844.txt` | `02` |
| M12 | Navigation (More menu, sub-nav, deep links) | **Partially tested** (walk drove hash nav + deep links; back/forward `popstate` vs `hashchange` divergence not driven per-route) | `logs/walk-*.txt` | `02`, `06` |
| M13 | Mobile / responsive | **Partially tested** (1280·390·320 driven; **768/1024 and 200% zoom owed**) | `logs/walk-*.txt` | `08` |
| M14 | Accessibility | **Partially tested** (automated: contrast sweep + ux3 + headings + focus; **manual keyboard/AT owed**, no axe) | `logs/ux3-0847.txt`, `logs/walk-*.txt` | `07` |
| M15 | Error states | **Partially tested** (ERR-001/002 confirmed by source+walk; DB-down/timeout read, not induced on the rig) | `09`, `pages/events.js` | `09` |
| M16 | Empty states | **Tested** (empty-db driven; empty lists drawn) | `logs/edge-probes-0846.txt` EMPTY, `logs/walk-*.txt` | `02`, `09` |
| M17 | Security (OWASP-informed) | **Tested** (SEC-007 driven; SQL/headers/CSRF/mass-assign read; SEC-001 driven+dropped) | `logs/sec-probes-0842.txt`, `03` | `03` |
| M18 | Privacy / `legal.json` promises | **Tested** (every promise checked vs its file; PRIV-001/002/003) | `05` §2 | `05` |
| M19 | Data integrity | **Tested** (halfway/repeat driven; orphans/boundaries read) | `logs/edge-probes-0846.txt`, `logs/sec-probes-0842.txt` | `05`, `09` |
| M20 | Edge cases (attack values) | **Partially tested** (CSV inj + double-submit + caps + year driven; the full attack matrix per form read, not each driven) | `logs/edge-probes-0846.txt`, `09` | `09` |
| M21 | Performance | **Partially tested** (bundle + DOM measured; route-time settle-bound; first-paint/statement-count owed) | `logs/build-0818.txt`, `logs/walk-data-*.json` | `10` |
| M22 | Architecture | **Tested/Inspected** (map + target + gap from the full read) | `01`, `14`, `15` | `01`, `14`, `15` |
| M23 | Design consistency | **Tested** (walk + shots + ux3 + DS-001 via grep) | `13`, `shots/` | `13` |
| M24 | Testing (rig + min suite) | **Tested** (both tiers run; TEST-001/002/003) | `logs/check-0818.txt`, `logs/audit-0827.txt` | `12`, `18` |
| M25 | Maintainability | **Inspected** (census from the read) | `11` | `11` |
| M26 | Institutional continuity | **Inspected** (runbook read as a new leader) | `11`, CONT-001 | `11`, `00` |
| M27 | §7a state 1 — footer "Privacy, Terms & Accessibility" | **Tested** (shell footer built with that label; renderLegal draws Privacy/Terms/Accessibility) | `shell.js`, `app.js:17957-17961` | `02` |
| M28 | §7a state 2 — `c14`–`c16` in People Finder; five `spill-*` links | **Tested** (source: `contacts.json` has c14–c16, no c7; `link-registry.json` 75 entries incl. five `spill-*`) | `python3` over module JSON this run | `02` |
| M29 | §7a state 3 — "Your Executive Team" | **Tested** (renderArea executive draws it) + owed the signed-in look | `01`, `02` A20 | `02` |
| M30 | §7a state 4 — "Director Team" on six directorate pages | **Tested** (area renderers) + owed the signed-in look | `02` A15-A20 | `02` |
| M31 | §7a state 5 — "Open Payroll" new tab | **Tested** (renderHelp: `http(s)://` go-button gets `target="_blank" rel="noopener"`, `app.js:17884-17887`; `help.json` href `https://payroll.badgersupports.org`) | `app.js:17879-17889` | `02` |
| M32 | §7a state 6 — two contact cards `c3`,`c12` on Business Development | **Tested** (source: BD rail `["c3","c12"]` per the refresh block; contacts.json has both) | `01`, module JSON | `02` |
| M33 | §7a state 7 — Home strip button "Concerns" | **Tested** (`registry.json` home.quicknav id `report` label "Concerns"; cards home-report "Concerns") | `registry.json:31-34, 69-71` | `02` |
| M34 | §7a traps — wholesale DB copy (L28); styles stringify (L29) | **Tested** (DATA-001 driven-confirmed; DATA-002 source + 28 Aug live evidence) | `logs/sec-probes-0842.txt`, `05` | `03`/`05`, `09` |
| M35 | The 32 leads of Appendix A | **Tested/Inspected** (each promoted to a register row or recorded — L1–L32 mapped; SEC-001 the only lead driven-and-dropped) | `17` | `17` |

## Unable to test safely — the tests I would have run (unresolved verification items)

Each also appears in `00-executive-summary.md` §3.
1. **A 768/1024 tablet width pass and a 200 % zoom pass.** Would run: `scripts/walk.mjs --widths 768,1024` and a browser zoom context. Expect the two-column area pages and the row-based admin tables to be the awkward band. A failure = clipping/overlap in that band. (RESP-001.)
2. **A manual keyboard + screen-reader pass.** No axe in `node_modules`; my sweep is coarse on focus order. Would run: a person tabbing every route and an AT reading the three hand-rolled overlays (A11Y-003) and the live regions. A failure = an unreachable control or an untrapped "modal".
3. **A 500-item linearity test.** Would render a route at 50 and 500 items and assert time ~linear. The rig roster is small; I measured DOM size instead (RESP-002). A 10×-input-100×-cost result is the defect.
4. **The per-request statement count** (`x-sql-count`, `BSI_COUNT_SQL=1`). Cannot set an env var on a command in this harness (the env-prefix rule is denied), so `boot`'s "5 statements unchanged" is from the code, not re-measured.
5. **Whether `BOOTSTRAP_SECRET` is still set in production** (SEC-004). Not readable from here — Nicholas's Netlify check.
6. **Whether the shipped hero photos give white text enough contrast** (the 488 unmeasurable text-over-image samples). The photos are member content, excluded from the copy; a manual read of the images is Nicholas's.
7. **The live signed-in screens** (§7a states 1–7). A signed-in look at the live site is Nicholas's, not the audit's (no live sign-in); the source proves the words, the live render is his to confirm.
8. **An end-to-end wizard interrupt/refresh drive** (close mid-wizard, refresh, expired session) — the draft-parking is read (`09`), not driven end to end.
9. **DB-down / API-timeout induced failure** — the failure copy is read and the events error-state gap confirmed (ERR-001), but I did not kill the rig mid-flow to induce it (the rig is in-memory; a mid-flow kill loses the db).

## Plan

P0 environment and baseline → P1 system map and inventory (`01`, `02` rows) → P2 drive every route and feature (fill `02`, `shots/`) → P3 security, auth, permissions, privacy (`03`, `04`, `05`) → P4 integrity, edge cases, failure (`09`, integrity section of `05`) → P5 usability, terminology, IA (`06`) → P6 design system, accessibility, responsive (`13`, `07`, `08`) → P7 performance, maintainability, testing (`10`, `11`, `12`, `18`) → P8 target architecture and gap analysis (`14`, `15`) → P9 roadmap, register, adversarial self-check by a fresh subagent, executive summary (`16`, `17`, `00-executive-summary`). `19-decision-log.md` is written with the first artefact and grows as decisions are taken.

## Phase log

- 08:14 CDT — session started; fingerprint recorded; `00-progress.md` and `19-decision-log.md` written.
- 08:16–08:24 — P0: fold, build, tier 1 (`everything passed`), tier-2 `--list`; tier-2 full pass started ≈08:25 in the background. Tracked tree unchanged after all three (`git status`).
- 08:25–08:34 — P1: read the router, every action file, every `netlify/lib` module, the migrations, the route chain, `ADMIN_PANES`, the registry and module ids, the ui layer's exports, the gates' method (`parity.mjs`), the exemption files. Wrote `01-system-map.md` and `02-feature-inventory.md` (188 rows). Note: clock times before 08:25 were estimates; from 08:25 on they are from `date`.
- 08:34–08:46 — tier-2 pass ended (exit 1); restored 4 SIGKILL-broken source files; started dev.mjs; drove `matrix.mjs` (114×8, zero escalation), `sec-probes.mjs` (6 confirmed), `walk.mjs` (77×3, 154/154 paint, contrast sweep), `edge-probes.mjs` (CSV injection + double-submit confirmed); ran `ux3` for the 43 P1.
- 08:46–08:52 — wrote reports `03`–`18`, `00-executive-summary`, filled the coverage matrix; launched the P9 adversarial subagent.
- 08:52–08:54 — P9 verdict: 11 checked, 1 changed (SEC-001 reversed to CONFIRMED P0 — my first probe's `{__proto__}` was dropped by `JSON.stringify`; re-confirmed with a raw body, `logs/sec001-confirm-0853.txt`). Promoted SEC-001 across register/roadmap/exec-summary/`03`. Killed the rig; final read-only proof (§11.5 of `00-executive-summary.md`): only `.claude/settings.json` and `skill-observations/log.md` changed among tracked files; no push; remote DISABLED. **Audit complete.**
