/* projcsv.mjs — PROJECT DASHBOARD import: one parser/stager behind Settings import, the admin guide
 * and the full import form (PROJECT-DASHBOARD batch 3). Pure: text in, staged rows and a report out.
 * The Mock in repo/assets/js/app.js restates it; ops/suite_projects.mjs holds both to the acceptance
 * case from the plan.
 *
 * THE RULES IT KEEPS. A header may sit below metadata rows and is found, not assumed. Nameless rows
 * are counted and skipped, never imported. Yearless dates use the caller's explicitly confirmed year
 * and are flagged as yearless until confirmed. Recognised statuses are preserved exactly; a blank
 * status becomes Draft; an unknown status keeps its source text under a flag. Content Type and Type
 * are both retained as provenance and mapped to the one Format through a reviewed candidate mapping —
 * a disagreement is a flag, and neither value is discarded. A File cell holding one clear URL stages
 * that URL as the output; a plain label stays a label with a missing-URL flag; several URLs are
 * flagged for a later choice. Links inside Description or Comments are listed as references and are
 * never promoted to the deliverable. Assignee text is preserved whole — initials, slashes and
 * tentative notes are never split or guessed; matching to accounts is a separate confirmed step.
 * Nothing here fabricates a timestamp, a link or an identity.
 */
import { projStatusFromWord, projFormatFromWord, projValidUrl } from "./projcore.mjs";

export const PROJ_IMPORT_MAX_ROWS = 500;

/* The separator is read from the text, not assumed: a .csv file arrives comma-separated, and a
   copy taken straight from a spreadsheet arrives tab-separated. The first twenty lines vote — a
   line counts for the separator it carries outside quotes — and tabs must strictly outnumber
   commas before the text is read as tabs, so every comma text that reads today reads identically.
   One separator then serves the whole text, as it does in both sources. */
function projDelimiter(s) {
  let inQ = false, cellEmpty = true, lines = 0, tabLines = 0, commaLines = 0, tabs = 0, commas = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') { if (s[i + 1] === '"') i++; else inQ = false; }
      continue;
    }
    if (ch === '"' && cellEmpty) { inQ = true; cellEmpty = false; continue; }
    if (ch === "\t" || ch === ",") { if (ch === "\t") tabs++; else commas++; cellEmpty = true; continue; }
    if (ch === "\n") {
      if (tabs) tabLines++;
      if (commas) commaLines++;
      tabs = 0; commas = 0; cellEmpty = true;
      if (++lines >= 20) return tabLines > commaLines ? "\t" : ",";
      continue;
    }
    if (ch === "\r") continue;
    cellEmpty = false;
  }
  if (tabs) tabLines++;
  if (commas) commaLines++;
  return tabLines > commaLines ? "\t" : ",";
}

/* A small CSV reader. An unterminated quote is a malformed file: the whole parse fails, because a
   half-read export must never be confirmed. Returns logical rows (a quoted cell may span lines). */
export function projParseCsv(text) {
  const s = String(text == null ? "" : text);
  const delim = projDelimiter(s);
  const rows = [];
  let row = [], cell = "", inQ = false, cellStarted = false;
  const pushCell = () => { row.push(cell); cell = ""; cellStarted = false; };
  const pushRow = () => { pushCell(); rows.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQ = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && !cellStarted && cell === "") { inQ = true; cellStarted = true; continue; }
    if (ch === delim) { pushCell(); continue; }
    if (ch === "\r") continue;
    if (ch === "\n") { pushRow(); continue; }
    cell += ch; cellStarted = true;
  }
  if (inQ) return { ok: false, error: "malformed" };
  if (cell !== "" || row.length) pushRow();
  return { ok: true, rows };
}

/* Name is ANCHORED (audit R-8): the old unanchored "event"/"program" let an "Event Date"
   header claim the Name slot, so items were named after their dates and the real Name column
   was dropped. A header that also says "date" is a date column, never a name. */
const HEADER_WORDS = [
  [/^name$|^events?( name)?$|^programs?( name)?$/, "name"],
  [/post date|date/, "postDate"],
  [/^status$/, "status"],
  [/^who$|who is|assigned|owner/, "who"],
  [/content type/, "contentType"],
  [/^type$/, "type"],
  [/category/, "category"],
  [/description|info|details/, "description"],
  [/^file$|output|link/, "file"],
  [/comment/, "comments"],
  [/period|week/, "period"],
  [/example/, "example"],
];
export function projDetectHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const map = {};
    rows[i].forEach((cell, j) => {
      const w = String(cell || "").trim().toLowerCase();
      if (!w) return;
      for (const [re, key] of HEADER_WORDS) if (re.test(w) && !(key in map)) { map[key] = j; break; }
    });
    if ("name" in map && ("postDate" in map || "status" in map)) return { rowIndex: i, map };
  }
  return null;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/* One source date word -> {date, yearless} or {invalid:true}. Never guesses a semester rollover. */
