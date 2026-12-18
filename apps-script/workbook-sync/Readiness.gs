/**
 * Onboarding evidence → readiness.events (docs/contracts/SERVICE-API.md §3).
 *
 * Every event carries the moment it HAPPENED (the form's Timestamp, the Training Check-In's
 * "Checked In At"), never the time of this sync, so evidence lands in the right program year and an
 * old form never satisfies a renewal. Each event has a stable source id; the backend applies each id
 * once, so resending is harmless. Nothing here activates anyone or grants matching eligibility.
 *
 * Tabs read from Administration (header row 1, one response per row):
 *   Applications → application · Data Onboarding → onboarding_form · Coverage & Comfort → topic_form
 *   Resource Experience → resource_form · a tab whose name contains "Agreement" → agreement ·
 *   a tab whose name contains "RRR" → rrr
 * Data Onboarding's own uploads count too (13.4.0; the owner, 17 October 2026: "I want to have a full automatic
 * sync"): a filled Recognize, Respond, Refer screenshot cell → rrr, a filled signed agreement cell → agreement,
 * as SPILL's own onboarding form and the portal's form upload count them (site/shared/form-file.mjs › UPLOAD_COLUMNS).
 * An Applications row carries its answers too (13.5.0; the owner, 23 October 2026: "Why is it still saying no
 * application"): detail.row, heading → cell, from which SPILL makes the application as Import does when it has none
 * for that address (netlify/lib/domain/applicants.mjs › workbookApplications). SPILL keeps none of them as evidence.
 * Every other form's row carries its answers the same way (13.6.0; the owner, 17 November 2026: the Coverage &
 * Comfort and Resource Experience responses were missing from the portal — the checklist ticked, but no response
 * was ever filed): SPILL files the response from them beside the ones filled in on SPILL itself
 * (netlify/lib/domain/applicants.mjs › workbookFormResponses).
 * Override any name with the Script Property SPILL_READINESS_TABS, e.g.
 *   {"agreement":"Supporter Agreement (Responses)","rrr":"RRR Quiz (Responses)"}
 */

var SPILL_READINESS_DEFAULT_TABS = Object.freeze({
  application: 'Applications',
  onboarding_form: 'Data Onboarding',
  topic_form: 'Coverage & Comfort',
  resource_form: 'Resource Experience',
  agreement: '',
  rrr: '',
});

var SPILL_READINESS_DETECT = Object.freeze({
  agreement: /agreement/i,
  rrr: /\brrr\b|rights and responsibilities/i,
});

/* Data Onboarding's upload columns, by header: each filled cell (the upload's Drive link) is that requirement met. */
var SPILL_ONBOARDING_UPLOADS = Object.freeze({
  rrr: /recognize,? respond,? (?:and )?refer|\brrr\b/i,
  agreement: /agreement/i,
});

var SPILL_NOT_FORM_TABS = ['Onboarding', 'Home', 'Settings', 'Year Reset', 'Audit & Errors'];

function readinessTabMap_() {
  var map = Object.assign({}, SPILL_READINESS_DEFAULT_TABS);
  var raw = PropertiesService.getScriptProperties().getProperty(SPILL_PROP.READINESS_TABS);
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      Object.keys(parsed || {}).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(map, k)) map[k] = String(parsed[k] || ''); });
    } catch (ignored) {}
  }
  return map;
}

function detectFormTab_(ss, pattern) {
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i += 1) {
    var name = sheets[i].getName();
    if (SPILL_NOT_FORM_TABS.indexOf(name) !== -1 || /\(Portal\)$|^_DATA/.test(name)) continue;
    if (pattern.test(name)) return name;
  }
  return '';
}

function normalizeEmail_(value) {
  var e = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e) ? e : '';
}

function asDate_(value) {
  if (value instanceof Date && !isNaN(value)) return value;
  if (!value) return null;
  var d = new Date(value);
  return isNaN(d) ? null : d;
}

