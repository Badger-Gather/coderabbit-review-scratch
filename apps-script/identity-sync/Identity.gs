/**
 * The restricted identity workbook: creation, sync, purge enforcement and the purge ledger.
 * Addresses are written only to the "Submitter Email" column and never to a log line.
 */

/** Create the restricted workbook once (or confirm the existing one). Prints its id; do not share it. */
function createIdentityWorkbook() {
  var props = PropertiesService.getScriptProperties();
  var existing = props.getProperty(SPILL_ID_PROP.WORKBOOK);
  if (existing) {
    var current;
    try { current = SpreadsheetApp.openById(existing); }
    catch (err) {
      throw new Error('IDENTITY_WORKBOOK_ID is set but this account cannot open it. Fix the access instead of creating a second copy.');
    }
    ensureIdentityTabs_(current);
    Logger.log('Identity workbook already set up (id held in IDENTITY_WORKBOOK_ID).');
    return {created: false, id: existing};
  }
  var ss = SpreadsheetApp.create(SPILL_ID.WORKBOOK_NAME);
  var first = ss.getSheets()[0];
  first.setName(SPILL_ID.IDENTITY_TAB);
  ensureIdentityTabs_(ss);
  props.setProperty(SPILL_ID_PROP.WORKBOOK, ss.getId());
  Logger.log('Created "' + SPILL_ID.WORKBOOK_NAME + '" with id ' + ss.getId() + '. It is visible only to this account until you share it — share it only with confirmed Response Coordinators (see docs/APPS-SCRIPT-INSTALL.md).');
  return {created: true, id: ss.getId()};
}

function ensureIdentityTabs_(ss) {
  [[SPILL_ID.IDENTITY_TAB, SPILL_ID.IDENTITY_HEADERS], [SPILL_ID.LEDGER_TAB, SPILL_ID.LEDGER_HEADERS]].forEach(function (pair) {
    var sheet = ss.getSheetByName(pair[0]) || ss.insertSheet(pair[0]);
    if (sheet.getLastRow() < 1) sheet.getRange(1, 1, 1, pair[1].length).setValues([pair[1].slice()]);
    try { sheet.setFrozenRows(1); } catch (ignored) {}
    var protections = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    if (!protections.length) {
      var p = sheet.protect();
      p.setDescription('Managed by Badger SPILL Identity Sync — edits are overwritten');
      p.setWarningOnly(true);
    }
  });
}

function identityWorkbook_() {
  var id = PropertiesService.getScriptProperties().getProperty(SPILL_ID_PROP.WORKBOOK);
  if (!id) throw new Error('IDENTITY_WORKBOOK_ID is not set. Run createIdentityWorkbook() first.');
  var ss = SpreadsheetApp.openById(id);
  ensureIdentityTabs_(ss);
  return ss;
}

/** The SPILL IDs the sheet already shows as purged: tombstones an earlier sync enforced. */
function purgedSetOf_(table) {
  var set = {};
  table.rows.forEach(function (row) {
    var spillId = String(row[0] || '').trim();
    if (spillId && row[3] === SPILL_ID.PURGED_LABEL) set[spillId] = true;
  });
  return set;
}

/**
 * Tombstones as a set of SPILL IDs, merged into `baseSet`: only the delta past `fromCursor` is
 * fetched (13.1.0; the backend serves tombstones by the same sequence as the pull). The stored
 * tombstone cursor is NOT moved here — the caller moves it once the merged set has been enforced,
 * so a run that fails midway fetches the same delta again rather than losing a tombstone. A reply
 * with no cursor (an older backend) is the whole table, as before, and reports cursor null.
 */
function fetchTombstones_(baseSet, fromCursor) {
  var set = baseSet || {};
  var cursor = fromCursor !== undefined ? String(fromCursor) : (PropertiesService.getScriptProperties().getProperty(SPILL_ID_PROP.TOMBSTONE_CURSOR) || '0');
  var advanced = null;
  for (var page = 0; page < SPILL_ID.MAX_PAGES; page += 1) {
    var res = spillCall_('identity.tombstones', {cursor: cursor});
    if (!res.ok) throw new Error('identity.tombstones refused (' + (res.code || res.httpStatus) + ')');
    (res.purged || []).forEach(function (t) { if (t && t.spillId) set[String(t.spillId)] = true; });
    if (res.cursor === undefined || res.cursor === null) return {set: set, cursor: null};
    cursor = String(res.cursor);
    advanced = cursor;
    if (!res.more) break;
  }
  return {set: set, cursor: advanced};
}

function readIdentityTable_(sheet) {
  var headers = SPILL_ID.IDENTITY_HEADERS.slice();
  var lastRow = sheet.getLastRow();
  var rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
  var index = {};
  rows.forEach(function (r, i) { var k = String(r[0] || '').trim(); if (k) index[k] = i; });
  return {headers: headers, rows: rows, index: index};
}

