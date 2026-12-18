/* LEADERSHIP APPLICATION TEMPLATES — the two positions a SPILL leader can apply for, as data.
 *
 * A template is the application for one position: its words (title, description, instructions,
 * the confirmation an applicant reads after sending), its questions (the forms engine's shape —
 * site/shared/forms.mjs — so the one renderer draws it and the one answer check validates it),
 * the files it asks for (materials: a resume and a cover letter, each required, optional or off),
 * whether it asks for a recommendation, and the label and applicant message of every stage.
 *
 * Templates are published content (the leadership_apps scope, netlify/lib/content.mjs): every
 * edit publishes a new immutable version at once — there is no draft (the owner's ruling,
 * 21 November 2026) — and a submitted application keeps the version it was answered on
 * (leadership_applications.template_version, the form_responses pattern). A new cycle starts by
 * duplicating the published template under the new cycle's label; the label travels in the
 * template itself, so the version an application pins says which cycle it belongs to.
 *
 * The defaults below are the starting point an admin edits in the form editor
 * (Website & Email › Forms). Nothing in them is read by code: a question's wording, order and
 * requiredness are all the template's own. No question here, and no default, asks for a personal
 * mental-health history or for anything from a confidential SPILL.
 *
 * Imported by the browser (the template editor and its preview) and by the server (to validate
 * a template on publish, and an application against the version it answered). */

import { safeHref, linksIn } from "./markup.mjs";
import { QUESTION_TYPES, FILE_ACCEPT } from "./forms.mjs";

export const LEADERSHIP_POSITIONS = ["coordinator", "associate_director"];

/* The stages an application moves through, in order (the owner's build, 21 November 2026):
 * interest is recorded before an application exists; declined, withdrawn and returned sit
 * outside the line. The stored application status of the same name is in
 * netlify/lib/domain/advancement.mjs; an appointed application reads as pending_activation
 * until its onboarding completes, then active. */
export const LEADERSHIP_STAGES = [
  { key: "interest", label: "Interest Recorded" },
  { key: "draft", label: "Draft" },
  { key: "submitted", label: "Submitted" },
  { key: "under_review", label: "Under Review" },
  { key: "recommended", label: "Recommended" },
  { key: "approved", label: "Approved" },
  { key: "pending_activation", label: "Pending Activation" },
  { key: "active", label: "Active" },
  { key: "declined", label: "Declined" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "returned", label: "Returned for Information" },
];
export const LEADERSHIP_STAGE_KEYS = LEADERSHIP_STAGES.map((s) => s.key);

/* What an applicant sees at each stage until a template says otherwise. */
const STAGE_MESSAGES = {
  interest: "You have told us you are interested. When applications open, you can start yours from Your Account.",
  draft: "Your application is saved as you write it. It has not been sent yet.",
  submitted: "Your application is in. You can follow its progress here.",
  under_review: "Your application is being reviewed.",
  recommended: "Your application has been reviewed and a recommendation has been made. A decision comes next.",
  approved: "You have been approved. Your appointment is being confirmed.",
  pending_activation: "Your appointment is confirmed. Your new role begins when your onboarding is complete.",
  active: "Your appointment is in effect.",
  declined: "Thank you for applying. This application was not approved.",
  withdrawn: "You withdrew this application.",
  returned: "The reviewers have asked for more information. You can update your application and send it again.",
};

/* The files an application can ask for, apart from its questions. Each is required, optional
 * or off, per template; both start required (the owner's build, 21 November 2026). In the form
 * an applicant fills in they are questions of a "Your documents" section the code adds
 * (applicantFormDef below), so their answers are files like any other upload. */
export const LEADERSHIP_MATERIALS = [
  { id: "resume", label: "Resume" },
  { id: "cover_letter", label: "Cover letter" },
];
export const MATERIAL_STATES = ["required", "optional", "off"];
export const MATERIAL_ACCEPT = "pdf";

const stages = (over = {}) => Object.fromEntries(LEADERSHIP_STAGES.map((s) => [s.key,
  { label: s.label, message: STAGE_MESSAGES[s.key], ...(over[s.key] || {}) }]));

