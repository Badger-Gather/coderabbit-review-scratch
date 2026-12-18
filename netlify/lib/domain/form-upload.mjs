/* FORM ANSWERS UPLOAD — the old Google Forms' responses recorded in SPILL (People › Membership › Upload form
 * answers).
 *
 * The owner asked for it on 9 October 2026, with the roster's grandfathering: supporters who answered the
 * old Google Forms before SPILL had its own should be in SPILL as if they had gone through the process
 * normally. For an old form the normal process is Workbook Sync's (apps-script/workbook-sync/Readiness.gs):
 * each response is one readiness event of the form's kind, dated by its Timestamp, and a Coverage & Comfort
 * response carries its answers, topic → comfort, which become the person's topic comfort for matching
 * (readiness.mjs › applyTopicForm: the newest answers count). This records exactly that, from the tab
 * downloaded as CSV (site/shared/form-file.mjs):
 *   - only for people SPILL already holds: a supporter, or an applicant (an application SPILL holds, with no
 *     account yet; the owner, 17 October 2026). An applicant's response is kept under their address, as
 *     Workbook Sync keeps one, which counts toward their application (applicants.mjs › progressRows) and moves
 *     to their account once Connect makes it (people.mjs links held evidence). Anyone else is skipped, never
 *     held: the uploader adds them with the roster first and uploads the file again.
 *   - Data Onboarding's two uploads count as requirements of their own (the owner, 17 October 2026): a row
 *     whose Recognize, Respond, Refer screenshot cell is filled also records `rrr`, and one whose signed
 *     agreement cell is filled records `agreement`, as SPILL's own onboarding form does (forms.mjs › submitForm).
 *     Workbook Sync sends both too since 13.4.0 (Readiness.gs); a file uploaded before still has them to record.
 *   - each response once: its source id is the form, the address and the Timestamp, so uploading the
 *     same file again records nothing more. (Workbook Sync's own ids carry the sheet row and the
 *     milliseconds a CSV leaves out, so if it ever reads the same tab it records the same answers again a
 *     moment later, which changes nothing.)
 *   - each response is also filed as a form response (form_responses), as a portal submission is
 *     (forms.mjs › submitForm), so the tick rests on a record Membership can open and check: the row's
 *     answers mapped onto the form's questions by heading, dated by its Timestamp, under a ref hashed
 *     from its source id — so re-uploading files nothing twice, and a response whose evidence was
 *     recorded before uploads filed responses files its response when the file is uploaded again.
 *     Data Onboarding's upload cells hold the uploads' Drive links, not the files themselves: a filed
 *     response keeps each link under its own heading, as Workbook Sync's filing keeps it
 *     (applicants.mjs › workbookFormResponses), and the `rrr` / `agreement` evidence rests on that.
 *   - a Timestamp is read as Madison time, as the sheet shows it ("9/5/2026 14:33:12"). A response from
 *     before the current program year is kept as history and still sets comfort, but doesn't count toward
 *     this year's requirement (readinessFor).
 * The uploader confirms, and the upload is audited. Nobody is emailed. In testing mode
 * only fictional addresses (example.org) are accepted, and what is recorded goes with the rest of the
 * test data when testing mode is switched off (testing.mjs).
 *
 * The preview and the import run the same plan. The import refuses rows that differ from the ones
 * previewed (the preview's hash), so what is saved is what the uploader saw.
 */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { currentYear } from "../settings.mjs";
import { syncTouch } from "../outbox.mjs";
import { ingestEvents, topicKey } from "./readiness.mjs";
import { formsContent } from "./forms.mjs";
import { zonedInstant } from "../../../site/shared/time.mjs";
import { effectiveForm, allQuestions } from "../../../site/shared/forms.mjs";
import { FORM_KINDS, MAX_FORM_ROWS, MAX_TOPICS, UPLOAD_COLUMNS } from "../../../site/shared/form-file.mjs";

export { MAX_FORM_ROWS };
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FICTIONAL = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@example\.(?:org|com|net)$/;
const UPLOAD_KINDS = Object.keys(UPLOAD_COLUMNS);   // rrr, agreement: readiness kinds of their own
const COMFORT = { "very comfortable": "Very Comfortable", "somewhat comfortable": "Somewhat Comfortable", "not comfortable": "Not Comfortable" };
const cell = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const pad = (n) => String(n).padStart(2, "0");

