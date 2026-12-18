# Service API — Apps Script ↔ SPILL backend

Version `2026-10-07.1`. This is the contract between the SPILL backend (`POST /api/service`) and the
three Google Apps Script projects in `apps-script/`. The backend source of truth for every operation
below is `netlify/lib/service/*.mjs`; tests in `test/service-*.test.mjs` exercise it.

Every call is a signed `POST https://badgerspill.org/api/service` with a JSON body
`{ "op": "<operation>", ...payload }`. Nothing here is reachable from a browser session, and no
browser session can reach it: the endpoint ignores cookies.

## Ownership at a glance (25 October 2026)

SPILL owns every record these operations read or change; the Apps Script projects are its transports and report
writers, and a workbook edit changes nothing in SPILL (§4). Connect owns identity (an actor is mapped to an
intranet-linked person). The public website is not a party and receives nothing from here.

| Operation | Allowed fields (nothing else crosses) | Capability and freshness checks | Failure state |
|---|---|---|---|
| Every call §1 | the signed body | key scope; timestamp within 300 s; nonce unseen for 15 min | 401 `service.unauthorized`, never saying which check failed; 503 in maintenance or with configuration missing |
| Workbook Sync `ops:sync` | the §4 topics' columns only (no SPILLer address, message or response text) | cursor; latest state per record | Health shows the last ack per topic and its errors; the next pull overwrites the tabs |
| Drive uploads `ops:files` | the upload, its folder and file names | submitted, non-test forms; five failures stop it | Health `apps-script.workbook-sync.drive`; *Try those again* |
| Readiness `ops:readiness` | `Event` (a supporter's or applicant's address, never a SPILLer's) | unique `sourceEventId`; later `occurredAt` wins; never activates anyone | `held_unlinked` until the feed links the address; `rejected` with a reason |
| Practice and activation commands | `commandId`, people, scenario, policy, the actor's Google identity token | `practice.send` / `membership.activate` on the mapped person; a repeated `commandId` is `duplicate` | `needs_portal_confirmation` when the actor is unproven |
| Migration `migration:import` | counters and supporter rows | dry run by default; counters move forward only | `unmatched`, `conflicts`, `invalid` listed; nothing overwritten |
| Mail `mail:transport` / `mail:test` | the claimed message; the address resolved at claim time, never stored in the queue | `SPILL_SENDING_ENABLED`, the mail mode, test recipients; 120 s leases | an unobserved send is `uncertain`, reconciled against Sent, never retried automatically |
| Identity `identity:sync` | `caseKey`, `spillId`, `receivedAt`, `email` (active mappings only), `status` | cursor; tombstones refuse a purged SPILL ID | the identity workbook holds no address for a tombstoned SPILL |

**Unverified live settings.** Which keys `SPILL_SERVICE_KEYS` holds and with which scopes,
`APPS_SCRIPT_OAUTH_CLIENT_IDS`, `SPILL_SENDING_ENABLED` and the mail mode in production, and which Apps Script versions
are installed, cannot be read from this repository: the owner confirms them (Operations › Health lists each project's
last heartbeat).

## 1. Signing

Each Apps Script project holds **one key id and one secret** in its Script Properties. The backend
holds the matching entries in the `SPILL_SERVICE_KEYS` environment variable, each with the scopes it
may use.

```
X-SPILL-Key-Id:     sync-2026a
X-SPILL-Timestamp:  1791374400            (unix seconds, UTC)
X-SPILL-Nonce:      7c1f0e5b9a3d4e2f8c6b1a0d (16–64 chars, [A-Za-z0-9_-], never reused)
X-SPILL-Signature:  base64url( HMAC-SHA256( secret,
                      timestamp + "\n" + nonce + "\n" + "POST" + "\n" + "/api/service" + "\n" +
                      hex( SHA-256( raw body bytes ) ) ) )
Content-Type:       application/json
X-Badger-Caller-Id: <ScriptApp.getScriptId()>   (caller identification, 11 December 2026)
```

Every call also carries `X-Badger-Caller-Id` with the calling project's script ID. The backend
records it (with the op, time, a hash prefix of the key id, and the user-agent) in Netlify Blobs,
aggregated per caller and hour for thirty days, and flags any caller not in its registry
(`netlify/lib/caller-log.mjs`); the record is shown to the master admin account only, under
Operations › Health › Who Is Calling. The header is not signed and grants nothing.

The backend refuses (HTTP 401, `{ok:false, code:"service.unauthorized"}`) when the key id is
unknown, the timestamp is more than 300 seconds from the server clock, the nonce was seen in the last
15 minutes, the signature does not match (constant-time compare), or the operation's scope is not
granted to the key. A refusal never says which of these failed.

| Key (example id) | Apps Script project | Scopes |
|---|---|---|
| `sync-…` | **Workbook Sync** (bound to no workbook; owned by the organisation; only people who may see Confidential Operations may edit it) | `ops:sync`, `ops:readiness`, `practice:command`, `membership:command`; `ops:files` when uploads go to Drive |
| `mail-…` | **Mail Transport** (runs as the `spill@badgersupports.org` mailbox) | `mail:transport` |
| `mailtest-…` | **Mail Transport, test** (runs as a staff `@badgersupports.org` or `@wisc.edu` account; optional) | `mail:test` |
| `identity-…` | **Identity Sync** (owned by the restricted identity workbook's owner) | `identity:sync` |
| `migration-…` | **Workbook Sync**, during the one-time cut-over only | `migration:import` |

Rotate a key by adding a second entry with a new id, switching the script property, then removing
the old entry. Both entries work during the overlap.

## 2. Common response shape

`{ "ok": true, ... }` or `{ "ok": false, "code": "<dotted.code>", "message": "<English fallback>" }`.
HTTP status is 200 for business refusals, 400 for malformed input, 401 for authentication, 409 for a
version conflict, 503 when the backend is in maintenance or a required configuration value is
missing. Apps Script treats 5xx and network failures as retryable and everything else as final.

## 3. Operations

### Health — any scope

`op: "ping"` → `{ ok, serverTime, version, scopes: [...] }`. Used by every project's `verify…()`.

### Workbook Sync — `ops:sync`

`op: "sync.pull"`, `{ cursor: "<opaque>|null", cursors: { topic: "<seq>", ... }, topics: ["case_report", ...], limit: 500 }` →
`{ ok, cursor: "<next>", cursors: { topic: "<seq>", ... }, more: bool, changes: [ { topic, key, seq, deleted: bool, row: {...} } ] }`.
Returns the **latest** state of each record changed after `cursor` (older intermediate states are
compacted). Topics and their row columns are listed in §4. A `null` cursor starts from the beginning.
Since Workbook Sync 13.7.0 the request also carries a floor per topic in `cursors`: a topic is served
its records changed after its own floor, so a topic whose rows failed to apply is served them again
while the others move on; the reply's `cursors` carries each topic's own floor for the next pull.
Requests without `cursors` are served from the one shared `cursor`, exactly as before.

`op: "sync.ack"`, `{ cursor, cursors: { topic: "<seq>", ... }, topics, appliedCount, errors: [ {topic, key, message} ] }` →
`{ ok }`. Records that the workbook has applied up to `cursor`; the operator health screen shows the
time of the last successful ack per topic. Errors are listed on the health screen. A topic named in
`cursors` is recorded at its own sequence instead of the shared `cursor` (13.7.0), so a topic whose
rows failed keeps its earlier position and its rows are served again by the next pull.

`op: "sync.snapshot"`, `{ topic, offset: 0, limit: 1000 }` →
`{ ok, rows: [...], total, nextOffset|null, asOf }`. Full current state for reconciliation; the
workbook replaces the report tab's data rows with it.

`op: "sync.heartbeat"`, `{ project: "workbook-sync", version, triggers: [ {handler, count} ] }` →
`{ ok }`. Recorded for the trigger inventory on the health screen.

### Uploads to the Badger Supports Google Drive — `ops:files`

`op: "files.pending"`, `{ limit: 5 }` (at most 10) →
`{ ok, more: bool, files: [ { id, mime, size, sha256, bytes, folder: [year, form, person], fileName, question, response, submittedAt } ] }`.
Uploads on **submitted** forms that are not in Drive yet, oldest first. `bytes` is base64; a reply
carries at most about 3.5 MB of files (always at least one), so `more` may be true below `limit`.
Never a test upload, never one still unattached to a form, never one that has failed five times
(Operations › Health › *Try those again* offers those again). `folder` and `fileName` are already safe
Drive names: `person` is "Name (AP-…)" for an applicant, "Name (SSID)" for a supporter; `fileName` ends
with the first eight characters of the upload's id, so it is unique and a repeat finds the same file.

`op: "files.ack"`, `{ results: [ { id, driveFileId, url } | { id, error } ] }` (at most 20) →
`{ ok, copied, failed, waiting, stuck }`. A result is a copy only when `driveFileId` is a Drive id and
`url` is a `https://drive.google.com/` or `https://docs.google.com/` address; anything else counts as a
failure with its reason (addresses removed). The portal links to `url` (Applicants › an upload ›
*Open in Google Drive*). Recorded on Operations › Health as `apps-script.workbook-sync.drive`.

### Readiness events — `ops:readiness`

`op: "readiness.events"`, `{ events: [ Event ] }` (at most 500, 2 MB a call) → `{ ok, results: [ { sourceEventId, status:
"applied"|"duplicate"|"held_unlinked"|"rejected", reason? } ], applications, responses }`.

```
Event = {
  sourceEventId: "admin:form:Coverage & Comfort:row:57:2026-10-01T15:04:05Z",   // stable, unique
  kind: "application" | "training_attendance" | "agreement" | "rrr" | "topic_form" |
        "resource_form" | "onboarding_form",
  email: "trainee@wisc.edu",          // supporter/applicant address, never a SPILLer's
  occurredAt: "2026-10-01T15:04:05Z", // the form timestamp or check-in time, not the sync time
  value: true | false,                // training_attendance may be false (check-in removed)
  detail: { ... }                     // topic_form: { topics: { "<topic label>": "Very Comfortable" }, row: { … } }
                                      // application, resource_form, onboarding_form: { row: { "<heading>": "<cell as text>" } }
}
```

Since Workbook Sync 13.5.0 an *Applications* row's `application` event carries the row's answers by heading in
`detail.row` (the first 60 columns, each cut to 4,000 characters, dates as ISO text). SPILL reads them as
Import reads the downloaded tab (`site/shared/application-import.mjs`) and, when it holds no application this
program year for that address or its Connect account, makes one exactly as Import does: waiting for review,
with its answers, the session its RSVP names and the form's own timestamp, and nobody emailed. A row dated
before this program year, outside the application's address domains or without a name is left as evidence
only. `applications` is how many it made. This happens whatever the event's status, so a row sent before
(`duplicate`) still makes one; one already made is never made again. The evidence keeps none of the answers:
`detail.row` is dropped before the event is stored.

Since Workbook Sync 13.6.0 the other forms' rows carry their answers the same way: a `topic_form`,
`resource_form` or `onboarding_form` event's `detail.row` is filed as a form response on the applicant or
person the address belongs to (the application above is made first, so a form that arrives with its
application lands on it), its answers mapped onto the form's questions by their labels, dated by the form's
own timestamp, in the program year that timestamp falls in. `responses` is how many it filed. The response's
reference is made from the event's `sourceEventId`, so a row the daily rescan sends again is never filed
twice; a row for an address SPILL has neither an applicant nor a person for is left as evidence only and
filed by a later scan once the address is known. An upload question gets no answer — the cell holds the
upload's Drive link, which is kept under its own heading instead — and a cell no question matches is kept
under its own heading too, prefixed `workbook:`, so nothing a reworded heading carries is lost.

Since Workbook Sync 13.4.0 a *Data Onboarding* response sends, besides its `onboarding_form` event, an `rrr`
event when its Recognize, Respond, Refer screenshot cell is filled and an `agreement` event when its signed
agreement cell is filled, each with the response's `occurredAt` and its `sourceEventId` plus `:rrr` or
`:agreement`.

An event is applied once (unique `sourceEventId`). Evidence counts toward the program year whose
start is at or before `occurredAt`; a later `occurredAt` for the same kind supersedes an earlier one,
and an earlier one never overwrites a later one. An event for an address with no linked person is
held (`held_unlinked`) and applied automatically when the intranet account feed links that address.
Events never activate anyone and never grant matching eligibility by themselves.

### Practice sends from the workbook — `practice:command`

`op: "practice.options"`, `{}` → `{ ok, readyTrainees: [ {personRef, name, email, stage} ],
scenarios: [ {versionId, title, version} ], reviewers: [ {personRef, name} ],
policies: [ {versionId, label, decisionHours, standardHours, overnightHours, finalsHours} ],
currentPolicyVersionId }`. Only people in **Ready for Practice** appear.

`op: "practice.preview"`, `{ personRefs: [...], scenarioVersionId, reviewerRef, policyVersionId }` →
`{ ok, recipients: [ {personRef, name, email} ], email: { subject, preheader, html, text } }`. The
preview is rendered for the first recipient with that person's name; deadlines are shown as the
rule ("12 hours after this email is sent"), because the exact time is fixed only when it is sent.

`op: "practice.command"`,
```
{ commandId: "<uuid minted when the dialog opened>",
  personRefs: [...], scenarioVersionId, reviewerRef, policyVersionId,
  actor: { idToken: "<ScriptApp.getIdentityToken()>" } | { claimedEmail: "<Session.getActiveUser()>" } }
```
→ one of
- `{ ok, status: "executed", attempts: [ {personRef, practiceId, outboundStatus} ] }`
- `{ ok, status: "duplicate", attempts: [...] }` — the same `commandId` was already executed; nothing new happens
- `{ ok, status: "needs_portal_confirmation", confirmUrl }` — the actor could not be verified from
  the workbook; the coordinator finishes in the portal after signing in through the intranet.
- `{ ok:false, code: "practice.not_permitted" | "practice.not_ready" | "practice.already_active" | ... }`

The backend verifies `idToken` against Google's published keys, checks `aud` against
`APPS_SCRIPT_OAUTH_CLIENT_IDS`, takes the `email` claim, maps it to an intranet-linked person, and
checks that person's `practice.send` permission. A bare `claimedEmail` is never accepted as proof:
it always produces `needs_portal_confirmation`. The trigger owner's identity is never recorded as
the approver.

### Membership activation from the workbook — `membership:command`

`op: "membership.activateCommand"`, `{ commandId, personRef, actor: {...as above} }` → `executed` |
`duplicate` | `needs_portal_confirmation` | refusal (`membership.evidence_incomplete`,
`membership.not_permitted`). Same verification rules as practice commands; the permission checked
is `membership.activate`.

### One-time migration — `migration:import`

A separate key, created for the cut-over and removed afterwards (docs/MIGRATION-AND-RECOVERY.md).
Both operations default to a dry run; send `dryRun: false` to apply.

`op: "migration.setSequences"`, `{ spillFormat?, nextSpill?, nextSsid?, dryRun }` → `{ ok, dryRun, plan }`.
Counters only move forward; the SPILL ID format cannot change once real SPILLs exist.

`op: "migration.importSupporters"`, `{ dryRun, rows: [ { ssid, email, originalStartDate, originalApplicationDate,
originalTrainingDate, permanentStatus, recordStatus, year: { annualStatus, availability, participation,
responsesThisYear, lastResponseAt } } ] }` → `{ ok, dryRun, year, imported, alreadyImported, yearRowsAdded,
unmatched: [ {ssid, email} ], conflicts: [...], invalid: [...] }`. A supporter is linked only to an
intranet-synced person; an existing SPILL record is never overwritten.

### Mail transport — `mail:transport` or `mail:test`

Every `mail.*` operation takes either scope. A key with `mail:test` and not `mail:transport` is a **test
transport** (`netlify/lib/mail/transports.mjs`):

- `mail.claim` must name the account the script runs as, `account: "you@badgersupports.org"` (an
  `@badgersupports.org` or `@wisc.edu` address with no `+`), or it is refused with `mail.test_account`. It
  returns test mail only (`is_test`), in any mode but *Paused*. In testing mode it returns only the copies
  of caught emails a master admin asked for (`kind: "test_copy"`), and only while `SPILL_SENDING_ENABLED`
  is on and sending isn't paused. Each message has `from` = the account and `replyTo` = the account's
  plus address (`you+spill@badgersupports.org`).
- While any test transport is configured, the live transport's claims return real mail only: nothing in
  *Test* mode, and everything but test mail in *Live*.
- `mail.result`, `mail.uncertainList`, `mail.reconcile` and `mail.bounce` see only that transport's
  own messages. Another transport's message is `not_found`.
- `mail.inbound` from a test transport files only mail about test mail: a delivery notice naming a test
  message, or a reply linked to exactly one test SPILL or its assignment. Anything else is answered
  `{ disposition: "ignored", label: "SPILL/Ignored" }` and nothing about it is stored.

Every claim answer says which transport asked: `test: false`, or `test: true, replyTo: "<plus address>"`.
The script remembers it, and a test transport's inbox scan reads only mail to that address.

`op: "mail.claim"`, `{ worker: "mail-transport", max: 10, leaseSeconds: 120, inline?: true, account?: "<address>" }` →
`{ ok, mode: "live"|"test"|"paused"|"captured", test, replyTo?, messages: [ Claimed ], inline? }`. Returns nothing when sending is
paused or the environment gate `SPILL_SENDING_ENABLED` is off. In **test** mode only messages whose
recipients are designated test addresses are returned.

```
Claimed = { id: "OM-7K2M4QX9TA", attempt: 1, leaseUntil, to: "person@wisc.edu", fromName,
            replyTo: "spill+r7k2m4qx9t@badgersupports.org", subject, html, text,
            reference: "OM-7K2M4QX9TA", threadHint: "<gmail thread id to reply within>|null" }
```

The recipient address is resolved at claim time from the protected identity store or the people
table; it is never stored in the queue row.

**Inline logo.** A transport that attaches images inline sends `inline: true` (Mail Transport v13.1
does). Each message's `html` then names the logo as `cid:spill-logo`, and the claim carries the image
once, beside the messages: `inline: { "spill-logo": { contentType: "image/png", name:
"badger-spill-logo.png", base64 } }`. Without the flag, the logo is the site's own address
(`SPILL_SITE_ORIGIN` + `/assets/img/logo-email-320.png`; the testing address while testing mode is on), which
shows only while that address is public.
An empty claim carries no image.

`op: "mail.result"`, `{ id, attempt, outcome: "sent"|"failed"|"uncertain", gmailMessageId?,
gmailThreadId?, rfcMessageId?, error? }` → `{ ok }`. `sent` records provider acceptance (not
delivery). `uncertain` is for a send whose outcome the script could not observe (exception after
`sendEmail` began). A claim whose lease expires without a result becomes `uncertain` and is never
retried automatically.

`op: "mail.reconcile"`, `{ id, found: true|false, gmailMessageId?, gmailThreadId?, rfcMessageId? }`
→ `{ ok, status }`. The transport searches the Sent folder for the message's reference line and
reports what it found; `found:false` returns the message to the queue, `found:true` records it as
sent.

`op: "mail.uncertainList"`, `{}` → `{ ok, messages: [ {id, reference, claimedAt} ] }`.

`op: "mail.inbound"`, `{ message: Inbound }` → `{ ok, disposition: "imported"|"duplicate"|
"exception"|"triage"|"ignored", label: "SPILL/Imported"|"SPILL/Exception"|"SPILL/Triage"|"SPILL/Ignored" }`.

```
Inbound = { gmailMessageId, gmailThreadId, rfcMessageId, inReplyTo, references,
            from: "Name <addr>", to: [...], cc: [...], deliveredTo: [...], subject, date,
            authenticationResults: "<raw header>", plainBody, htmlBody, attachmentCount }
```

The backend correlates by plus-address token, Gmail thread, `In-Reply-To`/`References`, and the
reference line, in that order; authorises the sender against the assignment; strips quoted text and
signatures; and files the message. A SPILLer's address is used only to confirm the match and is not
stored. The transport applies the returned label and never deletes or archives anything.

`op: "mail.bounce"`, `{ gmailMessageId, rfcMessageId?, originalReference?, kind: "bounce"|"delay",
detail }` → `{ ok, matched: bool }`. Delivery-failure notices found in the mailbox.

`op: "sync.heartbeat"` is also accepted with `project: "mail-transport"`.

### Identity sync — `identity:sync`

`op: "identity.pull"`, `{ cursor, limit: 200 }` → `{ ok, cursor, more, changes: [ { caseKey,
spillId, receivedAt, email|null, status: "active"|"purged" } ] }`. `email` is present only for
active mappings.

`op: "identity.ack"`, `{ cursor, appliedCount, errors }` → `{ ok }`.

`op: "identity.tombstones"`, `{}` → `{ ok, purged: [ { spillId, purgeId, purgedAt } ] }`. The
identity workbook refuses to hold an address for any listed SPILL ID. With `{ cursor }` (the same
outbox sequence as `identity.pull`) the reply is the delta past that cursor —
`{ ok, purged: […], cursor, more }` — and a purge is never split across the cursor: the tombstone
is served at its case's latest touch, which the purge itself made. A call with no cursor always
gets the whole table.

`op: "identity.ledger"`, `{}` → `{ ok, purges: [ { purgeId, performedAt, caseCount, spillIds } ] }`.
Non-identifying. Stored in the identity workbook's **Purge Ledger** tab so a database restore can
reapply purges (see `docs/MIGRATION-AND-RECOVERY.md`). With `{ cursor }` the reply is the purges
any of whose cases was touched past that cursor, each served whole —
`{ ok, purges: […], cursor, more }` — for the workbook to merge by purge ID.

All four identity ops are quiet ops: a pull, tombstone or ledger call at a cursor where the last
database run found nothing, and an ack of that empty pull, answer "no changes" from the clean
marks in Netlify Blobs (lib/quiet.mjs) without waking the database.

## 4. Report topics

| Topic | Workbook / tab | Key | Columns |
|---|---|---|---|
| `case_report` | Backup → **SPILL Cases (Portal)** | SPILL ID | SPILL ID · Program Year · Received At · Status · Urgency · Primary Topic · Secondary Topic · Flagged · Initial Offers · Total Offers · Awaiting Decision · Accepted · Declined · Returned · Responses Received · Awaiting Review · Approved · Not Usable · Included · Final Approved At · Final Sent At · Delivery · Closed At · Current Coordinator · Updated At |
| `assignment_report` | Backup → **Assignments (Portal)** | Assignment ID | Assignment ID · SPILL ID · SSID · Supporter · Type · Slot · Replaces · Status · Approved By · Offer Sent At · Decision Due · Response Window (h) · Accepted At · Response Due · Response Received At · Source · Review Status · Included · Policy Version · Updated At |
| `supporter_report` | Backup → **Supporters (Portal)** | Person Key (stable SPILL person id) | Person Key · SSID · Name · Email · Intranet Status · Program Year · Annual Status · Availability · Training · Agreement · RRR · Topic Form · Resource Form · Onboarding Form · Practice · Matching Eligible · Activated At · Lifetime Responses · Responses This Year · Last Response · Updated At |
| `practice_report` | Backup → **Practice (Portal)** | Practice ID | Practice ID · Name · Email · Scenario · Scenario Version · Status · Requested By · Reviewer · Sent At · Decision Due · Accepted At · Response Due · Submitted At · Feedback Sent At · Approved At · Delivery · Updated At |
| `membership_report` | Backup → **Roster (Portal)** | Person Key (stable SPILL person id) | Person Key · SSID · Name · Email · Program Year · Annual Status · Training Session · Attendance · Onboarding Status · Practice Complete · Current Stage · Updated At |
| `inbound_report` | Backup → **Mail Exceptions (Portal)** | Inbound ID | Inbound ID · Received At · Kind · Status · SPILL ID · Assignment ID · Reason · Resolved At |
| `applicant_report` | Backup → **Applicants (Portal)** | Applicant ID | Applicant ID · Name · Pronouns · Email · Phone · Program Year · Status · Stage · Training Session · Attendance · Forms · Connect Account · Applied At · Decided At · Updated At |
| `form_application`, `form_topic_form`, `form_resource_form`, `form_onboarding_form` | Backup → **Applications (Portal)**, **Coverage & Comfort (Portal)**, **Resource Experience (Portal)**, **Onboarding Form (Portal)** | Response ID | Response ID · Submitted At · Name · Email · Program Year · Form Version, then one column per question as the form was when it was answered (a grid question: one per row; an upload: its file name). A question added later arrives as a new column on the right |

No report carries a SPILLer's address, message text, response text, flag reasons, topic/resource
answers or scores outside Confidential Operations. Membership & Roster receives no SPILL IDs. The form tabs carry applicants' and supporters' own answers,
as the Google Form response tabs in Administration already did; uploaded files stay in the portal, and
test applications never reach a workbook.
Edits to these tabs do nothing: the Workbook Sync project protects them and overwrites them on the
next pull.
