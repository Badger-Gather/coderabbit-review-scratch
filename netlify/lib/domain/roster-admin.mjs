/* THE CAMPUS ROSTER, kept by the campus's own admins (multi-campus Phase 2, W3).
 *
 * On a standalone instance the roster is SPILL's own: the people table's 'local' rows are
 * the whole of it, and this is where they are kept — add a person, give or change their
 * SPILL roles, switch an account off and back on, and send a set-password link. Every
 * change is audited with who and when; nothing here asks for a reason. Suspension itself
 * stays domain/suspension.mjs (member.suspend / member.restore), which covers local rows
 * the same way.
 *
 * The boundary: an address must use one of the campus's own domains (the campus config's
 * sign-in domains) — a campus admin adds their own campus's people. Roles are the six
 * SPILL role labels and nothing else; a role a campus admin assigns here is confirmed by
 * that assignment (role_confirmations), because on this instance the campus's Membership
 * is the authority Connect is on UW's. Switching someone off ends their access at once
 * (people.mjs › endAccess), as a suspension does.
 *
 * Under Connect none of this runs: the actions refuse as not set up, the Membership page
 * shows no roster tab, and the roster stays Connect's.
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { endAccess } from "../people.mjs";
import { SPILL_LABELS, ROLE_BY_LABEL, MASTER_ROLES } from "../roles.mjs";
import { providerKind } from "../providers/index.mjs";
import { campusDomains } from "../providers/standalone-identity.mjs";
import { issueSetPasswordToken } from "../providers/standalone-accounts.mjs";

const lc = (v) => String(v || "").trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function rosterAdminAvailable() { return providerKind("roster") === "standalone"; }
export function requireRosterAdmin() {
  if (!rosterAdminAvailable()) throw new SpillError("config.missing", "the roster is kept in Connect on this instance", { status: 503 });
}

function checkRoles(roles) {
  const labels = [...new Set((Array.isArray(roles) ? roles : []).map((r) => String(r || "").trim()).filter(Boolean))];
  for (const label of labels) if (!SPILL_LABELS.includes(label)) throw new SpillError("roster.roles", "that isn't a SPILL role", { status: 400 });
  return labels;
}

function checkAddress(email) {
  const address = lc(email);
  if (!EMAIL.test(address)) throw new SpillError("roster.address", "that isn't an email address", { status: 400 });
  const domains = campusDomains();
  if (domains.length && !domains.includes(address.split("@")[1])) {
    throw new SpillError("roster.domain", "that address isn't at this campus", { status: 400 });
  }
  return address;
}

async function localPerson(db, personId) {
  const p = (await db.query(`SELECT * FROM people WHERE id = $1 AND account_kind = 'local'`, [String(personId || "")])).rows[0];
  if (!p) throw new SpillError("not_found", "no such person on this campus's roster");
  return p;
}

const view = (p) => ({ id: p.id, name: p.name, email: p.email, roles: p.intranet_roles || [],
  active: p.connect_active === true && !p.suspended_at && !p.central_disabled_at, suspended: !!p.suspended_at, centralDisabled: p.central_disabled_at ? { at: p.central_disabled_at, reason: p.central_disabled_reason, by: p.central_disabled_by } : null, lastSigninAt: p.last_signin_at || null,
  hasPassword: !!p.has_password });

export async function listRoster(db) {
  const rows = (await db.query(
    `SELECT p.*, (la.password_hash IS NOT NULL) AS has_password
       FROM people p LEFT JOIN local_accounts la ON la.person_id = p.id
      WHERE p.account_kind = 'local' AND NOT p.removed_from_spill
      ORDER BY lower(p.name), lower(p.email)`)).rows;
  return { people: rows.map(view), labels: SPILL_LABELS };
}

export async function addPerson(db, actor, { email, name, roles } = {}) {
  const address = checkAddress(email);
  const labels = checkRoles(roles);
  const clash = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [address])).rows[0];
  if (clash) throw new SpillError("roster.duplicate", "someone with that address is already on the roster", { status: 409 });
  const display = String(name || "").trim().slice(0, 200) || address;
  const row = (await db.query(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, synced_at, connect_active, account_kind)
     VALUES ($1, $2, '{}', $3, $3, '', TRUE, $4, FALSE, '', NOW(), TRUE, 'local') RETURNING *`,
    [`local:${address}`, address, display, labels])).rows[0];
  await confirmRoles(db, actor, row.id, labels);
  await audit(db, { actorId: actor.personId, action: "roster.added", targetType: "person", targetId: row.id, details: { email: address, roles: labels } });
  return { person: view({ ...row, has_password: false }) };
}

/* A master role assigned here is confirmed by the assignment: the campus's Membership is
 * the confirming authority on a standalone instance. Confirmations for roles the person
 * no longer holds are left as history. */
