# Validation report — 2026-10-07

What was checked, how, and the actual results. **Everything ran on a laptop with fictional data.**
Nothing was deployed, no email was sent, no Google service, live spreadsheet or the live intranet was
touched. "Passed" below means passed against fixtures, a local PostgreSQL, a local mail sink, a fake
intranet that implements the agreed contract, or a patched scratch copy of the intranet source.

## Summary

| Area | Result | Evidence |
|---|---|---|
| Automated tests (`npm test`) | **112 passed, 0 failed, 10 skipped** (122) | backend suites on a throwaway PostgreSQL 18.4; Apps Script harness; intranet contract |
| Patched-intranet tests (the 10 skipped above) | **21 passed, 0 failed** with `INTRANET_PATCHED_DIR` | fresh scratch copies of intranet `78804b2`, `06b3bce`, `02e808c` and `99e9d3c`; all 13 diffs applied cleanly to each |
| Independent security review | **10 findings, all fixed** (none critical); one further defect found while testing them, fixed | `test/security-review.test.mjs` — 7 of its 8 tests fail on the code before the fixes, the 8th on the code before the first fix commit (see below) |
| Static checks (`npm run check`) | **0 errors, 0 warnings** | 1,356 copy keys; every key used in code exists; 19 email templates validate and render; default contrast passes; 117 actions declared with known capabilities |
| Accessibility (`npm run a11y`, axe-core WCAG 2.1 A/AA) | **0 violations** on 24 pages × 2 widths (1280 and 390 px), including the step-by-step screens, the full form, editing mode, the homepage after sending, on a break and its support pop-up | `previews/a11y-report.json`; no horizontal overflow at 390 px |
| Every word editable (`npm run editable`) | **0 unowned strings** on 39 screens: the homepage (each panel, form errors, after sending, on a break and its support pop-up), the private page, every portal role, and a fictional SPILL at each step | words are traced to the registry key that drew them; editor-only field labels counted separately |
| Keyboard | tab order: skip link → logo → 6 panel buttons → login → email → message → CAPTCHA → SPILL → confidentiality disclosure; panels open with focus inside, Escape returns focus to the opener; visible focus ring | `previews/a11y-report.json` (`keyboard`) |
| Message field | grows with its text (424 → 969 px for 1,880 characters, then scrolls inside at three-quarters of the screen); counter announces near the limit; typed text survives a failed send | `ops/a11y.mjs`, manual run |
| Browser walk-throughs (Chromium) | homepage intake; supporter accept/draft/submit; full coordinator flow to sent; leadership review; practice send/review; editors (publish, contrast refusal, rollback, template refusal, test send); operations; membership activation; purge — **no console errors** | `previews/screens/*.png` (63 screenshots); `npm run click-through` (46 screens, desktop and phone, no page errors) |
| Sign-in round trip | SPILL → fake intranet page → callback → signed assertion verified → session; deep link preserved | after fixing the missing nonce (found in this run) |
| Function bundles | `api` and `worker` bundle with esbuild (≈1.1 MB / 0.8 MB) and boot; with no database a production request is refused (503 maintenance) rather than degraded | scratch bundle run |

## Required validations (OVERNIGHT-PROMPT §9) and where each is shown