export const DEFAULT_LEADERSHIP_TEMPLATES = {
  coordinator: {
    position: "coordinator",
    cycle: "",
    title: "SPILL Coordinator",
    description: "Student Supporters can apply to become Coordinators, helping manage SPILL's daily operations, membership, responses, and website while supporting their team.",
    instructions: "Answer in your own words. Your application is saved as you write, so you can leave and come back to it. Nothing is sent until you review your answers and send them.",
    confirmation: "Thank you — your application is in. You can follow its progress in Your Account, under Leadership Opportunities.",
    recommendations: false,
    materials: { resume: "required", cover_letter: "required" },
    stages: stages(),
    sections: [
      { id: "about", heading: "About the role", text: "", questions: [
        { id: "area", type: "checkboxes", label: "Which Coordinator role are you applying for?", help: "", required: true,
          options: ["Membership Coordinator", "Operations Coordinator", "Response Coordinator", "Technical Coordinator"] },
        { id: "why", type: "long", label: "Why do you want to become a SPILL Coordinator?", help: "", required: true, max: 3000 },
      ] },
      { id: "experience", heading: "Your experience", text: "", questions: [
        { id: "supporter_experience", type: "long", label: "Describe your experience as a Student Supporter. What have you learned from responding to SPILLs?", help: "", required: true, max: 3000 },
        { id: "feedback", type: "long", label: "Tell us about a time you gave feedback to a peer, or helped a peer who was struggling with their work. What happened?", help: "", required: true, max: 3000 },
      ] },
      { id: "the_work", heading: "Doing the work", text: "", questions: [
        { id: "falling_behind", type: "long", label: "A Student Supporter on your team is falling behind on their responses. What would you do?", help: "", required: true, max: 3000 },
        { id: "confidentiality", type: "long", label: "What does confidentiality mean in SPILL, and how would you uphold it as a Coordinator?", help: "", required: true, max: 3000 },
      ] },
      { id: "finish", heading: "Anything else", text: "", questions: [
        { id: "anything_else", type: "long", label: "Anything else you would like the reviewers to know?", help: "", required: false, max: 2000 },
      ] },
    ],
  },
  associate_director: {
    position: "associate_director",
    cycle: "",
    title: "Associate Director of SPILL",
    description: "Coordinators can apply to lead the SPILL team, oversee operations, and represent SPILL on Badger Supports' Executive Board.",
    instructions: "Answer in your own words. Your application is saved as you write, so you can leave and come back to it. Nothing is sent until you review your answers and send them.",
    confirmation: "Thank you — your application is in. You can follow its progress in Your Account, under Leadership Opportunities.",
    recommendations: false,
    materials: { resume: "required", cover_letter: "required" },
    stages: stages(),
    sections: [
      { id: "about", heading: "About the role", text: "", questions: [
        { id: "why", type: "long", label: "Why do you want to become the Associate Director of SPILL?", help: "", required: true, max: 3000 },
      ] },
      { id: "experience", heading: "Your experience", text: "", questions: [
        { id: "coordinator_experience", type: "long", label: "Describe your experience as a SPILL Coordinator. What did you build, change or lead?", help: "", required: true, max: 3000 },
        { id: "supporting", type: "long", label: "How would you support the Coordinators you lead — their work, their development, and their judgement calls?", help: "", required: true, max: 3000 },
      ] },
      { id: "the_work", heading: "Doing the work", text: "", questions: [
        { id: "disagreement", type: "long", label: "The team disagrees about a decision that has to be made. How would you handle it?", help: "", required: true, max: 3000 },
        { id: "change", type: "long", label: "What is one thing you would change about how SPILL runs, and how would you make that change?", help: "", required: true, max: 3000 },
      ] },
      { id: "finish", heading: "Anything else", text: "", questions: [
        { id: "anything_else", type: "long", label: "Anything else you would like the reviewers to know?", help: "", required: false, max: 2000 },
      ] },
    ],
  },
};

/* The template in force: the published override if there is one, else the built-in default
 * (the effectiveForm pattern). `data` is a leadership_apps version's whole data object. */
export function effectiveLeadershipTemplate(position, data) {
  const o = data && data.templates && data.templates[position];
  return o && typeof o === "object" ? o : DEFAULT_LEADERSHIP_TEMPLATES[position] || null;
}

/* One stage as an applicant or a reviewer reads it: the template's words where it gives them,
 * the built-in words otherwise. */
