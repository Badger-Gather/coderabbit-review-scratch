# Intranet integration guide

How Badger SPILL uses the Badger Supports Connect for sign-in, the shared roster and the resource
catalog — and what the owner has to change on the intranet for it to work. The wire contract is
[`docs/contracts/INTRANET-API.md`](contracts/INTRANET-API.md); the patch and its exact apply steps are in
[`integrations/intranet/README.md`](../integrations/intranet/README.md).

## Start here

1. **The intranet needs a patch before anyone can sign in to SPILL.** It is prepared, reviewed by the
   intranet's own checks in a scratch copy, and not applied: `integrations/intranet/`.
2. **The sign-in round trip works end to end against the local fake intranet** (verified 7 October
   2026 after SPILL started sending the `nonce` — see [The nonce](#the-nonce)).
3. **Three secrets are shared between the two sites** (below). Nothing works with them unset, and
   nothing falls back to a weaker mode.

## What changes on the intranet

| Kind | Change |
|---|---|
| Database | Migration `027_spill_integration` (the intranet's own `026_outbox` comes first): `people.subject` (permanent opaque id), `people.spill_exported_at`, and tables for sign-in codes, request nonces, deletion tombstones, audited subject moves, the accounts SPILL made for applicants and their one-time set-up links |
| Actions | `spillSsoAuthorize` (a member's own session), eight server-only actions locked by a request signature (`spillSsoToken`, `spillAccountStatus`, `spillAccountFeed`, `spillReadinessUpdate`, `spillResourceExport`, `spillTrainingEvents`, `spillApplicantAccount`, `spillAccountSetupLink`), the set-up page's `spillAccountSetup`, and two director actions for the publication list (`adminSpillPublication`, `adminSaveSpillPublication`) |
| Applicants' accounts | Once an applicant has finished onboarding, SPILL asks the intranet to make their Connect account: an ordinary active member with the role SPILL Student Supporter (not yet activated in SPILL, so a trainee there) and **no password**, or the account they already have. They choose a password from a one-time link (`/spill-welcome.html`, two hours) and then sign in as usual. The intranet never switches a deactivated account back on. Contract §8–§10 |
| Pages | `/spill-sso.html` — where SPILL sends a member to sign in. It uses the intranet's own sign-in form when the member is not signed in. `/spill-welcome.html` — where a new applicant chooses their first password |
| Roles | The intranet holds and sends exactly SPILL's six roles: Associate Director of Badger SPILL, SPILL Membership Coordinator, SPILL Operations Coordinator, SPILL Response Coordinator, SPILL Technical Coordinator, SPILL Student Supporter. Its older labels are read as: Student Supporter and Trainee → SPILL Student Supporter; Response Coordinator → SPILL Response Coordinator; the general Coordinator → no SPILL role until a super admin ticks one of the six on the person's page (the intranet never reads a role off a title: a director can edit a title, only a super admin sets a SPILL role). SPILL's two coordinators both hold SPILL Response Coordinator; there is no backup role (owner's rulings, 9 Oct 2026) |
| Merges | Merging two accounts carries the SPILL link to the kept account; merging two SPILL-linked accounts is refused |
| Checks | Parity, security, site-rollback and action-matrix declarations for the new actions |
| Asked since, not in this patch | `spillPolicyAcceptance` (contract §12, the AI Policy), `spillSuspendAccount` (§13, a suspension made on SPILL), `spillSetProfilePhoto` (§14, a photo a member uploaded on SPILL; Exchange `SPILL-PHOTO-UPLOAD-TO-CONNECT-2026-10-17`), and for an account made through §8: Level Volunteer, Role SPILL Student Supporter, Directorate Badger SPILL, and off the People list until SPILL reports them active (Exchange `CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11`). Until the intranet answers for an action, SPILL keeps what it would send and Health shows the component waiting |

### Permissions

- The intranet grants **nothing** on the intranet for any SPILL role. It only reports labels.
- SPILL decides what each role can do (`netlify/lib/roles.mjs`, `docs/ROLE-ACCESS-MATRIX.md`), and a
  master admin can change it. SPILL reads only the six labels; anything else the intranet held before
  gives nothing.
- **Confidential permissions need a second person.** A SPILL Response Coordinator's SPILLs, and an
  Associate Director's leadership review and identity purge, take effect in SPILL only after a confirmed
  Associate Director (or a master admin) confirms them in SPILL, whatever the role; the rest of the role applies at
  once. An intranet administrator who gives themselves one of these roles gets its ordinary tools and a
  "waiting for confirmation" notice, not case access. Removing a label on the intranet removes the role
  in SPILL at the next sync or session check.
- Intranet tier (member, director, super) and directorate are never read by SPILL.

## One person, one permanent link

The intranet keys people by their lower-cased address, which is exactly what changes. The patch gives
every person a **subject** (`sub_` + 32 hex characters): minted for every existing row by the
migration and for every new row by default, never derived from the address, and refused by a database
trigger if anything tries to change it — except one audited move during a merge.

SPILL stores that subject on its `people` row and links everything else (permanent SSID, onboarding
evidence, assignments, responses) to SPILL's own person id. So:

- **An address change** arrives as the same subject with a new address (the old one stays as an
  alias). SPILL updates the existing person; the SSID and history stay.
- **A merge** on the intranet (a new account absorbing the old one) moves the SPILL-linked subject to
  the kept account, writes the move to `spill_subject_moves`, and SPILL sees one person whose address
  changed. If **both** accounts are SPILL-linked the merge is refused before anything is written,
  because SPILL would otherwise end up with two people for one; combine the SPILL records first.
- **A deletion** of someone SPILL knows becomes a tombstone the feed reports as `gone`; SPILL keeps
  the person's history and switches off their access.

**Migration of existing SPILL records.** People already in the workbooks (permanent SSIDs, onboarding
rows) are linked by address the first time the account feed delivers them: SPILL's `applyIntranetPerson`
links an unlinked row with the same address to the subject instead of creating a second person, and
onboarding evidence held for an address is attached when that address arrives. Check the
**Operations → Health** "intranet accounts" counts after the first sync for any address clash (an
address SPILL already has under another person), and resolve those by hand.

## One roster: who owns which field

| Field | Owner | How it moves |
|---|---|---|
| Name, preferred first name, pronouns | Intranet | Feed → SPILL (read-only in SPILL; SPILL's profile links to the intranet to edit) |
| Primary address and aliases | Intranet | Feed → SPILL |
| Account active | Intranet | Feed and session checks → SPILL; inactive ends every SPILL session |
| A Student Supporter's suspension made on SPILL | SPILL (Membership, `membership.suspend`) | Holds on SPILL at once; `spillSuspendAccount` asks Connect to suspend the account too, and to lift only that suspension on restore |
| SPILL role labels | Intranet (roster upload or person editor) | Feed → SPILL; confidential roles then need confirmation in SPILL |
| Role confirmations, and a master admin's changes to what a role can do | SPILL (Operations › Roles & Permissions) | Never leaves SPILL |
| Permanent SSID, activation, annual readiness, availability, practice | SPILL | Reported to the workbooks; a one-line status goes back to the intranet |
| `profile.spillStatus` (e.g. "Student Supporter · active 2026–27") and the SSID | SPILL | `spillReadinessUpdate`; display only, grants nothing, never creates a person |
| A new member's own profile answers (phone, graduation, T-shirt size, majors, favorite program, fun fact, biography, Instagram, LinkedIn) | The member, on the intranet | Their SPILL application and onboarding form start them: sent with `spillApplicantAccount`, written only where a field is blank |
| Training check-in, application and onboarding forms | The SPILL workbooks | Apps Script → SPILL readiness events (`docs/contracts/SERVICE-API.md`) |

A roster upload on the intranet reaches SPILL through the feed; it never overwrites SPILL's onboarding
evidence or grants matching eligibility by itself.

A SPILL Membership Coordinator can also upload a Student Supporter roster to SPILL (People › Membership ›
Upload a roster). It records only SPILL's own fields — the permanent SSID and this year's status — and
never overwrites a status SPILL already holds. The old onboarding tracker's tabs upload as they download
(titles above the header are skipped): its Current Stage column is read where a row has no status, its
own statuses are read as the v12 import reads them, Active rows keep the SSIDs they have, and every
earlier stage is recorded as Onboarding without an SSID, for Membership to activate in SPILL. It decides
nothing the intranet decides: someone SPILL
has never seen is recorded as waiting for their intranet account (inactive, no roles, no access), and
the feed links them by address, or by an alias it sends, the first time it sends them.

## What crosses the boundary

To SPILL, for people who hold a SPILL role (or held one and lost it): subject, address, aliases, shown
name, preferred first name, pronouns, active, SPILL role labels, a change timestamp. **Nothing else** —
no tier, directorate, phone, payroll slot, Workday id, graduation term, T-shirt size or grants.
The patched-intranet test checks that none of those values appear in the feed. The profile photo crosses
only as contract §14 says (from 16 October 2026, needs the intranet): a version in the feed, the picture
through `spillProfilePhoto` (or, for a photo given as a link, the link, which the portal shows from its address),
shown only to signed-in staff in the portal.

To the intranet: one display field per person (`spillStatus`, with their SSID), and, when SPILL asks for
an applicant's account, that applicant's own answers for the roster's profile fields, written only where
a field is still blank. From 17 October 2026 (needs the intranet), a profile photo a member uploaded on SPILL
themselves, to become their own Connect photo (`spillSetProfilePhoto`, contract §14). **No** SPILL message text, SPILLer identity, case, response, flag or training note
ever goes to the intranet.

## The resource catalog

**Effective catalog.** The export answers from the same catalog members see on the intranet: the
runtime replacement a director saved under `kv:resources`, otherwise the library the site ships
(`repo/modules/resources.json`, compiled into the function bundle as `builtin-resources.mjs` by the
patch's derive script). It does not fetch its own static file and does not scrape pages.

**Publication is explicit.** Only ids on the publication list (`kv:spill_resource_publication`) are
exported, and a **hidden** record is never exported even if it is listed — `hidden` is a display flag,
not an approval. Unlisted, hidden and deleted records are dropped before anything is counted. Only the
allowlisted public fields are exported (name, summary, who it fits, next step, limitations, official
link and action, contact, location, hours, cost, eligibility, languages, accessibility, categories,
modality, audience, verified date); empty source values are exported as `null`, never guessed. Each
record carries a `revision` hash, and the whole export a `catalogVersion`.

**Who decides.** Directors edit the publication list (`adminSaveSpillPublication`, logged in the edit
log with the counts before and after, and stopped if someone else changed it meanwhile). There is no
pane for it yet; the patch README gives the console call. Which resources SPILL may recommend is
Wellness & Support's decision.

**A starting subset to review — not an approval.** The library already marks four resources as
featured for SPILL (`featured.spill` in `resources.json`):

| id | name |
|---|---|
| `osas` | Office of Student Assistance and Support |
| `mhs-let-s-talk` | Drop-in Support at Let’s Talk |
| `mental-health-services` | Mental Health Services |
| `uhs-24-7-mental-health-crisis-support-line` | 24/7 Mental Health Crisis Support Line |

Add whatever else Wellness & Support approves. The 304 records in the baseline file are a baseline,
not a verified count of what is live.

**Corrections and withdrawals.** A central edit changes the record's revision; SPILL picks it up on its
next refresh (every hour, or on demand from Operations). A record removed from the list, hidden, or
deleted disappears from the export; SPILL marks it **withdrawn**, never offers it again, and keeps the
copy any already-approved package included, shown to the SPILLer with a "no longer listed" note.
Nobody edits SPILL's copy of a resource by hand.

**The shared library in the portal (EXPLORE-E, built 12 November 2026, unpublished).** The export
also carries Connect's EXPLORE-X fields when Connect sends them (`source`, `publisher`,
`officialUrl`, `externalId`, `reviewedAt`, `reviewedByRole`, `approvalStatus`, `referral`); SPILL's
projection (`netlify/lib/domain/resources.mjs`) keeps each only when a value is sent. In the Write
step of a response, beside the editor, the Shared Resource Library panel searches the published
snapshot through the same staff search, restricted to entries whose approval status is absent or
`approved`, and shows each entry's source, publisher and review state. Its Insert Link button is
the only way a link reaches the draft. Searching sends only the typed words — no case id and no
SPILL text — and nothing is ranked or suggested from the case. When the snapshot is stale the panel
pauses with a note and the editor is unaffected.

## Timing and outages

| Event | When SPILL acts |
|---|---|
| Role added or removed, address or name changed, account deactivated or deleted | Next account sync (every 30 minutes, 9am–9pm Madison, while the portal is in use), and at the latest at the person's next session check |
| Session check | Every `SPILL_SESSION_REVALIDATE_MIN` (15) minutes of use |
| Account deactivated | Every SPILL session for that person is revoked at the sync that sees it |
| Resource edits and withdrawals | Next resource refresh (every hour) |
| A person's SPILL status or SSID changes | Sent to the intranet at the next sync (every 30 minutes, 9am–9pm Madison) |

**Intranet unreachable:**

- Sign-in is refused with an explanation. There is no fallback sign-in.
- A session checked within the last `SPILL_OUTAGE_GRACE_MIN` (30) minutes keeps its existing roles,
  never wider; after that every protected request is refused until the intranet answers again. Worst
  case, a revoked account keeps access for revalidation interval + grace (45 minutes) during an outage.
- A failed feed changes nobody's access and shows on the health screen with the error and the last
  success.
- A failed resource refresh keeps using the last good snapshot while it is younger than
  `resources.max_age_days` (14); after that SPILL refuses to recommend and says why. An empty export
  counts as a failure unless the publication list itself is empty.

## Shared secrets

| Intranet variable | SPILL variable | Purpose |
|---|---|---|
| `SPILL_SERVICE_KEYS` = `{"<id>":{"secret":"<s>"}}` | `INTRANET_SERVICE_KEY_ID` = `<id>`, `INTRANET_SERVICE_SECRET` = `<s>` | Signs SPILL's server-to-server requests |
| `SPILL_SSO_SECRET` | `INTRANET_SSO_SECRET` | Signs the identity assertion |
| `SPILL_SSO_CLIENTS` = `{"badger-spill":{"redirect":["https://badgerspill.org/api/auth/callback"]}}` | `INTRANET_CLIENT_ID` = `badger-spill` | Where codes may be sent. Add a second callback only if `SPILL_TESTING_ORIGIN` names a separate testing address |
| `SPILL_SSO_ISSUER` = `https://home.badgersupports.org` (optional) | `INTRANET_ORIGIN` = `https://home.badgersupports.org` | Must match |

Each secret is at least 32 characters; generate with
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never put them in a file
that is committed or in a screenshot.

## What the owner applies to the intranet, in order

1. Review `integrations/intranet/` (the README lists every diff and why).
2. Apply it to a clean checkout of `main` (commit `78804b2` or later): `git apply --check`, `git apply`,
   copy the new files, run the derive script, regenerate `MAP.md`, run `npm run check`.
3. Decide two things the checks raise: the coverage baseline (+7, the new role names) and whether the
   new role labels should be visible in the member directory and people quiz (see the patch README).
4. Set the three intranet variables in Netlify, then push when you choose to (a push to `main`
   deploys and costs credits).
5. Approve the first resources for SPILL and give the first people their SPILL roles.

## Verify after deploying

1. On SPILL's **Operations → Health**, run **Sync now** for accounts and resources. Both should show a
   recent success; the resource count should equal the number of approved, visible resources.
2. Sign in to SPILL as a Student Supporter: badgerspill.org → Student Supporter Login → the intranet's
   sign-in page → back to the SPILL portal with the supporter's name.
3. Try to sign in as someone with no SPILL role: the intranet's sign-in page should stop with "Your
   intranet account doesn't have a Badger SPILL role", and no code is issued.
4. Give someone the SPILL Response Coordinator role on the intranet, sync, and confirm SPILL shows its
   SPILLs as **waiting for confirmation** until an existing Response Coordinator confirms it.
5. Deactivate a test account on the intranet; after the next sync (or within 15 minutes of use) its
   SPILL session ends.
6. Hide one approved resource on the intranet; after a resource refresh it shows as withdrawn in
   SPILL's picker and disappears from the public Resources panel.

## How this was tested

- `test/intranet/contract.test.mjs` — SPILL's real intranet client against `ops/fake-intranet.mjs`
  over HTTP: sign-in with PKCE, code reuse, wrong verifier, wrong redirect, no role, tampered / wrong
  nonce / expired / inactive assertions, account status, feed paging with address change, lost role,
  deactivation and deletion, resource export with hide / withdraw / unlist / edit and `unchanged`,
  readiness write-back, the training export, and the signature lock. 12/12 pass.
- `test/intranet/patched-intranet.test.mjs` — the same contract against the **patched real intranet**
  (its own router and local database, in a scratch copy), with SPILL's real signer and verifier,
  including the merge that carries the subject and the trigger that refuses a direct change, the
  training export, and the applicants' accounts (made once, found by address or alias, never for a
  switched-off account; the set-up link only for an account SPILL made, spent once, expiring, with the
  intranet's own password floor). 13/13 pass on `56a9e0f` with `INTRANET_PATCHED_DIR` set; skipped
  otherwise. `test/connect.test.mjs` runs SPILL's side end to end against the fake intranet.
- The intranet's own `npm run check` on the patched scratch copy, compared with the unpatched copy:
  action matrix 1,980/0 (from 1,900/0), security clean, parity one non-blocking P1 (the publication
  actions have no pane yet), coverage +7 (role names). Details in the patch README.

Run them: `node --test "test/intranet/*.test.mjs"` (Node 24 needs the quoted glob, not a folder).

## The nonce

The intranet binds the sign-in `nonce` to the one-time code and returns it in the signed assertion;
SPILL checks it against the value it issued. SPILL's `ssoRedirectUrl()` (`netlify/lib/intranet.mjs`)
puts the nonce in the redirect fragment, passed from `/api/auth/login` (`netlify/actions/auth.mjs`), and
`docs/contracts/INTRANET-API.md` §2 lists it. This was missing in the first draft and was found by the
fake-intranet run on 7 October 2026; it is fixed and re-verified.
