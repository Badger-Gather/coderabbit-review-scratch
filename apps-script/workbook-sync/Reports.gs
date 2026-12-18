/**
 * Report tabs, in the backup spreadsheet (Config.gs › openBackup_). The backend is the source; these
 * tabs are a synchronized view of it.
 *
 *   sync.pull  → latest state of every record changed after the stored cursor (compacted)
 *   upsert     → by the topic's key column; values only, never formulas; a removed record is
 *                marked "Removed", never deleted
 *   sync.ack   → tells the backend how far this workbook has applied (shown on Operations › Health)
 *
 * Only the backup's "(Portal)" tabs and its "Sync status" tab are written. The old workbooks are never
 * written: their own old "(Portal)" tabs stay as they were the day this version was installed.
 */

/** Manual only (Nicholas, 6 December 2026): run by "Sync Now" from the menus (Menu.gs › menuSyncNow); no time-based trigger calls it. */
function scheduledSync() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    Logger.log('Badger SPILL: another sync is running; skipped.');
    return {skipped: 'locked', errors: []};
  }
  var summary = {readiness: null, reports: null, drive: null, errors: []};
  try {
    try { summary.readiness = pushReadinessEvents_({}); } catch (err) { summary.errors.push('readiness: ' + spillSafeError_(err)); }
    try { summary.reports = pullReports_(); } catch (err) { summary.errors.push('reports: ' + spillSafeError_(err)); }
    try { summary.drive = pushFilesToDrive_(); } catch (err) { summary.errors.push('drive: ' + spillSafeError_(err)); }
    try { spillHeartbeat_(SPILL_SYNC.PROJECT, SPILL_SYNC.VERSION, spillTriggerCounts_()); } catch (err) { summary.errors.push('heartbeat: ' + spillSafeError_(err)); }
    var ok = summary.errors.length === 0;
    var props = PropertiesService.getScriptProperties();
    props.setProperty(SPILL_PROP.LAST_SYNC_STATUS, (ok ? 'OK ' : 'ERROR ') + new Date().toISOString());
    if (ok) props.deleteProperty(SPILL_PROP.LAST_SYNC_ERROR);
    else props.setProperty(SPILL_PROP.LAST_SYNC_ERROR, summary.errors.join(' | ').slice(0, 900));
    writeBackupStatus_(ok ? 'COMPLETE — reports synchronized with the SPILL portal.' : 'SYNC ERROR — ' + summary.errors[0], ok);
    return summary;
  } finally {
    lock.releaseLock();
  }
}

function pullReports_() {
  openBackup_();   // no backup to write to (or one that names an old workbook): pull nothing, so the cursor stays
  var props = PropertiesService.getScriptProperties();
  var topics = Object.keys(SPILL_REPORT_TOPICS);
  /* One floor per topic (13.7.0). A topic whose rows fail to apply keeps its floor and sits
   * out the rest of this run, so the next sync pulls those rows again; the topics that
   * applied move on. The single SPILL_SYNC_CURSOR property stays as the floor every topic
   * shares — the lowest of them — which is what older tooling reads. */
  var cursors = readSyncCursors_(props, topics);
  var failed = {};
  var allErrors = [];
  var applied = 0;
  for (var page = 0; page < SPILL_SYNC.MAX_PAGES; page += 1) {
    var active = topics.filter(function (t) { return !failed[t]; });
    if (!active.length) break;
    var res = spillCall_('sync.pull', {cursor: sharedCursor_(cursors, active), cursors: topicCursorStrings_(cursors, active), topics: active, limit: SPILL_SYNC.PULL_PAGE});
    if (!res.ok) throw new Error('sync.pull refused (' + (res.code || res.httpStatus) + ')');
    props.setProperty(SPILL_PROP.LAST_PULL_AT, new Date().toISOString());
    var byTopic = {};
    (res.changes || []).forEach(function (ch) {
      if (!SPILL_REPORT_TOPICS[ch.topic]) return;
      (byTopic[ch.topic] = byTopic[ch.topic] || []).push(ch);
    });
    var pageApplied = 0;
    active.forEach(function (topic) {
      var changes = byTopic[topic] || [];
      if (!changes.length) return;
      try {
        pageApplied += applyReportRows_(topic, changes);
        changes.forEach(function (ch) { if (Number(ch.seq) > cursors[topic]) cursors[topic] = Number(ch.seq); });
      } catch (err) {
        failed[topic] = true;
        allErrors.push({topic: topic, key: '*', message: spillSafeError_(err)});
      }
    });
    /* A drained pull (no `more`) served everything above every active topic's floor, so a
     * topic that applied — or had nothing waiting — takes the page's high-water mark. A
     * topic that failed never takes this step: its floor stays where the failure left it. */
    if (!res.more) {
      active.forEach(function (topic) {
        if (!failed[topic] && Number(res.cursor) > cursors[topic]) cursors[topic] = Number(res.cursor);
      });
    }
    applied += pageApplied;
    /* Every ack of the run carries the run's errors so far: the backend keeps the latest
     * ack's errors per topic, and a later page's ack must not clear an earlier failure. */
    var ack = spillCall_('sync.ack', {cursor: String(sharedFloor_(cursors, topics)), cursors: topicCursorStrings_(cursors, topics), topics: topics, appliedCount: pageApplied, errors: allErrors.slice(0, 20)});
    if (!ack.ok) throw new Error('sync.ack refused (' + (ack.code || ack.httpStatus) + ')');
    storeSyncCursors_(props, cursors, topics);
    props.setProperty(SPILL_PROP.LAST_ACK_AT, new Date().toISOString());
    if (!res.more) break;
  }
  return {applied: applied, errors: allErrors.length, cursor: String(sharedFloor_(cursors, topics))};
}

