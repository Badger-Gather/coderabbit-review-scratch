/* THE FORMS — the Student Supporter application and the onboarding forms, filled in on Badger SPILL.
 *
 * A form's wording and questions are content: editors change them in Portal › Website & email ›
 * Forms, and publishing works like website text (shared draft, numbered versions, rollback). What a
 * form COUNTS AS is not editable: `FORM_SPECS` fixes which onboarding requirement each form satisfies,
 * the onboarding form's RRR upload carries the RRR requirement (`satisfies`), the Agreement is a form
 * of its own, and the application's identity questions (name, email, training session) can be
 * reworded but never removed.
 * A submitted response keeps the forms version it was answered on.
 *
 * Imported by the browser (to draw and check a form) and by the server (to validate a definition on
 * publish and every answer on submit — the server's check is the one that counts).
 *
 * Question types
 *   short      one line of text          {max, format: text|email|phone|digits, length (digits only)}
 *   long       a paragraph               {max}
 *   choice     pick one (radio buttons)  {options}
 *   select     pick one (a list)         {options}
 *   checkboxes pick any                  {options}
 *   confirm    one box to tick           (required means it must be ticked)
 *   matrix     one choice per row        {rows: [{id, label, help}], options}
 *   session    a Student Supporter Training session (the application only)
 *   file       an uploaded file          {accept: image|pdf|image_or_pdf, satisfies?: rrr}
 * Every question has {id, type, label, help, required} and may show a picture {image: {src, alt}};
 * `bind` marks the application's identity questions (name, pronouns, email, phone, session) so the
 * server knows which answer is which, and `profile` marks a question whose answer starts a field of the
 * person's Badger Supports Connect profile (PROFILE_FIELDS).
 */

import { safeHref, linksIn } from "./markup.mjs";
import { zonedInstant, PROGRAM_TZ } from "./time.mjs";
import { subCampusText } from "./campus-defaults.mjs";

export const QUESTION_TYPES = ["short", "long", "choice", "select", "checkboxes", "confirm", "matrix", "session", "file"];
export const SHORT_FORMATS = ["text", "email", "phone", "digits"];
export const BINDS = ["name", "pronouns", "email", "phone", "session"];
export const WHERE = ["spill", "link"];
export const OPENS = ["invited", "training"];

/* Uploads: what each `accept` admits (checked again on the server from the file's own bytes), and
 * the largest file (a request carries it base64-encoded, a third larger, under the platform's 6 MB
 * request limit). Pictures are shrunk in the browser before they are sent. */
export const FILE_ACCEPT = {
  image: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  pdf: ["application/pdf"],
  image_or_pdf: ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"],
};
export const FILE_MAX_BYTES = 3 * 1024 * 1024;

/* What each form is. `kind` is the readiness requirement a submission satisfies (netlify/lib/domain/
 * readiness.mjs); `audience` says who fills it in: anyone (the application, on /apply/) or someone
 * with a private onboarding link or a portal account. A question's `satisfies` adds another
 * requirement (the onboarding form's RRR screenshot). The Agreement requirement is a whole form:
 * the supporter reads it and agrees in the portal, so there is no signed file to upload or check. */
export const FORM_SPECS = {
  application: { kind: "application", audience: "public", label: "Student Supporter application" },
  topic_form: { kind: "topic_form", audience: "applicant", label: "Coverage & Comfort: SPILL Topics" },
  resource_form: { kind: "resource_form", audience: "applicant", label: "Resource Experience" },
  agreement_form: { kind: "agreement", audience: "applicant", label: "Badger Supports Volunteer Agreement" },
  onboarding_form: { kind: "onboarding_form", audience: "applicant", label: "Student Supporter Onboarding Form", satisfies: ["rrr"] },
};
export const FORM_KEYS = Object.keys(FORM_SPECS);
export const ONBOARDING_FORM_KEYS = FORM_KEYS.filter((k) => FORM_SPECS[k].audience === "applicant");
export const SATISFIES = ["rrr", "agreement"];

/* Readiness requirement → the form that satisfies it. */
export const FORM_FOR_REQUIREMENT = {
  topic_form: "topic_form", resource_form: "resource_form", onboarding_form: "onboarding_form",
  rrr: "onboarding_form", agreement: "agreement_form",
};

/* The application must keep these questions (reworded is fine). */
export const REQUIRED_BINDS = { application: ["name", "email", "session"] };

/* What the intranet's roster keeps about a member in their own words (its netlify/lib/fields.mjs), which a
 * one-answer question can fill. When SPILL asks for an applicant's Connect account it sends these answers,
 * with the application's phone number, and the intranet writes each into a field that is still blank there
 * (docs/contracts/INTRANET-API.md §8). Pronouns go with the account itself. The Wiscard answer joined the
 * list with the onboarding sync (23 November 2026, Nicholas's ruling): the onboarding form below has always
 * collected it, and it now crosses with the rest — at creation, and again whenever a form is finished or
 * corrected after the account exists (netlify/lib/domain/connect-sync.mjs). */
export const PROFILE_FIELDS = ["expectedGrad", "tshirt", "majors", "favProgram", "funFact", "bio", "instagram", "linkedin", "wiscard"];
export const PROFILE_TYPES = ["short", "long", "choice", "select"];
export const PROFILE_MAX = 2000;
export const TSHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

/* Coverage & Comfort feeds matching: these three answers are what the matching score reads. */
export const COMFORT_OPTIONS = ["Very Comfortable", "Somewhat Comfortable", "Not Comfortable"];
export const EXPERIENCE_OPTIONS = [
  "Accessed — I have personally used or interacted with one or more of these resources.",
  "Familiar — I know what one or more of these resources offer and how a student could access it.",
  "Unfamiliar — I have little or no knowledge of these resources.",
];

const topic = (id, label, help = "") => ({ id, label, help });
const area = (id, label, what, examples) => ({ id, label, help: examples ? `${what}\n\nFor example: ${examples}.` : what });

/* The forms as they were on Google Forms in October 2026, moved here. Wording is kept close to the
 * originals; Google-only instructions ("click Next", "sign in to save your progress") are gone, and
 * so is every "Wisc Email" question after the application: SPILL already knows who is filling it in. */
