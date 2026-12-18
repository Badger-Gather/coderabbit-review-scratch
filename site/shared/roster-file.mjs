/* A roster file read in the browser (People › Membership › Upload a roster): a spreadsheet saved as CSV,
 * or cells pasted straight from one (tab-separated). This only turns the file into rows and guesses which
 * column is which; the uploader checks the guess, and the server checks every value again
 * (netlify/lib/domain/roster.mjs). */

export const MAX_ROWS = 500;          // the server refuses more (netlify/lib/domain/roster.mjs)
/* An upload problem the roster and the form-answer upload word alike is one text (member.upload.problem.*); the rest
 * are each upload's own (member.roster.problem.*, member.forms.problem.*). */
const SHARED_UPLOAD_PROBLEMS = new Set(["email_missing", "email_invalid", "not_fictional", "ambiguous", "test_account"]);
export const uploadProblemKey = (area, code) => (SHARED_UPLOAD_PROBLEMS.has(code) ? `member.upload.problem.${code}` : `member.${area}.problem.${code}`);

export const MAX_BYTES = 1024 * 1024;

/* What SPILL can take from a roster, in the order the Columns step shows them. `names` are header
 * spellings matched after lower-casing and dropping everything but letters and digits. `template` is the
 * field's header in the template the file step offers (rosterTemplate): fixed here, not editable copy,
 * because the upload must recognise it; a test proves each one is read back into its field. */
export const ROSTER_FIELDS = [
  { id: "name", required: true, template: "Name", names: ["name", "fullname", "studentname", "supportername", "firstname", "givenname", "preferredname", "first"] },
  { id: "lastName", names: ["lastname", "surname", "familyname", "last"] },
  { id: "email", required: true, template: "Email", names: ["email", "emailaddress", "wiscemail", "uwemail", "uwmadisonemail", "netidemail", "mail"] },
  { id: "ssid", template: "Supporter ID", names: ["ssid", "supporterid", "studentsupporterid"] },
  { id: "status", template: "Status this year", names: ["status", "annualstatus", "yearstatus", "membershipstatus", "statusthisyear"] },
  // The old onboarding tracker's Current Stage, read when a row has no status (netlify/lib/domain/roster.mjs).
  { id: "stage", names: ["currentstage", "stage", "onboardingstage"] },
  { id: "availability", template: "Availability", names: ["availability", "available"] },
  { id: "participation", template: "New or returning", names: ["participation", "newreturning", "neworreturning", "returning"] },
  { id: "startDate", template: "Start date", names: ["startdate", "start", "activated", "activatedon", "activationdate", "datejoined", "joined", "since"] },
];
export const TEMPLATE_FILE = "spill-roster-template.csv";

/* The roster template: a header row only, one column per field it names, with a byte-order mark so a
 * spreadsheet opens it as UTF-8. A full name is one column (the upload joins a last-name column only to a
 * first-name one), and the old tracker's Current Stage is left out: a new roster gives a status. */
export function rosterTemplate() {
  return `\ufeff${ROSTER_FIELDS.filter((f) => f.template).map((f) => f.template).join(",")}\r\n`;
}
/* One cell of a CSV SPILL writes (a form's responses, the alumni sign-ups): quoted when it must be, and never a formula
 * when the file is opened in a spreadsheet: text that starts with = + - @ or a tab is kept as text by a leading '. */
export function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const FIRST_NAMES = new Set(["firstname", "givenname", "preferredname", "first"]);
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const squash = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const KNOWN = new Set(ROSTER_FIELDS.flatMap((f) => f.names));
const EMAIL_NAMES = new Set(ROSTER_FIELDS.find((f) => f.id === "email").names);

