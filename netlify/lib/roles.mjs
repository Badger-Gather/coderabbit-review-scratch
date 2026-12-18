/* WHO MAY DO WHAT — one owner per field, written down once.
 *
 * SPILL has six ROLES. The intranet decides which a person holds (one shared roster) and sends each as
 * its label, spelled as in LABEL_FOR_ROLE. This file decides what each role can do inside SPILL: the
 * PERMISSIONS below, which a master admin can then change for any role (netlify/lib/permissions.mjs).
 * Organisation rank (intranet tier, directorate, "director", "super") is never read here, so general
 * intranet administrator status grants nothing in SPILL. One title is the single exception, by the
 * owner's ruling of 21 November 2026: Managing Director grants SPILL Admin (ADMIN_TITLE, below).
 *
 * Confidential permissions (a SPILL's text, a SPILLer's identity, flagged SPILLs, identity purging, and
 * confirming roles) take effect only once SPILL has confirmed the person in the role that gives them.
 * The intranet syncs who holds which role; a confirmed Associate Director confirms them, whatever the
 * role, with a master admin as the fail-safe (the first Associate Director included), so
 * nobody can grant themselves case or identity access by editing their own intranet row. A role's other
 * permissions apply at once. Losing a role on the intranet removes it here at the next sync or
 * revalidation.
 *
 * Live-case access additionally requires a SPILL activation record (permanent SSID) and an Active
 * status for the current program year: an intranet role alone never puts a supporter on a case.
 */

/* THE SIX SPILL ROLES — the owner's rulings of 9 October 2026 — and the label the intranet holds and
 * sends for each. Nothing else the intranet sends gives anything here. Trainee, Membership Coordinator,
 * Leadership Reviewer, Identity Mapping Purge, SPILL Content Editor and SPILL Technical Administrator
 * were SPILL's permission types, never roles: the intranet no longer holds or sends them. */
export const LABEL_FOR_ROLE = Object.freeze({
  associate_director: "Associate Director of Badger SPILL",
  membership_coordinator: "SPILL Membership Coordinator",
  operations_coordinator: "SPILL Operations Coordinator",
  response_coordinator: "SPILL Response Coordinator",
  technical_coordinator: "SPILL Technical Coordinator",
  supporter: "SPILL Student Supporter",
});

export const ROLES = Object.keys(LABEL_FOR_ROLE);
export const SPILL_LABELS = Object.freeze(ROLES.map((r) => LABEL_FOR_ROLE[r]));

const labelKey = (l) => String(l).trim().toLowerCase();

/* Label → role. Matching is trimmed and case-insensitive (rolesFromLabels). */
export const ROLE_BY_LABEL = Object.freeze(Object.fromEntries(ROLES.map((r) => [labelKey(LABEL_FOR_ROLE[r]), r])));

/* SPILL's areas of work, each a set of permissions. A role starts with the areas below; after that a
 * master admin can give any role any permission, or take one away, one at a time. */