export function projParseDate(word, confirmedYear) {
  const w = String(word == null ? "" : word).trim();
  if (!w) return { date: null };
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w);
  if (m) return finish(+m[1], +m[2], +m[3], false);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(w);
  if (m) return finish(+m[3], +m[1], +m[2], false);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(w);
  if (m) return finish(2000 + +m[3], +m[1], +m[2], false);
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    if (!confirmedYear) return { date: null, yearless: true, pendingYear: true };
    return finish(confirmedYear, MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2], true);
  }
  m = /^([A-Za-z]{3,9})\.?-(\d{1,2})$/.exec(w);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    if (!confirmedYear) return { date: null, yearless: true, pendingYear: true };
    return finish(confirmedYear, MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2], true);
  }
  return { date: null, invalid: true };
}
function finish(y, mo, d, yearless) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return { date: null, invalid: true };
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return { date: null, invalid: true };
  const p = (n) => String(n).padStart(2, "0");
  return { date: `${y}-${p(mo)}-${p(d)}`, yearless: !!yearless };
}

const URL_RE = /https?:\/\/[^\s<>"')]+/g;
const urlsIn = (text) => (String(text || "").match(URL_RE) || []).map((u) => u.replace(/[.,;]+$/, ""));

/* Stage parsed rows. opts: {year (confirmed or null), formats, mapping (header map override)}.
   Returns {ok, headerRow (1-based logical), rows, report}. */
export function projStageImport(rows, opts = {}) {
  const det = opts.mapping ? { rowIndex: opts.headerIndex || 0, map: opts.mapping } : projDetectHeader(rows);
  if (!det) return { ok: false, error: "no-header" };
  const { map } = det;
  const get = (r, key) => (key in map ? String(r[map[key]] == null ? "" : r[map[key]]).trim() : "");
  const staged = [];
  const seenRows = new Set();
  const report = { named: 0, nameless: 0, byStatus: {}, yearless: 0, invalidDates: 0, unknownStatuses: 0,
                   usableUrls: 0, unlinkedLabels: 0, references: 0, formatConflicts: 0, blankDates: 0, duplicates: 0 };
  for (let i = det.rowIndex + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => String(c || "").trim())) continue;
    const name = get(r, "name");
    if (!name) { report.nameless++; continue; }
    if (staged.length >= PROJ_IMPORT_MAX_ROWS) break;
    const flags = [];
    const statusWord = get(r, "status");
    let status = projStatusFromWord(statusWord);
    if (status === null) { status = "draft"; report.unknownStatuses++; flags.push("unknown-status"); }
    const pd = projParseDate(get(r, "postDate"), opts.year || null);
    if (pd.invalid) { report.invalidDates++; flags.push("invalid-date"); }
    if (pd.pendingYear) flags.push("year-unconfirmed");
    if (pd.yearless) report.yearless++;
    if (!pd.date && !pd.invalid) { report.blankDates++; flags.push("blank-date"); }
    const legacyType = get(r, "type");
    const legacyContentType = get(r, "contentType");
    const fromType = projFormatFromWord(legacyType, opts.formats);
    const fromContent = projFormatFromWord(legacyContentType, opts.formats);
    let formatId = fromContent || fromType || "";
    if (fromType && fromContent && fromType !== fromContent) { formatId = ""; report.formatConflicts++; flags.push("format-conflict"); }
    if (!formatId && (legacyType || legacyContentType)) flags.push("format-unresolved");
    const fileText = get(r, "file");
    const fileUrls = urlsIn(fileText).filter(projValidUrl);
    let outputUrl = "", outputLabel = "", fileFlag = "";
    if (fileUrls.length === 1 && fileText.replace(fileUrls[0], "").trim().length <= 2) { outputUrl = fileUrls[0]; report.usableUrls++; }
    else if (fileUrls.length > 1) { fileFlag = "file-multiple-urls"; flags.push(fileFlag); }
    else if (fileText) { outputLabel = fileText; fileFlag = "file-unlinked"; flags.push(fileFlag); report.unlinkedLabels++; }
    const references = [...new Set([...urlsIn(get(r, "description")), ...urlsIn(get(r, "comments"))])].filter(projValidUrl);
    if (references.length) report.references++;
    const whoText = get(r, "who");
    if (whoText) flags.push("assignee-unresolved");
    report.named++;
    report.byStatus[status] = (report.byStatus[status] || 0) + 1;
    /* A repeated row in one file is flagged and counted, never silently staged twice over
       (audit R-9); the preview's report carries the count. */
    const dupeKey = [name, pd.date || get(r, "postDate"), statusWord, whoText].join("\u0001");
    if (seenRows.has(dupeKey)) { report.duplicates++; flags.push("duplicate-row"); } else seenRows.add(dupeKey);
    staged.push({
      sourceRow: i + 1, name: name.slice(0, 160), postDate: pd.date, dateWord: get(r, "postDate"), status, statusWord,
      whoText, formatId, legacyType, legacyContentType,
      categoryWord: get(r, "category"), description: get(r, "description").slice(0, 4000),
      comments: get(r, "comments").slice(0, 2000), outputUrl, outputLabel, references,
      periodWord: get(r, "period"), flags,
    });
  }
  return { ok: true, headerRow: det.rowIndex + 1, rows: staged, report };
}
