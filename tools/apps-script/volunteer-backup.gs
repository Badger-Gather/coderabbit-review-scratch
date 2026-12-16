/**
 * @OnlyCurrentDoc
 *
 * Badger Supports — the volunteer sign-up backup workbook.
 * tools/apps-script/volunteer-backup.gs · 20 October 2026 (VOLUNTEER SIGN-UPS) · v3, 8 December 2026: the schedule is monthly (v1 ran every 30 minutes). v2's install called a monthly trigger method Apps Script does not have, so it failed in the editor and never installed; v3 builds the monthly trigger with onMonthDay and atHour.
 *
 * >>> SCRIPT VERSION 3 <<<
 *
 * WHAT THIS DOES. Once a month it asks home.badgersupports.org for the volunteer sign-ups that changed since it last
 * asked, and copies them into this workbook: a Dashboard with one line per event, and one tab per event with its
 * details, its staffing and every sign-up it has ever had. A cancelled or removed sign-up stays on its tab, with its
 * status, who ended it and why. Connect's database is the record; this workbook is a copy of it, for reading, printing
 * and keeping.
 *
 * ONE WAY ONLY. Nothing typed here reaches the site. Editing a cell changes no sign-up, and the next run may write the
 * site's value back over it. To change a sign-up, change it on the site (Admin › Volunteer Sign-Ups › the event).
 *
 * WHO MAY SEE IT. Each event's tab names members and their email addresses. Keep the workbook in
 * directors@badgersupports.org, share it only with directors by name, and never with "Anyone with the link".
 *
 * WHERE IT RUNS. Bound to this workbook (Extensions › Apps Script), in directors@badgersupports.org. The @OnlyCurrentDoc
 * line above means it can open no other file. It sends no email and reads no mail.
 *
 * SETUP, ONCE (the same steps are in docs/VOLUNTEER-SIGNUPS.md):
 *   1. In Netlify, set the environment variable VOL_BACKUP_KEY to a long random value, then publish the site. Until it
 *      is set, the site answers this script as if the backup did not exist.
 *   2. Signed in as directors@badgersupports.org, make a new Google Sheets workbook named "Connect Volunteer Sign-Ups".
 *      Extensions › Apps Script; paste this file over Code.gs; save.
 *   3. Project Settings › Script Properties › Add: BACKUP_KEY = the same value as VOL_BACKUP_KEY.
 *   4. Run `startHere` and approve the permissions it asks for. It checks the key and the site and WRITES NOTHING.
 *      Read its log.
 *   5. Run `backupNow` once by hand, and look at the Dashboard.
 *   6. Run `installBackupTrigger`. From then on `backupNow` runs once a month, on the 1st at 3 a.m. in the
 *      project's time zone (America/Chicago). Re-running it replaces any older schedule, including v1's
 *      every-30-minutes one.
 *
 * WHEN SOMETHING GOES WRONG. The top of the Dashboard here, and Admin › Volunteer Email › The Backup Workbook on the
 * site, say when the copy was last confirmed and the last problem it met. A request or a write that fails is tried
 * again, waiting longer each time. A run that still fails saves nothing it had not finished, and the next run starts
 * again from the last change it saved — so nothing is skipped and nothing is copied twice.
 * TO START AGAIN: run `rebuildFromScratch`. It asks for every sign-up from the beginning and writes each into its own
 * row again, matched by Sign-Up ID, so it makes no duplicates; a deleted tab or row comes back. It removes nothing.
 * TO STOP: run `removeBackupTrigger`. The workbook keeps what it has.
 *
 * LIMITS. The copy is up to a month behind, plus the half-minute the site waits so that no change is missed. A run
 * stops itself after 4½ minutes (Google stops any run at 6) and the next one carries on. It uses a few requests per
 * run, one run a month — far inside Google's daily limits for a Workspace account.
 */

var VB = {
  SITE: 'https://home.badgersupports.org',   // the Script Property SITE_URL replaces this, for a test site
  PAGE: 200,                                 // sign-ups asked for at a time (the site hands at most 500)
  ON_MONTH_DAY: 1, AT_HOUR: 3,   // monthly: the 1st, 3 a.m. project time (VB.TZ below)
  STOP_AFTER_MS: 270000,                     // 4½ minutes; the next run carries on from the last change saved
  TRIES: 4,                                  // a request or a write is tried this many times, waiting 1, 2 and 4 s
  TZ: 'America/Chicago'
};
var VB_VERSION = 4;