/* One form tab → events. `fromRow` is 1-based (2 = first response). */
function formEvents_(ss, tabName, kind, fromRow) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() < 2) return {events: [], lastRow: sheet ? sheet.getLastRow() : 0, missing: !sheet};
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var emailCol = headers.findIndex(function (h) { return /^Wisc Email$/i.test(h); });
  if (emailCol < 0) emailCol = headers.findIndex(function (h) { return /email/i.test(h); });
  var tsCol = headers.findIndex(function (h) { return /^Timestamp$/i.test(h); });
  if (emailCol < 0 || tsCol < 0) return {events: [], lastRow: lastRow, unreadable: true};
  var topicCols = [];
  if (kind === 'topic_form') {
    headers.forEach(function (h, i) {
      var m = h.match(/responding to a Spill about (.+?)\?/i);
      if (m) topicCols.push({index: i, topic: m[1].trim()});
    });
  }
  var uploadCols = [];
  if (kind === 'onboarding_form') {
    Object.keys(SPILL_ONBOARDING_UPLOADS).forEach(function (k) {
      var i = headers.findIndex(function (h) { return SPILL_ONBOARDING_UPLOADS[k].test(h); });
      if (i >= 0) uploadCols.push({index: i, kind: k});
    });
  }
  var events = [];
  for (var r = Math.max(2, fromRow || 2); r <= lastRow; r += 1) {
    var row = values[r - 1];
    var email = normalizeEmail_(row[emailCol]);
    var at = asDate_(row[tsCol]);
    if (!email || !at) continue;
    var event = {
      sourceEventId: 'admin:form:' + tabName + ':row:' + r + ':' + at.toISOString(),
      kind: kind, email: email, occurredAt: at.toISOString(), value: true, detail: {},
    };
    if (kind === 'topic_form') {
      var topics = {};
      topicCols.forEach(function (t) { if (String(row[t.index] || '').trim()) topics[t.topic] = String(row[t.index]).trim(); });
      event.detail.topics = topics;
    }
    // A form row's answers by heading: the application since 13.5.0, every form since 13.6.0, so SPILL
    // can file the response beside the ones filled in on SPILL. The evidence SPILL stores keeps none
    // of them (the backend drops detail.row before it stores the event).
    if (kind === 'application' || kind === 'topic_form' || kind === 'resource_form' || kind === 'onboarding_form') {
      event.detail.row = formRow_(headers, row);
    }
    events.push(event);
    // Each upload the response carries: the same response, so the same moment, and an id of its own.
    uploadCols.forEach(function (u) {
      if (!String(row[u.index] == null ? '' : row[u.index]).trim()) return;
      events.push({sourceEventId: event.sourceEventId + ':' + u.kind, kind: u.kind, email: email, occurredAt: event.occurredAt, value: true, detail: {}});
    });
  }
  return {events: events, lastRow: lastRow, carries: uploadCols.map(function (u) { return u.kind; })};
}

/* A form row's answers by heading, which SPILL reads as Import reads the downloaded tab (site/shared/application-import.mjs).
 * Long answers are cut as Import cuts them. */
function formRow_(headers, row) {
  var out = {};
  headers.slice(0, SPILL_SYNC.APPLICATION_COLUMNS).forEach(function (h, i) {
    var key = h.slice(0, 200);
    if (!key || Object.prototype.hasOwnProperty.call(out, key)) return;
    var v = row[i];
    if (v instanceof Date) v = isNaN(v) ? '' : v.toISOString();
    out[key] = String(v == null ? '' : v).slice(0, SPILL_SYNC.APPLICATION_CELL);
  });
  return out;
}

/* Batches of at most READINESS_BATCH events and READINESS_BATCH_CHARS of JSON, so a run of long application answers
 * still fits in one call each. */
function readinessBatches_(events) {
  var out = [];
  var batch = [];
  var size = 0;
  events.forEach(function (e) {
    var n = JSON.stringify(e).length;
    if (batch.length && (batch.length >= SPILL_SYNC.READINESS_BATCH || size + n > SPILL_SYNC.READINESS_BATCH_CHARS)) { out.push(batch); batch = []; size = 0; }
    batch.push(e);
    size += n;
  });
  if (batch.length) out.push(batch);
  return out;
}

/* Training Check-In rows that are checked in and stamped. Un-checking is sent by the edit handler
 * at the moment it happens (Menu.gs), because a sheet scan cannot know when a tick was removed. */
function trainingEvents_(ss) {
  var sheet = ss.getSheetByName(SPILL_SYNC.TRAINING_SHEET);
  if (!sheet || sheet.getLastRow() < SPILL_SYNC.TRAINING_DATA_ROW) return [];
  var lastCol = Math.max(sheet.getLastColumn(), 7);
  var headers = sheet.getRange(SPILL_SYNC.TRAINING_HEADER_ROW, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
  var iEmail = headers.indexOf('Wisc Email');
  var iCheck = headers.indexOf('Check-In');
  var iAt = headers.indexOf('Checked In At');
  var iSession = headers.indexOf('Attending Session');
  if (iEmail < 0 || iCheck < 0 || iAt < 0) return [];
  var count = sheet.getLastRow() - SPILL_SYNC.TRAINING_DATA_ROW + 1;
  var values = sheet.getRange(SPILL_SYNC.TRAINING_DATA_ROW, 1, count, lastCol).getValues();
  var events = [];
  values.forEach(function (row) {
    var email = normalizeEmail_(row[iEmail]);
    var checked = row[iCheck] === true || /^(true|t|yes)$/i.test(String(row[iCheck]));
    var at = asDate_(row[iAt]);
    if (!email || !checked || !at) return;
    events.push({sourceEventId: 'membership:checkin:' + email + ':' + at.toISOString(), kind: 'training_attendance', email: email,
      occurredAt: at.toISOString(), value: true, detail: {session: iSession >= 0 ? String(row[iSession] || '') : ''}});
  });
  return events;
}

function queuePendingEvents_(events) {
  var props = PropertiesService.getScriptProperties();
  var list = readPendingEvents_().concat(events);
  if (list.length > SPILL_SYNC.PENDING_EVENTS_LIMIT) {
    /* The queue is capped by what Script Properties can hold (~9 KB a value). What falls off
     * is recorded first — who the event was for and when it happened, kept in
     * SPILL_PENDING_DROPPED with a running total — and Health names the addresses, so
     * Membership can re-tick those rows. Nothing leaves the queue unrecorded (13.7.0). The
     * count is written before the record, and the record is trimmed to its character budget
     * and written behind a guard, so keeping the record can never break the queue itself. */
    var dropped = list.slice(0, list.length - SPILL_SYNC.PENDING_EVENTS_LIMIT);
    props.setProperty(SPILL_PROP.PENDING_DROPPED_COUNT, String((Number(props.getProperty(SPILL_PROP.PENDING_DROPPED_COUNT)) || 0) + dropped.length));
    var record = readDroppedPendingEvents_();
    var stamp = new Date().toISOString();
    dropped.forEach(function (ev) {
      record.push({email: String(ev && ev.email || ''), occurredAt: String(ev && ev.occurredAt || ''), droppedAt: stamp});
    });
    while (record.length > 1 && JSON.stringify(record).length > SPILL_SYNC.PENDING_DROPPED_CHARS) record.shift();
    try { props.setProperty(SPILL_PROP.PENDING_DROPPED, JSON.stringify(record)); } catch (ignored) {}
    list = list.slice(-SPILL_SYNC.PENDING_EVENTS_LIMIT);
  }
  props.setProperty(SPILL_PROP.PENDING_EVENTS, JSON.stringify(list));
}

function readPendingEvents_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(SPILL_PROP.PENDING_EVENTS) || '[]'); } catch (ignored) { return []; }
}

