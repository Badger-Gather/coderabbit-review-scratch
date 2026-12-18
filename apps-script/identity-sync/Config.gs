/**
 * Badger SPILL — Identity Sync (v13).
 *
 * Keeps the restricted identity workbook ("SPILL: Submitter Identity (Restricted)") in step with the
 * backend's encrypted identity store: one row per SPILL with the submitter's address while the
 * mapping is active, and "Identity mapping purged" (address cleared) once it is purged.
 *
 * This project holds the ONLY Apps Script key with scope identity:sync, and runs in the account of
 * the identity workbook's owner. The Workbook Sync and Mail Transport projects cannot read this
 * workbook or these rows.
 *
 * A tombstoned SPILL (one whose mapping was purged) never gets an address written back, whatever
 * the backend, a retry, a restore or an import says. Clearing a cell does not erase the workbook's
 * version history: see docs/CONFIDENTIALITY.md for what a purge can and cannot remove.
 *
 * Script Properties: SPILL_API_BASE, SPILL_KEY_ID, SPILL_KEY_SECRET, IDENTITY_WORKBOOK_ID,
 * SPILL_IDENTITY_SYNC_ENABLED ("true" to run).
 */

var SPILL_ID = Object.freeze({
  VERSION: '13.2.1',
  PROJECT: 'identity-sync',
  REQUIRED_SCOPE: 'identity:sync',
  WORKBOOK_NAME: 'SPILL: Submitter Identity (Restricted)',
  IDENTITY_TAB: 'Identity',
  LEDGER_TAB: 'Purge Ledger',
  IDENTITY_HEADERS: Object.freeze(['SPILL ID', 'Received At', 'Submitter Email', 'Mapping Status', 'Synced At']),
  LEDGER_HEADERS: Object.freeze(['Purge ID', 'Performed At', 'Case Count', 'SPILL IDs']),
  PURGED_LABEL: 'Identity mapping purged',
  ACTIVE_LABEL: 'Active',
  SYNC_EVERY_MINUTES: 10,
  PAGE: 200,
  MAX_PAGES: 25,
});

var SPILL_ID_PROP = Object.freeze({
  WORKBOOK: 'IDENTITY_WORKBOOK_ID',
  ENABLED: 'SPILL_IDENTITY_SYNC_ENABLED',
  CURSOR: 'SPILL_IDENTITY_CURSOR',
  TOMBSTONE_CURSOR: 'SPILL_IDENTITY_TOMBSTONE_CURSOR',
  LEDGER_CURSOR: 'SPILL_IDENTITY_LEDGER_CURSOR',
  LAST_SYNC: 'SPILL_IDENTITY_LAST_SYNC_AT',
  LAST_ERROR: 'SPILL_IDENTITY_LAST_ERROR',
  VERSION: 'SPILL_IDENTITY_VERSION',
});

function identitySyncEnabled_() {
  return PropertiesService.getScriptProperties().getProperty(SPILL_ID_PROP.ENABLED) === 'true';
}