/* HOW THE SCRIPT KNOWS ITS OWN TABS: a hidden label on each (Google's "developer metadata"), never the tab's name, so a
   tab a director renames or moves is still found, and a tab that merely has the same name is never written to. */
var VB_KEY_EVENT = 'volEvent';    // on an event's tab: the event's id on Connect
var VB_KEY_SHEET = 'volSheet';    // on the Dashboard and About tabs: 'dashboard' or 'about'
var VB_KEY_FP = 'volFp';          // on an event's tab: a fingerprint of the details last written there

/* An event's tab: its details in rows 1 to 10, when they were copied in row 11, and the sign-ups under the header in
   row 13. The Dashboard: its status in rows 1 to 5 and one line per event under the header in row 7. */
var VB_DETAIL_ROWS = 10;
var VB_HEAD_ROW = 13;
var VB_DASH_HEAD = 7;
var VB_REASON = 'Reason Ended';   // the one column the site's own volunteer file does not have
var VB_DASH_COLS = ['Event', 'When', 'Where', 'Sign-Up', 'Signed Up', 'People', 'Places', 'Filled', 'Places Left',
                    'Cancelled', 'Removed', 'Event ID'];
var VB_WINDOW = {
  open: 'Open', 'not-yet': 'Not open yet', closed: 'Closed', cancelled: 'Cancelled', off: 'Switched off',
  moving: 'Paused: the event moved, and its times wait for Apply on the site', gone: 'The event was deleted on the site'
};

/* ------------------------------------------------------------------ the entry points */

/* Checks everything and writes nothing. Safe to run at any time. */
function startHere() {
  Logger.log('Script version ' + VB_VERSION + '. Running as ' + (Session.getEffectiveUser().getEmail() || 'an account Google did not name') + '.');
  var ss = book_();
  Logger.log('Workbook: ' + ss.getName() + '.');
  var r = call_('status', {});
  if (!r.ok) throw new Error('The site refused the key: ' + (r.error || 'no reason given') + ' Check BACKUP_KEY matches VOL_BACKUP_KEY in Netlify, and that the site was published after the variable was set.');
  var s = r.status || {};
  Logger.log('The site answered. Its latest change is number ' + (s.latest || 0) + '; the workbook has confirmed up to ' + (s.acked || 0) + '.');
  if (s.lastError) Logger.log('The last problem the site was told about: ' + s.lastError);
  Logger.log('This workbook has copied up to change ' + checkpoint_() + '. Schedule: ' + (hasTrigger_() ? 'installed.' : 'not installed — run installBackupTrigger when you are ready.'));
  Logger.log('Nothing was written.');
}

/* What the monthly schedule calls. Run it by hand to copy straight away. */
function backupNow() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('Another run is still going; this one stops.'); return; }
  var started = Date.now(), out = { pages: 0, rows: 0, notes: [] }, ss = null, tabs = null;
  try {
    ss = book_();
    tabs = tabs_(ss);
    special_(ss, tabs, 'dashboard');   // first, so a new workbook's empty Sheet1 becomes it
    var after = checkpoint_();
    var finished = false;
    while (Date.now() - started < VB.STOP_AFTER_MS) {
      var r = call_('pull', { after: after, max: VB.PAGE });
      if (!r.ok) throw new Error('The site refused the request: ' + (r.error || 'no reason given'));
      out.pages++;
      if (!(r.upTo > after)) { finished = true; break; }
      writeBatch_(ss, tabs, r, out);
      SpreadsheetApp.flush();
      /* THE CHECKPOINT MOVES ONLY HERE, after every row of the batch was written. A write that failed threw above, so
         the next run asks for the same changes again, and the rows it rewrites are matched by Sign-Up ID. */
      setCheckpoint_(r.upTo);
      after = r.upTo;
      var a = call_('ack', { upTo: r.upTo });
      if (!a.ok) Logger.log('The site did not take the confirmation (' + (a.error || 'no reason given') + '); the next run sends it again.');
      if (!r.more) { finished = true; break; }
    }
    if (finished) {
      var ev = call_('events', {});
      if (!ev.ok) throw new Error('The site refused the request for the events: ' + (ev.error || 'no reason given'));
      refreshEvents_(ss, tabs, ev.events || [], out);
    } else {
      out.notes.push('This run stopped for time at change ' + after + '; the next run carries on from there.');
    }
    props_().setProperty('LAST_OK', new Date().toISOString());
    props_().deleteProperty('LAST_ERROR');
    props_().deleteProperty('LAST_ERROR_AT');
    status_(ss, tabs, out.notes);
    Logger.log('Copied ' + out.rows + ' sign-up change(s) in ' + out.pages + ' request(s). Up to change ' + after + '.'
      + (out.notes.length ? ' ' + out.notes.join(' ') : ''));
  } catch (e) {
    var msg = String(e && e.message || e).slice(0, 480);
    props_().setProperty('LAST_ERROR', msg);
    props_().setProperty('LAST_ERROR_AT', new Date().toISOString());
    report_(msg);
    if (ss) { try { status_(ss, tabs, out.notes); } catch (x) { Logger.log('Could not write the Dashboard: ' + x); } }
    Logger.log('Stopped: ' + msg);
  } finally {
    lock.releaseLock();
  }
}

