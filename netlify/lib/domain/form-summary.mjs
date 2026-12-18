/* Connect receives own-person checklist metadata only. Answers, responses and uploads stay in SPILL. */
import { syncTouch } from "../outbox.mjs";

export const FORMS_HEARTBEAT_MS = 12 * 60 * 60 * 1000;
const iso = (v) => v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;

/* Queue trusted linked people, including coordinators without a supporter record. No network or mail. */
export async function queueFormSummaries(db) {
  const rows = (await db.query(`SELECT id FROM people WHERE intranet_subject IS NOT NULL AND account_kind = 'intranet' ORDER BY id`)).rows;
  for (const p of rows) await syncTouch(db, "membership_report", p.id);
  return rows.length;
}

/* A master-account evidence change maps through its current Connect link to the ordinary source account. */
export async function summaryShadow(db, personId) {
  return (await db.query(`SELECT p.* FROM people p WHERE p.account_kind = 'intranet' AND p.intranet_subject IS NOT NULL
    AND (p.id = $1 OR p.intranet_subject = (SELECT a.connect_subject FROM people m JOIN master_accounts a ON a.account = m.master_user
      WHERE m.id = $1 AND m.account_kind = 'master')) LIMIT 1`, [personId])).rows[0] || null;
}

export async function formSummaryFor(db, shadow, { revision, checkedAt = new Date().toISOString() }) {
  const accountVersion = iso(shadow.profile_version);
  if (!accountVersion) return null; // No trusted source version means no claim about forms access.
  const [{ readinessFor }, { formsContent, formsChecklist }, { loadPrincipal }, { masterAccount }] = await Promise.all([
    import("./readiness.mjs"), import("./forms.mjs"), import("../people.mjs"), import("../master.mjs"),
  ]);
  const linked = (await db.query(`SELECT m.id, a.account FROM master_accounts a JOIN people m ON m.master_user = a.account
    AND m.account_kind = 'master' WHERE a.connect_subject = $1`, [shadow.intranet_subject])).rows[0];
  const personId = linked ? linked.id : shadow.id;
  const principal = !linked || masterAccount(linked.account) ? await loadPrincipal(db, personId) : null;
  const permitted = shadow.connect_active !== false && !shadow.suspended_at && !!principal?.has("forms.own") &&
    (linked ? true : shadow.intranet_active && !shadow.removed_from_spill);
  const ready = await readinessFor(db, personId);
  const published = await formsContent(db);
  const { FORM_SPECS } = await import("../../../site/shared/forms.mjs");
  const completed = (f) => f.required ? !!f.done : !!ready.requirements[FORM_SPECS[f.key].kind]?.done;
  const forms = permitted ? (await formsChecklist(db, ready.requirements, published)).map((f) => ({
    key: f.key, title: String(f.title).replace(/[\u0000-\u001f<>]/g, "").slice(0, 120),
    required: !!f.required, completed: completed(f), completedAt: completed(f) ? iso(f.at) : null,
    path: `/portal/#/myforms/${f.key}`,
  })) : [];
  return { schema: 1, revision: String(revision), programYear: ready.year, formsVersion: published.version,
    accountVersion, checkedAt: iso(checkedAt), access: permitted ? "available" : "restricted",
    basis: permitted ? (linked ? "linked_admin" : "role") : null, forms };
}
