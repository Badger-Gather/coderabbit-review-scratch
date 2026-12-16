/* csv.mjs — one CSV reader and one CSV writer for the whole backend.
 *
 * Written 1 August 2026, when the second dataset needed a file round trip. The resource
 * importer had its own parser and its own quoter inside content.mjs; a second copy inside
 * events.mjs would have been the fourth time this repo paid for a duplicated definition, and
 * the failure mode is specific and nasty: two parsers that disagree about a quoted field mean
 * a file that imports cleanly on one screen and mangles a row on another.
 *
 * The rule these carry: a CSV cell is quoted when it contains a comma, a quotation mark or a
 * newline, and a quotation mark inside a quoted cell is DOUBLED. `JSON.stringify` is not a CSV
 * quoter — it escapes a quotation mark as \" — and using it produced a file that read as the
 * parser being broken. That mistake was made in this repo's own test suite on the day this
 * file was written.
 */

/* DATA-005, 28 August 2026 — A CELL MAY NOT START A FORMULA.
 *
 * Confirmed on the rig: `adminRosterExport` returned a fun fact of `=1+2` unescaped. A member
 * types `=HYPERLINK("http://evil","click")` into any free-text field they own — fun fact,
 * majors, a shoutout, an event description — a director downloads the roster, the edit log, the
 * training list or the events file, opens it in Excel or Numbers or Sheets, and the cell is a
 * FORMULA rather than text. The spreadsheet, not the site, is where it runs, and it runs as the
 * director. The roster carries phone numbers, Workday ids and payroll slots, so what is in reach
 * is real.
 *
 * THE DEFENCE IS A LEADING APOSTROPHE, which every major spreadsheet reads as "the rest of this
 * cell is text" and does not display. It is the remediation OWASP names for this class:
 * https://owasp.org/www-community/attacks/CSV_Injection
 *
 * FIVE CHARACTERS: `=` and `+` and `@` begin a formula; `-` begins one too (`-1+1` is an
 * expression); a leading tab or carriage return is stripped by the spreadsheet before it decides,
 * so it smuggles any of the other four past a test that only looks at the first character. The
 * honest cost of including `-`: a cell whose value is a negative number would import as text.
 * Nothing this site exports is a negative number — hours are counts, ids and slots are labels —
 * and getting that wrong is a formatting annoyance, while getting `=` wrong is a member's
 * payroll data in somebody else's hands.
 *
 * IT GOES HERE, INSIDE THE QUOTER, so it cannot be forgotten at a call site: every export on this
 * backend reaches a spreadsheet through this function. */
const FORMULA_START_RE = /^[=+\-@\t\r]/;