/* The stored per-topic floors. A topic with none yet starts from the shared cursor, so an
 * installation made before 13.7.0 carries on from exactly where it was. */
function readSyncCursors_(props, topics) {
  var shared = Number(props.getProperty(SPILL_PROP.CURSOR)) || 0;
  var stored = {};
  try { stored = JSON.parse(props.getProperty(SPILL_PROP.CURSORS) || '{}') || {}; } catch (err) { stored = {}; }
  var out = {};
  topics.forEach(function (t) {
    var v = Number(stored[t]);
    out[t] = isFinite(v) && v > 0 ? v : shared;
  });
  return out;
}

function storeSyncCursors_(props, cursors, topics) {
  var out = {};
  topics.forEach(function (t) { out[t] = cursors[t]; });
  props.setProperty(SPILL_PROP.CURSORS, JSON.stringify(out));
  props.setProperty(SPILL_PROP.CURSOR, String(sharedFloor_(cursors, topics)));
}

/* The lowest floor among `list` — the point every one of those topics has applied up to. */
function sharedFloor_(cursors, list) {
  var min = null;
  list.forEach(function (t) { if (min === null || cursors[t] < min) min = cursors[t]; });
  return min === null ? 0 : min;
}

/* The pull's shared cursor field: null when every active topic starts from the beginning,
 * as a first-ever pull has always sent. */
function sharedCursor_(cursors, list) {
  var min = sharedFloor_(cursors, list);
  return min > 0 ? String(min) : null;
}

function topicCursorStrings_(cursors, list) {
  var out = {};
  list.forEach(function (t) { out[t] = String(cursors[t]); });
  return out;
}

/* ---------- one report tab ---------- */

function reportSheet_(spec) {
  var ss = openBackup_();
  var sheet = ss.getSheetByName(spec.tab);
  if (!sheet) sheet = ss.insertSheet(spec.tab);
  if (sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, spec.columns.length).setValues([spec.columns.slice()]);
    try { sheet.setFrozenRows(1); } catch (ignored) {}
  }
  return sheet;
}

function protectReportSheet_(sheet) {
  var existing = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).some(function (p) {
    return p.getDescription() === SPILL_SYNC.PROTECTION_NOTE;
  });
  if (existing) return;
  var protection = sheet.protect();
  protection.setDescription(SPILL_SYNC.PROTECTION_NOTE);
  protection.setWarningOnly(true);
}

function readReportTable_(sheet, spec) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var headers = spec.columns.slice();
  var rows = [];
  if (lastRow >= 1 && lastCol >= 1) {
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var head = values[0].map(function (h) { return String(h || '').trim(); });
    while (head.length && !head[head.length - 1]) head.pop();
    if (head.length) headers = head;
    rows = values.slice(1).map(function (r) { return r.slice(0, headers.length); });
  }
  spec.columns.forEach(function (c) { if (headers.indexOf(c) === -1) headers.push(c); });
  return {headers: headers, rows: rows};
}

/* ISO instants from the backend become real dates so the sheet shows local times. Text that Sheets would
 * read as a formula (a name typed as =HYPERLINK(...), say) gets a leading apostrophe, so it stays the words typed. */
function toCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value)) return new Date(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) return "'" + value;
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

