/* formsync.mjs — THE ONBOARDING AND APPLICATION FORM SYNC: ONE PLANNER, TWO RUN MODES.
 * 15 November 2026. Design: CONNECT-ONBOARDING-APPLICATION-SYNC-DESIGN-2026-11-15.md.
 *
 * Modelled on Badger SPILL's workbook sync (badger-spill/apps-script/workbook-sync): form
 * responses arrive as dated, idempotent EVENTS — a stable source id, the moment the form was
 * answered (never the moment the sync ran), the person matched by email — and the system
 * applies each id once. What SPILL's sync deliberately never does, this one never does
 * either: an event decides nothing. Decisions stay with the hiring lifecycle, the invite
 * flow, and the people who resolve this sync's queue.
 *
 * THE RECENCY RULE IS HIS, AND IT IS MECHANICAL. What is in Connect now is the most recent
 * and wins. form_sync_fields holds, per person per field, where the standing value came
 * from and when it was set; the first time the sync meets a person, the values already on
 * the record are baselined as Connect's, dated at the record's own updated_at. An incoming
 * value then has exactly four fates, in this order: the same value is a no-op; a blank
 * Connect field is filled; a genuinely newer form value is PROPOSED (applied by a person in
 * a manual run, filed as a one-click queue item by an automated run — automation never
 * overwrites a filled field); anything older or level is a CONFLICT for the queue, where
 * the Connect value stands until a person chooses otherwise. His example: onboarding
 * information from 10/10 never overrides a Connect update made 10/11.
 *
 * THE SWITCH. Settings carry `titlesOnly`. Off, the sync works as Connect works today:
 * memberType is a synced field and a person is Staff or Volunteer as well as titled. On,
 * the sync never reads, writes or shows memberType anywhere — a person's classification is
 * their title ladder (ladderPlace below): Volunteer with no directorate is a general
 * volunteer, Volunteer with one is a volunteer in that area, then Peer Facilitator,
 * Coordinator, Associate Director, Director. The switch is read at plan time and changes
 * nothing already stored.
 *
 * NO WHY-RECORDING. A queue item records who resolved it, when, and which choice was taken
 * (a code). There is no reason field anywhere in this module.
 */

import crypto from "node:crypto";
import { sql } from "./db.mjs";
import { kvGet, kvSet, kvDel } from "./store.mjs";
import { FIELDS, readCell } from "./fields.mjs";
import { CHOICE_KEY, choiceMatch } from "./choices.mjs";
import { invFromApplication } from "./invitecore.mjs";
import { syncOff } from "./sync-off.mjs";

export const SYNC_FORMS = ["onboarding", "staff-application", "volunteer-application"];
const APPLICATION_FORMS = ["staff-application", "volunteer-application"];

/* The fields a form may move. Everything else on a person — tier, active, credentials,
 * payroll (Workday ID, payroll slot, hours, GSSF title), SPILL role, Prof Dev Interests —
 * is not the sync's, and no event can reach it. */
export const SYNCED_FIELDS = ["name", "pronouns", "phone", "tshirt", "expectedGrad", "bio",
  "instagram", "linkedin", "majors", "funFact", "favProgram", "foodPreferences", "directorate", "roleLevel",
  "internalTitle", "psgSlot", "memberType", "wiscard", "supporterId"];
/* The classification fields: the ones a title-or-track change (queue kind title_change) is
 * about. In titles-only mode memberType drops out of this list everywhere. */
const CLASSIFICATION_FIELDS = ["memberType", "roleLevel", "directorate"];
/* The role-level ladder, lowest first. Lead Peer Facilitator joined it on
   23 November 2026 (Nicholas's ruling, on the hiring design), between Peer
   Facilitator and Coordinator — the Leadership Onboarding form's own ordering. */
const LADDER = ["Volunteer", "Peer Facilitator", "Lead Peer Facilitator", "Coordinator", "Associate Director", "Director"];
const FIELD_BY_KEY = new Map(FIELDS.map((f) => [f.key, f]));
const labelOf = (key) => (FIELD_BY_KEY.get(key) || {}).label || key;

/* The onboarding string's key for each field (CONNECT-ONBOARDING-STRING-HANDOFF-2026-11-14):
 * the workbook script sends its answers under these keys, so the string and the sync read
 * the same form the same way. */
const ONBOARDING_KEYS = { name: "name", pronouns: "pronouns", phone: "phone", tshirt: "tshirt",
  grad: "expectedGrad", bio: "bio", instagram: "instagram", linkedin: "linkedin", majors: "majors",
  funfact: "funFact", favprogram: "favProgram", food: "foodPreferences", directorate: "directorate", rolelevel: "roleLevel",
  title: "internalTitle", psg: "psgSlot", membertype: "memberType", wiscard: "wiscard", supporterid: "supporterId" };
/* Carried by the form, with no Connect home: named on the person's sync record, never stored.
 * Food Preferences left this list when it became a registry field (CF-14); Headshot remains:
 * it is surfaced on the Form Sync screen (the status read and the account proposal), never stored. */
const UNSTORED_KEYS = [["headshot", "Headshot"]];

/* ---------- small helpers ---------- */

const normEmail = (v) => String(v || "").trim().toLowerCase();
const isEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
const hashOf = (v) => crypto.createHash("sha256").update(String(v == null ? "" : v)).digest("hex");
const digitsOf = (v) => String(v || "").replace(/\D/g, "");
const asIso = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d.toISOString() : null; };
const sameValue = (a, b) => String(a == null ? "" : a).trim() === String(b == null ? "" : b).trim();

/* A person's classification in titles-only mode, in the words his ruling used. */
export function ladderPlace(profile) {
  const p = profile || {};
  const level = String(p.roleLevel || "").trim();
  if (LADDER.includes(level) && level !== "Volunteer") return level;
  if (level === "Volunteer") {
    const area = String(p.directorate || "").trim();
    return area ? `Volunteer, ${area}` : "General volunteer";
  }
  return level || "No title yet";
}

/* ---------- settings ---------- */

export const SYNC_SETTINGS_DEFAULTS = Object.freeze({ titlesOnly: false, autoApplyFills: true, version: 0 });

export async function syncSettings() {
  const raw = (await kvGet("form_sync_settings")) || {};
  return {
    titlesOnly: raw.titlesOnly === true,
    autoApplyFills: raw.autoApplyFills !== false,
    version: Number(raw.version) || 0,
  };
}

export async function saveSyncSettings(patch, expectedVersion) {
  const cur = await syncSettings();
  if (Number(expectedVersion) !== cur.version) return { ok: false, error: "stale" };
  const next = {
    titlesOnly: patch.titlesOnly === undefined ? cur.titlesOnly : patch.titlesOnly === true,
    autoApplyFills: patch.autoApplyFills === undefined ? cur.autoApplyFills : patch.autoApplyFills === true,
    version: cur.version + 1,
  };
  await kvSet("form_sync_settings", next);
  return { ok: true, settings: next };
}

