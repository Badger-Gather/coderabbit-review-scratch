/**
 * Verification and recovery. Reports property NAMES only, never values.
 */

function verifyInstallation() {
  var lines = [];
  var problems = [];
  var props = PropertiesService.getScriptProperties();

  setupProperties_().forEach(function (p) {
    lines.push('Script Property ' + p.name + ': ' + (p.present ? 'set' : 'MISSING'));
    if (!p.present) problems.push(p.name + ' is not set');
  });

  var ping = null;
  try {
    ping = spillCall_('ping', {}, {attempts: 1});
    if (!ping.ok) {
      problems.push('backend ping refused: ' + (ping.code || ping.httpStatus));
    } else {
      lines.push('Backend reachable: contract ' + ping.version + ', server time ' + ping.serverTime);
      var scopes = ping.scopes || [];
      SPILL_SYNC.REQUIRED_SCOPES.forEach(function (s) { if (scopes.indexOf(s) === -1) problems.push('key is missing scope ' + s); });
      lines.push('Key scopes: ' + scopes.join(', '));
      var skew = Math.abs(Date.now() - new Date(ping.serverTime).getTime()) / 1000;
      if (skew > 120) problems.push('clock differs from the backend by ' + Math.round(skew) + ' s (signatures allow 300 s)');
    }
  } catch (err) {
    problems.push('backend: ' + spillSafeError_(err));
  }

  var inv = triggerInventory();
  lines.push('Managed triggers: ' + (inv.expected.length - inv.missing.length) + ' of ' + inv.expected.length + ' present' +
    (inv.duplicates.length ? '; duplicates: ' + inv.duplicates.join(', ') : '') +
    (inv.unrelated.length ? '; unrelated triggers left alone: ' + inv.unrelated.join(', ') : ''));
  if (inv.missing.length) problems.push('missing triggers: ' + inv.missing.join(', ') + ' (run install())');
  if (inv.duplicates.length) problems.push('duplicate triggers (run install())');

  [['ADMIN', 'Administration'], ['CONFIDENTIAL', 'Confidential Operations'], ['MEMBERSHIP', 'Membership & Roster']].forEach(function (pair) {
    try {
      openWorkbook_(pair[0]);
      lines.push(pair[1] + ': readable (read only; Workbook Sync never writes to it)');
    } catch (err) {
      problems.push(pair[1] + ' is not accessible to this account: ' + spillSafeError_(err));
    }
  });

  // The backup: the one spreadsheet Workbook Sync writes.
  if (!backupId_()) {
    lines.push('Backup spreadsheet: not made yet (install() or the next sync makes it)');
  } else if (isOldWorkbook_(backupId_())) {
    problems.push(SPILL_PROP.BACKUP_ID + ' names an old workbook; clear it and run install()');
  } else {
    try {
      var backup = SpreadsheetApp.openById(backupId_());
      var tabs = Object.keys(SPILL_REPORT_TOPICS).map(function (t) { return SPILL_REPORT_TOPICS[t].tab + (backup.getSheetByName(SPILL_REPORT_TOPICS[t].tab) ? '' : ' (made on first sync)'); });
      lines.push('Backup spreadsheet "' + backup.getName() + '": ' + backup.getUrl() + '; report tabs: ' + tabs.join(', '));
    } catch (err) {
      problems.push('the backup spreadsheet in ' + SPILL_PROP.BACKUP_ID + ' is not accessible to this account: ' + spillSafeError_(err));
    }
  }

  // Uploads to Google Drive: optional, on once SPILL_DRIVE_FOLDER_ID is set.
  var driveFolder = props.getProperty(SPILL_PROP.DRIVE_FOLDER_ID);
  if (!driveFolder) {
    lines.push('Uploads to Google Drive: off (set ' + SPILL_PROP.DRIVE_FOLDER_ID + ' to the Badger Supports folder\'s ID to turn it on)');
  } else {
    try {
      lines.push('Uploads to Google Drive: on, folder "' + DriveApp.getFolderById(driveFolder).getName() + '"');
    } catch (err) {
      problems.push('the Drive folder in ' + SPILL_PROP.DRIVE_FOLDER_ID + ' is not accessible to this account: ' + spillSafeError_(err));
    }
    if (ping && ping.ok && (ping.scopes || []).indexOf('ops:files') === -1) problems.push('uploads to Drive need the key scope ops:files');
    lines.push('Last Drive copy: ' + (props.getProperty(SPILL_PROP.LAST_DRIVE) || 'never'));
  }

  lines.push('Last pull: ' + (props.getProperty(SPILL_PROP.LAST_PULL_AT) || 'never'));
  lines.push('Last acknowledged: ' + (props.getProperty(SPILL_PROP.LAST_ACK_AT) || 'never'));
  lines.push('Last sync: ' + (props.getProperty(SPILL_PROP.LAST_SYNC_STATUS) || 'never'));
  if (props.getProperty(SPILL_PROP.LAST_SYNC_ERROR)) lines.push('Last error: ' + props.getProperty(SPILL_PROP.LAST_SYNC_ERROR));
  var pending = readPendingEvents_();
  if (pending.length) lines.push('Training check-in events waiting to be resent: ' + pending.length);
  var droppedEvents = readDroppedPendingEvents_();
  var droppedTotal = Math.max(Number(props.getProperty(SPILL_PROP.PENDING_DROPPED_COUNT)) || 0, droppedEvents.length);
  if (droppedTotal) {
    var recent = droppedEvents.slice(-10).map(function (d) { return d.email; }).filter(function (x) { return x; });
    lines.push('Training check-in events dropped from the full waiting queue: ' + droppedTotal + (recent.length ? ' (most recent: ' + recent.join(', ') + ')' : ''));
    problems.push(droppedTotal + ' training check-in event(s) never reached SPILL because the waiting queue was full. Re-tick those rows in Membership & Roster › Training Check-In' + (recent.length ? ' — most recent: ' + recent.join(', ') : '') + '.');
  }
  lines.push('Installed version: ' + (props.getProperty(SPILL_PROP.VERSION) || 'not installed') + ' (source ' + SPILL_SYNC.VERSION + ')');

  var text = (problems.length ? 'PROBLEMS:\n- ' + problems.join('\n- ') + '\n\n' : 'No problems found.\n\n') + lines.join('\n');
  Logger.log(text);
  return {ok: problems.length === 0, problems: problems, lines: lines, text: text};
}