function readDroppedPendingEvents_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(SPILL_PROP.PENDING_DROPPED) || '[]'); } catch (ignored) { return []; }
}

/**
 * Collect and send evidence. Incremental (rows after each tab's high-water mark) on every run, and a
 * full rescan once a day so an edited response is picked up, and on the first run of a new version so what it
 * newly reads in old rows is sent at once; the backend ignores repeats.
 */
function pushReadinessEvents_(options) {
  var opts = options || {};
  var props = PropertiesService.getScriptProperties();
  var lastFull = asDate_(props.getProperty(SPILL_PROP.LAST_FULL_SCAN));
  var full = opts.full === true || !lastFull || (Date.now() - lastFull.getTime()) > SPILL_SYNC.READINESS_FULL_SCAN_HOURS * 3600000
    || props.getProperty(SPILL_PROP.FULL_SCAN_VERSION) !== SPILL_SYNC.VERSION;
  var pending = readPendingEvents_();
  var events = pending.slice();
  var marks = {};
  var notes = [];
  var carried = {};   // kinds Data Onboarding's columns supply, so a missing tab of their own is no problem

  var admin = openWorkbook_('ADMIN');
  var map = readinessTabMap_();
  Object.keys(map).forEach(function (kind) {
    var tab = map[kind] || (SPILL_READINESS_DETECT[kind] ? detectFormTab_(admin, SPILL_READINESS_DETECT[kind]) : '');
    if (!tab) { if (!carried[kind]) notes.push(kind + ': no tab found'); return; }
    var hwm = Number(props.getProperty(SPILL_PROP.HWM_PREFIX + tab) || 0);
    var res = formEvents_(admin, tab, kind, full ? 2 : hwm + 1);
    if (res.missing) notes.push(kind + ': tab "' + tab + '" not found');
    if (res.unreadable) notes.push(kind + ': tab "' + tab + '" has no Timestamp or email column');
    events = events.concat(res.events);
    (res.carries || []).forEach(function (k) { carried[k] = true; });
    marks[tab] = res.lastRow;
  });
  if (full) {
    try { events = events.concat(trainingEvents_(openWorkbook_('MEMBERSHIP'))); } catch (err) { notes.push('training: ' + spillSafeError_(err)); }
  }

  var tally = {sent: 0, applied: 0, duplicate: 0, held_unlinked: 0, rejected: 0, applications: 0, full: full, notes: notes};
  readinessBatches_(events).forEach(function (batch) {
    var res2 = spillCall_('readiness.events', {events: batch});
    if (!res2.ok) throw new Error('readiness.events refused (' + (res2.code || res2.httpStatus) + ')');
    tally.sent += batch.length;
    tally.applications += Number(res2.applications || 0);
    (res2.results || []).forEach(function (r) { if (tally[r.status] !== undefined) tally[r.status] += 1; });
  });
  // Only after every batch was accepted do the marks move and the pending queue clear.
  Object.keys(marks).forEach(function (tab) { props.setProperty(SPILL_PROP.HWM_PREFIX + tab, String(marks[tab])); });
  if (pending.length) props.deleteProperty(SPILL_PROP.PENDING_EVENTS);
  if (full) {
    props.setProperty(SPILL_PROP.LAST_FULL_SCAN, new Date().toISOString());
    props.setProperty(SPILL_PROP.FULL_SCAN_VERSION, SPILL_SYNC.VERSION);
  }
  return tally;
}
