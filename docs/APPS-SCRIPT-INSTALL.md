# Apps Script installation — Badger SPILL v13

Three small Apps Script projects connect Google Workspace to the SPILL backend. None of them makes a
workflow decision: the backend owns cases, approvals, deadlines and the mail queue. Every project is
installed **switched off** where it touches mail or identity data, and stays that way until you turn
it on deliberately.

| Project | Folder to copy | Runs as (owner) | Backend key scopes | What it does |
|---|---|---|---|---|
| **Workbook Sync** | `apps-script/workbook-sync/` | the organization account that owns (or edits) the three SPILL workbooks — not a student's personal account | `ops:sync`, `ops:readiness`, `practice:command`, `membership:command`; `ops:files` when uploads go to Drive | writes the "(Portal)" report tabs; sends dated onboarding evidence; "Send practice SPILL…" |
| **Mail Transport** | `apps-script/mail-transport/` | the `spill@badgersupports.org` mailbox itself | `mail:transport` | sends queued mail, files replies, settles uncertain sends |
| **Mail Transport, test** (optional) | `apps-script/mail-transport/` (the same files) | a staff account, such as the owner's own `@badgersupports.org` account | `mail:test` | sends test mail only, from that account, and testing mode's real copies; reads only replies to its plus address (§E2) |
| **Identity Sync** | `apps-script/identity-sync/` | the account that owns the restricted identity workbook | `identity:sync` | keeps "SPILL: Submitter Identity (Restricted)" and its purge ledger current |

Each project has its **own** key. A key carries only the scopes in its row, so the Workbook Sync key
cannot read submitter addresses and the Identity Sync key cannot send mail.

---

## Owner actions, in order

1. **Make one key per project** and add them to the backend (step A below).
2. **Retire the v12.1.2 triggers** in the old project (step B). Keep the old project and every sheet.
3. **Install Workbook Sync** (step C) and run `verifyInstallation()`. It makes the *Badger SPILL Backup*
   spreadsheet, the only one it writes; the three old workbooks are only read.
4. **Install Identity Sync** (step D) as the identity workbook's owner; leave it disabled until the
   backend is live, then set `SPILL_IDENTITY_SYNC_ENABLED` to `true`.
5. **Install Mail Transport** (step E) as the SPILL mailbox, run `verifyTransport()`, and leave
   `SPILL_TRANSPORT_ENABLED` unset until `docs/EMAIL-ENABLEMENT.md` tells you to turn it on. To see test
   mail working before that mailbox exists, install a **test transport** (step E2) as your own account
   first; it can keep sending the test mail after the SPILL mailbox is live.

---

## A. Keys (backend side)

For each project, generate a secret on your laptop (it is never committed and never pasted into chat):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Add all three to the Netlify environment variable `SPILL_SERVICE_KEYS` (one JSON value; the ids are
yours to choose — date them so rotation is obvious):

```json
{
  "sync-2026a":     { "secret": "<secret 1>", "scopes": ["ops:sync", "ops:readiness", "practice:command", "membership:command", "ops:files"] },
  "mail-2026a":     { "secret": "<secret 2>", "scopes": ["mail:transport"] },
  "identity-2026a": { "secret": "<secret 3>", "scopes": ["identity:sync"] },
  "mailtest-2026a": { "secret": "<secret 4>", "scopes": ["mail:test"] }
}
```

The fourth key is for a test transport (§E2) and is optional. Give it `mail:test` and nothing else:
a key that also holds `mail:transport` is the live transport.

Each project then gets three Script Properties (Project Settings › Script Properties):

| Property | Value |
|---|---|
| `SPILL_API_BASE` | `https://badgerspill.org` (no trailing slash; a Netlify preview URL also works) |
| `SPILL_KEY_ID` | that project's key id, e.g. `mail-2026a` |
| `SPILL_KEY_SECRET` | that project's secret |

**Uploads to Google Drive (Workbook Sync, optional).** To copy every upload on SPILL's onboarding forms
into the Badger Supports Google Drive, make (or choose) a folder there that the account running
Workbook Sync can edit, and set one more Script Property on Workbook Sync: `SPILL_DRIVE_FOLDER_ID`,
the part of the folder's address after `/folders/`. The key needs the `ops:files` scope (above). The
project asks for Google Drive access the next time it is authorised; run `verifyInstallation()` and it
names the folder it will use. Files go under program year › form › "Name (applicant ID)"; nothing in
Drive is ever deleted by SPILL. Without the property, nothing is copied and the uploads stay in the
portal only.

