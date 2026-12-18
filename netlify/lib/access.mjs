/* WHY SOMEONE CAN OR CAN'T DO SOMETHING — Operations › Roles & Permissions › Find a permission problem.
 *
 * Whether a person can do something is read from roles.mjs › buildPrincipal, the function every request
 * uses (people.mjs › loadPrincipal), fed the same rows; it is never worked out a second time here. This
 * file adds where each permission came from and, for one a person lacks, everything in the way, so the
 * portal can say what to fix and who can fix it. test/permissions-investigate.test.mjs checks the two
 * agree for every fictional person. Nothing here reads SPILL text, a SPILLer's identity or a case.
 *
 * It also keeps the router's refusals (recordRefusal): one row per person, action and day with a count,
 * so whoever looks after roles can find a problem before anyone reports it. Never the request itself;
 * kept only while Refused recently lists them (REFUSAL_DAYS), then the worker drops them.
 */

import { buildPrincipal, ROLE_BY_LABEL, ROLES, CAPABILITIES, LIVE_SUPPORTER_CAPS, MASTER_ONLY_CAPS, MASTER_ROLES, PRACTICE_CAPS,
  ALL_CAPABILITIES, isConfidentialCap, confirmationRoles, ADMIN_ROLE, ADMIN_LABEL, shortTitleFor } from "./roles.mjs";
import { PERMISSIONS_KEY, cleanOverrides, effectiveCapabilities, addRefusal } from "./permissions.mjs";

/* How long a refusal is listed and kept: the same days, so nothing is stored that nobody can see. */
export const REFUSAL_DAYS = 30;

const lc = (s) => String(s || "").trim().toLowerCase();
const nameOf = (p) => p.name || p.preferred_name || p.email;

/* Everything buildPrincipal needs, for one person or for everyone SPILL knows (never a master admin
 * account: it can do everything but a supporter's own work), with who decided each confirmation, and
 * the role permissions as a master admin has adjusted them, with their history. The rows are the ones
 * people.mjs › loadPrincipal reads. */
export async function loadAccess(db, { personId = null } = {}) {
  const only = personId ? [personId] : [];
  const and = (col) => (personId ? `AND ${col} = $1` : "");
  const people = (await db.query(
    `SELECT id, name, preferred_name, email, intranet_roles, intranet_title, intranet_admin_designee, intranet_active, removed_from_spill, account_kind
       FROM people WHERE account_kind <> 'master' ${and("id")}
      ORDER BY lower(COALESCE(NULLIF(name, ''), NULLIF(preferred_name, ''), email))`, only)).rows;
  const confirmations = (await db.query(
    `SELECT rc.person_id, rc.role, rc.status, rc.decided_at, rc.note, d.name AS decided_by
       FROM role_confirmations rc LEFT JOIN people d ON d.id = rc.decided_by WHERE TRUE ${and("rc.person_id")}`, only)).rows;
  const supporters = (await db.query(`SELECT person_id, record_status, ssid FROM supporters WHERE TRUE ${and("person_id")}`, only)).rows;
  const years = (await db.query(
    `SELECT sy.person_id, sy.annual_status FROM supporter_years sy JOIN program_years py ON py.label = sy.program_year
      WHERE py.is_current ${and("sy.person_id")}`, only)).rows;
  const practice = new Set((await db.query(`SELECT DISTINCT person_id FROM practice_attempts WHERE TRUE ${and("person_id")}`, only)).rows.map((r) => r.person_id));
  const setting = (await db.query(`SELECT value FROM settings WHERE key = $1`, [PERMISSIONS_KEY])).rows[0];
  const history = (await db.query(
    `SELECT h.version, h.value, h.updated_at, h.reason, p.name AS updated_by
       FROM settings_history h LEFT JOIN people p ON p.id = h.updated_by WHERE h.key = $1 ORDER BY h.version DESC`, [PERMISSIONS_KEY])).rows;
  const conf = new Map();
  for (const r of confirmations) conf.set(r.person_id, [...(conf.get(r.person_id) || []), r]);
  const sup = new Map(supporters.map((r) => [r.person_id, r]));
  const year = new Map(years.map((r) => [r.person_id, r.annual_status]));
  return {
    capsByRole: effectiveCapabilities(setting ? setting.value : null),
    history,
    people: people.map((person) => ({ person, confirmations: conf.get(person.id) || [], supporter: sup.get(person.id) || null,
      currentYearStatus: year.get(person.id) || null, hasPractice: practice.has(person.id) })),
  };
}

