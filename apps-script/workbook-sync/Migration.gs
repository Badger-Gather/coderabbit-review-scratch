/**
 * One-time cut-over from the v12.1.2 workbooks (docs/MIGRATION-AND-RECOVERY.md).
 *
 *   1. inspectForMigration()        read-only report: counts, highest IDs, open SPILLs, settings
 *   2. migrateSequences(false)      dry run; then migrateSequences(true) to apply
 *   3. migrateSupporters(false)     dry run; then migrateSupporters(true) to apply
 *
 * Steps 2 and 3 need the scope `migration:import` on this project's key for the duration of the
 * cut-over only (add it to the key's scopes in SPILL_SERVICE_KEYS, run, then remove it). Nothing here
 * edits a workbook, and no SPILLer address is read or sent: only SSIDs, supporter addresses, dates and
 * counts leave the Administration workbook.
 */

var MIGRATION_ADMIN_HEADER_ROW = 7;

function migrationTable_(spreadsheetId, sheetName, headerRow) {
  var sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(sheetName);
  if (!sheet) return {headers: [], rows: []};
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= headerRow || !lastCol) return {headers: [], rows: []};
  var values = sheet.getRange(headerRow, 1, lastRow - headerRow + 1, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var rows = values.slice(1).map(function (row) {
    var o = {};
    headers.forEach(function (h, i) { if (h) o[h] = row[i]; });
    return o;
  }).filter(function (o) { return Object.keys(o).some(function (k) { return String(o[k] || '').trim() !== ''; }); });
  return {headers: headers, rows: rows};
}

function migrationSettings_(spreadsheetId) {
  var sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('Settings');
  var out = {};
  if (!sheet || !sheet.getLastRow()) return out;
  sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues().forEach(function (r) {
    var k = String(r[0] || '').trim();
    if (k) out[k] = r[1];
  });
  return out;
}

function migrationNumber_(id, format) {
  var m = String(format || '').match(/^(.*)\{(0+)\}(.*)$/);
  if (!m) { var d = String(id || '').match(/(\d+)\D*$/); return d ? Number(d[1]) : 0; }
  var s = String(id || '');
  if (s.indexOf(m[1]) !== 0 || s.slice(s.length - m[3].length) !== m[3]) return 0;
  var n = Number(s.slice(m[1].length, s.length - m[3].length));
  return isFinite(n) ? n : 0;
}

function migrationIso_(v) {
  if (v instanceof Date && !isNaN(v)) return v.toISOString();
  if (!v) return null;
  var d = new Date(v);
  return isNaN(d) ? null : d.toISOString();
}