const RAW_DEFAULT_FORMS = {
  application: {
    title: "Student Supporter application",
    intro: "In this application you'll tell us about yourself and RSVP for a required Student Supporter Training session.\n\nTo become a SPILL Student Supporter, new and returning applicants must:\n\n- submit a complete and accurate application\n- RSVP for and complete all parts of Student Supporter Training, including the in-person session, online training and practice activities\n- stay eligible for the role\n\nThe application usually takes 20–40 minutes. Questions? Email hiring@badgersupports.org.",
    where: "spill", link: "", opens: "invited",
    sections: [
      { id: "start", heading: "Before you start", text: "For Badger SPILL Student Supporter positions only. For in-person staff or volunteer roles, visit badgersupports.org.",
        questions: [
          { id: "eligibility", type: "confirm", label: "I confirm that I meet the enrollment eligibility requirements.", help: "You must be enrolled at UW–Madison. During summer, winter, or spring break, you must intend to enroll the following semester.", required: true },
        ] },
      { id: "about", heading: "About you", text: "",
        questions: [
          { id: "name", type: "short", bind: "name", label: "Preferred first and last name", help: "", required: true, max: 120 },
          { id: "pronouns", type: "short", bind: "pronouns", label: "Pronouns", help: "", required: false, max: 40 },
          { id: "email", type: "short", bind: "email", format: "email", label: "Wisc email", help: "Enter your @wisc.edu address. Your private onboarding link will be sent here.", required: true, max: 254 },
          { id: "phone", type: "short", bind: "phone", format: "phone", label: "Phone number", help: "", required: false, max: 30 },
          { id: "graduation", type: "short", profile: "expectedGrad", label: "Anticipated graduation (term and year)", help: "Example: Spring 2027 or Fall 2029.", required: true, max: 40 },
        ] },
      { id: "application", heading: "Your application", text: "",
        questions: [
          { id: "why", type: "long", label: "In four to six sentences, why do you want to be a Badger SPILL Student Supporter?", help: "You might consider: What motivated your interest in the Badger SPILL program? How do you see the role of Badger SPILL on campus? What skills, insights or experience would you bring as a Student Supporter?", required: true, max: 3000 },
          { id: "resource", type: "long", label: "What is your favorite underused campus resource?", help: "Describe what draws you to this resource and why it matters to you, as if inviting a friend for the first time.", required: true, max: 3000 },
        ] },
      { id: "commitment", heading: "Commitment and training", text: "",
        questions: [
          { id: "commitment", type: "confirm", label: "I understand.", help: "Commit to assigned responsibilities and response deadlines, required in-person and online training and onboarding, and regular, prompt team communication. Expect up to 1.5 hours in a typical week, with additional time during semester training and onboarding.", required: true },
          { id: "session", type: "session", bind: "session", label: "RSVP to one Student Supporter Training session", help: "Select an in-person session you can attend. Attendance is required to become a Student Supporter. Questions or accessibility requests: hello@badgersupports.org.", required: true },
        ] },
      { id: "finish", heading: "All finished!", text: "",
        questions: [
          { id: "ai", type: "confirm", label: "I confirm that this application reflects my own voice and work.", help: "Do not use generative AI, large language models, or machine learning tools for any part of this application. Use may affect your eligibility.", required: true },
          { id: "comments", type: "long", label: "Comments and questions", help: "", required: false, max: 2000 },
        ] },
    ],
    done: "Thank you for applying to be a SPILL Student Supporter! We’ve emailed your private onboarding link to the address you gave: it’s where you’ll check your training session and complete the rest of your onboarding.\n\nQuestions? Email [hiring@badgersupports.org](mailto:hiring@badgersupports.org).",
  },

  topic_form: {
    title: "Coverage & Comfort: SPILL Topics",
    intro: "Rate your experience and comfort to guide SPILL matching. Very Comfortable: confident responding. Somewhat Comfortable: able to respond with limited experience or familiarity. Not Comfortable: no experience or prefer not to receive this topic.",
    where: "spill", link: "", opens: "training",
    sections: [
      { id: "topics", heading: "", text: "",
        questions: [
          { id: "comfort", type: "matrix", label: "How comfortable are you responding to a SPILL about…", help: "", required: true, options: COMFORT_OPTIONS.slice(),
            rows: [
              topic("academic", "Academic Concerns", "Examples: courses, grades, schedules, workload, majors, certificates, professors, classmates, academic burnout, and tutoring."),
              topic("alcohol", "Alcohol"),
              topic("body_image", "Body Image & Eating Disorders"),
              topic("disabilities", "Disabilities & Accessibility"),
              topic("drugs", "Drugs & Other Substances"),
              topic("family", "Family Conflicts", "Example: divorce."),
              topic("financial", "Financial Concerns"),
              topic("friendship", "Friendship Conflicts"),
              topic("grief", "Grief & Loss"),
              topic("housing", "Housing Struggles"),
              topic("international", "International Student Experience"),
              topic("loneliness", "Loneliness"),
              topic("military", "Military & Veteran Support", "Examples: military service as a student veteran or active-duty member, or a family member, friend, or partner in the military."),
              topic("physical_health", "Physical Health"),
              topic("religion", "Religion & Spirituality"),
              topic("romantic", "Romantic Relationships"),
              topic("roommate", "Roommate Conflicts"),
              topic("self_esteem", "Self-Esteem Issues"),
              topic("sex", "Sex & Sexual Experiences"),
              topic("sexuality", "Sexuality & Sexual Orientation"),
              topic("social_justice", "Social Justice"),
              topic("future", "Stress about the Future"),
              topic("study_abroad", "Study Abroad Struggles"),
            ] },
        ] },
    ],
    done: "Thank you! Your answers help coordinators offer you SPILLs you feel ready for. You can fill this form in again whenever your comfort changes; the newest answers count.",
  },

  resource_form: {
    title: "Student Supporters’ Resource Experience",
    intro: "To give accurate, useful resource referrals, it helps to know the resources you recommend. Use this form to share your experience with UW–Madison and community resources.",
    where: "spill", link: "", opens: "training",
    sections: [
      { id: "resources", heading: "", text: "",
        questions: [
          { id: "experience", type: "matrix", label: "Your experience with each kind of resource", help: "", required: true, options: EXPERIENCE_OPTIONS.slice(),
            rows: [
              area("academic", "Academic Resources", "Tutoring, advising, study skills and academic concerns."),
              area("alcohol_drugs", "Alcohol & Other Drugs Support Resources", "Substance use concerns, education, recovery and harm reduction."),
              area("basic_needs", "Basic Needs Resources", "Food, housing, finances, transportation and other essential needs."),
              area("career", "Career & Employment Resources", "Career exploration, job searching, applications and workplace concerns."),
              area("disability", "Disability & Accessibility Resources", "Accommodations, accessibility and disability-related needs."),
              area("financial", "Financial Support Resources", "Financial concerns, budgeting, emergency assistance and other financial needs."),
              area("grief", "Grief & Loss Resources", "Grief, bereavement and coping with loss."),
              area("housing", "Housing Resources", "Finding housing, tenant concerns, housing insecurity and other housing needs."),
              area("identity", "Identity, Cultural, & Community Support Resources", "Identity, belonging, cultural connection and finding community."),
              area("military", "Military & Veteran Support Resources", "Military-connected students, veterans, and their needs and experiences."),
              area("mental_health", "Mental Health & Wellbeing Resources", "Mental health, emotional wellbeing, stress and coping."),
              area("parenting", "Parenting & Child Support Resources", "Parenting, childcare, family needs, and balancing school with caregiving."),
              area("physical_health", "Physical Health Resources", "Medical care, physical health concerns, wellness and accessing healthcare."),
              area("safety", "Safety & Survivor Support Resources", "Personal safety, interpersonal violence, sexual assault, harassment and survivor needs."),
              area("lgbtqia", "Sexual Orientation & LGBTQIA+ Resources", "Identity, belonging, relationships and LGBTQIA+ experiences."),
              area("social", "Student Orgs & Social Resources", "Finding community, getting involved, building connections and navigating social life."),
            ] },
        ] },
    ],
    done: "Thank you! Knowing which resources you’ve used helps coordinators and helps you give accurate referrals.",
  },

  // The Agreement is a form of its own (Nicholas's direction, 21 November 2026): the supporter reads
  // it here and agrees here, instead of uploading a signed file for a reviewer to check. The text
  // is the Badger Supports Volunteer Agreement (Academic Year 2026-2027), supplied by Nicholas as a
  // signed copy that day and transcribed word for word — every section, in the document's order.
  // The signature, printed-name and date lines are not form fields: the agree step below stands in
  // for the signature, and the submission records who agreed and when. Two misprints in the
  // source were carried as printed at first ("complete Student Supporter Trainin"; "sign this
  // volunteer agreement ogr equivalent acknowledgment"); Nicholas ruled on 21 November 2026 that
  // the form fixes them, so the Eligibility list below reads "Training" and "or". It is ordinary
  // form content from here on: editors can reword
  // it in Portal › Website & email › Forms, and a response keeps the version it was answered on,
  // like every other form.
  agreement_form: {
    title: "Badger Supports Volunteer Agreement",
    intro: "**Academic Year** 2026-2027",
    where: "spill", link: "", opens: "training",
    sections: [
      { id: "agreement", heading: "Agreement between Badger Supports & Student Supporters", text: "Badger Supports fosters a stronger, more connected UW–Madison by centering peer-to-peer connection. The organization empowers students to support themselves, show up for one another, and build bridges to campus resources and communities of support. By accepting a volunteer role with Badger Supports, you acknowledge and agree to the following terms and expectations.",
        questions: [] },
      { id: "volunteer_information", heading: "Volunteer Information", text: "- **Role Title:** Badger SPILL Student Supporter\n- **Directorate or Functional Area:** Badger SPILL\n- **Primary Supervisor or Contact:** Josie Lee, Managing Director",
        questions: [] },
      { id: "nature_of_role", heading: "Nature of Role", text: "I understand that I am serving as a volunteer with Badger Supports and that my role is unpaid. I understand that volunteer participation is open to enrolled UW–Madison students who complete the required onboarding, training, and approval process.",
        questions: [] },
      { id: "eligibility", heading: "Eligibility", text: "By signing below, I affirm that I meet the eligibility requirements to serve as a volunteer with Badger Supports. I understand that, to be eligible, I must:\n\n- meet the University’s definition of enrollment\n- complete Student Supporter Training\n- take the Recognize, Respond, Refer canvas course\n- sign this volunteer agreement or equivalent acknowledgment\n- agree to follow organizational expectations, policies, and standards of good standing",
        questions: [] },
      { id: "responsibilities", heading: "Volunteer Responsibilities", text: "I understand that volunteers who complete onboarding and training may participate only in the events, programs, or functions for which they have been trained, approved, scheduled, or otherwise authorized.\n\nMy responsibilities **may** include, **as applicable to my role:**\n\n- attending training and subsequent materials\n- providing a supportive, empathetic written response to accepted Spills, as specified during the Student Supporter training\n- offering actionable, collaborative, and fitting resource referrals to peers\n- upholding strict confidentiality as specified during Student Supporter training\n- completing assigned tasks in a timely and responsible manner\n- communicating promptly when I cannot complete a responsibility\n- contributing to a respectful, welcoming, and wellbeing-centered environment\n- following guidance from the appropriate student leaders and advisors",
        questions: [] },
      { id: "training", heading: "Training and Onboarding", text: "I understand that I must complete all required onboarding and training before assuming responsibilities in my role. A person who has not completed the required training for their role is not considered in good standing for that role.",
        questions: [] },
      { id: "attendance", heading: "Attendance and Communication", text: "I understand that volunteers are expected to participate in the events, programs, and duties for which they have been trained, approved, or scheduled, and to communicate promptly when they are unable to do so. Badger Supports also expects those serving in the organization to communicate promptly about absences, delays, or barriers affecting their responsibilities and to respond to role-related communication within a reasonable period.\n\nI agree to:\n\n- communicate as soon as possible about absences, delays, or barriers\n- respond to role-related communication within a reasonable time\n- ask questions when expectations or assignments are unclear\n- avoid repeated no-call, no-show behavior",
        questions: [] },
      { id: "good_standing", heading: "Good Standing", text: "I understand that, to remain in good standing, I must:\n\n- fulfill my role responsibilities in a reliable and timely manner\n- communicate in good faith and with appropriate professionalism\n- comply with the Constitution, Bylaws, Board policies, training expectations, and other organizational requirements\n- contribute to a respectful, safe, and wellbeing-centered organizational culture\n- remain eligible for and capable of serving in my role\n\nI understand that Badger Supports should ordinarily respond first with communication, clarification, and support when a person may be falling out of good standing, but may also suspend, limit, pause, or conclude a volunteer role when necessary.",
        questions: [] },
      { id: "advancement", heading: "Advancement and Future Opportunities", text: "I understand that Badger Supports values internal growth and leadership development, and that volunteers may have opportunities over time to take on greater responsibility within the organization, including appointment to Coordinator roles or selection for paid staff positions, based on organizational need, role availability, demonstrated readiness, prior service, good standing, and overall fit.\n\nI understand that volunteer service does not automatically guarantee advancement, appointment, or paid employment. Coordinator appointments in volunteer status may involve an application, nomination, interview, review of prior service, or other evaluative steps appropriate to the responsibilities of the role. Paid staff positions are filled through a formal process that may include written applications, interviews, screening, deliberation, and appointment procedures.\n\nI also understand that certain teams, assignments, or specialized functions may require additional screening, placement, interview, or selection procedures where warranted by the responsibilities of the role. Where there is strong interest from multiple qualified candidates for the same position, Badger Supports may use a competitive process to support fairness, clarity, and organizational confidence.",
        questions: [] },
      { id: "respect_privacy", heading: "Respect, Privacy, and Confidentiality", text: "I understand that Badger Supports expects all persons serving in the organization to treat fellow leaders, participants, members, and campus partners with respect and professionalism. I agree to protect the privacy of participants and fellow leaders. I will not share attendee names, personal information, private stories, screenshots, or identifying details beyond what is reasonably necessary for internal support, safety, supervision, escalation, or required reporting through appropriate channels.",
        questions: [] },
      { id: "materials", heading: "Organizational Materials and Communication", text: "I understand that files, drafts, templates, communications, and other work created on behalf of Badger Supports are organizational materials and should be maintained in shared organizational systems. I agree to use shared organizational systems where directed, store organizational work in the appropriate shared locations, and not distribute internal documents, account access, or private information without authorization.",
        questions: [] },
      { id: "leave", heading: "Leave, Changes in Availability, and End of Service", text: "I agree to communicate promptly if my availability changes in a way that affects my role. I understand that a volunteer role may be limited, paused, suspended, or concluded if I am unable to continue serving, lose eligibility, fall out of good standing, or if organizational needs require a change. I understand that removal means the end of my formal volunteer status with Badger Supports.",
        questions: [] },
      { id: "relationship", heading: "Relationship to University and Organizational Requirements", text: "I understand that my service with Badger Supports is subject to applicable University requirements and to the Constitution, Bylaws, Board policies, training expectations, and other organizational directives. If there is a conflict between Badger Supports policy and an applicable University requirement, the University requirement controls.",
        questions: [] },
      { id: "acknowledgment", heading: "Acknowledgment", text: "By signing below, I acknowledge that:\n\n- I accept a volunteer role with Badger Supports\n- I have reviewed and understand the expectations in this agreement\n- I agree to follow organizational expectations, policies, and standards of good standing\n- I understand that my role is unpaid and subject to continued eligibility, training completion, organizational need, and good standing\n- I understand that additional role-specific expectations may apply through my position description, onboarding materials, or training",
        questions: [
          { id: "agree", type: "confirm", label: "I have read this agreement and I agree to it.", help: "", required: true },
        ] },
    ],
    done: "Thank you! Your agreement is in.",
  },

  // The Google version also asked for two email addresses and "I have completed both forms": SPILL
  // knows who is signed in and which forms are in, so those are gone. The WIN group password is not
  // written here (this file is public); it is given out at training, and an editor can add it below.
  onboarding_form: {
    title: "Student Supporter Onboarding Form",
    intro: "Upload the documents below so a SPILL Operations Coordinator knows you're ready for a practice SPILL, then tell us a little about yourself for your Badger Supports profile.",
    where: "spill", link: "", opens: "training",
    sections: [
      { id: "documents", heading: "Your onboarding documents", text: "",
        questions: [
          { id: "rrr", type: "file", accept: "image_or_pdf", satisfies: "rrr", label: "Completion of the Recognize, Respond, Refer Canvas course", help: "Enroll in the Canvas course and sign in with your NetID if prompted. Complete the course, then upload a screenshot showing completion.", required: true },
          { id: "win", type: "confirm", label: "I joined the Badger Supports WIN page.", help: "1. Open [Badger Supports on WIN](https://win.wisc.edu/club_signup?group_type=&search=badger+supports&category_tags=&all_my_groups=all_groups&order=name_asc) and sign in with your NetID if asked.\n2. Open the Badger Supports group in the list.\n3. Check the box on the left-hand side of the screen.\n4. Enter the group password you were given at training.\n5. Select the blue **Join** button.", required: false },
          { id: "wiscard", type: "short", format: "digits", length: 6, profile: "wiscard", label: "The first 6 digits on the BACK of your Wiscard", help: "First six digits of the long number along the bottom of the back of your Wiscard.", required: true, max: 6 },
        ] },
      // What the intranet's roster keeps about each member (PROFILE_FIELDS), asked here so a new account starts complete.
      { id: "profile", heading: "Your Badger Supports profile", text: "These answers create your Connect profile and can be updated there. T-shirt size is used only for your shirt order.",
        questions: [
          { id: "tshirt", type: "select", profile: "tshirt", label: "T-shirt size", help: "", required: true, options: TSHIRT_SIZES.slice() },
          { id: "majors", type: "short", profile: "majors", label: "Majors and certificates", help: "Example: Psychology, Certificate in Health Policy.", required: true, max: 200 },
          { id: "fav_program", type: "short", profile: "favProgram", label: "Your favorite Badger Supports program", help: "", required: false, max: 200 },
          { id: "fun_fact", type: "short", profile: "funFact", label: "A fun fact about you", help: "", required: false, max: 300 },
          { id: "bio", type: "long", profile: "bio", label: "A short biography", help: "Briefly describe your studies, interests, and reason for joining in your own words. Visible to members on your Connect profile.", required: false, max: 1500 },
          { id: "instagram", type: "short", profile: "instagram", label: "Instagram handle", help: "Optional. Visible to other members.", required: false, max: 60 },
          { id: "linkedin", type: "short", profile: "linkedin", label: "LinkedIn profile address", help: "Optional. Visible to other members.", required: false, max: 200 },
        ] },
    ],
    done: "Thank you! Your onboarding documents are in. A coordinator will check them and send your practice SPILL.",
  },
};

