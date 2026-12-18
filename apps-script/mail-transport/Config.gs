/**
 * Badger SPILL — Mail Transport (v13.4).
 *
 * Runs as the spill@badgersupports.org mailbox (or a delegate with "send mail as" for it). It is the
 * only part of SPILL that touches mail:
 *
 *   sendQueued          every hour       claim → GmailApp.sendEmail (the logo attached inline) → report sent / failed / uncertain
 *   scanInbox           every 5 minutes  new mail to the SPILL address → backend files it → label
 *   reconcileUncertain  every 15 minutes settle sends whose outcome was never observed, from Sent
 *
 * Nothing here decides WHAT to send or WHO receives it — the backend's queue does, after its own
 * approvals and pre-send checks. Nothing is deleted, archived or marked read; inbound mail only gets
 * a label. Nothing runs at all until the Script Property SPILL_TRANSPORT_ENABLED is exactly "true".
 *
 * TEST TRANSPORT (v13.2). The same project, installed as a staff account (an @badgersupports.org or
 * @wisc.edu address) with a key whose scope is mail:test instead of mail:transport, is a test transport.
 * The backend gives it test mail only, never a real SPILLer's or supporter's mail, whatever the sending
 * mode says, and the copies of caught emails a master admin asks for in testing mode. It sends them from
 * that account, with replies going to the account's own plus address (account+spill@…). Every claim tells
 * the script which role it has; as a test transport the inbox scan reads only mail to that plus address,
 * never the rest of the account's mail.
 *
 * HEADERS (v13.3). A claimed message that carries headers — the recruitment subscription stream's
 * List-Unsubscribe, set by the backend's queue — is sent as a raw message through the Gmail API,
 * because GmailApp cannot set a header. All other mail keeps the GmailApp path (Outbound.gs).
 *
 * Script Properties: SPILL_API_BASE, SPILL_KEY_ID, SPILL_KEY_SECRET (a key with scope mail:transport, or
 * mail:test for a test transport), SPILL_TRANSPORT_ENABLED, and optionally SPILL_MAILBOX_ADDRESS,
 * SPILL_SEND_AS, SPILL_INBOUND_QUERY, SPILL_RECONCILE_MIN_AGE_MIN, SPILL_TEST_DOMAINS (the domains a
 * test transport may run as; unset means the Badger SPILL pair). The script keeps its role and a test
 * transport's reply address in SPILL_TRANSPORT_ROLE and SPILL_TEST_REPLY_TO; never set those by hand.
 */

var SPILL_MAIL = Object.freeze({
  VERSION: '13.4.1',
  PROJECT: 'mail-transport',
  REQUIRED_SCOPE: 'mail:transport',
  TEST_SCOPE: 'mail:test',
  MAILBOX_DEFAULT: 'spill@badgersupports.org',
  CLAIM_MAX: 10,
  LEASE_SECONDS: 180,
  SEND_EVERY_MINUTES: 60,
  SCAN_EVERY_MINUTES: 5,
  RECONCILE_EVERY_MINUTES: 15,
  RECONCILE_MIN_AGE_MINUTES: 30,
  INBOUND_WINDOW: '2d',
  INBOUND_THREADS: 50,
  SEEN_KEEP_HOURS: 72,
  SEEN_MAX: 250,
  LABELS: Object.freeze(['SPILL/Imported', 'SPILL/Exception', 'SPILL/Triage', 'SPILL/Ignored']),
  MAX_PLAIN: 100000,
  MAX_HTML: 300000,
});

var SPILL_MAIL_PROP = Object.freeze({
  ENABLED: 'SPILL_TRANSPORT_ENABLED',
  MAILBOX: 'SPILL_MAILBOX_ADDRESS',
  SEND_AS: 'SPILL_SEND_AS',
  INBOUND_QUERY: 'SPILL_INBOUND_QUERY',
  RECONCILE_MIN_AGE: 'SPILL_RECONCILE_MIN_AGE_MIN',
  SEEN: 'SPILL_INBOUND_SEEN',
  LAST_SEND_RUN: 'SPILL_LAST_SEND_RUN_AT',
  LAST_SCAN_RUN: 'SPILL_LAST_SCAN_RUN_AT',
  LAST_RECONCILE_RUN: 'SPILL_LAST_RECONCILE_RUN_AT',
  LAST_ERROR: 'SPILL_LAST_TRANSPORT_ERROR',
  VERSION: 'SPILL_TRANSPORT_VERSION',
  ROLE: 'SPILL_TRANSPORT_ROLE',
  TEST_REPLY_TO: 'SPILL_TEST_REPLY_TO',
});

function transportEnabled_() {
  return PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.ENABLED) === 'true';
}

function mailboxAddress_() {
  return String(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.MAILBOX) || SPILL_MAIL.MAILBOX_DEFAULT).trim().toLowerCase();
}

function sendAsAddress_() {
  return String(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.SEND_AS) || '').trim();
}

/* The account this script runs as, lower-cased ('' when Google won't say). */
function transportAccount_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (ignored) { return ''; }
}

/* 'live', 'test', or '' before the first claim. The backend decides, from the key; each claim says. */
function transportRole_() {
  return String(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.ROLE) || '');
}

function testReplyTo_() {
  return String(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.TEST_REPLY_TO) || '');
}

/* Remember what the backend said this transport is. Only an explicit test: true makes it a test transport;
 * a backend from before v13.2 doesn't say, and has only a live transport. */
function rememberRole_(claim) {
  var props = PropertiesService.getScriptProperties();
  if (claim.test === true) {
    // A reply address that isn't a plain plus address leaves the scan with nothing to read.
    props.setProperty(SPILL_MAIL_PROP.ROLE, 'test');
    if (/^[a-z0-9._-]+\+spill@[a-z0-9.-]+$/.test(String(claim.replyTo || ''))) props.setProperty(SPILL_MAIL_PROP.TEST_REPLY_TO, String(claim.replyTo));
    else props.deleteProperty(SPILL_MAIL_PROP.TEST_REPLY_TO);
  } else {
    props.setProperty(SPILL_MAIL_PROP.ROLE, 'live');
    props.deleteProperty(SPILL_MAIL_PROP.TEST_REPLY_TO);
  }
}

/* Its name on the portal's Operations › Health. */
function heartbeatProject_() {
  return SPILL_MAIL.PROJECT + (transportRole_() === 'test' ? '-test' : '');
}

function recordTransportError_(where, err) {
  var text = where + ': ' + spillSafeError_(err);
  PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.LAST_ERROR, new Date().toISOString() + ' ' + text);
  console.error('Badger SPILL transport — ' + text);
}