/**
 * Stuck or confused reports: forget the cursor (the next sync pulls everything again) and, unless
 * told not to, rebuild every report tab from the backend's snapshot.
 */
function recoverSync(skipRebuild) {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty(SPILL_PROP.CURSOR);
  props.deleteProperty(SPILL_PROP.CURSORS);   // the per-topic floors (13.7.0) reset with the shared one
  props.setProperty(SPILL_PROP.LAST_SYNC_STATUS, 'Cursor reset by recoverSync ' + new Date().toISOString());
  var rebuilt = [];
  if (skipRebuild !== true) {
    Object.keys(SPILL_REPORT_TOPICS).forEach(function (topic) {
      try { rebuilt.push(rebuildFromSnapshot(topic)); }
      catch (err) { rebuilt.push({topic: topic, error: spillSafeError_(err)}); }
    });
  }
  Logger.log('recoverSync: ' + JSON.stringify(rebuilt));
  return {cursorReset: true, rebuilt: rebuilt};
}

/**
 * Configuration helper: prints the audience ("aud") of the identity token this project mints, which
 * the backend needs in APPS_SCRIPT_OAUTH_CLIENT_IDS to accept workbook commands. The token itself is
 * never printed. Run it from the editor as the organisation account that owns the project: the audience is
 * the project's, the same for every user, so no coordinator needs the editor (it holds SPILL_KEY_SECRET).
 */
function showIdentityTokenAudience() {
  var token = '';
  try { token = ScriptApp.getIdentityToken(); } catch (err) { throw new Error('No identity token: the manifest needs the openid and userinfo.email scopes. ' + spillSafeError_(err)); }
  var part = String(token || '').split('.')[1] || '';
  var json = Utilities.newBlob(Utilities.base64DecodeWebSafe(part + '==='.slice((part.length + 3) % 4))).getDataAsString();
  var payload = JSON.parse(json);
  var text = 'Identity token audience (put this in APPS_SCRIPT_OAUTH_CLIENT_IDS): ' + payload.aud + '\nIssued for: ' + (payload.email || '(no email claim)');
  Logger.log(text);
  return {aud: payload.aud, email: payload.email || ''};
}
