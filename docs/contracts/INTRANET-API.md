# Intranet integration contract — SPILL ↔ home.badgersupports.org

Version `2026-11-05.1`. The intranet is the authority for **who a person is, whether their account
is active, which SPILL roles they hold, and the resource catalog**. SPILL is the authority for SPILL
onboarding evidence, activation, annual readiness, availability, the permanent SSID, and everything
about cases. This document is the wire contract; `integrations/intranet/` holds the reviewable
intranet-side patch that implements it, and `ops/fake-intranet.mjs` implements the same contract for
local development and the contract tests (`test/intranet-contract.test.mjs`), which run against both.

Nothing in this contract sends SPILL message text, a SPILLer's identity, a supporter's training notes
or any case data to the intranet.

## Ownership at a glance (25 October 2026)

Connect (the intranet) owns identity, account status and grants (the SPILL role labels), the resource catalog and its
training calendar. SPILL owns cases, the role-specific workflow, onboarding evidence, activation, the SSID and the
encrypted submitter identity, and decides what each role may do. The public website (badgersupports.org) is not a
party to either contract and never receives SPILL case content, a SPILLer's identity or a credential. Every action
below is server to server, signed (§1); an unset key means the action does not exist.

| Exchange | Owner of the data | Allowed fields (nothing else crosses) | Capability and freshness checks | Failure state |
|---|---|---|---|---|
| Sign-in §2 | Connect | the assertion's `sub`, `email`, `aliases`, names, `pronouns`, `active`, `spillRoles`, `profileVersion` (and `photoVersion`, `spillAiPolicy`) | Connect: the member's own session, `SPILL_SSO_CLIENTS`, a one-time 60-second code bound to PKCE. SPILL: state cookie, signature, `aud`/`iss`, `exp`, its own `nonce`; confidential roles only after confirmation inside SPILL | refused with an explanation; no fallback login (§11) |
| Account status §3 | Connect | `sub`, `active`, `email`, `aliases`, `spillRoles`, `profileVersion` (+ §12, §14 fields) | every `SPILL_SESSION_REVALIDATE_MIN` (15) minutes | sessions keep their roles (never wider) for `SPILL_OUTAGE_GRACE_MIN` (30), then are refused |
| Account feed §4 | Connect | `Person` only | the Connect sync: every 30 minutes, 09:00–21:00 Madison, while the portal is in use; every 5 minutes with the scheduler on; Sync Now (`ops.sync`) at any hour | Health shows the last success and the error; nobody is activated or deactivated by a failure |
| Readiness §5 | SPILL | `sub`, `status`, `label`, `programYear`, `ssid`, `updatedAt` | each membership change, at the next sync; *Send statuses to the intranet again* (`ops.sync`) | sent again on the next run; Health `intranet.readiness` |
| Resources §6 | Connect (publication by its directors) | `PublicResource` | hourly; `revision` and `catalogVersion` tell an edit from a re-send; usable while younger than `resources.max_age_days` (14) | last good snapshot; older than that, no recommendations, with the reason |
| Training §7 | Connect | `TrainingEvent` (nothing about who signed up) | hourly; ended sessions dropped at serving | last good snapshot; none: "no sessions listed" |
| Applicant account §8 | Connect makes it; SPILL asks | `email`, `name`, `pronouns`, `applicant`, `profile` (blank fields only) | `applications.connect_accounts`; *Make Connect account* (`applicants.manage`) | applicant stays queued; five tries, then *Try making it again*; Health `intranet.connect`; nothing emailed |
| Set-up link §9–§10 | Connect | `sub`, `returnTo`; the link's token in the fragment | 120-minute single-use token; `returnTo` origin in `SPILL_SSO_CLIENTS` | the portal sign-in instead; one sentence for every failure |
| AI policy §12 | each side its own agreement | `ref`, `sub`, `docId`, `version`, `sha256`, `acceptedAt` | current version and matching hash only | kept on SPILL, sent again each sync; Health `intranet.policy` |
| Suspension §13 | SPILL asks; Connect records | `ref`, `sub`, `suspended`, `at` (never the reason) | `membership.suspend` on SPILL; only someone whose one SPILL role is Student Supporter | holds on SPILL; sent again each sync; Health `intranet.suspend` |
| Photos §14 | Connect (an upload on SPILL is offered to Connect) | `sub`, `version`, `dataUrl` or `url` | only when `photoVersion` moved; checked type and size; staff only | the photo SPILL holds, or initials; Health `intranet.photos` |

**Unverified live settings.** This repository cannot read production: whether `INTRANET_SERVICE_KEY_ID`,
`INTRANET_SERVICE_SECRET`, `INTRANET_SSO_SECRET`, `SPILL_SSO_CLIENTS`, `SPILL_HOURLY_SYNC`, `SPILL_SCHEDULER_ENABLED`,
`SPILL_SESSION_REVALIDATE_MIN` and `SPILL_OUTAGE_GRACE_MIN` are set, and to what, and which of §12–§14 the live intranet
answers, are the owner's to confirm (Operations › Health shows the last run of each part).

## 1. Two credentials, two directions

| Direction | Credential | Where it lives | Used for |
|---|---|---|---|
| SPILL → intranet (server to server) | `INTRANET_SERVICE_KEY_ID` + `INTRANET_SERVICE_SECRET` | SPILL env; intranet env `SPILL_SERVICE_KEYS` | §3–§6 |
| Intranet → SPILL (assertion signature) | `INTRANET_SSO_SECRET` | both envs, never in a browser | signing the identity assertion in §2 |

Service requests are `POST https://home.badgersupports.org/api` with body `{ "action": "<name>", ... }`
and the same four signing headers as `docs/contracts/SERVICE-API.md` §1 (path `/api`). The intranet's
browser session cookie is never sent by SPILL and is never accepted for these actions. Each service
action is tier `public` in the intranet router and carries its own lock, the pattern the intranet
already uses for `ingestNewsletter` and `bootstrap`: an unset key means the action does not exist, and
a failed check answers exactly like an unknown action.

## 2. Sign-in (authorization code with PKCE)

Cookies cannot be shared between `badgerspill.org` and `home.badgersupports.org`, and SPILL never sees
a password. Sign-in is a redirect round trip:

1. Browser → `GET https://badgerspill.org/api/auth/login?next=/portal/` . SPILL stores
   `{state, codeVerifier, nonce, next}` server-side (10 minutes), sets the `__Host-spill_auth` cookie
   to the state's hash, and redirects to
   `https://home.badgersupports.org/spill-sso.html#client=badger-spill&state=…&challenge=…&nonce=…&redirect=https%3A%2F%2Fbadgerspill.org%2Fapi%2Fauth%2Fcallback`.
   The intranet binds the `nonce` to the code and returns it inside the signed assertion.
   The parameters ride in the fragment so they never reach a server log.
   `redirect` is the callback on the address the sign-in runs on: `SPILL_SITE_ORIGIN` (badgerspill.org), or
   `SPILL_TESTING_ORIGIN` while testing mode is on if that names a separate address. The state cookie is
   bound to one host, so a sign-in begun on another address is first sent there, once
   (`/api/auth/login?hop=1&next=…`). Every callback in use is in `SPILL_SSO_CLIENTS`.
2. `spill-sso.html` (a static intranet page) calls the intranet action **`spillSsoAuthorize`**
   (tier `user`, so it requires the member's own intranet session and the current privacy-notice
   acceptance) with `{client, redirect, state, challenge}`. If the member is not signed in, the page
   shows the intranet's own sign-in form (the existing `login` action) and then continues.
   The action checks `client` and `redirect` against `SPILL_SSO_CLIENTS`, refuses an inactive account,
   and mints a one-time **code** (32 random bytes, stored as SHA-256, 60-second life, bound to the
   username, subject, client, redirect and challenge). Reply: `{ok, redirect: "<redirect>?code=…&state=…"}`.
3. SPILL's callback checks `state` against the cookie and the stored request, then calls
   **`spillSsoToken`** (service-signed) with `{client, code, verifier, redirect}`. The intranet
   verifies `base64url(SHA-256(verifier)) === challenge`, spends the code (a second use fails and
   is logged), and returns the assertion:

```json
{ "ok": true,
  "assertion": {
    "v": 1, "iss": "https://home.badgersupports.org", "aud": "badger-spill",
    "iat": 1791374400, "exp": 1791374700, "nonce": "<from step 1>",
    "sub": "sub_3f9c…",            // stable, opaque, never reused, never an address
    "email": "bucky@wisc.edu",      // current primary address (the intranet username today)
    "aliases": ["bucky@badgersupports.org"],
    "name": "Bucky Badger", "preferredName": "Bucky", "pronouns": "he/him",
    "active": true,
    "spillRoles": ["SPILL Student Supporter"],
    "profileVersion": "2026-10-07T13:02:11.000Z"
  },
  "sig": "base64url(HMAC-SHA256(INTRANET_SSO_SECRET, canonicalJSON(assertion)))" }
```

`canonicalJSON` sorts object keys recursively and emits no whitespace. SPILL refuses an assertion
with a bad signature, a wrong `aud`/`iss`, an `exp` in the past, a `nonce` it did not issue, or
`active: false`. It never creates a SPILL account for an address the intranet does not assert.

**`spillRoles`** (here, in §3 and in §4) holds only SPILL's six role labels, spelled exactly:
`Associate Director of Badger SPILL`, `SPILL Membership Coordinator`, `SPILL Operations Coordinator`,
`SPILL Response Coordinator`, `SPILL Technical Coordinator`, `SPILL Student Supporter` (the owner's
rulings, 9 October 2026). The intranet reads the labels it held before as: Student Supporter and
Trainee → SPILL Student Supporter; Response Coordinator → SPILL Response Coordinator; the general
Coordinator → no SPILL role until a super admin ticks one of the six on that person's page (never a role
read off a title). SPILL matches the labels trimmed and
case-insensitively, ignores anything else, and decides what each role can do (`docs/ROLE-ACCESS-MATRIX.md`).

