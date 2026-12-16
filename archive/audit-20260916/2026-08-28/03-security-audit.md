# 03 — Security audit (defensive, OWASP-informed, adapted)

Adapted to this architecture (one function, `sql` tagged template everywhere, same-origin cookie, no CSP), not a mechanical checklist. Each finding is classified **Confirmed vulnerability** · **Potential vulnerability requiring controlled verification** · **Hardening recommendation** (his §6). Driven against the real function where possible (`logs/sec-probes-0842.txt`, `logs/matrix-0840.txt`).

## The three that matter most

### SEC-007 (P1, High) — **Confirmed vulnerability**: stored XSS via a directorate-page card URL
`adminSaveArea` (tier `area`) stores a card's `url` as `String(c.url || "")` with no scheme check, and `areaCardHTML()` writes it into `href` (escaped, scheme untested). Driven: an area-holding director saved `url: "javascript:alert(document.cookie)"` and `areaContent` returned it verbatim. Every member who clicks runs script in their session; a super who clicks hands over a super session. Only the client editor and the Mock refuse a bad scheme — the shipping half does not run `normalizeWebUrl`, though `adminSaveEvent`/`adminSaveLinks`/`adminSaveContacts` all do. Reachable by any director via AUTH-001 (take over an area-holding account) or directly if `profile.area` is set. **Fix:** one `safeHref`/`normalizeWebUrl` rule applied at store and at render, both halves. `content.mjs:2226-2235`, `app.js:16860`.

### SPILL-1 (P1, High) — **Confirmed defect** (server-only, hidden by the Mock)
`spillDesk` (tier `user`) calls `personOf(session.u)`; `personOf` is **defined and imported nowhere** (the file has `personRow`), so it throws a `ReferenceError` — the router **catches** it and returns the generic error at HTTP 200 (fails closed, not a literal 500) to every caller, including the Response Coordinator the desk exists for and a super. Driven: super `spillDesk` → `{"ok":false,"error":"Something went wrong. Try again."}`, and the dev log shows `ReferenceError: personOf is not defined` (P9 verify). The Mock uses `rec` and works, so the folded preview shows the desk working and no gate catches it — the exact "a branch reachable only in a state the rig cannot produce" class (observation 206; `parity.mjs` compares tiers/shapes, no server suite calls it). **Fix:** `personOf` → `personRow`; add a server-driven suite case. `content.mjs:300`.

### AUTH-001 (P1, High) — **Confirmed vulnerability**: director resets any non-super account (see `04`)
Password takeover of any member or director, code returned in clear, no expiry. Detectable (edit-log row, sessions ended) but a real account-takeover path and the enabler for SEC-007.

## The rest, by OWASP-ish dimension