/* Copies everything again from the first change, into the same rows (matched by Sign-Up ID). Removes nothing. */
function rebuildFromScratch() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { setCheckpoint_(0); } finally { lock.releaseLock(); }
  Logger.log('Starting again from the first change. If this run stops for time, the schedule (or running backupNow again) carries on.');
  backupNow();
}

function installBackupTrigger() {
  removeBackupTrigger();
  ScriptApp.newTrigger('backupNow').timeBased().onMonthDay(VB.ON_MONTH_DAY).atHour(VB.AT_HOUR).create();
  Logger.log('Installed: backupNow runs once a month, on day ' + VB.ON_MONTH_DAY + ' at ' + VB.AT_HOUR + ':00 (' + VB.TZ + ').');
}
function removeBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(t);
  });
  Logger.log('No backup schedule is installed now. The workbook keeps what it has.');
}

/* ------------------------------------------------------------------ one batch from the site */

/* Every event the batch names gets its tab (one that nobody has signed up for yet too, unless its sign-up is switched
   off), and each sign-up is written into its event's tab. */
function writeBatch_(ss, tabs, r, out) {
  var shapes = {}, byEvent = {};
  (r.setups || []).forEach(function (s) { shapes[s.eventId] = s; });
  (r.signups || []).forEach(function (g) { (byEvent[g.eventId] = byEvent[g.eventId] || []).push(g); });
  Object.keys(shapes).forEach(function (id) {
    if (wantsTab_(shapes[id]) || byEvent[id]) tabFor_(ss, tabs, shapes[id]);
  });
  Object.keys(byEvent).forEach(function (id) {
    var t = tabFor_(ss, tabs, shapes[id] || { eventId: id });
    retry_(function () { upsert_(t.sheet, r.columns || [], byEvent[id]); });
    out.rows += byEvent[id].length;
  });
}

/* THE SIGN-UP ROWS. Each is found by its Sign-Up ID and written over; one not there yet goes at the bottom. Columns are
   found by their header, so a column a director added is left as it is, and a column the site adds later is added at
   the end. A value is written as text (see cell_), never as a formula. */
