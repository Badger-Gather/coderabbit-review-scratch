/**
 * Installation, upgrade, inventory and verification for Identity Sync. Safe to repeat; triggers
 * whose handler is not ours are never touched. Nothing runs until SPILL_IDENTITY_SYNC_ENABLED is "true".
 */

var SPILL_ID_HANDLERS = ['syncIdentity'];

function expectedTriggerSpecs_() {
  return [{handler: 'syncIdentity', everyMinutes: SPILL_ID.SYNC_EVERY_MINUTES}];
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
  var seen = {};
  var removed = 0;
  var created = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    if (SPILL_ID_HANDLERS.indexOf(h) === -1) return;
    if (seen[h]) { ScriptApp.deleteTrigger(t); removed += 1; return; }
    seen[h] = true;
  });
  expectedTriggerSpecs_().forEach(function (spec) {
    if (seen[spec.handler]) return;
    ScriptApp.newTrigger(spec.handler).timeBased().everyMinutes(spec.everyMinutes).create();
    seen[spec.handler] = true;
    created += 1;
  });
  return {created: created, removed: removed, expected: expectedTriggerSpecs_().length};
}

function install() {
  var result = withScriptLock_(ensureManagedTriggers_);
  PropertiesService.getScriptProperties().setProperty(SPILL_ID_PROP.VERSION, SPILL_ID.VERSION);
  Logger.log('Badger SPILL Identity Sync ' + SPILL_ID.VERSION + ' installed: ' + JSON.stringify(result));
  return result;
}

function upgrade() {
  var result = withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_ID_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) { ScriptApp.deleteTrigger(t); removed += 1; }
    });
    expectedTriggerSpecs_().forEach(function (spec) { ScriptApp.newTrigger(spec.handler).timeBased().everyMinutes(spec.everyMinutes).create(); });
    return {removed: removed, created: expectedTriggerSpecs_().length};
  });
  PropertiesService.getScriptProperties().setProperty(SPILL_ID_PROP.VERSION, SPILL_ID.VERSION);
  return result;
}

function uninstallManagedTriggers() {
  return withScriptLock_(function () {
    var removed = 0;
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (SPILL_ID_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) { ScriptApp.deleteTrigger(t); removed += 1; }
    });
    return {removed: removed};
  });
}

function triggerInventory() {
  var actual = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  var count = actual.filter(function (h) { return h === 'syncIdentity'; }).length;
  return {expected: ['syncIdentity'], actual: actual, missing: count ? [] : ['syncIdentity'], duplicates: count > 1 ? ['syncIdentity'] : [],
    unrelated: actual.filter(function (h) { return SPILL_ID_HANDLERS.indexOf(h) === -1; })};
}

/** Read-only check: properties (names only), backend scope, workbook access, triggers, last sync. */
function verifyIdentitySync() {
  var lines = [];
  var problems = [];
  var props = PropertiesService.getScriptProperties();
  ['SPILL_API_BASE', 'SPILL_KEY_ID', 'SPILL_KEY_SECRET', SPILL_ID_PROP.WORKBOOK].forEach(function (name) {
    var present = !!props.getProperty(name);
    lines.push('Script Property ' + name + ': ' + (present ? 'set' : 'MISSING'));
    if (!present) problems.push(name + ' is not set');
  });
  lines.push('SPILL_IDENTITY_SYNC_ENABLED: ' + (identitySyncEnabled_() ? 'true' : 'not "true" — nothing syncs'));
  try {
    var ping = spillCall_('ping', {}, {attempts: 1});
    if (!ping.ok) problems.push('backend ping refused: ' + (ping.code || ping.httpStatus));
    else {
      lines.push('Backend reachable: contract ' + ping.version + '; key scopes ' + (ping.scopes || []).join(', '));
      if ((ping.scopes || []).indexOf(SPILL_ID.REQUIRED_SCOPE) === -1) problems.push('key is missing scope ' + SPILL_ID.REQUIRED_SCOPE);
      if ((ping.scopes || []).some(function (s) { return s !== SPILL_ID.REQUIRED_SCOPE; })) problems.push('this key carries scopes beyond identity:sync — use a dedicated key');
    }
  } catch (err) { problems.push('backend: ' + spillSafeError_(err)); }
  if (props.getProperty(SPILL_ID_PROP.WORKBOOK)) {
    try {
      var ss = SpreadsheetApp.openById(props.getProperty(SPILL_ID_PROP.WORKBOOK));
      lines.push('Identity workbook: accessible; tabs ' + ss.getSheets().map(function (s) { return s.getName(); }).join(', '));
      lines.push('Check by hand: File › Share shows only the owner and confirmed Response Coordinators.');
    } catch (err) { problems.push('identity workbook not accessible: ' + spillSafeError_(err)); }
  }
  var inv = triggerInventory();
  if (inv.missing.length) problems.push('syncIdentity trigger missing (run install())');
  if (inv.duplicates.length) problems.push('duplicate syncIdentity triggers (run install())');
  lines.push('Last sync: ' + (props.getProperty(SPILL_ID_PROP.LAST_SYNC) || 'never'));
  if (props.getProperty(SPILL_ID_PROP.LAST_ERROR)) lines.push('Last error: ' + props.getProperty(SPILL_ID_PROP.LAST_ERROR));
  var text = (problems.length ? 'PROBLEMS:\n- ' + problems.join('\n- ') + '\n\n' : 'No problems found.\n\n') + lines.join('\n');
  Logger.log(text);
  return {ok: problems.length === 0, problems: problems, lines: lines, text: text};
}
