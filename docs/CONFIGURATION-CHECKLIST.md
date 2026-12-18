# Configuration checklist

Every value the system needs, where it goes, how to get it, and how to check it worked. Values are
never committed, pasted into chat or put in screenshots. Generate secrets on your own machine:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"     # 32-byte key (base64)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"        # 64 hex characters
```

Operations › Health lists any missing value **by name** at any time.

**A new campus is not configured by hand from this list.** Since Phase 3 (18 November 2026), `ops/provision-campus.mjs` automates it from the campus config (`campus/README.md` › *Provisioning a campus*): it generates the secrets, sets the values and verifies the instance boots, and its report names what it set. This checklist remains the reference for what each value is and how to check it — and the record of the uw-madison instance’s own values.

## Which campus is this checklist configuring?

Since the multi-campus decisions of 16 November 2026 (`docs/DECISIONS.md`), this repository runs
more than one campus's SPILL — one instance per campus, each with its own site, database, domain,
keys and mailbox. Every value in this checklist is **per instance**. The values named in the rows
below (`badgerspill.org`, the UW–Madison mailbox and intranet) are the **uw-madison instance's**;
when configuring another campus, answer each row with that campus's own value, and make its
`campus/<id>.json` agree (see `campus/README.md`): `node ops/check-campus-config.mjs
campus/<id>.json` validates the file, and `node ops/scan-residue.mjs` proves the built campus
carries none of UW's facts. Secrets stay out of the campus config, as they stay out of this
checklist.

## Netlify (Site configuration › Environment variables)

| # | Name | What / how to get it | Verify |
|---|---|---|---|
| 1 | `SPILL_SITE_ORIGIN` | `https://badgerspill.org` (set 16 Oct 2026; badgerspill.netlify.app is retired) | links in emails and the sign-in return point there |
| 1a | `SPILL_TESTING_ORIGIN` | leave unset: testing happens on row 1's address. Set it only to test on a separate address; while development mode is on, every link SPILL makes and the intranet sign-in then use it, and the intranet's `SPILL_SSO_CLIENTS` must list its callback | with development mode on, a test email's links and the sign-in return point there |
| 2 | Database | Netlify Database (Extensions › Netlify Database) sets `NETLIFY_DB_URL` itself; otherwise set `SPILL_DATABASE_URL` | `GET https://badgerspill.org/api/health` → `"schema": 7, "expected": 7` |
| 3 | `SPILL_IDENTITY_ENC_KEYS`, `SPILL_IDENTITY_ENC_ACTIVE` | `k2026a:<32-byte base64>` and `k2026a`. **Also store the key in the organisation's password manager** — losing it loses every un-purged address | Health shows no `identity` entry under missing configuration |
| 4 | `SPILL_SUBMITTER_HMAC_KEYS`, `SPILL_SUBMITTER_HMAC_ACTIVE` | `h2026a:<32-byte base64>` and `h2026a` | same |
| 5 | `SPILL_RATE_KEY` | 64 hex characters. Sign-in, private links and intake all refuse to run in production without it | Health shows no `SPILL_RATE_KEY` under `intake` or `sso` |
| 6 | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare dashboard › Turnstile › Add widget, domain `badgerspill.org`, mode Managed | the homepage shows the check; a submission without it is refused |
| 7 | `INTRANET_ORIGIN`, `INTRANET_CLIENT_ID`, `INTRANET_SERVICE_KEY_ID`, `INTRANET_SERVICE_SECRET`, `INTRANET_SSO_SECRET` | the values agreed with the intranet patch (`docs/INTRANET-INTEGRATION.md`); the intranet holds the same secrets | sign in at `/portal/`; Health shows `intranet.sso` and `intranet.accounts` successes |
| 8 | `SPILL_SERVICE_KEYS` | JSON with one key per Apps Script project (`docs/APPS-SCRIPT-INSTALL.md` §A), plus an optional `mail:test` key for a test Mail Transport (§E2) | each project's verify function reports its scopes; the transport also reports its role |
| 9 | `APPS_SCRIPT_OAUTH_CLIENT_IDS` | from `showIdentityTokenAudience()` in Workbook Sync | "Send practice SPILL…" executes without a portal confirmation |
| 10 | *(no setting)* | There is no bootstrap secret (retired 28 November 2026). The first Associate Director is confirmed by a master admin under Role confirmations; on a fresh instance the first master account is itself activated with a one-time code (row 15a) | a master admin confirms the first Associate Director; they then confirm everyone else |
| 11 | `SPILL_MAIL_TRANSPORT` | `apps_script` | — |
| 12 | `SPILL_SENDING_ENABLED` | leave unset until `docs/EMAIL-ENABLEMENT.md` §5 | — |
| 13 | `SPILL_SCHEDULER_ENABLED` | leave unset until go-live (`EMAIL-ENABLEMENT.md` §7) | Health shows `worker` running every 5 minutes |
| 13a | `SPILL_HOURLY_SYNC` (the name is older than the pace) | leave unset: the intranet sync (accounts in, statuses and SSIDs out every 30 minutes from 9am to 9pm Madison while the portal is in use; resources and training sessions hourly) then runs by itself, sending no mail, as soon as row 7 is set. `off` stops it | Health › *Connect Sync (Deployment)* says On, and *Sync with Connect (Every 30 Minutes, 9am–9pm)* shows a success within 30 minutes (between 9am and 9pm) |
| 14 | `SPILL_INTAKE_ENABLED` | leave unset until go-live | the homepage form appears instead of "not accepting" |
| 15 | `SPILL_MASTER_ADMINS` | the account names (an email address works) of at most two master admins, who sign in at `/portal/a` without the intranet, separated by commas | Health shows no `master` entry |
| 15a | *(no setting)* | There is no starting password (retired 28 November 2026). An account's first sign-in is an activation: the operator runs `node ops/master-code.mjs <account> activation` against the instance's database and hands the one-time code to the holder directly, never by email in clear; the holder enters it at `/portal/a` with a password of their own choosing (stored hashed), good for 7 days, works once. Forgot a password? A saved recovery code (made on the account page) or an operator-minted `recovery` code (24 hours) sets a new one at `/portal/a` | `/portal/a` signs you in |
| 16 | `SPILL_MASTER_SESSION_HOURS` | optional; hours a master admin stays signed in (1–12, default 8) | — |
| 17 | `SPILL_TESTING_ALLOWED` | `1` while you want to be able to switch development mode on (Portal › Development mode). Remove it before real students use the site | the Development mode screen offers "Turn Development Mode On" |
| — | `SPILL_ENV` | leave unset (= production) | — |

