/* polfresh.mjs — THE EXTERNAL POLICY FRESHNESS CORE (POLICY-FRESHNESS, 15 November 2026).

 * The pure half of the monthly check that keeps the Policy Index's external entries honest:
 * which mechanism can check an entry at all, what a source page or API answer says, and the
 * fingerprints the register compares against. No database, no clock of its own, and no network
 * except through polFetchText / polFetchJson — the sweep, the state and the owner emails live
 * in netlify/actions/policies.mjs beside the register they guard, and the suites replace the
 * fetch through usePolFetch() so no test ever touches a live source.
 *
 * THE MECHANISMS (EXTERNAL-POLICY-FRESHNESS-RESEARCH-2026-11-15.md, verified 2026-11-15;
 * Nicholas's six rulings of 15 November 2026, 10:35 CST). There is no single API. Exactly one
 * class has a real one — the federal regulations, through the eCFR versioner. The UW–Madison
 * Policy Library, the UW System index, the Regents page and the Wisconsin Statutes print a
 * revision date or an amendment history in a fixed place, so a fetch can compare what the
 * source states now against what the register last confirmed. The rest — KnowledgeBase
 * articles, the SOLI guide, office pages — publish no version signal at all; those pages are
 * watched by content hash, which says the page changed and never pretends to say the policy
 * did. An entry whose source cannot be read, or whose date cannot be found, is COULDN'T
 * CHECK — a first-class state, never silently Current.
 *
 * THE COMPARISON. A dated source yields an ISO date; a history page yields the fingerprint of
 * its History block (a statute changes only by Act and a Regent policy only by resolution, so
 * a changed History block IS a new version); a watched page yields the hash of its plain text.
 * The register entry itself is never rewritten by any of this: the sweep records what the
 * source said and flags; a person reads, updates and marks reviewed, and that act confirms
 * the new baseline.
 */

import crypto from "node:crypto";

export const POLF_UA = "Badger Supports Connect - external policy freshness check (monthly; contact directors@badgersupports.org)";
export const POLF_SYS_INDEX_URL = "https://www.wisconsin.edu/uw-policies/uw-system-administrative-policies/";
export const POLF_ECFR_VERSIONS = (title) => `https://www.ecfr.gov/api/versioner/v1/versions/title-${title}.json`;
export const POLF_FR_URL = (title, part, since) =>
  "https://www.federalregister.gov/api/v1/documents.json?per_page=5&order=newest" +
  `&conditions%5Bcfr%5D%5Btitle%5D=${encodeURIComponent(title)}` +
  `&conditions%5Bcfr%5D%5Bpart%5D=${encodeURIComponent(part)}` +
  "&conditions%5Btype%5D%5D=RULE" +
  (since ? `&conditions%5Bpublication_date%5D%5Bgte%5D=${encodeURIComponent(since)}` : "") +
  "&fields%5B%5D=publication_date&fields%5B%5D=document_number&fields%5B%5D=title";

const text = (v) => (v == null ? "" : String(v)).trim();

/* WHICH MECHANISM CHECKS THIS ENTRY — from the entry's own source address and citation, so
   an entry added through the editor is classified by the same rule as the seed. `null` for
   our own entries: the check is for external authorities only. */