export function templateStage(def, key) {
  const base = LEADERSHIP_STAGES.find((s) => s.key === key) || { key, label: key };
  const own = (def && def.stages && def.stages[key]) || {};
  return { key, label: own.label || base.label, message: own.message !== undefined ? own.message : (STAGE_MESSAGES[key] || "") };
}

/* The materials an application asks for, as file questions: the "Your documents" section an
 * applicant meets after the template's own sections. A material that is off is not asked for. */
export function materialQuestions(def) {
  const out = [];
  for (const m of LEADERSHIP_MATERIALS) {
    const state = (def && def.materials && def.materials[m.id]) || "off";
    if (state === "off") continue;
    out.push({ id: m.id, type: "file", accept: MATERIAL_ACCEPT, label: m.label, help: "", required: state === "required", material: m.id });
  }
  return out;
}

/* The form definition an applicant fills in, in the forms engine's shape: the template's
 * sections, then its documents. The preview in the template editor and the application itself
 * both render this, so what an admin previews is what an applicant gets. */
export function applicantFormDef(def) {
  const sections = ((def && def.sections) || []).map((s) => ({ ...s, questions: [...(s.questions || [])] }));
  const docs = materialQuestions(def);
  if (docs.length) sections.push({ id: "documents", heading: "Your documents", text: "", questions: docs });
  const intro = [def && def.description, def && def.instructions].filter((x) => x && String(x).trim()).join("\n\n");
  return { title: def ? def.title : "", intro, done: def ? def.confirmation : "", sections };
}

/* ---------- checking a template (on publish; the editor runs the same check) ---------- */

const ID = /^[a-z][a-z0-9_]{0,39}$/;
const str = (v) => typeof v === "string";
const TEMPLATE_QUESTION_TYPES = QUESTION_TYPES.filter((x) => x !== "session");

function textProblems(v) {
  const out = [];
  if (/<\s*\/?\s*[a-z]/i.test(v)) out.push("HTML tags are not allowed; use the formatting shown in the help");
  for (const l of linksIn(v)) if (!safeHref(l.href)) out.push(`unsafe link ${l.href}`);
  return out;
}

