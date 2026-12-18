/* People as SPILL knows them: linked to the intranet by an opaque subject, updated (never
 * duplicated) when an address or name changes, and stripped of access the moment the intranet says
 * an account is inactive or no longer in SPILL. */

import { buildPrincipal, rolesFromLabels, MASTER_ROLES, ADMIN_ROLE, ADMIN_TITLE_ROLE, holdsAdminLabel, holdsAdminTitle } from "./roles.mjs";
import { capsByRoleNow } from "./permissions.mjs";
import { audit, caseEvent } from "./audit.mjs";
import { syncTouch } from "./outbox.mjs";
import { applyPersonEvents } from "./domain/readiness.mjs";
import { photoVersionFrom, recordConnectPhoto } from "./domain/photos.mjs";
import { recordConnectAgreement, recordRevisionEvidence } from "./domain/ai-policy.mjs";
import { unlessMissing } from "./db.mjs";
import { invalidateSharedState } from "./shared-state.mjs";

const lc = (s) => String(s || "").trim().toLowerCase();

export async function personById(db, id) {
  const r = await db.query(`SELECT * FROM people WHERE id = $1`, [id]);
  return r.rows[0] || null;
}

/* Address → person, through the current address or any alias the intranet supplied. */
export async function personByEmail(db, email) {
  const e = lc(email);
  if (!e) return null;
  const r = await db.query(`SELECT * FROM people WHERE lower(email) = $1 OR $1 = ANY(aliases) LIMIT 2`, [e]);
  return r.rows.length === 1 ? r.rows[0] : null;
}

export async function loadPrincipal(db, personId) {
  const person = await personById(db, personId);
  if (!person) return null;
  const confirmations = (await db.query(`SELECT role, status FROM role_confirmations WHERE person_id = $1`, [personId])).rows;
  const supporter = (await db.query(`SELECT * FROM supporters WHERE person_id = $1`, [personId])).rows[0] || null;
  const year = (await db.query(
    `SELECT sy.annual_status FROM supporter_years sy JOIN program_years py ON py.label = sy.program_year
      WHERE sy.person_id = $1 AND py.is_current`, [personId])).rows[0];
  const practice = (await db.query(`SELECT 1 FROM practice_attempts WHERE person_id = $1 LIMIT 1`, [personId])).rows.length > 0;
  // A master admin's changes to what each role can do, read on every request so a change applies at once.
  return buildPrincipal({ person, confirmations, supporter, currentYearStatus: year ? year.annual_status : null, hasPractice: practice,
    capsByRole: await capsByRoleNow(db) });
}

/* An Admin (password) account linked to a Connect account shows that Connect account's name, pronouns and photo (the
 * owner, 17 October 2026: "my name on Badger Supports Connect is not syncing down it still only says
 * [the Admin account's own address]"). They come from Connect when the link is made, at each Connect sign-in into the Admin
 * account, and from the Connect feed whenever it carries that Connect account; the Admin account's own name comes
 * back when the link is removed (actions/master.mjs). `personId`: that one Admin row (sign-in, linking); otherwise every
 * Admin row linked to rec.sub. A field Connect didn't send is left as it is. Returns how many rows it updated. */
export async function applyConnectProfileToAdmins(db, rec, { personId = null } = {}) {
  const sub = String(rec.sub || "");
  if (!sub && !personId) return 0;
  const ids = personId ? [personId] : (await db.query(
    `SELECT p.id FROM master_accounts a JOIN people p ON p.master_user = a.account AND p.account_kind = 'master'
      WHERE a.connect_subject = $1`, [sub])).rows.map((r) => r.id);
  let n = 0;
  for (const id of ids) {
    const p = (await db.query(`SELECT * FROM people WHERE id = $1 AND account_kind = 'master' FOR UPDATE`, [id])).rows[0];
    if (!p) continue;
    const text = (v, was, max) => (v === undefined || v === null || !String(v).trim() ? was : String(v).trim().slice(0, max));
    const name = text(rec.name, p.name, 200);
    const preferred = rec.preferredName === undefined ? (rec.name ? name : p.preferred_name) : text(rec.preferredName, name, 200);
    const pronouns = rec.pronouns === undefined ? p.pronouns : String(rec.pronouns || "").slice(0, 60);
    await db.query(`UPDATE people SET name = $2, preferred_name = $3, pronouns = $4, updated_at = NOW() WHERE id = $1`, [id, name, preferred, pronouns]);
    const hasAccess = rec.active !== false && !rec.gone;
    const photo = photoVersionFrom(rec, p, { hasAccess });
    await unlessMissing(db, () => recordConnectPhoto(db, id, photo, { hasAccess }), null, "photos");
    n++;
  }
  return n;
}