/* ---------- staging ---------- */

function cleanEvent(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.sourceEventId || "").trim();
  const kind = String(raw.kind || "");
  const form = String(raw.form || "");
  if (!id || id.length > 300 || !SYNC_FORMS.includes(form)) return null;
  if (kind !== (form === "onboarding" ? "onboarding" : "application")) return null;
  const answers = raw.answers && typeof raw.answers === "object" && !Array.isArray(raw.answers) ? raw.answers : {};
  const email = normEmail(raw.email || answers.email);
  const occurredAt = asIso(raw.occurredAt);
  if (!occurredAt) return null;
  const detail = {};
  if (raw.detail && typeof raw.detail === "object") {
    if (raw.detail.withdrawn === true) detail.withdrawn = true;
    for (const k of ["targetRef", "ref"]) {
      const v = String(raw.detail[k] || "").trim();
      if (v) detail[k] = v.slice(0, 200);
    }
  }
  return { sourceEventId: id, kind, form, email, occurredAt, answers, detail };
}

/* Store a batch of events. A re-delivery is answered "already" and changes nothing — the
 * publicFormIngest rule, and SPILL's. An event with no usable email is still stored, so the
 * queue can show the row as received; it plans as unmatchable. */
export async function stageEvents(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list.slice(0, 200) : []) {
    const ev = cleanEvent(raw);
    if (!ev) { out.push({ sourceEventId: String((raw && raw.sourceEventId) || ""), stored: "refused" }); continue; }
    /* Ask first (CONNECT-HARDENING, 9 December 2026 — the rptGate shape): a re-delivery is
     * the common case, and an INSERT counts as a change even when every row conflicts, so
     * an answered-already batch used to spoil the quiet note the sync's own door now rests
     * on (netlify/actions/formsync.mjs). The INSERT stays as the backstop for two pushes
     * of one new event landing together: both read absent, one takes the row, the other
     * conflicts and answers "already" exactly as before. */
    const have = await sql`SELECT 1 FROM form_sync_events WHERE source_event_id = ${ev.sourceEventId}`;
    if (have.length) { out.push({ sourceEventId: ev.sourceEventId, stored: "already" }); continue; }
    const put = await sql`
      INSERT INTO form_sync_events (source_event_id, kind, form, email, occurred_at, answers, detail)
      VALUES (${ev.sourceEventId}, ${ev.kind}, ${ev.form}, ${ev.email}, ${ev.occurredAt},
              ${JSON.stringify(ev.answers)}::jsonb, ${JSON.stringify(ev.detail)}::jsonb)
      ON CONFLICT (source_event_id) DO NOTHING RETURNING source_event_id`;
    out.push({ sourceEventId: ev.sourceEventId, stored: put.length ? "new" : "already" });
  }
  return out;
}

/* The website's application submissions, materialised as events so one planner reconciles
 * every application, however it arrived. The submission itself is never copied or moved;
 * the event points at it by ref. */
async function materialiseWebsiteApplications() {
  const rows = await sql`
    SELECT s.ref, s.form, s.answers, s.option_ids, s.received_at FROM public_form_submissions s
    WHERE s.form IN ('staff-application', 'volunteer-application')
      AND NOT EXISTS (SELECT 1 FROM form_sync_events e WHERE e.source_event_id = 'connect:form:' || s.ref)`;
  for (const r of rows) {
    await sql`
      INSERT INTO form_sync_events (source_event_id, kind, form, email, occurred_at, answers, detail)
      VALUES (${"connect:form:" + r.ref}, 'application', ${r.form},
              ${normEmail((r.answers || {}).email)}, ${asIso(r.received_at) || new Date().toISOString()},
              ${JSON.stringify(r.answers || {})}::jsonb,
              ${JSON.stringify({ ref: r.ref, website: true, optionIds: r.option_ids || {} })}::jsonb)
      ON CONFLICT (source_event_id) DO NOTHING`;
  }
  return rows.length;
}

/* ---------- reading a person, and what the sync believes about their fields ---------- */

async function personByEmail(email) {
  const rows = await sql`SELECT username, name, tier, active, profile, updated_at FROM people WHERE username = ${email}`;
  return rows[0] || null;
}

const storedValue = (person, key) => key === "name" ? String(person.name || "") : String((person.profile || {})[key] || "");

/* Baseline: the first time the sync meets a person, every standing value is Connect's,
 * dated at the record's own updated_at. Connect starts out winning — his rule. */
async function baselineFields(person) {
  const have = new Set((await sql`SELECT field FROM form_sync_fields WHERE username = ${person.username}`).map((r) => r.field));
  for (const key of SYNCED_FIELDS) {
    if (have.has(key)) continue;
    const v = storedValue(person, key);
    if (!v) continue;
    await sql`INSERT INTO form_sync_fields (username, field, value_hash, source, source_at)
              VALUES (${person.username}, ${key}, ${hashOf(v)}, 'connect', ${person.updated_at})
              ON CONFLICT (username, field) DO NOTHING`;
  }
}

async function provenance(person) {
  const rows = await sql`SELECT field, source, source_at, value_hash FROM form_sync_fields WHERE username = ${person.username}`;
  const out = new Map();
  for (const r of rows) {
    let sourceAt = r.source_at ? new Date(r.source_at).getTime() : 0;
    let source = r.source;
    /* CF-12: a Connect-side edit (the person, an admin, an import) writes the record but never
     * this table, so a stored date can predate the value actually standing. When the standing
     * value's hash differs from the provenance hash, the value standing is Connect-set, dated
     * at the record's own updated_at — the date of the value the planner is comparing against. */
    if (r.value_hash && hashOf(storedValue(person, r.field)) !== r.value_hash) {
      source = "connect";
      sourceAt = person.updated_at ? new Date(person.updated_at).getTime() : sourceAt;
    }
    out.set(r.field, { source, sourceAt });
  }
  return out;
}

async function noteProvenance(username, key, value, source, occurredAt) {
  await sql`INSERT INTO form_sync_fields (username, field, value_hash, source, source_at, updated_at)
            VALUES (${username}, ${key}, ${hashOf(value)}, ${source}, ${occurredAt}, NOW())
            ON CONFLICT (username, field) DO UPDATE
              SET value_hash = EXCLUDED.value_hash, source = EXCLUDED.source, source_at = EXCLUDED.source_at, updated_at = NOW()`;
}

/* One write path for a synced field: the name column, or the profile merge every person
 * editor uses. Nothing else about the record moves. */
