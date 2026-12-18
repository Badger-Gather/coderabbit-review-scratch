/**
 * Badger SPILL — Workbook Sync (v13).
 *
 * The SPILL portal and its private backend own every case transition, approval, deadline and
 * email. This standalone project keeps a backup of it in Google Sheets, and reads the old workbooks:
 *
 *   · pulls synchronized REPORT rows into the "(Portal)" tabs of ONE NEW spreadsheet, the backup
 *     (sync.pull / sync.ack). It is made on the first sync and its ID kept in SPILL_BACKUP_ID. The three
 *     old workbooks are only ever READ, never written (the owner, 9 October 2026: "The spreadsheet
 *     backup should be on a new spreadsheet, you shouldn't need to touch the old spreadsheets");
 *   · pushes dated onboarding EVIDENCE from the Administration forms and the Membership & Roster
 *     Training Check-In (readiness.events) — evidence only, never an activation;
 *   · offers the Administration entry point for "Send practice SPILL…", which submits a verified
 *     command to the same backend and mail queue the portal uses;
 *   · copies the uploads on SPILL's onboarding forms into the Badger Supports Google Drive
 *     (files.pending / files.ack, Drive.gs) once SPILL_DRIVE_FOLDER_ID is set.
 *
 * It never creates a case, matches a supporter, changes an assignment, records a final send or
 * sends an email. Those legacy v12.1.2 actions are retired (Install.gs › legacyRetirementChecklist).
 *
 * Credentials live in Script Properties, never in this source: SPILL_API_BASE, SPILL_KEY_ID,
 * SPILL_KEY_SECRET, and optionally SPILL_BACKUP_ID and SPILL_DRIVE_FOLDER_ID (docs/APPS-SCRIPT-INSTALL.md says where each
 * value comes from).
 */

var SPILL_SYNC = Object.freeze({
  VERSION: '13.8.1',
  PROJECT: 'workbook-sync',
  ADMIN_ID: '1C6iS6SxHXYd4H-oJpAr6UPYkKMOZ9qI7qsK71FSgpyA',
  CONFIDENTIAL_ID: '1C-Enwum7pnkrByNcZ8G1kXSNJqN2E6N4jh12a0j0ucA',
  MEMBERSHIP_ID: '1RACc3bpbJL9aGrwejAQyyb_alJZdIFhy5X5LVOX8Fbk',
  BACKUP_TITLE: 'Badger SPILL Backup',
  BACKUP_STATUS_SHEET: 'Sync status',
  TIME_ZONE: 'America/Chicago',
  REQUIRED_SCOPES: Object.freeze(['ops:sync', 'ops:readiness', 'practice:command']),
  OPTIONAL_SCOPES: Object.freeze(['membership:command', 'ops:files']),
  HOME_SHEET: 'Home',
  ADMIN_HEADER_ROW: 7,
  ADMIN_DATA_ROW: 8,
  ONBOARDING_SHEET: 'Onboarding',
  OPERATIONS_SHEET: 'SPILL Operations',
  ASSIGNMENT_TRACKING_SHEET: 'Assignment Tracking',
  LEGACY_CASE_TABS: Object.freeze(['SPILL Operations', 'Assignment Tracking', '_DATA Spills', '_DATA Assignments']),
  TRAINING_SHEET: 'Training Check-In',
  TRAINING_HEADER_ROW: 12,
  TRAINING_DATA_ROW: 13,
  PROTECTION_NOTE: 'Managed by Badger SPILL — edits are overwritten',
  READINESS_BATCH: 200,
  READINESS_BATCH_CHARS: 600000,   // of JSON a batch: under the backend's 2 MB a call even at 3 bytes a character
  APPLICATION_COLUMNS: 60,         // an Applications row's answers sent with it, each cut to APPLICATION_CELL
  APPLICATION_CELL: 4000,
  READINESS_FULL_SCAN_HOURS: 24,
  PULL_PAGE: 500,
  MAX_PAGES: 20,
  PENDING_EVENTS_LIMIT: 60,   // events held in Script Properties (~9 KB a value); drops past it are recorded, never silent
  PENDING_DROPPED_CHARS: 4500, // the drop records' JSON stays under half the ~9 KB a property value holds; the running total is kept whole even when the list trims
  DRIVE_BATCH: 5,       // uploads per files.pending call (the reply carries their bytes)
  DRIVE_ROUNDS: 6,      // calls per sync run, so one run stays well inside Apps Script's time limit
});

