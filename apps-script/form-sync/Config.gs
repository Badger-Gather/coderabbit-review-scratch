/**
 * Badger Supports Connect — Form Sync.
 *
 * Reads the EXEC: Administration workbook's form tabs and pushes each response to Connect
 * as a dated event (netlify/lib/formsync.mjs on the Connect side). One core, two triggers,
 * on Badger SPILL's workbook-sync pattern: the "Form Sync" menu's "Sync now" (manual) and
 * the managed triggers (on form submit, and every ten minutes) run the same syncNow().
 *
 * Events are evidence. The sync never creates an account, never overwrites a Connect value
 * that is newer than the form, and never decides anything: Connect plans each event against
 * its records, fills blanks, and files the rest for a person in Admin › Form Sync.
 *
 * Credentials live in Script Properties, never in this source: CONNECT_API_BASE,
 * CONNECT_KEY_ID, CONNECT_KEY_SECRET (the keyring is Connect's FORM_SYNC_SERVICE_KEYS).
 */

var CONNECT_SYNC = Object.freeze({
  VERSION: '1.2.0',
  PROJECT: 'connect-form-sync',
  API_PATH: '/api',
  ACTION: 'formSyncPush',
  TIME_ZONE: 'America/Chicago',
  SYNC_EVERY_MINUTES: 10,
  BATCH: 200,               // events per push — Connect's own cap for one call
  FULL_SCAN_HOURS: 24,
  ONBOARDING_SHEET: 'Onboarding (Form)',
  APPLICATIONS_SHEET: 'Applications',
  STATUS_SHEET: 'Form Sync Status',
});

/* Script Property names. Values are never logged or shown; only names are reported. */
var CONNECT_PROP = Object.freeze({
  API_BASE: 'CONNECT_API_BASE',
  KEY_ID: 'CONNECT_KEY_ID',
  KEY_SECRET: 'CONNECT_KEY_SECRET',
  HWM_PREFIX: 'CONNECT_HWM_',
  PENDING_EVENTS: 'CONNECT_PENDING_EVENTS',
  LAST_FULL_SCAN_AT: 'CONNECT_LAST_FULL_SCAN_AT',
  LAST_FULL_SCAN_FP: 'CONNECT_LAST_FULL_SCAN_FP',
  LAST_SYNC_STATUS: 'CONNECT_LAST_SYNC_STATUS',
  LAST_SYNC_ERROR: 'CONNECT_LAST_SYNC_ERROR',
  INSTALLED_AT: 'CONNECT_SYNC_INSTALLED_AT',
});

/* The Onboarding (Form) tab's columns, by header text, to the onboarding string's keys —
 * the same keys OnboardingString.gs writes and Connect's importer reads. A column whose
 * header is not listed is not sent. The Timestamp column is the response's own time and
 * becomes the event's occurredAt, never the sync time. */
var ONBOARDING_HEADERS = Object.freeze({
  'Timestamp': 'timestamp',
  'Full Name': 'name',
  'Email Address': 'email',
  'Pronouns': 'pronouns',
  'Role in Badger Supports': 'formrole',
  'Phone Number': 'phone',
  'T-Shirt Size': 'tshirt',
  'Wiscard Number': 'wiscard',
  'Expected Graduation': 'grad',
  'Bio': 'bio',
  'Headshot': 'headshot',
  'Instagram': 'instagram',
  'LinkedIn': 'linkedin',
  'Major(s)': 'majors',
  'Food Preferences or Restrictions': 'food',
  'Fun Fact': 'funfact',
  'Favorite Badger Supports Program': 'favprogram',
  'Directorate': 'directorate',
  'Role Level': 'rolelevel',
  'Title': 'title',
  'Peer Support Group': 'psg',
  'Member Type': 'membertype',
  'Student Supporter ID #': 'supporterid',
});

/* The Applications tab's columns, for applications the EXEC workbook tracks outside the
 * website (paper and partner referrals). Website applications never pass through here —
 * Connect already holds them. A row whose Withdrawn column reads TRUE is a withdrawal:
 * it is sent as one, naming the row it withdraws by its own event id. */
var APPLICATION_HEADERS = Object.freeze({
  'Timestamp': 'timestamp',
  'Full Name': 'name',
  'Email Address': 'email',
  'Form': 'formkind',
  'Directorate': 'directorate',
  'Role Level': 'rolelevel',
  'Withdrawn': 'withdrawn',
  'Student Supporter ID #': 'supporterid',
});

/* Lists the Script Properties this project needs and whether each is set. Prompts nothing
 * and never returns a value — set them in Project Settings › Script Properties. */
function setupProperties_() {
  var props = PropertiesService.getScriptProperties();
  return [CONNECT_PROP.API_BASE, CONNECT_PROP.KEY_ID, CONNECT_PROP.KEY_SECRET].map(function (name) {
    return {name: name, present: !!props.getProperty(name)};
  });
}
