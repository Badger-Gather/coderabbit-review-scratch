/* ROSTER UPLOAD — Student Supporters added to SPILL from a spreadsheet (People › Membership).
 *
 * The owner asked for it on 9 October 2026. It adds to SPILL's records; it decides nothing the
 * intranet decides. The intranet still says who someone is, whether their account is active and which
 * roles they hold, and nobody gets SPILL access from a roster row alone. Each row:
 *   - finds the person by address (or an alias the intranet supplied). Someone SPILL has never seen is
 *     recorded as waiting for their intranet account: inactive, no roles. The intranet links them by
 *     address the first time it sends them (people.mjs › applyIntranetPerson).
 *   - gives them their permanent SSID: the one in the row, checked as the v12 import checks it (never
 *     one another person holds, never a second one for the same person), or a new one for an Active row.
 *   - records their status for the current program year, unless SPILL already holds one. A decision
 *     SPILL already made is never overwritten.
 *   - grandfathers anyone who ends up with an SSID (the row's, the one SPILL holds, or a new one for a
 *     row marked Active, whose onboarding the uploader confirms) and is Active or Inactive this year:
 *     every requirement this program year is recorded as met, practice included, as SPILL's own evidence
 *     marked { grandfathered: true } (the owner's ruling, 9 October 2026: "if they have an ID they
 *     completed all the requirements"). Renewal Required and Onboarding still have this year's steps to
 *     do, so they get none. Only requirements with no evidence yet are recorded, so uploading the roster
 *     again changes nothing.
 * The onboarding tracker that came before SPILL has a Current Stage column beside its status, which is
 * read when a row's status is blank. Its stages short of Active (Training RSVP, Post-Training
 * Requirements, Practice Spill, Ready to Activate) are none of them activation, so each is recorded as
 * Onboarding, without a supporter ID: Membership activates them in SPILL, which issues the ID and sends
 * the email, once their evidence is in. Its own statuses are read as SPILL's import of the v12 workbook
 * reads them: Renewal Pending is Renewal Required, Paused and Former are Inactive, and every availability
 * but Available is Unavailable. A roster that gives statuses never has a blank one guessed: only a
 * roster with none at all (a plain list of supporters) makes everyone Active.
 * Rows marked Active are activated without SPILL checking onboarding evidence, so the uploader must
 * confirm they finished onboarding, and the upload is audited. Nobody is emailed.
 * Each row's application this year, if it has one, moves past the decision (applicants.mjs › advanceFromRoster;
 * the owner, 11 October 2026): any status but Withdrawn invites it, with no email, and a row that shows they got
 * past training (a supporter ID, or a Current Stage after training) records training as attended. Unchanged rows
 * count too, so uploading a roster that was uploaded before this still moves its applications on.
 * In testing mode only fictional addresses (example.org) are accepted, and they become fictional
 * supporters that go with the rest of the test data when testing mode is switched off.
 *
 * The preview and the import run the same plan. The import refuses rows that differ from the ones
 * previewed (the preview's hash), so what is saved is what the uploader saw.
 */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { newSsid } from "../ids.mjs";
import { syncTouch } from "../outbox.mjs";
import { getSetting, currentYear } from "../settings.mjs";
import { invalidateSharedState } from "../shared-state.mjs";
import { LABEL_FOR_ROLE } from "../roles.mjs";
import { REQUIREMENT_KINDS, KIND_FOR_REQ, requirementsDone } from "./readiness.mjs";
import { advanceFromRoster, POST_TRAINING_STAGES } from "./applicants.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";
import { MAX_ROWS } from "../../../site/shared/roster-file.mjs";

export { MAX_ROWS };
const ANNUAL = { active: "Active", "renewal required": "Renewal Required", renewal: "Renewal Required", inactive: "Inactive", withdrawn: "Withdrawn", onboarding: "Onboarding" };
const OLD_STAGES = ["training rsvp", "post-training requirements", "post training requirements", "practice spill", "ready to activate"];
const OLD_ANNUAL = { "renewal pending": "Renewal Required", paused: "Inactive", former: "Inactive" };
const OLD_UNAVAILABLE = ["temporarily unavailable", "paused", "inactive"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const FICTIONAL = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@example\.(?:org|com|net)$/;
const cell = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/* "2025-09-02", "9/2/2025", "Sep 2, 2025" or "September 2, 2025" (as a spreadsheet shows a date; a time
 * after it is ignored) or empty → ISO date or null; anything else → false. */
function parseDate(v) {
  const s = cell(v, 40).replace(/[ T]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?: ?[ap]\.?m\.?)?$/i, "").trim();
  if (!s) return null;
  let y, m, d;
  let x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (x) [, y, m, d] = x.map(Number);
  else if ((x = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, m, d, y] = x.map(Number);
  else if ((x = s.match(/^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i))) {
    // The month's name or its first letters: "Sep", "Sept", "September".
    m = MONTHS.findIndex((name) => name.startsWith(x[1].toLowerCase())) + 1;
    if (!m) return false;
    [d, y] = [Number(x[2]), Number(x[3])];
  } else return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 2000 || y > 2100) return false;
  return dt.toISOString().slice(0, 10);
}

