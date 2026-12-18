/* Offer pauses (owner ruling, 18 November 2026). The yearly Available switch stays the one candidacy gate; this
 * module owns the pause record behind it (migration 048): who set the current pause, and whether a coordinator
 * must clear it. Three things live here:
 *   1. Decline counting — a supporter's declines this program year, and the current streak of consecutive ACTIVE
 *      declines (declines they chose; an offer that simply ran out of time is never a decline). The streak
 *      restarts when the supporter accepts an offer and when an automatic pause is applied, so each pause
 *      takes its own run of declines.
 *   2. The automatic pause — at the setting matching.decline_pause_at declines in a row, offers pause and the
 *      supporter is emailed (kind supporter_paused). A second automatic pause with no completed SPILL since the
 *      first (a completed SPILL is a response of theirs that formed part of a sent package — assignment status
 *      'included', set when the final send happens) can only be cleared by a coordinator.
 *   3. Clearing — a supporter turns their own offers back on unless a coordinator must clear the pause; a
 *      coordinator clears any pause from the supporter's record (permission applicants.manage, the same one that
 *      manages supporter records). Every clear is audit-logged who/when; no reason is recorded anywhere. */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { enqueue } from "../mail/queue.mjs";
import { getSetting, currentYear } from "../settings.mjs";
import { syncTouch } from "../outbox.mjs";
import { siteOrigin } from "../testing-flag.mjs";

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

async function yearRow(db, personId, yearLabel) {
  return (await db.query(`SELECT * FROM supporter_years WHERE person_id = $1 AND program_year = $2`, [personId, yearLabel])).rows[0] || null;
}

/** The open pause row for a person, or null. At most one row is open at a time (unique index). */
export async function openPause(db, personId) {
  return (await db.query(`SELECT * FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL ORDER BY set_at DESC LIMIT 1`, [personId])).rows[0] || null;
}

/** What the portal shows about a supporter's pause: whether offers are off, who set the pause, and whether a
 *  coordinator has to clear it. */
export async function pauseState(db, personId) {
  const yearLabel = (await currentYear(db)).label;
  const sy = await yearRow(db, personId, yearLabel);
  const pause = sy && sy.availability !== "Available" ? await openPause(db, personId) : null;
  return {
    year: yearLabel,
    availability: sy ? sy.availability : null,
    paused: Boolean(sy && sy.availability !== "Available"),
    setBy: pause ? pause.set_by : null,
    coordinatorClear: Boolean(pause && pause.coordinator_clear),
    setAt: pause ? pause.set_at : null,
  };
}

/** Decline totals for a set of people in one program year: how many offers they declined this year, and the
 *  current run of consecutive declines. The run restarts at an acceptance and at an automatic pause — each
 *  pause takes its own run of declines, and a pause is never re-triggered by the run that caused it. Test
 *  SPILLs count only for fictional supporters (ruling D9, 24 November 2026): a fixture supporter's
 *  declines on test SPILLs count toward their own pause, so the pause can be practised in Testing Mode;
 *  a non-fixture person's declines on test SPILLs never count. */
export async function declineCounts(db, personIds, yearLabel) {
  const out = new Map(personIds.map((id) => [id, { total: 0, streak: 0 }]));
  if (!personIds.length) return out;
  const rows = (await db.query(
    `SELECT a.person_id,
            COUNT(*) FILTER (WHERE c.program_year = $2)::int AS total,
            COUNT(*) FILTER (WHERE c.program_year = $2 AND a.declined_at > GREATEST(
              COALESCE((SELECT MAX(a2.accepted_at) FROM assignments a2 WHERE a2.person_id = a.person_id AND a2.accepted_at IS NOT NULL), '-infinity'::timestamptz),
              COALESCE((SELECT MAX(sp.set_at) FROM supporter_pauses sp WHERE sp.person_id = a.person_id AND sp.set_by = 'system'), '-infinity'::timestamptz)))::int AS streak
       FROM assignments a
       JOIN cases c ON c.id = a.case_id
       JOIN people dp ON dp.id = a.person_id
      WHERE a.person_id = ANY($1::uuid[]) AND a.status = 'declined' AND (NOT c.is_test OR dp.account_kind = 'fixture')
      GROUP BY a.person_id`,
    [personIds, yearLabel])).rows;
  for (const r of rows) out.set(r.person_id, { total: r.total, streak: r.streak });
  return out;
}

