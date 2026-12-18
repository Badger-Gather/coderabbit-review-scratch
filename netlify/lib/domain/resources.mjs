/* THE APPROVED RESOURCE CATALOG — consumed from the intranet's versioned export, never scraped.
 *
 * Each export becomes a snapshot; each resource keeps every revision it has had. A resource missing
 * from a newer export is WITHDRAWN: never offered again, while packages that already included it keep
 * the copy they were approved with. If the export fails, the last good snapshot is used only while it
 * is younger than `resources.max_age_days`; after that, recommending is refused and says why. An
 * empty export is a failure unless the publication list itself is empty.
 */

import { SpillError } from "../errors.mjs";
import { purgeCdn } from "../cdn.mjs";
import { getSetting } from "../settings.mjs";
import { resourceExport } from "../providers/resources.mjs";
import { markFailure, markSuccess, markAttempt } from "../health.mjs";
import { sha256Hex, canonicalJson } from "../crypto.mjs";
import { audit } from "../audit.mjs";
import { plainAddress } from "../../../site/shared/markup.mjs";
import { resourceMatches } from "../../../site/shared/resource-search.mjs";

const PUBLIC_FIELDS = ["id", "name", "aka", "summary", "bestFor", "nextStep", "limitations", "action", "url", "contact", "location",
  "hours", "afterHours", "cost", "eligibility", "languages", "accessibility", "categories", "primaryCategory", "modality", "audience", "verifiedAt"];

/* Keep only the allowlisted public fields; unknown values stay null rather than invented. */
export function projectResource(r) {
  const out = {};
  for (const k of PUBLIC_FIELDS) out[k] = r[k] === undefined || r[k] === "" ? null : r[k];
  if (!Array.isArray(out.categories)) out.categories = [];
  if (!Array.isArray(out.modality)) out.modality = [];
  if (!Array.isArray(out.audience)) out.audience = [];
  if (out.action && typeof out.action === "object") out.action = { label: out.action.label || null, channel: out.action.channel || null, url: out.action.url || null };
  if (out.contact && typeof out.contact === "object") out.contact = { phone: out.contact.phone || null, email: plainAddress(out.contact.email) || null, text: out.contact.text || null, booking: out.contact.booking || null };
  // When it is open (Connect's `avail`: 24_7, weekdays, evenings, …), for the Resources page's Availability filter.
  // Kept only when Connect sends some: a null here would change every stored revision, and every response already sent
  // would offer "Show Current Listing" for a change nobody can see.
  const availability = Array.isArray(r.availability) ? r.availability.map(String).filter(Boolean) : [];
  if (availability.length) out.availability = availability;
  // The shared library's own fields (Connect's EXPLORE-X projection, additive under schema 1): where an
  // entry comes from, who publishes it, its official link, the referral guidance written for SPILL, and
  // its review state. Kept only when Connect sends a value, for the same reason as `availability` above:
  // a stored null would change every revision for a change nobody can see. Absent approvalStatus is
  // read as approved downstream: Connect drops a record whose status is set and not approved before
  // the publication tick is consulted, so only an explicit non-approved value is a warning.
  for (const k of ["source", "publisher", "officialUrl", "externalId", "reviewedAt", "reviewedByRole", "approvalStatus", "referral"]) {
    if (r[k] !== undefined && r[k] !== null && r[k] !== "") out[k] = r[k];
  }
  return out;
}

export async function freshness(db) {
  const snap = (await db.query(`SELECT * FROM resource_snapshots WHERE is_current`)).rows[0];
  const maxAge = Number(await getSetting(db, "resources.max_age_days", 14));
  if (!snap) return { status: "never", snapshot: null, maxAgeDays: maxAge, usable: false };
  const ageDays = (Date.now() - new Date(snap.fetched_at).getTime()) / 86400000;
  return { status: ageDays <= maxAge ? "fresh" : "stale", snapshot: snap, ageDays, maxAgeDays: maxAge, usable: ageDays <= maxAge };
}

/* Apply one export (already fetched). Separated from the fetch so tests and the fake intranet can
 * drive it directly. */