**Workbook commands also need `APPS_SCRIPT_OAUTH_CLIENT_IDS`** on the backend: the audience of the
identity token the Workbook Sync project mints. After step C, run `showIdentityTokenAudience()` from
the editor as the organisation account that owns the project; put the printed `aud` value in that
variable. The value is the project's own, the same whoever runs it, so no coordinator needs the editor
for this. Until it is set, "Send practice SPILL…" still works but always finishes with a "Confirm in the
SPILL portal" link, because the backend cannot verify who pressed the button.

**Who may edit Workbook Sync.** Anyone who can edit the project can read `SPILL_KEY_SECRET` in its
Script Properties, and with that key, from any machine, pull every case, assignment and mail exception
in Confidential Operations. Make someone an editor only if they may see Confidential Operations (the
Response Coordinators); the step above needs nobody else. Rotate the key (*Recovery* › Rotate a key,
below) when an editor leaves.

## B. Retire the v12.1.2 case actions (old project)

Two engines must never act on one case. The old script created SPILL IDs from typed addresses, ran
matching, changed assignment status from a dropdown and recorded "Final Sent" — all of that now
happens only in the SPILL portal.

1. Open the old **SPILL Workflow Automation** project (v12.1.2) as the account that owns it.
2. Run its `uninstallManagedTriggers()`. It removes only its own `handleOpen`, `handleEdit`,
   `handleFormSubmit` and `scheduledSync` triggers. No sheet, row or value is deleted.
3. Open its Triggers page (clock icon) and confirm none of those four handlers remain.
4. Keep the old project for reference. Its `_DATA …` tabs remain as history; they stop updating.
5. Optionally protect the legacy case tabs yourself (SPILL Operations, Assignment Tracking, `_DATA Spills`,
   `_DATA Assignments`: Data › Protect sheets and ranges, warning only). Since 13.3.0 Workbook Sync never
   writes to the old workbooks, so `retireLegacyAutomation()` only lists them and changes nothing.
   `legacyRetirementChecklist()` prints this list.

What replaces each old behaviour:

| v12.1.2 | v13 |
|---|---|
| Create SPILL ID from a typed address; screening; matching; assignment status; Final Sent | SPILL portal (backend). The backup shows it in **SPILL Cases (Portal)** and **Assignments (Portal)** |
| Membership & Roster › Roster / Onboarding Status rebuilt from Administration | **Roster (Portal)** from the backend (no SPILL IDs, no case data) |
| Training Check-In timestamp | Workbook Sync reads the tick and sends the attendance as evidence, timed by a filled-in *Checked In At* or else the moment of the tick. It no longer stamps the row or sets Attended/RSVP (13.3.0: the old workbooks are only read) |
| Normalize form responses; Supporter-Year completion flags | Dated **readiness events** to the backend; **Supporters (Portal)** shows the result |
| Activate supporter (SSID) | Membership approves activation in the portal; the backend issues the SSID |
| Start new program year | Membership › Program year in the portal (still blocked while any SPILL is open) |
| Practice Sent? / Practice Complete? checkboxes | **Send practice SPILL…** and **Practice (Portal)** — a tick there now only brings a note; it is left as made and means nothing |

## C. Workbook Sync

1. Sign in as the organization account. In Apps Script, **New project** (standalone), name it
   "Badger SPILL Workbook Sync".
2. Project Settings › tick **Show "appsscript.json" manifest file in editor**. Replace the manifest
   with `apps-script/workbook-sync/appsscript.json`.
3. Create one script file per `.gs` file, with the same name: `Api`, `Config`, `Install`, `Menu`,
   `Reports`, `Readiness`, `Practice`, `Activation`, `Health`, `Migration`, `Drive`. Create two **HTML** files
   named exactly `PracticeDialog` and `ActivationDialog`. Paste each file's contents. (The `.gs` files can
   also go into one script file, one after another in alphabetical order, as the tests load them: Apps
   Script shares one scope across a project's files.)
   *(Optional: `npx @google/clasp create --type standalone --rootDir apps-script/workbook-sync`,
   then `npx @google/clasp push`. Do not commit the generated `.clasp.json`.)*
