# 05 — Privacy, data minimisation, integrity, and auditability

Badger Supports is a **non-clinical peer-support** organisation (standing decision, `docs/DECISIONS.md`). The bar (his §7): the site should not casually become a repository for clinical information, diagnoses, treatment, crisis narratives, unnecessary personnel information, credentials, or secrets.

## 1. What is collected, and the minimisation question per category

| Category | Collected / stored | Who sees it | Retention | Minimisation finding |
|---|---|---|---|---|
| Identity | wisc.edu address (PK), name (payroll spelling + nickname) | everyone signed in (directory) | until removed | Fine. |
| Credentials | PBKDF2 hash only; reset codes in clear in a *reply* (AUTH-001) but hashed at rest | nobody reads a password back | — | AUTH-001 (`04`): reset code returned in clear and never expires. |
| Sign-in log | address (as typed), ok, note, IP, city/region/country | any director (log); a super sees IPs behind a password (`adminSigninsIps`) | **12 months**, trimmed by migration 007 and on every sign-in | Good, and the retention is real. IP is behind a super+password gate — sound. |
| Roster profile | 27 fields incl. phone, Workday id, payroll slot, min/max hours, PSG slot, pronouns, majors, IG/LinkedIn, fun fact, grad term | directors (full, one person or export); **members get a subset on every page load** | until removed | **PRIV-001**: `directory` (tier `user`) ships every active person's email, pronouns, grad, **min/max hours**, **PSG slot**, facilitator flag, area, SPILL role and photo to every member on every load. Hours and PSG slot are staffing facts a peer member does not need. |
| Consent | append-only `acceptances` + `notice_versions`; IP + user-agent on each row | directors (status/CSV) | never trimmed (deliberate — it is the evidence) | Sound design. But a merged person can read as outstanding (DATA-003). |
| Progress | year-scoped ticks + a typed acknowledgement name | the person; directors (matrix/CSV) | archived per year, kept | The typed name is not matched to the roster (deliberate). Fine. |
| Preferences | stated only (`prefs`, `evNope`, card layout) | the person | overwritten | **KEEP** — the codebase is disciplined here: `evNope` is a sorted id list with no timestamps (`evinterest.mjs`), the not-interested **count** is done in SQL so names never leave the DB, and reads never write an edit-log row (`asMaintenance`). Iron rule 5 is genuinely enforced by mechanism, not habit. |
| Free-text boxes | fun fact, majors, shoutout text, event description, announcement HTML, notice/quiz/training copy, "who to ask" reasons, area cards | members / directors | stored | **No box invites clinical content** — there is no symptom field, no crisis-narrative field, no health box. The Concerns page (`report`) is a form that offers anonymous or named reporting and external options; it does not store a narrative on the site (it points out). This is the right shape for a peer-support org. The one caution: free-text fields are a CSV-injection vector (DATA-005) and could be pasted with sensitive text — a data-handling note, not a design defect. |

### Where data could leak that a member could not otherwise reach (his §7)
- **In exports:** `adminRosterExport` carries every non-core field (phone, Workday id, payroll slot); `adminEventsCsv` carries PSG staffing names; `adminEditsCsv` carries 5,000 rows with prev/next payloads; `adminSigninsIps` carries 100 IPs. All are director/super gated. The issue is not who exports but that **no export is logged** (AUD-001) and that any of them can carry a CSV formula (DATA-005).
- **Via search:** the member search index reaches the changelog and the hidden design-system module (PRIV-002, `17`) — release notes, not member data, but the pattern (index reaching gated content) is worth closing.
- **In URLs / history:** `#/person/<email>` and `#/admin/person/<email>` put an address in the URL and browser history. Low risk (the address is already visible in the directory to any member), but it is member PII in history and in any shared link.
- **In logs:** the edit log **withholds** credential-touching payloads and redacts secret-shaped keys and >400-char values (`editlog.mjs:28-54, 167`) — good. The sign-in log keeps location for 12 months, as the notice says.

## 2. `legal.json` — every promise verified against the file that implements it (his §7, lead L14)

