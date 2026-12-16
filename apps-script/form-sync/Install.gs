/**
 * The managed triggers, on SPILL's Install.gs pattern: the installer reconciles only the
 * handlers this project owns (connectOnOpen / connectOnFormSubmit / scheduledSync) and
 * leaves every other project's triggers in the workbook untouched.
 *
 *   connectOnOpen        — the menu, each time the workbook opens.
 *   connectOnFormSubmit  — a form response lands: sync shortly after.
 *   scheduledSync        — every ten minutes, the standing run.
 */

var CONNECT_HANDLERS = Object.freeze(['connectOnOpen', 'connectOnFormSubmit', 'scheduledSync']);

function connectOnOpen() {
  onOpen();
}

function connectOnFormSubmit() {
  syncNow();
}

function connectTriggerList_() {
  var counts = {};
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    if (CONNECT_HANDLERS.indexOf(h) !== -1) counts[h] = (counts[h] || 0) + 1;
  });
  var list = Object.keys(counts).sort().map(function (h) { return h + ' ×' + counts[h]; });
  return list.length ? list : ['none'];
}

function installTriggers() {
  removeTriggers();
  var book = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.newTrigger('connectOnOpen').forSpreadsheet(book).onOpen().create();
  ScriptApp.newTrigger('connectOnFormSubmit').forSpreadsheet(book).onFormSubmit().create();
  ScriptApp.newTrigger('scheduledSync').timeBased().everyMinutes(CONNECT_SYNC.SYNC_EVERY_MINUTES).create();
  PropertiesService.getScriptProperties().setProperty(CONNECT_PROP.INSTALLED_AT, new Date().toISOString());
}

function removeTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (CONNECT_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
}