/* What the uploader sent, cleaned up, with what is wrong with each row. */
export function normalize(rows, { testing }) {
  if (!Array.isArray(rows) || !rows.length) throw new SpillError("roster.empty", "no rows");
  if (rows.length > MAX_ROWS) throw new SpillError("roster.too_many", "too many rows", { extra: { max: MAX_ROWS } });
  const seenEmail = new Set();
  const seenSsid = new Set();
  const anyStatus = rows.some((r) => r && typeof r === "object" && (cell(r.status, 40) || cell(r.stage, 40)));
  return rows.map((raw, i) => {
    const r = raw && typeof raw === "object" ? raw : {};
    const problems = [];
    const name = cell(r.name, 120);
    let email = cell(r.email, 254).toLowerCase();
    if (!email) problems.push("email_missing");
    else if (testing) { if (!FICTIONAL.test(email)) problems.push("not_fictional"); }
    else {
      const a = normalizeAddress(email);
      if (!a.ok) problems.push(FICTIONAL.test(email) ? "fictional_off" : a.reason === "email.domain" ? "email_domain" : "email_invalid");
      else email = a.address;
    }
    if (email && seenEmail.has(email)) problems.push("duplicate_email");
    seenEmail.add(email);
    let ssid = cell(r.ssid, 20).replace(/\s+/g, "");
    if (ssid && /^\d{4,6}$/.test(ssid)) ssid = `#${ssid}`;
    if (ssid && !/^#\d{4,6}$/.test(ssid)) problems.push("ssid_invalid");
    else if (ssid && seenSsid.has(ssid)) problems.push("ssid_duplicate");
    if (ssid) seenSsid.add(ssid);
    // The status this year; the old tracker's Current Stage only when the row has none.
    const given = cell(r.status, 40) || cell(r.stage, 40);
    const said = given.toLowerCase().replace(/\s+/g, " ");
    const stage = OLD_STAGES.includes(said) ? given : null;
    // The tracker's stage beside a status too: whether they got past training (rowTrained), never their status.
    const stageCell = cell(r.stage, 40);
    const trackerStage = stage || (OLD_STAGES.includes(stageCell.toLowerCase().replace(/\s+/g, " ")) ? stageCell : null);
    const was = OLD_ANNUAL[said] ? given : null;
    const status = !said ? (anyStatus ? "" : "Active") : stage ? "Onboarding" : ANNUAL[said] || OLD_ANNUAL[said];
    if (!said && anyStatus) problems.push("status_missing");
    else if (!status) problems.push("status_invalid");
    const availIn = cell(r.availability, 40).toLowerCase().replace(/\s+/g, " ");
    const availability = !availIn ? null : availIn === "available" ? "Available" : availIn === "unavailable" || OLD_UNAVAILABLE.includes(availIn) ? "Unavailable" : false;
    if (availability === false) problems.push("availability_invalid");
    const partIn = cell(r.participation, 40).toLowerCase();
    const participation = !partIn ? null : partIn === "new" ? "New" : partIn === "returning" ? "Returning" : false;
    if (participation === false) problems.push("participation_invalid");
    const startDate = parseDate(r.startDate);
    if (startDate === false) problems.push("date_invalid");
    return { line: Number.isInteger(r.line) && r.line > 0 ? r.line : i + 2, name, email, ssid, status: status || "", stage, trackerStage, was, availability: availability || null,
      participation: participation || null, startDate: startDate || null, problems };
  });
}

/* The same rows always give the same hash. */
export function rowsHash(year, rows) {
  const key = rows.map((r) => [r.line, r.name, r.email, r.ssid, r.status, r.stage, r.trackerStage || null, r.availability, r.participation, r.startDate]);
  return crypto.createHash("sha256").update(JSON.stringify({ year, key })).digest("hex");
}

/* What each row would do, read in a handful of queries whatever the roster's size. */
async function plan(db, rows, { testing }) {
  const year = (await currentYear(db)).label;
  const emails = rows.map((r) => r.email).filter(Boolean);
  const people = (await db.query(
    `SELECT id, email, aliases, name, preferred_name, account_kind, intranet_subject, intranet_active, removed_from_spill FROM people
      WHERE lower(email) = ANY($1) OR aliases && $1`, [emails])).rows;
  const ids = people.map((p) => p.id);
  const supporters = (await db.query(`SELECT person_id, ssid FROM supporters WHERE person_id = ANY($1) OR ssid = ANY($2)`,
    [ids, rows.map((r) => r.ssid).filter(Boolean)])).rows;
  const years = (await db.query(`SELECT person_id, annual_status FROM supporter_years WHERE program_year = $1 AND person_id = ANY($2)`, [year, ids])).rows;
  const ssidOf = new Map(supporters.map((s) => [s.person_id, s.ssid]));
  const holder = new Map(supporters.map((s) => [s.ssid, s.person_id]));
  const yearOf = new Map(years.map((y) => [y.person_id, y.annual_status]));
  const doneBy = await requirementsDone(db, ids, year);

  const seen = new Set();   // one row per person: two addresses for the same person would add them twice
  const out = rows.map((r) => {
    const problems = [...r.problems];
    const notes = [];
    const matches = r.email ? people.filter((p) => p.email.toLowerCase() === r.email || (p.aliases || []).includes(r.email)) : [];
    const person = matches.length === 1 ? matches[0] : null;
    if (matches.length > 1) problems.push("ambiguous");
    if (person && seen.has(person.id) && !problems.includes("duplicate_email")) problems.push("duplicate_person");
    if (person) seen.add(person.id);
    // A fictional supporter that switching testing mode off took away comes back for the next test.
    const restore = !!(testing && person && person.account_kind === "fixture" && (person.removed_from_spill || !person.intranet_active));
    if (person) {
      if (person.account_kind === "master") problems.push("master_account");
      else if (person.account_kind === "test") problems.push("test_account");
      else if (person.account_kind === "fixture" && !testing) problems.push("fictional_off");
      else if (person.account_kind === "intranet" && testing) problems.push("not_fictional");
      if (person.removed_from_spill && !restore) problems.push("removed");
      if (r.name && person.name && r.name.toLowerCase() !== person.name.toLowerCase() && r.name.toLowerCase() !== String(person.preferred_name || "").toLowerCase()) {
        notes.push({ code: "name_differs", name: person.preferred_name || person.name });
      }
    } else if (r.email && !r.name) problems.push("name_missing");
    const hasSsid = person ? ssidOf.get(person.id) || null : null;
    if (r.ssid) {
      const who = holder.get(r.ssid);
      if (hasSsid && hasSsid !== r.ssid) problems.push("ssid_other");
      else if (who && (!person || who !== person.id)) problems.push("ssid_taken");
    }
    const status = r.status;
    const availability = status === "Active" ? r.availability || "Available" : "Unavailable";
    if (status && status !== "Active" && r.availability === "Available") notes.push({ code: "unavailable" });
    const ssid = hasSsid || r.ssid || null;
    const kept = person ? yearOf.get(person.id) || null : null;
    // A new SSID only for someone Active this year, by the status SPILL keeps (its own, if it holds one).
    const newSsidNeeded = !ssid && (kept || status) === "Active";
    const participation = r.participation || (ssid ? "Returning" : "New");
    // Grandfathered: an SSID means they finished onboarding, so each requirement still without evidence.
    const have = person ? doneBy.get(person.id) : null;
    const grandfather = (ssid || newSsidNeeded) && ["Active", "Inactive"].includes(kept || status)
      ? REQUIREMENT_KINDS.filter((k) => !(have && have.has(k))) : [];
    let action = "skip";
    if (!problems.length) {
      const changes = !person || restore || (!hasSsid && (r.ssid || newSsidNeeded)) || !kept || grandfather.length > 0;
      action = !person ? "add" : changes ? "update" : "same";
      if (r.stage) notes.push({ code: "from_stage", stage: r.stage });
      if (r.was) notes.push({ code: "old_status", was: r.was, status });
      if (!person) notes.push({ code: testing ? "new_fictional" : "new_person" });
      else if (restore) notes.push({ code: "restored" });
      else if (person.account_kind === "intranet" && !person.intranet_subject) notes.push({ code: "waiting" });
      if (!hasSsid && r.ssid) notes.push({ code: "ssid_given", ssid: r.ssid });
      if (newSsidNeeded) notes.push({ code: "ssid_new" });
      if (hasSsid) notes.push({ code: "ssid_kept", ssid: hasSsid });
      if (kept) notes.push({ code: "year_kept", year, status: kept });
      else notes.push({ code: "year_set", year, status });
      if (grandfather.length) notes.push({ code: grandfather.length === REQUIREMENT_KINDS.length ? "grandfathered" : "grandfathered_rest", year });
    }
    return { line: r.line, name: r.name, email: r.email, ssid: r.ssid, status, stage: r.stage, trackerStage: r.trackerStage, availability, participation, startDate: r.startDate,
      action, problems: [...new Set(problems)], notes, personId: person ? person.id : null, hasSsid: !!hasSsid, kept: !!kept, restore, newSsid: newSsidNeeded,
      grandfather, keptStatus: kept || null };
  });
  const count = (a) => out.filter((x) => x.action === a).length;
  return { year, testing, rows: out,
    counts: { add: count("add"), update: count("update"), same: count("same"), skip: count("skip"),
      newSsids: out.filter((x) => x.action !== "skip" && x.notes.some((n) => n.code === "ssid_new")).length,
      active: out.filter((x) => x.action !== "skip" && !x.kept && x.status === "Active").length,
      grandfathered: out.filter((x) => x.action !== "skip" && x.grandfather.length).length } };
}

/* Whether a row shows its person got past training: a supporter ID, or a Current Stage after training (read even
 * when the row also has a status). */
const rowTrained = (r, ssid = null) => !!(ssid || r.hasSsid || r.ssid || r.newSsid)
  || POST_TRAINING_STAGES.includes(String(r.trackerStage || r.stage || "").toLowerCase().replace(/\s+/g, " "));

/* The applications this year each row would move past the decision (advanceFromRoster), noted on its row. */
async function applicationsMoved(db, p) {
  const live = p.rows.filter((r) => r.action !== "skip" && r.email);
  if (!live.length) return 0;
  const apps = (await db.query(
    `SELECT id, lower(email) AS email, person_id, status, attendance FROM applicants
      WHERE program_year = $1 AND is_test = $2 AND status IN ('applied','invited') AND (lower(email) = ANY($3) OR person_id = ANY($4))`,
    [p.year, !!p.testing, live.map((r) => r.email), live.map((r) => r.personId).filter(Boolean)])).rows;
  const moved = new Set();
  for (const r of live) {
    const status = r.keptStatus || r.status;
    for (const a of apps.filter((x) => x.email === r.email || (r.personId && x.person_id === r.personId))) {
      const invite = a.status === "applied" && status !== "Withdrawn";
      const train = rowTrained(r) && a.attendance !== "attended" && (a.status === "invited" || invite);
      if (invite) r.notes.push({ code: "application_invite" });
      if (train) r.notes.push({ code: "application_trained" });
      if (!invite && !train && a.status === "applied") r.notes.push({ code: "application_stays" });
      if (invite || train) moved.add(a.id);
    }
  }
  return moved.size;
}

export async function preview(db, rows, { testing }) {
  const clean = normalize(rows, { testing });
  const p = await plan(db, clean, { testing });
  p.counts.applications = await applicationsMoved(db, p);
  return { ...p, hash: rowsHash(p.year, clean), max: MAX_ROWS };
}

export async function importRoster(db, actor, { rows, hash, confirmed, testing }) {
  if (!confirmed) throw new SpillError("roster.confirm", "confirmation required");
  // One upload at a time, so two at once cannot both add the same new person.
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('spill.roster'))`);
  const clean = normalize(rows, { testing });
  const year = (await currentYear(db)).label;
  if (rowsHash(year, clean) !== String(hash || "")) throw new SpillError("roster.preview_stale", "rows differ from the preview", { status: 409 });
  const p = await plan(db, clean, { testing });
  const reqs = {
    New: (await getSetting(db, "membership.new_requirements", {})) || {},
    Returning: (await getSetting(db, "membership.returning_requirements", {})) || {},
  };
  const done = { added: 0, updated: 0, same: 0, skipped: 0, ssidsIssued: 0, yearRows: 0, grandfathered: 0, evidence: 0, applicantsInvited: 0, applicantsTrained: 0 };
  // Each row's application moves past the decision once the row is saved (advanceFromRoster).
  const advance = [];
  const advanceEntry = (r, personId, ssid) => advance.push({ email: r.email, personId, line: r.line, status: r.keptStatus || r.status, trained: rowTrained(r, ssid) });
  let maxSsid = 0;
  // A new SSID is never one this roster gives someone further down (or on a row skipped this time).
  const named = new Set(clean.map((r) => r.ssid).filter(Boolean));
  const issue = async () => { let id; do id = await newSsid(db); while (named.has(id)); return id; };
  const results = [];
  for (const r of p.rows) {
    if (r.action === "skip") { done.skipped++; results.push({ line: r.line, action: "skip", problems: r.problems }); continue; }
    if (r.action === "same") { done.same++; advanceEntry(r, r.personId, null); results.push({ line: r.line, action: "same" }); continue; }
    let personId = r.personId;
    if (!personId) {
      personId = (await db.query(
        `INSERT INTO people (email, name, account_kind, intranet_active, intranet_roles)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [r.email, r.name, testing ? "fixture" : "intranet", testing, testing ? [LABEL_FOR_ROLE.supporter] : []])).rows[0].id;
      done.added++;
    } else {
      done.updated++;
      if (r.restore) {
        await db.query(`UPDATE people SET removed_from_spill = FALSE, intranet_active = TRUE, updated_at = NOW() WHERE id = $1 AND account_kind = 'fixture'`, [personId]);
      }
    }
    let ssid = null;
    if (!r.hasSsid && (r.ssid || r.newSsid)) {
      ssid = r.ssid || await issue();
      if (!r.ssid) done.ssidsIssued++;
      else maxSsid = Math.max(maxSsid, Number(r.ssid.slice(1)));
      await db.query(
        `INSERT INTO supporters (person_id, ssid, activated_at, activated_by, record_status, legacy_source) VALUES ($1, $2, $3, $4, 'Active', 'roster')`,
        [personId, ssid, r.startDate ? new Date(`${r.startDate}T12:00:00Z`) : new Date(), actor.personId]);
    }
    if (!r.kept) {
      const ins = await db.query(
        `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, requirements, activated_at, activated_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (person_id, program_year) DO NOTHING RETURNING person_id`,
        [personId, year, r.participation, r.status, r.availability, JSON.stringify(reqs[r.participation] || {}),
          r.status === "Active" ? new Date() : null, r.status === "Active" ? actor.personId : null]);
      if (ins.rows.length) done.yearRows++;
    }
    // Grandfathered: SPILL's own evidence for each requirement still without any, dated now, so it counts
    // for this program year. A test upload's go when testing mode is switched off (testing.mjs).
    for (const req of r.grandfather) {
      const ev = await db.query(
        `INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source, applied_at)
         VALUES ($1, $2, $3, $4, TRUE, NOW(), $5, 'roster', NOW()) ON CONFLICT (source_event_id) DO NOTHING RETURNING id`,
        [`${testing ? "spill:test:" : ""}roster:grandfathered:${year}:${personId}:${req}`, personId, r.email, KIND_FOR_REQ[req],
          JSON.stringify({ grandfathered: true })]);
      done.evidence += ev.rows.length;
    }
    if (r.grandfather.length) done.grandfathered++;
    await syncTouch(db, "supporter_report", personId);
    await syncTouch(db, "membership_report", personId);
    advanceEntry(r, personId, ssid);
    results.push({ line: r.line, action: r.personId ? "update" : "add", ssid });
  }
  const moved = await advanceFromRoster(db, actor, advance, { year, testing });
  done.applicantsInvited = moved.invited;
  done.applicantsTrained = moved.trained;
  if (maxSsid) await db.query(`UPDATE id_sequences SET next_value = GREATEST(next_value, $1), updated_at = NOW() WHERE name = 'ssid'`, [maxSsid + 1]);
  await db.query(`INSERT INTO legacy_imports (kind, dry_run, summary, key_id) VALUES ('roster', FALSE, $1, 'portal')`, [JSON.stringify({ year, testing, ...done })]);
  await audit(db, { actorId: actor.personId, action: "membership.roster_import", details: { year, testing, rows: p.rows.length, ...done } });
  // An import adds people and restores fictional ones, both of which the Directory lists
  // (shared-state.mjs): empty the note when anyone was added or brought back.
  if (done.added || done.updated) await invalidateSharedState();
  return { year, testing, ...done, results };
}