/** The Settings › Declines list (the owner, 18 November 2026: the counts live in Settings, never on the
 *  Membership list or record, "to avoid shaming people by assigning them a visible count"): every supporter
 *  with at least one counted decline this program year — name, the year's total, the current streak, and
 *  whether their offers are paused (an open pause row, as the Membership pipeline reads it) and whether a
 *  coordinator must clear that pause. Most declines first, then most in a row, then name. */
export async function declineReport(db) {
  const yearLabel = (await currentYear(db)).label;
  const ids = (await db.query(
    `SELECT DISTINCT a.person_id FROM assignments a JOIN cases c ON c.id = a.case_id
       JOIN people dp ON dp.id = a.person_id
      WHERE a.status = 'declined' AND (NOT c.is_test OR dp.account_kind = 'fixture') AND c.program_year = $1`,
    [yearLabel])).rows.map((r) => r.person_id);
  if (!ids.length) return { year: yearLabel, supporters: [] };
  const counts = await declineCounts(db, ids, yearLabel);
  const people = (await db.query(
    `SELECT id, name, preferred_name, email FROM people WHERE id = ANY($1::uuid[])`, [ids])).rows;
  const pauses = (await db.query(
    `SELECT person_id, coordinator_clear FROM supporter_pauses WHERE cleared_at IS NULL AND person_id = ANY($1::uuid[])`,
    [ids])).rows;
  const pausedBy = new Map(pauses.map((r) => [r.person_id, r.coordinator_clear]));
  const supporters = [];
  for (const p of people) {
    const c = counts.get(p.id) || { total: 0, streak: 0 };
    if (!c.total) continue;
    supporters.push({ personId: p.id, name: p.preferred_name || p.name, email: p.email, declines: c,
      paused: pausedBy.has(p.id), coordinatorClear: pausedBy.get(p.id) === true });
  }
  supporters.sort((a, b) => b.declines.total - a.declines.total || b.declines.streak - a.declines.streak
    || a.name.localeCompare(b.name));
  return { year: yearLabel, supporters };
}

/** Has this supporter completed a SPILL since the given moment? "Completed" = one of their responses formed part
 *  of a sent package: the assignment's status becomes 'included' when the final send happens. */
export async function completedSpillSince(db, personId, since) {
  const rows = (await db.query(
    `SELECT 1 FROM assignments a JOIN cases c ON c.id = a.case_id
      WHERE a.person_id = $1 AND a.status = 'included' AND a.updated_at > $2
        AND (NOT c.is_test OR EXISTS (SELECT 1 FROM people p WHERE p.id = a.person_id AND p.account_kind = 'fixture')) LIMIT 1`,
    [personId, since])).rows;
  return rows.length > 0;
}

export async function recordPause(db, { personId, yearLabel, setBy, coordinatorClear }) {
  // At most one open row per person (unique index). Availability is the state; an open row left behind by a
  // hand edit to the year row is stale by definition, so close it rather than fail the pause being recorded.
  await db.query(`UPDATE supporter_pauses SET cleared_at = now() WHERE person_id = $1 AND cleared_at IS NULL`, [personId]);
  const row = (await db.query(
    `INSERT INTO supporter_pauses (person_id, program_year, set_by, coordinator_clear) VALUES ($1, $2, $3, $4) RETURNING *`,
    [personId, yearLabel, setBy, coordinatorClear])).rows[0];
  return row;
}

/** Close the open pause row (if any) and turn offers back on for an Active supporter. The caller decides who may
 *  clear; this writes the record and the audit line (by: "self" or "coordinator"). */
