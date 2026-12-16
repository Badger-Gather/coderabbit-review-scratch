/* onboarding.mjs — THE LEADERSHIP ONBOARDING FORM, IN CONNECT.
 *
 * The port of the Leadership Onboarding Google Form (the design is
 * ONBOARDING-PORT-AND-SYNC-AUDIT-2026-11-23.md; Nicholas's rulings of 23 November 2026
 * govern where the two differ). Both new and returning student leaders file it; a
 * filing is required before a person counts as onboarded, and returning leaders file
 * again every year.
 *
 * THE FORM IS DATA. A form is a list of questions (onboarding_form_versions, migration
 * 069): directors add, remove, reword and reorder questions by saving a new version,
 * and a version once saved is never edited, so an answer always names the version it
 * was given to. Until the first version is saved, DEFAULT_ONBOARDING_FORM below is the
 * form — the Google Form's questions, in its order, minus its two email questions
 * (Connect knows who is answering) and its role question (the role is read off the
 * person's record and shown, never asked — his ruling).
 *
 * WHERE AN ANSWER GOES, BY KIND:
 *   profile — written to the person's own field at submit, tidied by that field's own
 *     reader (readCell), the person's newest answer winning. A blank answer changes
 *     nothing: leaving a question blank keeps the answer already on record (his
 *     ruling for returning leaders).
 *   ack — an agreement. Accepting writes a row in `acceptances` on the notice.mjs
 *     pattern: document `onboarding:<question id>`, the form's version, the SHA-256 of
 *     the statement as shown, the time. Agreements are answered fresh on every
 *     version — a new year's form asks them again.
 *   task — an attestation ("I joined the WIN page"), kept on the response record.
 *   text — free text kept on the response record (the closing comment).
 *   photo — the headshot: it becomes the person's Connect profile photo (his ruling),
 *     an upload through writeProfilePhoto or a pasted link kept as the photo link.
 *
 * THE WISCARD ANSWER writes straight to the `wiscard` field under that field's own
 * rule (a door credential, visible to top admins only, never in the directory
 * payload). FOOD IS TWO ANSWERS (his ruling): `foodPreferences` is an ordinary field;
 * `foodAllergies` is a field of its own with restricted visibility — `profile: false`
 * in the registry, so it reaches neither the member account page nor the directory,
 * and is read on the person's record by the admins who order food.
 *
 * THE WIN PASSWORD IS NOT IN THIS FILE. The form's WIN question carries the join
 * steps; the group password is given out at training and a director adds it to the
 * question's steps in the form editor (his ruling: the password appears in the form's
 * steps — in the saved form, which is data, never in code; the same rule Badger
 * SPILL's own forms file states).
 *
 * GAP-FILLING. formStateFor() answers, per question, whether the person has already
 * answered it — a profile question by the field itself, an agreement by its
 * acceptance row at this version, a task or comment by this year's response record —
 * so the page shows each person the questions they have not answered as questions,
 * and the ones they have as facts on record they may still change. The
 * missing-information email (kind onb_missing, migration 069) asks people to come
 * and fill the gaps; its wording is PROPOSED (see onbMissingDraw) and is editable
 * like every srv: wording once saved.
 */

import crypto from "node:crypto";
import { sql } from "./db.mjs";
import { wakeMailSender } from "./mailwake.mjs";

import { FIELDS, readCell } from "./fields.mjs";
import { socialUrlOf, instagramHandleOf } from "./weburl.mjs";
import { fmtSrv } from "./srvtext.mjs";
import { mailShell, mailEsc, MAIL_FONT, MAIL_COLOR, MAIL_SITE } from "./mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "./volcore.mjs";
import { shortId, shownName, nickParts, writeProfilePhoto, imageHostOk, normalizeImageUrl, PHOTO_MAX_CHARS, acadYear } from "./store.mjs";

export const ONB_MISSING_KIND = "onb_missing";
export const ONB_FORM_PATH = "/onboarding.html";
const ACCEPT_DOC_PREFIX = "onboarding:";
const ASSENT_METHOD = "tickbox-and-button";

const sha256 = (text) => crypto.createHash("sha256").update(String(text), "utf8").digest("hex");
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);

/* ---------- the built-in first version of the form ---------- */

/* The year a form serves, as the form names it: "2026–27". The year itself is the
   site's own academic year (acadYear, netlify/lib/store.mjs — it turns over on
   1 July, the funder's boundary), never a second reckoning of it here. */