export async function applyExport(db, out) {
  if (!out || out.schema !== 1 || !Array.isArray(out.resources) && !out.unchanged) throw new SpillError("resources.unavailable", "unrecognised export");
  const cur = (await db.query(`SELECT * FROM resource_snapshots WHERE is_current FOR UPDATE`)).rows[0];
  if (out.unchanged && cur && cur.catalog_version === out.catalogVersion) {
    await db.query(`UPDATE resource_snapshots SET fetched_at = NOW() WHERE id = $1`, [cur.id]);
    return { unchanged: true, count: cur.item_count };
  }
  const list = out.resources || [];
  const approvedCount = Number(out.publication && out.publication.count);
  if (!list.length && approvedCount !== 0) throw new SpillError("resources.unavailable", "export was empty but the publication list is not");
  const seen = new Set();
  for (const raw of list) {
    const r = projectResource(raw);
    if (!r.id || !r.name) continue;
    const revision = sha256Hex(canonicalJson(r)).slice(0, 24);
    seen.add(r.id);
    await db.query(`INSERT INTO resource_revisions (resource_id, revision, data) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [r.id, revision, JSON.stringify(r)]);
    await db.query(
      `INSERT INTO resource_items (resource_id, current_revision, status, last_seen_at) VALUES ($1,$2,'published',NOW())
       ON CONFLICT (resource_id) DO UPDATE SET current_revision = EXCLUDED.current_revision, status = 'published', last_seen_at = NOW(), withdrawn_at = NULL`,
      [r.id, revision]);
  }
  const withdrawn = await db.query(
    `UPDATE resource_items SET status = 'withdrawn', withdrawn_at = NOW() WHERE status = 'published' AND NOT (resource_id = ANY($1)) RETURNING resource_id`, [[...seen]]);
  await db.query(`UPDATE resource_snapshots SET is_current = FALSE WHERE is_current`);
  await db.query(
    `INSERT INTO resource_snapshots (catalog_version, schema_version, source_updated_at, publication, item_count, is_current)
     VALUES ($1, 1, $2, $3, $4, TRUE)`,
    [String(out.catalogVersion || ""), out.sourceUpdatedAt || null, JSON.stringify(out.publication || {}), seen.size]);
  if (withdrawn.rows.length) await audit(db, { actorKind: "system", action: "resources.withdrawn", details: { ids: withdrawn.rows.map((r) => r.resource_id) } });
  return { unchanged: false, count: seen.size, withdrawn: withdrawn.rows.length };
}

export async function syncCatalog(db) {
  await markAttempt(db, "intranet.resources");
  try {
    const cur = (await db.query(`SELECT catalog_version FROM resource_snapshots WHERE is_current`)).rows[0];
    const out = await resourceExport(db, cur ? cur.catalog_version : null);
    const res = await applyExport(db, out);
    // A changed catalog is a publish of the public list: the CDN's cached catalogue replies
    // (actions/public.mjs, tagged spill-public) are purged with the rest of the public copies,
    // so the new list is what the next visitor is served. An unchanged export purges nothing.
    if (!res.unchanged) await purgeCdn();
    await markSuccess(db, "intranet.resources", { details: { count: res.count, withdrawn: res.withdrawn || 0, catalogVersion: out.catalogVersion } });
    return res;
  } catch (e) {
    await markFailure(db, "intranet.resources", e);
    throw e;
  }
}

/* One published resource at its current revision. */
export async function publishedResource(db, id, { requireFresh = false } = {}) {
  if (requireFresh) {
    const f = await freshness(db);
    if (!f.usable) throw new SpillError(f.status === "never" ? "resources.unavailable" : "resources.stale", "catalog not usable");
  }
  const r = (await db.query(
    `SELECT i.resource_id, i.current_revision AS revision, i.status, v.data FROM resource_items i
       JOIN resource_revisions v ON v.resource_id = i.resource_id AND v.revision = i.current_revision WHERE i.resource_id = $1`, [id])).rows[0];
  if (!r || r.status !== "published") throw new SpillError(r ? "package.resource_withdrawn" : "resources.not_found", "resource not available");
  return { id: r.resource_id, revision: r.revision, data: r.data };
}

export async function revisionData(db, id, revision) {
  const r = (await db.query(`SELECT data FROM resource_revisions WHERE resource_id = $1 AND revision = $2`, [id, revision])).rows[0];
  return r ? r.data : null;
}

/* Many resources at their pinned revisions, in ONE query (speed audit finding 5): the case
 * view used to run revisionData once per recommended resource, so a case with several
 * recommendations paid a query each on every reload. Keys are `${resourceId}\0${revision}`;
 * a pair with no stored revision is simply absent from the map. */
export async function revisionDataBatch(db, items) {
  const out = new Map();
  const pairs = [...new Map((items || []).map((i) => [`${i.resourceId}\0${i.revision}`, i])).values()];
  if (!pairs.length) return out;
  const conds = pairs.map((_, k) => `(resource_id = $${k * 2 + 1} AND revision = $${k * 2 + 2})`).join(" OR ");
  const rows = (await db.query(`SELECT resource_id, revision, data FROM resource_revisions WHERE ${conds}`, pairs.flatMap((i) => [i.resourceId, i.revision]))).rows;
  for (const r of rows) out.set(`${r.resource_id}\0${r.revision}`, r.data);
  return out;
}

/* Recommendation items with each item's pinned revision data attached, batched as above. */
export async function withRevisionData(db, items) {
  const batch = await revisionDataBatch(db, items);
  return items.map((i) => ({ ...i, resource: batch.get(`${i.resourceId}\0${i.revision}`) ?? null }));
}

/* currentState for many resources in one query; values keep currentState's row shape. */
export async function currentStateBatch(db, ids) {
  const out = new Map();
  const uniq = [...new Set(ids)];
  if (!uniq.length) return out;
  const rows = (await db.query(`SELECT resource_id, status, current_revision FROM resource_items WHERE resource_id = ANY($1)`, [uniq])).rows;
  for (const r of rows) out.set(r.resource_id, { status: r.status, current_revision: r.current_revision });
  return out;
}

export async function currentState(db, id) {
  const r = (await db.query(`SELECT status, current_revision FROM resource_items WHERE resource_id = $1`, [id])).rows[0];
  return r || null;
}

/* Search / filter / paginate the published catalog. Same projection for staff and public. */
export async function search(db, { q = "", category = "", page = 1, pageSize = 20, approvedOnly = false } = {}) {
  const size = Math.min(50, Math.max(1, Number(pageSize) || 20));
  const offset = (Math.max(1, Number(page) || 1) - 1) * size;
  const params = [];
  const where = [`i.status = 'published'`];
  // The supporter library panel shows Connect-approved entries only. Connect already drops a record
  // whose approval status is set and not approved before export; this is the same rule read on this
  // side, so a stored entry can never surface in the panel under a non-approved status.
  if (approvedOnly) where.push(`(v.data->>'approvalStatus' IS NULL OR v.data->>'approvalStatus' = 'approved')`);
  if (category) { params.push(String(category).slice(0, 60)); where.push(`(v.data->'categories') ? $${params.length}`); }
  const base = `FROM resource_items i JOIN resource_revisions v ON v.resource_id = i.resource_id AND v.revision = i.current_revision WHERE ${where.join(" AND ")}`;
  // The words of a search are matched in code, by the one matcher every catalog search shares
  // (site/shared/resource-search.mjs): stems, categories and the typed-word map say more than a
  // LIKE over the whole phrase could. The catalog is a publication list, not a table of record,
  // so a word search reads the published rows and keeps the ones that answer; a page with no
  // words to match is cut in the database instead (the branch below). Both keep the same
  // name order.
  let total, rows;
  if (q) {
    const all = (await db.query(`SELECT i.resource_id, i.current_revision, v.data ${base} ORDER BY lower(v.data->>'name')`, params)).rows;
    const matched = all.filter((r) => resourceMatches(r.data, q));
    total = matched.length;
    rows = matched.slice(offset, offset + size);
  } else {
    // No words to match: the count and the page are cut in the database, in the same name
    // order, instead of reading every published row to slice one page out of it (second
    // speed audit, 2 December 2026, finding 7). With words, the shared matcher above still
    // reads the rows — the stems and the typed-word map are its to apply, not SQL's.
    total = (await db.query(`SELECT COUNT(*)::int AS n ${base}`, params)).rows[0].n;
    rows = (await db.query(`SELECT i.resource_id, i.current_revision, v.data ${base} ORDER BY lower(v.data->>'name') LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, size, offset])).rows;
  }
  const facets = (await db.query(
    `SELECT c AS id, COUNT(*)::int AS n FROM resource_items i JOIN resource_revisions v ON v.resource_id = i.resource_id AND v.revision = i.current_revision,
            jsonb_array_elements_text(COALESCE(v.data->'categories','[]'::jsonb)) AS c WHERE i.status = 'published' GROUP BY c ORDER BY n DESC`)).rows;
  const f = await freshness(db);
  return {
    schema: 1,
    catalogVersion: f.snapshot ? f.snapshot.catalog_version : null,
    sourceUpdatedAt: f.snapshot ? f.snapshot.source_updated_at : null,
    fetchedAt: f.snapshot ? f.snapshot.fetched_at : null,
    sync: { status: f.status, maxAgeDays: f.maxAgeDays },
    total, page: Math.max(1, Number(page) || 1), pageSize: size,
    resources: rows.map((r) => ({ ...r.data, revision: r.current_revision })),
    facets: { categories: facets },
  };
}

