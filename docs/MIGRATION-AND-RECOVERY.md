# Migration and recovery

## Part 1 — cutting over from the v12 workbooks

The goal: one workflow engine at a time. The old script keeps running until the last legacy SPILL is
closed; then it is switched off, the counters and supporters are carried over, and the portal takes
every new SPILL. Nothing in the workbooks is deleted.

**Before the cut-over (can be done in any order, nothing goes live):**

1. Deploy the site with intake, sending and the scheduler **off** (the default).
2. Apply the intranet patch and set both sides' secrets (`docs/INTRANET-INTEGRATION.md`). Confirm the
   account feed has synced: Portal › Operations › Health shows `intranet.accounts` with a recent
   success, and every current supporter appears there.
3. Check the portal's current program year matches the workbook's (Settings › Current Program Year).
   The seed creates `2026-27` starting 1 July 2026; change it before importing if the workbook differs.
4. Install Workbook Sync and Identity Sync (`docs/APPS-SCRIPT-INSTALL.md` C, D). Run
   `inspectForMigration()` and keep its report.

**The cut-over:**

5. Stop new legacy intake (whatever currently feeds the "SPILL Operations" sheet). Finish the open
   legacy SPILLs in the old workflow until `inspectForMigration()` reports `openSpills: 0`.
6. In the old project, run `uninstallManagedTriggers()` (§B of the Apps Script guide). From this point
   the old script does nothing.
7. Add `migration:import` to the Workbook Sync key, then run `migrateSequences()` → read →
   `migrateSequences(true)`, and `migrateSupporters()` → resolve every `unmatched` / `conflict` →
   `migrateSupporters(true)`. Remove the scope again.
8. Optionally protect the legacy case tabs by hand (warning only). Workbook Sync no longer writes to the old workbooks.
9. In the portal as a SPILL Membership Coordinator, check **Membership › Active supporters** lists everyone
   who was active, with their SSIDs.
10. Follow `docs/EMAIL-ENABLEMENT.md` to test and enable mail, then switch intake on (Configuration
    checklist step 9).

**Rolling back before go-live** is simply not enabling intake: the old workbooks are untouched apart
from the retired checkboxes and the new "(Portal)" tabs, and the old project can reinstall its own
triggers with its `install()`.

## Part 2 — recovery procedures

| Situation | What to do |
|---|---|
| **A send's outcome is unknown** ("uncertain") | Never resend blindly. The Mail Transport's `reconcileUncertain` searches the Sent folder for the message's reference (`OM-…`) after 30 minutes and settles it. To settle by hand: Operations › Mail queue › *It was sent* / *It was not sent — send again*. |
| **A message failed after five attempts** | Operations › Mail queue: read the error, fix the cause (address, quota, sender), then *Retry* — the same message, never a copy. A final response that failed leaves the SPILL in *Delivery problem*: Operations retries the same message, or the coordinator *abandons* the failed send, which retires that package — compose and approve a new one, then send. A final response can't be cancelled from the mail queue. |
| **Sending must stop now** | Operations › Settings › Sending mode → *Paused* (everything queues). For a harder stop, set `SPILL_SENDING_ENABLED` off in Netlify. Resuming sends what is still warranted; anything no longer warranted is suppressed. |
| **Intranet unreachable** | New sign-ins are refused. Signed-in people keep their roles for `SPILL_OUTAGE_GRACE_MIN` (30) after their last confirmation, then are refused until the intranet answers. Nothing is activated or deactivated by a failure. Health shows the last success. |
| **Resource export failing** | The last good catalog is used while younger than `resources.max_age_days` (14); after that recommending is refused with a reason. Operations › Health › *Refresh resource catalog* after the intranet side is fixed. |
| **A workbook report looks wrong or stuck** | Health shows the last pull/ack per topic and any errors. In the backup › *Rebuild every tab from SPILL*. `recoverSync()` resets the cursor and rebuilds everything. Reports never change cases, so this is always safe. |
| **Duplicate or missing triggers** | Run `install()` again in the affected project (idempotent; keeps unrelated triggers), then its verify function. |
| **A key may have leaked** | Add a new key id to `SPILL_SERVICE_KEYS` (or the intranet secrets), switch the script's properties, remove the old id. For the identity encryption key: add a new id to `SPILL_IDENTITY_ENC_KEYS`, switch `_ACTIVE`, run `node ops/rotate-identity-key.mjs` (dry run) then `--apply` with both keys present, and only then remove the old id. |
| **A confidential role was granted by mistake** | Remove the label on the intranet (takes effect at the next sync or revalidation, at most 15 minutes) and decline/revoke it in Operations › Role confirmations. |
| **Someone's intranet account must lose access now** | Deactivate it on the intranet; the feed ends their SPILL sessions at the next sync. |

### Backup state

Recorded 14 November 2026 (self-assessment decision BCR-08.1).

