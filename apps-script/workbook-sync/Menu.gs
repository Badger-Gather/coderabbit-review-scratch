/**
 * Menus and edit handling for the three workbooks and the backup. Nothing here writes to an old
 * workbook: an edit there is read (a training check-in becomes evidence) or answered with a note.
 *
 * The Confidential Operations menu no longer offers "Create or repair selected SPILL", "Refresh
 * matches", overrides or "Final Sent": those were the old independent case engine. An edit to one
 * of the old case columns now only explains where the work happens; nothing is reverted, deleted or
 * recalculated.
 */

function spillOnOpen(e) {
  var ss = e && e.source ? e.source : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  var ui;
  try { ui = SpreadsheetApp.getUi(); } catch (ignored) { return; }
  var menu = ui.createMenu('Badger SPILL');
  switch (ss.getId()) {
    case SPILL_SYNC.CONFIDENTIAL_ID:
      menu.addItem('Sync reports now', 'menuSyncNow')
        .addItem('Open the backup', 'menuOpenBackup')
        .addSeparator()
        .addItem('Health check', 'menuHealthCheck')
        .addItem('Open SPILL portal', 'menuOpenPortal');
      break;
    case SPILL_SYNC.ADMIN_ID:
      menu.addItem('Send practice SPILL…', 'showPracticeDialog')
        .addItem('Approve activation…', 'showActivationDialog')
        .addSeparator()
        .addItem('Sync now', 'menuSyncNow')
        .addItem('Open the backup', 'menuOpenBackup')
        .addItem('Health check', 'menuHealthCheck');
      break;
    case SPILL_SYNC.MEMBERSHIP_ID:
      menu.addItem('Sync now', 'menuSyncNow')
        .addItem('Open the backup', 'menuOpenBackup');
      break;
    default:
      if (!backupId_() || ss.getId() !== backupId_()) return;
      menu.addItem('Sync now', 'menuSyncNow')
        .addItem('Rebuild every tab from SPILL', 'menuRebuildBackup')
        .addSeparator()
        .addItem('Health check', 'menuHealthCheck')
        .addItem('Open SPILL portal', 'menuOpenPortal');
  }
  menu.addToUi();
}

function spillToast_(ss, message) {
  try { ss.toast(message, 'Badger SPILL', 8); } catch (ignored) {}
}

function spillOnEdit(e) {
  if (!e || !e.range || !e.source) return;
  var ss = e.source;
  var sheet = e.range.getSheet();
  var name = sheet.getName();
  var row = e.range.getRow();
  var id = ss.getId();
  try {
    if (/\(Portal\)$/.test(name)) {
      spillToast_(ss, 'This tab is managed by Badger SPILL; edits are overwritten on the next sync.');
      return;
    }
    if (id === SPILL_SYNC.CONFIDENTIAL_ID && (name === SPILL_SYNC.OPERATIONS_SHEET || name === SPILL_SYNC.ASSIGNMENT_TRACKING_SHEET) && row >= SPILL_SYNC.ADMIN_DATA_ROW) {
      spillToast_(ss, 'Case work happens in the SPILL portal; this sheet is a report.');
      return;
    }
    if (id === SPILL_SYNC.MEMBERSHIP_ID && name === SPILL_SYNC.TRAINING_SHEET && row + e.range.getNumRows() - 1 >= SPILL_SYNC.TRAINING_DATA_ROW) {
      handleTrainingCheckInEdit_(e);
      return;
    }
    if (id === SPILL_SYNC.ADMIN_ID && name === SPILL_SYNC.ONBOARDING_SHEET && row >= SPILL_SYNC.ADMIN_DATA_ROW) {
      handleOnboardingEdit_(e);
    }
  } catch (err) {
    console.error('Badger SPILL edit handler: ' + spillSafeError_(err));
    spillToast_(ss, 'Badger SPILL could not record that edit: ' + spillSafeError_(err));
  }
}

/* Administration › Onboarding. Activation and practice are no longer recorded by ticking a cell:
 * activation is Membership's decision in the portal, and practice status comes from the backend's
 * record of what was actually sent, answered and approved. The person is told where to go; their tick
 * is left as they made it (the old workbooks are never written) and means nothing to SPILL. */
function handleOnboardingEdit_(e) {
  if (e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1) return;
  var sheet = e.range.getSheet();
  var header = String(sheet.getRange(SPILL_SYNC.ADMIN_HEADER_ROW, e.range.getColumn()).getDisplayValue() || '').trim();
  var ticked = /^(true|t|yes)$/i.test(String(e.value === undefined ? e.range.getValue() : e.value));
  if (['Activate Now', 'Activate Requested?'].indexOf(header) !== -1 && ticked) {
    spillToast_(e.source, 'Activation is approved in the SPILL portal (Badger SPILL › Approve activation…). This tick does nothing.');
    return;
  }
  if (['Practice Sent?', 'Practice Complete?'].indexOf(header) !== -1) {
    spillToast_(e.source, 'Practice status now comes from the SPILL portal (the backup\'s "Practice (Portal)" tab). Use Badger SPILL › Send practice SPILL… to send one. This cell does nothing.');
  }
}

/* Membership & Roster › Training Check-In: a tick is attendance evidence, sent straight to the backend
 * (or queued for the next sync if it cannot be). It is timed by the row's "Checked In At" when someone
 * filled it in, otherwise by the moment of the tick. Nothing is written back to the sheet: the old
 * "Attendance Status" and "Checked In At" stamps are no longer made (the old workbooks are only read).
 * An edit may cover many cells at once — filling a column down, pasting a block, clearing a range:
 * every row the edit touches in the Check-In column sends its own event, ticked or unticked, so a bulk
 * un-check reaches SPILL exactly as a bulk check does (13.7.0; before, any edit wider than one cell
 * was silently ignored). */