function upsert_(sheet, columns, list) {
  if (!columns.length) throw new Error('The site sent no column names.');
  var header = header_(sheet, columns.concat([VB_REASON]));
  var idCol = header.indexOf(columns[0]);
  var width = header.length;
  var n = Math.max(0, sheet.getLastRow() - VB_HEAD_ROW);
  var table = n ? sheet.getRange(VB_HEAD_ROW + 1, 1, n, width).getValues() : [];
  var at = {};
  table.forEach(function (row, i) {
    var id = String(row[idCol] == null ? '' : row[idCol]).replace(/^'/, '').trim();
    if (id && at[id] === undefined) at[id] = i;
  });
  list.forEach(function (g) {
    var i = at[g.id];
    var row = i === undefined ? header.map(function () { return ''; }) : table[i].slice();
    var cells = g.row || [];
    columns.forEach(function (c, k) { row[header.indexOf(c)] = shown_(cells[k]); });
    row[header.indexOf(VB_REASON)] = g.endedWhy || g.endReason || '';
    if (i === undefined) { at[g.id] = table.length; table.push(row); } else { table[i] = row; }
  });
  if (table.length) sheet.getRange(VB_HEAD_ROW + 1, 1, table.length, width).setValues(table.map(function (row) { return row.map(cell_); }));
}

/* The header row: what is there, plus any wanted column that is missing, at the end. */
function header_(sheet, want) {
  var width = Math.max(sheet.getLastColumn(), 1);
  var have = sheet.getRange(VB_HEAD_ROW, 1, 1, width).getValues()[0].map(function (v) { return String(v == null ? '' : v).trim(); });
  while (have.length && !have[have.length - 1]) have.pop();
  var changed = false;
  want.forEach(function (c) { if (have.indexOf(c) === -1) { have.push(c); changed = true; } });
  if (changed) {
    sheet.getRange(VB_HEAD_ROW, 1, 1, have.length).setValues([have.map(cell_)]).setFontWeight('bold').setBackground('#eeeeee');
  }
  return have;
}

/* ------------------------------------------------------------------ the events: their tabs and the Dashboard */

function refreshEvents_(ss, tabs, events, out) {
  events.forEach(function (e) {
    if (!wantsTab_(e) && !tabs.events[e.eventId]) return;
    var had = !!tabs.events[e.eventId];
    var t = tabFor_(ss, tabs, e);
    if (!had && (e.signedUp + e.cancelled + e.removed) > 0 && checkpoint_() > 0) {
      out.notes.push('The tab for ' + (e.name || e.eventId) + ' was missing and was made again; run rebuildFromScratch to bring back its earlier sign-ups.');
    }
    details_(ss, t, e);
  });
  dashboard_(ss, tabs, events);
}

/* An event's tab: found by its label, or made, named and labelled. */
function tabFor_(ss, tabs, e) {
  var t = tabs.events[e.eventId];
  if (t) return t;
  var name = uniqueName_(ss, tabName_(e), null);
  var sheet = retry_(function () { return ss.getSheetByName(name) || ss.insertSheet(name); });
  if (!sheet.createDeveloperMetadataFinder().withKey(VB_KEY_EVENT).find().length) {
    sheet.addDeveloperMetadata(VB_KEY_EVENT, String(e.eventId), SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
  }
  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidth(2, 360);
  warnOnEdit_(sheet);
  t = tabs.events[e.eventId] = { sheet: sheet, fp: null };
  if (e.name !== undefined) details_(ss, t, e);
  return t;
}

/* The details at the top of an event's tab, written only when they changed (the fingerprint), so a run touches only
   the tabs whose event changed. The tab is renamed with them when the event's name or date changed. */
function details_(ss, t, e) {
  var rows = [
    [e.name || '(no name)', ''],
    ['When', e.when || ''],
    ['Where', e.location || ''],
    ['Sign-Up', VB_WINDOW[e.window] || e.window || ''],
    ['Meet At', e.meetAt || ''],
    ['Contact', e.contact || ''],
    ['Instructions', String(e.instructions || '').slice(0, 45000)],
    ['Staffing', staffingWords_(e)],
    ['Totals', totalsWords_(e)],
    ['Event ID', String(e.eventId)]
  ];
  var fp = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(rows), Utilities.Charset.UTF_8));
  if (t.fp === fp) return;
  retry_(function () {
    t.sheet.getRange(1, 1, VB_DETAIL_ROWS, 2).setValues(rows.map(function (r) { return r.map(cell_); }));
    t.sheet.getRange(VB_DETAIL_ROWS + 1, 1, 1, 2).setValues([[cell_('Details copied'), cell_(local_(new Date().toISOString()))]]);
  });
  t.sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  t.sheet.getRange(2, 1, VB_DETAIL_ROWS, 1).setFontWeight('bold');
  t.sheet.getRange(2, 2, VB_DETAIL_ROWS, 1).setWrap(true).setVerticalAlignment('top');
  var want = tabName_(e), now = t.sheet.getName();
  if (now !== want && now.indexOf(want + ' (') !== 0) t.sheet.setName(uniqueName_(ss, want, t.sheet));
  var md = t.sheet.createDeveloperMetadataFinder().withKey(VB_KEY_FP).find();
  if (md.length) md[0].setValue(fp);
  else t.sheet.addDeveloperMetadata(VB_KEY_FP, fp, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
  t.fp = fp;
}

function staffingWords_(e) {
  var lines = [];
  (e.staffing || []).forEach(function (r) {
    lines.push(r.name + (r.eligibility ? ' (for ' + r.eligibility + ')' : ''));
    (r.times || []).forEach(function (t) {
      var count = t.problem ? 'cannot be placed against the event\'s times'
        : t.capacity === null ? t.taken + ' signed up, no limit'
        : t.taken + ' of ' + t.capacity + ' filled' + (t.left ? ', ' + t.left + ' left' : ', full');
      lines.push('    ' + (t.label ? t.label + ', ' : '') + (t.when || 'no time set') + ': ' + count);
    });
  });
  return lines.join('\n').slice(0, 45000);
}
function totalsWords_(e) {
  var s = e.signedUp + ' signed up (' + e.people + (e.people === 1 ? ' person' : ' people') + ')';
  if (e.places) s += ' · ' + e.open + ' of ' + e.places + ' places left';
  if (e.unlimited) s += ' · some times have no limit';
  return s + ' · ' + e.cancelled + ' cancelled · ' + e.removed + ' removed';
}

/* THE DASHBOARD, drawn again from the site's list on every run that finished: one line per event, newest first, its
   name a link to its tab. */
function dashboard_(ss, tabs, events) {
  var sheet = special_(ss, tabs, 'dashboard');
  var list = events.slice().sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || '')) || String(a.name || '').localeCompare(String(b.name || ''));
  });
  var rows = list.map(function (e) {
    return [e.name || '(no name)', e.when || '', e.location || '', VB_WINDOW[e.window] || e.window || '',
            e.signedUp, e.people, e.unlimited ? (e.places ? e.places + ' + no limit' : 'No limit') : e.places,
            e.filled, e.unlimited && !e.places ? '' : e.open, e.cancelled, e.removed, String(e.eventId)];
  });
  retry_(function () {
    var last = sheet.getLastRow();
    if (last > VB_DASH_HEAD) sheet.getRange(VB_DASH_HEAD + 1, 1, last - VB_DASH_HEAD, Math.max(sheet.getLastColumn(), VB_DASH_COLS.length)).clearContent();
    sheet.getRange(VB_DASH_HEAD, 1, 1, VB_DASH_COLS.length).setValues([VB_DASH_COLS.map(cell_)]).setFontWeight('bold').setBackground('#eeeeee');
    if (!rows.length) return;
    sheet.getRange(VB_DASH_HEAD + 1, 1, rows.length, VB_DASH_COLS.length).setValues(rows.map(function (r) { return r.map(cell_); }));
    sheet.getRange(VB_DASH_HEAD + 1, 1, rows.length, 1).setRichTextValues(list.map(function (e, i) {
      var t = tabs.events[e.eventId], text = rows[i][0];
      var b = SpreadsheetApp.newRichTextValue().setText(text);
      if (t) b.setLinkUrl('#gid=' + t.sheet.getSheetId());
      return [b.build()];
    }));
  });
}