/* A Timestamp as the sheet shows it, read as Madison time: "9/5/2026 14:33:12" (Google Sheets),
 * "9/5/2026 2:33:12 PM", "2026-09-05 14:33:12", or an instant with its zone ("2026-09-05T19:33:12Z").
 * → Date, or null. */
export function parseStamp(v) {
  const s = cell(v, 40);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([ap])\.?m\.?)?$/i);
  let y, mo, d, hh, mi, ss, ap;
  if (m) [, mo, d, y, hh, mi, ss, ap] = m;
  else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/))) [, y, mo, d, hh, mi, ss] = m;
  else return null;
  [y, mo, d, hh, mi, ss] = [y, mo, d, hh, mi, ss || 0].map(Number);
  if (ap) {
    if (hh < 1 || hh > 12) return null;
    hh = (hh % 12) + (/p/i.test(ap) ? 12 : 0);
  }
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d || y < 2000 || y > 2100) return null;
  if (hh > 23 || mi > 59 || ss > 59) return null;
  const at = zonedInstant(`${y}-${pad(mo)}-${pad(d)}`, `${pad(hh)}:${pad(mi)}`);
  return at ? new Date(at.getTime() + ss * 1000) : null;
}

/* What the uploader sent, cleaned up, with what is wrong with each row. */
export function normalize({ kind, topics, rows }, { testing }) {
  if (!FORM_KINDS.includes(kind)) throw new SpillError("forms.kind", "unknown form");
  if (!Array.isArray(rows) || !rows.length) throw new SpillError("forms.empty", "no rows");
  if (rows.length > MAX_FORM_ROWS) throw new SpillError("forms.too_many", "too many rows", { extra: { max: MAX_FORM_ROWS } });
  const labels = kind === "topic_form" ? (Array.isArray(topics) ? topics : []).map((x) => cell(x, 120)) : [];
  if (labels.length > MAX_TOPICS || labels.some((x) => !topicKey(x)) || new Set(labels.map(topicKey)).size !== labels.length) {
    throw new SpillError("request.invalid", "topics");
  }
  if (kind === "topic_form" && !labels.length) throw new SpillError("forms.no_topics", "no topic columns");
  const now = Date.now();
  const seen = new Set();
  const clean = rows.map((raw, i) => {
    const r = raw && typeof raw === "object" ? raw : {};
    const problems = [];
    const email = cell(r.email, 254).toLowerCase();
    if (!email) problems.push("email_missing");
    else if (!ADDRESS.test(email)) problems.push("email_invalid");
    else if (testing && !FICTIONAL.test(email)) problems.push("not_fictional");
    else if (!testing && FICTIONAL.test(email)) problems.push("fictional_off");
    const stamp = cell(r.at, 40);
    const at = stamp ? parseStamp(stamp) : null;
    if (!stamp) problems.push("date_missing");
    else if (!at) problems.push("date_invalid");
    else if (at.getTime() > now + 60_000) problems.push("date_future");
    let answers = null;
    if (kind === "topic_form") {
      answers = {};
      const given = Array.isArray(r.answers) ? r.answers : [];
      labels.forEach((label, j) => {
        const said = cell(given[j], 40).toLowerCase().replace(/\s+/g, " ");
        if (!said) return;
        if (COMFORT[said]) answers[label] = COMFORT[said];
        else if (!problems.includes("answer_invalid")) problems.push("answer_invalid");
      });
      if (!Object.keys(answers).length && !problems.includes("answer_invalid")) problems.push("no_answers");
    }
    const given = kind === "onboarding_form" && r.uploads && typeof r.uploads === "object" ? r.uploads : {};
    const extras = UPLOAD_KINDS.filter((k) => given[k] === true);
    // The row's cells by heading, for the forms whose answers the client sends that way (Resource
    // Experience, Data Onboarding): the filed response is built from them. Empties are dropped, as a
    // blank cell is no answer; Coverage & Comfort's answers travel as `answers` instead.
    let cells = null;
    if (kind !== "topic_form") {
      cells = {};
      const rawCells = r.cells && typeof r.cells === "object" && !Array.isArray(r.cells) ? r.cells : {};
      for (const [h, v] of Object.entries(rawCells)) {
        if (Object.keys(cells).length >= 80) break;
        const heading = cell(h, 200);
        const value = String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 4000);
        if (heading && value) cells[heading] = value;
      }
    }
    const iso = at ? at.toISOString() : null;
    if (email && iso && seen.has(`${email} ${iso}`)) problems.push("duplicate_row");
    if (email && iso) seen.add(`${email} ${iso}`);
    return { line: Number.isInteger(r.line) && r.line > 0 ? r.line : i + 2, email, at: iso, answers, extras, cells, problems };
  });
  return { kind, topics: labels, rows: clean };
}