async function writeField(username, key, value) {
  if (key === "name") {
    await sql`UPDATE people SET name = ${value}, updated_at = NOW() WHERE username = ${username}`;
  } else {
    await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify({ [key]: value })}::jsonb,
                updated_at = NOW() WHERE username = ${username}`;
  }
}

/* ---------- what an event offers ---------- */

/* An onboarding event's answers, mapped to registry fields and read through the registry's
 * own normalisation (readCell), so the sync stores what the person meant, as an import
 * would. `formrole` is information only, with the string's one exception: Role Level blank
 * and the form's role exactly one of the levels — then it is used, and the offer says so. */
function onboardingOffer(ev, storedChoices) {
  const a = ev.answers || {};
  const fields = {};
  for (const [k, fieldKey] of Object.entries(ONBOARDING_KEYS)) {
    const raw = a[k];
    if (raw == null || String(raw).trim() === "") continue;
    fields[fieldKey] = String(raw);
  }
  let roleFromFormRole = false;
  if (!fields.roleLevel && a.formrole) {
    const f = FIELD_BY_KEY.get("roleLevel");
    const m = choiceMatch(f, String(a.formrole), storedChoices);
    if (m) { fields.roleLevel = m; roleFromFormRole = true; }
  }
  const unstored = UNSTORED_KEYS.filter(([k]) => String(a[k] || "").trim()).map(([k, label]) => ({ key: k, label, value: String(a[k]) }));
  return { fields, unstored, roleFromFormRole, name: String(a.name || "").trim() };
}

/* An application event's classification offer. The member type is the form's own: a staff
 * application proposes Staff, a volunteer application Volunteer — never read in titles-only
 * mode, where the offer is a ladder place instead (directorate + named level). */
function applicationOffer(ev) {
  const a = ev.answers || {};
  const fields = {};
  if (String(a.directorate || "").trim()) fields.directorate = String(a.directorate);
  if (String(a.rolelevel || a.roleLevel || "").trim()) fields.roleLevel = String(a.rolelevel || a.roleLevel);
  if (String(a.supporterid || a.supporterId || "").trim()) fields.supporterId = String(a.supporterid || a.supporterId);
  fields.memberType = ev.form === "staff-application" ? "Staff" : "Volunteer";
  return { fields, name: String(a.name || "").trim() };
}

const offerFor = (ev, storedChoices) => ev.kind === "onboarding" ? onboardingOffer(ev, storedChoices) : applicationOffer(ev);

/* A field value read through the registry. Returns { value } or { invalid: raw }. A closed
 * or fixed list refuses a value outside it (choiceMatch), as a save would. */
function readOfferValue(key, raw, storedChoices) {
  const f = FIELD_BY_KEY.get(key);
  if (!f) return { invalid: raw };
  const { value } = readCell(f, raw);
  if (!value) return { invalid: raw };
  if ((f.pick === "closed" || f.pick === "fixed")) {
    const m = choiceMatch(f, value, storedChoices);
    if (!m) return key === "roleLevel" ? { unknownTitle: value } : { invalid: raw };
    return { value: m };
  }
  return { value };
}

/* ---------- the planner ----------

   One pass over every unplanned event, grouped by person. The plan is data, not action:
   { accounts, fills, proposals, queueItems, held, seen } — the manual run shows it, the
   automated run applies its fills and files the rest. Planning marks its events 'planned'
   with the plan id, so an abandoned preview is simply planned again next time. */

const QUEUE_KINDS = ["duplicate_person", "value_conflict", "newer_value", "invalid_value",
  "title_change", "unknown_title", "duplicate_application", "withdrawn", "no_account", "unmatchable", "held_event"];

function queueItem(kind, email, username, payload) {
  return { id: "fsq_" + crypto.randomBytes(9).toString("hex"), kind, email, username: username || null, payload };
}

/* Any item ever filed under a dedupe key, open or decided. Held events (CF-13) are filed once:
 * a decided held item is never re-filed, so a release that lands while the person is still a
 * super/webadmin does not loop the same question back onto the queue. */
async function anyItemExists(dedupe) {
  const rows = await sql`SELECT 1 FROM form_sync_queue WHERE payload->>'dedupe' = ${dedupe} LIMIT 1`;
  return rows.length > 0;
}

async function openItemExists(dedupe) {
  const rows = await sql`SELECT 1 FROM form_sync_queue WHERE status = 'open' AND payload->>'dedupe' = ${dedupe} LIMIT 1`;
  return rows.length > 0;
}

async function dismissedPair(a, b) {
  const pairs = (await kvGet("form_sync_dismissed_pairs")) || [];
  return pairs.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
}

async function nearMatches(ev, name, phoneDigits) {
  const out = new Map();
  if (name) {
    const rows = await sql`SELECT username, name, tier, active, profile, updated_at FROM people WHERE lower(name) = ${name.toLowerCase()} AND username <> ${ev.email}`;
    for (const r of rows) out.set(r.username, r);
  }
  if (phoneDigits && phoneDigits.length >= 7) {
    const rows = await sql`SELECT username, name, tier, active, profile, updated_at FROM people WHERE username <> ${ev.email}`;
    for (const r of rows) if (digitsOf((r.profile || {}).phone) === phoneDigits) out.set(r.username, r);
  }
  return [...out.values()];
}

const briefPerson = (p) => ({ username: p.username, name: p.name, tier: p.tier, active: p.active,
  memberType: String((p.profile || {}).memberType || ""), roleLevel: String((p.profile || {}).roleLevel || ""),
  directorate: String((p.profile || {}).directorate || ""), internalTitle: String((p.profile || {}).internalTitle || "") });

export async function planSync({ mode }) {
  const settings = await syncSettings();
  const storedChoices = (await kvGet(CHOICE_KEY)) || {};
  await materialiseWebsiteApplications();
  const events = await sql`SELECT * FROM form_sync_events WHERE status IN ('staged', 'planned') ORDER BY occurred_at ASC, received_at ASC`;
  const plan = { id: "fsp_" + crypto.randomBytes(9).toString("hex"), mode, settings,
    createdAt: new Date().toISOString(), accounts: [], fills: [], proposals: [], queueItems: [], held: [], seen: [],
    snapshots: {}, eventIds: events.map((ev) => ev.source_event_id) };
  const byEmail = new Map();
  for (const ev of events) {
    if (!byEmail.has(ev.email)) byEmail.set(ev.email, []);
    byEmail.get(ev.email).push(ev);
  }
  for (const [email, list] of byEmail) await planPerson(plan, email, list, storedChoices);
  await planAcceptedOrphans(plan);
  /* The plan is kept whole, so Apply re-reads exactly what the preview showed; the snapshot
   * of each touched record's updated_at is how Apply knows the ground moved. */
  await kvSet("form_sync_plan:" + plan.id, plan);
  await sql`UPDATE form_sync_events SET status = 'planned', detail = detail || ${JSON.stringify({})}::jsonb, updated_at = NOW()
            WHERE status IN ('staged', 'planned')`;
  return plan;
}

async function planPerson(plan, email, list, storedChoices) {
  const settings = plan.settings;
  const titlesOnly = settings.titlesOnly;
  /* No usable email, or no name anywhere — the forms or the record itself: the row as
   * received is the item. A form that omits the name of somebody Connect already knows is
   * not unmatchable; the record supplies it. */
  const person0 = await personByEmail(email);
  const named = list.map((ev) => offerFor(ev, storedChoices).name || String((ev.answers || {}).name || "").trim()).find(Boolean)
    || (person0 && String(person0.name || "").trim()) || "";
  if (!isEmail(email) || !named) {
    for (const ev of list) {
      plan.queueItems.push(queueItem("unmatchable", email, null, {
        dedupe: "um:" + ev.source_event_id, eventId: ev.source_event_id, form: ev.form,
        occurredAt: asIso(ev.occurred_at), answers: ev.answers || {},
        missing: [!isEmail(email) ? "email" : "", !named ? "name" : ""].filter(Boolean) }));
    }
    return;
  }
  /* CF-38 — an address Connect keeps as somebody's second address (person_alias, the table
   * sign-in itself resolves on every login) is that account for the sync too. Without this the
   * answer was planned as a stranger's: no fills landed, and the no-account path could propose
   * a second record for the same person. The plan is made against the account, under the
   * account's own username; the fills, proposals and queue items record the address the form
   * used, so the match reads as the alias match it is. */
  let person = person0, viaAlias = "";
  if (!person) {
    const al = await sql`SELECT username FROM person_alias WHERE alias = ${email}`;
    if (al.length) {
      person = await personByEmail(al[0].username);
      if (person) viaAlias = email;
    }
  }
  if (!person) {
    await planApplications(plan, email, list, null);
    return planNoAccount(plan, email, list, named, storedChoices);
  }
  const acct = person.username;
  plan.snapshots[acct] = person.updated_at ? new Date(person.updated_at).toISOString() : "";
  /* A super admin's record is never the sync's to write (the invite system's rule, kept).
   * CF-13: a held event is also a queue question, so a person can decide it — Apply returns
   * the event to the pool (it is planned again under the usual rules), Dismiss leaves it held.
   * Filed once per event: a decided held item is never re-filed for the same event. */
  if (person.tier === "super" || person.tier === "webadmin") {
    for (const ev of list) {
      plan.held.push({ eventId: ev.source_event_id, email, why: "super" });
      const dedupe = "held:" + ev.source_event_id;
      if (!(await anyItemExists(dedupe)) && !(await openItemExists(dedupe))) {
        plan.queueItems.push(queueItem("held_event", email, acct, {
          dedupe, eventId: ev.source_event_id, form: ev.form,
          occurredAt: asIso(ev.occurred_at), name: person.name || "", ...(viaAlias ? { alias: viaAlias } : {}) }));
      }
    }
    return;
  }
  await baselineFields(person);
  const prov = await provenance(person);
  const classFields = CLASSIFICATION_FIELDS.filter((k) => !(titlesOnly && k === "memberType"));

  /* Offers per source kind: the latest event of each kind speaks for that kind. */
  const offers = new Map();   // field -> Map(source -> { value, raw, occurredAt, eventId, invalid?, unknownTitle? })
  const offerOf = (ev) => {
    const o = offerFor(ev, storedChoices);
    const source = ev.kind === "onboarding" ? "onboarding" : "application";
    for (const [key, raw] of Object.entries(o.fields)) {
      if (titlesOnly && key === "memberType") continue;
      if (!SYNCED_FIELDS.includes(key)) continue;
      if (!offers.has(key)) offers.set(key, new Map());
      const read = readOfferValue(key, raw, storedChoices);
      offers.get(key).set(source, { ...read, raw, occurredAt: asIso(ev.occurred_at), eventId: ev.source_event_id, form: ev.form });
    }
    return o;
  };
  let latestOnboarding = null;
  for (const ev of list) { offerOf(ev); if (ev.kind === "onboarding") latestOnboarding = ev; }

  /* Title or track change: the application and the onboarding form disagree on a
   * classification field, and at least one of them differs from Connect. Those fields are
   * settled by the one item, not by the per-field rules. */
  const titleFields = [];
  for (const key of classFields) {
    const by = offers.get(key);
    if (!by || !by.has("application") || !by.has("onboarding")) continue;
    const a = by.get("application"), o = by.get("onboarding");
    if (!a.value || !o.value || sameValue(a.value, o.value)) continue;
    const now = storedValue(person, key);
    if (sameValue(a.value, now) && sameValue(o.value, now)) continue;
    titleFields.push(key);
  }
  if (titleFields.length) {
    const pick = (src) => { const out = {}; for (const k of titleFields) { const e = offers.get(k).get(src); out[k] = { value: e.value || "", label: labelOf(k), occurredAt: e.occurredAt, form: e.form }; } return out; };
    const now = {}; for (const k of titleFields) now[k] = { value: storedValue(person, k), label: labelOf(k) };
    plan.queueItems.push(queueItem("title_change", email, acct, {
      dedupe: "tc:" + email, fields: titleFields, application: pick("application"), onboarding: pick("onboarding"),
      connect: now, titlesOnly, ladder: titlesOnly ? ladderPlace(person.profile) : "", ...(viaAlias ? { alias: viaAlias } : {}) }));
    for (const k of titleFields) offers.delete(k);
  }

  /* The per-field rules, in his order. */
  for (const [key, bySource] of offers) {
    /* One voice per field: onboarding speaks last (it is the later form), unless the two
     * sources agree, or only one spoke. A disagreement outside the classification fields
     * (say, two different phones) is the onboarding value, proposed against Connect — the
     * application value stays on the event. */
    const entry = bySource.get("onboarding") || bySource.get("application");
    const label = labelOf(key);
    if (entry.unknownTitle) {
      plan.queueItems.push(queueItem("unknown_title", email, email, {
        dedupe: "ut:" + email + ":" + String(entry.unknownTitle).toLowerCase(), field: key, label,
        raw: entry.unknownTitle, form: entry.form, occurredAt: entry.occurredAt, eventId: entry.eventId,
        connectValue: storedValue(person, key),
        titlesOnly, ladder: LADDER, ...(viaAlias ? { alias: viaAlias } : {}) }));
      continue;
    }
    if (!entry.value) {
      plan.queueItems.push(queueItem("invalid_value", email, email, {
        dedupe: "iv:" + email + ":" + key + ":" + String(entry.raw || "").toLowerCase(), field: key, label,
        raw: String(entry.raw || ""), form: entry.form, occurredAt: entry.occurredAt, eventId: entry.eventId,
        connectValue: storedValue(person, key), ...(viaAlias ? { alias: viaAlias } : {}) }));
      continue;
    }
    const now = storedValue(person, key);
    if (sameValue(entry.value, now)) { plan.seen.push(entry.eventId); continue; }
    if (!now) {
      plan.fills.push({ username: acct, email, name: person.name, field: key, label, value: entry.value,
        source: entry.form === "onboarding" ? "onboarding" : "application", occurredAt: entry.occurredAt, eventId: entry.eventId,
        ...(viaAlias ? { viaAlias } : {}) });
      continue;
    }
    const fieldProv = prov.get(key);
    const connectAt = fieldProv ? fieldProv.sourceAt : (person.updated_at ? new Date(person.updated_at).getTime() : 0);
    const formAt = entry.occurredAt ? new Date(entry.occurredAt).getTime() : 0;
    if (formAt > connectAt) {
      const proposal = { id: entry.eventId + ":" + key, username: acct, email, name: person.name, field: key, label, ...(viaAlias ? { viaAlias } : {}),
        connectValue: now, connectAt: connectAt ? new Date(connectAt).toISOString() : "", formValue: entry.value,
        source: entry.form === "onboarding" ? "onboarding" : "application", occurredAt: entry.occurredAt, eventId: entry.eventId };
      if (plan.mode === "auto") {
        plan.queueItems.push(queueItem("newer_value", email, acct, {
          dedupe: "nv:" + email + ":" + key, field: key, label, connectValue: now, connectAt: proposal.connectAt,
          formValue: entry.value, form: entry.form, occurredAt: entry.occurredAt, eventId: entry.eventId, ...(viaAlias ? { alias: viaAlias } : {}) }));
      } else plan.proposals.push(proposal);
    } else {
      plan.queueItems.push(queueItem("value_conflict", email, acct, {
        dedupe: "vc:" + email + ":" + key, field: key, label, connectValue: now,
        connectAt: connectAt ? new Date(connectAt).toISOString() : "", formValue: entry.value,
        form: entry.form, occurredAt: entry.occurredAt, eventId: entry.eventId, ...(viaAlias ? { alias: viaAlias } : {}) }));
    }
  }

  await planApplications(plan, email, list, person);
  /* An onboarding row for somebody whose account exists is fully planned above; its
   * unstored answers are named on the status read, from the events table itself. */
  void latestOnboarding;
}

/* No account for the address: a near match makes it a duplicate question; an onboarding
 * row makes it an account proposal; an accepted website application with no account and
 * no open invitation makes it a queue item; anything else rests with hiring review. */
async function planNoAccount(plan, email, list, named, storedChoices) {
  const titlesOnly = plan.settings.titlesOnly;
  const latest = list[list.length - 1];
  const offer = offerFor(latest, storedChoices);
  const phoneDigits = digitsOf((offer.fields || {}).phone || (latest.answers || {}).phone || "");
  const near = await nearMatches(latest, named, phoneDigits);
  const fresh = [];
  for (const cand of near) if (!(await dismissedPair(email, cand.username))) fresh.push(cand);
  if (fresh.length) {
    for (const cand of fresh) {
      plan.queueItems.push(queueItem("duplicate_person", email, null, {
        dedupe: "dp:" + email + ":" + cand.username, name: named, form: latest.form,
        occurredAt: asIso(latest.occurred_at), eventId: latest.source_event_id,
        candidate: briefPerson(cand), titlesOnly,
        ladder: titlesOnly ? ladderPlace(cand.profile) : "" }));
    }
    return;
  }
  const onboarding = [...list].reverse().find((ev) => ev.kind === "onboarding");
  if (onboarding) {
    const o = onboardingOffer(onboarding, storedChoices);
    const mapped = {};
    for (const [key, raw] of Object.entries(o.fields)) {
      if (titlesOnly && key === "memberType") continue;
      const read = readOfferValue(key, raw, storedChoices);
      if (read.value) mapped[key] = read.value;
    }
    mapped.name = mapped.name || named;
    const account = { email, name: named, form: onboarding.form, occurredAt: asIso(onboarding.occurred_at),
      eventId: onboarding.source_event_id, mapped, unstored: o.unstored, titlesOnly,
      ladder: titlesOnly ? ladderPlace(mapped) : "" };
    if (plan.mode === "auto") {
      plan.queueItems.push(queueItem("no_account", email, null, {
        dedupe: "na:" + email, ...account }));
    } else plan.accounts.push(account);
    return;
  }
  /* Applications only. An accepted one with nothing downstream is a stall worth a person;
   * the rest are hiring's, and the sync simply marks them seen. */
  for (const ev of list) {
    const ref = (ev.detail || {}).ref;
    if (!ref) { plan.seen.push(ev.source_event_id); continue; }
    const st = (await sql`SELECT decision, account_username FROM hiring_application_state WHERE ref = ${ref}`)[0];
    const open = (await sql`SELECT id FROM account_invites WHERE lower(username) = ${email} AND state IN ('sent', 'held') LIMIT 1`)[0];
    if (st && st.decision === "accepted" && !st.account_username && !open) {
      const sub = (await sql`SELECT form, answers, option_ids FROM public_form_submissions WHERE ref = ${ref}`)[0];
      const fill = sub ? invFromApplication(sub.form, sub.form === "staff-application" ? "Staff" : "Volunteer", sub.answers || {}, sub.option_ids || {}) : null;
      plan.queueItems.push(queueItem("no_account", email, null, {
        dedupe: "na:" + email, email, name: named, form: ev.form, occurredAt: asIso(ev.occurred_at),
        eventId: ev.source_event_id, acceptedRef: ref, mapped: fill ? fill.fields : {}, titlesOnly }));
    } else plan.seen.push(ev.source_event_id);
  }
}

/* Applications, reconciled per person: duplicates paired, withdrawals actioned. Runs for
 * account holders and non-holders alike (planNoAccount returns before this only when it
 * filed its own items — duplicates among applications are checked here for everyone). */
async function planApplications(plan, email, list, person) {
  const apps = list.filter((ev) => ev.kind === "application");
  if (!apps.length) return;
  /* Withdrawals first: a withdrawal event marks its target and raises the downstream item. */
  for (const ev of apps) {
    if (!(ev.detail || {}).withdrawn) continue;
    const targetRef = (ev.detail || {}).targetRef || "";
    const open = (await sql`SELECT id FROM account_invites WHERE lower(username) = ${email} AND state IN ('sent', 'held') LIMIT 1`)[0];
    const accepted = targetRef
      ? (await sql`SELECT decision FROM hiring_application_state WHERE ref = ${targetRef}`)[0]
      : null;
    if (open || (accepted && accepted.decision === "accepted")) {
      plan.queueItems.push(queueItem("withdrawn", email, person ? email : null, {
        dedupe: "wd:" + email + ":" + (targetRef || ev.source_event_id), eventId: ev.source_event_id,
        targetRef, inviteId: open ? open.id : "", decision: accepted ? accepted.decision : "",
        hasAccount: !!person }));
    }
    plan.seen.push(ev.source_event_id);
  }
  const live = [];
  for (const ev of apps) {
    if ((ev.detail || {}).withdrawn || (ev.detail || {}).duplicateOf || (ev.detail || {}).withdrawnTarget) continue;
    live.push(ev);
  }
  if (live.length < 2) { for (const ev of live) plan.seen.push(ev.source_event_id); return; }
  /* One of them already decided or linked: the others are its duplicates, marked, not queued. */
  let anchor = null;
  for (const ev of live) {
    const ref = (ev.detail || {}).ref;
    if (!ref) continue;
    const st = (await sql`SELECT decision, account_username FROM hiring_application_state WHERE ref = ${ref}`)[0];
    if (st && (st.decision !== "pending" || st.account_username)) { anchor = ev; break; }
  }
  if (anchor) {
    for (const ev of live) {
      if (ev === anchor) { plan.seen.push(ev.source_event_id); continue; }
      await sql`UPDATE form_sync_events SET detail = detail || ${JSON.stringify({ duplicateOf: anchor.source_event_id })}::jsonb,
                  updated_at = NOW() WHERE source_event_id = ${ev.source_event_id}`;
      plan.seen.push(ev.source_event_id);
    }
    return;
  }
  plan.queueItems.push(queueItem("duplicate_application", email, person ? email : null, {
    dedupe: "da:" + email, applications: live.map((ev) => ({ eventId: ev.source_event_id, form: ev.form,
      occurredAt: asIso(ev.occurred_at), ref: (ev.detail || {}).ref || "" })) }));
}

/* ---------- applying a plan ----------

   The manual run applies what the preview showed and the staff member left ticked; the
   automated run applies fills only. Either way: fills and proposals write through the one
   write path and stamp provenance; account proposals are created through the roster
   import's create-only path (effects.createAccount), so the welcome email queues for
   review exactly as it does for a pasted onboarding string; queue items are filed with
   their dedupe keys, so planning twice never files the same question twice. */

/* A standing sweep, independent of what is staged: an application the hiring lifecycle has
 * accepted, with no account and no open invitation, is a staff question however long ago
 * its event was reconciled. The invitation builder supplies the fields an account or an
 * invitation would carry, so the item's choices act on the application's own answers. */
async function planAcceptedOrphans(plan) {
  const rows = await sql`
    SELECT s.ref, s.form, s.answers, s.option_ids, s.received_at FROM hiring_application_state st
      JOIN public_form_submissions s ON s.ref = st.ref
     WHERE st.decision = 'accepted' AND st.account_username IS NULL`;
  for (const sub of rows) {
    const email = normEmail((sub.answers || {}).email);
    if (!isEmail(email)) continue;
    if (await personByEmail(email)) continue;
    const invite = (await sql`SELECT id FROM account_invites WHERE lower(username) = ${email}
                                 AND state IN ('sent', 'held') LIMIT 1`)[0];
    if (invite) continue;
    const fill = invFromApplication(sub.form, sub.form === "staff-application" ? "Staff" : "Volunteer",
      sub.answers || {}, sub.option_ids || {});
    const mapped = { ...(fill ? fill.fields : {}) };
    if (plan.settings.titlesOnly) delete mapped.memberType;
    plan.queueItems.push(queueItem("no_account", email, null, {
      dedupe: "na:" + email, email, name: mapped.name || "", form: sub.form,
      occurredAt: new Date(sub.received_at).toISOString(),
      eventId: "connect:form:" + sub.ref, acceptedRef: sub.ref, mapped,
      titlesOnly: !!plan.settings.titlesOnly }));
  }
}

async function fileQueueItems(items) {
  let filed = 0;
  const inThisCall = new Set();
  for (const item of items) {
    const dedupe = item.payload && item.payload.dedupe;
    if (dedupe && inThisCall.has(dedupe)) continue;
    if (dedupe) inThisCall.add(dedupe);
    if (dedupe && (await openItemExists(dedupe))) continue;
    await sql`INSERT INTO form_sync_queue (id, kind, email, username, payload)
              VALUES (${item.id}, ${item.kind}, ${item.email}, ${item.username}, ${JSON.stringify(item.payload || {})}::jsonb)
              ON CONFLICT (id) DO NOTHING`;
    filed++;
  }
  return filed;
}

async function applyFieldWrites(writes) {
  let n = 0;
  for (const w of writes) {
    await writeField(w.username, w.field, w.value);
    await noteProvenance(w.username, w.field, w.value, w.source, w.occurredAt);
    if (w.field === "roleLevel" && w.value === "Peer Facilitator") {
      await writeField(w.username, "peerFacilitator", "Yes");
      await noteProvenance(w.username, "peerFacilitator", "Yes", w.source, w.occurredAt);
    }
    n++;
  }
  return n;
}

export async function applyPlan({ planId, session, fills = true, proposalIds = [], createAccountEmails = [], effects }) {
  const plan = await kvGet("form_sync_plan:" + planId);
  if (!plan || plan.id !== planId) return { ok: false, error: "gone" };
  /* Freshness: a record that changed after the preview refuses the whole apply — the
   * hiring lifecycle's stale rule. */
  for (const [email, snap] of Object.entries(plan.snapshots || {})) {
    const p = await personByEmail(email);
    const now = p && p.updated_at ? new Date(p.updated_at).toISOString() : "";
    if (now !== snap) return { ok: false, error: "stale", email };
  }
  const results = { fills: 0, proposals: 0, accounts: [], filed: 0, held: 0, seen: 0, refused: [] };
  /* Each event in the plan leaves with one status, by precedence: a write came from it
   * (applied) > a question was filed from it (queued) > it was held (held) > it was looked
   * at and needed nothing (seen, stored as applied). Account proposals the staff member did
   * not choose, and creations that were refused, stay 'planned' for the next preview. */
  const RANK = { seen: 0, held: 1, queued: 2, applied: 3 };
  const touched = new Map();
  const mark = (id, kind) => {
    if (!id) return;
    if (!touched.has(id) || RANK[kind] > RANK[touched.get(id)]) touched.set(id, kind);
  };
  const leavePlanned = new Set();
  if (fills) {
    results.fills = await applyFieldWrites(plan.fills || []);
    for (const f of plan.fills || []) mark(f.eventId, "applied");
  }
  const chosen = (plan.proposals || []).filter((p) => proposalIds.includes(p.id));
  results.proposals = await applyFieldWrites(chosen.map((p) => ({ username: p.username, field: p.field,
    value: p.formValue, source: p.source, occurredAt: p.occurredAt })));
  for (const p of chosen) mark(p.eventId, "applied");
  for (const item of plan.queueItems || []) mark((item.payload || {}).eventId, "queued");
  results.filed = await fileQueueItems(plan.queueItems || []);
  for (const h of plan.held || []) { mark(h.eventId, "held"); results.held++; }
  for (const id of plan.seen || []) mark(id, "seen");
  /* Events the plan touched only through a queue item about their person (a title change
   * or a duplicate spans every form the person sent): */
  const queuedEmails = new Set((plan.queueItems || []).map((i) => i.email));
  if (queuedEmails.size) {
    const rows = await sql`SELECT source_event_id, email FROM form_sync_events WHERE status = 'planned'`;
    for (const r of rows) if (queuedEmails.has(r.email)) mark(r.source_event_id, "queued");
  }
  for (const acct of plan.accounts || []) {
    if (!createAccountEmails.includes(acct.email)) { leavePlanned.add(acct.eventId); continue; }
    const made = effects && effects.createAccount ? await effects.createAccount(session, acct) : { ok: false, error: "unavailable" };
    if (made && made.ok) {
      results.accounts.push({ email: acct.email, created: true });
      mark(acct.eventId, "applied");
      const person = await personByEmail(acct.email);
      if (person) {
        await baselineFields(person);
        for (const [key, value] of Object.entries(acct.mapped || {})) {
          if (SYNCED_FIELDS.includes(key)) await noteProvenance(acct.email, key, value, acct.form === "onboarding" ? "onboarding" : "application", acct.occurredAt);
        }
      }
    } else {
      results.accounts.push({ email: acct.email, created: false, error: (made && made.error) || "refused" });
      results.refused.push({ email: acct.email, error: (made && made.error) || "refused" });
      leavePlanned.add(acct.eventId);
    }
  }
  /* Any event this plan read and nothing above claimed was looked at and needed nothing. */
  for (const id of plan.eventIds || []) if (!leavePlanned.has(id)) mark(id, "seen");
  for (const [id, kind] of touched) {
    if (leavePlanned.has(id) && kind !== "applied") continue;
    const status = kind === "seen" ? "applied" : kind;
    await sql`UPDATE form_sync_events SET status = ${status}, updated_at = NOW() WHERE source_event_id = ${id}`;
    if (status === "applied") results.seen++;
  }
  const run = { at: new Date().toISOString(), by: session ? session.u : "script", mode: plan.mode,
    fills: results.fills, proposals: results.proposals, accounts: results.accounts.length, filed: results.filed };
  const runs = (await kvGet("form_sync_runs")) || [];
  runs.unshift(run);
  await kvSet("form_sync_runs", runs.slice(0, 20));
  await kvDel("form_sync_plan:" + planId);
  return { ok: true, results };
}

/* The automated run: plan in auto mode, apply its fills, file the rest. Called by
 * formSyncPush when the settings allow it, after the batch is staged. */
export async function runAuto({ effects } = {}) {
  const settings = await syncSettings();
  const plan = await planSync({ mode: "auto" });
  const applied = await applyPlan({ planId: plan.id, session: null,
    fills: settings.autoApplyFills, proposalIds: [], createAccountEmails: [], effects });
  return { plan, applied };
}

/* ---------- the queue ---------- */

export async function listQueue({ status = "open", limit = 200 } = {}) {
  const rows = await sql`SELECT * FROM form_sync_queue WHERE status = ${status} ORDER BY created_at ASC LIMIT ${limit}`;
  return rows.map((r) => ({ id: r.id, kind: r.kind, email: r.email, username: r.username, payload: r.payload || {},
    status: r.status, createdAt: asIso(r.created_at), resolvedBy: r.resolved_by,
    resolvedAt: asIso(r.resolved_at), resolution: r.resolution }));
}

async function closeItem(id, session, status, resolution) {
  await sql`UPDATE form_sync_queue SET status = ${status}, resolved_by = ${session ? session.u : ""},
              resolved_at = NOW(), resolution = ${resolution} WHERE id = ${id}`;
}

const FIELD_WRITE_SOURCES = { value_conflict: true, newer_value: true, title_change: true, invalid_value: true, unknown_title: true };

/* Resolve one item. `choice` is a code, never a reason; the row keeps who, when, and the
 * code. Effects that belong to other modules (merge, invite, account creation) arrive
 * through `effects`, injected by the actions module, and their own refusals are returned
 * untouched — the item stays open when an effect refuses. */
export async function resolveQueueItem({ id, choice, session, extra = {}, effects }) {
  const rows = await sql`SELECT * FROM form_sync_queue WHERE id = ${id} AND status = 'open'`;
  const item = rows[0];
  if (!item) return { ok: false, error: "gone" };
  const p = item.payload || {};
  const done = async (resolution) => { await closeItem(id, session, "resolved", resolution); return { ok: true, resolution }; };
  const dismiss = async (resolution) => { await closeItem(id, session, "dismissed", resolution); return { ok: true, resolution }; };

  /* CF-17: a writing choice is refused as stale when the value standing on the record no
   * longer equals the Connect value the item recorded — the queue's copy of applyPlan's
   * snapshot check. The item stays open, so the question is re-presented against the value
   * now standing rather than overwriting it unseen. */
  const staleField = async (field, recorded) => {
    if (recorded === undefined || recorded === null) return false;
    const person = await personByEmail(item.username || item.email);
    if (!person) return false;
    return !sameValue(storedValue(person, field), recorded);
  };

  /* CF-41 — a writing choice against an item whose account no longer stands: answer plainly
   * instead of writing at a deleted record and failing on the provenance insert. A merged
   * account's address survives as the survivor's alias, which is how the answer names it;
   * the merge re-points open items, so this covers items that predate that and races. */
  const mergedAnswer = async () => {
    const who = item.username || item.email;
    if (!who) return null;
    if (await personByEmail(who)) return null;
    const al = await sql`SELECT username FROM person_alias WHERE alias = ${who}`;
    if (al.length) return { ok: false, error: "merged", mergedInto: al[0].username };
    return { ok: false, error: "no-account" };
  };

  if ((item.kind === "value_conflict" || item.kind === "newer_value") && FIELD_WRITE_SOURCES[item.kind]) {
    if (choice === "use_form") {
      const mg = await mergedAnswer(); if (mg) return mg;
      if (await staleField(p.field, p.connectValue)) return { ok: false, error: "stale" };
      await writeField(item.username || item.email, p.field, p.formValue);
      await noteProvenance(item.username || item.email, p.field, p.formValue, p.form === "onboarding" ? "onboarding" : "application", p.occurredAt);
      return done("use_form");
    }
    if (choice === "keep_connect") return dismiss("keep_connect");
  }
  if (item.kind === "invalid_value") {
    if (choice === "set_value") {
      const mg = await mergedAnswer(); if (mg) return mg;
      if (await staleField(p.field, p.connectValue)) return { ok: false, error: "stale" };
      const storedChoices = (await kvGet(CHOICE_KEY)) || {};
      const read = readOfferValue(p.field, String(extra.value || ""), storedChoices);
      if (!read.value) return { ok: false, error: "invalid" };
      await writeField(item.username || item.email, p.field, read.value);
      await noteProvenance(item.username || item.email, p.field, read.value, p.form === "onboarding" ? "onboarding" : "application", p.occurredAt);
      return done("set_value");
    }
    if (choice === "dismiss") return dismiss("dismissed");
  }
  if (item.kind === "unknown_title") {
    if (choice === "set_level") {
      const mg = await mergedAnswer(); if (mg) return mg;
      if (await staleField("roleLevel", p.connectValue)) return { ok: false, error: "stale" };
      const level = String(extra.level || "");
      if (!LADDER.includes(level) && level !== "Advisor") return { ok: false, error: "invalid" };
      await writeField(item.username || item.email, "roleLevel", level);
      await noteProvenance(item.username || item.email, "roleLevel", level, p.form === "onboarding" ? "onboarding" : "application", p.occurredAt);
      return done("set_level:" + level);
    }
    if (choice === "internal_only") {
      const person = await personByEmail(item.username || item.email);
      if (person && !storedValue(person, "internalTitle")) await writeField(person.username, "internalTitle", p.raw);
      return done("internal_only");
    }
  }
  if (item.kind === "title_change") {
    if (choice === "keep_connect") return dismiss("keep_connect");
    if (choice === "use_application" || choice === "use_onboarding") {
      const mg = await mergedAnswer(); if (mg) return mg;
      for (const k of p.fields || []) {
        const recorded = p.connect && p.connect[k] ? p.connect[k].value : undefined;
        if (await staleField(k, recorded)) return { ok: false, error: "stale" };
      }
      const src = choice === "use_application" ? p.application : p.onboarding;
      const sourceName = choice === "use_application" ? "application" : "onboarding";
      for (const k of p.fields || []) {
        const e = src[k];
        if (!e || !e.value) continue;
        await writeField(item.username || item.email, k, e.value);
        await noteProvenance(item.username || item.email, k, e.value, sourceName, e.occurredAt);
      }
      return done(choice);
    }
  }
  if (item.kind === "duplicate_person") {
    if (choice === "different_people") {
      const pairs = (await kvGet("form_sync_dismissed_pairs")) || [];
      pairs.push([item.email, p.candidate.username]);
      await kvSet("form_sync_dismissed_pairs", pairs.slice(-200));
      /* The form goes back into the pool: the next run plans it again, this time with no
       * near match standing in the way, and proposes the account. */
      if (p.eventId) await sql`UPDATE form_sync_events SET status = 'staged', updated_at = NOW()
                                WHERE source_event_id = ${p.eventId} AND status IN ('queued', 'planned', 'applied')`;
      return dismiss("different_people");
    }
    if (choice === "merge") {
      /* Same person: the form's address has no account to merge — the account merge is for
       * two records. Here the form is re-pointed at the record staff picked and re-staged,
       * so the next run reconciles it against that record under the usual rules. */
      const keep = String(extra.keep || "");
      if (keep !== p.candidate.username) return { ok: false, error: "invalid" };
      if (p.eventId) await sql`UPDATE form_sync_events SET email = ${keep}, status = 'staged', updated_at = NOW()
                                WHERE source_event_id = ${p.eventId}`;
      return done("merge:" + keep);
    }
  }
  if (item.kind === "duplicate_application") {
    if (choice === "both_live") return dismiss("both_live");
    if (choice === "keep_one") {
      const keepId = String(extra.keepEventId || "");
      for (const app of p.applications || []) {
        if (app.eventId === keepId) continue;
        await sql`UPDATE form_sync_events SET detail = detail || ${JSON.stringify({ duplicateOf: keepId })}::jsonb,
                    updated_at = NOW() WHERE source_event_id = ${app.eventId}`;
      }
      return done("keep_one:" + keepId);
    }
  }
  if (item.kind === "withdrawn") {
    if (choice === "cancel_invite" && p.inviteId) {
      if (!effects || !effects.cancelInvite) return { ok: false, error: "unavailable" };
      const made = await effects.cancelInvite(session, p.inviteId);
      if (!made || !made.ok) return { ok: false, error: (made && made.error) || "refused" };
      return done("cancel_invite");
    }
    if (choice === "leave") return dismiss("leave");
  }
  if (item.kind === "no_account") {
    if (choice === "create_account") {
      if (!effects || !effects.createAccount) return { ok: false, error: "unavailable" };
      const made = await effects.createAccount(session, { email: item.email, name: p.name || "", mapped: p.mapped || {},
        form: p.form, occurredAt: p.occurredAt });
      if (!made || !made.ok) return { ok: false, error: (made && made.error) || "refused" };
      const person = await personByEmail(item.email);
      if (person) {
        await baselineFields(person);
        for (const [key, value] of Object.entries(p.mapped || {})) {
          if (SYNCED_FIELDS.includes(key)) await noteProvenance(item.email, key, value, p.form === "onboarding" ? "onboarding" : "application", p.occurredAt);
        }
      }
      return done("create_account");
    }
    if (choice === "send_invite") {
      if (!effects || !effects.createInvite) return { ok: false, error: "unavailable" };
      const m = p.mapped || {};
      const made = await effects.createInvite(session, { username: item.email, tier: "member", how: "email",
        fields: { name: m.name || p.name || "", memberType: m.memberType || "", roleLevel: m.roleLevel || "",
          directorate: m.directorate || "", internalTitle: m.internalTitle || "" } });
      if (!made || !made.ok) return { ok: false, error: (made && made.error) || "refused" };
      return done("send_invite");
    }
    if (choice === "not_member") return dismiss("not_member");
  }
  if (item.kind === "held_event") {
    if (choice === "apply") {
      /* Release the event back into the pool: the next run plans it under the usual rules.
       * The record itself is still never written while its owner is a super/webadmin —
       * planning holds it again in that case, without re-filing this item. */
      if (p.eventId) await sql`UPDATE form_sync_events SET status = 'staged', updated_at = NOW()
                                WHERE source_event_id = ${p.eventId}`;
      return done("apply");
    }
    if (choice === "dismiss") return dismiss("dismissed");
  }
  if (item.kind === "unmatchable") {
    if (choice === "set_email") {
      const email = normEmail(extra.email);
      if (!isEmail(email)) return { ok: false, error: "invalid" };
      await sql`UPDATE form_sync_events SET email = ${email}, status = 'staged', updated_at = NOW()
                WHERE source_event_id = ${p.eventId}`;
      return done("set_email");
    }
    if (choice === "not_member") return dismiss("not_member");
  }
  return { ok: false, error: "unknown choice" };
}

/* ---------- status ---------- */

export async function syncStatus() {
  const settings = await syncSettings();
  const counts = {};
  for (const r of await sql`SELECT status, COUNT(*)::int AS n FROM form_sync_events GROUP BY status`) counts[r.status] = r.n;
  const open = (await sql`SELECT COUNT(*)::int AS n FROM form_sync_queue WHERE status = 'open'`)[0].n;
  const runs = (await kvGet("form_sync_runs")) || [];
  /* `off` (sync-off.mjs, 10 December 2026): the pane reads it and says the sync is
   * off, in place of the Run Sync section — the counts above still describe what
   * already arrived, which stays readable while the sync is off. */
  return { settings, counts, openQueue: open, runs, off: syncOff("form") };
}