export function academicYearOf(date = new Date()) {
  const start = acadYear(date);
  return `${start}–${String((start + 1) % 100).padStart(2, "0")}`;
}

const Q = (id, kind, label, extra = {}) => ({ id, kind, label, help: "", required: false, ...extra });

export const DEFAULT_ONBOARDING_FORM = {
  version: 1,
  questions: [
    Q("preferred-name", "name", "Preferred Name (first and last)", { section: "Basic Information", required: true }),
    Q("pronouns", "profile", "Pronouns", { section: "Basic Information", required: true, field: "pronouns" }),
    Q("majors", "profile", "My major(s) (& certificate(s)) are:", { section: "Basic Information", required: true, field: "majors" }),
    Q("wiscard", "profile", "Please list the first 6 digits on the BACK of your Wiscard (see example below).", { section: "Basic Information", required: true, field: "wiscard",
      help: "This will allow you to access our office in the Student Activity Center.\nThe number is six digits long and usually begins with 5, 6, or 7. It should not begin with 908, which commonly appears at the front of your Wiscard." }),
    Q("phone", "profile", "Phone Number", { section: "Basic Information", required: true, field: "phone" }),
    Q("tshirt", "profile", "T-Shirt Size", { section: "Basic Information", required: true, field: "tshirt" }),
    Q("fun-facts", "profile", "Please share 2-3 fun facts about yourself!", { section: "Basic Information", field: "funFact",
      help: "Returning student leaders may skip this question\nExamples (from Lucy): I have been to 32 National Parks, I love to try new coffee shops, & my all-time favorite song is Cleopatra by The Lumineers" }),
    Q("favourite-program", "profile", "What is your favorite Badger Supports program/event, and why?", { section: "Basic Information", field: "favProgram",
      help: "Share ~1 sentence about your favorite Badger Supports program or event. This can be a personal favorite event that you've attended, contributed to, or know about! Examples: \"My favorite event is our Adopt a Plant Craft Night because it combines crafting, plants, and building community!\" / \"My favorite program is our workshops -- I love that they focus on real topics that students actually care about.\"" }),
    Q("expected-grad", "profile", "Expected Graduation Year", { section: "Information for Website & More", required: true, field: "expectedGrad",
      help: "Please input your graduation year (and/or semester)" }),
    Q("bio", "profile", "Write your bio! (Around 3-9 sentences)", { section: "Information for Website & More", field: "bio",
      help: "If your bio is already published on our website and you do not wish to make changes, you may skip this step.\nYour bio can include anything you'd like, but we recommend mentioning:\n- Your academic pursuit/interest\n- Your relevant experience to Badger Supports (student orgs, coursework, personal connections, etc)\n- Other interests, or the things that make you, YOU!\nPlease write your bio in third person.\nView Nora's Profile for an example: https://www.badgersupports.org/about/our-team/general-staff/lpf-nora-mccormick" }),
    Q("headshot", "photo", "Submit a Headshot", { section: "Information for Website & More",
      help: "Or provide a Google Drive / Box Link where your headshot can be downloaded.\nWe recommend using a headshot in color, taken from the bust up.\nIf your headshot is already published on our website and you do not wish to make changes, you may skip this step." }),
    Q("agree-constitution", "ack", "Read the Badger Supports Constitution, Bylaws, & Policies", { section: "Agreements & Expectations", required: true,
      help: "Review the Badger Supports Constitution, Bylaws, and Policies here.\nThese governing documents are designed to provide specific guidance to Badger Supports Student Leaders. They are applied and interpreted in a manner consistent with Badger Supports' mission and the values of the Wisconsin Experience, fostering student growth, peer connection, and learning through lived experience.",
      statement: "I acknowledge that I have read the Badger Supports Constitution, Bylaws, and Policies." }),
    Q("agree-good-standing", "ack", "Review Requirements for Good Standing", { section: "Agreements & Expectations", required: true,
      help: "I have read and understand the Requirements for Good Standing, which begin on page 1 of the \"Policy\" tab in the Constitution, Bylaws, and Policy.\nI understand Badger Supports' expectations related to training, attendance, participation, goals and progress, communication, privacy, and compliance with organizational policies as laid out in the Requirements for Good Standing.",
      statement: "I agree." }),
    Q("agree-media-privacy", "ack", "Media & Privacy", { section: "Agreements & Expectations", required: true,
      statement: "By joining Badger Supports, I understand that I may appear in group photos or be filmed at craft nights, workshops, outreach, training, or other Badger Supports events. These materials may be used for internal reflection, outreach, or recognition. For questions / concerns please contact directors@badgersupports.org" }),
    Q("agree-training-email", "ack", "I understand that information about training, which may include additional action steps, will be communicated via my @wisc.edu email, and it is my responsibility to check my email and respond promptly.", { section: "Agreements & Expectations",
      statement: "I understand that information about training, which may include additional action steps, will be communicated via my @wisc.edu email, and it is my responsibility to check my email and respond promptly." }),
    Q("task-win", "task", "Join Badger Supports' WIN Page.", { section: "Online Tools & Platforms",
      help: "1. Click the link\n2. Sign in with your NetID and password if prompted\n3. If the group profile is not yet displayed, search \"Badger Supports\"\n4. Check the box on the left-hand side of the screen\n5. Enter the Group Password\n6. Click the blue \"Join\" button\nThis will allow our University partners to identify you as a registered member of Badger Supports." }),
    Q("task-drive", "task", "Bookmark our shared Google Drive", { section: "Online Tools & Platforms",
      help: "drive.badgersupports.org" }),
    Q("instagram", "profile", "Optional: Instagram Handle", { section: "Online Tools & Platforms", field: "instagram",
      help: "Badger Supports uses its Close Friends story to share updates and fun things with our student leaders. Follow us on Instagram (@badgersupports) or insta.badgersupports.org" }),
    Q("linkedin", "profile", "Optional: Linkedin Link", { section: "Online Tools & Platforms", field: "linkedin",
      help: "Provide your LinkedIn link here! Badger Supports occasionally features student leaders on our LinkedIn." }),
    Q("task-linkedin-follow", "task", "Optional: Follow us on LinkedIn or linkedin.badgersupports.org", { section: "Online Tools & Platforms",
      help: "See example from Nicholas Sinn below when adding Badger Supports to your profile!" }),
    Q("task-signature", "task", "Email & Signature Guide:", { section: "Online Tools & Platforms",
      help: "CC Requirement\nWhen emailing on behalf of Badger Supports, please always CC: directors@badgersupports.org\nAdditionally, you may also choose to learn how to add a Badger Supports signature to your list by visiting: signature.badgersupports.org." }),
    Q("food-preferences", "profile", "Food Preferences", { required: true, field: "foodPreferences",
      help: "Please list all of the following:\n3. Favorite pizza topping(s)\n4. Any pizza topping(s) you strongly dislike\n5. Favorite Insomnia Cookie(s)" }),
    Q("food-allergies", "profile", "Allergens and intolerances", { required: true, field: "foodAllergies" }),
    Q("comments", "text", "Comments", {}),
  ],
};