export const DEFAULT_FORMS = subCampusText(RAW_DEFAULT_FORMS);

/* The definition in force: the published (or draft) override if there is one, else the default. */
export function effectiveForm(key, data) {
  const o = data && data.forms && data.forms[key];
  return o && typeof o === "object" ? o : DEFAULT_FORMS[key] || null;
}

export function allQuestions(def) {
  return ((def && def.sections) || []).flatMap((s) => s.questions || []);
}

export function questionByBind(def, bind) {
  return allQuestions(def).find((q) => q.bind === bind) || null;
}

/* Every readiness requirement one submission of this form satisfies. */
export function kindsFor(key, def) {
  const spec = FORM_SPECS[key];
  if (!spec) return [];
  const extra = allQuestions(def).map((q) => q.satisfies).filter((s) => SATISFIES.includes(s));
  return [...new Set([spec.kind, ...extra])];
}

/* ---------- training sessions, as people read them ---------- */

function clock(hm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hm || ""));
  if (!m) return "";
  const hh = Number(m[1]);
  return `${((hh + 11) % 12) + 1}:${m[2]} ${hh < 12 ? "AM" : "PM"}`;
}
function dayName(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? String(ymd || "") : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(d);
}

/* "Tuesday, October 14 · 6:00 PM–8:00 PM" from the intranet's own (Madison) date and times. */
export function sessionWhen(e) {
  if (!e) return "";
  const days = e.endDate && e.endDate !== e.date ? `${dayName(e.date)} – ${dayName(e.endDate)}` : dayName(e.date);
  const times = e.start && e.end ? `${clock(e.start)}–${clock(e.end)}` : clock(e.start);
  return times ? `${days} · ${times}` : days;
}