| Promise (section) | Implementing file | Verdict |
|---|---|---|
| 12-month sign-in retention | `auth.mjs:347` + migration 007 | **True** (both the backfill and the on-every-sign-in trim). |
| 30-day rotating remember token | `api.mjs:165-180` | **True**, single-use. |
| US-only sign-in | `api.mjs:205-218` | **True for `login`; FALSE for `resume`** (AUTH-002) — a remembered device is not geo-checked. |
| "requests web fonts from Google" | `fonts.css` self-hosted since 11 Aug | **STALE** — fonts are self-hosted; the notice describes a third-party font request that no longer happens. Correct in place. |
| IP-geolocation provider at sign-in | `config.js` `ipapi.co` (fallback only) | True but understated — it is a fallback; the edge geo is primary. |
| Instagram loads near the viewport | `shell.js:773` lazy | **True.** |
| `admin@badgersupports.org` request channel for privacy/security/geo/accessibility | a human email address | **No mechanism** — the notice names an address as the way to exercise choices; there is no in-site mechanism. Acceptable for an org this size, but the notice implies a process. |
| "do not sell / no third-party advertising" | true by absence, no enforcing file | True by absence. |
| Accessibility statement aiming at WCAG 2.2 AA | `legal.json` access section; `QUEUE.md` CMP-4/CMP-5 | The statement exists and is thorough (7 sections). The **claim** of AA conformance is only partly measured — this audit finds AA contrast passing except A11Y-001, but keyboard/screen-reader conformance is not fully verified (see `07`), and CMP-4/CMP-5 record the statement as incomplete/unmeasured. A claim slightly ahead of the evidence. |

**PRIV-003 (P3):** the "requests web fonts from Google" line in `legal.json` is stale (self-hosted since 11 Aug) and should be struck — a privacy notice describing a data flow that no longer occurs is a small but real accuracy defect in the one document members are asked to agree to.

## 3. Data integrity (his §8) — halfway/repeat for the six traced flows

| Flow | Succeeds halfway? | Repeated? |
|---|---|---|
| Sign-in | `login` writes the session last; a failure before that leaves no session (fine). Three housekeeping DELETEs are best-effort. | Repeated sign-in is idempotent (a new session row). Lockout counts repeats. |
| Roster import | `apply` upserts row by row; a crash mid-loop leaves the rows written so far (no transaction spanning the loop). But re-uploading the same file is a **visible no-op** (driven: `unchanged 1`, `logs/edge-probes-0846.txt` REPEAT) — **KEEP**, the "leave alone" state makes a partial apply recoverable by re-running. |
| In-page edit | `adminSaveOverrides` merges per key against the stored row; a conflict is returned, not overwritten. Repeated save is idempotent (the base digest matches). But a style value is corrupted (DATA-001). |
| Publish an event | one-row upsert, atomic. **Repeated create with no id makes two events** (DATA-006, driven). |
| Mark training complete | `setItem` is an upsert keyed by (year,user,module,item) — idempotent. |
| Reset a member's password | credentials deleted then inserted, sessions deleted — not in one transaction, but a crash between leaves the account with no credential (locked out, recoverable by another reset). |

**Other integrity findings (source + rig):**
- **DATA-002** (Confirmed by the 28 Aug live evidence + source): a database copy of contacts/links/workshops replaces the shipped file **wholesale** on the client, so rows added to the file after a director's save never reach the live site until the copy is deleted. The seam `ARCHITECTURE.md` §3 calls "the one that keeps costing money". Design decision for `14`.
- **DATA-003** (Suspected): a merged person can read as outstanding at the notice gate while the admin pane counts them agreed — the alias join exists in `acceptanceIndex` but not in the gate's session subquery / `latestAcceptance`.
- **DATA-008** (driven): `acadYear()` uses the server's local month, not `America/Chicago`, so a completion around UTC-midnight on 1 July can land in the wrong year's bucket.
- Orphaned references handled well: `progress` rows on deleted module ids simply stop resolving (`training.mjs` C1); `evimg:` without an event is swept; `person_alias` chains resolve after merge; a `req:` slug is never reissued while its completion rows survive (`people.mjs` A2). **KEEP.**

## 4. Auditability (his §17) — AUD-001 (P2)
The edit log records actor/action/target/time/prev/next for every **write**, is written by the router (not by handlers, so a new action is logged the day it ships), and withholds secrets — a genuinely good design. The gap: **~25 read-only privileged actions leave no row, and all of them are the bulk exports** (`adminRosterExport`, `adminEditsCsv`, `adminEventsCsv`, `adminNoticeCsv`, `adminTrainingCsv`, `adminSigninsIps`). "Auditability is not surveillance" — an admin *opening* a pane must not be logged (and correctly is not), but an admin *taking a copy* of the roster or 100 IPs is an act, not a look, and leaves no trace of who or when. **Fix:** let an export opt in with the existing `_log` mechanism (`_log.export: true`) recording actor/action/row-count/filters — never the payload.

## Register rows in this report
PRIV-001, PRIV-002, PRIV-003, AUD-001, DATA-002, DATA-003, DATA-005, DATA-006, DATA-008, AUTH-001, AUTH-002 (cross-ref). KEEP: the preferences discipline (iron rule 5 by mechanism), the append-only consent tables, the 12-month sign-in trim, the edit-log redaction, the no-clinical-box design.