/* Script Property names. Values are never logged or shown; only names are reported. */
var SPILL_PROP = Object.freeze({
  API_BASE: 'SPILL_API_BASE',
  KEY_ID: 'SPILL_KEY_ID',
  KEY_SECRET: 'SPILL_KEY_SECRET',
  CURSOR: 'SPILL_SYNC_CURSOR',
  CURSORS: 'SPILL_SYNC_CURSORS',
  LAST_PULL_AT: 'SPILL_LAST_PULL_AT',
  LAST_ACK_AT: 'SPILL_LAST_ACK_AT',
  LAST_SYNC_STATUS: 'SPILL_LAST_SYNC_STATUS',
  LAST_SYNC_ERROR: 'SPILL_LAST_SYNC_ERROR',
  VERSION: 'SPILL_SYNC_VERSION',
  INSTALLED_AT: 'SPILL_SYNC_INSTALLED_AT',
  READINESS_TABS: 'SPILL_READINESS_TABS',
  HWM_PREFIX: 'SPILL_HWM_',
  LAST_FULL_SCAN: 'SPILL_READINESS_FULL_SCAN_AT',
  FULL_SCAN_VERSION: 'SPILL_READINESS_FULL_SCAN_VERSION',
  PENDING_EVENTS: 'SPILL_PENDING_EVENTS',
  PENDING_DROPPED: 'SPILL_PENDING_DROPPED',
  PENDING_DROPPED_COUNT: 'SPILL_PENDING_DROPPED_COUNT',
  DRIVE_FOLDER_ID: 'SPILL_DRIVE_FOLDER_ID',
  BACKUP_ID: 'SPILL_BACKUP_ID',
  LAST_DRIVE: 'SPILL_LAST_DRIVE',
});

/* The report tabs written from sync.pull (docs/contracts/SERVICE-API.md §4), all in the backup
 * spreadsheet. `from` names the old workbook the tab used to live in, for the guide only. Column order follows
 * the backend's row builders (netlify/lib/domain/reports.mjs); a column the backend adds later is
 * appended automatically. `match` re-keys a row whose key changed (a trainee's Person Key becomes
 * their SSID on activation) instead of leaving a stale duplicate. */
var SPILL_REPORT_TOPICS = Object.freeze({
  case_report: {
    from: 'Confidential Operations', tab: 'SPILL Cases (Portal)', key: 'SPILL ID', match: '',
    columns: ['SPILL ID', 'Program Year', 'Received At', 'Status', 'Stage', 'Urgency', 'Primary Topic', 'Secondary Topic', 'Flagged',
      'Initial Offers', 'Total Offers', 'Awaiting Decision', 'Accepted', 'Declined', 'Returned', 'Responses Received', 'Awaiting Review',
      'Approved', 'Not Usable', 'Included', 'Final Approved At', 'Final Sent At', 'Delivery', 'Closed At', 'Current Coordinator',
      'Identity Mapping', 'Test', 'Updated At'],
  },
  assignment_report: {
    from: 'Confidential Operations', tab: 'Assignments (Portal)', key: 'Assignment ID', match: '',
    columns: ['Assignment ID', 'SPILL ID', 'SSID', 'Supporter', 'Type', 'Slot', 'Replaces', 'Status', 'Approved By', 'Offer Sent At',
      'Decision Due', 'Response Window (h)', 'Window', 'Accepted At', 'Response Due', 'Response Received At', 'Source', 'Review Status',
      'Included', 'Policy Version', 'Updated At'],
  },
  inbound_report: {
    from: 'Confidential Operations', tab: 'Mail Exceptions (Portal)', key: 'Inbound ID', match: '',
    columns: ['Inbound ID', 'Received At', 'Kind', 'Status', 'SPILL ID', 'Assignment ID', 'Reason', 'Resolved At'],
  },
  supporter_report: {
    from: 'Administration', tab: 'Supporters (Portal)', key: 'Person Key', match: 'Email',
    columns: ['Person Key', 'SSID', 'Name', 'Email', 'Intranet Status', 'Program Year', 'Annual Status', 'Availability', 'Training',
      'Agreement', 'RRR', 'Topic Form', 'Resource Form', 'Onboarding Form', 'Practice', 'Matching Eligible', 'Activated At',
      'Lifetime Responses', 'Responses This Year', 'Last Response', 'Updated At'],
  },
  practice_report: {
    from: 'Administration', tab: 'Practice (Portal)', key: 'Practice ID', match: '',
    columns: ['Practice ID', 'Name', 'Email', 'Scenario', 'Scenario Version', 'Status', 'Requested By', 'Reviewer', 'Sent At',
      'Decision Due', 'Accepted At', 'Response Due', 'Submitted At', 'Feedback Sent At', 'Approved At', 'Delivery', 'Updated At'],
  },
  membership_report: {
    from: 'Membership & Roster', tab: 'Roster (Portal)', key: 'Person Key', match: 'Email',
    columns: ['Person Key', 'SSID', 'Name', 'Email', 'Program Year', 'Annual Status', 'Training Session', 'Attendance',
      'Onboarding Status', 'Practice Complete', 'Current Stage', 'Updated At'],
  },
  // Student Supporter applications and the forms filled in on SPILL. A form tab's question columns
  // follow the form: each question an editor adds arrives as a new column on the right. Uploaded files
  // are named here and stay in the portal. Tabs end "(Portal)", so Readiness.gs never reads them back.
  applicant_report: {
    from: 'Membership & Roster', tab: 'Applicants (Portal)', key: 'Applicant ID', match: '',
    columns: ['Applicant ID', 'Name', 'Pronouns', 'Email', 'Phone', 'Program Year', 'Status', 'Stage', 'Training Session', 'Attendance',
      'Forms', 'Connect Account', 'Applied At', 'Decided At', 'Updated At'],
  },
  form_application: {
    from: 'Administration', tab: 'Applications (Portal)', key: 'Response ID', match: '',
    columns: ['Response ID', 'Submitted At', 'Name', 'Email', 'Program Year', 'Form Version'],
  },
  form_topic_form: {
    from: 'Administration', tab: 'Coverage & Comfort (Portal)', key: 'Response ID', match: '',
    columns: ['Response ID', 'Submitted At', 'Name', 'Email', 'Program Year', 'Form Version'],
  },
  form_resource_form: {
    from: 'Administration', tab: 'Resource Experience (Portal)', key: 'Response ID', match: '',
    columns: ['Response ID', 'Submitted At', 'Name', 'Email', 'Program Year', 'Form Version'],
  },
  form_onboarding_form: {
    from: 'Administration', tab: 'Onboarding Form (Portal)', key: 'Response ID', match: '',
    columns: ['Response ID', 'Submitted At', 'Name', 'Email', 'Program Year', 'Form Version'],
  },
  form_agreement_form: {
    from: 'Administration', tab: 'Confidentiality Agreement (Portal)', key: 'Response ID', match: '',
    columns: ['Response ID', 'Submitted At', 'Name', 'Email', 'Program Year', 'Form Version'],
  },
});