function applyReportRows_(topic, changes) {
  var spec = SPILL_REPORT_TOPICS[topic];
  var sheet = reportSheet_(spec);
  var table = readReportTable_(sheet, spec);
  var headers = table.headers;
  var keyIdx = headers.indexOf(spec.key);
  var matchIdx = spec.match ? headers.indexOf(spec.match) : -1;
  var index = {};
  var matchIndex = {};
  table.rows.forEach(function (r, i) {
    var k = String(r[keyIdx] === undefined ? '' : r[keyIdx]).trim();
    if (k) index[k] = i;
    if (matchIdx >= 0) {
      var m = String(r[matchIdx] || '').trim().toLowerCase();
      if (m) matchIndex[m] = i;
    }
  });
  var applied = 0;
  changes.forEach(function (ch) {
    var key = String(ch.key === null || ch.key === undefined ? '' : ch.key).trim();
    if (!key) return;
    if (ch.deleted || !ch.row) {
      if (index[key] === undefined) return;
      var statusIdx = headers.indexOf('Status');
      if (statusIdx === -1) { headers.push('Status'); statusIdx = headers.length - 1; }
      var removed = table.rows[index[key]];
      while (removed.length < headers.length) removed.push('');
      removed[statusIdx] = 'Removed';
      applied += 1;
      return;
    }
    Object.keys(ch.row).forEach(function (col) { if (headers.indexOf(col) === -1) headers.push(col); });
    var values = headers.map(function (h) { return toCell_(ch.row[h]); });
    var at = index[key];
    if (at === undefined && matchIdx >= 0) {
      var m = String(ch.row[spec.match] || '').trim().toLowerCase();
      if (m && matchIndex[m] !== undefined) at = matchIndex[m];
    }
    if (at === undefined) {
      table.rows.push(values);
      at = table.rows.length - 1;
    } else {
      table.rows[at] = values;
    }
    index[key] = at;
    if (matchIdx >= 0) {
      var mk = String(ch.row[spec.match] || '').trim().toLowerCase();
      if (mk) matchIndex[mk] = at;
    }
    applied += 1;
  });
  writeReportTable_(sheet, table);
  protectReportSheet_(sheet);
  return applied;
}

function writeReportTable_(sheet, table) {
  var width = table.headers.length;
  sheet.getRange(1, 1, 1, width).setValues([table.headers.slice()]);
  if (!table.rows.length) return;
  var rows = table.rows.map(function (r) {
    var out = r.slice(0, width);
    while (out.length < width) out.push('');
    return out;
  });
  sheet.getRange(2, 1, rows.length, width).setValues(rows);
}

/** Replace one report tab's rows with the backend's full current state. */
function rebuildFromSnapshot(topic) {
  var spec = SPILL_REPORT_TOPICS[topic];
  if (!spec) throw new Error('Unknown report topic ' + topic);
  var all = [];
  var offset = 0;
  for (var guard = 0; guard < 100; guard += 1) {
    var res = spillCall_('sync.snapshot', {topic: topic, offset: offset, limit: 1000});
    if (!res.ok) throw new Error('sync.snapshot refused (' + (res.code || res.httpStatus) + ')');
    all = all.concat(res.rows || []);
    if (res.nextOffset === null || res.nextOffset === undefined) break;
    offset = res.nextOffset;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = reportSheet_(spec);
    var headers = spec.columns.slice();
    all.forEach(function (row) { Object.keys(row).forEach(function (c) { if (headers.indexOf(c) === -1) headers.push(c); }); });
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow > 0 && lastCol > 0) sheet.getRange(1, 1, lastRow, lastCol).clearContent();
    writeReportTable_(sheet, {headers: headers, rows: all.map(function (row) { return headers.map(function (h) { return toCell_(row[h]); }); })});
    protectReportSheet_(sheet);
  } finally {
    lock.releaseLock();
  }
  return {topic: topic, rows: all.length};
}

/* The backup's "Sync status" tab: when the last good sync finished, and how the last one went. (The old
 * workbooks' Home cells are no longer written.) A new spreadsheet starts with one empty "Sheet1"; it
 * becomes this tab, so the backup has no blank tab. */
function writeBackupStatus_(message, successfulSync) {
  try {
    var ss = openBackup_();
    var sheet = ss.getSheetByName(SPILL_SYNC.BACKUP_STATUS_SHEET);
    if (!sheet) {
      var blank = ss.getSheets().filter(function (sh) { return sh.getName() === 'Sheet1' && sh.getLastRow() === 0; })[0];
      sheet = blank ? blank.setName(SPILL_SYNC.BACKUP_STATUS_SHEET) : ss.insertSheet(SPILL_SYNC.BACKUP_STATUS_SHEET, 0);
      sheet.getRange(1, 1, 4, 1).setValues([['Last successful sync'], ['Last sync'], ['Workbook Sync version'], ['About']]);
      sheet.getRange(4, 2).setValue('A backup of Badger SPILL, written by Workbook Sync. Edits are overwritten. The old workbooks are not changed.');
    }
    if (successfulSync) sheet.getRange(1, 2).setValue(new Date());
    sheet.getRange(2, 2).setValue(String(message || '').slice(0, 300));
    sheet.getRange(3, 2).setValue(SPILL_SYNC.VERSION);
  } catch (ignored) {}
}