4. Add the three Script Properties from step A.
5. Run `install()`. Approve the consent screen. Scopes requested and why:
   `spreadsheets` (read the old workbooks' forms; make and write the backup), `script.external_request` (call the
   backend), `script.scriptapp` (manage its own triggers), `script.container.ui` (menus, dialogs,
   toasts), `openid` + `userinfo.email` (the identity token that proves who pressed Send), `drive` (copy
   uploads into the folder in `SPILL_DRIVE_FOLDER_ID`; Apps Script has no narrower Drive scope that can
   write into an existing folder. It opens only that folder and never deletes anything).
6. Run `verifyInstallation()` and read the log. Expected: all properties set, backend reachable with
   the key's scopes (the five in step A), **8 of 8** managed triggers, all three workbooks readable, the
   backup spreadsheet with its link, and the Drive folder named if `SPILL_DRIVE_FOLDER_ID` is set.
7. Run `scheduledSync()` once by hand. The backup's "(Portal)" tabs appear, and its *Sync status* tab shows
   the sync time. The backup sits in the installing account's My Drive, **shared with nobody**: it holds the
   confidential case reports beside the membership ones, so share it only with people who may see
   Confidential Operations. To use a spreadsheet you made yourself instead, put its ID in the Script
   Property `SPILL_BACKUP_ID` before step 5 (an old workbook's ID is refused).
8. Optional: if Administration's agreement or RRR form tabs are not named with "Agreement"/"RRR",
   set `SPILL_READINESS_TABS`, e.g. `{"agreement":"Supporter Agreement (Responses)","rrr":"RRR (Responses)"}`.

Managed triggers (8): `spillOnOpen` ×4 (each old workbook and the backup), `spillOnEdit` ×3,
`spillOnFormSubmit` (Administration). There is no time-based trigger: Workbook Sync is manual-only
(Nicholas, 6 December 2026), so a sync runs only from a Sync Now menu press. Any other trigger in the project
is left alone. The old workbooks' triggers only read and show notes.

Menus after install — Administration: *Send practice SPILL…, Approve activation…, Sync now, Open the
backup, Health check*. Confidential Operations: *Sync reports now, Open the backup, Health check, Open
SPILL portal*. Membership & Roster: *Sync now, Open the backup*. The backup: *Sync now, Rebuild every tab
from SPILL, Health check, Open SPILL portal*.

## C2. One-time migration of supporters and ID counters (cut-over only)

Run once, after the intranet account feed has synced (so every supporter's intranet account is known
to SPILL) and after every legacy SPILL is closed. Full procedure: `docs/MIGRATION-AND-RECOVERY.md`.

1. In Workbook Sync run `inspectForMigration()` (read-only). Check `openSpills` is 0 and note
   `proposedNextSpill` / `proposedNextSsid`.
2. Temporarily add `"migration:import"` to the scopes of this project's key in `SPILL_SERVICE_KEYS`.
3. Run `migrateSequences()` (dry run), read the plan, then `migrateSequences(true)`.
4. Run `migrateSupporters()` (dry run). Every `unmatched` address needs an intranet account (or an
   alias) first; every `conflict` needs a decision. Re-run until clean, then `migrateSupporters(true)`.
5. Remove `"migration:import"` from the key's scopes.

## D. Identity Sync

The restricted identity workbook is a **new** file, separate from Confidential Operations, so that
holding a role on the other workbooks never grants access to submitter addresses. Use an account
whose only purpose is this record if you can; if the same account owns Workbook Sync, the separation
is by key scope only, and that should be a conscious choice.

1. As the identity owner: new standalone project "Badger SPILL Identity Sync"; paste
   `apps-script/identity-sync/appsscript.json` and the files `Api`, `Config`, `Identity`, `Install`.
2. Script Properties: the three from step A (with the identity key), then run
   `createIdentityWorkbook()`. It creates "SPILL: Submitter Identity (Restricted)" with tabs
   **Identity** and **Purge Ledger**, stores its id in `IDENTITY_WORKBOOK_ID`, and logs the id.
   Running it again never creates a second copy.
3. Share the workbook only with the two confirmed Response Coordinators, each by their own account.
   Never share by link.
4. Run `install()`, then `verifyIdentitySync()`. Expected: backend reachable, key scope exactly
   `identity:sync`, workbook accessible, one `syncIdentity` trigger (every 10 minutes).
5. When the backend is live, set `SPILL_IDENTITY_SYNC_ENABLED` to `true`.

Scopes: `spreadsheets`, `script.external_request`, `script.scriptapp`. No mail scope.

Behaviour you can rely on: an address is written only for an active mapping; a SPILL ID with a purge
tombstone never gets an address back (the refusal is reported to the backend); every run also clears
any address found on a tombstoned row and rewrites the Purge Ledger. Clearing a cell does **not**
remove it from the workbook's version history — that limit is stated in `docs/CONFIDENTIALITY.md`.

## E. Mail Transport

**First confirm what `spill@badgersupports.org` is** (Google Admin console or whoever administers
badgersupports.org): a real mailbox, an alias of another mailbox, or a Google Group. This decides how
the transport runs:

| `spill@` is… | Run the project as | Set |
|---|---|---|
| a mailbox (preferred) | that mailbox | nothing extra |
| an alias / "send mail as" address of another mailbox | the mailbox that receives its mail | `SPILL_SEND_AS` = `spill@badgersupports.org` (must appear in Gmail › Settings › Accounts › Send mail as) and `SPILL_INBOUND_QUERY` = `to:spill@badgersupports.org newer_than:2d` so the scan can only ever see SPILL mail |
| a Google Group | not supported as-is: groups have no Sent folder and cannot run scripts. Deliver the group into a mailbox and use the alias row | |

Plus-addressing (`spill+token@…`) gives the strongest reply correlation. After confirming that mail to
`spill+test@badgersupports.org` arrives in the mailbox, turn on *Sender identity › plus addressing* in
the portal's Operations settings. Until then replies are matched by Gmail thread, `In-Reply-To` and the
`Reference: OM-…` line.

1. As the mailbox: new standalone project "Badger SPILL Mail Transport"; paste
   `apps-script/mail-transport/appsscript.json` and `Api`, `Config`, `Install`, `Outbound`,
   `Reconcile`, `Inbound`, `Health`.
2. Script Properties: the three from step A (mail key). **Do not** set `SPILL_TRANSPORT_ENABLED` yet.
3. Run `install()`, then `ensureLabels()` (creates `SPILL/Imported`, `SPILL/Exception`, `SPILL/Triage`,
   `SPILL/Ignored`), then `verifyTransport()`.
   Scopes: `https://mail.google.com/` (GmailApp send, search Sent, read new mail, label threads —
   GmailApp has no narrower scope), `script.send_mail` (read the daily quota), `script.external_request`,
   `script.scriptapp`, `userinfo.email` (confirm which account it runs as).
4. Expected: 3 of 3 triggers (`sendQueued` every hour, `scanInbox` every 5, `reconcileUncertain`
   every 15), running as the SPILL mailbox (or a verified send-as), labels present, backend reachable
   with scope `mail:transport`, `SPILL_TRANSPORT_ENABLED: not "true"`.
5. Follow `docs/EMAIL-ENABLEMENT.md`. Sending needs all three switches: this property `true`, the
   backend's `SPILL_SENDING_ENABLED`, and the portal's sending mode (*test* first, then *live*).

How it behaves:
- **sendQueued** claims up to 10 messages, sends each once with `GmailApp.sendEmail`, then reports:
  `sent` with Gmail ids (accepted by Gmail — delivery is separate), `failed` when Gmail refused before
  sending (bad address, quota, send-as), `uncertain` for anything else thrown mid-send. Uncertain is
  never retried automatically.
- **reconcileUncertain** looks up each uncertain message's `Reference: OM-…` in Sent once its claim is
  older than 30 minutes (`SPILL_RECONCILE_MIN_AGE_MIN`) — Gmail's search index can lag, and a false
  "not found" would send twice.
- **scanInbox** posts every new message addressed to the SPILL address and applies the label the
  backend returns. It never deletes, archives or marks read. Gmail labels whole threads, so the scan
  does not skip labelled threads (a supporter's second reply arrives in the same thread); it remembers
  message ids for three days and the backend treats a repeat as a duplicate.
- Workspace accounts send to about 1,500 recipients a day through Apps Script; consumer accounts far
  fewer. `verifyTransport()` prints the remaining quota. Time-driven triggers also count against the
  account's daily trigger runtime. `SEND_EVERY_MINUTES` in `Config` is 60 (13.4.0, Nicholas,
  8 December 2026, effective 7:00 p.m. CST that day): the claim runs every hour.

## E2. Test transport (test mail from a staff account)

The same Mail Transport files, installed as a staff account with a `mail:test` key, make a **test
transport**. Use it to see test mail working before `spill@badgersupports.org` exists. The backend
decides what it may send from the key alone:

- It is given **test mail only**: template tests (*Send a test*), the emails of fictional test SPILLs
  (Case queue › *Create a fictional test SPILL*), and, in testing mode, the real copies a master admin
  asks for (§E3). It never gets a real SPILLer's or supporter's mail, whatever the sending mode says.
- It sends **as its own account** (never `SPILL_SEND_AS`), and replies go to that account's plus address
  (`you+spill@badgersupports.org`). Its inbox scan reads only mail to that plus address, never the rest of
  the account's mail, and from it the backend files only a reply about a fictional test SPILL (or a
  delivery notice for test mail). Anything else, a reply to a *Send a test* email included, is
  labelled `SPILL/Ignored` and nothing about it is kept. A reply sent from the test account itself counts
  as its own outgoing mail and is skipped, so reply from another account.