export function polMechanismFor(entry) {
  if (!entry || entry.scope !== "external") return null;
  const url = String(entry.source_url || "");
  const cit = String(entry.citation || "");
  if (/ada\.gov/i.test(url) || /^ADA\b/i.test(cit)) return { kind: "ecfr", title: 28, part: "35", label: "28 CFR Part 35" };
  if (/^FERPA\b/i.test(cit)) return { kind: "ecfr", title: 34, part: "99", label: "34 CFR Part 99" };
  if (/policy\.wisc\.edu\/library\//i.test(url)) return { kind: "uw-library" };
  if (/wisconsin\.edu\/uw-policies\//i.test(url)) {
    const m = /SYS\s*(\d+)/i.exec(cit);
    return { kind: "sys-index", sys: m ? m[1] : "" };
  }
  if (/wisconsin\.edu\/regents\/policies\//i.test(url)) return { kind: "history", what: "regents" };
  if (/docs\.legis\.wisconsin\.gov\/statutes/i.test(url)) return { kind: "history", what: "statute" };
  return { kind: "page-hash" };
}

/* Is this entry one of the watched (page-only) set? The seed and the sweep agree through this
   one function: watched entries carry the termly review cycle. */
export function polIsPageOnly(entry) {
  const m = polMechanismFor(entry);
  return !!m && m.kind === "page-hash";
}

/* Plain words out of a page: tags away, entities folded, whitespace single. The same
   reduction the KnowledgeBase core makes (kbfresh.mjs) — what a reader reads. */
export function polPageText(html) {
  return text(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function polPageHash(html) {
  return crypto.createHash("sha256").update(polPageText(html), "utf8").digest("hex");
}

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
                 august: 8, september: 9, october: 10, november: 11, december: 12 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/* A date in the forms the sources print it: ISO (2025-07-22), US numeric (07-22-2025 or
   06/08/2018), or long (July 22, 2025 / 22 July 2025). Answers ISO text or "". */
export function polDateIn(s) {
  const t = String(s || "");
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return iso(m[1], Number(m[2]), Number(m[3]));
  m = /(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/.exec(t);
  if (m) return iso(m[3], Number(m[1]), Number(m[2]));
  m = /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s*(\d{4})/i.exec(t);
  if (m) return iso(m[3], MONTHS[m[1].toLowerCase()], Number(m[2]));
  m = /(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i.exec(t);
  if (m) return iso(m[3], MONTHS[m[2].toLowerCase()], Number(m[1]));
  return "";
}

/* The date a register `version` carries, if it carries one ("rev. 2025-07-22",
   "Rev. 22 July 2025", "ended 2025-07-22"). "" when the field holds no date. */
export function polVersionDate(version) {
  return polDateIn(version);
}

/* UW–MADISON POLICY LIBRARY: every library page ends in a fixed metadata block —
   "Effective Date …, Revised Dates …, Reviewed Dates …" — and the register's version is the
   latest Revised Date. Reads the segment after the Revised label and answers its latest
   date, or "" when the label or any date is missing. */
export function polLibraryDate(html) {
  const t = polPageText(html);
  const at = /Revised Dates?\b/i.exec(t);
  if (!at) return "";
  let seg = t.slice(at.index + at[0].length, at.index + at[0].length + 240);
  /* The dates list ends where the next label begins. "Retrieved" matters most:
     every library page stamps its own retrieval date (today, every fetch) right
     after the block, and reading it as a revision would flag every entry on
     every run. A Reviewed date is not a revision either. */
  const stop = /\b(Reviewed|Retrieved)\b/i.exec(seg);
  if (stop) seg = seg.slice(0, stop.index);
  const dates = [];
  const re = /(\d{4}-\d{2}-\d{2}|\d{1,2}[\/-]\d{1,2}[\/-]\d{4})/g;
  let m;
  while ((m = re.exec(seg))) {
    const d = polDateIn(m[1]);
    if (d) dates.push(d);
  }
  if (!dates.length) {
    const one = polDateIn(seg);
    return one || "";
  }
  return dates.sort()[dates.length - 1];
}

/* UW SYSTEM: the Administrative Policies index carries every SYS policy with its Last
   Revised Date in one table, so one fetch covers the class. Finds the policy's number in
   the page text and answers the first date that follows it, or "". */
export function polSysDate(html, sysNo) {
  if (!sysNo) return "";
  const raw = text(html);
  const num = String(sysNo).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  /* The index prints one table row per policy — number cell, title cell,
     former-number cell, Last Revised Date cell — and the number itself never
     carries its "SYS" prefix in the row. Anchor on the number's own cell so
     another row's date can never be read as this policy's. */
  const cell = new RegExp(`<td[^>]*>\\s*${num}\\s*</td>`, "i").exec(raw);
  if (cell) {
    const d = polDateIn(polPageText(raw.slice(cell.index, cell.index + 1200)));
    if (d) return d;
  }
  /* Fallback, if the table markup changes: the number as a standalone token in
     the flattened text, with the first date that follows it closely. */
  const t = polPageText(raw);
  const tok = new RegExp(`(?:^|\\s)${num}(?=[\\s])`).exec(t);
  if (!tok) return "";
  return polDateIn(t.slice(tok.index, tok.index + 300));
}

/* REGENTS + STATUTES: the History block is the version record. Answers the block's
   fingerprint and its latest entry (the last semicolon-separated item, trimmed) as the
   display text, or null when no History block is found. */
export function polHistoryPrint(html) {
  const t = polPageText(html);
  const at = /\bHistory\b/i.exec(t);
  if (!at) return null;
  const seg = t.slice(at.index, at.index + 1600).replace(/\s+/g, " ").trim();
  if (seg.length < 12) return null;
  const items = seg.replace(/^History:?\s*/i, "").split(/;\s*/).map((x) => x.trim()).filter(Boolean);
  const latest = (items.length ? items[items.length - 1] : seg).slice(0, 160);
  return {
    fingerprint: crypto.createHash("sha256").update(seg, "utf8").digest("hex").slice(0, 32),
    latest,
  };
}

/* eCFR VERSIONER: the versions answer for a title lists the part's version dates
   ({ content_versions: [{ date, … }] }). Answers the latest ISO date among the date and
   amendment_date fields, or "" — deliberately NOT up_to_date_as_of, which moves daily and
   would flag every entry every month. */
export function polEcfrDate(json) {
  const dates = [];
  const walk = (v, depth) => {
    if (!v || depth > 6) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    if (typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if ((k === "date" || k === "amendment_date") && typeof x === "string") {
          const d = polDateIn(x);
          if (d) dates.push(d);
        } else walk(x, depth + 1);
      }
    }
  };
  walk(json, 0);
  return dates.length ? dates.sort()[dates.length - 1] : "";
}

/* FEDERAL REGISTER: a Rule document citing the part, published after the confirmed date,
   is a newer version on its way into the CFR. Answers the newest such document's
   { date, number, title } or null. */
export function polFrHit(json, sinceISO) {
  const list = json && Array.isArray(json.results) ? json.results : [];
  let best = null;
  for (const r of list) {
    const d = polDateIn(r && r.publication_date);
    if (!d || (sinceISO && d <= sinceISO)) continue;
    if (!best || d > best.date) best = { date: d, number: text(r.document_number), title: text(r.title) };
  }
  return best;
}

/* THE FETCH SEAM. Production reads the sources with a UA that says who is asking and why;
   suites put fixtures in its place (usePolFetch(null) restores the real one). A non-200
   answer is an error object { status } rather than a throw, so the sweep can tell a moved
   page (404) from a network failure (status 0) — and either way the entry is Couldn't
   check, never Current. */
let polFetchImpl = null;
export function usePolFetch(fn) { polFetchImpl = fn || null; }

export async function polFetchRaw(url) {
  if (polFetchImpl) return polFetchImpl(url);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    const res = await fetch(url, { headers: { "User-Agent": POLF_UA, "Accept": "text/html, application/json" }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return { error: true, status: res.status };
    return { status: res.status, body: await res.text() };
  } catch (e) {
    return { error: true, status: 0 };
  }
}

export async function polFetchText(url) {
  const r = await polFetchRaw(url);
  if (r.error) return r;
  return { status: r.status, text: r.body };
}

export async function polFetchJson(url) {
  const r = await polFetchRaw(url);
  if (r.error) return r;
  try { return { status: r.status, json: JSON.parse(r.body) }; }
  catch (e) { return { error: true, status: r.status || 0 }; }
}