function handleTrainingCheckInEdit_(e) {
  var sheet = e.range.getSheet();
  var lastCol = Math.max(sheet.getLastColumn(), 7);
  var headers = sheet.getRange(SPILL_SYNC.TRAINING_HEADER_ROW, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
  var col = function (h) { return headers.indexOf(h) + 1; };
  var checkCol = col('Check-In');
  if (!checkCol || !col('Wisc Email')) return;
  var firstCol = e.range.getColumn();
  if (checkCol < firstCol || checkCol >= firstCol + e.range.getNumColumns()) return;
  /* The edit may start above the data rows — a whole column selected and cleared begins at
   * row 1 — so the rows it can mean are the data rows it covers, no higher and no lower
   * than the sheet's own last row. */
  var firstRow = Math.max(e.range.getRow(), SPILL_SYNC.TRAINING_DATA_ROW);
  var lastRow = Math.min(e.range.getRow() + e.range.getNumRows() - 1, sheet.getLastRow());
  if (lastRow < firstRow) return;
  /* One block read of every column an event needs, however wide the edit was. */
  var wanted = [checkCol, col('Wisc Email'), col('Checked In At'), col('Attending Session')].filter(function (c) { return c > 0; });
  var from = Math.min.apply(null, wanted);
  var block = sheet.getRange(firstRow, from, lastRow - firstRow + 1, Math.max.apply(null, wanted) - from + 1).getValues();
  var atCol = col('Checked In At'), sessionCol = col('Attending Session');
  var events = [];
  for (var i = 0; i < block.length; i += 1) {
    var event = trainingCheckInEvent_(block[i][col('Wisc Email') - from], block[i][checkCol - from],
      atCol ? block[i][atCol - from] : null, sessionCol ? block[i][sessionCol - from] : '');
    if (event) events.push(event);
  }
  if (!events.length) return;
  /* The backend takes at most 500 events a call and answers ok for the ones it took, so a
   * wide edit is sent in the sync's usual batches; a batch that cannot be sent queues
   * itself and everything after it, never just the overflow. */
  for (var start = 0; start < events.length; start += SPILL_SYNC.READINESS_BATCH) {
    var chunk = events.slice(start, start + SPILL_SYNC.READINESS_BATCH);
    try {
      var res = spillCall_('readiness.events', {events: chunk}, {attempts: 1});
      if (!res.ok) { queuePendingEvents_(events.slice(start)); return; }
    } catch (err) {
      queuePendingEvents_(events.slice(start));
      return;
    }
  }
}

/* One row's check-in event, or null when the row names nobody. `tick` is the Check-In cell's
 * value after the edit; `at` is the row's "Checked In At" value, a Date when someone filled
 * it in. */
function trainingCheckInEvent_(emailValue, tick, at, session) {
  var email = String(emailValue || '').trim().toLowerCase();
  if (!email) return null;
  var checked = /^(true|t|yes)$/i.test(String(tick));
  if (checked) {
    var when = at instanceof Date && !isNaN(at) ? at : new Date();
    return {sourceEventId: 'membership:checkin:' + email + ':' + when.toISOString(), kind: 'training_attendance', email: email,
      occurredAt: when.toISOString(), value: true, detail: {session: String(session || '')}};
  }
  // The moment of this edit IS when the check-in was removed.
  var now = new Date();
  return {sourceEventId: 'membership:checkin:' + email + ':unchecked:' + now.toISOString(), kind: 'training_attendance', email: email,
    occurredAt: now.toISOString(), value: false, detail: {session: String(session || '')}};
}

/* ---------- menu actions ---------- */

function spillAlert_(title, text) {
  try { SpreadsheetApp.getUi().alert(title, text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (ignored) { Logger.log(title + '\n' + text); }
}

function menuSyncNow() {
  var result = scheduledSync();
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (ignored) {}
  if (ss) spillToast_(ss, result && result.errors && result.errors.length ? 'Sync finished with problems: ' + result.errors[0] : 'Sync complete.');
  return result;
}

/* Every report tab of the backup, from SPILL's full current state. */
function menuRebuildBackup() {
  var done = Object.keys(SPILL_REPORT_TOPICS).map(function (topic) {
    var r = rebuildFromSnapshot(topic);
    return SPILL_REPORT_TOPICS[topic].tab + ': ' + r.rows + ' row(s)';
  });
  spillAlert_('Backup rebuilt', done.join('\n'));
}

function menuOpenBackup() {
  var url = openBackup_().getUrl();
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial,sans-serif">Open the <a href="' + url + '" target="_blank" rel="noopener">Badger SPILL backup</a>. SPILL\'s reports are kept there now; the "(Portal)" tabs in this workbook are no longer updated.</p>')
    .setWidth(380).setHeight(110);
  SpreadsheetApp.getUi().showModalDialog(html, 'Badger SPILL backup');
}

function menuHealthCheck() {
  var report = verifyInstallation();
  spillAlert_(report.ok ? 'Badger SPILL: healthy' : 'Badger SPILL: needs attention', report.text);
}

function menuOpenPortal() {
  var url = portalUrl_('');
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial,sans-serif">Open the <a href="' + url + '" target="_blank" rel="noopener">SPILL portal</a>. Sign in with your Badger Supports Connect account.</p>')
    .setWidth(360).setHeight(90);
  SpreadsheetApp.getUi().showModalDialog(html, 'SPILL portal');
}

function spillOnFormSubmit(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    pushReadinessEvents_({});
  } catch (err) {
    console.error('Badger SPILL form submit: ' + spillSafeError_(err));
  } finally {
    lock.releaseLock();
  }
}