/* "Wed, Oct 21 · 5:00 PM": when a session is, for a column where every session has the same name (the owner, 19
 * October 2026, of a column that said Student Supporter Training on every row: "This session information isn't
 * really valuable or useful"). */
export function sessionShort(e) {
  if (!e) return "";
  const d = new Date(`${e.date}T12:00:00Z`);
  const day = Number.isNaN(d.getTime()) ? String(e.date || "") : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(d);
  const at = clock(e.start);
  return at ? `${day} · ${at}` : day;
}

/* One line for a spreadsheet cell or an email: name, when, where. */
export function sessionText(e) {
  if (!e) return "";
  return [e.name, sessionWhen(e), e.location].filter(Boolean).join(" · ");
}

/* The instant a session starts: the intranet's UTC start if it sent one, else its Madison date and
 * time. Null when there is no start time. */
export function sessionStart(e) {
  if (!e) return null;
  if (e.startUtc) { const d = new Date(e.startUtc); if (!Number.isNaN(d.getTime())) return d; }
  return zonedInstant(e.date, e.start, PROGRAM_TZ);
}

/* The instant a session ends: the intranet's UTC end, else its Madison end date and time, else the end of its last
 * day. Null when there is no date at all. */
export function sessionEnd(e) {
  if (!e) return null;
  if (e.endUtc) { const d = new Date(e.endUtc); if (!Number.isNaN(d.getTime())) return d; }
  const day = e.endDate || e.date;
  return day ? zonedInstant(day, e.end || "23:59", PROGRAM_TZ) : null;
}