| Requirement | Result | Test / evidence |
|---|---|---|
| Both allowed domains; lookalikes rejected | passed | `intake`: 16 lookalikes incl. subdomain, suffix, Cyrillic homoglyph, quoted local part |
| CAPTCHA failure | passed (server refuses missing and failed tokens) | `intake` — Turnstile itself not contacted (stubbed) |
| Network retries; concurrent duplicate submissions | passed: 6 simultaneous identical submits → 1 SPILL, 1 confirmation; second tab with a new nonce → same SPILL | `intake` (real concurrency on PostgreSQL) |
| Role and assignment isolation | passed | `access`: supporters, tech admin, membership, editor refused case content; Kai refused |
| Account revocation; email change keeps the person | passed | `access` |
| Each coordinator checkpoint | passed: offers only after approval; final only after exact-content approval; practice feedback only after approval | `scenario-ordinary`, `practice` |
| Email/portal reconciliation | passed: email and portal responses in one history; ACCEPT/DECLINE by email | `scenario-ordinary`, `practice` |
| Invalid and late replies | passed: forged, unauthenticated, early, unmatched, auto-reply, duplicate | `scenario-ordinary`, `edges` |
| Exactly the approved final-response count | passed: two refused; three sent; double send refused | `scenario-ordinary`, `purge-concurrency` |
| Safety holds | passed: flag holds work, suppresses mail, revokes supporter access, blocks final send | `flagged` |
| Deadline calculations across time changes | passed: overnight boundaries, Finals precedence, DST fall-back and spring-forward | `deadlines-mail` |
| Annual renewal | passed: blocked while open; renewal rows; old evidence does not count | `edges` |
| Synchronization conflicts | passed: report rows overwritten from the backend; edits to legacy case columns only explain; ack/cursor behaviour | `test/apps-script/*`, `edges` |
| Uncertain sends | passed: never re-claimed; reconciliation found/not found; lease expiry | `deadlines-mail` |
| Recovery after service failure | passed: retries with backoff then permanent failure; operator retry of the same message; restore reapplies purges; key rotation | `deadlines-mail`, `purge-concurrency`, `rotation` |
| One roster import/edit updates the SPILL profile; inactive accounts lose access; only approved fields cross | passed against the contract | `test/intranet/*` (fake and patched intranet) |
| Runtime resource edits appear; unpublished/withdrawn/private stay out | passed | `test/intranet/*`, `edges` |
| Supporter recommendations revisable by the coordinator; resource/note changes invalidate approval | passed | `scenario-ordinary`, `edges` |
| Email and website contain the same package; expired/tampered link and another session refused | passed | `scenario-ordinary` |
| Repeated workbook commands send one practice assignment | passed (workbook, retry and portal) | `practice`, `test/apps-script/practice` |
| Unactivated trainees complete practice without live access; practice does not affect live totals | passed | `practice` |
| Passing practice cannot bypass Membership activation; only activation sends the registered email | passed | `practice` |
| Change homepage copy and colours, portal help text, practice scenario, email subject/body/style without code; preview, publish, roll back; template changes keep required variables and historical approvals | passed (API tests) and done by hand in the browser | `edges`; admin walk-through screenshots |
| Keyboard, focus, labels, contrast, mobile layout, resizable message | passed (see above) | `ops/a11y.mjs` |
| Actual email rendering | **partly**: HTML rendered in Chromium at 720 and 390 px; plain text reviewed. **Not** checked in Gmail, Outlook or Apple Mail | `previews/email/` — real clients are checked in `EMAIL-ENABLEMENT.md` §5 |

## Defects found and fixed during this run

1. `me` failed for supporters (ambiguous column) — fixed; found by the browser walk-through.
2. The queue compared due times with the application clock; a sub-millisecond difference could delay a
   freshly queued message to the next cycle — now compared with the database clock.
3. Draft conflict detection rejected bases computed from the value an editor sees — now accepts the
   effective value or the raw override.
4. Sign-in redirect omitted the nonce, so every real sign-in would have been refused — fixed and
   verified end to end; found by the intranet integration work.
5. The independent security review's ten findings and one further defect (above).
6. Deep links lost their `?tab=` on sign-in; manual override could not reach supporters below the topic
   minimum; opening the Student of Concern link bumped the review version; table captions widened phone
   pages; four scrollable regions were not keyboard-focusable — all fixed.

## Independent security review (after the build)

