# 11 — Maintainability, technical debt, and institutional continuity

His §18 (debt), §28 (continuity). The overriding fact: this is a **two-design-system, two-front-end-layer** codebase mid-transition, and most of the debt is the transition not yet finished — which the code itself documents honestly.

## 1. The one-concept-many-files census (his §18) — MAINT-003

| Concept | Lives in | Cost |
|---|---|---|
| Routes | `route()` chain, `routeTable()`, `registry.json`, `ADMIN_PANES`, `gates/routes.json`, six gate `ROUTES` lists, `route-exemptions.json`, `ops/_probe_q35_1.mjs` (a hand copy the doc names) | A new address is ~4–8 edits; the repo has shipped screens no gate walked (L1). |
| Permissions | 5 server tiers + 6 grants; client `isAdmin`/`isSuper`/`mayEditPage`/`canTouchArea`/`superOnly`; the Mock's **positional** gate (a string literal `parity.mjs` keys on) | Correct (the matrix proves it) but spread; the Mock's "position is the permission" is a genuine landmine — rewording one `if (!rec.admin)` line silently reclassifies every handler after it. |
| Field registries | three, not one: `fields.mjs` (27, roster), `RES_COLS` (45, resources), `EV_COLS` (19, events) + `WK_COLS`/`TX_COLS`/`RL_COLS`; each mirrored in the Mock | The "one registry" rule is true of one domain of three (`ARCHITECTURE.md` §3 says so). |
| Wizards | four independent step flows (tour, training track, start-of-year, roster import) + the `wizard()` primitive + the Home `arr-ov` hand-rolled flow (whose step line reads "Step 2 of 6" where the component's reads "Step 2 Of 6") | `docs/ADMIN-DASHBOARD.md` explicitly warns "do not write a second one"; there are already six. |
| Status / taxonomy | event types/roles in both halves (the live taxonomy ≠ the code defaults, L31); training status; account active/tier | The live-vs-default taxonomy split (L31) means **no check exercises production's taxonomy** — the class of the 25 Aug SPILL-training-empty defect. |
| Tokens | five `:root` blocks across two files; 249 hex literals outside `tokens.css` (L17); two hairline tokens with different values (L16); `--evT-*`/`--evR-*` declared nowhere (DS-001) | See `13`. |

## 2. Duplication and dead code (his §18)

- **The Mock ↔ server mirror** is the largest duplication: every backend rule exists twice (server module + Mock in `app.js`), kept in step by `parity.mjs` (shapes/tiers only, not runtime — which is exactly how SPILL-1 and the events-taxonomy defect slipped through). This is inherent to demo mode and the two halves; extracting the Mock (`ARCHITECTURE.md` §5 step 1) is the way out.
- **Dead / vestigial:** `sheetUrl` action + `sheet_url` store (reads a row nothing writes — MAINT-002); the exported-but-unrouted weekly view (`#/events/weekly` → "Event Not Found", L3); the `arr-ov` "Show Me Around" Home spotlight (unreachable by ruling); `adminWithdrawEvent` is the client's un-hide path, so it is **duplication not dead code** (it calls the same `setEventHidden` as `adminHideEvent`); `completeRequirementGuard` in the Mock with no server counterpart (L9); `AREA_OWN_CARDS = false` disables a whole editor whose action still accepts (SEC-007). `logout` in the rate limiter's `ALWAYS` is a dead name (MAINT-001).
- **Obsolete compatibility:** ~25 comments still name `Code.gs` (`ARCHITECTURE.md` §1 says fix them in the session that opens them); `index.html:34` rule 2 still says "Code.gs"; `parity.mjs` carries a whole dead Apps-Script branch.
- **Magic values:** `_run/phaseC-refusals.md` records 219 hand-typed CSS values at 372 sites; 249 hex literals outside the token file.

## 3. Giant files
`app.js` 33,716 lines (2.1 MB); `content.mjs` 2,714; `pages/events.js` 3,606; `intranet.css` 7,360. The admin dispatcher (24 panes, ~5,260 lines) and the Mock (~6,600 lines) are inside `app.js`. The prompt's own warning — "find things by string, the admin dispatcher has been mis-anchored by line number before" — is the lived cost of the file's size.

## 4. Institutional continuity (his §28) — CONT-001

Could a competent new student leader inherit this without the original builder? **Partly.** The strong parts:
- `docs/RUNBOOK-backend.md` is written for exactly that reader and is genuinely good on cost, sign-in, the roster, and deploying.
- The checks encode the hard-won lessons; the boot-time assertions make a whole class of mistake impossible to deploy.
- `docs/ADMIN-DASHBOARD.md` is a real how-to.

The gaps a new leader hits (each a continuity finding):
- **Single-person bottlenecks:** the push is one person's (`CLAUDE.md` rule 6); `BOOTSTRAP_SECRET`, the Netlify account, the GitHub org, `admin@badgersupports.org`, the Drive folders and `WALL_NOTES_URL` are all tied to accounts the runbook names but a successor cannot reach without a handover. The runbook does not list "who owns what account and how to transfer it" (CONT-001).
- **Undocumented conventions the code assumes:** the Mock's "position is the permission"; the ADMIN-TEXT marker split; the fold's generosity (inlined data hides missing-data branches); "a check's result is its stdout"; the two-design-system load order. A new leader who does not know these ships a green build that is broken (the whole `skill-observations` log is the record of learning them the hard way).
- **The runbook's own rot:** it says `~90 seconds` for a check that takes ~300 s, and "14 steps" for a start-of-year that is now six sheets (DOC-001).
- **`.claude/README.md` describes a skills folder and a rules file that do not exist** (L19) — a new leader reading it is misled on day one.

**CONT-001 (P2):** the system is inheritable *by someone who reads the six docs and the code carefully*, but the account ownership, the unwritten conventions, and the doc rot mean a handover needs a written "operator transfer" note (accounts, secrets, the conventions above) that does not exist. This is the highest-value continuity fix and it is a document, not code.

## Register rows
MAINT-001, MAINT-002, MAINT-003, CONT-001, DOC-001, PERF-001; cross-refs SPILL-1, DS-001, L31. KEEP: the boot-time assertions, the runbook, the admin-dashboard guide, the fresh-database suites (`12`).
