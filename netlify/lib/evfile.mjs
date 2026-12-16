/* evfile.mjs — the two rules the events spreadsheet needs that a CSV cannot enforce for itself:
 * what a sign-up cell means, and who a contact cell names.
 *
 * ONE DEFINITION, CALLED FROM BOTH WRITE PATHS. `adminSaveEvent` and `adminImportEvents` both
 * call these; `cleanEvent` normalises with the same parse. This file deliberately follows
 * netlify/lib/evtime.mjs, written earlier the same night for the same reason — the form and the
 * importer had drifted into two different ideas of what a valid time was, and the looser one
 * was the one on the server.
 *
 * IT RETURNS PROBLEMS, NOT SENTENCES. A problem here is a code and the values it needs
 * (`{ problem: "ambiguous", names: [...] }`); the wording lives in netlify/actions/events.mjs
 * wrapped in fmt(), because that is where the copy tooling looks and where a row number is
 * known. A library that hard-codes a sentence is a sentence nobody can edit.
 *
 *
 * WHY THE SIGN-UP PARSE EXISTS AT ALL
 * -----------------------------------
 * A hyperlink in a spreadsheet is a formatting layer. CSV has no formatting layer. So a cell
 * that reads "Sign Up" in blue and underlined, and a cell holding =HYPERLINK("…","Sign Up"),
 * both save to CSV as the four characters `Sign Up` and the address is thrown away. Somebody
 * uploaded a spreadsheet and lost every sign-up link exactly this way.
 *
 * Two halves to the answer. The workbook download (repo/assets/js/app.js) hands back an .xlsx
 * whose sign-up column is plain text, and the workbook upload lifts a real hyperlink's address
 * out of the file's relationships and writes it into the cell as =HYPERLINK("…","…") before the
 * text ever reaches here. This half then reads that formula, a bare address, an address with no
 * scheme, or an empty cell — and refuses, by name, a cell that has words and no address, which
 * is the shape a lost link actually arrives in.
 */
import { csvUncell } from "./csv.mjs";

/* Accepts =HYPERLINK("url") and =HYPERLINK("url","label"), either quote, any case, and
   tolerates the leading `+` some spreadsheets write instead of `=`. Group 1 is the address —
   the label is exactly the part that must NOT win. */
import { normalizeWebUrl } from "./weburl.mjs";

const HYPERLINK_RE = /^[=+]\s*hyperlink\s*\(\s*(?:"([^"]*)"|'([^']*)')/i;

/* THE HOST TEST MOVED OUT, 20 August 2026. It now lives in netlify/lib/weburl.mjs and is
   imported below, because the same question — "did somebody forget the https://?" — is now
   asked of every link typed into a form as well as every link pasted into a spreadsheet, and
   two copies of a regular expression is how the two answers start to differ. */

export function parseSignupCell(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return { url: "", problem: "" };

  const m = HYPERLINK_RE.exec(s);
  if (m) {
    const inner = String(m[1] != null ? m[1] : m[2] || "").trim();
    if (!inner) return { url: "", problem: "label-only", text: s };
    return withScheme(inner, s);
  }
  return withScheme(s, s);
}

function withScheme(candidate, original) {
  /* A spreadsheet cell is not a form field: an in-site address has no business in a sign-up
     column, so allowInSite is off and `#/…` is treated as a label like any other word. What is
     left is exactly the old behaviour — add the scheme where the cell holds a host, refuse to
     add one to `javascript:`, and call anything else a label whose address was thrown away. */
  const r = normalizeWebUrl(candidate, { allowInSite: false });
  if (r.url) return { url: r.url, problem: "" };
  return { url: "", problem: "label-only", text: original };
}