- While a test transport is configured, **test mail is kept for it**: the live transport sends real mail
  only, so test emails keep coming from the test account after the SPILL mailbox is live.
- Each transport sees only its own messages (results, uncertain sends, reconciliation), so neither
  searches its Sent folder for mail the other sent.

1. Make the `mail:test` key (§A) and redeploy.
2. As the staff account: a new standalone project, "Badger SPILL Mail Transport (test)", with the same
   files as §E step 1 and the three Script Properties, using the `mail:test` key's id and secret.
3. Run `install()`, `ensureLabels()`, then `verifyTransport()`. Expected: `Installed version: 13.2.0`,
   `Role: TEST transport — sends test mail only, from <your account>`, no problems listed. The account must
   be an `@badgersupports.org` or `@wisc.edu` address; the backend refuses any other.
4. Set `SPILL_TRANSPORT_ENABLED` to `true` when `docs/EMAIL-ENABLEMENT.md` §5 says so. Nothing goes out
   until `SPILL_SENDING_ENABLED` is on and the sending mode isn't *Paused*.

Operations › Health shows it as *Test Mail Transport script*, apart from the live one.

### E3. Real copies while testing

Testing mode catches every email in the test mailbox and sends none. To see them arrive in a real inbox,
a master admin chooses a designated test recipient on the Testing mode screen, under *Real copies of caught
emails*. Each caught email is then also sent there by the test transport, with `[Testing]` before the
subject and a note at the top saying who it was meant for (a name, never an address). Nobody it was meant
for is sent anything. A copy is made only while all of these hold: a test transport is configured,
`SPILL_SENDING_ENABLED` is on and the sending mode isn't *Paused*. Otherwise caught emails stay in the
test mailbox only and nothing piles up to be sent later. Replies to a copy are not filed. Turning testing
mode off deletes the copies with the mailbox.