function writeIdentityTable_(sheet, table) {
  sheet.getRange(1, 1, 1, table.headers.length).setValues([table.headers.slice()]);
  if (table.rows.length) sheet.getRange(2, 1, table.rows.length, table.headers.length).setValues(table.rows);
}

function asDate_(value) {
  if (!value) return '';
  var d = new Date(value);
  return isNaN(d) ? '' : d;
}

/**
 * Pull identity changes since the stored cursor and apply them. An address is written only for an
 * active mapping whose SPILL ID is NOT tombstoned; anything else clears the address and says
 * "Identity mapping purged". A refused address is reported back in the ack's errors.
 * Fail closed (13.2.0): a page is checked whole before any of it is applied. A pull that answers
 * in error, an entry with an unknown status, or an "active" entry carrying no address (the shape
 * an undecryptable mapping would take) stops the sync — no row is written, the batch is not
 * acked, and neither cursor moves, so the same page is pulled again once the fault is fixed.
 */
function syncIdentity() {
  if (!identitySyncEnabled_()) {
    Logger.log('Badger SPILL: SPILL_IDENTITY_SYNC_ENABLED is not "true"; nothing synced.');
    return {skipped: 'disabled'};
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return {skipped: 'locked'};
  var props = PropertiesService.getScriptProperties();
  try {
    var ss = identityWorkbook_();
    var sheet = ss.getSheetByName(SPILL_ID.IDENTITY_TAB);
    var table = readIdentityTable_(sheet);
    var fetched = fetchTombstones_(purgedSetOf_(table));
    var tomb = fetched.set;
    var cursor = props.getProperty(SPILL_ID_PROP.CURSOR) || null;
    var applied = 0;
    var refused = 0;
    for (var page = 0; page < SPILL_ID.MAX_PAGES; page += 1) {
      var res = spillCall_('identity.pull', {cursor: cursor, limit: SPILL_ID.PAGE});
      if (!res.ok) throw new Error('identity.pull refused (' + (res.code || res.httpStatus) + ')');
      /* Fail closed: check the whole page before applying any of it. An entry whose status is
       * neither "active" nor "purged", or an "active" entry with no address, is a mapping the
       * backend could not read — never a purge. Throwing here leaves the sheet, the ack and
       * both cursors untouched for this page. */
      (res.changes || []).forEach(function (ch) {
        var st = ch && ch.status;
        if (st !== 'active' && st !== 'purged') throw new Error('identity.pull returned an entry with an unknown status; sync stopped, nothing on this page applied');
        if (st === 'active' && !ch.email) throw new Error('identity.pull returned an active mapping with no address; sync stopped, nothing on this page applied');
      });
      var errors = [];
      (res.changes || []).forEach(function (ch) {
        var spillId = String(ch.spillId || '').trim();
        if (!spillId) return;
        var at = table.index[spillId];
        if (at === undefined) {
          table.rows.push([spillId, '', '', '', '']);
          at = table.rows.length - 1;
          table.index[spillId] = at;
        }
        var row = table.rows[at];
        row[1] = asDate_(ch.receivedAt) || row[1];
        if (ch.status === 'active' && ch.email && !tomb[spillId]) {
          row[2] = String(ch.email);
          row[3] = SPILL_ID.ACTIVE_LABEL;
        } else {
          if (ch.status === 'active' && ch.email && tomb[spillId]) {
            refused += 1;
            errors.push({key: spillId, message: 'address refused: this SPILL ID has a purge tombstone'});
          }
          row[2] = '';
          row[3] = SPILL_ID.PURGED_LABEL;
        }
        row[4] = new Date();
        applied += 1;
      });
      writeIdentityTable_(sheet, table);
      var ack = spillCall_('identity.ack', {cursor: res.cursor, appliedCount: (res.changes || []).length, errors: errors});
      if (!ack.ok) throw new Error('identity.ack refused (' + (ack.code || ack.httpStatus) + ')');
      cursor = res.cursor;
      props.setProperty(SPILL_ID_PROP.CURSOR, String(cursor));
      if (!res.more) break;
    }
    var cleared = enforcePurgesOn_(sheet, tomb);
    /* The tombstone cursor moves only now: the merged set has been enforced on the sheet, so the
     * delta it came from never needs fetching again. Moving it earlier could lose a tombstone. */
    if (fetched.cursor !== null) props.setProperty(SPILL_ID_PROP.TOMBSTONE_CURSOR, fetched.cursor);
    var ledger = syncLedgerOn_(ss);
    props.setProperty(SPILL_ID_PROP.LAST_SYNC, new Date().toISOString());
    props.deleteProperty(SPILL_ID_PROP.LAST_ERROR);
    try { spillHeartbeat_(SPILL_ID.PROJECT, SPILL_ID.VERSION, spillTriggerCounts_()); } catch (ignored) {}
    return {applied: applied, refused: refused, cleared: cleared, ledger: ledger, cursor: cursor};
  } catch (err) {
    props.setProperty(SPILL_ID_PROP.LAST_ERROR, new Date().toISOString() + ' ' + spillSafeError_(err));
    throw err;
  } finally {
    lock.releaseLock();
  }
}

function enforcePurgesOn_(sheet, tomb) {
  var table = readIdentityTable_(sheet);
  var cleared = 0;
  table.rows.forEach(function (row) {
    var spillId = String(row[0] || '').trim();
    if (!tomb[spillId]) return;
    if (String(row[2] || '') !== '' || row[3] !== SPILL_ID.PURGED_LABEL) {
      row[2] = '';
      row[3] = SPILL_ID.PURGED_LABEL;
      row[4] = new Date();
      cleared += 1;
    }
  });
  if (cleared) writeIdentityTable_(sheet, table);
  return cleared;
}

/**
 * Clear any address on a tombstoned row. Run after restoring the identity workbook from a copy or
 * version history, before anyone uses it; syncIdentity() also runs it every time.
 */
function enforcePurges() {
  var sheet = identityWorkbook_().getSheetByName(SPILL_ID.IDENTITY_TAB);
  /* A restore is owed the whole table, not the delta past the stored cursor: fetch from the start.
   * The stored cursor is left alone; the next sync still advances it past what it enforces. */
  var fetched = fetchTombstones_(purgedSetOf_(readIdentityTable_(sheet)), '0');
  var cleared = enforcePurgesOn_(sheet, fetched.set);
  Logger.log('enforcePurges: cleared ' + cleared + ' row(s).');
  return {cleared: cleared};
}

function syncLedgerOn_(ss) {
  var props = PropertiesService.getScriptProperties();
  var sheet = ss.getSheetByName(SPILL_ID.LEDGER_TAB);
  var lastRow = sheet.getLastRow();
  var existing = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, SPILL_ID.LEDGER_HEADERS.length).getValues() : [];
  var byId = {};
  var order = [];
  existing.forEach(function (r) {
    var id = String(r[0] || '').trim();
    if (id && !byId[id]) { byId[id] = r; order.push(id); }
  });
  /* Only the delta past the stored cursor is fetched (13.1.0), merged by purge ID; a cursor held
   * against an empty sheet means the sheet was replaced, so the whole ledger is fetched again. A
   * reply with no cursor (an older backend) is the whole ledger, as before. */
  var stored = props.getProperty(SPILL_ID_PROP.LEDGER_CURSOR);
  var cursor = stored && existing.length ? stored : '0';
  var advanced = null;
  for (var page = 0; page < SPILL_ID.MAX_PAGES; page += 1) {
    var res = spillCall_('identity.ledger', {cursor: cursor});
    if (!res.ok) throw new Error('identity.ledger refused (' + (res.code || res.httpStatus) + ')');
    (res.purges || []).forEach(function (p) {
      var id = String(p.purgeId || '');
      if (!id) return;
      if (!byId[id]) order.push(id);
      byId[id] = [id, asDate_(p.performedAt), Number(p.caseCount) || 0, (p.spillIds || []).join(', ')];
    });
    if (res.cursor === undefined || res.cursor === null) { advanced = null; break; }
    cursor = String(res.cursor);
    advanced = cursor;
    if (!res.more) break;
  }
  var rows = order.map(function (id) { return byId[id]; });
  rows.sort(function (a, b) { return new Date(a[1]) - new Date(b[1]); });
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, SPILL_ID.LEDGER_HEADERS.length).clearContent();
  sheet.getRange(1, 1, 1, SPILL_ID.LEDGER_HEADERS.length).setValues([SPILL_ID.LEDGER_HEADERS.slice()]);
  if (rows.length) sheet.getRange(2, 1, rows.length, SPILL_ID.LEDGER_HEADERS.length).setValues(rows);
  /* The ledger cursor moves only after the sheet holds the merge, so a failed write is retried
   * with the same delta rather than skipped. */
  if (advanced !== null) props.setProperty(SPILL_ID_PROP.LEDGER_CURSOR, advanced);
  return rows.length;
}

/** The non-identifying purge ledger, used by a database restore to reapply purges. */
function syncLedger() {
  return syncLedgerOn_(identityWorkbook_());
}

/** Forget the cursors so the next sync rewrites every row from the backend. */
function recoverIdentitySync() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty(SPILL_ID_PROP.CURSOR);
  props.deleteProperty(SPILL_ID_PROP.TOMBSTONE_CURSOR);
  props.deleteProperty(SPILL_ID_PROP.LEDGER_CURSOR);
  return {cursorReset: true};
}