- **The database is Netlify Database** (Postgres). The extension sets `NETLIFY_DB_URL`;
  `SPILL_DATABASE_URL` addresses the same database directly (Configuration checklist step 2).
- **Backups are Netlify Database's own** — point-in-time restore points held by Netlify. This
  repository has no backup tooling of its own: no dump or snapshot scripts exist in `ops/`
  (checked 14 November 2026). Restoring one is the procedure below.
- **Owner-verified 13 November 2026:** Nicholas checked the Netlify database backup and restore
  state in the Netlify account. The values from that check — the retention window and the restore
  points then available — were not written down, so they are **unverified** here. Read the current
  state in the Netlify dashboard (the site's Netlify Database pages) before relying on it.
- **Local copies are not backups.** `.netlify/db` and `.local/devdb` on the development Mac are
  local development databases holding fictional data only.

### Restoring the database from a backup

A backup taken before a purge contains mappings that were purged since. Reopen the site only after
purges are reapplied:

1. Set `SPILL_MAINTENANCE=1` in Netlify (every request refuses) and redeploy/restart.
2. Restore the database (Netlify Database restore, or `pg_restore` into the database at
   `SPILL_DATABASE_URL`). Apply migrations if the backup is older than the code: `npm run migrate`.
3. Export the identity workbook's **Purge Ledger** tab as CSV (or run `identity.ledger` through the
   Identity Sync project) and run:
   ```bash
   SPILL_DATABASE_URL=… node ops/reapply-purges.mjs --ledger purge-ledger.csv          # dry run
   SPILL_DATABASE_URL=… node ops/reapply-purges.mjs --ledger purge-ledger.csv --apply
   ```
4. In the identity workbook, run `enforcePurges()` (Identity Sync) so a restored workbook copy is
   cleared too.
5. Check Operations › Mail queue for anything restored as *queued* that was already sent after the
   backup was taken (compare with the mailbox's Sent folder) and cancel or reconcile it.
6. Remove `SPILL_MAINTENANCE`.

The worker also re-applies every tombstone it holds on each run, so a purge recorded in the same
database can never come back; the ledger covers purges newer than the backup.

### Restore rehearsal

Rehearsed once, 14 November 2026 (decision BCR-06.1) — the `pg_restore` half of the procedure
above, on fictional data only, never against production:

1. A fresh Postgres was migrated with `npm run migrate`: schema 7, 45 migrations applied, 98 tables.
2. One synthetic marker row was inserted, and the database was backed up with `pg_dump -Fc`
   (251,705 bytes).
3. The backup was restored with `pg_restore` into a second, disposable Postgres.
4. The restored copy matched the source exactly: schema version, applied-migration count, every
   table's row count, and the marker row.
5. The app ran against the restored copy: `GET /api/health` answered 200 with `ok`, schema 7,
   expected 7 and `behind` empty (mode "development", as the rehearsal ran locally), and
   `GET /api/health/alerts` answered 200 with no alerts.

The Netlify half — restoring one of Netlify's own restore points — was **not** rehearsed: it takes
the account holder in the Netlify dashboard. When it is rehearsed, restore to a **new branch**,
never over the production database, and run the step 4–5 checks against the branch first.

### Uptime monitor

Recorded 14 November 2026 (decision LOG-03.2).

- **What it watches:** an outside monitor polls `GET https://badgerspill.org/api/health/alerts`.
  It answers 200 while all is well and 503 while any alert lasts, naming only the alert kinds —
  never a name, an address, or anything anyone wrote. (`/api/health` is a different endpoint:
  liveness and schema only.)
- **The alert kinds** (`netlify/lib/domain/alerts.mjs`): `database.behind` (the database is missing
  an update), `mail.stalled` (emails not going out), `mail.transport` (the Mail Transport silent),
  `mail.paused` (sending paused with mail waiting), `intake.failing` (the form refusing SPILLs on
  SPILL's side), `intake.quiet` (no SPILLs for `alerts.quiet_days`), `screening.aging`,
  `flagged.aging`, `cleared.aging`, `delivery.aging` and `question.aging` (SPILLs, failed
  deliveries and supporter questions waiting too long), and `scheduler.silent`. While testing mode is on,
  SPILL raises no alerts, so the monitor stays quiet.
- **Why outside:** a problem with SPILL's own mail cannot be emailed through that mail. The
  Configuration checklist recommends any monitor that can email or text (it names UptimeRobot and
  Better Stack), checking every 5 to 15 minutes and alerting on any answer but 200.
- **Owner-verified 13 November 2026:** Nicholas verified the SPILL uptime monitor. Which provider
  it is, the exact interval set, and where its alerts go were not written down — **unverified**.
  Record them here when they are next checked in the provider's dashboard.

### Year rollover

Membership › Program year › *Start the next program year* — blocked while any SPILL is open (the
legacy gate, kept). It appends a "Renewal Required" row for every active supporter and keeps every
previous year, case, practice attempt, purge record and leadership review.