export const csvCell = (v) => {
  const raw = String(v == null ? "" : v);
  const t = FORMULA_START_RE.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/* DATA-005, THE WAY BACK IN — 29 August 2026, and it is the other half of the rule above.
 *
 * Every file this site writes is also a file it reads. The roster is exported, edited and
 * uploaded again — that round trip has its own suite, `ops/p13_rosterexport.mjs`, and its own
 * name on the screen. The start-of-year workbook is handed out, filled in and handed back. The
 * events file and the resources file both round-trip. So the apostrophe csvCell() adds for the
 * spreadsheet's benefit arrives back here, and nothing took it off: measured on the rig, an
 * Instagram handle of `@katiebell` was exported as `'@katiebell` and re-imported as
 * `'@katiebell` — stored, and shown to that member on their own profile as their handle.
 * It does not accumulate: an apostrophe is not itself a formula character, so the next export
 * leaves it alone. It is worse than that. One apostrophe that stays is now part of the member's
 * record, indistinguishable from something they typed, and the only way back is to notice and
 * retype it.
 *
 * EXACTLY ONE, AND ONLY WHERE csvCell() WOULD HAVE PUT ONE. The two functions are one rule read
 * in the two directions, so they share FORMULA_START_RE rather than each carrying a list.
 *
 * THE RESIDUAL, STATED RATHER THAN DISCOVERED: a value that a person genuinely typed beginning
 * with an apostrophe AND then a formula character — `'=x`, meant that way — loses the apostrophe
 * on a round trip. That is the cost of not asking the file where it came from, and it is the
 * right trade: the value it protects is a typing convention almost nobody means, and the value
 * it costs is every Instagram handle, every phone number beginning `+`, and every majors cell
 * reading `- none -` on this roster. The one importer that CAN tell — the notice wording
 * importer, which holds the stored text beside the uploaded one — keeps its own extra condition
 * and calls this for the rest (netlify/actions/content.mjs).
 *
 * IT IS NOT IN parseCsv(). A parser's job is to say what bytes the file holds; this says what a
 * value MEANS, which is the reader's job and belongs where a cell becomes a stored value — so
 * that the one importer with more information can decide differently. */
export const csvUncell = (v) => {
  const s = String(v == null ? "" : v);
  return s.charAt(0) === "'" && FORMULA_START_RE.test(s.slice(1)) ? s.slice(1) : s;
};

/* WHAT A READER ACTUALLY WANTS, and it is not quite csvUncell(). Every importer trims a cell —
 * a spreadsheet pads them — and trimming BEFORE the guard comes off is not the same as trimming
 * after: `'<tab>=1+2` survives the trim because the apostrophe is in front, and then hands back
 * a value with a leading tab that the same cell without the guard would have lost. Two of the
 * five guarded characters ARE whitespace, so the order is not a detail.
 * csvUncell() itself must not trim: the notice wording importer reads its cells untrimmed on
 * purpose (netlify/actions/content.mjs) because wording may legitimately end in a space. */
export const readCsvCell = (v) => csvUncell(String(v == null ? "" : v).trim()).trim();

/* Quoted fields and embedded newlines, written out rather than split(",") because a
   description with a comma in it is the normal case, not the edge one. A leading byte-order
   mark is stripped: Excel writes one and it silently corrupts the first column name, which
   presents as "That file has no id column" on a file that plainly has one. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  const s = String(text == null ? "" : text).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}

/* A header row plus one row per record, from a column list. Every caller wants the same
   thing and the two that existed had already drifted on how they render a boolean. */
export function toCsv(cols, records, render) {
  const out = [cols.join(",")];
  for (const rec of records || []) {
    out.push(cols.map((c) => csvCell(render ? render(rec, c) : rec[c])).join(","));
  }
  return out.join("\n");
}

/* The header, lower-cased and trimmed, plus a reader that returns "" for a column the file
   does not carry — so a partial spreadsheet is a partial edit rather than a partial record. */
export function headerOf(rows) {
  return (rows[0] || []).map((h) => String(h == null ? "" : h).trim().toLowerCase());
}
export function cellReader(head, row) {
  return (c) => {
    const i = head.indexOf(c);
    return i === -1 ? "" : readCsvCell(row[i]);
  };
}

/* MATCHING A HEADER TO A COLUMN LIST WITHOUT CARING ABOUT CASE, and this is not tidiness.
 *
 * `headerOf` lower-cases every incoming header, and a caller then matched that against its own
 * column list with `includes`. Any column named in camelCase therefore could never match: the
 * events file carried `endDate`, `whoFor` and `signupUrl`, all three came back as "unused
 * columns", and every events import on the live site silently ignored them. `signupUrl` is the
 * sign-up link — the column somebody reported losing, which is why EV-1 exists at all.
 *
 * The fix belongs here rather than in the column list, because a column name is ALSO the
 * record's field name: lower-casing EV_COLS would have renamed three fields the whole app
 * reads. So the file's header is matched case-insensitively and what comes back is the
 * CANONICAL spelling from the caller's list, which is what the record is keyed by.
 *
 * `at` maps a canonical column to its position in the row. First occurrence wins, so a
 * spreadsheet with a column repeated reads the left-hand one rather than throwing. */
export function matchColumns(head, cols) {
  const canonical = new Map();
  for (const c of cols) {
    const k = String(c).toLowerCase();
    if (!canonical.has(k)) canonical.set(k, c);
  }
  const at = new Map();
  const unknown = [];
  head.forEach((h, i) => {
    const c = canonical.get(String(h || "").toLowerCase());
    if (c) { if (!at.has(c)) at.set(c, i); }
    else if (h) unknown.push(h);
  });
  return { known: cols.filter((c) => at.has(c)), unknown, at };
}

/* The same "" for a column the file does not carry, read by position rather than by name. */
export function cellAt(at, row) {
  return (c) => {
    const i = at.get(c);
    return i === undefined ? "" : readCsvCell(row[i]);
  };
}
