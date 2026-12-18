/* ROLE PERMISSIONS A MASTER ADMIN CAN CHANGE — on top of netlify/lib/roles.mjs, never instead of it.
 *
 * roles.mjs says what each of the six roles starts with. A master admin can give any role any
 * permission, or take one away, in Operations › Roles & Permissions. The change is one versioned setting,
 * "roles.permissions" = { role: { add: [capability], remove: [capability] } }, with its author and reason
 * in settings_history. It is read on every request (people.mjs › loadPrincipal) and filtered through the
 * rules below both when it is saved and when it is applied, so a value written straight into the
 * database cannot do what the screen refuses.
 *
 * The rules (fail closed):
 *   - Confidential permissions (SPILL text, a SPILLer's identity, flagged SPILLs, identity purging) can go
 *     to any staff role, but through a role they wait until SPILL has confirmed the person in it
 *     (roles.mjs › buildPrincipal), however they got there. They never go to Student Supporters:
 *     flagged SPILLs never return to Student Supporters.
 *   - Student Supporters keep to their own work: no staff permission is added to their role at all. Someone who needs a
 *     staff tool holds a staff role for it. A value stored before this rule loses those additions on the next request.
 *   - Some never change: everyone keeps portal access and their own forms; a supporter's
 *     live-SPILL access follows activation, not a setting; who confirms a role is fixed; master-only
 *     tools stay master-only. Practice SPILL is master-only too (the owner's ruling of 24 November
 *     2026): no role can be given a practice permission, and none can lose one it never holds.
 *   - A master admin is never affected: it keeps every staff permission, so nobody can lock SPILL's
 *     owners out of SPILL.
 */

import { ROLES, CAPABILITIES, LIVE_SUPPORTER_CAPS, MASTER_ONLY_CAPS, ALL_CAPABILITIES, MASTER_ROLES, isConfidentialCap,
  confirmableRoles, holdsRoleSql } from "./roles.mjs";
import { SpillError } from "./errors.mjs";

export const PERMISSIONS_KEY = "roles.permissions";

/* Why a capability can never be moved, by reason. The portal shows the reason beside the lock. */
const FIXED = {
  "portal.access": "everyone",
  "forms.own": "own",
  ...Object.fromEntries(LIVE_SUPPORTER_CAPS.map((c) => [c, "live"])),
  "roles.confirm": "confirm",
  // Confidential concerns (domain/concerns.mjs) go to leadership and nowhere else: the two
  // capabilities are fixed to the Associate Director's set, so they can neither be given to a
  // Coordinator role nor taken away — the route bypasses Coordinators by construction, not by
  // the current state of anyone's permission changes.
  "concern.read": "concern",
  "concern.act": "concern",
  // Submitter rights requests (domain/rights.mjs) are leadership work the same way: the
  // two capabilities are fixed to the Associate Director set, so a verified address and a
  // requester’s words reach the Associate Directors and Admins and no Coordinator tier.
  "rights.read": "rights",
  "rights.act": "rights",
  ...Object.fromEntries(MASTER_ONLY_CAPS.map((c) => [c, "master"])),
};

export { isConfidentialCap };

/* Capabilities as the portal groups them, in this order. Every capability is in exactly one group
 * (test/permissions.test.mjs checks). */
export const CAP_GROUPS = [
  { id: "spills", confidential: true, caps: ["case.queue", "case.read", "case.screen", "case.flag", "case.identity", "case.match",
    "case.dispatch", "case.review", "case.package", "case.send", "case.claim", "case.triage", "inbound.resolve"] },
  { id: "leadership", confidential: true, caps: ["leadership.read", "leadership.act", "leadership.reveal", "concern.read", "concern.act", "rights.read", "rights.act"] },
  { id: "purge", confidential: true, caps: ["purge.preview", "purge.execute"] },
  { id: "people", caps: ["directory.read", "membership.read", "membership.activate", "membership.suspend", "membership.year", "membership.roster", "applicants.read", "applicants.manage", "recruitment.manage", "recruitment.approve",
    "advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"] },
  { id: "practice", caps: ["resources.browse", "resources.map"] },
  { id: "content", caps: ["content.edit", "content.publish", "content.test_send"] },
  { id: "operations", caps: ["ops.health", "ops.queue", "ops.audit", "ops.sync", "ops.signins", "ops.metrics", "ops.bugs", "mail.opens", "roles.view", "roles.confirm"] },
  { id: "settings", caps: ["settings.program", "settings.intake", "settings.workflow", "settings.mail", "settings.membership",
    "settings.leadership", "settings.deadlines"] },
  { id: "own", caps: ["portal.access", "forms.own", "assignment.own", "availability.own", "advancement.apply"] },
  { id: "master", caps: [...MASTER_ONLY_CAPS] },
];

