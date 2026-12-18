/**
 * Installation, upgrade and trigger inventory. Safe to run again at any time.
 *
 * Only this project's own handlers are managed. A trigger whose handler is not listed in
 * SPILL_MANAGED_HANDLERS is never touched, so other automation in the same project survives.
 */

var SPILL_MANAGED_HANDLERS = ['spillOnOpen', 'spillOnEdit', 'spillOnFormSubmit', 'scheduledSync'];

/* Eight managed triggers: open + edit on each old workbook, form submit on Administration, and open on the
 * backup (its menu). There is NO time-based trigger: Workbook Sync is manual-only (Nicholas,
 * 6 December 2026) — a sync runs only when someone presses Sync Now in the Badger SPILL menu
 * (Menu.gs › menuSyncNow, which calls scheduledSync by hand). Because scheduledSync stays in
 * SPILL_MANAGED_HANDLERS, an install or upgrade removes any clock trigger an older version
 * created. The old workbooks' triggers only read: an edit there is
 * evidence or a note, never a write. */
function expectedTriggerSpecs_() {
  var specs = [];
  [SPILL_SYNC.ADMIN_ID, SPILL_SYNC.CONFIDENTIAL_ID, SPILL_SYNC.MEMBERSHIP_ID].forEach(function (id) {
    specs.push({handler: 'spillOnOpen', kind: 'open', sourceId: id});
    specs.push({handler: 'spillOnEdit', kind: 'edit', sourceId: id});
  });
  specs.push({handler: 'spillOnFormSubmit', kind: 'formSubmit', sourceId: SPILL_SYNC.ADMIN_ID});
  if (backupId_() && !isOldWorkbook_(backupId_())) specs.push({handler: 'spillOnOpen', kind: 'open', sourceId: backupId_()});
  return specs;
}

function triggerSpecKey_(spec) {
  return spec.handler + '|' + (spec.sourceId || '');
}

function triggerKey_(trigger) {
  var source = '';
  try { source = trigger.getTriggerSourceId() || ''; } catch (ignored) {}
  return trigger.getHandlerFunction() + '|' + source;
}

function createManagedTrigger_(spec) {
  if (spec.kind === 'clock') {
    ScriptApp.newTrigger(spec.handler).timeBased().everyMinutes(spec.everyMinutes).create();
    return;
  }
  var builder = ScriptApp.newTrigger(spec.handler).forSpreadsheet(spec.sourceId);
  if (spec.kind === 'open') builder.onOpen().create();
  else if (spec.kind === 'edit') builder.onEdit().create();
  else if (spec.kind === 'formSubmit') builder.onFormSubmit().create();
  else throw new Error('Unsupported trigger kind ' + spec.kind);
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

/* Creates what is missing, removes duplicates and obsolete copies of OUR handlers only. */
function ensureManagedTriggers_() {
  var expected = expectedTriggerSpecs_();
  var byKey = {};
  expected.forEach(function (s) { byKey[triggerSpecKey_(s)] = s; });
  var seen = {};
  var removed = 0;
  var created = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (SPILL_MANAGED_HANDLERS.indexOf(t.getHandlerFunction()) === -1) return;
    var key = triggerKey_(t);
    if (!byKey[key] || seen[key]) {
      ScriptApp.deleteTrigger(t);
      removed += 1;
      return;
    }
    seen[key] = true;
  });
  expected.forEach(function (spec) {
    var key = triggerSpecKey_(spec);
    if (seen[key]) return;
    createManagedTrigger_(spec);
    seen[key] = true;
    created += 1;
  });
  return {created: created, removed: removed, expected: expected.length};
}

/** Run once from the editor, signed in as the organizational owner. Idempotent. Makes the backup
 * spreadsheet first (or opens the one in SPILL_BACKUP_ID), so its menu trigger is installed too. */
function install() {
  var backup = openBackup_();
  writeBackupStatus_('Installed — the first sync fills the report tabs.', false);
  var result = withScriptLock_(ensureManagedTriggers_);
  result.backup = backup.getUrl();
  var props = PropertiesService.getScriptProperties();
  props.setProperty(SPILL_PROP.VERSION, SPILL_SYNC.VERSION);
  if (!props.getProperty(SPILL_PROP.INSTALLED_AT)) props.setProperty(SPILL_PROP.INSTALLED_AT, new Date().toISOString());
  Logger.log('Badger SPILL Workbook Sync ' + SPILL_SYNC.VERSION + ' installed: ' + JSON.stringify(result));
  return result;
}