/* ---------- the form in force ---------- */

const QUESTION_KINDS = ["profile", "name", "photo", "ack", "task", "text"];

/* A saved question list, checked the way the save checks it; null when any question is
   not one the form can ask. Profile questions must name a field the registry holds
   (or the Wiscard field — same thing — but never a field another door owns: payroll,
   roles and tiers are not the person's to state here). */
export function cleanQuestions(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 80) return null;
  const seen = new Set();
  const out = [];
  for (const q of raw) {
    if (!q || typeof q !== "object" || Array.isArray(q)) return null;
    const id = clean(q.id, 60);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || seen.has(id)) return null;
    seen.add(id);
    const kind = String(q.kind || "");
    if (!QUESTION_KINDS.includes(kind)) return null;
    const label = clean(q.label, 200);
    if (!label) return null;
    const item = { id, kind, label, help: clean(q.help, 4000), required: q.required === true };
    if (q.section) item.section = clean(q.section, 80);
    if (kind === "profile") {
      const f = FIELDS.find((x) => x.key === String(q.field || ""));
      if (!f || f.tone === "money" || f.tone === "role" || f.tone === "program") return null;
      item.field = f.key;
    }
    if (kind === "ack") {
      const statement = clean(q.statement, 2000);
      if (!statement) return null;
      item.statement = statement;
    }
    out.push(item);
  }
  return out;
}