/* --------------------------------------------------------------------------- THE CONTACT
 *
 * A spreadsheet column that only accepts an exact database key is a column that gets filled in
 * wrong. People write the name of the person, because that is what a person is called. So the
 * match walks outward from certain to helpful and stops the moment it would have to guess:
 *
 *   1  the address, exactly (case-folded — an address is not case-sensitive in practice)
 *   2  the full name, exactly
 *   3  the full name, ignoring case
 *   4  the surname, but ONLY where exactly one person on the roster has it
 *
 * Two people with the same surname is a PROBLEM naming both, never a coin toss: picking one
 * silently puts a real event in front of the wrong person's inbox. No match at all keeps what
 * was typed — deleting somebody's typing because a lookup missed is worse than keeping it —
 * and flags the row so the uploader is told rather than left to notice.
 *
 * `roster` is [{ username, name }]. `username` is the sign-in address.
 */
/* ---------- A DATE CELL, HOWEVER THE FILE WROTE IT ----------
   Ruled 24 August 2026 — "configure the events bulk add to accept both numbers".

   A spreadsheet stores a real date as a serial: 2026-09-03 is 46268. The workbook reader in the
   browser has no way to know a number is a date (it does not parse styles.xml), so the number
   arrives here, and the row is refused by number against a pattern that only knows YYYY-MM-DD.

   THE EPOCH IS 1899-12-30, not 1900-01-01, and that is not an off-by-one: Excel treats 1900 as a
   leap year, which it was not, and the two errors cancel for every date after 1 March 1900.
   Checked against the five sessions the rule was written for — 2026-09-03 is 46268 both ways.

   THE 1904 DATE SYSTEM IS NOT HANDLED. Old Mac workbooks count from 1904-01-01 and a file saved
   that way lands four years and a day early. It is not silently corrected because there is no
   way to tell one from the other from a number alone — and the check step lists every date it is
   about to write, which is where a file four years out is visible before anything is stored.

   THE RANGE IS THE GUARD. 20000 is 1954 and 80000 is 2119. A number outside it in a date column
   is not a date anybody meant — `12`, `2026`, a room number pasted one column across — and it is
   returned untouched so it is still refused, by row, exactly as before. */
export const DATE_SERIAL_MIN = 20000;
export const DATE_SERIAL_MAX = 80000;

/* WHAT IS ACTUALLY IN THE CELL, before any column decides what it means.
   A no-break space is the one that costs an afternoon: it is invisible, a spreadsheet inserts
   it, and `9:00` with one in front of it is refused by a regular expression that looks correct
   in the error message. Zero-width characters and the byte-order mark do the same thing. */
const CELL_NBSP = /[\u00a0\u2007\u202f]/g;
const CELL_GONE = /[\u200b-\u200d\u2060\ufeff]/g;
export function tidy(raw) {
  /* DATA-005, the way back in, 29 August 2026 - AND THE APOSTROPHE THIS SITE'S OWN EXPORT PUT
     THERE. The events file is handed out, filled in and handed back; since 28 August every cell
     that would open a formula leaves with a leading apostrophe, and nothing took it off.
     It happens HERE, before any column decides what the cell means, for the same reason the
     invisible spaces above are handled here - and specifically before linkText() below, whose
     =HYPERLINK(...) pattern needs the `=` to be the first character. */
  return csvUncell(String(raw == null ? "" : raw).replace(CELL_NBSP, " ").replace(CELL_GONE, "").trim());
}

/* AN =HYPERLINK CELL, UNWRAPPED TO THE WORDS IT SHOWS.
   The workbook reader wraps ANY cell carrying a hyperlink relationship back into an =HYPERLINK
   formula, so that the sign-up column reaches parseSignupCell in a shape it knows. That is
   right for the sign-up column and wrong for every other one: a contact whose address a
   spreadsheet auto-linked arrived as `=HYPERLINK("mailto:x@example.org","Josie Lee")` and was
   stored, formula and all, as the name of the person to ask.
   The LABEL is what the sheet showed, so the label is what the words were. With no label the
   address itself is the words, and `mailto:` is not part of an address a person reads. */