**A seventh label, `SPILL Admin`** (the owner, 11 October 2026: two SPILL Admins), may appear in the same list.
It is not a SPILL role and not membership: no SPILL tag, no training. On SPILL it gives the standing of an
Admin who signs in with the password (everything but that account's own password), once an Admin who signs in
with the password has confirmed that person in it; until then the account can sign in and see that it waits.
SPILL confirms at most two holders at a time (`netlify/lib/roles.mjs` › `ADMIN_LIMIT`). The intranet may let up
to two accounts hold it; only a super admin sets it, and a roster upload cannot.

### 2a. One Connect sign-in entry (N6; local implementation, coordinated release required)

The portal presents **Sign In with Badger Supports Connect**. Credential entry, Google/password availability and
eligible existing-session reuse belong to Connect. SPILL collects no email or provider choice and has no separate
Google switch. This replaces the G1 flow preserved in DECISIONS. Deploy only after the Connect companion patch is
reviewed, applied and verified; an unpatched Connect treats the new generic marker as password-only.

- `GET /api/auth/login` stores `provider=connect` and places it in Connect's fragment. No email hint is collected.
  Admin account linking deliberately stores/sends `provider=password`; `/portal/a` keeps password recovery.
- Connect accepts `provider=connect` for either eligible session method. Without a session, its own configured Google
  availability selects its existing credential form. Legacy explicit `google` and `password` retain their meanings;
  missing/unknown modes remain password-only. The Connect logo's password override also remains password-only.
- Google callback resume preserves the validated `connect` request marker. Provider is a request mode, never proof
  of identity. Assertions sign the actual method, exactly `password` or `google`; unknown/missing methods are refused.
  A password-only request refuses a Google assertion. A generic request accepts either valid signed method.
- Connect refuses Google token exchange after Google becomes unavailable. SPILL retains the actual method in its
  session but no longer revokes sessions based on the retired local `signin.google` value. Migration 036 retires that
  current setting; its version history remains. Existing revocations are not undone.
- State cookie, nonce, signature, issuer/audience, PKCE, one-use/expiring code, allowed redirect, account activity,
  SPILL-role, onboarding, activation, suspension, privacy notice and confidential-permission checks remain in force.
  A Connect session never counts as an Admin password sign-in.
- Service-signed `spillSigninQuotes` remains `{ok,quotes,google}` for compatibility. SPILL's public sign-in answer uses
  only optional shared quotes; quote failure cannot prevent the generic button from appearing.

The task handoff contains `connect-companion/connect-entry.patch`, base-byte fingerprints and a separate scratch
copy. These are review artifacts, not changes to the actual Connect repository or evidence of real Google sign-in.

## 3. Account status — `spillAccountStatus`

`{ action: "spillAccountStatus", subjects: ["sub_…", …] }` (≤ 200) →
`{ ok, asOf, people: [ { sub, active, email, aliases, spillRoles, profileVersion } ] }` (with `photoVersion`, §14,
`spillAiPolicy`, §12, and `title`, `exitKind` and `spillAdminDesignee` (§4), once the intranet sends them).
A subject the intranet no longer knows is returned as `{sub, active:false, gone:true}`.
SPILL calls this to revalidate a session older than `SPILL_SESSION_REVALIDATE_MIN` (15 minutes).

## 4. Account feed — `spillAccountFeed`

`{ action: "spillAccountFeed", since: "<cursor>|null", limit: 100 }` (`limit` 1–500) →
`{ ok, cursor, more, schema: 1, people: [ Person ] }`.

```
Person = { sub, email, aliases, name, preferredName, pronouns, active,
           spillRoles: [...], updatedAt, removedFromSpill: bool,
           photoVersion,                        // from 2026-10-16 (§14); absent until the intranet sends it
           spillAiPolicy,                       // from 2026-10-17 (§12); absent until the intranet sends it
           title,                               // from 2026-11-21 (below); absent until the intranet sends it
           exitKind,                            // from 2026-12-03 (below); sent on every record, "" when no mark is held
           spillAdminDesignee }                 // from 2026-12-02 (below); the intranet sends it on every record
```

The feed contains everyone who holds a SPILL role now, and anyone who held one and lost it (with
`removedFromSpill: true`), changed since the cursor. These are the **only** fields that cross: no tier,
area, payroll, phone, graduation date, T-shirt or any other roster column — with the two exceptions below.

**`title`** (from 2026-11-21) is the person's current title on Connect, spelled as Connect's title
ladder spells it, and it crosses for exactly one use: SPILL reads one value from it, `Managing
Director`, which is the title that can carry SPILL Admin standing (the owner, 21 November 2026:
"Managing Director should grant SPILL Admin"; `netlify/lib/roles.mjs` › `ADMIN_TITLE`). Since the
owner's ruling of 2 December 2026 the title alone no longer grants the standing: it does so only
for the one designee (below), and only once a current SPILL Admin confirms the grant inside SPILL.
The standing ends at the sync that stops showing the title or the designation; a SPILL Admin label
the person also holds is unaffected either way. No other title gives anything, and the title is
used for nothing else. The §2 assertion and the §3 answer carry it the same way; a record that
omits it leaves the title SPILL last saw in place.

**`spillAdminDesignee`** (from 2026-12-02) is `true` only on the record of the one person Connect
names as the SPILL Admin designee among its Managing Directors (Connect's own setting; Connect
allows one or two Managing Directors and exactly one designee). Only the designee's title produces
a grant in SPILL: the sync opens a pending confirmation for that person, and a current SPILL Admin
confirms it before any Admin standing takes effect. A Managing Director whose record carries
`false` produces no grant and no confirmation row. When the designation moves, the sync that first
shows it revokes the old designee's title grant and opens the new designee's as pending. The §2
assertion and the §3 answer carry it the same way; a record that omits it leaves the value SPILL
last saw in place.

**`exitKind`** (from 2026-12-03) is the person's exit mark on Connect — `"graduated"` or `"fired"`,
set when an admin marks them Graduated or Fired (Connect's `people.exit_kind`, by
`adminSetExitStatus`), or `""` when the person holds no mark. It crosses for exactly one use: the
account-end emails (the owner's direction, 2 December 2026). A record that brings the
`"graduated"` mark while the person's standing is ended — by that record, or already ended
before it — queues the graduation email; a `"fired"` mark takes no email of its own, and the
removal email carries that ending when the record removes the person. Unlike `title` it is sent
on every record, the empty string included: SPILL keeps the mark it last saw (its own
`people.exit_kind`), so `""` is how a lifted mark is reported, and a mark lifted and later set
again is a new event. The §2 assertion and the §3 answer carry it the same way the title is
carried — present when a mark is held, absent when none is. Nothing else about graduation
crosses with it: no date and no ceremony, only the mark. The profile photo crosses only as
§14 says: its version here, the picture through its own action. SPILL applies the feed every 30 minutes from 9am to 9pm Madison while the portal is in use
(hourly until 11 October 2026, every 5 minutes until 20 October 2026) and on demand from the health screen, 100
people a page, keeping each page's cursor as the page is applied, so a long backlog carries on over several runs. An
address change arrives as the same `sub` with a new `email`, so the existing SPILL person, SSID and
history follow it. `active:false` or `removedFromSpill:true` ends every SPILL session for that person
at once.

**Stable subject.** The intranet keys people by lower-cased address. The patch adds an immutable
`subject` column, backfilled for every existing row and minted for every new one, carried across any
re-keying of a person, and never derived from the address.

## 5. Readiness write-back — `spillReadinessUpdate`

`{ action: "spillReadinessUpdate", updates: [ { sub, status, label, programYear, ssid, updatedAt } ] }` →
`{ ok, applied, unknown: [sub…] }`. Writes one display-only field, `profile.spillStatus`, which the
intranet may show on a person's page (for example *Student Supporter · active 2026–27*). Besides the
profile answers an applicant's account starts with (§8), it is the only SPILL → intranet write; it
grants nothing on the intranet, and it never creates a person.

**`ssid`** (from `2026-10-09.2`) is the person's permanent SPILL supporter ID, `#` and four to six
digits, or `null` until SPILL activates them. SPILL issues it and is its only source. The intranet
keeps it as `profile.spillStatus.ssid` and shows it, read-only, with the person's SPILL status on their
Admin page and in Admin › People, and to the member on their own My Account; it is never typed in on the intranet and never sent back. Anything else in the
field is stored as `null`. An intranet without this field drops it and is otherwise unaffected.

`status` is SPILL's onboarding stage (`onboarding`, `ready`, `offered`, `awaiting_activation`,
`active` and the others the practice SPILL passes through), or `none` with an empty `label` for someone
SPILL holds no Student Supporter record for, such as a coordinator who isn't also a supporter: the
intranet shows nothing for them.

SPILL sends an update whenever its membership record for a linked person changes (an activation, a
roster upload, the intranet linking them, a readiness change), and Operations › Health › *Send
statuses to the intranet again* sends everyone's at once.

Shared profile fields (name, pronouns, addresses) are **not** editable in SPILL. The SPILL profile
screen links to the intranet's own account page; this keeps one master copy.

## 6. Resource export — `spillResourceExport`

`{ action: "spillResourceExport", since: "<catalogVersion>|null" }` →

```
{ ok, schema: 1, catalogVersion: "<sha256 of the exported records>", sourceUpdatedAt,
  publication: { version, updatedAt, updatedBy: "<display name>", count },
  unchanged: bool,                 // true when `since` equals catalogVersion; records omitted
  resources: [ PublicResource ] }

PublicResource = { id, revision, name, aka, summary, bestFor, nextStep, limitations,
  action: { label, channel, url }, url, contact: { phone, email, text, booking },
  location: { where, campus }, hours, afterHours, cost: { code, note }, eligibility,
  languages, accessibility, categories: [...], primaryCategory, modality: [...],
  audience: [...], availability: [...], verifiedAt }
```

**`availability`** (from 2026-10-19, needs the intranet): the library's `avail` list as it stands (`24_7`,
`weekdays`, `evenings`, `weekends`, `semester_schedule`, …), for the Availability filter on SPILL's public Resources
page. An empty list may be sent as `[]` or left out. Until the intranet sends it, SPILL's page shows no Availability
group; a resource without it stores exactly as before, so its arrival is the only revision change it causes. The
other filter groups read fields already here: `cost.code`, `audience`, `modality` and `location.campus`.