/* Topic-based suggestions use the explicit, coordinator-maintained mapping only. A suggestion is
 * checkedByDefault when its primary category is mapped from one of the topics with the map's
 * checked-by-default flag set: those open the coordinator's review already in the package, the
 * rest wait behind their Add button as before. */
export async function suggestionsForTopics(db, topics) {
  const keys = (topics || []).filter(Boolean);
  if (!keys.length) return [];
  const map = (await db.query(`SELECT category, checked_by_default FROM topic_resource_map WHERE topic_key = ANY($1)`, [keys])).rows;
  const cats = [...new Set(map.map((r) => r.category))];
  if (!cats.length) return [];
  const defaulted = new Set(map.filter((r) => r.checked_by_default).map((r) => r.category));
  const rows = (await db.query(
    `SELECT i.resource_id, i.current_revision, v.data FROM resource_items i JOIN resource_revisions v ON v.resource_id = i.resource_id AND v.revision = i.current_revision
      WHERE i.status = 'published' AND (v.data->>'primaryCategory') = ANY($1) ORDER BY lower(v.data->>'name') LIMIT 6`, [cats])).rows;
  return rows.map((r) => ({ ...r.data, revision: r.current_revision, checkedByDefault: defaulted.has(r.data.primaryCategory) }));
}