**An uptime monitor (optional, recommended, not a Netlify setting).** SPILL can't email anyone that its own mail has
stopped, since that email would wait in the same queue. Point any outside uptime monitor that can email or text
(UptimeRobot, Better Stack, a free plan is enough) at `https://badgerspill.org/api/health/alerts`, checking every 5 to
15 minutes and alerting on any answer but 200. It answers 503 while any of SPILL's alerts lasts (mail stalled or paused
with mail waiting, the Mail Transport or the scheduler silent, the SPILL form refusing SPILLs or quiet), naming only the
kinds; `docs/OPERATING-GUIDE.md` › *Alerts* says what each means. While development mode is on SPILL raises no alerts, so the
monitor stays quiet then.

**Which values to mark secret in Netlify.** Tick *Contains secret values* only for real secrets:
`SPILL_IDENTITY_ENC_KEYS`, `SPILL_SUBMITTER_HMAC_KEYS`, `SPILL_RATE_KEY`,
`TURNSTILE_SECRET_KEY`, `INTRANET_SERVICE_SECRET`, `INTRANET_SSO_SECRET`, `SPILL_SERVICE_KEYS` and
`SPILL_MASTER_ADMINS`. Leave `SPILL_SITE_ORIGIN`, `SPILL_TESTING_ORIGIN`, the two `…_ACTIVE` ids, `SPILL_MAIL_TRANSPORT`,
`TURNSTILE_SITE_KEY`, `SPILL_TESTING_ALLOWED`, `SPILL_MASTER_SESSION_HOURS` and the other `INTRANET_` names
plain. Netlify's secrets scanner fails the build when a secret's value appears anywhere in
the repository, and those values appear in the code and these docs on purpose. To fix one marked by
mistake, delete it and add it again unticked.

## Netlify features: what SPILL uses, and what each costs (25 October 2026)

Read from this repository; a setting made only in the Netlify UI can't be seen from here and is marked so. "No feature
fee" never means free: requests, bandwidth, function time, Blobs and database work can all be metered on a
credit-based plan. Plan, billing generation and allowances are **unverified** (needs the Netlify UI › Team › Billing).
Nothing here is switched on by this table, and no tracking script is added.