const DUTIES = {
  // What a trainee could do: a Student Supporter's whole set until activated, when the live caps join it.
  // directory.read: People › Directory, everyone with SPILL access and how to reach them (every area has it).
  supporter: ["portal.access", "resources.browse", "forms.own", "directory.read", "advancement.apply"],
  // applicants.read: the application dashboard, answers and uploads; applicants.manage: invite, decline,
  // record attendance, change a session, resend a private link.
  // membership.roster: add Student Supporters from a spreadsheet (People › Membership › Upload a roster).
  // membership.suspend: suspend a Student Supporter's account, and lift it (domain/suspension.mjs).
  // recruitment.approve: approving recruitment automation and custom mail, and sending it. Membership
  // drafts under recruitment.manage, so the approval sits in the same area (the owner's ruling,
  // 6 December 2026; before that it was the leadership area's alone, so every send waited on an
  // Associate Director). roles.view joins the area by the same day's ruling: Membership was the one
  // staff role that could not open Roles & Permissions at all, even to look.
  membership: ["recruitment.manage", "recruitment.approve", "portal.access", "directory.read", "membership.read", "membership.activate", "membership.suspend", "membership.year", "membership.roster",
    "settings.membership", "applicants.read", "applicants.manage", "roles.view"],
  response: ["portal.access", "directory.read", "case.queue", "case.read", "case.identity", "case.screen", "case.flag", "case.match",
    "case.dispatch", "case.review", "case.package", "case.send", "case.claim", "case.triage", "inbound.resolve",
    "resources.browse", "resources.map",
    "settings.program", "settings.workflow", "settings.intake", "roles.view"],
  // roles.confirm: confirming people in their roles, every role (mayConfirm). Fixed to this area alone.
  leadership: ["recruitment.approve", "portal.access", "directory.read", "leadership.read", "leadership.act", "leadership.reveal", "concern.read", "concern.act", "rights.read", "rights.act", "settings.leadership", "roles.confirm"],
  // Leadership Applications (the owner's build, 21 November 2026): advancement.* is its own
  // prefix — leadership.* already means flagged-SPILL review. These are personnel records, not
  // SPILL content, so they are not confirmation-gated. Held by the Associate Director and the
  // Operations Coordinator; a master admin can re-grant them per role.
  advancement_admin: ["advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"],
  identity_purge: ["portal.access", "directory.read", "purge.preview", "purge.execute"],
  content: ["portal.access", "directory.read", "content.edit", "content.publish", "content.test_send"],
  // Seeing the workload without working it (the owner's ruling, 6 December 2026): the case queue —
  // references, stages and times only; a queue row carries no SPILL text and no submitter address
  // (domain/case-list.mjs). The Operations Coordinator watches the workload they operate around.
  // case.queue stays confidential, so in this role it waits for confirmation like any case cap.
  // The same duty carries the owner's Service Metrics grant of 6 December 2026: ops.metrics left
  // the master-only set (below) and became an ordinary operations permission in this role's
  // standard set. The master account and a confirmed SPILL Admin keep it through this set, the
  // way they hold every staff role's permissions. The Response Coordinator joins this duty by
  // the owner's ruling of 7 December 2026 (recommendation 8 of the permissions review of
  // 6 December 2026): it already holds case.queue through the response area, so the duty adds
  // ops.metrics to that role and nothing else. The Associate Director holds this duty too, as
  // it holds every coordinator area: case.queue already reaches it through the response area,
  // so the duty adds ops.metrics there as well. No other coordinator role holds this duty.
  workload: ["case.queue", "ops.metrics"],
  // Bug reports and email-open figures (the owner's ruling, 7 December 2026, on
  // recommendations 6 and 7 of the permissions review of 6 December 2026): ops.bugs and
  // mail.opens leave the master-only set (below) and become ordinary permissions in the
  // Technical Coordinator's standard set - the role named for the website and its forms reads
  // and closes the reports filed about them, and the role that holds Change Email Sending sees
  // how often emails are opened. This supersedes the owner's ruling of 16 October 2026 that
  // placed both with the master admin alone. The master account and a confirmed SPILL Admin
  // keep both through this set, the way they hold every staff role's permissions. No other
  // role holds this duty.
  site_reports: ["ops.bugs", "mail.opens"],
  // ops.signins: the portal's sign-in log and who signed in last; ops.ban: banning a network address.
  technical: ["portal.access", "directory.read", "ops.health", "ops.queue", "ops.audit", "ops.sync", "ops.signins", "settings.mail",
    "settings.intake", "settings.deadlines", "settings.workflow", "settings.leadership", "settings.membership",
    "settings.program", "roles.view"],
};

/* What each role starts with (the owner's rulings).
 *   - An Associate Director has every coordinator area, including response work. Its case work,
 *     leadership review and identity purge wait for confirmation in SPILL, like a
 *     Response Coordinator's SPILLs; its membership, website and technical parts do not.
 *   - The Technical Coordinator is the one the intranet's contacts list names for "The SPILL Website or
 *     its Forms", so it edits the website as well as running SPILL.
 *   - A Student Supporter who is not yet activated (no SSID, or no Active year) can do exactly what a
 *     trainee could: the live-SPILL permissions arrive only with activation (buildPrincipal). There is
 *     no separate Trainee role.
 *   - The Membership and Response Coordinators also carry the website, technical and Leadership
 *     Applications areas whole (the owner's ruling, 6 December 2026): the Operations and Technical
 *     Coordinator roles are to be retired at a later step, and nothing either role can do today is
 *     lost when they are, because both remaining coordinator roles already hold the union of the
 *     two. The two roles themselves stay until that later step, and nobody's assignment moves here. */