export function validateLeadershipTemplate(position, def) {
  const p = [];
  /* The application named for the message: the template's own title once there is one,
   * else the position's default title. */
  const name = (def && typeof def === "object" && !Array.isArray(def) && def.title) || (DEFAULT_LEADERSHIP_TEMPLATES[position] || {}).title || position;
  /* Each problem carries a plain `message` beside its code and detail (the owner,
   * 22 November 2026): the application named, what is wrong, what to do. */
  const bad = (detail, at = "") => p.push({ key: `templates.${position}${at ? `.${at}` : ""}`, code: "content.invalid", detail,
    message: `${detail.charAt(0).toUpperCase() + detail.slice(1)} — in the ${name} application. Fix it, then publish again.` });
  if (!LEADERSHIP_POSITIONS.includes(position)) return [{ key: `templates.${position}`, code: "content.invalid", detail: "unknown position",
    message: `There's an application here for a position that doesn't exist ("${position}"). Remove it, then publish again.` }];
  if (!def || typeof def !== "object" || Array.isArray(def)) return [{ key: `templates.${position}`, code: "content.invalid", detail: "a template must be an object",
    message: `The ${name} application isn't in the shape the editor expects. Reload the editor and try again.` }];
  const text = (v, max, at, label, { required = false } = {}) => {
    if (v === undefined) { if (required) bad(`${label} is required`, at); return; }
    if (!str(v) || v.length > max || (required && !v.trim())) { bad(`${label} is ${required ? "required and " : ""}at most ${max.toLocaleString("en-US")} characters`, at); return; }
    for (const d of textProblems(v)) bad(d, at);
  };
  text(def.title, 120, "title", "a title", { required: true });
  text(def.description, 4000, "description", "the description");
  text(def.instructions, 4000, "instructions", "the instructions");
  text(def.confirmation, 2000, "confirmation", "the confirmation message");
  if (def.cycle !== undefined && (!str(def.cycle) || def.cycle.length > 60)) bad("a cycle label is at most 60 characters", "cycle");
  if (def.recommendations !== undefined && typeof def.recommendations !== "boolean") bad("recommendations is yes or no", "recommendations");
  if (def.materials !== undefined) {
    if (!def.materials || typeof def.materials !== "object" || Array.isArray(def.materials)) bad("materials must name the resume and the cover letter", "materials");
    else for (const m of LEADERSHIP_MATERIALS) {
      const v = def.materials[m.id];
      if (v !== undefined && !MATERIAL_STATES.includes(v)) bad(`the ${m.label.toLowerCase()} is required, optional or off`, `materials.${m.id}`);
    }
    /* A material that doesn't exist is a stray entry: cleanLeadershipTemplate drops it
     * before this check runs on the publish path, and warns — never a refusal here. */
  }
  if (def.stages !== undefined) {
    if (!def.stages || typeof def.stages !== "object" || Array.isArray(def.stages)) bad("stages must be a list of stage words", "stages");
    else for (const [k, s] of Object.entries(def.stages)) {
      if (!LEADERSHIP_STAGE_KEYS.includes(k)) continue;   // a stage that doesn't exist: a stray, dropped with a warning by cleanLeadershipTemplate
      if (!s || typeof s !== "object") { bad("a stage's words must be an object", `stages.${k}`); continue; }
      if (s.label !== undefined && (!str(s.label) || !s.label.trim() || s.label.length > 80)) bad("a stage label is 1–80 characters", `stages.${k}.label`);
      if (s.message !== undefined && (!str(s.message) || s.message.length > 1000)) bad("a stage message is at most 1,000 characters", `stages.${k}.message`);
    }
  }
  if (!Array.isArray(def.sections) || !def.sections.length || def.sections.length > 20) { bad("1–20 sections, with at least one question between them", "sections"); return p; }
  const ids = new Set();
  const sectionIds = new Set();
  let count = 0;
  def.sections.forEach((s, si) => {
    if (!s || typeof s !== "object") { bad("a section must be an object", `sections.${si}`); return; }
    if (!str(s.id) || !ID.test(s.id) || sectionIds.has(s.id)) bad("each section needs its own id", `sections.${si}.id`);
    sectionIds.add(s.id);
    if (s.heading !== undefined && (!str(s.heading) || s.heading.length > 160)) bad("a section heading is at most 160 characters", `sections.${si}.heading`);
    text(s.text, 3000, `sections.${si}.text`, "section text");
    if (!Array.isArray(s.questions)) { bad("questions must be a list", `sections.${si}.questions`); return; }
    for (const q of s.questions) {
      count++;
      const at = `${s.id}.${q && q.id}`;
      if (!q || typeof q !== "object") { bad("a question must be an object", at); continue; }
      if (!str(q.id) || !ID.test(q.id)) bad("question id must be lowercase letters, digits and _", at);
      else if (ids.has(q.id)) bad("two questions share an id", at);
      ids.add(q.id);
      if (LEADERSHIP_MATERIALS.some((m) => m.id === q.id)) bad("a question can't use a document's id — the resume and cover letter are asked for on their own step", at);
      if (!TEMPLATE_QUESTION_TYPES.includes(q.type)) { bad("unknown question type", at); continue; }
      if (!str(q.label) || !q.label.trim() || q.label.length > 600) bad("every question needs a label (up to 600 characters)", at);
      else for (const d of textProblems(q.label)) bad(d, at);
      text(q.help, 3000, at, "help");
      if (q.required !== undefined && typeof q.required !== "boolean") bad("required is yes or no", at);
      if (q.max !== undefined && !(Number.isInteger(q.max) && q.max >= 1 && q.max <= 5000)) bad("maximum length is 1–5,000", at);
      /* Strays, dropped with a warning by cleanLeadershipTemplate on the publish path,
       * never refusals here (the owner, 24 November 2026): an answer format this question
       * can't carry, an exact length with no digits format, and any bind / profile /
       * requirement mark — leadership applications keep their own answers, so those
       * marks can never take effect. A bad length on a digits answer still refuses. */
      if (q.length !== undefined && q.format === "digits" && !(Number.isInteger(q.length) && q.length >= 1 && q.length <= 40)) bad("an exact length is for a digits answer, 1–40", at);
      if (["choice", "select", "checkboxes", "matrix"].includes(q.type)) {
        const opts = Array.isArray(q.options) ? q.options : [];
        if (!opts.length || opts.length > 30 || opts.some((o) => !str(o) || !o.trim() || o.length > 300)) bad("1–30 options, each up to 300 characters", at);
        if (new Set(opts).size !== opts.length) bad("two options are the same", at);
      }
      if (q.type === "matrix") {
        const rows = Array.isArray(q.rows) ? q.rows : [];
        if (!rows.length || rows.length > 60) bad("1–60 rows", at);
        const rowIds = new Set();
        for (const r of rows) {
          if (!r || !str(r.id) || !ID.test(r.id) || rowIds.has(r.id)) bad("each row needs its own id", at);
          rowIds.add(r && r.id);
          if (!r || !str(r.label) || !r.label.trim() || r.label.length > 200) bad("each row needs a label (up to 200 characters)", at);
          if (r && r.help !== undefined) text(r.help, 2000, at, "row help");
        }
      }
      if (q.type === "file" && !Object.prototype.hasOwnProperty.call(FILE_ACCEPT, q.accept)) bad("choose which files it takes", at);
    }
  });
  if (count > 120) bad("up to 120 questions");
  if (!count) bad("add at least one question", "sections");
  return p;
}

