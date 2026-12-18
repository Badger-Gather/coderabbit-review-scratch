/* LOCAL RESOURCES, kept by the campus's own coordinators (multi-campus Phase 2, W4).
 *
 * A standalone instance's catalogue is its own: these rows (migration 048) are what the
 * standalone resources provider exports into the same catalogue machinery Connect feeds
 * on UW's instance. A campus creates resources for its own campus freely. Sharing runs
 * the lifecycle the centre decisions set (16 November 2026):
 *
 *   local → share_requested → shared → retired
 *
 * Requesting a share builds the submission package in the defined format
 * (providers/standalone-resources.mjs › sharePackage) for the centre to approve; the
 * centre's approval and its retirement are recorded here when they land (the console
 * that sends them is Phase 5 — markShared and a shared resource's retirement arrive
 * through the distribution, importShared). The origin campus keeps editing a shared
 * resource; the edit is what the next distribution carries. Hidden is separate from the
 * lifecycle: this campus does not offer the resource, whatever its state — for a shared
 * resource it is the receiving campus's own say, and it survives distributions.
 *
 * Every change is audited with who and when; nothing asks for a reason. Under Connect
 * none of this runs: the actions refuse as not set up.
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { randomToken } from "../crypto.mjs";
import { providerKind } from "../providers/index.mjs";
import { sharePackage } from "../providers/standalone-resources.mjs";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";

export function localResourcesAvailable() { return providerKind("resources") === "standalone"; }
export function requireLocalResources() {
  if (!localResourcesAvailable()) throw new SpillError("config.missing", "the catalogue is Connect's on this instance", { status: 503 });
}

const TEXT_FIELDS = ["name", "aka", "summary", "bestFor", "nextStep", "limitations", "url", "location", "hours", "afterHours",
  "cost", "eligibility", "languages", "accessibility", "primaryCategory", "officialUrl", "publisher"];
const LIST_FIELDS = ["categories", "modality", "audience", "availability"];
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/* The fields a campus editor writes, cleaned the way the catalogue reads them. Contact is
 * kept as its parts and stored as the one object projectResource projects. */
export function cleanFields(body = {}) {
  const data = {};
  for (const k of TEXT_FIELDS) data[k] = text(body[k], k === "summary" || k === "bestFor" ? 2000 : 500) || null;
  for (const k of LIST_FIELDS) {
    const raw = Array.isArray(body[k]) ? body[k] : String(body[k] || "").split(",");
    data[k] = [...new Set(raw.map((x) => text(x, 60)).filter(Boolean))].slice(0, 12);
  }
  const phone = text(body.contactPhone, 80), email = text(body.contactEmail, 200), booking = text(body.contactBooking, 500);
  data.contact = (phone || email || booking) ? { phone: phone || null, email: email || null, text: null, booking: booking || null } : null;
  if (data.url && !/^https?:\/\//i.test(data.url)) throw new SpillError("resources.url", "a resource's address must start with http:// or https://", { status: 400 });
  if (!data.name) throw new SpillError("resources.name", "a resource needs a name", { status: 400 });
  data.source = "local";
  return data;
}

const view = (r) => ({ id: r.resource_id, origin: r.origin, state: r.state, hidden: !!r.hidden,
  data: r.data || {}, updatedAt: r.updated_at, createdAt: r.created_at });

export async function listLocal(db) {
  const rows = (await db.query(`SELECT * FROM local_resources ORDER BY lower(data->>'name'), resource_id`)).rows;
  return { resources: rows.map(view) };
}

async function row(db, id) {
  const r = (await db.query(`SELECT * FROM local_resources WHERE resource_id = $1 FOR UPDATE`, [String(id || "")])).rows[0];
  if (!r) throw new SpillError("resources.not_found", "no such resource here");
  return r;
}

export async function createLocal(db, actor, body) {
  const data = cleanFields(body);
  const id = `loc-${randomToken(9)}`;
  const r = (await db.query(
    `INSERT INTO local_resources (resource_id, origin, state, hidden, data, created_by) VALUES ($1, 'local', 'local', FALSE, $2, $3) RETURNING *`,
    [id, JSON.stringify(data), actor.personId])).rows[0];
  await audit(db, { actorId: actor.personId, action: "resources.local_created", targetType: "resource", targetId: id, details: { name: data.name } });
  return { resource: view(r) };
}

export async function updateLocal(db, actor, id, body) {
  const r = await row(db, id);
  if (r.origin !== "local") throw new SpillError("resources.not_local", "a shared resource is edited by the campus it came from", { status: 400 });
  const data = cleanFields(body);
  const next = (await db.query(`UPDATE local_resources SET data = $2, updated_at = NOW() WHERE resource_id = $1 RETURNING *`,
    [r.resource_id, JSON.stringify(data)])).rows[0];
  await audit(db, { actorId: actor.personId, action: "resources.local_updated", targetType: "resource", targetId: r.resource_id, details: { name: data.name, state: r.state } });
  return { resource: view(next) };
}

/* The lifecycle, origin side. markShared records the centre's approval landing (Phase 5's
 * console sends it; the state is the instance's to hold). Retiring is the origin's own
 * withdrawal of its resource — the centre's retire-everywhere lands on other campuses
 * through the distribution. */
const TRANSITIONS = {
  requestShare: { from: ["local"], to: "share_requested", action: "resources.share_requested" },
  markShared: { from: ["share_requested"], to: "shared", action: "resources.shared" },
  retire: { from: ["local", "share_requested", "shared"], to: "retired", action: "resources.local_retired" },
};

export async function setState(db, actor, id, move) {
  const r = await row(db, id);
  if (r.origin !== "local") throw new SpillError("resources.not_local", "a shared resource's lifecycle is the centre's", { status: 400 });
  const t = TRANSITIONS[move];
  if (!t) throw new SpillError("resources.transition", "no such move", { status: 400 });
  if (r.state === t.to) return { resource: view(r), already: true };
  if (!t.from.includes(r.state)) throw new SpillError("resources.transition", `a resource that is ${r.state} can't become ${t.to} from here`, { status: 400 });
  const next = (await db.query(`UPDATE local_resources SET state = $2, updated_at = NOW() WHERE resource_id = $1 RETURNING *`,
    [r.resource_id, t.to])).rows[0];
  await audit(db, { actorId: actor.personId, action: t.action, targetType: "resource", targetId: r.resource_id, details: { from: r.state, to: t.to } });
  return { resource: view(next) };
}

export async function setHidden(db, actor, id, hidden) {
  const r = await row(db, id);
  const hide = !!hidden;
  if (!!r.hidden === hide) return { resource: view(r), already: true };
  const next = (await db.query(`UPDATE local_resources SET hidden = $2, updated_at = NOW() WHERE resource_id = $1 RETURNING *`,
    [r.resource_id, hide])).rows[0];
  await audit(db, { actorId: actor.personId, action: hide ? "resources.hidden" : "resources.shown", targetType: "resource", targetId: r.resource_id, details: { origin: r.origin, state: r.state } });
  return { resource: view(next) };
}

/* The submission package for one resource, in the defined format — what the centre
 * receives when a share is requested, shown to the campus before it goes. */
export async function packageFor(db, id) {
  const r = await row(db, id);
  if (r.origin !== "local") throw new SpillError("resources.not_local", "only this campus's own resources are submitted", { status: 400 });
  return { package: sharePackage({ campus: CAMPUS.campus.id, resources: [r] }) };
}