const CELL_LINK = /^[=+]\s*hyperlink\s*\(\s*(?:"((?:[^"]|"")*)"|'([^']*)')\s*(?:[,;]\s*(?:"((?:[^"]|"")*)"|'([^']*)')\s*)?\)\s*$/i;
export function linkText(raw) {
  const s = tidy(raw);
  const m = CELL_LINK.exec(s);
  if (!m) return s;
  const url = String(m[1] != null ? m[1] : m[2] || "").replace(/""/g, '"').trim();
  const label = String(m[3] != null ? m[3] : m[4] || "").replace(/""/g, '"').trim();
  return label || url.replace(/^mailto:/i, "");
}

/* A real day, or nothing. Guards the month and the day AND that the date exists — 2026-02-30
   is returned as nothing, so the caller hands the cell back untouched and the row is refused
   by name rather than quietly becoming the 2nd of March. */
function isoDate(y, m, d) {
  const yy = Number(y), mm = Number(m), dd = Number(d);
  if (!(yy >= 1900 && yy <= 2200 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return "";
  const t = new Date(Date.UTC(yy, mm - 1, dd));
  if (t.getUTCFullYear() !== yy || t.getUTCMonth() !== mm - 1 || t.getUTCDate() !== dd) return "";
  return `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

const CELL_MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/* ---------- A DATE CELL, HOWEVER THE FILE WROTE IT ----------
   Ruled 24 August 2026 — "configure the events bulk add to accept both numbers", widened the
   same day to "anything the workbook uploads, the import can normalize it".

   THE EPOCH IS 1899-12-30, not 1900-01-01, and that is not an off-by-one: Excel treats 1900 as
   a leap year, which it was not, and the two errors cancel for every date after 1 March 1900.
   Checked against the five sessions the rule was written for — 2026-09-03 is 46268 both ways.

   THE 1904 DATE SYSTEM IS NOT HANDLED. Old Mac workbooks count from 1904-01-01 and a file
   saved that way lands four years and a day early. It is not silently corrected because
   nothing can tell one from the other from a number alone.

   THE RANGE IS THE GUARD. 20000 is 1954 and 80000 is 2119. A number outside it in a date
   column is not a date anybody meant — `12`, `2026`, a room number pasted one column across —
   and it is returned untouched so it is still refused, by row, exactly as before.

   MONTH-FIRST FOR A SLASHED DATE, and day-first only where the first number is over 12 and
   therefore cannot be a month. This is a campus in Wisconsin and its spreadsheets write
   9/3/2026 for the 3rd of September. A TWO-DIGIT YEAR IS REFUSED: 9/3/26 is 2026 or 1926 and
   the file does not say which. */
export function dateCell(raw) {
  const t = tidy(raw);
  if (!t) return t;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;

  if (/^\d+(\.\d+)?$/.test(t)) {
    const n = Math.floor(Number(t));
    if (!(n >= DATE_SERIAL_MIN && n <= DATE_SERIAL_MAX)) return t;
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    if (isNaN(d.getTime())) return t;
    return isoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) || t;
  }

  let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(t);
  if (m) return isoDate(m[1], m[2], m[3]) || t;

  m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(t);
  if (m) {
    let mo = Number(m[1]), da = Number(m[2]);
    if (mo > 12 && da <= 12) { const swap = mo; mo = da; da = swap; }
    return isoDate(m[3], mo, da) || t;
  }

  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(t);
  if (m) {
    const mo = CELL_MONTHS[m[2].toLowerCase()];
    return (mo && isoDate(m[3], mo, m[1])) || t;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(t);
  if (m) {
    const mo = CELL_MONTHS[m[1].toLowerCase()];
    return (mo && isoDate(m[3], mo, m[2])) || t;
  }
  return t;
}

/* ---------- A TIME CELL, HOWEVER THE FILE WROTE IT ----------
   His refusal, 24 August 2026: `"0.75" is not a start time`. A spreadsheet stores a real time
   as a FRACTION OF A DAY — 18:00 is 0.75, 17:30 is 0.7291666… — and a cell holding a date AND
   a time as the whole serial plus that fraction.

   WHAT IS REFUSED AND WHY IT MATTERS MORE THAN WHAT IS ACCEPTED:
     · a bare integer. To a spreadsheet 18 is eighteen DAYS, not six in the evening. Reading it
       as 18:00 would be a guess, and a guess that lands an event nine hours out is exactly the
       defect evtime.mjs was written to close.
     · a date serial with nothing after the point. 46268 in a start column means a date went in
       the wrong column, and 00:00 is not what anybody meant by it.
     · anything that rounds to 24:00. A day has 1440 minutes and the 1440th is tomorrow.
   Both are handed back untouched, so the row is refused by number with the sentence that
   already says how to write a time. */
export function timeCell(raw) {
  const t = tidy(raw);
  if (!t) return t;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return t;   // evtime.mjs decides these

  const half = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])\.?\s*m\.?$/i.exec(t);
  if (half) {
    let h = Number(half[1]);
    const mi = half[2] ? Number(half[2]) : 0;
    if (!(h >= 1 && h <= 12 && mi <= 59)) return t;
    if (h === 12) h = 0;
    if (half[3].toLowerCase() === "p") h += 12;
    return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
  }

  if (/^\d+(\.\d+)?$/.test(t)) {
    const n = Number(t);
    const whole = Math.floor(n), frac = n - whole;
    let use;
    if (n === 0) use = 0;
    else if (whole === 0) use = frac;
    else if (frac > 0 && whole >= DATE_SERIAL_MIN && whole <= DATE_SERIAL_MAX) use = frac;
    else return t;
    const mins = Math.round(use * 1440);
    if (mins >= 1440) return t;
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  }
  return t;
}

/* ---------- WHICH COLUMN IS WHICH ----------
   Named here rather than at the call site so both halves read the same lists, and so a new
   column is one edit. `signupUrl` is NOT unwrapped: parseSignupCell wants the formula, and it
   is the one column where the address rather than the label is the information. */
export const DATE_COLS = new Set(["date", "endDate"]);
export const TIME_COLS = new Set(["start", "end"]);
export const LOWER_COLS = new Set(["status", "scope"]);
export const RAW_COLS = new Set(["signupUrl", "tags", "duties"]);

/* THE ONE ENTRY POINT. Every column the file carried comes through here, so "what does this
   cell mean" is answered in one place per half instead of at nineteen call sites. */
export function cellFor(col, raw) {
  if (DATE_COLS.has(col)) return dateCell(raw);
  if (TIME_COLS.has(col)) return timeCell(raw);
  if (LOWER_COLS.has(col)) return tidy(raw).toLowerCase();
  if (RAW_COLS.has(col)) return tidy(raw);
  return linkText(raw);
}

export function resolveContact(raw, roster) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return { value: "", matched: "", problem: "" };
  const people = (roster || []).filter((p) => p && p.username);
  const low = s.toLowerCase();

  const byEmail = people.find((p) => String(p.username).toLowerCase() === low);
  if (byEmail) return { value: byEmail.username, matched: "email", problem: "" };

  const exact = people.filter((p) => String(p.name || "").trim() === s);
  if (exact.length === 1) return { value: exact[0].username, matched: "name", problem: "" };
  if (exact.length > 1) return ambiguous(exact, s);

  const fold = people.filter((p) => String(p.name || "").trim().toLowerCase() === low);
  if (fold.length === 1) return { value: fold[0].username, matched: "name", problem: "" };
  if (fold.length > 1) return ambiguous(fold, s);

  /* A surname is the last whitespace-separated word of the stored name. Only tried when what
     was typed is a single word, so "Brennan" resolves and "Marlowe Brennan Jr" does not quietly
     become a surname search. */
  if (!/\s/.test(s)) {
    const sur = people.filter((p) => {
      const parts = String(p.name || "").trim().split(/\s+/);
      return parts.length > 1 && parts[parts.length - 1].toLowerCase() === low;
    });
    if (sur.length === 1) return { value: sur[0].username, matched: "surname", problem: "" };
    if (sur.length > 1) return ambiguous(sur, s);
  }

  return { value: s, matched: "", problem: "unmatched", text: s };
}

function ambiguous(hits, typed) {
  return {
    value: typed,
    matched: "",
    problem: "ambiguous",
    text: typed,
    names: hits.map((p) => `${String(p.name || p.username)} (${p.username})`),
  };
}
