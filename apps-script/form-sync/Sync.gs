/**
 * The read-and-push core. Both the menu's "Sync now" and the managed triggers call
 * syncNow(); a script lock keeps two runs from overlapping, as SPILL's does.
 *
 * Each tab is read by header text (never by column letter), and each response row becomes
 * one event whose id and time come from the row itself — the sheet row number and the
 * form's Timestamp — so a re-read re-sends the same event and Connect answers "already".
 * A per-tab high-water mark (the last row read) lives in Script Properties; rows a push
 * could not deliver are kept in a pending store and retried on the next run; a full scan
 * runs every 24 hours regardless, so a moved or edited mark cannot lose a row quietly.
 */

function syncNow() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return {skipped: 'locked'};
  try {
    return syncRun_();
  } finally {
    lock.releaseLock();
  }
}

/* The scheduled entry point (Install.gs binds the ten-minute and form-submit triggers). */
function scheduledSync() {
  return syncNow();
}

function syncRun_() {
  var props = PropertiesService.getScriptProperties();
  var started = new Date();
  var summary = {pushed: 0, already: 0, refused: 0, tabs: [], skippedFormRows: [], unmapped: [], refusedRows: [], droppedPending: 0};
  var marks = [];
  try {
    var events = [];
    var pending = pendingEvents_();
    events = events.concat(pending);
    var full = fullScanDue_();
    summary.tabs.push(readTab_(CONNECT_SYNC.ONBOARDING_SHEET, 'onboarding', ONBOARDING_HEADERS, events, full, summary, marks));
    summary.tabs.push(readTab_(CONNECT_SYNC.APPLICATIONS_SHEET, 'application', APPLICATION_HEADERS, events, full, summary, marks));
    /* A withdrawal row names no target of its own: Connect matches it to the address's open
     * invitation or accepted decision, which is where a withdrawal has an effect. */
    var seen = {};
    var fresh = events.filter(function (ev) {
      if (seen[ev.sourceEventId]) return false;
      seen[ev.sourceEventId] = true;
      return true;
    });
    /* CF-29: an event Connect answered "refused" stays in the pending store for the next
     * run, with its source row named on the status tab — it is not dropped on success. */
    /* THE FULL-SCAN GATE (version 1.1.0, his idle-site rule of 8 December 2026: "If nobody is
     * using the site, then nothing should be firing"). A full scan re-reads every row, so
     * without this gate it re-pushes every response once a day and Connect's database wakes
     * for a long run of "already" answers. The scan's fingerprint — a hash of every event it
     * would push, answers included — is kept from the last full scan that was delivered; a
     * scan whose fingerprint matches has nothing new to say, so nothing is pushed and Connect
     * is not called at all. Any changed, added or removed row moves the fingerprint and the
     * scan pushes as before. A scan carrying retried pending events always pushes: those are
     * work, not a check-in. The ten-minute runs between full scans already push nothing when
     * no new row has arrived (the high-water marks see to that) — this gate closes the one
     * idle path that still called. */
    var fullFp = full ? fingerprint_(fresh) : '';
    var skipPush = !!full && !pending.length && !!fullFp &&
      fullFp === props.getProperty(CONNECT_PROP.LAST_FULL_SCAN_FP);
    if (skipPush) summary.fullScanSkipped = true;
    var undelivered = [];
    for (var i = 0; !skipPush && i < fresh.length; i += CONNECT_SYNC.BATCH) {
      var batch = fresh.slice(i, i + CONNECT_SYNC.BATCH);
      var reply = connectPush_(batch);
      if (!reply.ok) throw new Error('Connect refused the batch: ' + String(reply.error || 'unknown'));
      (reply.staged || []).forEach(function (r, idx) {
        if (r.stored === 'new') summary.pushed += 1;
        else if (r.stored === 'already') summary.already += 1;
        else {
          summary.refused += 1;
          if (batch[idx]) { undelivered.push(batch[idx]); summary.refusedRows.push(batch[idx].sourceEventId); }
        }
      });
    }
    /* CF-29: the per-tab high-water marks move only now — after every batch was accepted.
     * A run that failed above leaves them where they were, so its rows are read again. */
    marks.forEach(function (m) { props.setProperty(m.key, String(m.value)); });
    props.setProperty(CONNECT_PROP.PENDING_EVENTS, JSON.stringify(undelivered));
    if (full) {
      props.setProperty(CONNECT_PROP.LAST_FULL_SCAN_AT, started.toISOString());
      if (!skipPush) props.setProperty(CONNECT_PROP.LAST_FULL_SCAN_FP, fullFp);
    }
    props.setProperty(CONNECT_PROP.LAST_SYNC_STATUS,
      'OK · ' + started.toLocaleString('en-US', {timeZone: CONNECT_SYNC.TIME_ZONE}) +
      ' · ' + summary.pushed + ' new, ' + summary.already + ' already there, ' + summary.refused + ' refused');
    props.deleteProperty(CONNECT_PROP.LAST_SYNC_ERROR);
    writeStatusTab_(summary, null);
    return summary;
  } catch (err) {
    /* What did not reach Connect stays pending and is retried on the next run. */
    try {
      var keep = pendingEvents_().concat(events || []);
      /* CF-29: the pending store's cap discards the oldest events past 1,000 — when it
       * bites, the count is named on the status tab rather than discarded in silence. */
      if (keep.length > 1000) summary.droppedPending = keep.length - 1000;
      props.setProperty(CONNECT_PROP.PENDING_EVENTS, JSON.stringify(keep.slice(-1000)));
    } catch (e) { /* the status write below still records the failure */ }
    props.setProperty(CONNECT_PROP.LAST_SYNC_STATUS,
      'FAILED · ' + started.toLocaleString('en-US', {timeZone: CONNECT_SYNC.TIME_ZONE}));
    props.setProperty(CONNECT_PROP.LAST_SYNC_ERROR, connectSafeError_(err));
    writeStatusTab_(summary, err);
    throw err;
  }
}