| Dimension | Finding | Class | Ref |
|---|---|---|---|
| Injection (SQL) | **Clean.** Every query is the `sql` tagged template; values are parameterised `$1…` and never interpolated (`db.mjs:59-67, 171-176`; `gates/security.mjs` invariant 6 asserts it, tier 1 green). The one dynamic path (`kv` prefix `LIKE ${prefix + "%"}`) is still a parameter. | KEEP | — |
| XSS (stored) | The area-card URL sink (SEC-007). Every other stored-HTML sink (`notice sections`, announcements, quiz, overrides text, training notes, event description) goes through `sanitizeHTML` on the way in — but that sanitiser is **regex over a text stream** (`sanitize.mjs:112-149`), a known bypass class (mutation XSS / parser differential); the client mirror is DOMParser-based; the two are hand-kept. No bypass was found on reading; the risk is structural. | Hardening (SEC-006) | `sanitize.mjs` |
| XSS (URL/href) | `safeHref` in the sanitiser allows only http(s)/mailto/`#/` (`sanitize.mjs:63-69`) — good for sanitised HTML. But raw stored URLs written into `href`/`src` outside the sanitiser (area cards, and to re-audit: contact `url`, link registry, resource `url`, event `signupUrl`) rely on each writer validating. Events/links/contacts/resources do (`normalizeWebUrl`); area cards do not (SEC-007). | see SEC-007 | — |
| CSRF | `SameSite=Lax` + `text/plain` body is the whole defence; `/api` accepts `text/plain` so no preflight. Lax stops cross-site POST-with-cookie for top-level navigations' sake, and a `text/plain` JSON body is a "simple request" — so a cross-origin form could POST to `/api` with the cookie attached. Same-origin only in practice, but **no CSRF token and no `Origin` check**. | Hardening | `api.mjs:641-660` |
| Open redirect | None found — routing is hash-only, no server redirect takes a user-supplied target; `intranet.→home.` redirect is a fixed host. | KEEP | `netlify.toml` |
| File handling | Images by data-URL **prefix** (`data:image/jpeg;base64,`; PNG only for overrides), no content sniff; caps 24,000/260,000 chars; four allowed remote hosts; Drive-link normalisation. A prefix check is spoofable (a `data:image/jpeg;base64,` prefix on non-image bytes is stored) but the bytes are only ever put in an `<img src>`, so the blast radius is a broken image, not execution. | Hardening | `store.mjs:299-312` |
| Path traversal | `ops/dev.mjs` guards `!file.startsWith(PUBLIC)` (`dev.mjs:129`); production is the CDN. | KEEP | — |
| Dependency / supply chain | Three runtime deps (`@netlify/database`, `acorn`, `acorn-walk`), two dev (`playwright`, `pglite`). `npm ls` (below) shows a small tree; no `postinstall` scripts in the direct deps. Secret-scanning push protection is an open item (`docs/WORK.md`). | Hardening | `package.json` |
| Exposed secrets | `ops/make_admin.mjs` creates a live super and writes the generated password into `ops/fixtures/demo-account.json`, a `precommit_check.py` allowlisted path (SEC-005). `.env`/`.db.env`/`.deploy-proxy` are excluded from the copy and Read-denied. No secret in `repo/`. | SEC-005 | — |
| Security headers | Repo declares `X-Content-Type-Options`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `X-Robots-Tag`; live edge adds HSTS `max-age=31536000` (probe). **No CSP anywhere** (SEC-008), no `Permissions-Policy`. | SEC-008 | `netlify.toml`, `logs/_probe-headers.txt` |
| Clickjacking | `X-Frame-Options: DENY` present (and confirmed on the live edge). | KEEP | — |
| Information disclosure | `BOOTSTRAP_SECRET`→900-char stack (SEC-004); `noticeDoc` at `public` (intended — the legal page is public); `directory` at `user` ships every active person's email/pronouns/grad/hours/PSG/photo on **every** page load (PRIV-001, `05`). | SEC-004, PRIV-001 | — |
| Debug / verbose errors | Only the `BOOTSTRAP_SECRET` path (SEC-004). Generic sentence otherwise; no request id (ERR-002). | SEC-004 | — |
| Mass assignment | Roster writers iterate `FIELDS` and skip `f.core`, so a body cannot set `tier`/`active`/`area` through a profile field; `people.mjs:92` **refuses to boot** if `FIELDS` ever declares `area` (S2 defence). Other spread-of-body handlers (`savePrefObject`, `adminSaveHomeEvents`, `adminSaveArea`) allow-list keys and refuse unknowns. | KEEP | `people.mjs:92`, `content.mjs:1425-1428` |
| Prototype pollution | **Confirmed vulnerability (P0), SEC-001.** A raw `{"__proto__":{"off":true}}` body to `adminSaveTrainingPlan` (tier `admin` — any director) pollutes `Object.prototype.off`; a never-targeted member's resolved training went 2→0 (`logs/sec001-confirm-0853.txt`). This audit first recorded it "not reproduced" — a false negative, because the first probe's JS `{__proto__}` literal is dropped by `JSON.stringify`; the P9 adversarial pass caught it and I re-confirmed with a raw body. Impact: a director can silently blank (or, via `add`/`drop`, reassign) all training for the whole org for the life of the warm instance. | **Confirmed vulnerability** | SEC-001 |
| Race conditions | Events use a per-event row + `baseRev` optimistic lock (`evstore.mjs`); overrides/notices use a three-way merge with base digest; `wouldEmptySuper` is read-then-write across `adminSetTier`/`adminSetActive`/import (a narrow TOCTOU on the last-super guard, but every writer re-reads and the DB is single-region). Create paths have **no idempotency** — double-submit duplicates (DATA-006, `09`). | DATA-006 | — |
| Replay / double submit | DATA-006 (event create). Remember-me is single-use (rotated). | DATA-006 | — |
| Rate-limit gaps | Per-minute is the only hard per-person stop; per-day is advisory; site-day is the real credit guard; the limiter **fails open** on its own error; `ALWAYS` exempts `login`/`bootstrap`/`forget` (+ a dead `logout`, MAINT-001). No body-size limit (SEC-003). | SEC-002, SEC-003 | `ratelimit.mjs` |
| DoS (safe observations) | No JSON body-size limit (SEC-003); the 500-item `saveProgress` batch is bounded; `login` runs 6 statements/attempt with no anon ceiling (SEC-002). | SEC-002, SEC-003 | — |
| Auditability of privileged actions | ~25 read-only privileged actions (all the exports) leave no edit-log row by design; an **export** is an act, not a look (AUD-001, `05`). | AUD-001 | — |

