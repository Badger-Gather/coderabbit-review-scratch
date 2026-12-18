/* The standalone roster provider (multi-campus Phase 2, W3): the roster is this instance's
 * own people table — rows a campus admin keeps in SPILL's pages (lib/domain/roster-admin.mjs),
 * account_kind 'local'. Its records use the same shape Connect sends, so people.mjs applies
 * a person the same way whichever provider they came from.
 *
 *   accountStatus     the campus's own say about a person: their row, read back as a record.
 *                     `active` in the record is the roster's on/off (connect_active); SPILL's
 *                     own suspension still derives intranet_active in people.mjs, as it does
 *                     for a Connect record.
 *   accountFeed       there is no feed: nothing arrives from elsewhere, so the page is empty.
 *   applicantAccount  an approved applicant's account is a local roster row, made here.
 *   accountSetupLink  "set up my account" is a set-password link to this instance's own
 *                     set-password page (W2), minted here — a same-origin address by
 *                     construction, which is what the Connect origin check guards for.
 *   suspendAccounts   a SPILL suspension of a local person is already entirely local
 *                     (domain/suspension.mjs writes the row); there is nowhere to push it.
 */

import { SpillError } from "../errors.mjs";
import { issueSetPasswordToken } from "./standalone-accounts.mjs";
import { localAccountsEnabled } from "./standalone-identity.mjs";

const lc = (v) => String(v || "").trim().toLowerCase();

function record(row) {
  return { sub: row.intranet_subject, email: row.email, aliases: row.aliases || [], name: row.name,
    preferredName: row.preferred_name, pronouns: row.pronouns || "", active: row.connect_active === true && !row.central_disabled_at,
    spillRoles: Array.isArray(row.intranet_roles) ? row.intranet_roles : [], profileVersion: row.profile_version || "" };
}

async function localBySubject(db, subject) {
  return (await db.query(`SELECT * FROM people WHERE intranet_subject = $1 AND account_kind = 'local'`, [String(subject || "")])).rows[0] || null;
}

export async function accountStatus(db, subjects) {
  const wanted = [...new Set((subjects || []).map(String).filter(Boolean))];
  if (!wanted.length) return [];
  const rows = (await db.query(`SELECT * FROM people WHERE account_kind = 'local' AND intranet_subject = ANY($1)`, [wanted])).rows;
  const bySub = new Map(rows.map((r) => [r.intranet_subject, r]));
  return wanted.filter((s) => bySub.has(s)).map((s) => record(bySub.get(s)));
}

export async function accountFeed(_since) {
  return { people: [], more: false, cursor: _since || null };
}

export async function applicantAccount(db, { email, name, pronouns } = {}) {
  const address = lc(email);
  if (!address) throw new SpillError("people.no_address", "the applicant has no address", { status: 400 });
  const existing = (await db.query(`SELECT * FROM people WHERE account_kind = 'local' AND lower(email) = $1`, [address])).rows[0];
  if (existing) {
    if (!existing.connect_active || existing.removed_from_spill) return { outcome: "inactive" };
    return { outcome: "existing", person: record(existing) };
  }
  const clash = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [address])).rows[0];
  if (clash) throw Object.assign(new Error("address already linked to another person"), { code: "people.address_clash" });
  const row = (await db.query(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, synced_at, connect_active, account_kind)
     VALUES ($1, $2, '{}', $3, $3, $4, TRUE, '{}', FALSE, '', NOW(), TRUE, 'local') RETURNING *`,
    [`local:${address}`, address, String(name || ""), String(pronouns || "")])).rows[0];
  return { outcome: "created", person: record(row) };
}

export async function accountSetupLink(db, subject) {
  const person = await localBySubject(db, subject);
  if (!person) return { notOurs: true };
  if (!localAccountsEnabled()) return { ready: true };
  const token = await issueSetPasswordToken(db, { personId: person.id, issuedBy: null });
  return { url: `/portal/#/set-password?token=${encodeURIComponent(token)}` };
}

export async function suspendAccounts() {
  return { updated: 0, results: [] };
}