/* The Admin account's own name again, when its Connect link is removed: no pronouns, no photo. */
export async function resetAdminProfile(db, personId, accountName) {
  await db.query(`UPDATE people SET name = $2, preferred_name = $2, pronouns = '', updated_at = NOW() WHERE id = $1 AND account_kind = 'master'`, [personId, accountName]);
  await unlessMissing(db, async () => {
    await db.query(`UPDATE people SET photo_version = NULL, photo_fetched = NULL WHERE id = $1`, [personId]);
    await db.query(`DELETE FROM person_photos WHERE person_id = $1`, [personId]);
  }, null, "photos");
}

/* Apply one intranet record (from an SSO assertion, the account feed or a status check).
 * Matching is by subject first; an unlinked fixture/migrated row with the same address is linked
 * to the subject rather than duplicated. Returns { person, changed, deactivated }. */
export async function applyIntranetPerson(db, rec, { source = "feed" } = {}) {
  const sub = String(rec.sub || "");
  if (!sub) throw new Error("intranet record without subject");
  const email = lc(rec.email);
  const aliases = [...new Set((rec.aliases || []).map(lc).filter((a) => a && a !== email))];
  let person = (await db.query(`SELECT * FROM people WHERE intranet_subject = $1 FOR UPDATE`, [sub])).rows[0];
  if (!person && email) {
    // Never a test account's row (lib/test-accounts.mjs) or a master account's (lib/master.mjs › masterAddress): an
    // intranet account with its address is refused below, as a clash.
    person = (await db.query(`SELECT * FROM people WHERE intranet_subject IS NULL AND account_kind IN ('intranet', 'fixture', 'local') AND lower(email) = $1 FOR UPDATE`, [email])).rows[0];
  }
  // Someone a roster upload recorded under another of this account's addresses (roster.mjs).
  if (!person && aliases.length) {
    person = (await db.query(
      `SELECT * FROM people WHERE intranet_subject IS NULL AND account_kind = 'intranet' AND lower(email) = ANY($1) ORDER BY created_at LIMIT 1 FOR UPDATE`, [aliases])).rows[0];
  }
  // Connect's own on/off; what SPILL acts on is that, unless SPILL suspended them (domain/suspension.mjs).
  const connectActive = rec.active !== false && !rec.gone;
  const active = connectActive && !(person && person.suspended_at) && !(person && person.central_disabled_at);
  const removed = !!rec.removedFromSpill;
  const labels = Array.isArray(rec.spillRoles) ? rec.spillRoles.map(String) : (person ? person.intranet_roles : []);
  const name = rec.name !== undefined ? String(rec.name || "") : (person ? person.name : "");
  const preferred = rec.preferredName !== undefined ? String(rec.preferredName || "") : (person ? person.preferred_name : "");
  const pronouns = rec.pronouns !== undefined ? String(rec.pronouns || "") : (person ? person.pronouns : "");
  // The person's current title on Connect (contract §4), carried for one use: the Managing Director
  // title is the one that can carry SPILL Admin (roles.mjs › ADMIN_TITLE). A record that doesn't
  // send it leaves the stored title as it is, like the name above; the feed sends it on every record.
  const title = rec.title !== undefined && rec.title !== null ? String(rec.title).trim().slice(0, 120) : (person ? person.intranet_title || "" : "");
  // The intranet's exit mark (graduated / fired), when a record carries it: kept as it was last
  // seen, like the title above — a record that doesn't send it leaves the stored mark as it is.
  const exitKind = rec.exitKind !== undefined && rec.exitKind !== null ? String(rec.exitKind).trim().slice(0, 40) : (person ? person.exit_kind || "" : "");
  const wasExitKind = person ? person.exit_kind || "" : "";
  // Whether Connect names this person the one SPILL Admin designee among the Managing Directors
  // (contract §4; the owner's ruling of 2 December 2026). Only the designee's title produces a
  // grant here. A record that doesn't send the field leaves the stored value as it is; the feed
  // sends it on every record.
  const designee = rec.spillAdminDesignee !== undefined && rec.spillAdminDesignee !== null ? !!rec.spillAdminDesignee : (person ? !!person.intranet_admin_designee : false);
  // Connect's profile photo (contract §14): its version only; the Connect sync fetches the picture (domain/photos.mjs).
  // SPILL keeps none for anyone whose Connect account is off or holds no SPILL role.
  const photo = photoVersionFrom(rec, person, { hasAccess: connectActive && !removed });

  // An address another person row already holds would be a duplicate identity: refuse loudly.
  if (email) {
    const clash = await db.query(`SELECT id FROM people WHERE lower(email) = $1 AND ($2::uuid IS NULL OR id <> $2)`, [email, person ? person.id : null]);
    if (clash.rows.length) throw Object.assign(new Error(`address already linked to another person`), { code: "people.address_clash" });
  }

  let changed = false;
  const wasActive = person ? person.intranet_active && !person.removed_from_spill : false;
  const beforeListed = person ? { name: person.name, preferred_name: person.preferred_name, pronouns: person.pronouns } : null;
  const existed = !!person;
  const wasRemoved = existed && !!person.removed_from_spill;
  const wasTitleGrant = wasActive && holdsAdminTitle(person ? person.intranet_title : "") && !!(person && person.intranet_admin_designee);
  if (!person) {
    person = (await db.query(
      `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles, intranet_title, intranet_admin_designee,
                           removed_from_spill, profile_version, synced_at, connect_active, exit_kind)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW(),$13,$14) RETURNING *`,
      [sub, email, aliases, name, preferred, pronouns, active, labels, title, designee, removed, String(rec.profileVersion || rec.updatedAt || ""), connectActive, exitKind])).rows[0];
    changed = true;
  } else {
    const r = await db.query(
      `UPDATE people SET intranet_subject = $2, email = COALESCE(NULLIF($3,''), email), aliases = $4, name = $5, preferred_name = $6,
              pronouns = $7, intranet_active = $8, intranet_roles = $9, intranet_title = $10, intranet_admin_designee = $11, removed_from_spill = $12, profile_version = $13,
              connect_active = $14, exit_kind = $15, synced_at = NOW(), updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [person.id, sub, email, aliases, name, preferred, pronouns, active, labels, title, designee, removed, String(rec.profileVersion || rec.updatedAt || ""), connectActive, exitKind]);
    const next = r.rows[0];
    changed = next.email !== person.email || String(next.intranet_roles) !== String(person.intranet_roles) ||
      next.intranet_active !== person.intranet_active || next.removed_from_spill !== person.removed_from_spill || next.name !== person.name || next.profile_version !== person.profile_version ||
      next.intranet_title !== (person.intranet_title || "") || next.exit_kind !== (person.exit_kind || "") || next.intranet_admin_designee !== !!(person.intranet_admin_designee);
    if (next.email !== person.email) {
      await audit(db, { actorKind: "system", action: "people.address_changed", targetType: "person", targetId: person.id, details: { source } });
    }
    person = next;
  }
  // The photo by itself, so a sign-in never fails on photos: without the table or column (a migration that didn't
  // run) there is no photo to keep or drop (db.mjs › unlessMissing).
  // A photo they uploaded on SPILL that Connect hasn't taken yet stands (domain/photos.mjs › recordConnectPhoto).
  await unlessMissing(db, async () => {
    if (await recordConnectPhoto(db, person.id, photo, { hasAccess: connectActive && !removed })) person.photo_version = photo;
  }, null, "photos");

  // An agreement to the Badger SPILL AI Policy made on Connect (contract §12): recorded here too, so it isn't asked again.
  await recordConnectAgreement(db, person.id, rec.spillAiPolicy);
  // The same agreement as recorded evidence, when the feed carried it (policy-revisions-v1): kept with
  // its own version, hash and time, so an earlier agreement is never rewritten as the current words.
  await recordRevisionEvidence(db, person.id, rec.spillAiPolicyRevision);

  // Staff roles: a newly asserted one waits for confirmation; a removed one is revoked. Only a role with
  // confidential permissions asks anyone to decide (roles.mjs › confirmableRoles); the others' rows wait
  // unseen, so a role a master admin later gives a confidential permission already lists its holders.
  // SPILL Admin (roles.mjs) is confirmed the same way, by an Admin who signs in with the password.
  const roles = active && !removed ? [...rolesFromLabels(labels), ...(holdsAdminLabel(labels) ? [ADMIN_ROLE] : [])] : [];
  // The Managing Director title's grant rides the same lifecycle under its own role
  // (roles.mjs › ADMIN_TITLE): the designee's title is asserted, so a pending row opens for a
  // current SPILL Admin to confirm; the title ending, or the designation moving to another
  // Managing Director, revokes it — the label's row is never touched by either.
  const titleGrant = active && !removed && holdsAdminTitle(title) && designee;
  if (titleGrant) roles.push(ADMIN_TITLE_ROLE);
  for (const role of [...MASTER_ROLES, ADMIN_ROLE, ADMIN_TITLE_ROLE]) {
    const row = (await db.query(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = $2`, [person.id, role])).rows[0];
    if (roles.includes(role)) {
      // The title's grant is the one exception to the declined re-open below: a decline of it
      // sticks until the designation or the title actually cycles — the row passes through
      // revoked when the grant stops being asserted, and only then can a fresh assertion
      // re-open it. A declined designee who is simply re-synced stays declined, so an Admin's
      // decision is never quietly undone by the feed.
      const reopen = !row || row.status === "revoked" || (row.status === "declined" && role !== ADMIN_TITLE_ROLE);
      if (reopen) {
        if (!row) {
          await db.query(`INSERT INTO role_confirmations (person_id, role, status) VALUES ($1, $2, 'pending')`, [person.id, role]);
        } else {
          // Revoked — and declined (WF-17): a decline used to fall through this branch unchanged,
          // leaving the person permanently unconfirmable in a role they still hold. A fresh
          // assertion from Connect re-opens the question, decided_by/at cleared.
          await db.query(`UPDATE role_confirmations SET status = 'pending', observed_at = NOW(), decided_by = NULL, decided_at = NULL WHERE person_id = $1 AND role = $2`, [person.id, role]);
        }
      }
    } else if (row && (row.status === "confirmed" || row.status === "pending" || (role === ADMIN_TITLE_ROLE && row.status === "declined"))) {
      // A declined title row is revoked here too (the label's declined rows are history and
      // stay): that pass through revoked is what lets a later re-designation re-open the
      // question, while a decline with no cycle stands.
      await db.query(`UPDATE role_confirmations SET status = 'revoked', decided_at = NOW(), note = 'removed on the intranet' WHERE person_id = $1 AND role = $2`, [person.id, role]);
      await audit(db, { actorKind: "system", action: "role.revoked_by_intranet", targetType: "person", targetId: person.id, details: { role } });
    }
  }

  // The title's designation is audited as it comes and goes, as a revocation is above; the grant
  // itself takes effect only when a current SPILL Admin confirms it (the decision is audited in
  // ops.roles.decide). The label's own confirmation row is untouched by it either way
  // (roles.mjs › ADMIN_TITLE).
  if (titleGrant !== wasTitleGrant) {
    await audit(db, { actorKind: "system", action: titleGrant ? "role.admin_title_designated" : "role.admin_title_ended", targetType: "person", targetId: person.id, details: { title } });
  }

  let deactivated = false;
  if (wasActive && (!active || removed)) {
    deactivated = true;
    await endAccess(db, person.id, { reason: "intranet account inactive or removed from SPILL", audit: { actorKind: "system", details: { source, active, removed } } });
  }

  // The account-end emails (the owner, 2 December 2026; domain/membership.mjs): a record that
  // removes a person SPILL already holds, or that brings the graduation mark while their
  // standing is ended — by this record, or already ended before it — writes to them once to
  // say so. The stored mark is the edge: a re-sync of the same record changes nothing, a mark
  // lifted and later set again is a new event, and a mark that arrived while the account still
  // stood fires when the standing ends. A record that only switches the account off — a
  // suspension on either side, a switch-off — sends neither: suspension by design sends no
  // mail at all (domain/suspension.mjs). A person first seen already removed or already
  // graduated gets neither: SPILL never held their account.
  const endedAfter = !active || removed;
  if (existed && exitKind === "graduated" && endedAfter && (wasExitKind !== "graduated" || deactivated)) {
    const { emailAccountGraduated } = await import("./domain/membership.mjs");
    await emailAccountGraduated(db, person);
  } else if (existed && !wasRemoved && removed) {
    const { emailAccountRemoved } = await import("./domain/membership.mjs");
    await emailAccountRemoved(db, person);
  }
  // Roles are re-read from this row on every request, so a narrowed role takes effect at once.

  // Held readiness evidence for this address (or an alias) is linked now.
  const addrs = [person.email, ...(person.aliases || [])].map(lc);
  // (Evidence a testing-mode application recorded is never linked to anyone: domain/forms.mjs.)
  const linked = await db.query(`UPDATE readiness_events SET person_id = $1 WHERE person_id IS NULL AND lower(email) = ANY($2)
                                   AND source_event_id NOT LIKE 'spill:test:%' RETURNING id`, [person.id, addrs]);
  if (linked.rows.length) {
    await applyPersonEvents(db, person.id);
    await audit(db, { actorKind: "system", action: "readiness.linked_held_events", targetType: "person", targetId: person.id, details: { count: linked.rows.length } });
  }

  // An application made with one of these addresses now belongs to this account (domain/applicants.mjs).
  if (person.account_kind === "intranet") {
    const { linkApplicants } = await import("./domain/applicants.mjs");
    await linkApplicants(db, person.id, addrs);
  }

  if (changed || deactivated) {
    await syncTouch(db, "supporter_report", person.id);
    await syncTouch(db, "membership_report", person.id);
  }
  // The Directory is carried by the shared-state note (shared-state.mjs): a change to what it lists
  // empties the note at once. (A photo change empties it in recordConnectPhoto itself.)
  if (!beforeListed || changed || deactivated || beforeListed.name !== person.name ||
      beforeListed.preferred_name !== person.preferred_name || beforeListed.pronouns !== person.pronouns) {
    await invalidateSharedState();
  }
  return { person, changed, deactivated };
}