export const DUTIES_BY_ROLE = Object.freeze({
  associate_director: ["response", "leadership", "identity_purge", "membership", "content", "technical", "advancement_admin", "workload"],
  membership_coordinator: ["membership", "content", "technical", "advancement_admin"],
  operations_coordinator: ["technical", "advancement_admin", "workload"],
  response_coordinator: ["response", "content", "technical", "advancement_admin", "workload"],
  technical_coordinator: ["content", "technical", "site_reports"],
  supporter: ["supporter"],
});

/* Each role's standard permissions, before a master admin's changes. */
export const CAPABILITIES = Object.freeze(Object.fromEntries(ROLES.map((r) =>
  [r, Object.freeze([...new Set(DUTIES_BY_ROLE[r].flatMap((d) => DUTIES[d]))].sort())])));

/* ADDING NOTES (the owner, 23 November 2026): any coordinator, and the Associate Director, may add a
 * note wherever SPILL has a standalone note to add (Leadership Application review notes, and a new
 * note in the editor's Notes mode). The four coordinator roles are the *_coordinator keys above; the
 * Associate Director is its own role, named beside them. This is a role rule, not a capability: a
 * master admin's changes to what a role can do (permissions.mjs) neither grant nor remove it, and a
 * master admin account holds every staff role, so it is covered by the same test. Editing, removing
 * or reading notes keeps each surface's own rule — this widens adding only. */
export const COORDINATOR_ROLES = Object.freeze(ROLES.filter((r) => r.endsWith("_coordinator")));
export function mayAddNotes(principal) {
  if (!principal) return false;
  return (principal.roles || []).some((r) => r === "associate_director" || COORDINATOR_ROLES.includes(r));
}

/* The name the rule above is told to the client by (actions/staff.mjs › me): it rides in the me
 * response's caps beside the real capabilities, so the on-page editor can offer its Notes mode to
 * exactly the people mayAddNotes covers. It is a signal, never a capability: it is not in
 * CAPABILITIES or ALL_CAPABILITIES, a master admin's permission changes cannot grant or remove it,
 * and no action accepts it as a perm — the notes actions check mayAddNotes themselves. */
export const NOTES_ADD_CAP = "notes.add";

/* THE SHORT TITLE shown after a person's name in the Hand Off picker (the owner, 25 November 2026:
 * "just Name - Membership, no need to put coordinator, put associate director and admin is fine").
 * One title per person, the highest they hold: SPILL Admin standing (the label once confirmed, or
 * the Managing Director title) reads "Admin"; then the Associate Director; then a coordinator's
 * area word alone, the word Coordinator dropped. A person with none of these (a Student Supporter
 * is the standing example) has no short title: null, and the picker shows the name alone. Among
 * several coordinator areas the first in ROLES order wins, so the answer never depends on the
 * order the intranet sent the labels in. Read from the built principal, so it follows the same
 * roles and admin standing every request decides by. */
export const COORDINATOR_AREA = Object.freeze({
  membership_coordinator: "Membership",
  operations_coordinator: "Operations",
  response_coordinator: "Response",
  technical_coordinator: "Technical",
});
export function shortTitleFor(principal) {
  if (!principal) return null;
  if (principal.admin) return "Admin";
  const roles = principal.roles || [];
  if (roles.includes("associate_director")) return "Associate Director";
  for (const r of ROLES) if (COORDINATOR_AREA[r] && roles.includes(r)) return COORDINATOR_AREA[r];
  return null;
}

/* A SPILL's text, a SPILLer's identity, flagged SPILLs, confidential concerns, identity purging, and
 * confirming roles. Through a role they wait for that person's confirmation in it; they never go to
 * a Student Supporter. */
export const isConfidentialCap = (c) => /^(case|leadership|concern|purge|rights)\./.test(c) || c === "inbound.resolve" || c === "roles.confirm";

/* The roles whose holders SPILL confirms: every role with a confidential permission, after a master
 * admin's changes. An Associate Director always is (roles.confirm is fixed to it). */
export function confirmableRoles(capsByRole = CAPABILITIES) {
  return ROLES.filter((r) => (capsByRole[r] || []).some(isConfidentialCap));
}