/* Lists the Script Properties this project needs and whether each is set. Prompts nothing and
 * never returns a value — set them in Project Settings › Script Properties. */
function setupProperties_() {
  var props = PropertiesService.getScriptProperties();
  return [SPILL_PROP.API_BASE, SPILL_PROP.KEY_ID, SPILL_PROP.KEY_SECRET].map(function (name) {
    return {name: name, present: !!props.getProperty(name)};
  });
}

function workbookIdFor_(key) {
  if (key === 'ADMIN') return SPILL_SYNC.ADMIN_ID;
  if (key === 'CONFIDENTIAL') return SPILL_SYNC.CONFIDENTIAL_ID;
  if (key === 'MEMBERSHIP') return SPILL_SYNC.MEMBERSHIP_ID;
  throw new Error('Unknown workbook ' + key);
}

function workbookLabel_(id) {
  if (id === SPILL_SYNC.ADMIN_ID) return 'Administration';
  if (id === SPILL_SYNC.CONFIDENTIAL_ID) return 'Confidential Operations';
  if (id === SPILL_SYNC.MEMBERSHIP_ID) return 'Membership & Roster';
  return 'Unknown workbook';
}

var spillWorkbookCache_ = {};
function openWorkbook_(key) {
  var id = workbookIdFor_(key);
  if (!spillWorkbookCache_[id]) spillWorkbookCache_[id] = SpreadsheetApp.openById(id);
  return spillWorkbookCache_[id];
}

/* The backup: the one spreadsheet this project writes. Opened from SPILL_BACKUP_ID, or made (in the
 * running account's My Drive, shared with nobody) and remembered the first time. Refuses an ID that is
 * one of the three old workbooks, so a mistyped property can never point the writes back at them. */
var spillBackupCache_ = null;
function openBackup_() {
  if (spillBackupCache_) return spillBackupCache_;
  var props = PropertiesService.getScriptProperties();
  var id = backupId_();
  if (id && isOldWorkbook_(id)) throw new Error(SPILL_PROP.BACKUP_ID + ' names one of the old workbooks. Workbook Sync never writes to them: clear it, and a new backup is made on the next sync.');
  if (!id) {
    spillBackupCache_ = SpreadsheetApp.create(SPILL_SYNC.BACKUP_TITLE);
    props.setProperty(SPILL_PROP.BACKUP_ID, spillBackupCache_.getId());
    return spillBackupCache_;
  }
  spillBackupCache_ = SpreadsheetApp.openById(id);
  return spillBackupCache_;
}

function backupId_() {
  return String(PropertiesService.getScriptProperties().getProperty(SPILL_PROP.BACKUP_ID) || '').trim();
}

function isOldWorkbook_(id) {
  return [SPILL_SYNC.ADMIN_ID, SPILL_SYNC.CONFIDENTIAL_ID, SPILL_SYNC.MEMBERSHIP_ID].indexOf(id) !== -1;
}

function portalUrl_(path) {
  var base = String(PropertiesService.getScriptProperties().getProperty(SPILL_PROP.API_BASE) || 'https://badgerspill.org').replace(/\/+$/, '');
  return base + '/portal/' + (path ? '#/' + path : '');
}