/* The Dashboard's first rows: when the copy last finished, the last problem, how far it has copied. Written on every
   run, the failed ones too. */
function status_(ss, tabs, notes) {
  var sheet = special_(ss, tabs || tabs_(ss), 'dashboard');
  var p = props_();
  var ok = p.getProperty('LAST_OK'), err = p.getProperty('LAST_ERROR'), errAt = p.getProperty('LAST_ERROR_AT');
  var rows = [
    ['Connect Volunteer Sign-Ups', 'A copy of the site. Edits here change nothing on the site — see the About tab.'],
    ['Last copied', ok ? local_(ok) : 'Not yet'],
    ['Last problem', err ? err + ' (' + local_(errAt) + ')' : 'None'],
    ['Copied up to change', checkpoint_()],
    ['Notes', (notes || []).join(' ')]
  ];
  retry_(function () { sheet.getRange(1, 1, rows.length, 2).setValues(rows.map(function (r) { return r.map(cell_); })); });
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  sheet.getRange(2, 1, rows.length - 1, 1).setFontWeight('bold');
}

/* The Dashboard and the About tab, found by their labels or made. */
function special_(ss, tabs, which) {
  if (tabs[which]) return tabs[which];
  /* A new workbook's one empty sheet ("Sheet1") becomes the Dashboard rather than stay behind blank. */
  var all = ss.getSheets(), blank = which === 'dashboard' && all.length === 1 && all[0].getLastRow() === 0 && all[0].getLastColumn() === 0;
  var name = blank ? 'Dashboard' : uniqueName_(ss, which === 'dashboard' ? 'Dashboard' : 'About', null);
  var sheet = blank ? all[0].setName('Dashboard')
    : retry_(function () { return ss.getSheetByName(name) || ss.insertSheet(name, which === 'dashboard' ? 0 : 1); });
  sheet.addDeveloperMetadata(VB_KEY_SHEET, which, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
  warnOnEdit_(sheet);
  tabs[which] = sheet;
  if (which === 'dashboard') { sheet.setColumnWidth(1, 220); special_(ss, tabs, 'about'); }
  if (which === 'about') about_(sheet);
  return sheet;
}
function about_(sheet) {
  var lines = [
    'About this workbook',
    'A copy of the volunteer sign-ups on Badger Supports Connect (home.badgersupports.org), made once a month by the script in Extensions › Apps Script. Connect is the record; this is a copy for reading, printing and keeping.',
    'One way only. Nothing typed here reaches Connect. Editing a cell changes no sign-up, and the next copy may write Connect\'s value back over it. To change a sign-up, change it on Connect.',
    'Nothing is removed. A cancelled or removed sign-up stays on its event\'s tab, with its status, who ended it and why.',
    'Who may see it. It names members and their email addresses. Share it only with directors, by name — never with "Anyone with the link".',
    'How fresh. Up to a month behind. The Dashboard says when the last copy finished and the last problem it met; so does Connect, on Admin › Volunteer Email.',
    'Starting again. If a tab or rows were deleted, run rebuildFromScratch in Extensions › Apps Script. It writes every sign-up into its row again, matched by Sign-Up ID, without making duplicates.',
    'The script names the event tabs "date · event". A tab renamed by hand keeps its new name until the event\'s details change on Connect.'
  ];
  sheet.getRange(1, 1, lines.length, 1).setValues(lines.map(function (l) { return [cell_(l)]; })).setWrap(true);
  sheet.setColumnWidth(1, 640);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14);
}