/* The form in force: the newest saved version, or the built-in first version until
   one is saved. `saved` says which, so the editor can tell a director the form they
   are looking at has never been saved. */
export async function currentOnboardingForm() {
  const row = (await sql`SELECT version, year, questions FROM onboarding_form_versions ORDER BY version DESC LIMIT 1`)[0];
  if (!row) return { version: DEFAULT_ONBOARDING_FORM.version, year: academicYearOf(), questions: DEFAULT_ONBOARDING_FORM.questions, saved: false };
  const questions = cleanQuestions(row.questions) || DEFAULT_ONBOARDING_FORM.questions;
  return { version: Number(row.version), year: String(row.year || ""), questions, saved: true };
}

export async function onboardingFormVersions() {
  const rows = await sql`SELECT version, year, created_by, created_at FROM onboarding_form_versions ORDER BY version DESC`;
  return rows.map((r) => ({ version: Number(r.version), year: String(r.year || ""), createdBy: String(r.created_by || ""),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : "" }));
}

/* Save a new version. Versions are never edited in place: the new list becomes
   version n+1 and every earlier answer keeps naming the version it was given to. */
export async function saveOnboardingForm({ year, questions, actor }) {
  const cleanYear = clean(year, 40);
  const cleanQs = cleanQuestions(questions);
  if (!cleanYear || !cleanQs) return null;
  /* The built-in form is version 1 and holds no row, so the count starts from 1:
     the first save is version 2, and a saved version never shares the built-in's
     number — answers name the version they answered, and the two must not blur. */
  const [{ next }] = await sql`SELECT COALESCE(MAX(version), 1) + 1 AS next FROM onboarding_form_versions`;
  await sql`INSERT INTO onboarding_form_versions (version, year, questions, created_by)
            VALUES (${Number(next)}, ${cleanYear}, ${JSON.stringify(cleanQs)}::jsonb, ${String(actor || "")})`;
  return { version: Number(next), year: cleanYear, questions: cleanQs, saved: true };
}

/* ---------- one person's standing against the form ---------- */

async function personRow(username) {
  return (await sql`SELECT username, name, profile FROM people WHERE username = ${username}`)[0] || null;
}

async function latestResponse(username, year) {
  return (await sql`SELECT answers, form_version, complete, submitted_at FROM onboarding_responses
                      WHERE username = ${username} AND year = ${year} ORDER BY submitted_at DESC, id DESC LIMIT 1`)[0] || null;
}

async function hasPhoto(username) {
  const rows = await sql`SELECT key FROM kv WHERE key IN (${`photo:${username}`}, ${`portrait:${username}`})`;
  if (rows.length) return true;
  const p = await personRow(username);
  return !!(p && p.profile && (p.profile.photoLink || p.profile.publicPhotoRevision));
}

/* Whether one question is answered for this person, and the value the page shows for
   it. A core-toned field (the Wiscard number) is answered or not — its value never
   travels to the page; the person who owns it knows what they gave. */
async function questionState(q, person, response, acceptedDocs) {
  const profile = (person && person.profile) || {};
  if (q.kind === "profile") {
    const value = String(profile[q.field] == null ? "" : profile[q.field]);
    if (q.field === "wiscard") return { answered: !!value.trim(), value: "" };
    return { answered: !!value.trim(), value };
  }
  if (q.kind === "name") {
    return { answered: !!(person && person.name), value: person ? shownName(person.name) : "" };
  }
  if (q.kind === "photo") return { answered: await hasPhoto(person.username), value: "" };
  if (q.kind === "ack") {
    const held = acceptedDocs.get(ACCEPT_DOC_PREFIX + q.id);
    return { answered: !!held, value: "", acceptedAt: held ? held.acceptedAt : "" };
  }
  const answers = (response && response.answers) || {};
  if (q.kind === "task") return { answered: answers[q.id] === true, value: "" };
  if (q.kind === "text") return { answered: !!String(answers[q.id] || "").trim(), value: String(answers[q.id] || "") };
  return { answered: false, value: "" };
}

/* The whole form as one person meets it: every question with its state, the role the
   record shows (never asked), and whether the filing is complete. */
