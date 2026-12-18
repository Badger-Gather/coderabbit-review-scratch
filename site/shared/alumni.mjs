/* Alumni (the owner, 9 October 2026): who served in each academic year, shown on the public Alumni page,
 * filterable by year. Rules the browser and the server share. The names themselves are data in the database
 * (netlify/lib/domain/alumni.mjs), never in this repository.
 *
 * An academic year is SPILL's program year, July to June, named by the year it starts: 2025 is "2025–26".
 * The page shows only years that have ended, so a year appears by itself on 1 July. */

export const MAX_ALUMNI_ROWS = 2000;

/* "2025-26", "2025–2026", "2025/26", "2025-2026 Cohort", "2025" → 2025; anything else → null. */
export function startYearOf(value) {
  const s = String(value ?? "").trim();
  const m = s.match(/^(?:the\s+)?((?:19|20|21)\d\d)(?:\s*[-–—/]\s*((?:19|20|21)?\d\d))?(?:\s+(?:cohort|academic year|program year))?$/i);
  if (!m) return null;
  const start = Number(m[1]);
  if (m[2]) {
    const end = Number(m[2].length === 2 ? `${String(start + 1).slice(0, 2)}${m[2]}` : m[2]);
    if (end !== start + 1) return null;
  }
  return start;
}

/* 2025 → "2025–26". */
export const yearLabel = (start) => `${start}–${String((Number(start) + 1) % 100).padStart(2, "0")}`;

/* The columns an alumni file is read by: a heading that names each one, in any order. */
export const ALUMNI_FIELDS = [
  { id: "name", names: ["name", "student name", "full name", "supporter", "student"], template: "Name" },
  { id: "role", names: ["role", "organizational role / identifier", "organizational role", "position", "title"], template: "Role" },
  { id: "year", names: ["academic year", "year", "program year", "cohort"], template: "Academic year" },
];

export const ALUMNI_TEMPLATE_FILE = "spill-alumni-template.csv";
export function alumniTemplate() {
  return `﻿${ALUMNI_FIELDS.map((f) => f.template).join(",")}\r\n`;
}

/* Which column holds each field: { name, role, year } as indexes (role may be -1). Null without a name or
 * a year column. */
export function alumniColumns(headers) {
  const keys = headers.map((x) => String(x || "").trim().toLowerCase());
  const find = (f) => keys.findIndex((k) => f.names.includes(k));
  const cols = Object.fromEntries(ALUMNI_FIELDS.map((f) => [f.id, find(f)]));
  return cols.name < 0 || cols.year < 0 ? null : cols;
}

/* A role as it is shown: an old roster's "Student Supporter (SSID #30327) [2]" becomes "Student Supporter".
 * A supporter ID never reaches the page, nor a reference mark. */
export function cleanRole(value) {
  return String(value ?? "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\((?:[^()]*\bSSID\b[^()]*|#?\d[\d\s#,]*)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/* What the server takes from a table: [{ line, name, role, year }]. */
export function alumniRows(table, cols) {
  return table.rows.map(({ line, cells }) => ({
    line, name: String(cells[cols.name] || "").trim(), role: cols.role >= 0 ? String(cells[cols.role] || "") : "", year: String(cells[cols.year] || "").trim(),
  }));
}