/* When a master admin's change to this role and permission was made, by whom and why: the oldest version
 * in the unbroken run, newest first, that still carries it. */
function changeOf(history, role, cap, kind) {
  let found = null;
  for (const h of history) {
    const o = cleanOverrides(h.value)[role];
    if (o && o[kind].includes(cap)) found = h; else break;
  }
  return found ? { version: Number(found.version), by: found.updated_by || null, at: found.updated_at, reason: found.reason || "" } : null;
}

/* One person: their account, what SPILL makes of each intranet label — the role it is, and whether that
 * role is in effect, partly (its confidential permissions waiting for confirmation, or declined) or off —
 * the live-SPILL check if they are a Student Supporter, and for every permission whether they have it
 * and from where, or everything in the way. `near` marks a permission one of their roles is meant to give. */
export function explain({ person, confirmations, supporter, currentYearStatus, hasPractice }, { capsByRole, history = [] }) {
  const principal = buildPrincipal({ person, confirmations, supporter, currentYearStatus, hasPractice, capsByRole });
  const open = !!person.intranet_active && !person.removed_from_spill;
  const confirmable = confirmationRoles(capsByRole);
  const labels = (person.intranet_roles || []).map((label) => {
    const role = ROLE_BY_LABEL[lc(label)] || (lc(label) === lc(ADMIN_LABEL) ? ADMIN_ROLE : null);
    const c = role && confirmable.includes(role) ? confirmations.find((x) => x.role === role) || null : null;
    // Only a role with confidential permissions is confirmed: waiting, confirmed or declined.
    const confirm = !role || !confirmable.includes(role) ? null
      : c && c.status === "confirmed" ? "confirmed" : c && c.status === "declined" ? "declined" : "waiting";
    // What the role gives besides signing in that is never confidential: in effect while the rest waits.
    const rest = role ? (capsByRole[role] || []).filter((x) => x !== "portal.access" && !isConfidentialCap(x)) : [];
    const state = !role ? (lc(label) === "coordinator" ? "generic" : "unknown")
      : !open ? "off"
      : !confirm || confirm === "confirmed" ? "on"
      : rest.length ? "partly" : confirm;
    return { label: String(label), role, state, confirm,
      decision: c && c.decided_at ? { status: c.status, by: c.decided_by || null, at: c.decided_at, note: c.note || "" } : null };
  });
  const held = ROLES.filter((r) => labels.some((l) => l.role === r));
  const stateOf = (role) => labels.find((l) => l.role === role);

  const sources = (cap) => {
    if (principal.master || principal.admin) return [{ kind: "master" }];
    const out = [];
    for (const r of principal.roles) {
      if (!(capsByRole[r] || []).includes(cap)) continue;
      if (principal.pending.includes(r) && isConfidentialCap(cap)) continue;   // waiting for confirmation
      out.push(CAPABILITIES[r].includes(cap) ? { kind: "role", role: r } : { kind: "added", role: r, change: changeOf(history, r, cap, "add") });
    }
    if (principal.liveSupporter && LIVE_SUPPORTER_CAPS.includes(cap)) out.push({ kind: "live" });
    if (hasPractice && open && PRACTICE_CAPS.includes(cap)) out.push({ kind: "practice" });
    if (principal.onboarding && PRACTICE_CAPS.includes(cap)) out.push({ kind: "onboarding" });
    return out;
  };

  const blockers = (cap) => {
    if (MASTER_ONLY_CAPS.includes(cap)) return [{ kind: "master_only" }];
    const out = [];
    if (!person.intranet_active) out.push({ kind: "inactive" });
    if (person.removed_from_spill) out.push({ kind: "removed" });
    const giving = ROLES.filter((r) => (capsByRole[r] || []).includes(cap));
    if (open) {
      for (const r of held) {
        const l = stateOf(r);
        // A confidential permission their role gives, waiting for their confirmation in it, or declined.
        if (giving.includes(r) && isConfidentialCap(cap) && (l.confirm === "waiting" || l.confirm === "declined")) out.push({ kind: l.confirm, role: r, decision: l.decision });
        if (CAPABILITIES[r].includes(cap) && !giving.includes(r)) out.push({ kind: "taken", role: r, change: changeOf(history, r, cap, "remove") });
      }
    }
    if (LIVE_SUPPORTER_CAPS.includes(cap)) {
      if (!held.includes("supporter")) out.push({ kind: "no_role", giving: ["supporter"], addable: [], refused: [] });
      else if (!supporter || supporter.record_status !== "Active") out.push({ kind: "not_activated", recordStatus: supporter ? supporter.record_status : null });
      else if (currentYearStatus !== "Active") out.push({ kind: "year", yearStatus: currentYearStatus || null });
    } else if (!out.some((b) => b.kind === "waiting" || b.kind === "declined" || b.kind === "taken") && !held.some((r) => giving.includes(r))) {
      const mine = open ? principal.roles : [];
      out.push({ kind: "no_role", giving,
        addable: mine.filter((r) => addRefusal(r, cap) === null),
        refused: mine.map((r) => ({ role: r, reason: addRefusal(r, cap) })).filter((x) => x.reason && x.reason !== "already") });
    }
    return out;
  };

  const caps = {};
  for (const cap of ALL_CAPABILITIES) {
    if (principal.has(cap)) { caps[cap] = { has: true, via: sources(cap) }; continue; }
    const near = held.some((r) => (capsByRole[r] || []).includes(cap) || CAPABILITIES[r].includes(cap))
      || (LIVE_SUPPORTER_CAPS.includes(cap) && held.includes("supporter"));
    caps[cap] = { has: false, near, why: blockers(cap) };
  }
  return {
    person: { id: person.id, name: nameOf(person), email: person.email, title: person.intranet_title || "", active: !!person.intranet_active, removed: !!person.removed_from_spill },
    labels,
    live: held.includes("supporter") ? { on: principal.liveSupporter, activated: !!supporter, recordStatus: supporter ? supporter.record_status : null, yearStatus: currentYearStatus || null } : null,
    practice: !!hasPractice,
    roles: principal.roles,
    adminTitle: !!principal.adminTitle,
    waiting: principal.pending,
    caps,
  };
}