export async function formStateFor(username) {
  const form = await currentOnboardingForm();
  const person = await personRow(username);
  if (!person) return null;
  const response = await latestResponse(username, form.year);
  const docIds = form.questions.filter((q) => q.kind === "ack").map((q) => ACCEPT_DOC_PREFIX + q.id);
  const held = new Map();
  if (docIds.length) {
    /* An agreement counts as answered when the person agreed to the words the form
       now shows — the statement's own hash, not the form's version. A director who
       saves a new version to reword another question does not un-answer everyone's
       agreements; a director who changes a statement's words does, because the
       person agreed to different words. Fresh each year is carried by the year:
       a new year's form is answered against that year's responses and filings. */
    const shaOf = new Map(form.questions.filter((q) => q.kind === "ack")
      .map((q) => [ACCEPT_DOC_PREFIX + q.id, sha256(q.statement)]));
    /* …and only one given in this form's year: agreements are answered fresh each
       year (his ruling), so last year's agreement to the same words does not carry.
       The year runs from 1 July, as the academic year does (acadYear). */
    const yearStart = /^\d{4}/.test(form.year) ? Number(form.year.slice(0, 4)) : acadYear();
    const windowStart = `${yearStart}-07-01T00:00:00Z`;
    const rows = await sql`SELECT DISTINCT ON (doc_id) doc_id, version, accepted_at, text_sha256 FROM acceptances
                            WHERE username = ${username} AND doc_id = ANY(${docIds}) AND accepted_at >= ${windowStart}::timestamptz
                            ORDER BY doc_id, accepted_at DESC, id DESC`;
    for (const r of rows) if (shaOf.get(r.doc_id) === r.text_sha256) held.set(r.doc_id, { acceptedAt: r.accepted_at ? new Date(r.accepted_at).toISOString() : "" });
  }
  const questions = [];
  for (const q of form.questions) {
    const st = await questionState(q, person, response, held);
    const f = q.kind === "profile" ? FIELDS.find((x) => x.key === q.field) : null;
    questions.push({ id: q.id, kind: q.kind, label: q.label, help: q.help || "", section: q.section || "",
      required: !!q.required, answered: st.answered, value: st.value,
      ...(st.acceptedAt ? { acceptedAt: st.acceptedAt } : {}),
      ...(f && f.pick === "closed" && Array.isArray(f.choices) ? { choices: f.choices } : {}),
      ...(q.kind === "ack" ? { statement: q.statement } : {}) });
  }
  const missing = questions.filter((q) => q.required && !q.answered).map((q) => q.label);
  const profile = person.profile || {};
  return { version: form.version, year: form.year, questions, complete: missing.length === 0, missing,
    role: String(profile.internalTitle || profile.roleLevel || ""), name: person.name || "",
    filedAt: response ? new Date(response.submitted_at).toISOString() : "" };
}

/* The checklist fact, cheaply: a complete filing stands for this person and year.
   Completeness was computed against the version answered when the filing was sent,
   so a form a director later widens does not un-file the people who filed it. */
export async function onboardingFiledComplete(username, year) {
  if (!username) return false;
  const rows = await sql`SELECT 1 FROM onboarding_responses WHERE username = ${username} AND year = ${year} AND complete = TRUE LIMIT 1`;
  return rows.length > 0;
}

/* ---------- filing ---------- */

/* The preferred name, written the way the roster writes a name: a name with a
   parenthesised nickname keeps its shape, with the nickname replaced; a plain name
   is replaced whole. Parsed by the roster's own reader (nickParts, in store.mjs). */
async function preferredNameWrite(current, given) {
  const parts = nickParts(current || "");
  if (!parts.roster) return given;
  const m = /^(.+?)\s*\([^()]*\)\s*(.+)$/.exec(parts.roster);
  if (!m) return given;
  if (given.split(" ").length >= 2 && given.toLowerCase() !== parts.shown.toLowerCase()) return given;
  const first = given.split(" ")[0];
  return `${m[1].trim()} (${first}) ${m[2].trim()}`.replace(/\s+/g, " ").trim();
}

/* File one person's answers. Returns { ok, complete, missing, errors } — a partial
   filing is filed, not refused: gap-filling is iterative, and the reply names what is
   still missing. A per-question error (a Wiscard number that is not six digits
   beginning 5, 6 or 7; a link that is not a profile address) refuses that answer
   only and says so. */