| Feature | Status | Evidence | Cost and notes |
|---|---|---|---|
| Functions (one API function) | used | `netlify/functions/api.mjs:13` (`/api`, `/api/*`) | every API call is a function run; quiet calls answer without the database (`netlify/lib/quiet.mjs`) |
| Scheduled functions | configured; off until the owner enables them | `netlify/functions/worker.mjs:28` (every 5 min, `SPILL_SCHEDULER_ENABLED`), `sync.mjs:29` (every 30 min, 09:00–21:00, gated) | each tick is a function run even when it does nothing |
| Netlify Database (Postgres) | used | `netlify/lib/db.mjs:97` (`@netlify/database`), migrations in `netlify/database/migrations/` | database compute while awake; sleeps when idle |
| Blobs | used | `netlify/lib/quiet.mjs:25,47` (quiet marks, strong consistency) | small reads per timer call; stored bytes metered |
| Build plugin | used | `netlify.toml:18` (`migrations-guard`) | none beyond the build |
| Builds and deploys | used | `netlify.toml:7–9` (`npm run build`, publishes `dist/`) | build minutes; the owner deploys from the laptop |
| Deploy previews / branch deploys | unknown | needs the Netlify UI (Site configuration › Build & deploy) | a preview's deploy may cost no credits but its traffic and functions are metered; keep previews noindex (the `/*` header, `netlify.toml:158–168`) and on fictional data |
| Rollback (publish an earlier deploy) | available | Netlify UI › Deploys; old deploys are kept | none; note a rollback does not roll the database back (migrations stay applied) |
| Headers and CDN cache | used | `netlify.toml:158–219` (CSP, HSTS, noindex, `no-store` on portal/response/join); `netlify/actions/public.mjs:23` (`netlify-cdn-cache-control`, `cache-tag: spill-public`) | cached answers save function runs |
| Cache purge | used (best effort) | `netlify/lib/cdn.mjs:5–6` (`purgeCache({ tags: ["spill-public"] })`) | API call per purge |
| Rate limiting and firewall rules | available, not configured | nothing in `netlify.toml` or function `config`; the drafted rule and what the plan allows are in `docs/NETLIFY-RATE-RULE-DRAFT.md` (30 Oct) | code rules are on every plan, 5 per project on Pro (Netlify docs, read 30 Oct 2026; plan `nf_team_pro` from the connector); SPILL's own buckets (`netlify/lib/ratelimit.mjs`) apply either way |
| Secret scanning (build) | unknown | Netlify scans builds for environment values by default on current plans (unverified); `npm run check` §6 scans the repository | none |
| Observability (function logs, metrics) | available, unconfigured here | needs the Netlify UI › Logs & metrics; SPILL logs no address or case text (`netlify/lib/audit.mjs`) | log retention depends on plan |
| Edge Functions | not used | no `netlify/edge-functions/` | each invocation metered; candidates only for a narrow rule, never a `/*` layer or a cookie check of Connect sessions |
| Netlify Identity | not used (comparison only) | sign-in is Connect SSO (`netlify/actions/auth.mjs:78–200`) and the Admin password (`/portal/a`) | moving to Identity would retire none of the Connect work (Connect stays the roster and grants), add a second account store, and need every staff member re-invited; not proposed |
| Netlify Forms | not used, and kept out | `test/one-queue.test.mjs` fails if a form is marked for Netlify Forms | would copy submissions to Netlify's form store: never for SPILLs, identities, applications or attachments |
| Web Analytics | unknown (the owner reports enabling it) | Netlify UI › Analytics; the site carries no analytics script (`dist/` is checked: only same-origin scripts and the CAPTCHA) | server-side, no script; scope and billing (included or a legacy add-on) need the UI. It sees page paths: the portal is hash-routed and private links carry their token after `#` (`/response/#t=…`, `/join/#t=…`: `netlify/lib/domain/recipient.mjs:76`, `applicants.mjs:106`), which a browser never sends, so no case id or token appears in a path |

## DNS

| Record | Where | Verify |
|---|---|---|
| `badgerspill.org` → Netlify (the domain registrar/DNS host for badgerspill.org; Netlify › Domain management shows the exact records) | registrar for badgerspill.org | Netlify issues the HTTPS certificate |
| DKIM, SPF, DMARC for `badgersupports.org` (sender domain) | Squarespace DNS | `EMAIL-ENABLEMENT.md` §2 |

## Intranet (separate repository — apply the patch first)

