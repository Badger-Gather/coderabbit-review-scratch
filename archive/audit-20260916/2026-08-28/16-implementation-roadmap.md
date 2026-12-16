# 16 — Implementation roadmap

His §26, adjusted to what was found. Waves are ordered so **something real ships early** (a wave that produces only tooling ships nothing). Every item names its register id, its dependencies, what it unlocks, and the safest CURRENT → INTERMEDIATE → TARGET. Quick wins are marked ⚡, foundations 🧱, unlocks 🔓.

**The DBGIT items (§7a) are audited, never built** — they appear as roadmap items with their `QUEUE.md` acceptance quoted byte-identical, mapped onto the target, but this run writes no code for them.

## Wave 0 — Immediate risk reduction (security, privacy, authorisation, data integrity)
Order so the highest-severity, lowest-effort confirmed defects ship first.
1. ⚡ **SPILL-1** — `personOf` → `personRow` in `spillDesk` (one word). CURRENT: the SPILL desk 500s for everyone; TARGET: the Response Coordinator's desk works. Unlocks nothing; costs nothing; ships a broken feature fixed. *Regression: a server-driven suite case (TEST-001 in miniature).*
2. ⚡ **SEC-007** — run `normalizeWebUrl` over an area card's `url` on the server (both halves), and `safeHref` at render. Stored javascript: → refused. *Depends on nothing; the URL rule already exists in `weburl.mjs`.*
3. **AUTH-001** — reset-code expiry (migration + `verifyPassword`) and a target-tier rule (super, or self-service, for a target above member). *Cross-system; both halves + a suite case.*
4. ⚡ **AUTH-002** — apply the geo rule in `resume` (state it once in `auth.mjs`, call from both). *Both halves.*
5. ⚡ **DATA-001 / DBGIT-2** — store a style value as an object, both halves. **`QUEUE.md` DBGIT-2 acceptance, byte-identical:** *"`ops/p2_smoke.mjs`-style probe: save a style object, `overrides` returns the object; the calibration fails on the pristine tree and passes on the fixed one; `parity` clean."* Mapped onto `14`: the target keeps a styles bucket but typed. *Confirmed this run (`logs/sec-probes-0842.txt`).*
6. ⚡ **DATA-005** — prefix-escape a formula cell (`= + - @ \t`) in the one shared `csvCell`. Every export safe at once.
6a. ⚡ **SEC-001 (P0)** — refuse a non-identifier key (`__proto__`, `constructor`, `prototype`) before every body-keyed write (`plan[id]`, `store[key]`, `e.add`), and build merged maps with `Object.create(null)`/`Map`. One `isSafeKey` helper. Confirmed on the rig (`logs/sec001-confirm-0853.txt`): today any director can blank the whole org's training. *Regression: a suite case posting `"__proto__"`.*
7. **SEC-004** — Nicholas checks whether `BOOTSTRAP_SECRET` is still set in production and deletes it if so (his action, not code).
8. **SEC-008** — a report-only CSP in `netlify.toml`. Ships a header; measures before enforcing.

**Wave 0 ships real member-facing safety** (a working SPILL desk, no stored-XSS, correct consent geo, no silently-corrupted styles, safe exports) — not tooling.

## Wave 1 — Foundations 🧱🔓 (the unlocks that make everything after cheap)
1. 🔓 **Batch 0 · re-key the overrides** (`docs/WORK.md`) — the prerequisite for every screen port. CURRENT: 3,894 hand-typed keys, 39 colliding; TARGET: permanent `screen:section:field` keys with an append-only alias map. Nothing else in Wave 2+ can safely start until this ships.
2. 🔓 **Extract the Mock** behind the `api()` contract (`ARCHITECTURE.md` §5 step 1) — unlocks the front-end port and halves the parity risk.
3. 🔓 **Generate the Mock from the server schema** (or, as an intermediate, add a runtime smoke suite, TEST-001) — so SPILL-1/ARCH-L31/DATA-001's-Mock-half class cannot recur. *Unlocks: parity by construction.*
4. 🧱 **One route manifest** the gates+shell+router read (MAINT-003, L1) — unlocks safe screen moves.
5. 🧱 **ERR-002 / request id** — a request id in every response and a global client error handler; render the events error state (ERR-001). *Unlocks operable failures and canary observability.*
6. 🧱 **AUD-001** — export events in the edit log.