/* Stray entries (the owner, 24 November 2026; the same rule as the forms' cleanFormDefinition):
 * an entry that points at something that doesn't exist — a material or a stage that isn't
 * one of this application's, a bind / profile / requirement mark on a question (leadership
 * applications keep their own answers, so those marks can never take effect), an answer
 * format a question can't carry, an exact length with no digits format — must never stop a
 * publish. Publishing drops each one and warns, naming it. Entered wording and every live
 * setting are untouched. Returns { def, warnings }; `def` is a cleaned copy. */
export function cleanLeadershipTemplate(position, def) {
  const warnings = [];
  if (!LEADERSHIP_POSITIONS.includes(position) || !def || typeof def !== "object" || Array.isArray(def)) return { def, warnings };
  const out = JSON.parse(JSON.stringify(def));
  const name = (typeof out.title === "string" && out.title) || (DEFAULT_LEADERSHIP_TEMPLATES[position] || {}).title || position;
  const warn = (detail, message, at = "") => warnings.push({ key: `templates.${position}${at ? `.${at}` : ""}`, code: "content.warning", warning: true, detail, message });
  if (out.materials && typeof out.materials === "object" && !Array.isArray(out.materials)) {
    for (const k of Object.keys(out.materials)) if (!LEADERSHIP_MATERIALS.some((m) => m.id === k)) {
      warn(`unknown material ${k}`, `There's a document listed here that doesn't exist ("${k}") — in the ${name} application. It was removed.`, "materials");
      delete out.materials[k];
    }
  }
  if (out.stages && typeof out.stages === "object" && !Array.isArray(out.stages)) {
    for (const k of Object.keys(out.stages)) if (!LEADERSHIP_STAGE_KEYS.includes(k)) {
      warn(`unknown stage ${k}`, `There's a stage here that doesn't exist ("${k}") — in the ${name} application. It was removed.`, "stages");
      delete out.stages[k];
    }
  }
  if (Array.isArray(out.sections)) for (const s of out.sections) {
    if (!s || typeof s !== "object" || !Array.isArray(s.questions)) continue;
    for (const q of s.questions) {
      if (!q || typeof q !== "object") continue;
      const at = `${s.id}.${q.id}`;
      const title = typeof q.label === "string" && q.label.trim() ? q.label.trim() : (typeof q.id === "string" ? q.id : "unnamed");
      const marks = ["bind", "profile", "satisfies"].filter((f) => q[f] !== undefined);
      if (marks.length) {
        warn(`question marks leadership applications don't use: ${marks.join(", ")}`,
          `The question “${title}” carried a mark leadership applications don't use — in the ${name} application. The mark was removed.`, at);
        for (const f of marks) delete q[f];
      }
      if (q.format !== undefined && (q.type !== "short" || !["text", "email", "phone", "digits"].includes(q.format))) {
        warn(`answer format ${q.format} on a ${q.type} question`,
          `The question “${title}” carried an answer format it can't carry — in the ${name} application. The format was removed.`, at);
        delete q.format;
      }
      if (q.length !== undefined && q.format !== "digits") {
        warn("exact length with no digits format",
          `The question “${title}” carried an exact answer length, but only a digits answer has one — in the ${name} application. The length was removed.`, at);
        delete q.length;
      }
    }
  }
  return { def: out, warnings };
}