Listed in `docs/INTRANET-INTEGRATION.md`: `SPILL_SERVICE_KEYS` (with SPILL's key id/secret),
`SPILL_SSO_SECRET`, `SPILL_SSO_CLIENTS`, the 027 migration, the **SPILL publication list** of resource
ids, and the six SPILL role labels on the right people. The applicants' Connect accounts
(`docs/contracts/INTRANET-API.md` §8–§10) need no new values: the same service key signs them.

## Apps Script (Script Properties)

| Project | Properties |
|---|---|
| Workbook Sync | `SPILL_API_BASE`, `SPILL_KEY_ID`, `SPILL_KEY_SECRET`; optional `SPILL_READINESS_TABS`; optional `SPILL_DRIVE_FOLDER_ID` (the Badger Supports Drive folder for uploads; its key needs the `ops:files` scope) |
| Mail Transport | the three above; `SPILL_TRANSPORT_ENABLED` (only at enablement); `SPILL_SEND_AS` if sending as an alias |
| Identity Sync | the three above; `IDENTITY_WORKBOOK_ID` (from `createIdentityWorkbook()`); `SPILL_IDENTITY_SYNC_ENABLED` |

## In the portal (Operations › Settings — each change needs a reason and is recorded)

| Setting | Who | What to put |
|---|---|---|
| Sender identity | Operations or Technical Coordinator | address, display name, plus-addressing (after testing it) |
| Designated test recipients | Operations or Technical Coordinator | 1–3 staff inboxes at `@wisc.edu` or `@badgersupports.org` |
| UHS program advisor contacts | Associate Director | the program's actual advisors (names and how to reach them) — **not invented here** |
| Student of Concern form / guidance, UHS consultation and urgent-help links | Associate Director | defaults are the official pages; re-check them before launch |
| Program mode | Response Coordinator | Standard, or Finals (48-hour window) during finals |
| Reminder timing, initial offers, topic minimum, invitation length, completion rule | Response Coordinator | defaults are the decided values |
| New / returning supporter requirements | Membership Coordinator | which onboarding items are required each year |
| Student Supporter applications | Membership Coordinator | *Accept Student Supporter applications* on once the forms' wording is approved; auto or manual review; address domains (default `wisc.edu`); link lifetime; the training reminder (hours before); days between reminders and how many at each step (`applications.nudge_days` 7, `applications.nudge_max` 3) |
| Badger Supports Connect accounts | Membership Coordinator | `applications.connect_accounts`: **auto** (default) asks the intranet for the account as soon as an applicant's forms are in; **manual** waits for *Make Connect account* on the applicant's page. Needs the intranet values in rows 7 above; Health shows `intranet.connect` |
| Deadline policy | Operations or Technical Coordinator | v1 is the owner's 12/24/36/48 h; a new version never changes existing assignments |
| Topics and topic → resource categories | Response Coordinator | topics arrive from the Coverage & Comfort form; map each to catalog categories explicitly |
| Test accounts (Operations › Test Accounts) | Admin | three Student Supporter accounts for live testing. Each signs in at the Admin sign-in (`/portal/a`) with its address, or the part before the @, and the password set there. Switched on, it is activated, Active and Available this year, and a coordinator can offer it a real SPILL: it is listed after every real Student Supporter, marked as a test account, and never ticked in advance. It never appears in the directory, Membership or the workbook. Switching it off signs it out and takes it out of matching |

## Content (Portal › Website & email)

Review and approve the copy listed in `docs/CONTENT-APPROVAL.md` (service description, confidentiality
limits, crisis lines, one-time-support wording, testimonials) and the application and onboarding forms
(Website & email › Forms). Publish; check the homepage and `/apply/`.

## Development mode

Set `SPILL_MASTER_ADMINS` (row 15) and `SPILL_TESTING_ALLOWED=1`, deploy, activate the first Admin
account with a one-time code (row 15a), sign in at `/portal/a`, and open Development mode.
Development mode works without the intranet, email or Cloudflare: the stand-in check replaces Turnstile, every
email is caught in the test mailbox instead of sent, `/apply/` is open, and "Load fictional people and
SPILLs" fills the portal (three fictional applicants included).
Testing happens on badgerspill.org (badgerspill.netlify.app was retired as the testing address on 16 Oct 2026).
Only if row 1a names a separate address does SPILL move there while development mode is on: every link it makes
points there, an intranet sign-in begun elsewhere moves there first, and the intranet's `SPILL_SSO_CLIENTS`
must list that address's `/api/auth/callback` beside badgerspill.org's.

## Final checks before switching intake on

- Development mode is off and `SPILL_TESTING_ALLOWED` is removed.
- `npm run check` and `npm test` pass on the commit being deployed.
- `/api/health` shows the expected schema.
- The Turnstile keys are set: intake and applications both refuse to run in production without them.
- Health shows no missing configuration, recent successes for intranet sync and resource export, and
  all three Apps Script heartbeats.
- A fictional test SPILL went end to end (`EMAIL-ENABLEMENT.md` §6).