/* One hash standing for everything a scan would push: each event's id, time, address,
 * answers and detail, in read order. Two scans of an unchanged workbook agree; any row
 * added, edited or removed moves it. */
function fingerprint_(list) {
  var text = list.map(function (ev) {
    return [ev.sourceEventId, ev.occurredAt, ev.email,
            JSON.stringify(ev.answers || {}), JSON.stringify(ev.detail || {})].join('|');
  }).join('\n');
  return connectHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

function fullScanDue_() {
  var props = PropertiesService.getScriptProperties();
  var last = Date.parse(props.getProperty(CONNECT_PROP.LAST_FULL_SCAN_AT) || '');
  return isNaN(last) || (Date.now() - last) > CONNECT_SYNC.FULL_SCAN_HOURS * 3600 * 1000;
}

function pendingEvents_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(CONNECT_PROP.PENDING_EVENTS);
    var list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

/* Read one tab into the event list. Returns a one-line tab summary for the status tab.
 * A missing tab is not an error — the workbook may not track applications outside the
 * website — it is reported and skipped. */
function readTab_(sheetName, form, headerMap, events, full, summary, marks) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book ? book.getSheetByName(sheetName) : null;
  if (!sheet) return sheetName + ': not present, skipped';
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return sheetName + ': no responses';
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var col = {};
  Object.keys(headerMap).forEach(function (header) {
    var idx = headers.indexOf(header);
    if (idx !== -1) col[headerMap[header]] = idx;
  });
  /* CF-28 (interim step): a workbook column no header map names is not sent — and is named
   * on the status tab, so a column left behind is visible rather than silent. */
  if (summary) {
    var mappedHeaders = Object.keys(headerMap);
    headers.forEach(function (h) {
      if (h && mappedHeaders.indexOf(h) === -1) summary.unmapped.push(sheetName + ': ' + h);
    });
  }
  if (col.timestamp === undefined || col.email === undefined) {
    return sheetName + ': Timestamp or Email Address column not found, skipped';
  }
  var props = PropertiesService.getScriptProperties();
  var hwmKey = CONNECT_PROP.HWM_PREFIX + form;
  var from = full ? 2 : (Number(props.getProperty(hwmKey)) || 1) + 1;
  var read = 0;
  for (var r = Math.max(2, from); r <= values.length; r += 1) {
    var row = values[r - 1];
    var ev = eventFromRow_(row, col, form, sheetName, r, summary);
    if (ev) { events.push(ev); read += 1; }
  }
  /* CF-29: the mark is handed back, not written — syncRun_ writes it only after the push
   * succeeds. */
  if (marks) marks.push({key: hwmKey, value: values.length});
  return sheetName + ': ' + read + ' read';
}