/* Someone's SPILL access ends at once: an account switched off or removed on Connect (above), or a Student Supporter
 * suspended on SPILL (domain/suspension.mjs). Every session ends first. */
export async function endAccess(db, personId, { reason, audit: auditAs = {} }) {
  await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = $2 WHERE person_id = $1 AND revoked_at IS NULL`, [personId, reason]);
  await audit(db, { action: "people.access_revoked", targetType: "person", targetId: personId, ...auditAs });
  // Their open assignments stay as they are (history is never rewritten), but each SPILL records it
  // so a coordinator can cancel and replace; no further mail reaches them (queue claim check).
  const open = (await db.query(`SELECT case_id, assignment_id FROM assignments WHERE person_id = $1
                                  AND status IN ('approved','offered','accepted','submitted','revision_requested')`, [personId])).rows;
  for (const a of open) await caseEvent(db, a.case_id, "supporter_access_ended", { actorKind: "system", details: { assignment: a.assignment_id } });
  // What they were working on is let go, so it reads as nobody's on Today and anyone may take it (domain/claims.mjs);
  // a start-of-year upload can remove many people at once, and their SPILLs must not wait on someone who can't sign in.
  const held = (await db.query(`UPDATE cases SET current_coordinator = NULL, coordinator_since = NULL, version = version + 1, updated_at = NOW()
                                  WHERE current_coordinator = $1 RETURNING id`, [personId])).rows;
  for (const c of held) {
    await syncTouch(db, "case_report", c.id);
    await caseEvent(db, c.id, "coordinator_access_ended", { actorKind: "system", details: { from: personId } });
  }
  const reviews = (await db.query(`UPDATE leadership_reviews SET assigned_reviewer = NULL, version = version + 1
                                     WHERE assigned_reviewer = $1 AND closed_at IS NULL RETURNING case_id`, [personId])).rows;
  for (const r of reviews) await caseEvent(db, r.case_id, "leadership_reviewer_access_ended", { actorKind: "system", details: { from: personId } });
  await db.query(`DELETE FROM work_claims WHERE person_id = $1`, [personId]);
}