export async function submitOnboarding(username, rawAnswers, { ip = "", userAgent = "" } = {}) {
  const form = await currentOnboardingForm();
  const person = await personRow(username);
  if (!person) return { ok: false, error: fmtSrv("srv:onb:no-matching-account", "No matching account.") };
  const given = (rawAnswers && typeof rawAnswers === "object" && !Array.isArray(rawAnswers)) ? rawAnswers : {};
  const errors = {};
  const patch = {};
  let linksMoved = false;
  const responseAnswers = { ...(((await latestResponse(username, form.year)) || {}).answers || {}) };

  for (const q of form.questions) {
    if (!Object.prototype.hasOwnProperty.call(given, q.id)) continue;
    const raw = given[q.id];
    if (q.kind === "profile") {
      const f = FIELDS.find((x) => x.key === q.field);
      const text = clean(raw, 2000);
      if (!text) continue;                       /* blank keeps the answer on record */
      if (q.field === "wiscard") {
        if (!/^[567]\d{5}$/.test(text)) { errors[q.id] = "Enter the first 6 digits on the back of your Wiscard. The number begins with a 5, 6, or 7."; continue; }
        patch.wiscard = text;
        continue;
      }
      if (q.field === "instagram" || q.field === "linkedin") {
        const url = socialUrlOf(q.field, text);
        if (!url) { errors[q.id] = q.field === "instagram" ? "That is not an Instagram handle or profile address." : "That is not a LinkedIn profile address."; continue; }
        patch[q.field] = q.field === "instagram" ? instagramHandleOf(text) : url;
        linksMoved = true;
        continue;
      }
      const read = readCell(f, text);
      if (!read.value) { errors[q.id] = `That is not a ${f.label.toLowerCase()} Connect can store.`; continue; }
      patch[q.field] = read.value;
    } else if (q.kind === "name") {
      const text = clean(raw, 120);
      if (text) {
        const next = await preferredNameWrite(person.name, text);
        if (next !== person.name) await sql`UPDATE people SET name = ${next}, updated_at = NOW() WHERE username = ${username}`;
      }
    } else if (q.kind === "ack") {
      if (raw === true) {
        const docId = ACCEPT_DOC_PREFIX + q.id;
        const sha = sha256(q.statement);
        await sql`INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method)
                  SELECT ${username}, ${docId}, ${String(form.version)}, ${sha}, NOW(), ${ip}, ${userAgent}, ${ASSENT_METHOD}
                   WHERE NOT EXISTS (SELECT 1 FROM acceptances WHERE username = ${username} AND doc_id = ${docId}
                                      AND version = ${String(form.version)} AND text_sha256 = ${sha})`;
      }
    } else if (q.kind === "task") {
      if (raw === true) responseAnswers[q.id] = true;
    } else if (q.kind === "text") {
      const text = clean(raw, 4000);
      if (text) responseAnswers[q.id] = text;
    } else if (q.kind === "photo") {
      const photo = String(raw == null ? "" : raw).trim();
      if (photo) {
        if (/^https:\/\//i.test(photo)) {
          /* A pasted link, held to the same host list every pasted picture on the
             site is held to (imageHostOk, netlify/lib/store.mjs), and normalised the
             same way, so a Drive share link becomes the address that renders. */
          if (!imageHostOk(photo)) errors[q.id] = "That link is not from a picture host Connect accepts. Upload the photo instead.";
          else await writeProfilePhoto(username, normalizeImageUrl(photo));
        } else if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo) && photo.length <= PHOTO_MAX_CHARS) {
          await writeProfilePhoto(username, photo);
        } else {
          errors[q.id] = "That photo could not be read. Upload an image file, or paste a link to one.";
        }
      }
    }
  }

  if (Object.keys(patch).length) {
    patch.fieldsSelfAt = new Date().toISOString();
    if (linksMoved) patch.linksSelfAt = patch.fieldsSelfAt;
    await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify(patch)}::jsonb, updated_at = NOW()
               WHERE username = ${username}`;
  }

  const state = await formStateFor(username);
  await sql`INSERT INTO onboarding_responses (username, year, form_version, answers, complete)
            VALUES (${username}, ${form.year}, ${form.version}, ${JSON.stringify(responseAnswers)}::jsonb, ${state.complete})`;
  return { ok: true, complete: state.complete, missing: state.missing, errors,
    filedAt: new Date().toISOString() };
}

/* ---------- who has not filed ---------- */

/* Active people whose filing for the current year is not complete, with the labels
   they still owe — the director's list, and the remind sweep's audience. */
export async function onboardingMissingList() {
  const form = await currentOnboardingForm();
  const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE ORDER BY name, username`;
  const out = [];
  for (const r of rows) {
    const st = await formStateFor(r.username);
    if (st && !st.complete) out.push({ username: r.username, name: r.name || r.username, missing: st.missing });
  }
  return { year: form.year, version: form.version, people: out };
}