/* CF-27: the Applications tab's Form column, in the workbook's own vocabulary. The values
 * Connect itself uses are the two application form names; the workbook's short forms of the
 * same two words are the only other accepted spellings. Anything else — blank, a typo, a
 * partner's own wording — is unmatchable: the row is skipped and named on the status tab,
 * never defaulted to a staff application. */
var FORM_KIND_BY_WORD = Object.freeze({
  'volunteer-application': 'volunteer-application',
  'volunteer application': 'volunteer-application',
  'volunteer': 'volunteer-application',
  'vol': 'volunteer-application',
  'staff-application': 'staff-application',
  'staff application': 'staff-application',
  'staff': 'staff-application',
});

function eventFromRow_(row, col, form, sheetName, rowNumber, summary) {
  var get = function (key) {
    var idx = col[key];
    if (idx === undefined) return '';
    var v = row[idx];
    if (v === null || v === undefined) return '';
    if (Object.prototype.toString.call(v) === '[object Date]') return v.toISOString();
    return String(v).trim();
  };
  var stamp = row[col.timestamp];
  var when = Object.prototype.toString.call(stamp) === '[object Date]' ? stamp : new Date(stamp);
  if (isNaN(when.getTime())) return null;
  var occurredAt = when.toISOString();
  var id = 'exec:' + form + ':row:' + rowNumber + ':' + occurredAt;
  var email = get('email').toLowerCase();
  if (form === 'onboarding') {
    var answers = {};
    Object.keys(ONBOARDING_HEADERS).forEach(function (header) {
      var key = ONBOARDING_HEADERS[header];
      if (key === 'timestamp') return;
      var v = get(key);
      if (v) answers[key] = v;
    });
    return {sourceEventId: id, kind: 'onboarding', form: 'onboarding', email: email, occurredAt: occurredAt, answers: answers};
  }
  var answersApp = {};
  ['name', 'directorate', 'rolelevel', 'supporterid'].forEach(function (key) {
    var v = get(key);
    if (v) answersApp[key] = v;
  });
  var formWord = get('formkind').trim().toLowerCase();
  var formName = FORM_KIND_BY_WORD[formWord];
  if (!formName) {
    if (summary) summary.skippedFormRows.push(sheetName + ' row ' + rowNumber + ': Form ' + JSON.stringify(get('formkind')));
    return null;
  }
  var ev = {sourceEventId: id, kind: 'application', form: formName, email: email, occurredAt: occurredAt, answers: answersApp};
  if (/^true$/i.test(get('withdrawn'))) ev.detail = {withdrawn: true};
  return ev;
}

/* The status tab: the last run's outcome, in the workbook where staff already look.
 * Written plainly and overwritten each run — Connect's Admin › Form Sync page is the
 * record; this tab is the script's own heartbeat. */
function writeStatusTab_(summary, err) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) return;
  var sheet = book.getSheetByName(CONNECT_SYNC.STATUS_SHEET) || book.insertSheet(CONNECT_SYNC.STATUS_SHEET);
  var props = PropertiesService.getScriptProperties();
  var lines = [
    ['Connect form sync', CONNECT_SYNC.VERSION],
    ['Last run', props.getProperty(CONNECT_PROP.LAST_SYNC_STATUS) || ''],
    ['Last error', props.getProperty(CONNECT_PROP.LAST_SYNC_ERROR) || ''],
    ['Tabs', (summary.tabs || []).join(' · ')],
    ['New', summary.pushed || 0],
    ['Already there', summary.already || 0],
    ['Refused', summary.refused || 0],
  ];
  if (summary.skippedFormRows && summary.skippedFormRows.length) lines.push(['Skipped — Form not recognised', summary.skippedFormRows.join(' · ')]);
  if (summary.unmapped && summary.unmapped.length) lines.push(['Columns not sent', summary.unmapped.join(' · ')]);
  if (summary.refusedRows && summary.refusedRows.length) lines.push(['Refused rows — kept for retry', summary.refusedRows.join(' · ')]);
  if (summary.droppedPending) lines.push(['Pending events dropped past 1,000', summary.droppedPending]);
  if (summary.fullScanSkipped) lines.push(['Full scan', 'nothing changed since the last full scan — nothing was sent to Connect']);
  sheet.clear();
  sheet.getRange(1, 1, lines.length, 2).setValues(lines);
}