/* Capabilities that exist only for an activated supporter with an Active current year. */
export const LIVE_SUPPORTER_CAPS = ["assignment.own", "availability.own"];

/* What anyone with a practice SPILL keeps, and anyone with a SPILL role who is still onboarding has, whatever
 * their role: the portal, their own forms, and the resource list. Practice SPILL itself is Admin-only
 * (the owner's ruling of 24 November 2026, MASTER_ONLY_CAPS below), so holding an attempt no longer
 * grants any practice permission. */
export const PRACTICE_CAPS = ["portal.access", "resources.browse", "forms.own"];

/* Held only by a master admin account (netlify/lib/master.mjs): switching testing mode on and off,
 * loading fictional data, seeing the portal as a fictional person, changing the master account's own
 * password, adjusting what each role can do (netlify/lib/permissions.mjs) and the three test accounts
 * (netlify/lib/test-accounts.mjs). No role grants them. How often emails are opened
 * (netlify/lib/mail/opens.mjs) and the bug reports (netlify/lib/bugs.mjs) stood here on the
 * owner's ruling of 16 October 2026 ("The dashboard to view the results should be restricted to
 * admin") and left this set on his ruling of 7 December 2026, which gave both to the Technical
 * Coordinator (the site_reports duty, above) and superseded the 2026-10-16 ruling on both
 * points. Practice SPILL joined this list on the owner's ruling of 24 November 2026:
 * the whole practice area — a person's own attempts, sending, review, and the library — is Admin-only, so the
 * four practice.* permissions live here and reach only master accounts and SPILL Admin standing. */
export const MASTER_ONLY_CAPS = ["testing.manage", "master.password", "roles.permissions", "testing.accounts", "ops.ban", "admin.viewas", "ops.callers",
  "practice.own", "practice.send", "practice.review", "practice.library"];

/* A master admin holds every staff role's standard permissions (so the confirmations it makes are
 * valid), but not a supporter's: it has no supporter record and is never matched. It holds the practice
 * permissions (MASTER_ONLY_CAPS), so it can send, review and edit the practice library, but it holds no
 * practice attempts of its own — there is no supporter record for one to attach to. */
export const MASTER_ROLES = ROLES.filter((r) => r !== "supporter");

export const ALL_CAPABILITIES = [...new Set([...Object.values(CAPABILITIES).flat(), ...LIVE_SUPPORTER_CAPS, ...MASTER_ONLY_CAPS])].sort();

/* SPILL ADMIN — the owner, 11 October 2026: "I also need to be able to have 2 SPILL Admins", each with
 * everything an Admin who signs in with the password has. The intranet's seventh label, ADMIN_LABEL, is not a
 * SPILL role: it isn't membership, takes no training and is never matched. Its holder gets the Admin's
 * standing (every staff role's standard permissions, testing mode, and changing what each role can do), apart
 * from that account's password. Because any intranet super admin can move a label, it gives nothing until an
 * Admin who signs in with the password confirms that person in it, once (role_confirmations, role
 * ADMIN_ROLE), and no more than ADMIN_LIMIT people can be confirmed at a time. Until then the account can
 * sign in to see that it waits, and nothing more. Losing the label on the intranet ends it at the next sync
 * or revalidation, as for any role. */
export const ADMIN_LABEL = "SPILL Admin";
export const ADMIN_ROLE = "spill_admin";
export const ADMIN_LIMIT = 2;
export const ADMIN_LABEL_CAPS = MASTER_ONLY_CAPS.filter((c) => c !== "master.password" && c !== "ops.callers");
export const holdsAdminLabel = (labels) => (labels || []).some((l) => labelKey(l) === labelKey(ADMIN_LABEL));