/** Read-only: what the cut-over will find. Logs and returns the report. */
function inspectForMigration() {
  var ops = migrationSettings_(SPILL_SYNC.CONFIDENTIAL_ID);
  var admin = migrationSettings_(SPILL_SYNC.ADMIN_ID);
  var spills = migrationTable_(SPILL_SYNC.CONFIDENTIAL_ID, '_DATA Spills', MIGRATION_ADMIN_HEADER_ROW).rows;
  var supporters = migrationTable_(SPILL_SYNC.ADMIN_ID, '_DATA Supporters', MIGRATION_ADMIN_HEADER_ROW).rows;
  var years = migrationTable_(SPILL_SYNC.ADMIN_ID, '_DATA Supporter Years', MIGRATION_ADMIN_HEADER_ROW).rows;
  var format = String(ops['Spill ID Format'] || '');
  var currentYear = String(admin['Current Program Year'] || '');
  var maxSpill = 0, open = [], unparsed = 0;
  spills.forEach(function (r) {
    var id = String(r['Spill ID'] || '').trim();
    if (!id) return;
    var n = migrationNumber_(id, format);
    if (!n) unparsed += 1;
    maxSpill = Math.max(maxSpill, n);
    var status = String(r['Workflow Status'] || '').toUpperCase();
    if (['COMPLETE', 'CLOSED', 'VOID'].indexOf(status) === -1) open.push(id);
  });
  var maxSsid = 0;
  supporters.forEach(function (r) { var m = String(r['SSID'] || '').match(/^#(\d+)$/); if (m) maxSsid = Math.max(maxSsid, Number(m[1])); });
  var report = {
    spillIdFormat: format, nextSpillSetting: ops['Next Spill Sequence'], highestSpillNumber: maxSpill, spillRows: spills.length,
    spillIdsNotMatchingFormat: unparsed, openSpills: open.length, openSpillIds: open.slice(0, 50),
    nextSsidSetting: admin['Next SSID'], highestSsid: maxSsid, supporters: supporters.length,
    currentProgramYear: currentYear,
    supporterYearRowsThisYear: years.filter(function (y) { return String(y['Program Year']) === currentYear; }).length,
    activeThisYear: years.filter(function (y) { return String(y['Program Year']) === currentYear && /^active$/i.test(String(y['Annual Status'])); }).length,
    proposedNextSpill: Math.max(Number(ops['Next Spill Sequence']) || 0, maxSpill + 1),
    proposedNextSsid: Math.max(Number(admin['Next SSID']) || 0, maxSsid + 1),
  };
  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

/** Carry the counters forward. Pass true to apply; anything else is a dry run. */
function migrateSequences(apply) {
  var r = inspectForMigration();
  if (r.openSpills && apply === true) throw new Error(r.openSpills + ' legacy SPILL(s) are still open. Finish them in the old workflow before the cut-over.');
  var reply = spillCall_('migration.setSequences', {
    spillFormat: r.spillIdFormat || undefined, nextSpill: r.proposedNextSpill, nextSsid: r.proposedNextSsid, dryRun: apply !== true,
  });
  Logger.log(JSON.stringify(reply, null, 2));
  return reply;
}

/** Send every permanent SSID with its current-year record. Pass true to apply. */
function migrateSupporters(apply) {
  var admin = migrationSettings_(SPILL_SYNC.ADMIN_ID);
  var currentYear = String(admin['Current Program Year'] || '');
  var supporters = migrationTable_(SPILL_SYNC.ADMIN_ID, '_DATA Supporters', MIGRATION_ADMIN_HEADER_ROW).rows;
  var years = migrationTable_(SPILL_SYNC.ADMIN_ID, '_DATA Supporter Years', MIGRATION_ADMIN_HEADER_ROW).rows;
  var yearBySsid = {};
  years.forEach(function (y) { if (String(y['Program Year']) === currentYear && y['SSID']) yearBySsid[String(y['SSID'])] = y; });
  var rows = supporters.filter(function (s) { return /^#\d+$/.test(String(s['SSID'] || '')); }).map(function (s) {
    var y = yearBySsid[String(s['SSID'])] || {};
    return {
      ssid: String(s['SSID']), email: String(s['Wisc Email'] || '').trim().toLowerCase(),
      originalStartDate: migrationIso_(s['Original Start Date']), originalApplicationDate: migrationIso_(s['Original Application Date']),
      originalTrainingDate: migrationIso_(s['Original Training Date']), permanentStatus: String(s['Permanent Status'] || ''),
      recordStatus: String(s['Record Status'] || ''),
      year: {
        annualStatus: String(y['Annual Status'] || s['Current Annual Status'] || ''), availability: String(y['Availability'] || ''),
        participation: String(y['Participation Type'] || ''), responsesThisYear: Number(y['Responses This Program Year'] || 0),
        lastResponseAt: migrationIso_(y['Last Response This Program Year'] || s['Last Response Date']),
      },
    };
  });
  var totals = {batches: 0, imported: 0, alreadyImported: 0, yearRowsAdded: 0, unmatched: [], conflicts: [], invalid: []};
  for (var i = 0; i < rows.length; i += 200) {
    var reply = spillCall_('migration.importSupporters', {rows: rows.slice(i, i + 200), dryRun: apply !== true});
    if (!reply.ok) throw new Error('Import refused: ' + (reply.code || 'unknown') + ' ' + (reply.message || ''));
    totals.batches += 1;
    totals.imported += reply.imported; totals.alreadyImported += reply.alreadyImported; totals.yearRowsAdded += reply.yearRowsAdded;
    totals.unmatched = totals.unmatched.concat(reply.unmatched); totals.conflicts = totals.conflicts.concat(reply.conflicts); totals.invalid = totals.invalid.concat(reply.invalid);
  }
  totals.dryRun = apply !== true;
  Logger.log(JSON.stringify(totals, null, 2));
  return totals;
}