/* Text → { headers, rows: [{ line, cells }], headerless, headerLine }. `line` is the row's number in the
 * spreadsheet (the first row is row 1), so a problem can be found in the file. Quoted cells may hold
 * commas, quotes ("") and line breaks; a byte-order mark and Windows line ends are ignored; empty rows are
 * dropped. A first row that already holds an address is data, not a header. Titles and notes above the
 * header row (the old tracker's tabs have five) are left out: when the first row names no column SPILL
 * knows, the header is the first of the first ten rows that names the email column. */
export function parseTable(text) {
  const s = String(text ?? "").replace(/^﻿/, "");
  const first = s.slice(0, s.search(/[\r\n]|$/));
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const records = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const endRow = () => { row.push(cell); records.push(row); row = []; cell = ""; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\r" || c === "\n") { if (c === "\r" && s[i + 1] === "\n") i++; endRow(); }
    else cell += c;
  }
  if (cell !== "" || row.length) endRow();
  let numbered = records.map((cells, n) => ({ line: n + 1, cells: cells.map((x) => x.trim()) })).filter((r) => r.cells.some(Boolean));
  if (!numbered.length) return { headers: [], rows: [], headerless: false, headerLine: 0 };
  const hasAddress = (r) => r.cells.some((x) => ADDRESS.test(x));
  if (!hasAddress(numbered[0]) && !numbered[0].cells.some((c) => KNOWN.has(squash(c)))) {
    const top = numbered.slice(0, 10).findIndex((r) => !hasAddress(r) && r.cells.some((c) => EMAIL_NAMES.has(squash(c))));
    if (top > 0) numbered = numbered.slice(top);
  }
  const headerless = hasAddress(numbered[0]);
  const width = Math.max(...numbered.map((r) => r.cells.length));
  const headers = headerless ? Array.from({ length: width }, () => "") : [...numbered[0].cells, ...Array(width - numbered[0].cells.length).fill("")];
  return { headers, rows: headerless ? numbered : numbered.slice(1), headerless, headerLine: headerless ? 0 : numbered[0].line };
}

/* field id → column index (or null): exact header spellings first, then a header that contains
 * "email", "ssid", "status" or "stage". A last-name column is only joined to a first-name column. Without a
 * header row, the column of addresses is the email and the first other column is the name. */
export function guessColumns(table) {
  const out = Object.fromEntries(ROSTER_FIELDS.map((f) => [f.id, null]));
  const used = new Set();
  const take = (id, i) => { if (i >= 0 && !used.has(i)) { out[id] = i; used.add(i); return true; } return false; };
  if (table.headerless) {
    const sample = table.rows.slice(0, 20);
    const col = table.headers.findIndex((_, i) => sample.some((r) => ADDRESS.test(r.cells[i] || "")));
    take("email", col);
    take("name", table.headers.findIndex((_, i) => i !== col));
    return out;
  }
  const keys = table.headers.map(squash);
  let firstOnly = false;
  for (const f of ROSTER_FIELDS) {
    if (f.id === "lastName" && !firstOnly) continue;
    for (const n of f.names) {
      if (take(f.id, keys.findIndex((k, i) => k === n && !used.has(i)))) { if (f.id === "name") firstOnly = FIRST_NAMES.has(n); break; }
    }
  }
  for (const id of ["email", "ssid", "status", "stage"]) {
    if (out[id] === null) take(id, keys.findIndex((k, i) => !used.has(i) && k.includes(id)));
  }
  return out;
}

/* The rows the server takes, from the columns chosen (field id → column index or null). */
export function rosterRows(table, columns) {
  const at = (cells, id) => (columns[id] === null || columns[id] === undefined ? "" : cells[columns[id]] || "");
  return table.rows.map(({ line, cells }) => ({
    line,
    name: [at(cells, "name"), at(cells, "lastName")].filter(Boolean).join(" "),
    email: at(cells, "email"),
    ssid: at(cells, "ssid"),
    status: at(cells, "status"),
    stage: at(cells, "stage"),
    availability: at(cells, "availability"),
    participation: at(cells, "participation"),
    startDate: at(cells, "startDate"),
  }));
}