/* Why `cap` cannot be given to `role`, or null when it can. */
export function addRefusal(role, cap) {
  if (!ROLES.includes(role) || !ALL_CAPABILITIES.includes(cap)) return "unknown";
  if (FIXED[cap]) return FIXED[cap];
  if (CAPABILITIES[role].includes(cap)) return "already";
  if (role === "supporter" && isConfidentialCap(cap)) return "supporter";
  // Student Supporters keep to their own work: a staff tool comes with a staff role, never with this one.
  if (role === "supporter") return "own_work";
  return null;
}

/* Why `cap` cannot be taken from `role`, or null when it can. */
export function removeRefusal(role, cap) {
  if (!ROLES.includes(role) || !ALL_CAPABILITIES.includes(cap)) return "unknown";
  if (FIXED[cap]) return FIXED[cap];
  if (!CAPABILITIES[role].includes(cap)) return "absent";
  return null;
}

/* The overrides that survive the rules, in a canonical shape: sorted, no duplicates, no empty roles.
 * Anything else in the stored value is ignored, including a change made before 9 October 2026 to a
 * permission type that is no longer a role (Trainee, Leadership Reviewer, Identity Mapping Purge,
 * Content Editor, Technical Administrator). */
export function cleanOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const role of ROLES) {
    const o = raw[role];
    if (!o || typeof o !== "object") continue;
    const list = (xs) => [...new Set(Array.isArray(xs) ? xs.map(String) : [])].sort();
    const add = list(o.add).filter((c) => addRefusal(role, c) === null);
    const remove = list(o.remove).filter((c) => removeRefusal(role, c) === null);
    if (add.length || remove.length) out[role] = { add, remove };
  }
  return out;
}

/* Every refusal in a proposed value, for a save: [{ role, cap, change, reason }]. Empty means valid. */
export function refusals(raw) {
  const out = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [{ role: "", cap: "", change: "", reason: "shape" }];
  for (const [role, o] of Object.entries(raw)) {
    if (!ROLES.includes(role)) { out.push({ role, cap: "", change: "", reason: "unknown" }); continue; }
    if (!o || typeof o !== "object" || Array.isArray(o)) { out.push({ role, cap: "", change: "", reason: "shape" }); continue; }
    for (const [change, check] of [["add", addRefusal], ["remove", removeRefusal]]) {
      if (o[change] === undefined) continue;
      if (!Array.isArray(o[change])) { out.push({ role, cap: "", change, reason: "shape" }); continue; }
      for (const cap of o[change]) {
        const reason = check(role, String(cap));
        if (reason) out.push({ role, cap: String(cap), change, reason });
      }
    }
    const list = (xs) => (Array.isArray(xs) ? xs.map(String) : []);
    const both = list(o.add).filter((c) => list(o.remove).includes(c));
    for (const cap of both) out.push({ role, cap, change: "both", reason: "both" });
  }
  return out;
}

/* role → capabilities in effect, after the overrides. */
export function effectiveCapabilities(raw) {
  const o = cleanOverrides(raw);
  const out = {};
  for (const role of ROLES) {
    const caps = new Set(CAPABILITIES[role]);
    for (const c of (o[role] && o[role].remove) || []) caps.delete(c);
    for (const c of (o[role] && o[role].add) || []) caps.add(c);
    out[role] = [...caps].sort();
  }
  return out;
}

/* role → capabilities in effect now, read from the setting the way every request reads it. */
export async function capsByRoleNow(db) {
  const row = (await db.query(`SELECT value FROM settings WHERE key = $1`, [PERMISSIONS_KEY])).rows[0];
  return effectiveCapabilities(row ? row.value : null);
}

/* After a change: anyone holding a role SPILL now confirms gets a row waiting for confirmation, so they
 * are listed under Role confirmations at once instead of at the next sync (people.mjs keeps them after). */
export async function listConfirmable(db, capsByRole) {
  for (const role of confirmableRoles(capsByRole).filter((r) => MASTER_ROLES.includes(r))) {
    await db.query(
      `INSERT INTO role_confirmations (person_id, role, status)
       SELECT p.id, $1, 'pending' FROM people p
        WHERE p.account_kind <> 'master' AND p.intranet_active AND NOT p.removed_from_spill AND ${holdsRoleSql("p.intranet_roles", role)}
       ON CONFLICT (person_id, role) DO NOTHING`, [role]);
  }
}

/* Validate a value a master admin is saving; throws the refusals so the portal can name each one. */
export function assertValid(raw) {
  const bad = refusals(raw);
  if (bad.length) throw new SpillError("permissions.refused", "a permission change is not allowed", { status: 400, extra: { refusals: bad.slice(0, 20) } });
  return cleanOverrides(raw);
}

/* For the portal: every capability with its group, whether it is confidential, and why it is fixed. */
export function catalog() {
  return CAP_GROUPS.map((g) => ({
    id: g.id, confidential: !!g.confidential,
    caps: g.caps.map((c) => ({ cap: c, confidential: isConfidentialCap(c), fixed: FIXED[c] || null })),
  }));
}