/* The same rows always give the same hash. */
export function rowsHash(year, upload) {
  const key = upload.rows.map((r) => [r.line, r.email, r.at, r.answers, r.extras, r.cells]);
  return crypto.createHash("sha256").update(JSON.stringify({ year, kind: upload.kind, key })).digest("hex");
}

const sourceId = (kind, r, testing) => `${testing ? "spill:test:" : ""}upload:form:${kind}:${r.email}:${r.at}`;
/* A row's events: the form's own, then each upload it gave (Data Onboarding's RRR and agreement). */
const rowEvents = (kind, r, testing) => [{ kind, sourceId: sourceId(kind, r, testing) },
  ...r.extras.map((k) => ({ kind: k, sourceId: `${sourceId(kind, r, testing)}:${k}` }))];

/* What each row would do, read in a handful of queries whatever the file's size. */
async function plan(db, upload, { testing }) {
  const { kind, rows } = upload;
  const year = await currentYear(db);
  const emails = [...new Set(rows.map((r) => r.email).filter(Boolean))];
  const people = (await db.query(
    `SELECT id, email, aliases, name, preferred_name, account_kind, removed_from_spill FROM people
      WHERE lower(email) = ANY($1) OR aliases && $1`, [emails])).rows;
  // Applicants with no account under this address yet, newest application first (an application's address is
  // lowercased). A testing-mode upload matches test applications only, as it takes fictional addresses only.
  const known = new Set(people.flatMap((p) => [p.email.toLowerCase(), ...(p.aliases || [])]));
  const applicants = new Map((await db.query(
    `SELECT DISTINCT ON (lower(email)) id, lower(email) AS email, name FROM applicants
      WHERE lower(email) = ANY($1) AND is_test = $2 ORDER BY lower(email), created_at DESC`,
    [emails.filter((e) => !known.has(e)), !!testing])).rows.map((a) => [a.email, a]));
  const ids = rows.filter((r) => r.email && r.at).flatMap((r) => rowEvents(kind, r, testing).map((e) => e.sourceId));
  const recorded = new Set((await db.query(`SELECT source_event_id FROM readiness_events WHERE source_event_id = ANY($1)`, [ids])).rows
    .map((x) => x.source_event_id));
  // The newest comfort answers SPILL holds for each person, so an older response is never taken for theirs.
  const newer = kind !== "topic_form" ? new Map() : new Map((await db.query(
    `SELECT person_id, MAX(effective_at) AS at FROM topic_comfort WHERE person_id = ANY($1) GROUP BY person_id`, [people.map((p) => p.id)])).rows
    .map((x) => [x.person_id, new Date(x.at).getTime()]));

  const out = rows.map((r) => {
    const problems = [...r.problems];
    const notes = [];
    const matches = r.email ? people.filter((p) => p.email.toLowerCase() === r.email || (p.aliases || []).includes(r.email)) : [];
    const person = matches.length === 1 ? matches[0] : null;
    const applicant = !matches.length && r.email ? applicants.get(r.email) || null : null;
    if (matches.length > 1) problems.push("ambiguous");
    else if (!person && !applicant && r.email && !problems.some((x) => x.startsWith("email") || x.includes("fictional"))) problems.push("not_in_spill");
    if (person) {
      if (person.account_kind === "master") problems.push("master_account");
      else if (person.account_kind === "test") problems.push("test_account");
      else if (person.account_kind === "fixture" && !testing) problems.push("fictional_off");
      else if (person.account_kind === "intranet" && testing) problems.push("not_fictional");
      if (person.removed_from_spill) problems.push("removed");
    }
    const events = r.email && r.at ? rowEvents(kind, r, testing) : [];
    let action = "skip";
    if (!problems.length) {
      action = events.every((e) => recorded.has(e.sourceId)) ? "same" : "record";
      if (applicant) notes.push({ code: "applicant" });
      for (const k of r.extras) notes.push({ code: k });
      if (r.answers) notes.push({ code: "answers", n: Object.keys(r.answers).length });
      if (new Date(r.at) < new Date(year.starts_at)) notes.push({ code: "earlier_year", year: year.label });
    }
    return { line: r.line, email: r.email, at: r.at, answers: r.answers, cells: r.cells, action, problems: [...new Set(problems)], notes,
      personId: person ? person.id : null, applicantId: applicant ? applicant.id : null,
      name: person ? person.preferred_name || person.name || "" : applicant ? applicant.name : "", events,
      who: person ? person.id : applicant ? `applicant:${applicant.id}` : null };
  });
  // Comfort: a person's newest response counts, in this file or already in SPILL.
  if (kind === "topic_form") {
    const newest = new Map();
    for (const x of out) if (x.action !== "skip") newest.set(x.who, Math.max(newest.get(x.who) || 0, new Date(x.at).getTime()));
    for (const x of out) {
      if (x.action === "skip") continue;
      const at = new Date(x.at).getTime();
      if (at < newest.get(x.who)) x.notes.push({ code: "superseded" });
      else if (newer.has(x.personId) && newer.get(x.personId) > at) x.notes.push({ code: "newer_in_spill" });
    }
  }
  const count = (a) => out.filter((x) => x.action === a).length;
  const whom = new Set(out.filter((x) => x.action === "record").map((x) => x.who));
  return { year: year.label, kind, testing, rows: out,
    counts: { record: count("record"), same: count("same"), skip: count("skip"), people: whom.size } };
}

