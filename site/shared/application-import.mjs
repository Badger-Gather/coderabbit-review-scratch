/* Bringing applications in from the old Google Form (the owner, 10 October 2026: "I need to be able to bulk
 * load applications from" the SPILL: Administration workbook's Applications tab). Rules the browser and the
 * server share. The applications themselves are data in the database, never in this repository.
 *
 * Export the tab (File › Download › Comma-separated values) and upload it under Applicants › Import. Each
 * column is found by how its heading starts, so the old form's long question headings work as they are. */

export const MAX_IMPORT_ROWS = 1000;

/* id: where the answer goes (the application form's question id in site/shared/forms.mjs, or "timestamp" and
 * "rsvp", which aren't questions). starts: heading beginnings, tried in order; the first heading that matches
 * wins, so "Wisc Email" is preferred over a form's own "Email Address". */
export const IMPORT_FIELDS = [
  { id: "timestamp", starts: ["timestamp", "submitted", "date"] },
  { id: "name", starts: ["preferred first", "full name", "name"] },
  { id: "pronouns", starts: ["pronouns"] },
  { id: "email", starts: ["wisc email", "email address", "email"] },
  { id: "phone", starts: ["phone"] },
  { id: "graduation", starts: ["anticipated gradua", "graduation"] },
  { id: "why", starts: ["in four to six", "why do you want"] },
  { id: "resource", starts: ["what is your favor", "favorite underused"] },
  { id: "rsvp", starts: ["rsvp"] },
  { id: "comments", starts: ["comments"] },
  { id: "eligibility", starts: ["eligibility"] },
  { id: "commitment", starts: ["a commitment", "commitment"] },
  { id: "ai", starts: ["use of generative"] },
];

const norm = (x) => String(x || "").replace(/\s+/g, " ").trim().toLowerCase();

/* { field id: column index } for the headings given; null without a name and an email column. */
export function importColumns(headers) {
  const keys = headers.map(norm);
  const cols = {};
  for (const f of IMPORT_FIELDS) {
    for (const s of f.starts) {
      const i = keys.findIndex((k, j) => k.startsWith(s) && !Object.values(cols).includes(j));
      if (i >= 0) { cols[f.id] = i; break; }
    }
  }
  return cols.name === undefined || cols.email === undefined ? null : cols;
}

/* What the server takes from a table: [{ line, timestamp, name, email, … }], every value a string. */
export function importRows(table, cols) {
  return table.rows.map(({ line, cells }) => {
    const r = { line };
    for (const [id, i] of Object.entries(cols)) r[id] = String(cells[i] ?? "").trim();
    return r;
  });
}

/* The old form's training RSVP, read as a session (the owner, 11 October 2026: "the CSV had training date
 * selections that weren't properly loaded"). "November 16, 2026 — 5:30–6:30 PM — SAC Room 4001" →
 * { date: "2026-11-16", start: "17:30", end: "18:30", location: "SAC Room 4001" }; null when it names no date.
 * A start without AM or PM takes the end's, unless that would put it after the end ("11:30–12:30 PM"). */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");

function clock24(h, m, mer) {
  let hour = Number(h) % 12;
  if (/^p/i.test(mer)) hour += 12;
  return hour * 60 + Number(m || 0);
}

export function parseRsvp(text) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  const d = /\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/.exec(s);
  if (!d) return null;
  const month = MONTHS.indexOf(d[1].slice(0, 3).toLowerCase());
  const dayN = Number(d[2]);
  if (month < 0 || dayN < 1 || dayN > 31) return null;
  const date = `${d[3]}-${pad(month + 1)}-${pad(dayN)}`;
  const rest = s.slice(d.index + d[0].length);
  const tm = /(\d{1,2})(?::(\d{2}))? ?([ap]\.?m\.?)? ?(?:–|—|-|to) ?(\d{1,2})(?::(\d{2}))? ?([ap]\.?m\.?)/i.exec(rest);
  let start = "", end = "", location = rest;
  if (tm) {
    const endMin = clock24(tm[4], tm[5], tm[6]);
    let startMin = clock24(tm[1], tm[2], tm[3] || tm[6]);
    if (!tm[3] && startMin > endMin) startMin -= 12 * 60;
    const hhmm = (n) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
    start = hhmm(startMin);
    end = hhmm(endMin);
    location = rest.slice(tm.index + tm[0].length);
  }
  location = location.replace(/^[\s—–\-,·|:]+/, "").replace(/[\s—–\-,·|]+$/, "").slice(0, 200);
  return { date, start, end, location };
}