/* ---------- checking a definition (on publish) ---------- */

const ID = /^[a-z][a-z0-9_]{0,39}$/;
const str = (v) => typeof v === "string";

/* The same rules as website text: no HTML, and links only where a page may go. */
function textProblems(v) {
  const out = [];
  if (/<\s*\/?\s*[a-z]/i.test(v)) out.push("HTML tags are not allowed; use the formatting shown in the help");
  for (const l of linksIn(v)) if (!safeHref(l.href)) out.push(`unsafe link ${l.href}`);
  return out;
}

function imageProblems(img) {
  if (img === undefined || img === null) return [];
  if (typeof img !== "object") return ["a picture must be chosen from the site’s images or an upload"];
  const out = [];
  if (!/^\/(assets\/img\/[a-z0-9._-]+|api\/public\/asset\/[a-f0-9]{64})$/i.test(String(img.src || ""))) out.push("a picture must be a site image or an uploaded image");
  if (typeof img.alt !== "string" || img.alt.length > 250) out.push("a picture’s description is text under 250 characters");
  return out;
}

export function validateFormDefinition(key, def) {
  const p = [];
  const spec = FORM_SPECS[key];
  const name = spec ? spec.label : key;
  /* Each problem carries a plain `message` beside its code and detail (the owner,
   * 22 November 2026): the form named as the editor names it, what is wrong, what to do.
   * A problem about one question or section names it too (`where`: the question “…” /
   * section “…”), so the person can find the exact item (the owner, 24 November 2026). */
  const bad = (detail, at = "", where = "") => p.push({ key: `forms.${key}${at ? `.${at}` : ""}`, code: "content.invalid", detail,
    message: `${detail.charAt(0).toUpperCase() + detail.slice(1)} — ${where ? `${where} in` : "in"} the ${name}. Fix it, then publish again.` });
  if (!spec) return [{ key: `forms.${key}`, code: "content.invalid", detail: "unknown form",
    message: `There's a form here that doesn't exist ("${key}"). Remove it, then publish again.` }];
  if (!def || typeof def !== "object" || Array.isArray(def)) return [{ key: `forms.${key}`, code: "content.invalid", detail: "a form must be an object",
    message: `The ${name} isn't in the shape the editor expects. Reload the editor and try again.` }];
  const text = (v, max, at, label, where = "") => {
    if (v === undefined) return;
    if (!str(v) || v.length > max) { bad(`${label} is at most ${max.toLocaleString("en-US")} characters`, at, where); return; }
    for (const d of textProblems(v)) bad(d, at, where);
  };
  if (!str(def.title) || !def.title.trim() || def.title.length > 120) bad("a title of 1–120 characters is required", "title");
  text(def.intro, 4000, "intro", "the introduction");
  text(def.done, 2000, "done", "the thank-you text");
  if (!WHERE.includes(def.where)) bad("choose where people fill it in", "where");
  if (def.where === "link" && !(str(def.link) && /^https:\/\/[^\s"'<>]+$/.test(def.link))) bad("a form filled in elsewhere needs its https:// link", "link");
  if (spec.audience === "public" && def.where !== "spill") bad("the application is always filled in here", "where");
  if (spec.audience === "applicant" && !OPENS.includes(def.opens)) bad("choose when it opens", "opens");
  if (!Array.isArray(def.sections) || def.sections.length > 20) { bad("up to 20 sections", "sections"); return p; }
  const ids = new Set();
  const sectionIds = new Set();
  const binds = new Set();
  const profiles = new Set();
  const satisfied = new Set();
  const satisfiedBy = new Map();
  let count = 0;
  def.sections.forEach((s, si) => {
    if (!s || typeof s !== "object") { bad("a section must be an object", `sections.${si}`); return; }
    const sWhere = str(s.heading) && s.heading.trim() ? `section “${s.heading.trim()}”` : `section ${si + 1}`;
    const bads = (detail, at2) => bad(detail, at2, sWhere);
    if (!str(s.id) || !ID.test(s.id) || sectionIds.has(s.id)) bad("each section needs its own id", `sections.${si}.id`);
    sectionIds.add(s.id);
    if (s.heading !== undefined && (!str(s.heading) || s.heading.length > 160)) bads("a section heading is at most 160 characters", `sections.${si}.heading`);
    text(s.text, 3000, `sections.${si}.text`, "section text", sWhere);
    if (!Array.isArray(s.questions)) { bads("questions must be a list", `sections.${si}.questions`); return; }
    for (const q of s.questions) {
      count++;
      const at = `${s.id}.${q && q.id}`;
      if (!q || typeof q !== "object") { bad("a question must be an object", at); continue; }
      const qTitle = str(q.label) && q.label.trim() ? q.label.trim() : (str(q.id) ? q.id : "");
      const badq = (detail, at2 = at) => bad(detail, at2, qTitle ? `the question “${qTitle}”` : "");
      if (!str(q.id) || !ID.test(q.id)) badq("question id must be lowercase letters, digits and _", at);
      else if (ids.has(q.id)) badq("two questions share an id", at);
      ids.add(q.id);
      if (!QUESTION_TYPES.includes(q.type)) { badq("unknown question type", at); continue; }
      if (!str(q.label) || !q.label.trim() || q.label.length > 600) badq("every question needs a label (up to 600 characters)", at);
      else for (const d of textProblems(q.label)) badq(d, at);
      text(q.help, 3000, at, "help", qTitle ? `the question “${qTitle}”` : "");
      for (const d of imageProblems(q.image)) badq(d, at);
      if (q.required !== undefined && typeof q.required !== "boolean") badq("required is yes or no", at);
      if (q.max !== undefined && !(Number.isInteger(q.max) && q.max >= 1 && q.max <= 5000)) badq("maximum length is 1–5,000", at);
      /* A format this question can't carry, and an exact length with no digits format to
       * belong to, are strays, not refusals: cleanFormDefinition drops them before this
       * check runs on the publish path, and warns. A bad length on a digits answer is a
       * live setting with a bad value, so it still stops the publish. */
      if (q.length !== undefined && q.format === "digits" && !(Number.isInteger(q.length) && q.length >= 1 && q.length <= 40)) badq("an exact length is for a digits answer, 1–40", at);
      if (["choice", "select", "checkboxes", "matrix"].includes(q.type)) {
        const opts = Array.isArray(q.options) ? q.options : [];
        if (!opts.length || opts.length > 30 || opts.some((o) => !str(o) || !o.trim() || o.length > 300)) badq("1–30 options, each up to 300 characters", at);
        if (new Set(opts).size !== opts.length) badq("two options are the same", at);
      }
      if (q.type === "matrix") {
        const rows = Array.isArray(q.rows) ? q.rows : [];
        if (!rows.length || rows.length > 60) badq("1–60 rows", at);
        const rowIds = new Set();
        for (const r of rows) {
          if (!r || !str(r.id) || !ID.test(r.id) || rowIds.has(r.id)) badq("each row needs its own id", at);
          rowIds.add(r && r.id);
          if (!r || !str(r.label) || !r.label.trim() || r.label.length > 200) badq("each row needs a label (up to 200 characters)", at);
          if (r && r.help !== undefined) text(r.help, 2000, at, "row help", qTitle ? `the question “${qTitle}”` : "");
        }
      }
      if (q.type === "session" && key !== "application") badq("only the application asks for a training session", at);
      if (q.type === "file") {
        if (spec.audience !== "applicant") badq("only onboarding forms take uploads", at);
        if (!Object.prototype.hasOwnProperty.call(FILE_ACCEPT, q.accept)) badq("choose which files it takes", at);
      }
      if (q.satisfies !== undefined) {
        /* A mark this question can't carry (not an upload, or a requirement this form
         * doesn't list) is a stray: cleanFormDefinition drops it before this check runs
         * on the publish path, and warns, so it never stops a publish. Only a mark an
         * upload question legitimately carries is counted and held to the rules below. */
        if ((spec.satisfies || []).includes(q.satisfies) && q.type === "file") {
          if (satisfied.has(q.satisfies)) bad(`two questions carry ${q.satisfies}: “${satisfiedBy.get(q.satisfies)}” and “${qTitle}”`, at);
          else if (q.required !== true) bad(`the ${q.satisfies} upload (“${qTitle}”) must stay required`, at);
          satisfied.add(q.satisfies);
          if (!satisfiedBy.has(q.satisfies)) satisfiedBy.set(q.satisfies, qTitle);
        }
      }
      if (q.bind !== undefined && key === "application" && BINDS.includes(q.bind)) {
        /* A bind this question can't carry (outside the application, or a bind that
         * doesn't exist) is a stray the same way: dropped with a warning by
         * cleanFormDefinition on the publish path, never a refusal here. */
        if (binds.has(q.bind)) badq(`two questions are bound to ${q.bind}`, at);
        binds.add(q.bind);
        if (q.bind === "session" && q.type !== "session") badq("the training session question must stay a session question", at);
        if (q.bind === "email" && (q.type !== "short" || q.format !== "email")) badq("the email question must stay an email question", at);
        if (["name", "email", "session"].includes(q.bind) && q.required !== true) badq(`the ${q.bind} question must stay required`, at);
      }
      if (q.profile !== undefined && PROFILE_FIELDS.includes(q.profile)) {
        /* A profile field that doesn't exist is a stray setting (dropped with a warning
         * by cleanFormDefinition); a real field on the wrong kind of question, or filled
         * by two questions, still stops the publish. */
        if (!PROFILE_TYPES.includes(q.type)) badq("only a question with one answer can fill a profile field", at);
        else if (profiles.has(q.profile)) badq("two questions fill the same profile field", at);
        profiles.add(q.profile);
      }
    }
  });
  if (count > 120) bad("up to 120 questions");
  for (const b of REQUIRED_BINDS[key] || []) if (!binds.has(b)) bad(`the ${b} question can be reworded but not removed`);
  if (def.where === "spill") {
    for (const s of spec.satisfies || []) if (!satisfied.has(s)) bad(`the ${s} upload can be reworded but not removed`);
    if (!count) bad("add at least one question before people fill it in here");
  }
  if (key === "topic_form") {
    for (const q of allQuestions(def).filter((x) => x.type === "matrix")) {
      if (COMFORT_OPTIONS.some((o) => !(q.options || []).includes(o))) bad("matching reads the answers Very Comfortable, Somewhat Comfortable and Not Comfortable: keep all three", q.id,
        str(q.label) && q.label.trim() ? `the question “${q.label.trim()}”` : "");
    }
  }
  return p;
}

/* Stray marks (the owner, 24 November 2026): a setting on a question that can't carry it —
 * a requirement mark on a question that isn't an upload, or for a requirement the form
 * doesn't list; a bind outside the application, or a bind that doesn't exist; a profile
 * field that doesn't exist; an answer format on the wrong kind of question; an exact
 * length with no digits format — can never take effect, so it must never stop a publish.
 * (One such mark, on a question the editor shows as locked, stopped the onboarding form
 * from publishing at all, and the refusal named nothing the editor could act on.)
 * Publishing drops each stray and warns, naming the question. What a person entered, and
 * every mark a question CAN carry, are untouched: validateFormDefinition still refuses
 * those. Returns { def, warnings }; `def` is a cleaned copy — the input is never mutated. */
export function cleanFormDefinition(key, def) {
  const spec = FORM_SPECS[key];
  const warnings = [];
  if (!spec || !def || typeof def !== "object" || Array.isArray(def) || !Array.isArray(def.sections)) return { def, warnings };
  const out = JSON.parse(JSON.stringify(def));
  const name = spec.label;
  const warn = (detail, message, at) => warnings.push({ key: `forms.${key}.${at}`, code: "content.warning", warning: true, detail, message });
  for (const s of out.sections) {
    if (!s || typeof s !== "object" || !Array.isArray(s.questions)) continue;
    for (const q of s.questions) {
      if (!q || typeof q !== "object") continue;
      const at = `${s.id}.${q.id}`;
      const title = str(q.label) && q.label.trim() ? q.label.trim() : (str(q.id) ? q.id : "unnamed");
      if (q.satisfies !== undefined && !((spec.satisfies || []).includes(q.satisfies) && q.type === "file")) {
        if ((spec.satisfies || []).includes(q.satisfies)) warn(`requirement mark ${q.satisfies} on a ${q.type} question`,
          `The question “${title}” carried the ${q.satisfies} requirement mark, but only an upload question can carry it — in the ${name}. The mark was removed.`, at);
        else warn(`requirement mark ${q.satisfies} this form doesn't carry`,
          `The question “${title}” carried a requirement mark this form doesn't have — in the ${name}. The mark was removed.`, at);
        delete q.satisfies;
      }
      if (q.bind !== undefined && !(key === "application" && BINDS.includes(q.bind))) {
        warn(`bind mark ${q.bind} this question can't carry`,
          `The question “${title}” carried a bind mark it can't carry — in the ${name}. The mark was removed.`, at);
        delete q.bind;
      }
      if (q.profile !== undefined && !PROFILE_FIELDS.includes(q.profile)) {
        warn(`profile field ${q.profile} doesn't exist`,
          `The question “${title}” was set to fill a profile field that doesn't exist (“${q.profile}”) — in the ${name}. The setting was removed.`, at);
        delete q.profile;
      }
      if (q.format !== undefined && (q.type !== "short" || !SHORT_FORMATS.includes(q.format))) {
        warn(`answer format ${q.format} on a ${q.type} question`,
          `The question “${title}” carried an answer format it can't carry — in the ${name}. The format was removed.`, at);
        delete q.format;
      }
      if (q.length !== undefined && q.format !== "digits") {
        warn("exact length with no digits format",
          `The question “${title}” carried an exact answer length, but only a digits answer has one — in the ${name}. The length was removed.`, at);
        delete q.length;
      }
    }
  }
  return { def: out, warnings };
}

/* ---------- checking answers (on submit; the browser runs the same check first) ---------- */

const CTRL = /[\u0000-\u0008\u000B-\u001F\u007F]/g;
const cleanText = (v, max) => String(v ?? "").replace(CTRL, "").replace(/\r\n?/g, "\n").trim().slice(0, max);
export const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function emailAllowed(email, domains = []) {
  const e = String(email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return false;
  if (!domains.length) return true;
  const host = e.split("@")[1];
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

function isEmpty(q, v) {
  if (v === undefined || v === null) return true;
  if (q.type === "checkboxes") return !Array.isArray(v) || !v.length;
  if (q.type === "confirm") return v !== true;
  if (q.type === "matrix") return false;   // checked row by row
  return String(v).trim() === "";
}

/* Returns { answers, errors: [{question, row?, code}] }.
 *   ctx.sessions      the session ids on offer (the application)
 *   ctx.emailDomains  the address domains an application may use
 *   ctx.files         id → {mime, question} for uploads this person may attach (the server's list) */
export function validateAnswers(def, raw, ctx = {}) {
  const out = {};
  const errors = [];
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  for (const q of allQuestions(def)) {
    const v = Object.prototype.hasOwnProperty.call(input, q.id) ? input[q.id] : undefined;
    if (q.type === "matrix") {
      const given = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      const ans = {};
      for (const r of q.rows || []) {
        const a = Object.prototype.hasOwnProperty.call(given, r.id) ? given[r.id] : undefined;
        if (a === undefined || a === null || a === "") { if (q.required) errors.push({ question: q.id, row: r.id, code: "form.required" }); continue; }
        if (!(q.options || []).includes(a)) { errors.push({ question: q.id, row: r.id, code: "form.invalid_choice" }); continue; }
        ans[r.id] = a;
      }
      if (Object.keys(ans).length) out[q.id] = ans;
      continue;
    }
    /* A training-session question with no sessions on offer can't be answered, so it isn't required
     * either: the application is sent without one and the RSVP waits until a session opens (the
     * applicant chooses on their onboarding page, invited by email when one does). Only an explicit
     * empty list relaxes it — a caller that passes no list at all keeps the strict reading. */
    if (q.type === "session" && Array.isArray(ctx.sessions) && !ctx.sessions.length) continue;
    if (isEmpty(q, v)) { if (q.required) errors.push({ question: q.id, code: "form.required" }); continue; }
    if (q.type === "short" || q.type === "long") {
      const max = q.max || (q.type === "short" ? 200 : 3000);
      let s = q.type === "short" ? cleanText(v, max + 41).replace(/\s+/g, " ") : cleanText(v, max + 1);
      if (q.format === "digits") s = s.replace(/[\s-]/g, "");   // "12 34-56" is six digits
      if (s.length > max) { errors.push({ question: q.id, code: "form.too_long" }); continue; }
      if (q.format === "email") {
        const e = s.toLowerCase();
        if (!EMAIL_RE.test(e)) { errors.push({ question: q.id, code: "email.invalid" }); continue; }
        if (q.bind === "email" && !emailAllowed(e, ctx.emailDomains || [])) { errors.push({ question: q.id, code: "form.email_domain" }); continue; }
        out[q.id] = e;
        continue;
      }
      if (q.format === "phone" && !/^[0-9+().\-\s]{7,30}$/.test(s)) { errors.push({ question: q.id, code: "form.phone" }); continue; }
      if (q.format === "digits") {
        if (!/^\d+$/.test(s) || (q.length && s.length !== q.length)) { errors.push({ question: q.id, code: "form.digits" }); continue; }
        out[q.id] = s;
        continue;
      }
      if (!s && q.required) { errors.push({ question: q.id, code: "form.required" }); continue; }
      if (s) out[q.id] = s;
    } else if (q.type === "choice" || q.type === "select") {
      if (!(q.options || []).includes(v)) { errors.push({ question: q.id, code: "form.invalid_choice" }); continue; }
      out[q.id] = v;
    } else if (q.type === "checkboxes") {
      if (!Array.isArray(v)) { errors.push({ question: q.id, code: "form.invalid_choice" }); continue; }
      const picked = [...new Set(v)].filter((x) => (q.options || []).includes(x));
      if (picked.length !== new Set(v).size) { errors.push({ question: q.id, code: "form.invalid_choice" }); continue; }
      out[q.id] = (q.options || []).filter((o) => picked.includes(o));
    } else if (q.type === "confirm") {
      out[q.id] = true;
    } else if (q.type === "session") {
      const id = String(v);
      if (!(ctx.sessions || []).includes(id)) { errors.push({ question: q.id, code: "form.session" }); continue; }
      out[q.id] = id;
    } else if (q.type === "file") {
      const id = String(v);
      const f = ctx.files && Object.prototype.hasOwnProperty.call(ctx.files, id) ? ctx.files[id] : null;
      if (!f || f.question !== q.id) { errors.push({ question: q.id, code: "form.file" }); continue; }
      if (!(FILE_ACCEPT[q.accept] || []).includes(f.mime)) { errors.push({ question: q.id, code: "form.file_type" }); continue; }
      out[q.id] = id;
    }
  }
  return { answers: out, errors };
}

/* An answer as plain text, for a spreadsheet cell, a CSV export or a staff screen. */
export function answerText(q, v, { sessionLabel = (id) => id, fileLabel = (id) => id } = {}) {
  if (v === undefined || v === null || v === "") return "";
  if (q.type === "confirm") return v === true ? "Yes" : "";
  if (q.type === "checkboxes") return Array.isArray(v) ? v.join("; ") : "";
  if (q.type === "session") return sessionLabel(v);
  if (q.type === "file") return fileLabel(v);
  if (q.type === "matrix") return (q.rows || []).filter((r) => v[r.id]).map((r) => `${r.label}: ${v[r.id]}`).join("; ");
  return String(v);
}

/* Columns for one form's spreadsheet tab or CSV: a matrix becomes one column per row. */
export function answerColumns(def) {
  const cols = [];
  for (const q of allQuestions(def)) {
    if (q.type === "matrix") for (const r of q.rows || []) cols.push({ id: `${q.id}.${r.id}`, label: `${r.label}`, row: r.id, q });
    else cols.push({ id: q.id, label: q.label.length > 90 ? `${q.label.slice(0, 87)}…` : q.label, q });
  }
  return cols;
}

/* One column's cell for one response. */
export function cellText(col, answers, opts = {}) {
  const a = answers || {};
  if (col.row) return (a[col.q.id] && a[col.q.id][col.row]) || "";
  return answerText(col.q, a[col.q.id], opts);
}

/* What a Coverage & Comfort response means for matching: topic label → comfort answer. */
export function topicAnswers(def, answers) {
  const out = {};
  for (const q of allQuestions(def).filter((x) => x.type === "matrix")) {
    for (const r of q.rows || []) if (answers[q.id] && answers[q.id][r.id]) out[r.label] = answers[q.id][r.id];
  }
  return out;
}