/* ---------- the filed response ----------
 * The evidence above says a form was filled in; the filed response is what it said, the record a
 * portal submission leaves (forms.mjs › submitForm) and Membership opens to check. The mapping is
 * Workbook Sync's filing's (applicants.mjs › workbookFormResponses): answers mapped onto the form's
 * questions by label, the response dated by the row's Timestamp and filed under the program year
 * that Timestamp falls in, its ref the hash of the response's own source id. A question the row has
 * no answer for keeps none; a cell no question takes is kept under its own heading, prefixed
 * `upload:`, so nothing the file carried is lost — Data Onboarding's upload cells among them, whose
 * Drive links are what the `rrr` and `agreement` evidence rests on. Imports preserve what the old
 * form held; they do not re-validate it against the form as it stands now. */

/* Headings and labels, compared the way people reword them: case, punctuation and spacing aside.
 * The looser form also sets "&" and "and" aside: a sheet's topics say "Grief and Loss" where the
 * form's rows say "Grief & Loss", and both mean the same row. */
const normHeading = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const looseHeading = (s) => normHeading(s).replace(/ and /g, " ");

/* The option a cell means, when the form's wording for it has drifted a little. */
function uploadedOption(q, value) {
  const opts = q.options || [];
  return opts.find((o) => o === value)
    || opts.find((o) => o.toLowerCase() === value.toLowerCase())
    || opts.find((o) => normHeading(o) === normHeading(value))
    || null;
}

/* A Coverage & Comfort cell, read the way readiness.mjs reads one (its canonicalComfort). */
function uploadedComfort(value) {
  const t = String(value || "").toLowerCase();
  if (t.includes("very comfortable")) return "Very Comfortable";
  if (t.includes("somewhat comfortable")) return "Somewhat Comfortable";
  if (t.includes("not comfortable")) return "Not Comfortable";
  return null;
}

/* One row's answers, mapped onto the form's questions by label. `topics` is Coverage & Comfort's
 * answers map (the row's `answers`), its keys matched to the form's rows by label, "&" and "and"
 * aside; the other forms read the row's cells by heading. */