/* Every tab this script made, by its label. Two tabs carrying one event's label (a tab copied by hand) — the first is
   used and the other is left alone. */
function tabs_(ss) {
  var out = { events: {}, dashboard: null, about: null };
  var byId = {};
  ss.createDeveloperMetadataFinder().withLocationType(SpreadsheetApp.DeveloperMetadataLocationType.SHEET).find().forEach(function (md) {
    var sheet = md.getLocation().getSheet();
    if (!sheet) return;
    var id = sheet.getSheetId(), k = md.getKey();
    var rec = byId[id] = byId[id] || { sheet: sheet };
    if (k === VB_KEY_EVENT) rec.event = md.getValue();
    if (k === VB_KEY_FP) rec.fp = md.getValue();
    if (k === VB_KEY_SHEET) rec.special = md.getValue();
  });
  Object.keys(byId).forEach(function (id) {
    var rec = byId[id];
    if (rec.event && !out.events[rec.event]) out.events[rec.event] = { sheet: rec.sheet, fp: rec.fp || null };
    if (rec.special && !out[rec.special]) out[rec.special] = rec.sheet;
  });
  return out;
}

/* ------------------------------------------------------------------ talking to the site */

/* One request, tried again when the site cannot be reached or answers with a server error. A refusal (a wrong key, a
   request the site does not know) is answered at once and not tried again. */
function call_(op, extra) {
  var key = props_().getProperty('BACKUP_KEY') || '';
  if (!key) throw new Error('The key is missing. Add the Script Property BACKUP_KEY (Project Settings › Script Properties), the same value as VOL_BACKUP_KEY in Netlify.');
  var payload = { action: 'volBackup', key: key, op: op, version: VB_VERSION, callerId: ScriptApp.getScriptId() };
  for (var k in extra) payload[k] = extra[k];
  var site = (props_().getProperty('SITE_URL') || VB.SITE).replace(/\/+$/, '');
  var last = '';
  for (var i = 1; i <= VB.TRIES; i++) {
    try {
      var resp = UrlFetchApp.fetch(site + '/api', {
        method: 'post', contentType: 'text/plain;charset=utf-8',
        payload: JSON.stringify(payload), muteHttpExceptions: true, followRedirects: true
      });
      var code = resp.getResponseCode();
      if (code >= 500 || code === 429) last = 'the site answered ' + code;
      else {
        try { return JSON.parse(resp.getContentText()); }
        catch (x) { last = 'the site answered ' + code + ' with something that is not JSON'; }
      }
    } catch (e) {
      last = String(e && e.message || e);
    }
    if (i < VB.TRIES) Utilities.sleep(1000 * Math.pow(2, i - 1));
  }
  throw new Error('The site could not be reached for "' + op + '" after ' + VB.TRIES + ' tries (' + last + ').');
}