---

## Upgrades

Paste the new files over the old ones (the manifest too), then run `upgrade()` in that project — it
recreates only its own triggers so a changed schedule applies — and the project's verify function.
Script Properties, cursors and the inbound memory survive upgrades.

**Workbook Sync 13.1.0** adds five report tabs: *Applicants (Portal)* in Membership & Roster, and
*Applications*, *Coverage & Comfort*, *Resource Experience* and *Onboarding Form (Portal)* in
Administration (forms filled in on SPILL). Paste `Config.gs` over the old one and run `upgrade()`; the
tabs appear on the next sync. The Google Form response tabs stay inputs and still count.

**Mail Transport 13.2.0** names the account it runs as in each claim and learns from the answer whether
it is the live transport or a test transport (§E2). Paste `Config.gs`, `Outbound.gs`, `Inbound.gs` and
`Health.gs` over the old ones, run `upgrade()`, then `verifyTransport()`; it reports `13.2.0` and the
role. After the upgrade the inbox scan reads nothing until the next `sendQueued` run has claimed once
and learnt the role. It includes 13.1.0.

**Mail Transport 13.1.0** attaches the SPILL logo to each email inline, so the logo shows in the inbox
whatever the site's address serves (a password-protected Netlify site, or a domain still pointing at
another site, answers an image request with a sign-in page). Paste `Outbound.gs`, `Config.gs` and
`Health.gs` over the old ones and run `upgrade()`, then `verifyTransport()`; its first line reads
`Installed version: 13.1.0 (source 13.1.0)`. No new scope or property.
Until you do, emails name the logo by the site's address (`SPILL_SITE_ORIGIN`, badgerspill.org), which shows
only once that address is public.