function uploadedAnswers(kind, def, cells, topics) {
  const list = [];
  for (const [heading, v] of Object.entries(cells || {})) {
    const value = String(v == null ? "" : v).trim();
    if (value) list.push({ heading, norm: normHeading(heading), loose: looseHeading(heading), value, used: false });
  }
  // The columns the upload itself reads structurally (the timestamp, the addresses) are not answers.
  for (const c of list) if (["timestamp", "wisc email", "email", "email address"].includes(c.norm)) c.used = true;
  const findCell = (label) => {
    const want = normHeading(label);
    if (!want) return null;
    const loose = looseHeading(label);
    return list.find((c) => !c.used && c.norm === want)
      || list.find((c) => !c.used && want.length >= 8 && c.norm.includes(want))
      || list.find((c) => !c.used && c.norm.length >= 8 && want.includes(c.norm))
      || list.find((c) => !c.used && c.loose === loose)
      || list.find((c) => !c.used && loose.length >= 8 && c.loose.includes(loose))
      || list.find((c) => !c.used && c.loose.length >= 8 && loose.includes(c.loose))
      || null;
  };
  const answers = {};
  for (const q of allQuestions(def)) {
    if (q.type === "file" || q.type === "session") continue;
    if (q.type === "matrix") {
      const ans = {};
      for (const r of q.rows || []) {
        let value = null;
        if (kind === "topic_form" && topics) {
          const label = Object.keys(topics).find((t) => looseHeading(t) === looseHeading(r.label));
          if (label) value = uploadedOption(q, String(topics[label]).trim()) || uploadedComfort(topics[label]);
        }
        if (value === null) {
          const c = findCell(r.label);
          if (c) {
            value = uploadedOption(q, c.value) || (kind === "topic_form" ? uploadedComfort(c.value) : null);
            if (value !== null) c.used = true;
          }
        }
        if (value !== null) ans[r.id] = value;
      }
      if (Object.keys(ans).length) answers[q.id] = ans;
      continue;
    }
    const c = findCell(q.label);
    if (!c) continue;
    if (q.type === "confirm") {
      if (!/^(no|false)$/i.test(c.value)) { answers[q.id] = true; c.used = true; }
      continue;
    }
    if (q.type === "choice" || q.type === "select") {
      const v = uploadedOption(q, c.value);
      if (v !== null) { answers[q.id] = v; c.used = true; }
      continue;
    }
    if (q.type === "checkboxes") {
      const picked = c.value.split(/[;\n]+/).map((x) => uploadedOption(q, x.trim())).filter(Boolean);
      if (picked.length) { answers[q.id] = [...new Set(picked)]; c.used = true; }
      continue;
    }
    answers[q.id] = c.value.slice(0, q.max || (q.type === "short" ? 200 : 3000));
    c.used = true;
  }
  for (const c of list) if (!c.used) answers[`upload:${c.heading.slice(0, 200)}`] = c.value.slice(0, 4000);
  return answers;
}

/* The program year a moment falls in: the latest whose start is at or before it (readiness.mjs
 * counts a form's evidence toward the same year). Null before the first year SPILL knows. */
async function programYearAt(db, at) {
  const y = (await db.query(`SELECT label FROM program_years WHERE starts_at <= $1 ORDER BY starts_at DESC LIMIT 1`, [at])).rows[0];
  return y ? y.label : null;
}

/* File one planned row's response, unless it is already filed. The applicant a response belongs to
 * is the one of the response's own year, as Workbook Sync's filing resolves it; a supporter's is
 * filed on their person. Returns true when this call filed it. */
