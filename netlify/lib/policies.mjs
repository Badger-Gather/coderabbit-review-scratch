/* policies.mjs — THE POLICY INDEX, shared core (POLICY-INDEX, 14 November 2026).
 *
 * The register's one rule set, kept here so the three doors can never disagree: the
 * single-record form (netlify/actions/policies.mjs), the spreadsheet import (the same file,
 * through planImport/applyImport below) and the Mock's twins in repo/assets/js/app.js all
 * validate by these lists and limits. An import is never a back door around the form.
 *
 * THE DESIGN. Admin/Handoffs/active/POLICY-INDEX-DESIGN-2026-11-14.md, with Nicholas's six
 * decisions of 14 November 2026: bulk spreadsheet work is super admins only; the external
 * seed is the full policy-map set; own policies are reviewed EVERY SPRING SEMESTER (so the
 * design's review_cycle_months became `review_cycle` here — 'spring', a month count, or
 * blank); the spreadsheet is XLSX (built and read in the browser by the shipped
 * evWorkbookBuild/evWorkbookRead, so this file only ever sees rows); the index number is
 * designed for the index (below); the index lives under Executive.
 *
 * THE NUMBER. Only our own policies carry a Connect number (his ruling, 15 November
 * 2026): the BSS number — BSS-101 upward in hundred-blocks by category, assigned on
 * adoption at the next free number in the block, stable for the life of the entry, and
 * never reused after retirement (POLICY-NUMBERING-PROPOSAL-2026-11-15.md; the 29
 * governing policies took their placed numbers in migration 066). An external entry's
 * `index_no` is '' — it is shown by its own citation only ("SYS 820", "UW-2115"), and
 * the citation is display text in its own column, never a key: the governing document's
 * numbering has had gaps and duplicates, and external numbers change when issuers
 * renumber. Search matches both.
 *
 * NO DELETE. Nothing in this file, its actions or its page can delete an entry. A row
 * missing from an uploaded spreadsheet is not an instruction (planImport only ever looks
 * at rows that are present); retirement is the explicit act of setting status to Retired.
 */

import { createHash } from "node:crypto";

/* The nine categories, in the design's order — the browse order. The code is the
   index number's prefix; the name is what the spreadsheet and the screens carry. */
export const POLICY_CATEGORIES = [
  { code: "GOV", name: "Governance & the Organisation" },
  { code: "MON", name: "Money: GSSF, Budgets & Purchasing" },
  { code: "PPL", name: "People: Hiring, Hours & Payroll" },
  { code: "SAF", name: "Peer Support, Safety & Mandatory Reporting" },
  { code: "EVT", name: "Events, Space & the SAC" },
  { code: "BRD", name: "Brand, Media & Postering" },
  { code: "PRI", name: "Privacy & Records" },
  { code: "ACC", name: "Accessibility" },
  { code: "CON", name: "Conduct & Conflict of Interest" },
];
export const POLICY_CATEGORY_NAMES = POLICY_CATEGORIES.map((c) => c.name);
export const categoryCode = (name) => (POLICY_CATEGORIES.find((c) => c.name === name) || {}).code || "GOV";
export const categoryOrder = (name) => {
  const i = POLICY_CATEGORY_NAMES.indexOf(name);
  return i < 0 ? POLICY_CATEGORIES.length : i;
};

export const POLICY_SCOPES = ["own", "external"];
export const POLICY_STATUSES = ["Draft", "Active", "Under review", "Retired"];
export const POLICY_APPLIES = ["All members", "Staff (paid)", "Directors", "Board", "Participants"];
/* 'spring' is the settled own-policy cycle; 'termly' is the page-only external entries'
   cycle (POLICY-FRESHNESS, 15 November 2026: once a term — the terms begin 1 January,
   1 June and 1 September); a bare month count ('12', '24') is there for an entry whose
   issuer works in months; '' is no cycle. */
export const POLICY_CYCLES = ["", "spring", "termly", "6", "12", "24"];

/* Governing rank — when two entries disagree, the higher one wins, and browse order teaches
   it. Derived from `authority` by this fixed table, never stored, so it cannot be edited
   into inconsistency. Federal/state law → Regent/UW System → UW–Madison → ASM → SSFC →
   Badger Supports' own (Constitution above Bylaws above Board policy, by its Article I —
   the sub-order inside 'own' is by citation class in sortForBrowse). */