**Effective catalog.** The intranet resolves the catalog the same way its own pages do: the runtime
replacement stored under `kv:resources` when it exists, otherwise the generated baseline compiled into
the function bundle (`netlify/lib/builtin-resources.mjs`, generated from `repo/modules/resources.json`
by the patch's `derive-builtin-resources.mjs`). It never fetches its own static file and never scrapes.

**Publication is explicit.** Only ids listed in `kv:spill_resource_publication.approvedIds` are
exported. `hidden`, a missing id, or a resource deleted from the catalog all mean *not exported*; the
`hidden` flag is not treated as approval. Directors edit the approved list on the intranet's
Resources admin pane (`adminSaveSpillPublication`, tier admin), which is logged like every other
admin save. Unknown fields are never exported, and empty source values are exported as `null`, not
invented. `revision` is the SHA-256 of the exported record, so SPILL can tell an edit from a re-send.

SPILL stores each export as a snapshot with per-resource revisions. A resource that disappears from
the export is marked **withdrawn**: it is never offered as a new recommendation, and responses that
already included it keep the copy they were approved with, shown with an *unavailable* note.

## 7. Training sessions — `spillTrainingEvents`

`{ action: "spillTrainingEvents", since: "<version>|null" }` →

```
{ ok, schema: 1, version: "<sha256 of the exported list>", tz: "America/Chicago", today: "YYYY-MM-DD",
  unchanged: bool,                 // true when `since` equals version; events omitted
  events: [ TrainingEvent ] }      // at most 40, soonest first

TrainingEvent = { id, name, date, endDate, start, end, startUtc, endUtc,
  location, whoFor, description, signupUrl, full }
```

**Which events.** Only events on the intranet's calendar marked **SPILL** (`spill: true`: set
automatically for a category whose team is Student Supporter Training, or by the event editor's tick) that members can see today and that haven't
ended. `signupUrl` is the event's own sign-up form link, exported unchanged (https only), so the SPILL
homepage sends people to the same form. `description` is plain text (600 characters at most); `full`
says the event is marked full. Nothing about who signed up crosses.

SPILL stores each answer as a snapshot (`training_event_snapshots`), refreshes it hourly from the
worker (Operations › *Refresh training sessions* forces it), and serves it to the homepage at
`GET /api/public/training`, which drops sessions that have ended since. While testing mode is on, a
fictional snapshot is used instead and is removed when testing mode is turned off.

## 8. An applicant's Connect account — `spillApplicantAccount`

Asked by SPILL's worker once an applicant has finished onboarding (setting
`applications.connect_accounts`: **auto** when the forms are in, **manual** when Membership presses
*Make Connect account*). Signed like every server-only action.

`{ action: "spillApplicantAccount", email, name, pronouns, applicant: "AP-…", profile }` →

```
{ ok, outcome: "created" | "existing" | "inactive", person?: Person }

profile = { phone, expectedGrad, tshirt, majors, favProgram, funFact, bio, instagram, linkedin }
```

**`profile`** (from `2026-10-09.2`) holds the applicant's own answers for the intranet roster's
own-words fields (its `netlify/lib/fields.mjs`, the "them" group), each a plain string of at most 2,000
characters, and any of them left out when the applicant gave no answer. The phone number and expected
graduation come from the application; the rest from the onboarding form, from the questions an editor
marks as filling that field (Portal › Website & email › Forms). For a **created** or **existing** account
the intranet writes each into the person's roster profile **only where that field is still blank**,
tidied the way its roster upload tidies the same column (phone to one format, a graduation term as
*Spring 2028*, a T-shirt size from XS to XXL), so nothing a member or a director already set is ever
overwritten. Nothing is written for an **inactive** account. An intranet without this field ignores it.

- **created** — the intranet made an active `member` with the SPILL role SPILL Student Supporter and their pronouns,
  **no password** and `must_change` set, and recorded it in `spill_accounts_made` with the application
  reference (nothing else about the application crosses). Nobody can sign in to it until the person
  chooses a password (§9, §10).
- **existing** — the address (or one of its aliases) already has an account. It is linked, not
  duplicated; SPILL Student Supporter is added only when it holds no SPILL role at all. Its password is never touched.
- **inactive** — the account exists and is switched off. The intranet does not switch it back on; a
  director decides. SPILL says so on the applicant's page and sends nothing.

The intranet never makes a director or super, and never changes a role an existing account holds.

**Asked of the intranet, 11 October 2026** (Exchange `CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11`,
not yet answered): a **created** account starts with Level *Volunteer*, Role *SPILL Student Supporter* and
Directorate *Badger SPILL* filled in; and it stays off Connect's People feed and directory until SPILL
reports `status: "active"` for it (§5), while sign-in and everything else work from the start. SPILL sends
nothing new for either: the activation already reaches the intranet through §5.
SPILL treats any other `outcome` as a failure. SPILL links `person` exactly as a sign-in would
(`people.intranet_subject`), so the person's onboarding evidence follows them.

## 9. A one-time set-up link — `spillAccountSetupLink`

Asked by SPILL when the applicant presses *Set up my account* on `/join/` (never in an email: the link
lives two hours).

`{ action: "spillAccountSetupLink", sub, returnTo: "https://badgerspill.org/portal/" }` →

```
{ ok, url: "https://<intranet>/spill-welcome.html#t=<token>", expiresAt }   // made by SPILL, no password yet
{ ok, ready: true }                                                          // they have chosen one already
{ ok, notOurs: true }                                                        // not an account SPILL made, or switched off
```