**Workbook Sync 13.2.0** copies uploads into Google Drive. Paste `Drive.gs` (new), `Config.gs`,
`Reports.gs`, `Health.gs` and the manifest over the old ones, run `upgrade()`, and approve the new Google
Drive access when asked. Nothing is copied until `SPILL_DRIVE_FOLDER_ID` is set and the sync key has the
`ops:files` scope (*Uploads to Google Drive* above).

**Workbook Sync 13.3.0** writes only to a new spreadsheet, the *Badger SPILL Backup* (the owner, 9 October
2026: "The spreadsheet backup should be on a new spreadsheet, you shouldn't need to touch the old
spreadsheets"). Paste every `.gs` file over the old ones and run `upgrade()`: it makes the backup, and the
next sync fills every report tab there from the start (run `recoverSync()` to fill it at once). The old
workbooks' "(Portal)" tabs, Home cells and checkboxes are left exactly as they are and no longer change;
keep, hide or archive those tabs by hand. Readiness now reads the *Data Onboarding* tab (it looked for
*Data: Onboarding*, which does not exist).

**Workbook Sync 13.4.0** reads *Data Onboarding*'s two uploads as requirements of their own (the owner, 17
October 2026: "I want to have a full automatic sync"): a filled Recognize, Respond, Refer screenshot cell sends
`rrr`, a filled signed agreement cell sends `agreement`, dated by the response's Timestamp, as the portal's
*Upload Form Answers* already counts them. The first sync after pasting scans every row again, so earlier
responses get theirs at once; after that it is back to new rows, and the daily rescan. No new scope or
property to set. To install it: as spill@, run file 3 of `SPILL-APPS-SCRIPT-MOVE-2026-10-16` again (it pastes
every `.gs` file with the same key), run `setUpWorkbookSync`, then `verifyInstallation`; it reads
`Installed version: 13.4.0 (source 13.4.0)`.

