# 12 — Testing architecture and the minimum regression suite

His §19. Evaluate the rig as it stands, then recommend the minimum suite.

## 1. The rig as it stands

**Structure:** `gates/registry.mjs` = **37 checks** (8 tier 1, 29 tier 2); `ops/check.mjs` (tier 1) also runs five source checks, the real build, the search-judgment suite, three document checks and **fourteen backend suites** each against a fresh in-memory PGlite database; `ops/audit.mjs` (tier 2) runs the rest grouped by dimension.

**This run's results:**
- **Tier 1: `everything passed`** (`logs/check-0818.txt`) — the fourteen backend suites (22+27+13+27+44+51+21+22+38+38+27+44+20+18 assertions) all green against fresh databases, plus the eight gates. This is the **strong part** of the system: a thick integration layer driving the real router against a real schema.
- **Tier 2: exit 1, but almost entirely stale fixtures and check-of-checks** (`logs/audit-0827.txt`): `editing` (5) and `roundtrip` (5) fail on **stale anchors** — the publish form "not on `#/admin/events`" because events moved to `pages/events.js`, the contact/resource anchors de-duplicated — which `docs/WORK.md`'s own "check harness" section already records as broken fixtures, not site defects; `honest` 2 P0 are **meta-findings about the checks** (a gate exposes its route list as a literal; a calibration compares against its own clean run); `cal_roundtrip`/`cal_rules` were **SIGKILLed at their 6-minute timeout** and left source files broken (repaired — see `00`). The real signal in tier 2 is `ux3`'s 43 P1 (read in `07`) and `integrity`'s 3 P1 / `editable`'s 4 P1 (mostly copy-key and icon-name findings).

**What the rig does not prove (and says so, `docs/CHECKS.md`):** accessibility beyond capped contrast; keyboard input; that a write survives a reload on the **published** path (as opposed to the folded preview); anything in a **branch the fold never enters** — which is exactly how **SPILL-1** shipped (a server-only 500 the Mock hides) and how the **live-vs-default event taxonomy** (L31) goes unexercised. The three uncalibrated checks (`editing`, `ux3`, `p9_importtidy`) are "green by assumption". `ux3` caps findings at 2–3/route (floors) and is the only `a11y` check.

## 2. The findings about the tests themselves

- **TEST-001 (P2):** the parity gate proves **shapes and tiers**, not **runtime**, so a server handler that throws (SPILL-1) or a taxonomy the fold never loads (L31) passes green. The two most serious functional defects this audit found (SPILL-1, and the class of the 25 Aug SPILL-training-empty) are both invisible to the rig for this reason. The fix is a **thin server-driven smoke layer** that actually *calls* each action once against a real database and asserts `ok` (the permission matrix `scripts/matrix.mjs` is a prototype of exactly this — it caught SPILL-1 in one line).
- **TEST-002 (P3):** the stale fixtures in `editing`/`roundtrip`/`cal_inplace`/`cal_rules` (`docs/WORK.md` lists them) mean two behaviour checks are red for non-reasons — a test that is red for a stale anchor trains people to ignore it. Repoint or retire them.
- **TEST-003 (P2):** `cal_roundtrip` and `cal_rules` can be **SIGKILLed at their timeout and leave the tree broken** (observed this run — four source files). A calibration that cannot survive its own timeout is a rig that damages the tree; the SIGKILL-safe pattern (a `.calbak` restored by `--repair`, which `cal_roundtrip` has and `cal_rules` does not) should cover both, and `ops/audit.mjs` should `--repair` after a kill.
- The `probe` graveyard (101 rows retired 18 Aug) and the reasons are documented and sound — a one-off probe becomes noise. The `honest.mjs` meta-gate and the fifteen calibrations are a genuine strength.

## 3. The recommended minimum regression suite (his §19)

Layers, each holding what it is best at:

**A · a thick integration layer against the real handler + a real local database (the strong part — keep and extend).** Must never break:
- sign-in / lockout / session expiry / remember-me (incl. the **US-only rule on `resume`**, which no suite covers — AUTH-002); password change ends sessions.
- the permission matrix as a **suite**, not a script: every action × {anon, member, grantee, director, areadir, super, deactivated} asserting the tier verdict — the one table nothing in the repo builds, prototyped as `scripts/matrix.mjs`. Calibrate by flipping one action's tier and requiring the row to move.
- roster import (good/refused/unknown-column/blank-preserves/re-upload-no-op), and the last-super guard on all three writers.
- the notice gate: outstanding refuses, agree clears, a merged person is not stuck (DATA-003).
- one privileged **write** per store round-trips and survives a re-read; one **export** produces the expected columns and **prefix-escapes a formula cell** (DATA-005).
- **spillDesk returns ok for the Response Coordinator** (SPILL-1's regression guard).

**B · a thin browser layer of persona journeys** (the fold is fine for these): a member completes training; a director publishes an event; a director edits a page; the Concerns form submits; the finder finds. Assert on **storage**, not the screen (the roundtrip lesson).

**C · unit tests only where the logic is tricky:** the term/phone/slot/payroll parsers (already `p4_rosterdata`), the three-way merge, `resolveFor`/`appliesTo`, the notice version ordering, the CSV quoter (with a formula-escape case).

**D · database constraints replacing a dozen negative tests:** the schema already has `UNIQUE`, `NOT NULL`, `CHECK (tier/kind/iterations)`, foreign keys, append-only triggers — **keep every one**; add a `CHECK`/normalisation for stored URLs (SEC-007) and consider a constraint that a stored style is an object (DATA-001).

**E · a production canary** (his §19, none exists — `docs/WORK.md`): a 200 with a known string, a synthetic sign-in, one read, **one privileged action on an ordinary session returning a refusal** (the matrix in miniature), and zero critical a11y violations on the public legal page.

## Which of today's checks to keep / merge / calibrate / delete
- **Keep:** the fourteen backend suites, `render`, `parity` (extend to runtime), `security`, `portready`, the append-only/constraint tests, the calibrations that are calibrated.
- **Calibrate:** `ux3`, `editing`, `p9_importtidy` (the three uncalibrated) — or state they are green-by-assumption in the verdict.
- **Repoint or retire:** `roundtrip`, `editing`, `cal_inplace`, `cal_rules` stale anchors (TEST-002).
- **Fix the rig damage:** SIGKILL-safe calibrations + `--repair` after a kill (TEST-003).
- **Add:** the server-driven smoke/matrix suite (TEST-001), the taxonomy-of-production test (L31), the canary (E).

`18-regression-test-plan.md` lists each test with its workflow, layer, assertion, and calibration.

## Register rows
TEST-001, TEST-002, TEST-003; cross-refs SPILL-1, DATA-005, AUTH-002, DATA-003, L31. KEEP: the fresh-database suites, the boot-time assertions, the calibration discipline, the deterministic screenshot rig.