export function authorityRank(authority, scope) {
  const a = String(authority || "");
  if (scope === "own") return 6;
  if (/federal/i.test(a)) return 0;
  if (/state of wisconsin|wisconsin statute/i.test(a)) return 1;
  if (/regent|uw system/i.test(a)) return 2;
  if (/uw–madison|uw-madison|university of wisconsin/i.test(a)) return 3;
  if (/^asm\b|associated students/i.test(a)) return 4;
  if (/ssfc/i.test(a)) return 5;
  return 4;
}
/* Inside our own documents: Constitution first, then Bylaws, then Board policy. */
export function ownRank(citation) {
  const c = String(citation || "");
  if (/^const/i.test(c)) return 0;
  if (/^bylaws/i.test(c)) return 1;
  return 2;
}

/* The spreadsheet's columns, in file order: the match key first, then every editor field
   in the data model's order. `index_no` is NOT a column — the server assigns it — and the
   system stamps (created/updated) never travel. Twin: POL_SHEET_COLS in app.js. */
export const POLICY_FIELDS = [
  "id", "title", "citation", "scope", "authority", "category", "owner", "approver",
  "status", "summary", "body", "keywords", "source_url", "source_location",
  "doc_tab", "doc_anchor", "version",
  "approved_date", "effective_date", "last_reviewed", "next_review", "review_cycle",
  "supersedes", "superseded_by", "applies_to", "notes",
];
export const POLICY_EDITOR_FIELDS = POLICY_FIELDS.slice(1);

/* The one governing document our own policies live in (his direction, 14 November
   2026): each own entry maps to a section of it — doc_tab names the tab, doc_anchor
   the section's HEADING_1 text ("" = the whole tab: the Constitution, the Bylaws).
   The sync contract is documented at the bottom of this file. */
export const GOVERNING_DOC_ID = "1CXI-rtE2tALInHOenZo1qwUlBtUwMOE2etyIgytfkVU";
export const GOVERNING_DOC_TITLE = "LIVE: EXEC: Constitution & Bylaws of Badger Supports (2026) v4";
const DATE_FIELDS = ["approved_date", "effective_date", "last_reviewed", "next_review"];

