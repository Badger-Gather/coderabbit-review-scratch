# 04 — Authentication, sessions, and the permission matrix

Method (his §4, §5): every finding here was driven against the **real Netlify function** on the local rig (`ops/dev.mjs --seed`, 127.0.0.1:8888), not read from the UI and not driven against the Mock. The matrix is `scripts/matrix.mjs` → `logs/matrix-0840.txt` (114 actions × 8 principals); the exploits are `scripts/sec-probes.mjs` → `logs/sec-probes-0842.txt`.

## 1. The permission matrix (his §4)

**Principals built by uploading a fictional roster as the seeded super:** signed-out · member · member holding all six grants (`grantee`) · member who is a SPILL Response Coordinator (`src`) · director · director with `profile.area = wellness` (`areadir`) · super · a member deactivated *after* signing in, still holding its cookie (`deact`). A foreign id (`peerb@wisc.edu`) is used for every account-scoped action so the "peer reaching another person's record" case is exercised.

**Verdict codes:** `OK` allowed · `REF:dir` refused "for directors" · `REF:super` refused "super admin job" · `REF:area` directorate-scope refusal · `auth` no/expired session · `ref` reached the handler and was refused for another (validation) reason · `skip` session-mutating, tested separately.

**The whole matrix is in `logs/matrix-0840.txt`.** What it establishes:

- **No privilege escalation. `scripts/matrix.mjs` produced ZERO `FLAG:` lines** — no member (with or without grants) reaches any `admin`/`super`/`area` action; no director reaches any `super` action (every super row is `REF:super` for director and areadir); nothing non-public is reachable signed out. This is the single strongest property in the system and it holds on the shipping half. **KEEP.**
- **The `area` tier resolves from the caller's own record, not the request.** `adminSaveArea`: member/grantee/src `REF:dir`, director (no area) `REF:super` ("your directorate is not set"), areadir `OK`, super `OK`. A director cannot write an area by naming one in the body — the escalation S2 closed.
- **Grants widen exactly and only what they name.** `grantee` (all six grants) is `OK` on `adminDeleteAnnouncement`, `adminEventPurgeStatus`, `adminSaveContacts`, `adminSaveEvent`, `adminResourcesCsv`, `resourceVersions`, and reaches (validation-refused, `ref`) the other event/link/resource/workshop actions its grants name; every admin action **not** in a grant stays `REF:dir`. Nothing a grant names reaches `super` (`assertGrants` guarantees it at boot). **KEEP.**
- **A deactivated account with a still-valid cookie is locked out.** `deact` is `auth` for every non-public action — `readSession()` joins `people.active` and returns null, so the cookie is dead the moment the account is deactivated. **KEEP** (this closes the "stale permissions / orphaned account" class).
- **`adminResetPassword` is `admin`, so a director reaches it** (AUTH-001, below).
- **`adminSaveOverrides` is `admin`, so a director reaches it** (AUTH-003).
- **`spillDesk` returns a bare refusal even to super and the Response Coordinator** — that is a 500, not a tier refusal (SPILL-1, `03`).

The matrix corpus: **114 actions × 8 principals = 912 cells**, every cell driven (minus 5 session-mutating actions × 8 = 40 skipped and tested in `p1_functional` and the sec-probes). Tier counts re-derived: `public` 5 · `user` 34 · `admin` 54 · `area` 1 · `super` 20.

## 2. Confirmed authorisation findings

### AUTH-001 (P1, High, Confirmed) — a director resets any non-super account, code in clear, no expiry
Driven (`logs/sec-probes-0842.txt` AUTH-001/AUTH-001b): a plain director reset a **member's** password, the six-digit code came back in the reply in clear, and the victim signed in with it immediately; the same director then reset **another director** (areadir) and got a code. Only a `super` target is refused (S1). The reset credential has **no expiry** — `credentials` has no `expires_at` column and `pickCredential`/`verifyPassword` do no time check, so the code works until the account sets an own password or is reset again. A director can therefore take over any member or director account, then (as that account) edit its directorate page — feeding SEC-007 — and use its grants. It is not silent: the target's sessions end, `must_change` is set, and the router writes an edit-log row with the payload withheld.