A separate reviewer with no part in the build read the server code for ways to reach SPILLers'
addresses or SPILL text, injection, token handling and workflow bypasses. It found **nothing
critical**: no route to addresses or case text without the right capability, no SQL injection, no HTML
injection in pages or emails, and tokens that are random, hashed, expiring and compared in constant
time. Its ten findings, each now reproduced by a test and fixed:

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | Abandoning a failed final email and pressing Send reused the cancelled message, leaving the SPILL in *Sending* for good | abandon retires the package (compose and approve again); Send refuses a used message; Operations can't cancel a final email directly |
| 2 | Medium | After a failed send, a response could be marked not usable, revised or edited and the old text still sent on retry | review changes only while the package can be recomposed; the send re-checks all three responses |
| 3 | Medium | A supporter removed from SPILL could still file a response by email and kept receiving case mail | the same live-supporter check as the portal on every channel; no mail to an inactive account; the SPILL's history notes it |
| 4 | Low | A display name like `"<someone@wisc.edu>" <me@wisc.edu>` was read as the first address; any email whose subject merely looked like a bounce could reopen a delivered SPILL | the real address is used; only authenticated `mailer-daemon@`/`postmaster@` notices count, and the change is versioned and in the history |
| 5 | Low | Without `SPILL_RATE_KEY`, production used a built-in key (network addresses recoverable from rate buckets); a value like `15m` switched session re-checks off | production refuses to run without the key (Health lists it under sign-in); unreadable numbers use their defaults |
| 6 | Low | Private-link tokens sat readable in queued and sent email rows | the link is sealed with the identity key while queued and dropped once settled; email bodies are not stored; key rotation re-seals queued links |
| 7 | Low | Two people with the setup secret could both become the first holder of a role, and it could override a decline | one winner under a lock; only a still-pending role can be confirmed this way |
| 8 | Low | A resource's contact address from the intranet catalog went into `mailto:` unchecked (a hidden `?bcc=` was possible) | only a plain address is accepted or shown |
| 9 | Low | `/\host` passed as a same-site link | refused |
| 10 | Low | Test SPILLs counted toward supporters' open-assignment cap; test mail could go to any domain | test SPILLs excluded; test recipients limited to `@wisc.edu`/`@badgersupports.org` |

Found while writing those tests: an emailed reply that the workflow refused (for example, empty once
quoted text was removed) caused a server error instead of an exception, so the transport would have
retried it every few minutes for ever. Fixed. The reviewer also noted that Identity Purge holders
could not in practice confirm other purge holders, which the documentation said they could; the rule
is now Leadership Reviewers only, as the code already behaved.

## Changes after the review (owner direction, 7 October 2026)

Edit text on the page (portal, homepage, private page) with a list of every text a page can show;
rules for removing text (tested in `test/content-rules.test.mjs`); server reasons and match
explanations made editable; step-by-step screens for supporters and coordinators with "View the full
form"; on a break (vacation) mode, refused on the server (`test/break-mode.test.mjs`); the practice
SPILL as a one-time step (`test/practice.test.mjs`); the coordinator note removed from packages and
emails (`test/break-mode.test.mjs`); a new look (Lazy Dog capitals for headings only, top navigation,
login icon, paper texture, the cow on the message box, much less helper text). Database schema 5 adds
the two break settings. Screens: `previews/screens/` (61 images).

## Verified against live services: **none**

| Integration | Status | How it will be verified |
|---|---|---|
| Netlify deploy, Netlify Database, migrations on deploy | not run | `/api/health` after the first deploy (schema 5) |
| Intranet patch on the live intranet | not applied | the patch README's checks, then a real sign-in |
| Google Apps Script (all three projects) | not installed; logic tested in a harness with mocked Google services | `verifyInstallation()`, `verifyTransport()`, `verifyIdentitySync()` |
| Gmail sending/reading from spill@ | not run | `EMAIL-ENABLEMENT.md` §5–6 |
| Cloudflare Turnstile | not contacted (stubbed in tests; stand-in checkbox in development) | homepage with real keys |
| Google identity-token verification | tested with locally generated RSA keys in Google's JWKS format, not Google's | first "Send practice SPILL…" from the workbook |
| Live workbooks | not read or written (headers taken from the v12.1.2 script) | `inspectForMigration()` (read-only) before the cut-over |

## Known limitations

- Email rendering in real clients (especially Outlook desktop) is unverified; the HTML is table-based
  with inline styles, which is the conservative approach, but buttons' rounded corners and the card
  border radius will not show in Outlook desktop.
- The fake intranet stands in for the real one in development; its contract is identical (shared
  tests) but the intranet's own login, privacy-notice and must-change-password screens are exercised
  only in the patched-copy tests.
- Netlify CDN cache purge after publishing is best effort; published content otherwise appears within
  60 seconds.
- Accessibility was checked automatically (axe) and by keyboard on the homepage; no screen-reader
  session (VoiceOver/NVDA) was run.
- The intranet patch leaves the resource publication list without an admin screen (console call for
  now) and shows the new SPILL role labels wherever the intranet already shows SPILL roles.
- PGlite (development) serialises transactions, so concurrency is only meaningful under `npm test`
  (real PostgreSQL), which is what the results above use.