/* One permission: which roles give it, who can use it now and through what, who nearly can (a role meant
 * to give it, with something in the way), and whether a master admin account can. */
export function whoCan(cap, access) {
  const can = [];
  const nearly = [];
  for (const input of access.people) {
    const e = explain(input, access);
    const x = e.caps[cap];
    if (x.has) can.push({ person: e.person, via: x.via });
    else if (x.near) nearly.push({ person: e.person, why: x.why });
  }
  return {
    cap,
    confidential: isConfidentialCap(cap),
    roles: ROLES.map((r) => ({ role: r, gives: (access.capsByRole[r] || []).includes(cap), standard: CAPABILITIES[r].includes(cap),
      live: r === "supporter" && LIVE_SUPPORTER_CAPS.includes(cap) })),
    master: MASTER_ONLY_CAPS.includes(cap) || MASTER_ROLES.some((r) => CAPABILITIES[r].includes(cap)),
    can,
    nearly,
  };
}

/* Everyone who can use `cap` now through their roles, as every request decides it (buildPrincipal), never
 * a master admin account. For the alerts and pickers that once named a role (leadership alerts, reviewers,
 * coordinators), so they follow a master admin's changes to what each role can do. */
/* `spillRole`: only those who also hold one of the six SPILL roles, so someone with the SPILL Admin label alone (the
 * program's advisor) isn't offered as one of the people doing the work, though they can still do it themselves. */
export async function holdersOf(db, cap, { spillRole = false } = {}) {
  const access = await loadAccess(db);
  return access.people
    .map((input) => ({ input, principal: buildPrincipal({ ...input, capsByRole: access.capsByRole }) }))
    .filter(({ principal }) => principal.has(cap) && (!spillRole || principal.roles.length > 0))
    .map(({ input, principal }) => { const p = input.person; return { id: p.id, name: p.name, preferred_name: p.preferred_name, email: p.email, title: shortTitleFor(principal) }; });
}

