# 15 — Gap analysis: KEEP · REFACTOR · REBUILD · REMOVE · ADD

His §20. Every subsystem in `01-system-map.md` appears exactly once, with the register ids that justify its placement and the safest CURRENT → INTERMEDIATE → TARGET path (his §27 — no rewrite trap).

## KEEP (sound — do not touch beyond bug fixes)
- **The action router + boot-time `assertTiers`/`assertGrants`.** The permission matrix (`04`) proves the tier system holds with zero escalation; the assertions make a whole class un-deployable. Register: the matrix's zero flags. *The best mechanism in the system.*
- **The append-only consent tables** (`acceptances`, `notice_versions`, DB triggers). A consent record that can be edited is not one.
- **The fresh-database backend suites** (fourteen, all green tier 1). The strong test layer (`12`).
- **The deterministic screenshot rig** (`_run/shots.mjs`, clock+random pinned).
- **The immutable versioned cache + publish-by-push** (`10`, confirmed on the live edge).
- **The one-request stamp-conditional `boot`** (`10`).
- **The preferences discipline** — iron rule 5 enforced by mechanism, not habit (`05`).
- **The edit-log redaction + router-written logging** (`05`).
- **The image-as-Drive-link choice, the `onerror`→initials fallback, the sentinel-value roster handling, the calendar-date validation, the merge/orphan handling** (`09`).
- **The visual identity** — Baloo 2 / Caveat / campus icons / dot ground / ownership colour / photo bands (`13`). *Preserve as-is.*
- **The runbook and the admin-dashboard how-to** (`11`).
- **The three-tier + grants + `profile.area` + `spillRole` model** — the right shape; do not add a fourth tier (`14`).

## REFACTOR (works, needs structural change — finish the transition)
- **Front end: two layers → one.** Port each legacy `renderXxx` string screen onto the component layer + router, deleting `intranet.css` page by page. Blocked by **Batch 0 (re-key the overrides)** so a rebuilt screen cannot orphan an edit. CURRENT: legacy paints most screens; INTERMEDIATE: re-key ships, then screens port one batch at a time (each leaves the site working); TARGET: one rendering path. Register: PERF-001, MAINT-003, the component duplication (`13`).
- **The Mock: hand-mirrored → generated** from the server schema. This is the single highest-leverage correctness change — SPILL-1, the taxonomy gap and DATA-001's Mock half all come from hand-mirroring. CURRENT: `parity.mjs` checks shapes/tiers; INTERMEDIATE: add a runtime smoke (TEST-001) so a server-only throw fails; TARGET: generate the Mock. Register: SPILL-1, TEST-001, ARCH-L31.
- **Routes: 6+ lists → one manifest.** CURRENT: the gates read `routes.json`, the app reads its own chain; INTERMEDIATE: derive `routes.json` from the app's table (or vice versa); TARGET: one table all read. Register: MAINT-003, L1, IA-L3.
- **Field registries: share the generator** across roster/resources/events (three registries stay, one pattern). Register: MAINT-003, DATA-005.
- **Design tokens: five `:root` blocks → `tokens.css`**, strays folded in as `intranet.css` shrinks. Register: DS-001, DS-002, L15/16/17.
- **The file-vs-database seam: wholesale replace → id-keyed merge** (or file-only). The one data-model change. Register: DATA-002, DBGIT-1.
- **Wizards: six flows → one `wizard()`.** Register: MAINT-003.
- **Permission expression: consolidate** the client predicates + Mock position into a generated registry (the *behaviour* is correct, so this is maintainability). Register: MAINT-003, AUTH-003.

## REBUILD (incremental fixes would preserve a poor design)
- **`app.js` as one 33,716-line file** is the one place where incremental patching preserves a poor structure — but the rebuild is exactly the REFACTOR above (extract the Mock, port screens), so it is *scheduled as refactor*, not a from-scratch rewrite. There is **no subsystem that forces a ground-up rewrite** — a genuinely good sign for a five-week codebase. The prompt allows "rewrite the whole application" only where the evidence forces it; **the evidence does not force it here.**

## REMOVE (complexity without value)
- `sheetUrl` action + `sheet_url` store (MAINT-002).
- `logout` from the rate limiter's `ALWAYS` (MAINT-001).
- The `--evT-*`/`--evR-*` token references in `design-system.json` (DS-001) — declared nowhere.
- The dead controls on the weekly view ("Edit Meeting" unwired, "Open Agendas" `href="#"`, IA-L3), and the un-routed weekly view (give it a route or remove the chip).
- The two hidden signpost panes + handbook card expressed as a fragile kv row (DBGIT-1 — audited, not built).
- ~25 `Code.gs` comments and the dead Apps-Script branch in `parity.mjs`; `.claude/README.md`'s description of a non-existent skills folder (DOC-001, CONT-001).

## ADD (missing capabilities)
- **A server-side URL guard** on area cards (SEC-007) — the missing sixth writer.
- **`personRow` in place of `personOf`** (SPILL-1) — the SPILL desk.
- **A geo check on `resume`** (AUTH-002).
- **Reset-code expiry + a target-tier rule** (AUTH-001).
- **A CSV formula-escape** in the one shared quoter (DATA-005).
- **A CSP** (report-only first, SEC-008) and a **request id** (ERR-002).
- **A global client error handler** + rendering the events error state (ERR-001, ERR-002).
- **Export events in the edit log** (AUD-001).
- **An idempotency key on create actions** (DATA-006).
- **A production canary + a server-driven matrix suite** (TEST-001, `12`).
- **An operator-transfer document** (CONT-001).
- **A terminology gloss** for new members (UX-TERM).

## No rewrite trap (his §27)
Every REFACTOR above has a CURRENT → INTERMEDIATE → TARGET with the site working at each step, and every one is blocked only by **Batch 0 (re-key)** where it touches rebuilt markup. Nothing here is "rewrite the app". The two structurally hardest items — extract the Mock, and generate it — are both *unlocks* (they make every later port and every parity guarantee cheaper), so they come early in `16`.
