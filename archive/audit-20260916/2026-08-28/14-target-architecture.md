# 14 — Build-it-from-scratch: the target architecture

His §20. Ignore the implementation and ask: if Badger Supports commissioned this today — a student-run, non-clinical peer-support org, five directorates, three tiers + grants, a roster uploaded not committed, an academic year resetting 1 July, a friendly members' tracker, in-app-only notifications, one person able to publish, Netlify free/Pro, leadership changing every year — how should it be built? Then compare (`15`).

The honest headline: **the current architecture is largely the right one already.** The router with boot-time assertions, the field registry pattern, the append-only consent tables, the fresh-database suites, the deterministic screenshot rig and the "one function, one database, static front end, publish by push" shape are what a good architect would choose for this org. The target is mostly the current system with the transitions **finished** and a handful of gaps closed — not a rewrite.

## Target, subsystem by subsystem

- **Front-end architecture.** A component model with a single router and a single shell — which the `ui/` layer already is. The target is: **one** rendering path (the component layer), not two; the legacy `route()`/`renderXxx` string-painting deleted page by page as each ports; the edit layer's binding constraint (globally-unique hand-typed keys) replaced by **build-time-checked keys** (the re-key migration, Batch 0) so a rebuilt screen cannot orphan an override. No framework is needed — vanilla + a small component library is the right call for a site this size and a team that changes yearly (a framework is a dependency to inherit). Keep it classic scripts (the file:// preview constraint is real).
- **Back-end architecture.** One function is correct at this scale; the **capability modules** `ARCHITECTURE.md` §4 already implies (Accounts, People, Permissions, Training, Events, Resources, Announcements, Consent, Site content, Audit, Versioning, Year-setup) are the right grouping — adopt them as a naming/regrouping, not a split into many functions (many functions is more cold starts and more deploy surface for no benefit here).
- **Authentication / authorisation.** Keep PBKDF2 (move to Argon2id only if the threat becomes real — the per-row iteration column already allows it). Keep the cookie session, the lockout, the remember-me rotation. The target's permission model is **one explicit registry**: action → tier + optional grant, in one table, with the client reading it (no `isAdmin`/`mayEditPage` predicates that can drift from the server), and the Mock generated from it rather than hand-mirrored. Apply the geo rule in **one** place called by both `login` and `resume` (AUTH-002). Reset codes get an expiry and a target-tier rule (AUTH-001).
- **Role/permission model.** member/director/super + grants + `profile.area` + `spillRole` is the right shape — do **not** add a fourth tier (the SPILL role proves the pattern: a capability field beside the tier, not a new tier). Make it explicit and one-registry.
- **Data model.** Real tables for anything queried by more than one column (already done); the `kv` catch-all for whole-list settings (fine) **but** with typed accessors so a style is stored as an object, not stringified (DATA-001), and stored URLs are validated (SEC-007). Stable ids everywhere (already a documented discipline, `ARCHITECTURE.md` §6). The **file-vs-database-copy seam** (DATA-002) is the one data-model decision to change: either the file is the only list and the editor writes in the file's shape (through a PR/commit), or the database is an **id-keyed merge** over the file (file rows absent from the copy are appended), never a wholesale replacement. The target picks the merge, so a shipped row is never invisible.
- **Component architecture.** One `card`/`button`/`chip`/`table-of-rows`/`empty`/`loading`/`error`/`dialog`/`wizard`, all in the component layer, all used by every screen (today the legacy screens build their own). One wizard, not six (`ADMIN-DASHBOARD.md` already says so).
- **Design system.** Tokens as the single source (fold the five `:root` blocks into `tokens.css`); the Skills Guide island stays an island; the `--evT-*` parallel colour system is deleted in favour of `--own-*` (DS-001). A save-time contrast guard on any coloured ground (the theme editor's `themeContrastCheck` is the mechanism).
- **Navigation.** One route table (today six-plus copies) that the gates, the shell and the router all read.
- **API boundaries.** The `{action, ...payload}` → `{ok, ...}` contract is good and is why this is a migration not a rewrite. Keep it. Add a **request id** in every response (ERR-002, observability).
- **Validation.** One schema per shape, shared by both halves — today the shared `netlify/lib/ev*.mjs` modules do this for events and are the model; extend the pattern so the Mock is **generated** from the schema, not a hand copy (which is how SPILL-1 and the taxonomy gap hid).
- **Logging / auditability.** Keep the router-written edit log with redaction; add **export events** to it (AUD-001). Keep the append-only consent tables. Add a request id and tie `console.error` to it.
- **Testing.** The fresh-database integration suites are the strong core — keep and extend to a **server-driven permission matrix** and a **runtime smoke** (TEST-001), plus a production canary (none today). Generate the Mock so parity is by construction.
- **Deployment.** Publish-by-push with the six-path ignore rule and the immutable versioned cache is a genuinely good design — keep it. Add a report-only CSP (SEC-008). Previews before merge (already free).
- **Configuration / observability.** Names-only env (already); a one-sentence error budget and a request id; the rate limiter's honest "fails open, per-minute is the hard stop" model kept, with an anon per-IP ceiling added (SEC-002).
- **Backup / recovery.** The snapshot/version machinery is good; the gap is that **people/progress/prefs/photos are in no snapshot** — the target documents that a database-level backup is the recovery for those (it is not the site's job to version a member's training, but the operator note must say where that backup is — CONT-001).

## Its honest limits (his §20, required)
- A **client-side gate is presentation, never a permission** — the target keeps every real gate on the server; the client registry is a convenience that must be generated from the server's, never authoritative.
- **A green preview proves the Mock, not the server** — the target generates the Mock so the two cannot diverge, and adds a runtime smoke so a server-only throw (SPILL-1) cannot pass.
- One person publishing is a bottleneck by design (the org wants it); the target reduces the *knowledge* bottleneck with the operator-transfer note, not the *authority* one.

## Shared systems worth centralising (his §21) — the five questions each
| System | Duplicated today | Source of truth | Could break in migration | Worth it? |
|---|---|---|---|---|
| Route table | 6+ lists | one manifest the gates+shell+router read | a missed address 404s | **Yes** — the repo has shipped unwalked screens (L1). |
| Permission registry | tiers + grants + client predicates + Mock position | one action→tier+grant table | a wrong tier over/under-exposes | **Yes** — but the current split is *correct* (matrix), so it is a consolidation for maintainability, not a bug fix; medium priority. |
| Field registry | three (roster/resources/events) | one registry pattern per domain, one generator | a dropped column loses data on round-trip | **Yes for the pattern**; the three domains stay three registries but share the generator. |
| Components (card/button/empty/error/dialog/wizard) | legacy screens build their own | the `ui/components` layer | a screen loses editability if markup changes | **Yes** — this is the front-end migration already planned. |
| Mock | hand-mirrored | generated from the server schema | demo diverges from prod (SPILL-1) | **Yes** — the single highest-leverage change for correctness. |
| Design tokens | five `:root` blocks, 249 strays | `tokens.css` | a page loses a colour | **Yes**, as `intranet.css` is deleted page by page. |
| URL validation | per-writer (5 of 6 do it) | one `safeHref` at store + render | — | **Yes** — SEC-007 is the missing sixth. |
| Notifications / statuses / event info | both halves | one definition, generated Mock | — | Folds into "generate the Mock". |

Concluding "not worth it": splitting the one function into many; adding a framework; a per-area block store (already ruled out, `docs/DECISIONS.md` 15 Aug); versioning members' own records.

## Register cross-refs
Every KEEP here is a subsystem `15` places in KEEP; every "finish the transition" is a REFACTOR; the two REBUILD candidates are named in `15`.