/** After pasting a new version: recreate this project's triggers so any changed schedule applies. */
function upgrade() {
  openBackup_();
  var result = withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_MANAGED_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) {
        ScriptApp.deleteTrigger(t);
        removed += 1;
      }
    });
    expectedTriggerSpecs_().forEach(createManagedTrigger_);
    return {removed: removed, created: expectedTriggerSpecs_().length};
  });
  PropertiesService.getScriptProperties().setProperty(SPILL_PROP.VERSION, SPILL_SYNC.VERSION);
  Logger.log('Badger SPILL Workbook Sync upgraded to ' + SPILL_SYNC.VERSION + ': ' + JSON.stringify(result));
  return result;
}

/** Removes only this project's managed triggers. Sheets, tabs and history are untouched. */
function uninstallManagedTriggers() {
  return withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_MANAGED_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) {
        ScriptApp.deleteTrigger(t);
        removed += 1;
      }
    });
    Logger.log('Removed ' + removed + ' managed trigger(s).');
    return {removed: removed};
  });
}

/** Expected versus actual triggers, by key. */
function triggerInventory() {
  var expected = expectedTriggerSpecs_().map(triggerSpecKey_);
  var actual = ScriptApp.getProjectTriggers().map(function (t) {
    var key = triggerKey_(t);
    return {handler: t.getHandlerFunction(), key: key, managed: SPILL_MANAGED_HANDLERS.indexOf(t.getHandlerFunction()) !== -1};
  });
  var counts = {};
  actual.forEach(function (a) { counts[a.key] = (counts[a.key] || 0) + 1; });
  return {
    expected: expected,
    actual: actual,
    missing: expected.filter(function (k) { return !counts[k]; }),
    duplicates: Object.keys(counts).filter(function (k) { return counts[k] > 1; }),
    unrelated: actual.filter(function (a) { return !a.managed; }).map(function (a) { return a.handler; }),
  };
}

/**
 * What retiring the v12.1.2 automation involves. The legacy triggers belong to the OLD Apps Script
 * project, so they cannot be removed from here — this list is the procedure.
 */
function legacyRetirementChecklist() {
  var lines = [
    'Retire the v12.1.2 automation (one engine per case — the SPILL portal):',
    '1. Open the OLD "SPILL Workflow Automation" project (v12.1.2) as the account that owns it.',
    '2. Run uninstallManagedTriggers() there. It removes only its own handleOpen, handleEdit, handleFormSubmit and scheduledSync triggers; no sheet, row or history is deleted.',
    '3. In that project, open Triggers (clock icon) and confirm none of those four handlers remain.',
    '4. Do not delete the old project: keep it for history and for reading its source.',
    '5. In THIS project run install(), then verifyInstallation().',
    '6. Optionally, protect the legacy case tabs yourself (Data › Protect sheets and ranges, warning only). Workbook Sync no longer changes the old workbooks, so it does not do this for you.',
    '7. From now on: new SPILLs arrive through the website; screening, matching, assignment status, review and the final send happen in the portal. The legacy columns "Spiller Wisc Email", "Refresh matches", "Apply Override", "Status" (Assignment Tracking) and "Final Sent?" no longer do anything.',
    '8. The old _DATA tabs remain as history. The live reports are the "(Portal)" tabs of the Badger SPILL Backup spreadsheet (Badger SPILL › Open the backup); the old workbooks\' own "(Portal)" tabs stopped updating at version 13.3.0.',
  ];
  Logger.log(lines.join('\n'));
  return lines;
}

/**
 * What the workbook side of the retirement involves, as a list. Since 13.3.0 this changes nothing: the
 * old workbooks are only read (the owner, 9 October 2026). `apply` is accepted and ignored, so an old
 * instruction to run retireLegacyAutomation(true) is harmless.
 */
function retireLegacyAutomation(apply) {
  var plan = [];
  var conf = openWorkbook_('CONFIDENTIAL');
  SPILL_SYNC.LEGACY_CASE_TABS.forEach(function (name) {
    plan.push('Confidential Operations › ' + name + ': ' + (conf.getSheetByName(name) ? 'history only; protect it by hand if you want a warning on edits.' : 'not present.'));
  });
  var result = {applied: false, plan: plan, checklist: legacyRetirementChecklist()};
  Logger.log('NOTHING CHANGED (the old workbooks are read only)\n' + plan.join('\n'));
  return result;
}