/* The same standing by title (the owner, 21 November 2026: "Managing Director should grant SPILL
 * Admin"), as the owner narrowed it on 2 December 2026. The intranet syncs a person's current title
 * beside their labels (people.intranet_title, contract §4); the title Managing Director — and no
 * other — is the one that can carry SPILL Admin with it. Two conditions now stand between the title
 * and the standing, both of them Connect's and SPILL's together:
 *   · DESIGNATION. Connect names ONE Managing Director as the SPILL Admin designee (its own
 *     setting, contract §4), and the feed carries that as people.intranet_admin_designee. A
 *     Managing Director who is not the designee produces no grant at all — no standing, and no
 *     confirmation row either.
 *   · CONFIRMATION. The designee's grant waits, like the label's, until a CURRENT SPILL Admin
 *     confirms it (role_confirmations, role ADMIN_TITLE_ROLE; mayConfirm below). Until then the
 *     account can sign in to see that it waits, and nothing more. ADMIN_LIMIT does not count it —
 *     that limit counts confirmations of the label; the title's own limit is ADMIN_TITLE_LIMIT,
 *     one, because there is one designee.
 * The two grants are kept apart in the data — the title in its own column with its own
 * confirmation role, the label in intranet_roles with its role_confirmations row — so neither can
 * cancel the other: losing the title, or the designation moving to another Managing Director,
 * ends the title-granted standing at the next sync and leaves a label grant exactly as it stood,
 * and losing the label does the same the other way. */
export const ADMIN_TITLE = "Managing Director";
export const ADMIN_TITLE_ROLE = "spill_admin_title";
export const ADMIN_TITLE_LIMIT = 1;
export const holdsAdminTitle = (title) => !!title && labelKey(title) === labelKey(ADMIN_TITLE);

/* For a query: true when the TEXT column holds the Managing Director title, trimmed and
 * case-insensitive — the same matching as a label (holdsLabelSql is for text[] columns). */