The token is 256 random bits, in the **fragment** (never in a server log or a Referer header), stored
only as a SHA-256 hash, valid for 120 minutes. `returnTo` is honoured only when its origin is one of
the redirect origins in `SPILL_SSO_CLIENTS`; the page then sends the person to that site's `/portal/`,
otherwise nowhere. SPILL opens `url` only when it starts with `INTRANET_ORIGIN`. On `ready` or
`notOurs`, SPILL shows the portal sign-in instead.

## 10. The set-up page — `spillAccountSetup`

`/spill-welcome.html` on the intranet (no session: the person has never signed in) calls it twice:

```
{ action: "spillAccountSetup", token }            → { ok, email, name, next }   // who this is for
{ action: "spillAccountSetup", token, password }  → { ok, next }                // sets it
```

The password must meet the intranet's own floor (`MIN_PASSWORD_LEN`, 8). Setting it spends the link in
the same statement, retires every other link for that person, clears `must_change` and ends any
session (the intranet's `setOwnPassword`). Every failure (unknown, used, expired, switched off, a
password already set) answers with the same sentence. From then on the person signs in to SPILL the
normal way (§2).

## 11. Failure behaviour SPILL implements

- Intranet unreachable during sign-in → sign-in is refused with an explanation. No fallback login.
- Intranet unreachable during revalidation → a session validated within the last
  `SPILL_OUTAGE_GRACE_MIN` (30) minutes continues with the roles it had (never wider); after that
  every protected request is refused until revalidation succeeds.
- Feed failure → last successful sync time and the error appear on the health screen; nothing is
  deactivated or activated because of a failure.
- Resource export failure → the last good snapshot is used while it is younger than
  `resources.max_age_days` (setting, default 14); older than that, the picker refuses to offer
  recommendations and says why. An empty export is treated as a failure unless the publication list
  itself is empty.
- Training export failure → the last good snapshot stays on the homepage (ended sessions still drop
  off); with none, *Get involved* says there are no sessions listed right now.
- Connect account failure (§8) → the applicant stays *queued*; SPILL tries again on the next worker run,
  five times in all, then says it couldn't be made, with *Try making it again* on the applicant's page.
  Health shows `intranet.connect`. Nothing is emailed until an account exists.
- Suspension failure (§13) → the suspension or restore holds on SPILL regardless; the person's page says
  Connect hasn't recorded it yet, the next sync sends it again, and Health shows `intranet.suspend`.
- Profile photo failure (§14) → the person keeps the photo SPILL already holds, or their initials; the next sync
  (every 30 minutes by day) asks again. Health shows `intranet.photos`. Nothing else waits for it.
- Policy agreement failure (§12) → the agreement stays on SPILL, marked not yet on the intranet, and the
  next sync (every 30 minutes by day) sends it again. Health shows `intranet.policy`. Nothing on SPILL waits for it: the
  person can accept SPILLs as soon as they agree on SPILL.

## 12. The Badger SPILL AI Policy — `spillPolicyAcceptance` (from 2026-10-10, needs the intranet)

The owner, 10 October 2026: every Student Supporter agrees to the Badger SPILL AI Policy, and "if you
agree on SPILL it also clears it on the intranet". The policy is the intranet's notice document
`spill-ai-use` (module `spill-ai-policy`, requirement *Badger SPILL AI Policy*, `completeFrom:
{ notice: "spill-ai-use" }`). SPILL shows the same text, word for word (`site/shared/ai-policy.mjs`), and
records each agreement in `policy_acceptances`.

`{ action: "spillPolicyAcceptance", acceptances: [ { ref, sub, docId, version, sha256, acceptedAt } ] }` →
`{ ok, results: [ { ref, outcome } ] }`, at most 200 per call, sent by the Connect sync (§4's schedule).

- `sub` is the person's opaque subject; `docId` is always `spill-ai-use`; `version` and `sha256` are the
  version SPILL showed and the hash the intranet records for it; `acceptedAt` is when they agreed.
- The intranet records an acceptance for that member, document and version, as its own `acceptNotice`
  would, marked as coming from Badger SPILL, **only when** `version` is the document's current version and
  `sha256` matches it. Then `outcome` is `recorded`, or `existing` when the member already holds one.
- Otherwise `outcome` is `stale` (another version), `unknown` (no such member), or `refused` (any other
  document id, which the intranet never records from SPILL). SPILL marks only `recorded` and `existing`
  as done; it sends the rest again with the next sync until the policy versions agree.
- Server only, signed like every action here. It writes nothing but the acceptance row, grants nothing,
  and never creates a person. Nothing about SPILL's cases crosses.

Until the intranet answers for this action it answers like an unknown action; SPILL keeps the
agreements and tries again with every sync (§11).

**The other way: an agreement made on Connect (from 2026-10-17, needs the intranet).** The owner, 16 October 2026:
"Either site clears both". Wherever a Person crosses (the sign-in assertion §2, account status §3, the feed §4), it
carries `spillAiPolicy`:

```
spillAiPolicy = { version, sha256, acceptedAt } | null
```

- It is the member's newest agreement to the **current** version of `spill-ai-use` that Connect holds, made on either
  site; `null` when they hold none for the current version. `version` and `sha256` are the values
  `spillPolicyAcceptance` checks; `acceptedAt` is an ISO 8601 time. Nothing else about the member's notices crosses.
- **Agreeing on Connect counts as a change for the feed** (it moves `people.updated_at`), so the member comes through
  it again at the next sync (§4). **Publishing a new version** makes everyone's field `null` at their next appearance.
- SPILL records an agreement for that person **only when** `version` is the version SPILL shows and `sha256` matches
  it (`site/shared/ai-policy.mjs`), at Connect's `acceptedAt`, as already held by Connect (it never sends that one
  back). It is audited as made on Connect. Anything else — another version, a bad hash, a time that isn't one — is
  ignored, and the member is asked on SPILL as before.