/* ---------- the missing-information email (kind onb_missing) ---------- */

/* PROPOSED WORDING, in the SPILL helper-text voice — short, direct, factual; it
   names the actor and the place and asks for the one act. Recorded as PROPOSED in
   the build's handoff for Nicholas's ruling; saved srv: wordings win over these
   built-ins like every server-text kind's. */
const ONB_REPLY_TO = "hiring@badgersupports.org";
function onbChicagoDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(ms));
}
export function onbMissingDraw(person, link, missing) {
  const first = String(person.name || "").trim().split(" ")[0] || "there";
  const subject = fmtSrv("srv:onb:missing-subject", "Your Badger Supports onboarding form is not finished");
  /* WF200 item 133 + WF265-65: the body in short paragraphs, the form address on its own
     line - in the text, and in the HTML as its own linked paragraph - with the words
     otherwise unchanged; and the missing answers are named in the body, as the profile
     reminder lists missing fields. The queue already computes the labels; the draw
     used to never receive them. */
  let text = fmtSrv("srv:onb:missing-body",
    "Hi {name},\n\nOur records are missing some of your onboarding answers. Open the form and fill in what is missing:\n\n{link}\n\nQuestions go to hiring@badgersupports.org.",
    { name: first, link });
  const labels = (missing || []).map((m) => String(m || "").trim()).filter(Boolean);
  if (labels.length) {
    const line = "Still missing: " + labels.join(", ") + ".";
    const anchor = "Open the form and fill in what is missing:";
    text = text.includes(anchor) ? text.replace(anchor, line + "\n\n" + anchor) : text + "\n\n" + line;
  }
  const P = 'style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';"';
  const body = text.split(/\n\s*\n/).map((para) => {
    const words = para.trim();
    if (words === link) return "<p " + P + '><a href="' + mailEsc(link) + '" style="color:' + MAIL_COLOR.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(link) + "</a></p>";
    return "<p " + P + ">" + mailEsc(words).replace(/\n/g, "<br>") + "</p>";
  }).join("");
  const html = mailShell(subject, body, "", false);
  return { subject, text, html };
}

export function onbMissingSample() {
  return onbMissingDraw({ name: "Fictional Member" }, MAIL_SITE + ONB_FORM_PATH, ["Wiscard number", "Emergency contact"]);
}

/* Queue the email for everyone on the missing list, one per person per form version
   per day (WF265-67: the dedupe key also carries the press date, so a deliberate
   second press on a later day can re-send it while same-day repeats still dedupe),
   approved as queued like the policy alert's: the sender takes it from there, and
   the bulk-send hold counts it. Replies go to hiring@ (WF265-66), the mailbox the
   email itself names for questions. */
export async function queueOnboardingMissing({ actor, origin }) {
  const { people, version } = await onboardingMissingList();
  const link = String(origin || MAIL_SITE) + ONB_FORM_PATH;
  let queued = 0;
  for (const p of people) {
    const { subject, text, html } = onbMissingDraw(p, link, p.missing);
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body)
      VALUES (${"m-" + shortId(12)}, ${ONB_MISSING_KIND}, ${p.username}, ${p.username}, 'approved', ${actor}, ${actor},
              NOW(), NOW(), ${JSON.stringify({ missing: p.missing })}::jsonb, ${`onb:${p.username}:${version}:${onbChicagoDay(Date.now())}`},
              ${ONB_REPLY_TO}, ${VOL_FROM_NAME}, ${subject}, ${html}, ${text})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    if (rows.length) queued++;
  }
  if (queued) await wakeMailSender(queued);
  return { queued, considered: people.length };
}

/* The sender's half, on the passkey note's pattern: approved rows whose time has
   come, for accounts still active. Wired into the claim in netlify/actions/mail.mjs. */
export async function onboardingClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`
    SELECT o.id FROM mail_outbox o WHERE o.kind = ${ONB_MISSING_KIND} AND o.state = 'approved'
      AND o.held_at IS NULL AND o.send_after <= NOW()
      AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
     ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}