const LIMITS = {
  title: 200, citation: 120, authority: 120, owner: 120, approver: 120, summary: 1200,
  keywords: 500, source_url: 500, source_location: 200, version: 60,
  supersedes: 200, superseded_by: 200, notes: 2000, body: 200000, doc_tab: 60, doc_anchor: 300,
};
export const POLICY_LIMITS = LIMITS;
export const POLICY_ROW_CAP = 500;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isDateText(s) {
  if (!DATE_RE.test(String(s || ""))) return false;
  const d = new Date(String(s) + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === String(s);
}
const fmtDate = (v) => {
  if (v == null || v === "") return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return DATE_RE.test(s.slice(0, 10)) ? s.slice(0, 10) : s;
};

/* A database row in the shape every caller shares: dates as YYYY-MM-DD text, stamps as
   ISO strings, id and index number always present. */
export function shapePolicy(r) {
  if (!r) return null;
  const out = { id: Number(r.id), index_no: String(r.index_no || "") };
  for (const f of POLICY_EDITOR_FIELDS) out[f] = DATE_FIELDS.includes(f) ? fmtDate(r[f]) : String(r[f] == null ? "" : r[f]);
  out.created_at = r.created_at ? new Date(r.created_at).toISOString() : null;
  out.updated_at = r.updated_at ? new Date(r.updated_at).toISOString() : null;
  out.created_by = String(r.created_by || "");
  out.updated_by = String(r.updated_by || "");
  out.sync_state = String(r.sync_state || "none");
  out.synced_at = r.synced_at ? new Date(r.synced_at).toISOString() : null;
  return out;
}

const pick = (list, raw) => list.find((x) => x.toLowerCase() === String(raw || "").trim().toLowerCase()) || "";

/* THE ONE VALIDATION. `raw` is a plain object of field → text (a form body or one
   spreadsheet row already mapped by header). Returns { value, errors } — value is the
   normalised entry (editor fields only), errors names each problem in plain words a
   person can act on. Nothing is written anywhere from a row with errors. */
/* The form's own labels for its fields — a refusal names a field as the form names it
   (add-flows audit item 10: "Source link", never the raw key `source_url`). */
const LABELS = { title: "Title", citation: "Citation", scope: "Scope", authority: "Authority", category: "Category", owner: "Owner", approver: "Approver", status: "Status", summary: "Summary", keywords: "Keywords", source_url: "Source link", source_location: "Where in the source", version: "Version", approved_date: "Approved", effective_date: "Effective", last_reviewed: "Last reviewed", next_review: "Next review", review_cycle: "Review cycle", supersedes: "Supersedes", superseded_by: "Superseded by", applies_to: "Applies to", notes: "Admin notes", body: "Policy text", doc_tab: "Governing Doc tab", doc_anchor: "Governing Doc section heading" };

export function validatePolicy(raw) {
  const errors = [];
  const v = {};
  const get = (f) => String(raw && raw[f] != null ? raw[f] : "").trim();
  for (const f of ["title", "citation", "authority", "owner", "approver", "summary", "keywords",
                   "source_url", "source_location", "version", "supersedes", "superseded_by", "notes",
                   "body", "doc_tab", "doc_anchor"]) {
    v[f] = get(f);
    if (v[f].length > LIMITS[f]) errors.push(`${LABELS[f]} is longer than ${LIMITS[f]} characters`);
  }
  for (const f of ["title", "citation", "authority", "owner", "summary", "source_url"])
    if (!v[f]) errors.push(`${LABELS[f]} is required`);
  v.scope = pick(POLICY_SCOPES, get("scope"));
  if (!v.scope) errors.push(`Scope '${get("scope")}' is not one of own / external`);
  v.status = pick(POLICY_STATUSES, get("status")) || "Active";
  if (get("status") && !pick(POLICY_STATUSES, get("status")))
    errors.push(`Status '${get("status")}' is not one of ${POLICY_STATUSES.join(" / ")}`);
  v.category = POLICY_CATEGORY_NAMES.find((n) => n.toLowerCase() === get("category").toLowerCase()) || "";
  if (!v.category) errors.push(`Category '${get("category")}' is not one of the nine categories`);
  if (v.source_url && !/^https?:\/\/\S+$/i.test(v.source_url)) errors.push("Source link is not a web address");
  for (const f of DATE_FIELDS) {
    v[f] = get(f);
    if (v[f] && !isDateText(v[f])) errors.push(`${LABELS[f]} '${v[f]}' is not a date in YYYY-MM-DD form`);
  }
  if (v.last_reviewed && v.next_review && v.next_review < v.last_reviewed)
    errors.push("Next review is before Last reviewed");
  v.review_cycle = get("review_cycle");
  if (!POLICY_CYCLES.includes(v.review_cycle))
    errors.push(`Review cycle '${v.review_cycle}' is not one of spring / termly / 6 / 12 / 24 / (blank)`);
  const applies = get("applies_to").split(",").map((s) => s.trim()).filter(Boolean);
  const badApplies = applies.filter((a) => !POLICY_APPLIES.includes(a));
  if (badApplies.length) errors.push(`Applies to names '${badApplies[0]}', which is not one of ${POLICY_APPLIES.join(" / ")}`);
  v.applies_to = applies.join(", ");
  return { value: v, errors };
}

/* The first term boundary strictly after a date: terms begin 1 January (spring),
   1 June (summer) and 1 September (fall). The 'termly' cycle's next review. */
export function nextTermFor(lastReviewed) {
  if (!lastReviewed || !isDateText(lastReviewed)) return "";
  const y = Number(lastReviewed.slice(0, 4));
  for (const yy of [y, y + 1]) {
    for (const md of ["01-01", "06-01", "09-01"]) {
      const d = `${yy}-${md}`;
      if (d > lastReviewed) return d;
    }
  }
  return "";
}
/* EVERY SPRING SEMESTER. A review recorded on any date points the next review at 1 April
   of the following year — the spring term after the one the review belongs to, never the
   spring already under way. A month cycle is plain addition. */
export function nextReviewFor(lastReviewed, cycle) {
  if (!lastReviewed || !isDateText(lastReviewed)) return "";
  if (cycle === "spring") return `${Number(lastReviewed.slice(0, 4)) + 1}-04-01`;
  if (cycle === "termly") return nextTermFor(lastReviewed);
  const months = Number(cycle);
  if (!months) return "";
  const d = new Date(lastReviewed + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}
/* The coming 1 April, for an entry that has never been reviewed: this year's if it is
   still ahead, next year's once it has passed. */
export function comingSpring(today) {
  const y = Number(today.slice(0, 4));
  return today <= `${y}-04-01` ? `${y}-04-01` : `${y + 1}-04-01`;
}

/* SEARCH — the KnowledgeBase shape: every word must hit somewhere (AND across words, OR
   across fields); title words are keywords automatically; a quoted phrase must appear
   whole. Ranking: index number / citation first, then title, keywords, summary. Operates
   on shaped rows; at register scale the whole list is already in hand. */
export function searchPolicies(rows, query) {
  const q = String(query || "").trim();
  if (!q) return rows.slice();
  const phrases = [];
  const rest = q.replace(/"([^"]+)"/g, (_, p) => { phrases.push(p.toLowerCase()); return " "; });
  const words = rest.split(/\s+/).map((w) => w.toLowerCase()).filter(Boolean);
  const hay = (r, f) => String(r[f] || "").toLowerCase();
  const score = (r) => {
    let s = 0;
    const num = hay(r, "index_no"), cit = hay(r, "citation"), tit = hay(r, "title"),
          key = hay(r, "keywords"), sum = hay(r, "summary"), cat = hay(r, "category"),
          bod = hay(r, "body");
    for (const p of phrases) {
      if (!(tit.includes(p) || cit.includes(p) || key.includes(p) || sum.includes(p) || bod.includes(p))) return -1;
      s += 5;
    }
    for (const w of words) {
      if (num === w || cit === w) s += 100;
      else if (num.includes(w) || cit.includes(w)) s += 40;
      else if (tit.includes(w)) s += 20;
      else if (key.includes(w)) s += 10;
      else if (cat.includes(w) || sum.includes(w) || hay(r, "authority").includes(w) || hay(r, "owner").includes(w)) s += 4;
      else if (bod.includes(w)) s += 2;
      else return -1;
    }
    return s;
  };
  return rows.map((r) => ({ r, s: score(r) })).filter((x) => x.s >= 0)
             .sort((a, b) => b.s - a.s || a.r.title.localeCompare(b.r.title))
             .map((x) => x.r);
}

/* BROWSE ORDER — category by category in the design's order; inside a category, governing
   rank (the higher rule first, so the list itself teaches which rule wins); our own
   documents in their Article I order; then by title. */
export function sortForBrowse(rows) {
  return rows.slice().sort((a, b) =>
    categoryOrder(a.category) - categoryOrder(b.category) ||
    authorityRank(a.authority, a.scope) - authorityRank(b.authority, b.scope) ||
    (a.scope === "own" && b.scope === "own" ? ownRank(a.citation) - ownRank(b.citation) : 0) ||
    a.title.localeCompare(b.title));
}

/* The next index number for a new entry (his numbering ruling, 15 November 2026).
   An external entry is never given one — '' — and is shown by its own citation. An
   own entry takes the next free BSS number in its category's hundred-block (Governance
   1xx … Conduct 9xx, the register's category order); numbers of retired entries count,
   so the sequence never moves backwards and a freed number is never reused. A caller
   that does not say the scope gets the pre-ruling category-code number. */
export function nextIndexNo(existing, categoryName, scope) {
  if (scope === "external") return "";
  if (scope === "own") {
    const order = categoryOrder(categoryName);
    if (order < POLICY_CATEGORIES.length) {
      const block = order + 1;
      let max = 0;
      for (const r of existing) {
        const m = new RegExp(`^BSS-${block}(\\d\\d)$`).exec(String(r.index_no || ""));
        if (m) max = Math.max(max, Number(m[1]));
      }
      return `BSS-${block}${String(max + 1).padStart(2, "0")}`;
    }
  }
  const code = categoryCode(categoryName);
  let max = 0;
  for (const r of existing) {
    const m = new RegExp(`^${code}-(\\d+)$`).exec(String(r.index_no || ""));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${code}-${String(max + 1).padStart(2, "0")}`;
}

/* THE IMPORT PLAN — pure: the same rows in, the same plan out, nothing written. The
   preview shows exactly this plan and Apply re-derives it and refuses if it changed.
   `header`/`rows` are the sheet as arrays (the browser's evWorkbookRead output);
   `existing` is every shaped entry; `downloadedAt` is the export stamp the file came
   from, when the client has it — an entry changed on the server after that stamp is a
   CONFLICT: shown, never silently overwritten, and left out of the applied set. */
export function planImport(header, rows, existing, downloadedAt) {
  const plan = { creates: [], updates: [], unchanged: 0, errors: [], conflicts: [], warnings: [], fileError: "" };
  plan.header = header; plan.rows = rows; plan.downloadedAt = downloadedAt;   /* carried so apply re-derives the identical plan */
  const cols = (header || []).map((h) => String(h || "").trim());
  const missing = POLICY_FIELDS.filter((f) => !cols.includes(f));
  if (missing.length) { plan.fileError = `The file is missing the column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`; return plan; }
  const unknown = cols.filter((c) => c && !POLICY_FIELDS.includes(c));
  if (unknown.length) plan.warnings.push(`Columns not in the index were ignored: ${unknown.join(", ")}.`);
  if ((rows || []).length > POLICY_ROW_CAP) { plan.fileError = `The file has ${rows.length} rows; the limit is ${POLICY_ROW_CAP}.`; return plan; }
  const at = Object.fromEntries(POLICY_FIELDS.map((f) => [f, cols.indexOf(f)]));
  const byId = new Map(existing.map((r) => [Number(r.id), r]));
  const seen = new Map();
  (rows || []).forEach((cells, i) => {
    const rowNo = i + 2; /* the header is spreadsheet row 1 */
    const raw = {};
    for (const f of POLICY_FIELDS) raw[f] = String(cells[at[f]] == null ? "" : cells[at[f]]).trim();
    if (POLICY_FIELDS.every((f) => !raw[f])) return; /* a blank line is not a row */
    const idText = raw.id.replace(/\.0$/, "");
    if (idText && !/^\d+$/.test(idText)) { plan.errors.push({ row: rowNo, problems: [`id '${raw.id}' is not a whole number`] }); return; }
    const id = idText ? Number(idText) : 0;
    if (id) {
      if (seen.has(id)) { plan.errors.push({ row: rowNo, problems: [`id ${id} also appears on row ${seen.get(id)}`] }); return; }
      seen.set(id, rowNo);
      if (!byId.has(id)) { plan.errors.push({ row: rowNo, problems: [`id ${id} matches no entry in the index — a mistyped id is never silently created`] }); return; }
    }
    const { value, errors } = validatePolicy(raw);
    if (errors.length) { plan.errors.push({ row: rowNo, problems: errors }); return; }
    if (!id) { plan.creates.push({ row: rowNo, value }); return; }
    const cur = byId.get(id);
    const changes = {};
    for (const f of POLICY_EDITOR_FIELDS) if (String(cur[f] || "") !== String(value[f] || "")) changes[f] = [cur[f], value[f]];
    if (!Object.keys(changes).length) { plan.unchanged += 1; return; }
    if (downloadedAt && cur.updated_at && cur.updated_at > downloadedAt) {
      plan.conflicts.push({ row: rowNo, id, title: cur.title });
      return;
    }
    plan.updates.push({ row: rowNo, id, changes, value });
  });
  plan.hash = createHash("sha256").update(JSON.stringify({
    c: plan.creates.map((x) => x.value), u: plan.updates.map((x) => [x.id, x.changes]),
  })).digest("hex").slice(0, 24);
  return plan;
}

/* APPLY — the previewed plan and nothing else, one row at a time under the caller's one
   request (Connect's db layer has no multi-row transaction primitive; validation has
   already passed on every row before the first write, and each write is a single
   statement). Creates take the next index number in their category as they land, so two
   new entries in one file number in file order. Returns what was done. */
export async function applyImport(sql, plan, actor) {
  let created = 0, updated = 0;
  const newIds = [];
  let existing = null;
  for (const c of plan.creates) {
    if (!existing) existing = (await sql`SELECT id, index_no, category FROM policy_index`).map(shapePolicy);
    const indexNo = nextIndexNo(existing, c.value.category, c.value.scope);
    const v = c.value;
    const rows = await sql`
      INSERT INTO policy_index (index_no, title, citation, scope, authority, category, owner, approver,
        status, summary, body, keywords, source_url, source_location, doc_tab, doc_anchor, version, approved_date, effective_date,
        last_reviewed, next_review, review_cycle, supersedes, superseded_by, applies_to, notes,
        created_by, updated_by, sync_state)
      VALUES (${indexNo}, ${v.title}, ${v.citation}, ${v.scope}, ${v.authority}, ${v.category}, ${v.owner},
        ${v.approver}, ${v.status}, ${v.summary}, ${v.body}, ${v.keywords}, ${v.source_url}, ${v.source_location},
        ${v.doc_tab}, ${v.doc_anchor}, ${v.version}, ${v.approved_date || null}, ${v.effective_date || null}, ${v.last_reviewed || null},
        ${v.next_review || null}, ${v.review_cycle}, ${v.supersedes}, ${v.superseded_by}, ${v.applies_to},
        ${v.notes}, ${actor}, ${actor}, ${v.scope === "own" && v.doc_tab ? "pending" : "none"})
      RETURNING id, index_no, category`;
    existing.push(shapePolicy(rows[0]));
    newIds.push(Number(rows[0].id));
    created += 1;
  }
  for (const u of plan.updates) {
    const v = u.value;
    await sql`
      UPDATE policy_index SET title = ${v.title}, citation = ${v.citation}, scope = ${v.scope},
        authority = ${v.authority}, category = ${v.category}, owner = ${v.owner}, approver = ${v.approver},
        status = ${v.status}, summary = ${v.summary}, body = ${v.body}, keywords = ${v.keywords}, source_url = ${v.source_url},
        source_location = ${v.source_location}, doc_tab = ${v.doc_tab}, doc_anchor = ${v.doc_anchor}, version = ${v.version},
        approved_date = ${v.approved_date || null}, effective_date = ${v.effective_date || null},
        last_reviewed = ${v.last_reviewed || null}, next_review = ${v.next_review || null},
        review_cycle = ${v.review_cycle}, supersedes = ${v.supersedes}, superseded_by = ${v.superseded_by},
        applies_to = ${v.applies_to}, notes = ${v.notes}, updated_at = NOW(), updated_by = ${actor}
      WHERE id = ${u.id}`;
    updated += 1;
  }
  return { created, updated, newIds };
}

/* ================= THE GOOGLE DOC SYNC CONTRACT =================
   THE DOC IS THE MASTER (his ruling, 15 November 2026, 11:45 CST). The governing
   Doc is where an own policy's text is edited; Connect's copy is made from the
   Doc and nothing in Connect — or in the Apps Script — ever writes into the Doc,
   so the Doc's own formatting is never touched by the sync. The direction runs
   Doc → Connect only:

   The Apps Script poller (POLICY-SYNC-APPS-SCRIPT.gs v3, delivered with the
   handoff) reads each mapped section out of the Doc — `doc_tab` names the tab,
   `doc_anchor` the section's HEADING_1 text ("" = the whole tab) — as Policy
   Index text (the format documented at the head of ops/policy_seed_bodies.mjs),
   hashes it with the canonical hash below, and posts the sections whose hash
   moved to Connect's policySyncFromDoc action:

     { action: "policySyncFromDoc", key, docId, indexNo, citation,
       tab, anchor, text, hash, baseHash }

   Connect checks `key` against the shared key in policy_sync_config, and the
   arrival settles by one comparison: a text that hashes to the body's hash is
   already here (a no-op that heals the baseline); any other text APPLIES — the
   Doc wins, always — with a policy_revisions row and an edits-log row in the
   Google Doc's name, and `sync_body_hash` moves to it. There is no third case:
   a mapped entry's body cannot change in Connect (policySave and the bulk
   apply refuse it), so the two sides can never both move.

   The poller learns the mapping from policySyncMappings (the same key), so this
   register stays the mapping's only home. Its own markers — the hash it last
   recorded per section — live in its Script Properties; a section seen for the
   first time only sets its baseline and sends nothing, so the first poll after
   setup is silent by design.

   HISTORY. The sync ran Connect → Doc from 14 November 2026 (the v1 script
   rewrote Doc sections from Connect's text) and both ways for part of
   15 November (v2 added this poller plus a conflict machinery for the case
   both sides moved). The ruling above retired the writer, its queue
   (policy_sync_queue) and the conflicts (policy_sync_conflicts) the same day —
   migration 063 — and v3 of the script has no write path in it. */

/* The canonical form a policy text is hashed in, on both sides of the sync (the Apps
   Script carries the same three rules): line endings folded to \n, trailing spaces
   dropped, blank lines collapsed to one and none at either end. Formatting noise the
   Doc round-trip can introduce — a stray blank line, a trailing space — never reads
   as a change of words. */
export function canonicalPolicyText(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n")
    .map((l) => l.replace(/[ \t]+$/g, ""));
  const out = [];
  for (const l of lines) {
    if (l === "" && (out.length === 0 || out[out.length - 1] === "")) continue;
    out.push(l);
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}
export function policyTextHash(text) {
  return createHash("sha256").update(canonicalPolicyText(text), "utf8").digest("hex");
}