async function fileUploadedResponse(db, kind, r, { testing, version, data }) {
  const ref = `F-${crypto.createHash("sha256").update(sourceId(kind, r, testing)).digest("hex").slice(0, 10).toUpperCase()}`;
  if ((await db.query(`SELECT 1 FROM form_responses WHERE response_ref = $1`, [ref])).rows.length) return false;
  const year = await programYearAt(db, r.at);
  if (!year) return false;
  let applicant = null;
  if (r.personId) applicant = (await db.query(
    `SELECT * FROM applicants WHERE program_year = $1 AND is_test = $2 AND person_id = $3 ORDER BY created_at DESC LIMIT 1`,
    [year, !!testing, r.personId])).rows[0] || null;
  if (!applicant && !r.personId) applicant = (await db.query(
    `SELECT * FROM applicants WHERE program_year = $1 AND is_test = $2 AND lower(email) = $3 ORDER BY created_at DESC LIMIT 1`,
    [year, !!testing, r.email])).rows[0] || null;
  if (!r.personId && !applicant) return false;   // no one SPILL holds for that year: the evidence stands, the response waits
  const def = effectiveForm(kind, data);
  if (!def) return false;
  const answers = uploadedAnswers(kind, def, r.cells, r.answers);
  const ins = await db.query(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (response_ref) DO NOTHING RETURNING id`,
    [ref, kind, version, year, applicant ? applicant.id : null, r.personId || (applicant ? applicant.person_id : null),
     r.email, JSON.stringify(answers), !!testing, r.at]);
  if (!ins.rows.length) return false;
  if (applicant) {
    await db.query(`INSERT INTO applicant_events (applicant_id, kind, actor_id, details) VALUES ($1, 'form_submitted', NULL, $2)`,
      [applicant.id, JSON.stringify({ form: kind, ref, via: "upload" })]);
    await db.query(`UPDATE applicants SET updated_at = NOW() WHERE id = $1`, [applicant.id]);
    if (!testing) await syncTouch(db, "applicant_report", applicant.id);
  }
  if (!testing) await syncTouch(db, `form_${kind}`, ins.rows[0].id);
  return true;
}

export async function preview(db, body, { testing }) {
  const upload = normalize(body || {}, { testing });
  const p = await plan(db, upload, { testing });
  return { ...p, rows: p.rows.map(({ events: _, answers: __, who: ___, cells: ____, ...x }) => x), hash: rowsHash(p.year, upload), max: MAX_FORM_ROWS };
}

export async function importAnswers(db, actor, { body, hash, confirmed, testing }) {
  if (!confirmed) throw new SpillError("forms.confirm", "confirmation required");
  // One upload at a time, so the same response can't be recorded twice at once.
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('spill.form_upload'))`);
  const upload = normalize(body || {}, { testing });
  const year = (await currentYear(db)).label;
  if (rowsHash(year, upload) !== String(hash || "")) throw new SpillError("forms.preview_stale", "rows differ from the preview", { status: 409 });
  const p = await plan(db, upload, { testing });
  const { version, data } = await formsContent(db);
  const done = { recorded: 0, same: 0, skipped: 0, people: 0, filed: 0 };
  const people = new Set();
  const results = [];
  for (const r of p.rows) {
    if (r.action === "skip") { done.skipped++; results.push({ line: r.line, action: "skip", problems: r.problems }); continue; }
    if (r.action === "record") {
      // The event Workbook Sync would send for this response (Readiness.gs › formEvents_), and one for each upload it gave.
      const res = await ingestEvents(db, r.events.map((e) => ({ sourceEventId: e.sourceId, kind: e.kind, email: r.email, occurredAt: r.at, value: true,
        detail: e.kind === "topic_form" && r.answers ? { topics: r.answers } : {} })), { source: "upload" });
      if (!res.every((x) => x.status === "duplicate")) {
        // The plan found this person, under this upload's lock: anything else is a fault, so nothing is kept. An
        // applicant's response is held under their address (or linked, if Connect made their account meanwhile).
        const bad = res.find((x) => !(x.status === "applied" || x.status === "duplicate" || (r.applicantId && x.status === "held_unlinked")));
        if (bad) throw new SpillError("server.error", `form upload row ${r.line}: ${bad.status}`);
        if (r.applicantId && !testing) await syncTouch(db, "applicant_report", r.applicantId);
        done.recorded++;
        people.add(r.who);
        results.push({ line: r.line, action: "record" });
        if (await fileUploadedResponse(db, p.kind, r, { testing, version, data })) done.filed++;
        continue;
      }
    }
    // Already recorded — this time, or by an upload from before responses were filed: the evidence
    // stands either way, and the response is filed now if it never was.
    if (await fileUploadedResponse(db, p.kind, r, { testing, version, data })) done.filed++;
    done.same++;
    results.push({ line: r.line, action: "same" });
  }
  done.people = people.size;
  await db.query(`INSERT INTO legacy_imports (kind, dry_run, summary, key_id) VALUES ('form_answers', FALSE, $1, 'portal')`,
    [JSON.stringify({ year, form: p.kind, testing, ...done })]);
  await audit(db, { actorId: actor.personId, action: "membership.forms_import",
    details: { year, form: p.kind, testing, rows: p.rows.length, ...done } });
  return { year, kind: p.kind, testing, ...done, results };
}