export async function applyClear(db, actor, { personId, by = "coordinator" }) {
  const yearLabel = (await currentYear(db)).label;
  await db.query(
    `UPDATE supporter_pauses SET cleared_at = now(), cleared_by = $2 WHERE person_id = $1 AND cleared_at IS NULL`,
    [personId, actor.personId]);
  const sy = await yearRow(db, personId, yearLabel);
  if (sy && sy.annual_status === "Active" && sy.availability !== "Available") {
    await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = now() WHERE person_id = $1 AND program_year = $2`, [personId, yearLabel]);
    await syncTouch(db, "supporter_report", personId);
  }
  await audit(db, {
    actorId: actor.personId, action: "member.pause_clear", targetType: "person", targetId: personId,
    details: { year: yearLabel, by },
  });
  return sy;
}

/** A supporter turns their own offers on or off (Your Account switch). Turning off records a supporter-set
 *  pause; turning on is refused when the open pause needs a coordinator to clear it. */
export async function setOwnAvailability(db, actor, { available }) {
  const yearLabel = (await currentYear(db)).label;
  const sy = await yearRow(db, actor.personId, yearLabel);
  if (!sy || sy.annual_status !== "Active") throw new SpillError("availability.not_active", "Only an active Student Supporter can change whether they get SPILL offers.", { status: 400 });
  if (available) {
    const pause = await openPause(db, actor.personId);
    if (pause && pause.coordinator_clear) {
      throw new SpillError("availability.coordinator_clear", "Your offers were paused after repeated declines, and a coordinator needs to turn them back on. Email the Membership Coordinator and they can clear the pause from your record.", { status: 403 });
    }
    if (sy.availability === "Available" && !pause) return { availability: "Available" };
    await applyClear(db, actor, { personId: actor.personId, by: "self" });
    return { availability: "Available" };
  }
  if (sy.availability !== "Available") return { availability: sy.availability };
  await db.query(`UPDATE supporter_years SET availability = 'Unavailable', updated_at = now() WHERE person_id = $1 AND program_year = $2`, [actor.personId, yearLabel]);
  if (!(await openPause(db, actor.personId))) await recordPause(db, { personId: actor.personId, yearLabel, setBy: "supporter", coordinatorClear: false });
  await syncTouch(db, "supporter_report", actor.personId);
  await audit(db, { actorId: actor.personId, action: "member.availability", targetType: "person", targetId: actor.personId, details: { available: false } });
  return { availability: "Unavailable" };
}

/** A coordinator clears a supporter's pause from their record (permission checked at the action). */
export async function clearPauseByCoordinator(db, actor, { personId }) {
  const pause = await openPause(db, personId);
  const state = await pauseState(db, personId);
  if (!pause && !state.paused) throw new SpillError("availability.not_paused", "This supporter’s offers aren’t paused.", { status: 400 });
  await applyClear(db, actor, { personId });
  return pauseState(db, personId);
}

/** After a decline lands: if the supporter's streak of consecutive declines has reached the setting, pause their
 *  offers and email them. Returns the pause row when one was applied. A test SPILL pauses only a fictional
 *  supporter (ruling D9) — the pause practised inside Testing Mode; a non-fixture person is never paused by
 *  a decline on a test SPILL. A supporter who is already unavailable is left as they are. */
export async function maybeAutoPause(db, { personId, isTestCase }) {
  if (isTestCase) {
    const kind = (await db.query(`SELECT account_kind FROM people WHERE id = $1`, [personId])).rows[0]?.account_kind;
    if (kind !== "fixture") return null;
  }
  const raw = await getSetting(db, "matching.decline_pause_at");
  const threshold = raw === null || raw === undefined ? 3 : Number(raw) || 0;
  if (!threshold) return null;
  const yearLabel = (await currentYear(db)).label;
  const sy = await yearRow(db, personId, yearLabel);
  if (!sy || sy.annual_status !== "Active" || sy.availability !== "Available") return null;
  const counts = await declineCounts(db, [personId], yearLabel);
  if ((counts.get(personId)?.streak || 0) < threshold) return null;

  // A second automatic pause with no completed SPILL since the first one is coordinator-clear only.
  const priors = (await db.query(
    `SELECT set_at FROM supporter_pauses WHERE person_id = $1 AND set_by = 'system' ORDER BY set_at DESC`, [personId])).rows;
  let coordinatorClear = false;
  if (priors.length) {
    coordinatorClear = !(await completedSpillSince(db, personId, priors[0].set_at));
  }

  await db.query(`UPDATE supporter_years SET availability = 'Unavailable', updated_at = now() WHERE person_id = $1 AND program_year = $2`, [personId, yearLabel]);
  const pause = await recordPause(db, { personId, yearLabel, setBy: "system", coordinatorClear });
  await syncTouch(db, "supporter_report", personId);
  // The pause row itself is the system record (set_by 'system', set_at, coordinator_clear); the email below is
  // in the mail queue with the pause's id in its dedupe key.

  const person = (await db.query(`SELECT name, preferred_name, email FROM people WHERE id = $1`, [personId])).rows[0];
  if (person) {
    const origin = await siteOrigin(db);
    // The set pause length (Decline Pause wizard): when one is set and the supporter may clear the
    // pause themselves, the email says when offers come back on their own. 0 (the default) keeps the
    // pause until it is cleared, and the email says only how to clear it.
    const pauseDays = coordinatorClear ? 0 : Number(await getSetting(db, "matching.decline_pause_days", 0)) || 0;
    await enqueue(db, {
      kind: "supporter_paused", recipient: { kind: "person", ref: personId },
      dedupeKey: `supporter_paused:${pause.id}`,
      vars: {
        first_name: firstName(person.preferred_name || person.name),
        portal_link: `${origin}/portal/#/account`,
        back_on_text: coordinatorClear
          ? "When you're ready to respond to SPILLs again, ask a Membership Coordinator to turn your offers back on — they can clear the pause from your record."
          : pauseDays
            ? `Your offers turn back on by themselves after ${pauseDays} days. To start sooner, turn them on under Your Account in the portal.`
            : "When you're ready to respond to SPILLs again, turn your offers back on under Your Account in the portal.",
      },
    });
  }
  return pause;
}