## SEC-002 (P2) — sign-in path cost and repeatable lockout, Strong evidence
`login` is `ALWAYS`-exempt from the limiter, and every attempt (including one the lock refuses) runs 2 COUNTs + 1 INSERT + 3 DELETEs (`auth.mjs:329-371`), so an unauthenticated flood costs six statements each with no ceiling; and the address-keyed lock means five wrong guesses at any known address lock that member out for 15 min, repeatably. **Fix:** an anon per-IP minute ceiling ahead of the lock (the limiter has `anonPerMinute` already); move the housekeeping DELETEs off the failure path.

## SEC-003 (P2) — no request-body size limit, Strong evidence
`JSON.parse(await req.text())` with no `content-length` check; `netlify.toml [functions]` sets only directory+bundler. Per-field caps exist downstream but a multi-MB body is parsed first. **Fix:** refuse over ~1 MB before `req.text()`.

## SEC-004 (P2) — `BOOTSTRAP_SECRET` verbose-error path, Requires controlled verification
A caller supplying the bootstrap key as `body.secret` gets a 900-char stack for any error; the runbook says delete the variable after the first account. Whether it is still set in production is **not readable from here** — Nicholas checks the Netlify env in the morning.

## SEC-005 (P2) — `ops/make_admin.mjs` writes a live password to an allowlisted fixture path, Suspected
Not run. Remove the allowlist entry; write the password to stdout only; delete the script once the live account exists.

## SEC-006 (P2) — regex HTML sanitiser, Hardening
Replace both halves with one DOM-based allow-list sanitiser (server via `linkedom`/`jsdom`, or a shared pure-JS one) and a corpus of known mXSS payloads as a suite.

## SEC-008 (P2) — no Content-Security-Policy, Hardening
Nothing declares a CSP; a stored-XSS (SEC-007) has no second line of defence. **Fix:** add a CSP header in `netlify.toml` (`default-src 'self'`; the Instagram iframe and Drive image hosts need `frame-src`/`img-src` entries; the inline critical-shell `<style>` needs a hash or nonce — the build already inlines exactly one). Start report-only.

## Sources consulted (his §22)
OWASP ASVS v4 (session, input validation, output encoding), OWASP CSV Injection cheat sheet (DATA-005), OWASP DOM-based XSS / "javascript: URI" (SEC-007), MDN `SameSite` cookies (CSRF reasoning), MDN CSP (SEC-008). Cited beside each recommendation rather than as authority for a defect — the defects are from the code and the rig.