/* A problem shown on the site, at Admin › Volunteer Email › The Backup Workbook. */
function report_(msg) {
  try { call_('report', { error: String(msg).slice(0, 480) }); } catch (e) { Logger.log('Could not report: ' + e); }
}

/* ------------------------------------------------------------------ small things */

function book_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This script must be opened from its workbook: Extensions › Apps Script.');
  return ss;
}
function props_() { return PropertiesService.getScriptProperties(); }
function checkpoint_() { return Math.max(0, Math.floor(Number(props_().getProperty('CHECKPOINT')) || 0)); }
function setCheckpoint_(n) { props_().setProperty('CHECKPOINT', String(Math.max(0, Math.floor(Number(n) || 0)))); }
function hasTrigger_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'backupNow'; });
}
function wantsTab_(e) {
  return !!e && (e.state !== 'off' || (e.signedUp || 0) + (e.cancelled || 0) + (e.removed || 0) > 0);
}

/* A write that fails is tried again; every write here puts the same values in the same cells, so trying twice is safe. */
function retry_(fn) {
  var last;
  for (var i = 1; i <= VB.TRIES; i++) {
    try { return fn(); } catch (e) { last = e; if (i < VB.TRIES) Utilities.sleep(1000 * Math.pow(2, i - 1)); }
  }
  throw last;
}

/* EVERY TEXT VALUE IS WRITTEN AS TEXT. The leading apostrophe is Google Sheets' own "this is text" mark: it is not shown
   and not part of the value, and it means a name or a reason that begins with = + - or @ can never run as a formula,
   and a Sign-Up ID or a date is never turned into a number. Numbers stay numbers. */
function cell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || v instanceof Date) return v;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  var s = String(v);
  return s === '' ? '' : "'" + s;
}

/* A time the site sends as an ISO instant ("2026-11-12T23:03:11.000Z") is shown in Madison's time; anything else as it
   came. */
function shown_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(s) ? local_(s) : s;
}
function local_(iso) {
  var d = new Date(iso);
  return isNaN(d.getTime()) ? String(iso || '') : Utilities.formatDate(d, VB.TZ, 'yyyy-MM-dd h:mm a');
}

/* A TAB NAME: "2026-11-12 · Craft Night". Without the characters a spreadsheet program refuses in a tab name
   ([ ] * ? : / \), without an apostrophe at either end, at most 90 characters, and never the name of another tab
   (" (2)", " (3)" … is added). */
function tabName_(e) {
  var name = String(e.name || 'Event').replace(/[\[\]*?:\/\\]/g, ' ').replace(/\s+/g, ' ').trim();
  var base = (e.date ? e.date + ' · ' : '') + (name || 'Event');
  base = base.replace(/^'+|'+$/g, '').trim().slice(0, 90).trim();
  return base || 'Event';
}
function uniqueName_(ss, base, self) {
  var taken = {};
  ss.getSheets().forEach(function (s) {
    if (!self || s.getSheetId() !== self.getSheetId()) taken[s.getName().toLowerCase()] = true;
  });
  if (!taken[base.toLowerCase()]) return base;
  for (var n = 2; n < 1000; n++) {
    var suffix = ' (' + n + ')';
    var name = base.slice(0, 90 - suffix.length).trim() + suffix;
    if (!taken[name.toLowerCase()]) return name;
  }
  return base.slice(0, 80) + ' ' + Date.now();
}

/* A tab this script writes warns anybody who edits it by hand (Google's warning-only protection: it asks, it does not
   stop them). */
function warnOnEdit_(sheet) {
  if (sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) return;
  sheet.protect()
    .setDescription('Copied from Connect by the backup script. Edits here change nothing on the site, and the next copy may write over them.')
    .setWarningOnly(true);
}