/** End automatic decline pauses whose set length has passed (Decline Pause wizard; the worker runs this
 *  every five minutes). Only system pauses the supporter could clear themselves end this way — a pause a
 *  coordinator must clear stays until a coordinator clears it. Mirrors applyClear, recorded as the system. */
export async function expireDeclinePauses(db, now = new Date()) {
  const days = Number(await getSetting(db, "matching.decline_pause_days", 0)) || 0;
  if (!days) return { cleared: 0 };
  const cutoff = new Date(now.getTime() - days * 86400000);
  const rows = (await db.query(
    `SELECT person_id FROM supporter_pauses
      WHERE cleared_at IS NULL AND set_by = 'system' AND NOT coordinator_clear AND set_at <= $1`, [cutoff])).rows;
  const yearLabel = (await currentYear(db)).label;
  let cleared = 0;
  for (const { person_id: personId } of rows) {
    await db.query(`UPDATE supporter_pauses SET cleared_at = now() WHERE person_id = $1 AND cleared_at IS NULL`, [personId]);
    const sy = await yearRow(db, personId, yearLabel);
    if (sy && sy.annual_status === "Active" && sy.availability !== "Available") {
      await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = now() WHERE person_id = $1 AND program_year = $2`, [personId, yearLabel]);
      await syncTouch(db, "supporter_report", personId);
    }
    await audit(db, {
      actorKind: "system", action: "member.pause_clear", targetType: "person", targetId: personId,
      details: { year: yearLabel, by: "automatic" },
    });
    cleared++;
  }
  return { cleared };
}