async function confirmRoles(db, actor, personId, labels) {
  for (const label of labels) {
    const role = ROLE_BY_LABEL[String(label).trim().toLowerCase()];
    if (!role || !MASTER_ROLES.includes(role)) continue;
    /* A confirmation is never written for the person who is acting: the confirmer and
     * the holder are never the same person (the ops.roles.decide rule, stated at the
     * one place this module writes a confirmation — audit S02 HIGH-2). A label that
     * would confirm the actor's own role keeps the role and waits, unconfirmed, for
     * another roster admin. */
    if (personId === actor.personId) continue;
    await db.query(
      `INSERT INTO role_confirmations (person_id, role, status, decided_by, decided_at)
       VALUES ($1, $2, 'confirmed', $3, NOW())
       ON CONFLICT (person_id, role) DO UPDATE SET status = 'confirmed', decided_by = $3, decided_at = NOW()`,
      [personId, role, actor.personId]);
  }
}

export async function setRoles(db, actor, personId, roles) {
  const p = await localPerson(db, personId);
  /* A roster admin never sets their OWN roles: roles assigned here over a master role
   * stand confirmed at once, so self-assignment would be self-promotion (the setActive
   * self rule, extended — audit S02 HIGH-2). */
  if (p.id === actor.personId) throw new SpillError("roster.self", "you can't change your own roles here", { status: 400 });
  const labels = checkRoles(roles);
  await db.query(`UPDATE people SET intranet_roles = $2, updated_at = NOW() WHERE id = $1`, [p.id, labels]);
  await confirmRoles(db, actor, p.id, labels);
  await audit(db, { actorId: actor.personId, action: "roster.roles", targetType: "person", targetId: p.id,
    details: { from: p.intranet_roles || [], to: labels } });
  return { person: view({ ...p, intranet_roles: labels }) };
}

/* The roster's own on/off — distinct from a suspension: off ends access at once and the
 * person stays off until the campus switches them back on. */
export async function setActive(db, actor, personId, active) {
  const p = await localPerson(db, personId);
  if (!active && p.id === actor.personId) throw new SpillError("roster.self", "you can't switch off your own account here", { status: 400 });
  if (active && p.central_disabled_at) throw new SpillError("central.holds", "a central safety disable stands on this account", { status: 409 });
  const on = !!active;
  if ((p.connect_active === true) === on) return { person: view(p), already: true };
  const wasOpen = p.intranet_active && !p.removed_from_spill;
  await db.query(`UPDATE people SET connect_active = $2, intranet_active = $2 AND NOT (suspended_at IS NOT NULL), updated_at = NOW() WHERE id = $1`, [p.id, on]);
  if (!on && wasOpen) await endAccess(db, p.id, { reason: "switched off on the campus roster", audit: { actorId: actor.personId, details: { source: "roster" } } });
  await audit(db, { actorId: actor.personId, action: on ? "roster.reactivated" : "roster.deactivated", targetType: "person", targetId: p.id });
  const next = (await db.query(`SELECT * FROM people WHERE id = $1`, [p.id])).rows[0];
  return { person: view(next) };
}

/* A set-password link from the roster is a FIRST setup only: it is issued for an
 * account that has no password yet, and never for one already in use. A link names
 * whoever redeems it as the account, so a link for an account with a password would
 * hand that account to whoever asked for the link (audit S02 HIGH-2). */
export async function setupLink(db, actor, personId) {
  const p = await localPerson(db, personId);
  const existing = (await db.query(
    `SELECT 1 FROM local_accounts WHERE person_id = $1 AND password_hash IS NOT NULL`, [p.id])).rows[0];
  if (existing) throw new SpillError("roster.has_password", "this account already has a password — a set-password link is only for a first setup", { status: 400 });
  const token = await issueSetPasswordToken(db, { personId: p.id, issuedBy: actor.personId });
  await audit(db, { actorId: actor.personId, action: "roster.setup_link", targetType: "person", targetId: p.id });
  return { url: `/portal/#/set-password?token=${encodeURIComponent(token)}` };
}