### AUTH-003 (P1, Medium, Confirmed) — a director saves site-wide page wording
Driven: a plain director called `adminSaveOverrides` and it applied. The pencil and the whole edit layer are super-only in the UI (`mayEditPage = isSuper()`, and the code comment "Editing page copy is a super-admin job"), but the action is tier `admin`, so any director can rewrite every page's wording, links, icons, styles, block order and theme by posting it. Four super-only panes are already recorded as interface-only by ruling; this one is not, and the ruling in the code says super. Either raise it to `super` (nothing narrows — no grant names it) or record it as deliberate.

## 3. Authentication lifecycle (his §5)

| Property | State | Evidence / finding |
|---|---|---|
| Password hashing | PBKDF2-SHA256, 210,000 iters, per-row salt+count; own→reset→starter order, only the first present tried | `auth.mjs:63-151`; the honest limit (PBKDF2 is GPU-cheap; move to Argon2id if the threat becomes real) is stated in the file. **KEEP.** |
| Reset codes | six digits, returned in clear, **never expire** | AUTH-001 |
| Session | `bsi_sess` HttpOnly/Secure/SameSite=Lax, 12 h, only SHA-256 stored; ends on sign-out (`forget`), password change (`setOwnPassword` deletes all sessions), deactivation | `auth.mjs:169-247`; deactivation verified by the `deact` column. **KEEP.** |
| Remember-me | 30-day single-use rotating token in `kv rem:<sha256>`, client `localStorage bsi_remember`; a used token is deleted before validation | `api.mjs:161-180`. Rotation is sound. But `resume` **skips the US-only geo check** — AUTH-002. |
| Lockout | 5/address, 50/IP in 15 min, computed from `signins`, self-expiring; attempts refused by the lock excluded from the count | `auth.mjs:260-293`. Tested by `p1_functional` (22 passed). **KEEP.** But every attempt (incl. a locked one) also runs three housekeeping DELETEs — SEC-002 (`03`). |
| Geo | edge `context.geo` first, client `ipapi.co` fallback, refuse when a country is known and ≠ US, **allow when none known** | `api.mjs:205-218` (login only). `resume` has no check (AUTH-002). |
| Role change mid-session | `adminSetTier` and the roster import update open sessions' `tier` immediately (`UPDATE sessions SET tier`) | `people.mjs:247, 978`. **KEEP** — a demotion takes effect now, not in 12 h. |
| Where credentials could appear | not in URLs; the login reply's `token: "cookie"` is a documented placeholder the server ignores (`api.mjs:110-117`, RUNBOOK confirms; verified the server never reads it back); no source maps in `public/`; `bsi_remember` is in `localStorage` (a 30-day rotating token, not a password); a starting password is hashed on arrival and never echoed; the edit log withholds credential-touching payloads (`editlog.mjs:167`); a stack trace reaches only a caller holding `BOOTSTRAP_SECRET` (SEC-004). `git log -p -S` for a password value would be the way to check history, and is not run here (no value to search for; the roster never reached `repo/`). | Report locations, never values — done. |

### AUTH-002 (P1, Medium, Confirmed) — remember-me bypasses the US-only rule
Driven: a member signed in with remember-me, then `resume` succeeded with no geo argument and no country check. `login` refuses a non-US country; `resume` does not consult one (`api.mjs:259-281`). The privacy notice promises non-US sign-in is refused. A remembered device signs in from anywhere. Both halves mirror the gap.

## 4. Register rows in this report
AUTH-001, AUTH-002, AUTH-003 (confirmed); SEC-002, SEC-004, SEC-005, SEC-006 (in `03`); SPILL-1 (in `03`). The matrix's negative results (no escalation, deactivation, grants) are the KEEP list carried into `15`/`14`.