## Wave 2 — Core workflows
- Port screens onto the component layer + router, one batch at a time (each leaves the site working), starting with the heaviest/most-edited (Home is done; then People/roster, then the finder). Deletes `intranet.css` page by page. Register: MAINT-003, PERF-001, RESP-002.
- **DATA-006** — idempotency on create actions (events, announcements, shoutouts) as those screens port.
- **DATA-002 / DBGIT-1's data-model half** — the file-vs-database seam becomes an id-keyed merge as the contacts/links editors port. **`QUEUE.md` DBGIT-1 acceptance, byte-identical:** *"`gates/routes.json` no longer lists the two panes; `render` walks clean; the Executive page shows no handbook card with the hide removed; `npm run check` identical to pristine except the map."* (DBGIT-1 is the pane deletion; audited, not built.)
- **RESP-002 / PERF-002** — a shared list/table-of-rows component with pagination for the heavy panes.

## Wave 3 — UX and IA
- **UX-TERM** — a terminology gloss for new members; one name per thing.
- **IA-L3** — give the weekly view a real route; wire or remove its dead controls.
- **UX-CAP-1** — align the shoutout caps and report a server trim.
- Split `#/module/legal` into three routes with the jump list as index (`06`).
- **PRIV-002** — exclude gated/hidden modules from the member search index.

## Wave 4 — Administrative systems
- **AUTH-003** — decide (Nicholas): raise `adminSaveOverrides` to super, or record it interface-only.
- Consolidate the permission expression into a generated registry (MAINT-003).
- **ARCH-L31** — reconcile the live-vs-default event taxonomy (both halves + demo data) and add the production-taxonomy test.
- **MAINT-001/002, DS-001/002, MAINT-L32** — the dead-code and quick-win cleanups (⚡ MAINT-L32 payroll `ref` can ship any time).

## Wave 5 — Accessibility and quality
- **A11Y-001** — darken the muted-on-blue-tint token.
- **A11Y-004** — name the finder chevrons.
- **A11Y-005** — `scroll-margin-top: var(--sticky-h)` on focus targets.
- **A11Y-002** — an `h1` on the Skills Guide.
- **A11Y-003** — convert the three hand-rolled overlays to native `<dialog>` + `showModal()`.
- **TEST-003** — SIGKILL-safe calibrations + `--repair` after a kill.
- A manual keyboard/AT pass and the tablet/print widths (owed verification items).
- The production canary + zero-critical-a11y on the public legal page.

## Wave 6 — Cleanup
- **TEST-002** — repoint the stale `roundtrip`/`editing`/`cal_inplace`/`cal_rules` anchors.
- **DOC-001, DS-002** — regenerate the doc counts into `MAP.md`; strike the stale `Code.gs`/`.claude/README.md`/runbook figures; **PRIV-003** — strike the Google-fonts sentence from the notice.
- **CONT-001** — the operator-transfer document (Nicholas supplies the account details).

## Every register id is scheduled or named as not-scheduled
Scheduled above: SPILL-1, SEC-007, AUTH-001/002/003, DATA-001/002/003/005/006/008, SEC-002/003/004/008, SEC-CSRF, AUD-001, ERR-001/002, PRIV-001/002/003, A11Y-001..005, DS-001/002, RESP-001/002, PERF-001/002, MAINT-001/002/003, MAINT-L32, TEST-001/002/003, CONT-001, UX-TERM, UX-CAP-1, IA-L3, ARCH-L31, DOC-001, DBGIT-1/2.
**Not scheduled, with reason:** A11Y-FP-1 (confirmed false positive), RESP-001 (coverage gap, an owed verification item), DBGIT-1/DBGIT-2 (audited only, per §7a — the roadmap carries them but this run builds nothing). *(SEC-001 was moved from here into Wave 0 after the P9 adversarial pass reproduced it.)*
**Ordered so something real ships early:** Wave 0 is all member-facing safety fixes, not tooling.