- `null`, or a Person without the field (an intranet that doesn't send it yet), never removes an agreement SPILL
  holds: an agreement is a record, and SPILL's own still goes to Connect through `spillPolicyAcceptance`.

**Policy revisions — `policy-revisions-v1` (amendment, 9 November 2026; additive: the legacy shapes
above keep their meaning).** Agreed through the Exchange seam of 5 November 2026; Connect's producer
is built there (its commit `af049cc`), and SPILL's consumer is built here against it. The seam's
design record is the Exchange item `SPILL-POLICY-REVISION-SEAM-2026-11-05`.

1. **`spillPolicyDocument`** (new). It is signed exactly as every SPILL→Connect call is, and it is
   refused like an unknown action when unsigned, wrongly signed, signed with the public website's
   key, or replayed.
   - Request: `{ revision?: <64 lowercase hex>, docId?: "spill-ai-use" }`. Leave out `revision` for
     the current words.
   - Answer: `{ ok, schema: 1, capability: "policy-revisions-v1", bodyFormat: "connect-notice-json-v1",
     docId: "spill-ai-use", revisionId, version, body, sha256, mintedAt (ISO or null),
     material (true/false or null), current: { version, sha256, sourceOrder: { epoch, sequence } },
     adoption: { status: "unknown" } }`.
   - `sha256` = `revisionId` = SHA-256 of the exact UTF-8 bytes of `body` as stored. SPILL verifies
     it before parsing, and never re-serialises. The built-in v1.0 body is 4,292 bytes,
     `68ea33e5…0ba39`.
   - Refusals, each with `ok: false` and words: another `docId`; a malformed `revision`;
     `unknownRevision: true` for a hash Connect does not hold — the words a same-version correction
     replaced are not held either (item 3, amendment of 28 November 2026); a stored body whose bytes
     do not match their hash; a body over 262,144 bytes, refused whole.
   - `epoch` is 32 hex characters, minted once and kept. `sequence` starts at 0 and goes up by one
     each time the current version or hash differs from the last one stamped, including a move back
     to older words or a site restore. It never goes down. One limit: if the words change and change
     back between two reads, the sequence does not move.
   - SPILL keeps every revision it is sent, word for word, and a current pointer in Connect's order:
     same epoch and a lower sequence is stale and refused; an equal sequence must name the same
     revision; a different epoch is held, never silently adopted. A failed or refused fetch keeps
     the last valid words and is recorded as not fresh.
2. **Account feed, `spillAccountFeed`.** SPILL sends `capabilities: ["policy-revisions-v1"]` and each
   live person also carries `spillAiPolicyRevision`: null, or
   `{ evidence: { docId, acceptedVersion, acceptedSha256 (null when the stored row has none),
   acceptedAt, provenance: "connect" | "badger-spill" | "unknown" }, current: { satisfiesCurrent,
   evaluatedVersion, evaluatedSha256, sourceOrder, rule: "same-version" } }`.
   `evidence` is the member's newest stored row as recorded, never the current hash. Without the
   capability, nothing changes. `spillAiPolicy` (three fields) keeps its old meaning, the SSO
   assertion and `spillAccountStatus` are unchanged. SPILL records the evidence as its own row, with
   its original version, hash and time, already held by Connect; a stored row with no hash stays
   unknown and is never fabricated into one.
3. **`spillPolicyAcceptance`, recorded evidence** (new item kind).
   `{ kind: "recorded-evidence", ref, sub, docId: "spill-ai-use", version, sha256, acceptedAt }`.
   - `ref` is required: SPILL's stable id for that agreement.
   - `acceptedAt` must be ISO 8601 UTC and no more than 300 seconds ahead of Connect's clock. It is
     refused, never clamped.
   - `version` and `sha256` must name one revision Connect holds.
   - Outcomes: `recorded`; `existing` (the same ref with the same facts); `unknown-revision`;
     `unknown` (no such subject); `refused` with `reason` in
     `ref-missing`, `version-invalid`, `sha256-invalid`, `accepted-at-invalid`, `accepted-at-future`,
     `ref-reused` (the same ref with different facts, never overwritten).
   - The row keeps the original version, hash and time, so arriving late never makes it count for
     newer words. Whether the member is current is decided by the unchanged same-version rule.
     Items without `kind` behave exactly as before (`stale` unless current).
   - **Amendment, 28 November 2026 (the owner's legal-save ruling: "I only want members to have to
     accept a new version when I explicitly say so").** An ordinary save in Connect now edits the
     current version's words in place: the store holds one row per version, carrying that version's
     current words, and minted versions whole. Evidence naming words a correction replaced is
     answered `unknown-revision` for good — the pair names nothing Connect holds, the same answer a
     revision never held gets. SPILL drops such a delivery: the row is marked refused (migration
     078) and not offered again, and it stays SPILL's own record, counting here exactly as before.
     Evidence naming a revision Connect still holds — an older version's words as they now stand —
     is recorded as it always was.
4. **The browser half.** Connect's own button takes `shown: { version, sha256 }`, the pair its page
   loaded, and refuses with `stale: true` and nothing written when either is no longer current.
   SPILL's own page does the same against what it holds: the agree call carries the pair the page
   showed, and the server refuses when the pair is not what SPILL shows, or when Connect currently
   holds a different version than the page shows.

What Connect did not build: no adoption record, no new eligibility gate and no new role, mail or grant.

## 13. Suspending a Student Supporter — `spillSuspendAccount` (from 2026-10-11, needs the intranet)

The owner, 11 October 2026: suspending someone's Student Supporter account "will suspend their intranet
account, or suspend their intranet account which suspends their spill account".

**Connect → SPILL needs nothing new.** An account switched off on Connect arrives as `active:false` (the
feed, §4; the session check every 15 minutes, §3; or at sign-in) and ends SPILL access at once,
until Connect switches it on again.

**SPILL → Connect.** Membership Coordinators and Associate Directors (`membership.suspend`) suspend, with
a reason, someone whose only SPILL role is Student Supporter. SPILL ends their sessions, refuses
sign-in, offers them nothing and lets go of their open SPILLs straight away, without waiting for the
intranet. The next Connect sync (§4's schedule) then sends:

`{ action: "spillSuspendAccount", changes: [ { ref, sub, suspended, at } ] }` →
`{ ok, results: [ { ref, outcome } ] }`, at most 100 per call.

- `suspended: true` asks the intranet to suspend that member's account (no sign-in, no session, as a
  director's own suspension would), marked as asked for by Badger SPILL. `suspended: false` asks it to lift
  **only a suspension SPILL asked for**; one a director made on Connect stays.
- `at` is when the change was made on SPILL. A change older than one the intranet already holds for that
  member answers `existing` and changes nothing.
- `outcome`: `recorded`, `existing` (already so), `unknown` (no such member), or `refused` (the intranet
  declines, for example an account holding a Badger Supports role SPILL does not manage). SPILL marks only
  `recorded` and `existing` as done and sends the rest again with the next sync. The reason SPILL holds
  never crosses.
- Server only, signed like every action here. It never creates a person and never changes a role.

Until the intranet answers for this action it answers like an unknown action: the suspension holds on
SPILL, the person's page says Connect hasn't been told yet, and Health shows `intranet.suspend` (§11).

## 14. Profile photos — `photoVersion` and `spillProfilePhoto` (from 2026-10-16, needs the intranet)

The owner, 16 October 2026: "sync Badger Connect profile photos to Badger SPILL". A member's Connect photo (the one
they upload under their own profile, `photo:<username>`) shows beside their name in the SPILL portal.

**The version.** Wherever a Person crosses (the sign-in assertion §2, account status §3, the feed §4), it carries
`photoVersion`: a short opaque string, at most 100 characters, that changes whenever the member's photo changes,
and `null` when they have none. A hash of the stored photo does it. **Uploading, replacing or removing a photo
counts as a change for the feed**, so the person comes through it again with the new version. A Person without the
field (an intranet that doesn't send photos yet) changes nothing on SPILL.

**The picture.** `{ action: "spillProfilePhoto", subs: [ ... ] }` → `{ ok, photos: [ { sub, version, dataUrl } ] }`,
at most 50 subjects per call, one answer for each subject asked.

- `dataUrl` is the photo as Connect stores it, `data:image/jpeg;base64,…` (PNG and WebP are accepted too), and
  `version` is the same value the feed carries. Both are `null` when the member has no photo, or when the subject is
  not an active account holding a SPILL role now (inactive, removed from SPILL, unknown). The intranet never sends
  anyone else's photo.
- **A photo added as a link (from 2026-10-17).** The owner, 17 October 2026: "I need Badger SPILL to be able to read
  links from Connect for photos". When the member's photo is a link rather than an upload, the answer is
  `{ sub, version, dataUrl: null, url }`: `url` is the link exactly as the member saved it (https only; Connect sends
  nothing for any other kind), and `version` changes whenever the link does (a hash of it), so `photoVersion` in the
  feed and elsewhere is set for a link photo as for an upload, and changing or removing the link counts as a change
  for the feed. An intranet that doesn't send `url` yet leaves link photos as no photo, as before.
- SPILL asks only for subjects whose `photoVersion` moved, once per change, in the Connect sync (§4's schedule). The one exception
  is pressed by hand: Operations › Health › *Copy All Photos* (from 2026-10-17) asks again for every subject SPILL
  holds a version for, still at most 50 a call, and keeps each answer as above.
- Server only, signed like every action here. It reads the photo and writes nothing.

**What SPILL does with it.** It keeps one photo per person. An uploaded picture is decoded and checked to really be a
JPEG, PNG or WebP of at most 64 KiB (never SVG); anything else is no photo and the portal shows initials. A `url` is
kept as the link and never fetched (from 2026-10-17, the owner: "have connect display the photo as a link, that SPILL
can just display, and not need to transfer over large files"): https on port 443 to a host name (never an address
written as numbers, localhost or a .local name), no user or password, at most 2,048 characters, or it is no photo.
The portal's avatars load the picture from the link in the staff member's browser, of any size, with no page address
sent; a link that gives no picture shows initials. It shows the photo only to signed-in staff in the portal: the person themselves,
and People › Directory, which lists everyone with SPILL access. Never a public page, an email, an export or a
SPILLer's response page; Student Supporters stay anonymous to SPILLers. The photo or link is deleted when the version
becomes `null`, when the account is switched off or gone, or when the person loses every SPILL role. Nothing about
SPILL crosses the other way but a photo the member uploads on SPILL (below).

Until the intranet sends `photoVersion`, SPILL never calls `spillProfilePhoto`, and every avatar shows initials.

**A photo uploaded on SPILL — `spillSetProfilePhoto` (from 2026-10-17, needs the intranet).** The owner, 17 October 2026:
"I also want an option to upload a profile photo yourself on the SPILL portal and have it sync with connect. Be sure
not to disrupt Connect if the sync failed." A member may upload their own photo on SPILL (Account › Your Connect
Profile; never anyone else's). SPILL shows it at once and offers it to Connect in the Connect sync (§4's schedule):

`{ action: "spillSetProfilePhoto", photos: [ { ref, sub, dataUrl } ] }` → `{ ok, results: [ { ref, outcome, photoVersion } ] }`,
at most 10 photos per call, one result for each `ref`.

- `dataUrl` is what Connect's own Account page would store for an upload: `data:image/(jpeg|png|webp);base64,…`, at most
  24,000 characters (Connect's `PHOTO_MAX_CHARS`). SPILL makes it a square JPEG of at most 256 pixels in the member's
  browser and checks it on its server before it is ever offered.
- `outcome` is `saved` when Connect stored it as the member's uploaded photo, replacing the one they had, exactly as
  their own upload would (the feed moves, and `photoVersion` is the new version, the one the feed and
  `spillProfilePhoto` will carry); `refused` when it isn't a photo Connect would store; `notOurs` when `sub` is not an
  active account holding a SPILL label. Nothing is written for `refused` or `notOurs`.
- Server only, signed like every action here. It writes the photo of the member named and nothing else.

What SPILL does around it, so Connect is never disturbed: it offers each photo once a run at most, ten a call; a
Connect that can't be reached, refuses the action (one that doesn't have it yet) or doesn't answer a `ref` changes
nothing on Connect, and that photo waits on SPILL and is offered again after 5 minutes, then 10, 20 and so on, never
more often than every 6 hours. Nothing else in the sync waits on it, and Health doesn't turn red for it. While a photo
waits, SPILL shows it, and what Connect says about that member's photo (the feed, a sign-in, `spillProfilePhoto`) is
about the one before, so SPILL changes nothing for it. After `saved`, SPILL takes `photoVersion` for its copy, so the
feed carrying it fetches nothing back. After `refused` or `notOurs` the photo stops waiting and Connect's own photo
comes back to SPILL. A member who loses SPILL access loses both the photo and the one waiting.


## 15. Private own-person form checklist

The existing signed `spillReadinessUpdate` accepts an additive `formsSummary` on each update. Legacy status,
SSID and `status:none` retain their existing meaning; none establishes nonmembership or forms eligibility.
Only an existing Connect `sub` is updated. Nothing creates an account, records a completion, grants access,
sends mail or exports answers, uploads, response references, case data, tokens or external form destinations.

`formsSummary` has exactly these keys:

```json
{"schema":1,"revision":"42","programYear":"2026-27","formsVersion":3,"accountVersion":"2026-11-05T16:00:00.000Z","checkedAt":"2026-11-05T17:00:00.000Z","access":"available","basis":"role","forms":[{"key":"topic_form","title":"Coverage & Comfort: SPILL Topics","required":true,"completed":false,"completedAt":null,"path":"/portal/#/myforms/topic_form"},{"key":"resource_form","title":"Resource Experience","required":false,"completed":false,"completedAt":null,"path":"/portal/#/myforms/resource_form"},{"key":"onboarding_form","title":"Onboarding Agreement","required":true,"completed":false,"completedAt":null,"path":"/portal/#/myforms/onboarding_form"}]}
```

`revision` is a positive decimal outbox sequence string of at most 20 digits; `formsVersion` is an integer
from 0 through 1,000,000,000. The program year is SPILL's explicitly current program year, not Connect's
July-1 training calendar. Titles are nonempty plain text, at most 120 characters. Available summaries contain
exactly the three unique keys shown above, each with exactly the six shown fields. Paths are exact own-form
routes; SPILL resolves effective published native/external definitions itself. A genuine optional completion
remains completed and optional; optional without evidence is never completed. Completion follows existing
current-program-year readiness evidence. A later forms version does not itself invalidate completion.

SPILL evaluates the actual principal selected by its existing sign-in path, including coordinators without
a supporter record. A linked master identity takes precedence without gaining new capabilities; where it
lacks `forms.own`, the summary is `access:"restricted",basis:null,forms:[]`. Both master and ordinary identities
bind `accountVersion` to the ordinary same-subject source account's normalized Connect profile version.

Connect rejects unknown fields, invalid types/routes/dates, future check times beyond five minutes and
payloads already older than 36 hours. Normalized `accountVersion` must exactly match current `people.updated_at`
on receipt and again when read. Newer `checkedAt` wins; sequence breaks a check-time tie. An older timestamp
never wins with a higher sequence; a newly rebuilt source may use a lower sequence. HMAC nonce/replay checks
remain mandatory. An omitted summary leaves the cache unchanged for legacy senders.

Metadata lives only in the private `spill_own_forms` table, keyed by subject without a cascading people FK:
the existing absorbed-account merge deletes its row before carrying an exported subject. It enters no profile,
session, directory, admin-person projection, resource export or backup. Actual full restore clears this derived
cache, including resumed restore jobs; dry-run does not. The next source refresh reconstructs it.

`spillOwnForms` is user tier. Its selector is exclusively the authenticated session's current username and then
current permanent subject. Only standard `action` and transport `token` fields are accepted; caller-supplied
person/email/subject selectors are refused. It returns `{ok:true,state,summary}` with state `available`, `missing`,
`stale`, `unlinked`, `restricted` or `unavailable`; only available carries a summary. Inactive/suspended accounts
are restricted. A source-version mismatch or age over 36 hours is stale. Missing/stale/unlinked data never asserts
nonmembership. The client binds replies to the initiating session and exact mounted view before any side effect
or paint. Conditional application actions open SPILL's actual `/apply/` route.

Refresh uses the existing account/evidence outbox and workers: form publication/rollback, requirements,
permissions/confirmation, account-version changes, suspension/removal, explicit program-year rollover and identity
link/unlink queue refresh. A new heartbeat marker makes the first ordinary worker pass rebuild all linked
summaries. After 12 hours, the next existing worker pass queues unchanged people again. With the scheduler off,
the existing sync runs half-hourly from 09:00 to 21:00 Madison: the first run each day runs regardless of portal
use, then later runs require portal use since the previous run. The enabled scheduler's existing worker runs every
five minutes. Healthy daily-first runs keep the 36-hour cache usable on quiet days; disabled, failing or unavailable
workers can still make it stale. No new timer or browser polling is added. Install the Connect consumer migration before the SPILL producer. Deployment, real backfill,
timer changes and verification with real accounts are owner-run future actions, not part of this local build.

## 16. A leadership appointment — `spillAppointmentUpdate` (from 2026-11-21, needs the intranet)

When a SPILL admin confirms a Leadership Applications appointment (Confirm Appointment &
Promote), the appointment is recorded on the person's Connect record: their SPILL title, their
directorate, the SPILL roles the appointment adds, and the appointment itself. SPILL queues one
update per appointment in its outbox (`leadership_sync_queue`) at confirm time and the sync
worker sends it with the next intranet sync (§11's schedule):

`{ action: "spillAppointmentUpdate", updates: [ { ref, sub, title, area, roles, appointment, at } ] }` →
`{ ok, results: [ { ref, outcome, reason? } ] }`, at most 100 per call.

- `ref` is the appointment's own id on SPILL; `sub` is the person's Connect subject — the only
  key. An update is never sent for a person SPILL cannot name a subject for, and the action
  never creates a person.
- `title` and `appointment.position` are the appointed SPILL label(s), joined ", ".
  `appointment.authority` is the deciding body's record — body, date, reference joined " — " —
  or the empty string when a SPILL admin's confirmation alone made the appointment; it is never
  invented. `roles` is additive: appointments only add labels, `remove` is always empty.
  `appointment.effectiveDate` is a real calendar date, YYYY-MM-DD. `at` is when SPILL recorded
  the appointment; it drives the stale rule.
- `outcome`: `applied` (the record now stands as sent), `existing` (it already stood so — no
  second write), `unknown` (the subject matched nobody), `refused` (with a `reason` — an
  unrecognised role, an area outside SPILL's remit, an impossible date, an account SPILL may
  not appoint), or `stale` (Connect already holds a newer appointment for this person).
- SPILL marks only `applied` and `existing` as sent, and not yet as synchronized: the
  appointment reads confirmed only once §3's status answer echoes the same appointment back
  (status, effective date, position, authority). `unknown`, `refused` and `stale` fail the
  update on SPILL at once, with Connect's words kept where an admin reads them; an admin can
  send a failed update again from the application's page, which queues the same payload anew.
  A call that never lands is retried with backoff — the action is idempotent per `ref`, so
  re-sending the same payload is the retry, and every call is signed afresh.
- Server only, signed like every action here. The appointment is not paid employment and
  confers no access by itself: the role lands on SPILL when §4's feed returns the new label,
  through SPILL's own role-confirmation gate.

Until the intranet answers for this action it answers like an unknown action: the appointment
stands on SPILL, its page says the update is waiting to be sent, and Health shows
`intranet.appointments` (§11).
