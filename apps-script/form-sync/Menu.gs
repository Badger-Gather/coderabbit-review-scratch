/**
 * The workbook's own door: a "Form Sync" menu in the EXEC: Administration workbook.
 * "Sync now" is the manual run — the same syncNow() the triggers call. "Sync status"
 * shows the last run's outcome, which is also written to the Form Sync Status tab.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Form Sync')
    .addItem('Sync now', 'menuSyncNow')
    .addItem('Sync status', 'menuSyncStatus')
    .addSeparator()
    .addItem('Install automatic sync', 'menuInstall')
    .addItem('Remove automatic sync', 'menuRemove')
    .addToUi();
}

function menuSyncNow() {
  var ui = SpreadsheetApp.getUi();
  try {
    var summary = syncNow();
    if (summary && summary.skipped) {
      ui.alert('Form Sync', 'A sync is already running.', ui.ButtonSet.OK);
      return;
    }
    ui.alert('Form Sync',
      'Done. ' + summary.pushed + ' new, ' + summary.already + ' already there, ' + summary.refused + ' refused.',
      ui.ButtonSet.OK);
  } catch (err) {
    ui.alert('Form Sync', connectSafeError_(err), ui.ButtonSet.OK);
  }
}

function menuSyncStatus() {
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getScriptProperties();
  var lines = [
    props.getProperty(CONNECT_PROP.LAST_SYNC_STATUS) || 'No sync has run yet.',
  ];
  var error = props.getProperty(CONNECT_PROP.LAST_SYNC_ERROR);
  if (error) lines.push('Last error: ' + error);
  setupProperties_().forEach(function (p) {
    lines.push(p.name + ': ' + (p.present ? 'set' : 'NOT SET'));
  });
  lines.push('Triggers: ' + connectTriggerList_().join(', '));
  ui.alert('Form Sync', lines.join('\n'), ui.ButtonSet.OK);
}

function menuInstall() {
  var ui = SpreadsheetApp.getUi();
  installTriggers();
  ui.alert('Form Sync', 'Automatic sync is on: on form submit, and every ' + CONNECT_SYNC.SYNC_EVERY_MINUTES + ' minutes.', ui.ButtonSet.OK);
}

function menuRemove() {
  var ui = SpreadsheetApp.getUi();
  removeTriggers();
  ui.alert('Form Sync', 'Automatic sync is off. "Sync now" still works.', ui.ButtonSet.OK);
}
