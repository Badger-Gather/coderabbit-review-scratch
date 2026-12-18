/**
 * Installation, upgrade and trigger inventory for the Mail Transport. Safe to repeat. Triggers whose
 * handler is not one of ours are never touched.
 *
 * Installing the triggers does not start sending: every handler returns immediately unless
 * SPILL_TRANSPORT_ENABLED is "true" (docs/EMAIL-ENABLEMENT.md says when to set it).
 */

var SPILL_MAIL_HANDLERS = ['sendQueued', 'scanInbox', 'reconcileUncertain'];

function expectedTriggerSpecs_() {
  return [
    {handler: 'sendQueued', everyMinutes: SPILL_MAIL.SEND_EVERY_MINUTES},
    {handler: 'scanInbox', everyMinutes: SPILL_MAIL.SCAN_EVERY_MINUTES},
    {handler: 'reconcileUncertain', everyMinutes: SPILL_MAIL.RECONCILE_EVERY_MINUTES},
  ];
}

function createManagedTrigger_(spec) {
  ScriptApp.newTrigger(spec.handler).timeBased().everyMinutes(spec.everyMinutes).create();
}

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function ensureManagedTriggers_() {
  var expected = expectedTriggerSpecs_();
  var wanted = {};
  expected.forEach(function (s) { wanted[s.handler] = s; });
  var seen = {};
  var removed = 0;
  var created = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    if (SPILL_MAIL_HANDLERS.indexOf(h) === -1) return;
    if (!wanted[h] || seen[h]) {
      ScriptApp.deleteTrigger(t);
      removed += 1;
      return;
    }
    seen[h] = true;
  });
  expected.forEach(function (spec) {
    if (seen[spec.handler]) return;
    createManagedTrigger_(spec);
    seen[spec.handler] = true;
    created += 1;
  });
  return {created: created, removed: removed, expected: expected.length};
}

/** Run once as the mailbox account. Idempotent. Does not enable sending. */
function install() {
  var result = withScriptLock_(ensureManagedTriggers_);
  PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.VERSION, SPILL_MAIL.VERSION);
  Logger.log('Badger SPILL Mail Transport ' + SPILL_MAIL.VERSION + ' installed: ' + JSON.stringify(result) +
    (transportEnabled_() ? '' : ' — SPILL_TRANSPORT_ENABLED is not "true", so nothing will be sent or read yet.'));
  return result;
}

/** After pasting a new version: recreate this project's triggers so changed schedules apply. */
function upgrade() {
  var result = withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_MAIL_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) { ScriptApp.deleteTrigger(t); removed += 1; }
    });
    expectedTriggerSpecs_().forEach(createManagedTrigger_);
    return {removed: removed, created: expectedTriggerSpecs_().length};
  });
  PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.VERSION, SPILL_MAIL.VERSION);
  return result;
}

function uninstallManagedTriggers() {
  return withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_MAIL_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) { ScriptApp.deleteTrigger(t); removed += 1; }
    });
    return {removed: removed};
  });
}

function triggerInventory() {
  var expected = expectedTriggerSpecs_().map(function (s) { return s.handler; });
  var actual = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  var counts = {};
  actual.forEach(function (h) { counts[h] = (counts[h] || 0) + 1; });
  return {
    expected: expected,
    actual: actual,
    missing: expected.filter(function (h) { return !counts[h]; }),
    duplicates: expected.filter(function (h) { return counts[h] > 1; }),
    unrelated: actual.filter(function (h) { return SPILL_MAIL_HANDLERS.indexOf(h) === -1; }),
  };
}

/** Creates the four SPILL labels if they are missing. Labels only; nothing else changes. */
function ensureLabels() {
  return SPILL_MAIL.LABELS.map(function (name) {
    var label = GmailApp.getUserLabelByName(name);
    if (!label) { GmailApp.createLabel(name); return name + ' (created)'; }
    return name + ' (present)';
  });
}