/* Whether one person can use `cap` now through their roles, as every request decides it; never a master
 * admin account. */
export async function canUse(db, personId, cap) {
  const access = await loadAccess(db, { personId });
  const input = access.people[0];
  return !!input && buildPrincipal({ ...input, capsByRole: access.capsByRole }).has(cap);
}

/* People whose name or address contains what was typed (two characters or more), for the check. */
export async function findPeople(db, q, { limit = 12 } = {}) {
  const term = lc(q);
  if (term.length < 2) return [];
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return (await db.query(
    `SELECT id, name, preferred_name, email, intranet_roles, intranet_active, removed_from_spill FROM people
      WHERE account_kind <> 'master' AND (lower(name) LIKE $1 OR lower(preferred_name) LIKE $1 OR lower(email) LIKE $1)
      ORDER BY lower(COALESCE(NULLIF(name, ''), NULLIF(preferred_name, ''), email)) LIMIT $2`, [like, limit])).rows
    .map((p) => ({ id: p.id, name: nameOf(p), email: p.email, labels: p.intranet_roles || [], active: !!p.intranet_active && !p.removed_from_spill }));
}

/* The router turned this person away for want of a permission (router.mjs). Counted per action and
 * day; the caller must never let a failure here change the refusal itself. */
export async function recordRefusal(db, { personId, action, needs }) {
  if (!personId) return;
  await db.query(
    `INSERT INTO permission_refusals (person_id, action, needs) VALUES ($1, $2, $3)
     ON CONFLICT (person_id, action, day) DO UPDATE SET times = permission_refusals.times + 1, last_at = NOW(), needs = EXCLUDED.needs`,
    [personId, String(action).slice(0, 80), (needs || []).map(String)]);
}

/* A portal page turned away in the browser (staff.mjs › portal.refused), counted as `page:/the/page`. The
 * page's name is the one thing here the server can't check, so one person has at most PAGES_PER_DAY
 * different pages counted a day: far more than the portal has, too few to bury anyone else's refusals. */
export const PAGES_PER_DAY = 40;

export async function recordPageRefusal(db, { personId, page, needs }) {
  const action = `page:${page}`;
  const others = (await db.query(
    `SELECT COUNT(*)::int AS n FROM permission_refusals
      WHERE person_id = $1 AND day = CURRENT_DATE AND action LIKE 'page:%' AND action <> $2`, [personId, action])).rows[0].n;
  if (others >= PAGES_PER_DAY) return false;
  await recordRefusal(db, { personId, action, needs });
  return true;
}

/* Refusals in the last `days` days, one row per person and action, newest first, each saying whether the
 * person could do it now (a fix since, or a role that changed). */
export async function recentRefusals(db, { days = REFUSAL_DAYS } = {}) {
  const rows = (await db.query(
    `SELECT r.person_id, p.name, p.preferred_name, p.email, r.action, MAX(array_to_string(r.needs, ',')) AS needs,
            SUM(r.times)::int AS times, MIN(r.first_at) AS first_at, MAX(r.last_at) AS last_at
       FROM permission_refusals r JOIN people p ON p.id = r.person_id
      WHERE r.day >= CURRENT_DATE - $1::int
      GROUP BY r.person_id, p.name, p.preferred_name, p.email, r.action ORDER BY MAX(r.last_at) DESC LIMIT 200`, [days])).rows;
  if (!rows.length) return [];
  const access = await loadAccess(db);
  const now = new Map(access.people.map((input) => [input.person.id, buildPrincipal({ ...input, capsByRole: access.capsByRole })]));
  return rows.map((r) => {
    const needs = String(r.needs || "").split(",").filter(Boolean);
    const principal = now.get(r.person_id);
    return { person: { id: r.person_id, name: nameOf(r), email: r.email }, action: r.action, needs, times: r.times,
      firstAt: r.first_at, lastAt: r.last_at, canNow: principal ? needs.some((c) => principal.has(c)) : null };
  });
}