export function adminTitleSql(column) {
  const key = labelKey(ADMIN_TITLE).replace(/'/g, "''");
  return `lower(btrim(${column}, E' \\t\\r\\n')) = '${key}'`;
}

/* Every role SPILL asks someone to confirm: the roles with a confidential permission, SPILL Admin
 * by label, and SPILL Admin by the Managing Director title (ADMIN_TITLE_ROLE). */
export function confirmationRoles(capsByRole = CAPABILITIES) {
  return [...confirmableRoles(capsByRole), ADMIN_ROLE, ADMIN_TITLE_ROLE];
}

/* The roles a person's labels name, in ROLES order. */
export function rolesFromLabels(labels) {
  const out = new Set();
  for (const l of labels || []) { const r = ROLE_BY_LABEL[labelKey(l)]; if (r) out.add(r); }
  return ROLES.filter((r) => out.has(r));
}

/* For a query that asks the same question as rolesFromLabels in SQL: true when the text[] column holds
 * the role's label, trimmed and case-insensitive. The label is one of SPILL_LABELS, written here as a
 * literal (none holds a quote), so no caller passes anything of its own. */
export function holdsRoleSql(column, role) {
  if (!LABEL_FOR_ROLE[role]) return "FALSE";
  return holdsLabelSql(column, LABEL_FOR_ROLE[role]);
}

/* The same for any intranet label, such as ADMIN_LABEL. */
export function holdsLabelSql(column, label) {
  const key = labelKey(label).replace(/'/g, "''");
  return `EXISTS (SELECT 1 FROM unnest(${column}) AS held(label) WHERE lower(btrim(held.label, E' \\t\\r\\n')) = '${key}')`;
}

/* True when the text[] column holds any of the six SPILL labels: everyone who goes through onboarding. */
export function holdsAnyRoleSql(column) {
  return `(${ROLES.map((r) => holdsRoleSql(column, r)).join(" OR ")})`;
}

/* Whether this principal may confirm (or decline) someone in `role`. The owner's ruling, 9 October 2026:
 * the intranet syncs who holds each role, an Associate Director confirms them, whatever the role, and a
 * master admin is the fail-safe. roles.confirm is fixed to the Associate Director and is confidential, so
 * it counts only once that Associate Director is confirmed; a Response Coordinator no longer confirms.
 * Nobody decides their own (the callers check); a master admin covers the first Associate Director. */
export function mayConfirm(principal, role) {
  // SPILL Admin: only an Admin who signs in with the password (or that account's linked Connect sign-in).
  if (role === ADMIN_ROLE) return !!principal.master;
  // SPILL Admin by title (the owner, 2 December 2026): a CURRENT SPILL Admin confirms it — anyone
  // whose Admin standing is in effect now (a master admin, a confirmed label Admin, or a confirmed
  // title Admin). A designee whose own grant still waits has admin === false, so the waiting grant
  // can never confirm itself into effect; the master admin is the fail-safe for the first one.
  if (role === ADMIN_TITLE_ROLE) return !!principal.admin;
  if (!ROLES.includes(role)) return false;
  return !!principal.master || principal.has("roles.confirm");
}

/* Build the principal from the person row, confirmations, supporter state and practice presence.
 * `capsByRole` is CAPABILITIES after a master admin's changes (permissions.mjs › effectiveCapabilities).
 * `roles` is every role the person holds; `pending` the ones whose confidential permissions wait for
 * confirmation (or were declined), while the rest of each role's permissions apply. */
export function buildPrincipal({ person, confirmations = [], supporter = null, currentYearStatus = null, hasPractice = false, capsByRole = CAPABILITIES }) {
  if (person.account_kind === "master") return masterPrincipal(person);
  const open = person.intranet_active && !person.removed_from_spill;
  const roles = open ? rolesFromLabels(person.intranet_roles) : [];
  const confirmed = new Set(confirmations.filter((c) => c.status === "confirmed").map((c) => c.role));
  const pending = [];
  const caps = new Set();
  for (const r of roles) {
    const list = capsByRole[r] || CAPABILITIES[r];
    const waits = list.some(isConfidentialCap) && !confirmed.has(r);
    if (waits) pending.push(r);
    for (const c of list) if (!waits || !isConfidentialCap(c)) caps.add(c);
  }
  const liveSupporter = roles.includes("supporter") && !!supporter && supporter.record_status === "Active" && currentYearStatus === "Active";
  if (liveSupporter) for (const c of LIVE_SUPPORTER_CAPS) caps.add(c);
  if (hasPractice && open) for (const c of PRACTICE_CAPS) caps.add(c);
  // Everyone goes through onboarding (the owner, 10 October 2026): anyone holding a SPILL role who isn't an
  // activated supporter with an Active year has their own forms and the resource list, whatever the
  // role. A coordinator's own permissions are unchanged; a Student Supporter's live ones still need activation.
  const onboarding = open && roles.length > 0 && !(supporter && supporter.record_status === "Active" && currentYearStatus === "Active");
  if (onboarding) for (const c of PRACTICE_CAPS) caps.add(c);
  // SPILL Admin (above): the label's standing once confirmed; until then, only signing in to see that
  // it waits. The Managing Director title's grant reaches only the one designee Connect names
  // (intranet_admin_designee), and only once a current SPILL Admin confirms it; until then the same
  // waiting state. A Managing Director who is not the designee holds no grant at all. Neither grant
  // disturbs the other (ADMIN_TITLE, above).
  const adminHeld = open && holdsAdminLabel(person.intranet_roles);
  const adminTitleHeld = open && holdsAdminTitle(person.intranet_title) && !!person.intranet_admin_designee;
  const adminTitle = adminTitleHeld && confirmed.has(ADMIN_TITLE_ROLE);
  const admin = (adminHeld && confirmed.has(ADMIN_ROLE)) || adminTitle;
  if (adminHeld && !admin) { pending.push(ADMIN_ROLE); caps.add("portal.access"); }
  if (adminTitleHeld && !admin) { pending.push(ADMIN_TITLE_ROLE); caps.add("portal.access"); }
  if (admin) {
    for (const r of MASTER_ROLES) for (const c of CAPABILITIES[r]) caps.add(c);
    for (const c of ADMIN_LABEL_CAPS) caps.add(c);
  }
  // Every role gives portal access (fixed, permissions.mjs), so someone waiting for confirmation can
  // always sign in to see that status.
  return {
    personId: person.id,
    name: person.preferred_name || person.name || person.email,
    email: person.email,
    roles, pending, caps, liveSupporter, onboarding, admin, adminTitle,
    ssid: supporter ? supporter.ssid : null,
    has(cap) { return caps.has(cap); },
    hasAny(...cs) { return cs.some((c) => caps.has(c)); },
  };
}

function masterPrincipal(person) {
  const caps = new Set(MASTER_ONLY_CAPS);
  for (const r of MASTER_ROLES) for (const c of CAPABILITIES[r]) caps.add(c);
  return {
    personId: person.id, name: person.name, email: person.email, master: true, admin: true,
    roles: [...MASTER_ROLES], pending: [], caps, liveSupporter: false, ssid: null,
    has(cap) { return caps.has(cap); },
    hasAny(...cs) { return cs.some((c) => caps.has(c)); },
  };
}