**Workbook Sync 13.5.0** sends each *Applications* row's answers with it, so an application that is in the
workbook but not in SPILL is made there, as Import makes it (the owner, 23 October 2026: "Why is it still
saying no application"). Publish SPILL first: an older SPILL would keep the answers with the evidence. The
first sync after pasting scans every row again, so applications already in the tab are made at once; nobody is
emailed. No new scope or property to set. To install it: as spill@, run file 3 of
`SPILL-APPS-SCRIPT-MOVE-2026-10-16` again, run `setUpWorkbookSync`, then `verifyInstallation`; it reads
`Installed version: 13.5.0 (source 13.5.0)`.

**Workbook Sync 13.5.1** writes text that begins with `=`, `+`, `-` or `@` into the backup spreadsheet as text,
with a leading apostrophe, so a name or answer typed as a formula (`=HYPERLINK(...)`, `=IMPORTXML(...)`) shows
as the words typed and never runs when someone opens the backup (security audit run 1, 23 October 2026). It
includes everything in 13.5.0, so install 13.5.1 in its place if 13.5.0 is not in yet. No new scope or property
to set. Rows already in the backup are rewritten as their records change; *Rebuild every tab from SPILL*
rewrites them all at once. To install it: as spill@, run file 3 of `SPILL-APPS-SCRIPT-MOVE-2026-10-16` again,
run `setUpWorkbookSync`, then `verifyInstallation`; it reads `Installed version: 13.5.1 (source 13.5.1)`.

**Workbook Sync 13.6.0** sends every form row's answers with it — Coverage & Comfort, Resource Experience
and Data Onboarding, as 13.5.0 did for Applications — so SPILL files each response beside the ones filled
in on SPILL itself (the owner, 17 November 2026: those responses were missing from the portal; the
checklist ticked, but no response was ever filed). Publish SPILL first: an older SPILL keeps only the
evidence and files nothing. The first sync after pasting scans every row again, so responses already in
the tabs are filed at once; nobody is emailed. No new scope or property to set. To install it: as spill@,
run file 3 of `SPILL-APPS-SCRIPT-MOVE-2026-10-16` again (it pastes every `.gs` file with the same key),
run `setUpWorkbookSync`, then `verifyInstallation`; it reads `Installed version: 13.6.0 (source 13.6.0)`.

**Workbook Sync 13.7.0** stops three silent losses in the sync itself. A check-in edit that covers many
cells at once — filling the Check-In column down, pasting a block, clearing a range — now sends one event
per row, ticked or unticked, where before any edit wider than one cell was ignored and a bulk un-check
never reached SPILL. Report rows that fail to apply are no longer acknowledged: each topic keeps its own
cursor (`SPILL_SYNC_CURSORS`), a failed topic's cursor stays where it was, and the next sync pulls those
rows again — `recoverSync()` is no longer the only way back. And when the waiting queue for check-in
events is full, the events it drops are recorded (`SPILL_PENDING_DROPPED`, with a running total in
`SPILL_PENDING_DROPPED_COUNT`) and named by `verifyInstallation()`, so Membership can re-tick those rows.
Publish SPILL first: an older SPILL answers the new per-topic cursors with the one shared cursor, which
the script still sends and still stores. No new scope to set; the new properties are written by the
script itself. To install it: as spill@, run file 3 of `SPILL-APPS-SCRIPT-MOVE-2026-10-16` again (it
pastes every `.gs` file with the same key), run `setUpWorkbookSync`, then `verifyInstallation`; it reads
`Installed version: 13.7.0 (source 13.7.0)`.

## Recovery

| Situation | Action |
|---|---|
| Report tabs wrong, stale or edited by hand | the backup's menu › *Rebuild every tab from SPILL*, or run `recoverSync()` (forgets the cursor and rebuilds every report tab) |
| Duplicate or missing triggers | run `install()` in that project; `triggerInventory()` shows expected vs actual |
| A training check-in did not reach the backend | nothing to do: it is queued in `SPILL_PENDING_EVENTS` and resent by the next sync; `verifyInstallation()` shows how many wait |
| Uncertain sends | automatic after 30 minutes; or in the portal, Operations › Mail queue › *It was sent* / *It was not sent — send again* |
| Stop all mail immediately | delete `SPILL_TRANSPORT_ENABLED` (or set it to anything but `true`); the next run does nothing. The portal's *Paused* mode stops it at the backend too |
| Rotate a key | add a new entry (new id, new secret) to `SPILL_SERVICE_KEYS`, update that project's `SPILL_KEY_ID`/`SPILL_KEY_SECRET`, run its verify function, then remove the old entry |
| "refused this project's credential" | wrong key id/secret, a key without the needed scope, or the account's clock more than 5 minutes off |
| "answered … with a sign-in page" | the address in `SPILL_API_BASE` is behind a sign-in (Netlify › Visitor access, or a private domain), and no script can pass it. Let production deploys through, or point `SPILL_API_BASE` at an address that answers. The key is not at fault |
| Identity workbook restored from a copy or version history | run `enforcePurges()` **before anyone opens it**, then `recoverIdentitySync()` and `syncIdentity()` |
| Backend database restored | reapply purges first (`docs/MIGRATION-AND-RECOVERY.md`); the identity workbook's **Purge Ledger** lists every purged SPILL ID for that |

## Tests

`node --test 'test/apps-script/*.test.mjs'` loads each project into a sandbox with in-memory stand-ins
for the Google services and checks: the signature verifies with the backend's own verifier; install is
idempotent and leaves unrelated triggers alone; report sync upserts by key, re-keys activated
trainees, marks removed records and acks the cursor; the practice dialog reuses one command id; the
transport reports sent/failed/uncertain correctly and does nothing while disabled; identity sync never
writes an address for a tombstoned SPILL. It does not exercise Google itself — the first real proof is
`verifyInstallation()`, `verifyTransport()` and `verifyIdentitySync()` on the live accounts.
