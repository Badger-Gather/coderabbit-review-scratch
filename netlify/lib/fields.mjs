import { spillRoleFromWord, profDevTagsFromWord } from "./store.mjs";
import { plain } from "./sanitize.mjs";
/* THE FIELD REGISTRY — the one place a roster field is defined.
 *
 * Everything that knows what a person has is generated from this list: the downloadable
 * template, the CSV parser, the add-a-person and edit-a-person forms, and the fields shown on
 * someone's own account page. Adding a field here makes it appear in all of them with no other
 * edit, and ops/p2_registry.mjs proves that by adding one and looking.
 *
 * `type` decides how a cell is READ, not just how it is shown. That is the difference between
 * an import that stores what somebody typed and one that stores what they meant: "2029 spring",
 * "May 2029" and "Spring of 2029 (Master's)" are the same graduation, and a roster that holds
 * all three cannot answer "who leaves this year".
 *
 * KEEP IN STEP WITH THE MOCK. app.js carries a generated copy; ops/p2_registry.mjs fails if
 * the two ever differ.
 *
 * `pick` DECIDES WHAT AN EDITOR DRAWS AND WHAT A SAVE ACCEPTS, and `choices` are its built-in
 * answers. "fixed" is a closed set nobody can add to (the directory and training read it);
 * "closed" is a closed set a director can add to in Admin → Dropdown Options; "open" is a list
 * to choose from with a custom value allowed. A fixed or closed field refuses any other value
 * on a save and leaves it out of an upload, named. The added choices live in the kv store,
 * never derived from the roster — netlify/lib/choices.mjs.
 */

export const FIELDS = [
  /* ---- identity: how the site knows who this is ---- */
  { key: "username", label: "Email", type: "email", required: true, core: true, profile: false,
    aliases: ["username", "wisc email", "email address", "wisc.edu"],
    takes: "Their wisc.edu address. This is the account, so it cannot be blank." },
  { key: "name", label: "Name", type: "text", core: true, profile: false,
    aliases: ["full name", "preferred name", "roster name"],
    takes: "As payroll spells it. Write a nickname in brackets — Katherine (Katie) Bell — and the site shows the nickname." },
  { key: "tier", label: "Permission", type: "tier", core: true, profile: false,
    aliases: ["permission level", "role", "admin", "is admin", "access"],
    takes: "member, director, super or web administrator. Blank means member. TRUE in an old Admin column still reads as director." },
  { key: "active", label: "Active", type: "bool", core: true, profile: false,
    aliases: ["is active", "status active", "current"],
    takes: "TRUE or FALSE. Blank leaves an existing person alone and makes a new one active." },
  { key: "startingPassword", label: "Starting password", type: "secret", core: true, profile: false,
    aliases: ["password", "starter", "start password", "temporary password"],
    takes: "What they type the first time. Scrambled the moment it arrives and never readable again. Leave blank to keep someone's current password." },

  /* ---- their role ---- */
  { key: "memberType", label: "Member type", type: "text", tone: "role",
    aliases: ["type", "membership"], takes: "Staff, Volunteer, Advisor.",
    pick: "fixed", choices: ["Staff", "Volunteer", "Advisor"] },
  { key: "status", label: "Status", type: "text", tone: "role",
    aliases: ["employment status"], takes: "Active, Hold, and so on. Separate from Active above, which is whether they can sign in.",
    pick: "open", choices: ["Active"] },
  { key: "internalTitle", label: "Internal title", type: "text", tone: "role",
    aliases: ["title", "job title", "position"], takes: "What the organisation calls their role.",
    pick: "open", choices: [] },
  /* THE FIVE NAMES HERE ARE NORMATIVE FROM 12 AUGUST 2026, not a hint: the roster upload sets
     `profile.area` when this cell matches one of them exactly, and stores the cell as a plain
     label when it does not. They are NOT imported from netlify/lib/store.mjs's closed set,
     though they are its five titles. gates/drift.mjs closes the gap instead: it fails if any of
     the five titles in store.mjs stops appearing in this sentence.
     CORRECTED 29 August 2026. This used to say a relative import here would break
     ops/p2_registry.mjs, which copies this file alone into a temp directory. That had already
     stopped being true — the file's first line imports ./store.mjs — and the consequence was
     not a red check but a dead one: p2_registry died at its seventh case with
     ERR_MODULE_NOT_FOUND, printed no FAIL line, and ops/check.mjs read the crash as `ok`. The
     copy now points its relative imports at the real library, so this file may import what it
     needs. What remains true is the reason these five are written out rather than derived: a
     value a person reads in a column guide should not move because a title was renamed
     somewhere else, and drift.mjs is what makes the two agree. */
  { key: "directorate", label: "Directorate", type: "text", tone: "role",
    aliases: ["team", "area", "department"],
    takes: "Engagement, Programs, Wellness & Support, Business Development, Badger SPILL, or Executive. An exact match assigns them to that directorate; anything else is stored as a label only.",
    pick: "open", choices: ["Engagement", "Programs", "Wellness & Support", "Business Development", "Badger SPILL", "Executive"] },
  { key: "roleLevel", label: "Role level", type: "text", tone: "role",
    aliases: ["level", "seniority"], takes: "Director, Associate Director, Coordinator, Lead Peer Facilitator, Peer Facilitator, Volunteer, Advisor. Training can be assigned to a whole level.",
    pick: "closed", choices: ["Director", "Associate Director", "Coordinator", "Lead Peer Facilitator", "Peer Facilitator", "Volunteer", "Advisor"] },
  /* THE SPILL ROLE IS ITS OWN COLUMN AND IT IS NOT A TIER. His ruling, 24 August 2026: the
     coordinator desk is for the SPILL Response Coordinator and for nobody else — not other
     SPILL coordinators, not Badger Supports coordinators, not every director. A fourth TIER
     would have widened site-wide power to get one box on one page, which is the opposite of
     what he asked for; a field beside `area` grants nothing anywhere else.
     `tone: "core"` — like `area`, only a super admin may set it. */
  /* `type: "spill"` DRAWS A LIST RATHER THAN A BOX, the same way `tier` does, because the
     answers are a closed set and a typed one is a role nothing recognises. Blank is an answer
     and it means not in Badger SPILL. Independent of Directorate above — somebody can be
     Wellness & Support and a Student Supporter at once. */
  { key: "spillRole", label: "SPILL role", type: "spill", tone: "core",
    aliases: ["spill", "spill position", "badger spill"],
    takes: "Blank, None, or one or more of Associate Director of Badger SPILL, SPILL Membership Coordinator, SPILL Operations Coordinator, SPILL Response Coordinator, SPILL Technical Coordinator and SPILL Student Supporter, separated by commas. An upload adds the roles named to the ones held; one that replaces SPILL roles makes them the whole set, and there None removes them all. A blank cell changes nothing. Set alongside their directorate, not instead of it. Only a SPILL Response Coordinator opens the coordinator desk; Badger SPILL reads every role and confirms its confidential ones itself." },
  /* THE STUDENT SUPPORTER ID. CF-28 (21 November 2026): the EXEC workbook collects a Student
     Supporter ID # and, until now, no field held it and the form-sync script did not even send
     it, so the value stopped at the workbook. It is a registry field now and the script sends
     it; the sync may fill it like the other onboarding answers. `tone: "program"`: it names a
     SPILL fact about the person and grants nothing in Connect itself. */
  { key: "supporterId", label: "Student Supporter ID", type: "text", tone: "program",
    aliases: ["student supporter id", "student supporter id #", "supporter id", "supporter id #", "student supporter id number"],
    takes: "Their Student Supporter ID number, as the EXEC workbook records it." },
  { key: "gssfTitle", label: "GSSF title", type: "text", tone: "role",
    aliases: ["gssf", "grant title"], takes: "The title as the funding paperwork spells it.",
    pick: "open", choices: [] },
  { key: "psgSlot", label: "PSG slot", type: "text", tone: "program",
    aliases: ["psg", "peer support group slot", "group slot"],
    takes: "Which sessions they hold, e.g. M 5:00 or \"T 5:00, W 5:00\". Unassigned is a real answer.",
    pick: "open", choices: ["Unassigned"] },
  { key: "peerFacilitator", label: "Peer facilitator", type: "text", tone: "program",
    aliases: ["facilitator", "is facilitator", "peer faciliator ?", "peer facilitator ?"],
    takes: "Yes or No.", pick: "fixed", choices: ["Yes", "No"] },

  /* ---- payroll: two different numbers that were being confused ---- */
  { key: "payrollSlot", label: "Payroll slot", type: "slot", tone: "money",
    /* "Payroll ID" is claimed by this field because that is what the workbook has always
       called it — but the same header is used elsewhere for the Workday number, so the value
       decides which one it really is. See resolvePayroll below. */
    aliases: ["payroll id", "payroll", "slot", "tracker tab", "psg id"],
    takes: "The internal slot, like 01 ED or 10I PF. It is the tab in the Accountability Tracker, which is how a person's hours are found. N/A is fine for anyone not on payroll.",
    pick: "open", choices: [] },
  { key: "workdayId", label: "Workday ID", type: "text", tone: "money",
    aliases: ["workday", "workday payroll id", "employee id", "emplid", "workday id"],
    takes: "The number Workday uses — a different thing from the slot above, and the one payroll asks for." },
  { key: "minHrs", label: "Min hours", type: "text", tone: "money",
    aliases: ["min hrs", "minimum hours", "hours min"], takes: "The low end of their weekly allocation." },
  { key: "maxHrs", label: "Max hours", type: "text", tone: "money",
    aliases: ["max hrs", "maximum hours", "hours max"], takes: "The high end. This is what the weekly-limit tool reads." },

  /* THE WISCARD NUMBER IS A DOOR CREDENTIAL, AND IT USED TO BE A PASSWORD. Until
     14 November 2026 "wiscard" and "wiscard #" were aliases of `startingPassword` — a
     leftover from the old sign-in sheet, where the number WAS the starter password — so a
     roster upload carrying the workbook's Wiscard # column would have set people's first
     passwords to their door numbers (CONNECT-INFORMATION-GAPS, 14 November 2026; his ruling
     the same day: fix it). The aliases are gone from that field and the number has its own
     home here.
     `tone: "core"` is the registry's restriction for a value that grants access, and it is
     the whole rule: only a super admin can set this field, in the editor or by upload, and
     another admin's attempt is dropped and named rather than applied — coreTonedBlocked in
     netlify/actions/people.mjs, the same rule the SPILL role sits behind, in both halves.
     A door number is that kind of fact, not a payroll one: a director's ordinary roster
     upload must not be able to hand out office access. It sits beside the payroll set
     because that is the company it keeps on a person's record — an administrative number,
     filed under Employment Details — and, like the payroll numbers, it is never in the
     directory payload, so no member sees another member's. */
  { key: "wiscard", label: "Wiscard number", type: "text", tone: "core",
    aliases: ["wiscard", "wiscard #", "wiscard no", "wiscard (door)"],
    takes: "The first six digits on the back of their Wiscard — the number that opens the Student Activity Center office. Only a super admin can set it." },

  /* ---- them ---- */
  { key: "pronouns", label: "Pronouns", type: "text", tone: "you",
    aliases: [], takes: "As they wrote them." },
  { key: "phone", label: "Phone", type: "phone", tone: "you",
    aliases: ["mobile", "cell", "phone number"],
    takes: "Ten digits, however they are written. Tidied to one format so a list of them is readable." },
  { key: "expectedGrad", label: "Expected graduation", type: "term", tone: "you",
    aliases: ["graduation", "grad", "anticipated graduation", "grad term", "expected grad"],
    takes: "A term and a year. Anything readable is accepted — May 2028, 2028 spring, Spring of 2028 — and stored as Spring 2028." },
  { key: "tshirt", label: "T-shirt size", type: "text", tone: "you",
    aliases: ["t shirt", "shirt", "shirt size", "tee"], takes: "XS to XXL. Used for ordering, nothing else.",
    pick: "closed", choices: ["XS", "S", "M", "L", "XL", "XXL"] },
  { key: "majors", label: "Majors and certificates", type: "text", tone: "you",
    aliases: ["major", "majors", "major(s) & certs", "majors and certs", "study"], takes: "What they study." },
  { key: "instagram", label: "Instagram", type: "text", tone: "you",
    aliases: ["ig", "insta", "ig handle", "insta handle", "instagram handle", "instagram username", "instagram url",
              "instagram link", "instagram profile"], takes: "Their handle, if they chose to give one." },
  { key: "linkedin", label: "LinkedIn", type: "text", tone: "you",
    aliases: ["linked in", "linkedin url", "linkedin link", "linkedin profile", "linkedin profile url"],
    takes: "Their profile address, if they chose to give one." },
  { key: "funFact", label: "Fun fact", type: "text", tone: "you",
    aliases: ["fun facts", "about"], takes: "Whatever they wrote about themselves." },
  { key: "favProgram", label: "Favourite programme", type: "text", tone: "you",
    aliases: ["fav program", "favorite program", "favourite program"], takes: "Their answer from onboarding." },
  /* THE BIOGRAPHY. Added 15 September 2026 on his instruction, seeded from the public Our Team
     pages at badgersupports.org. It is `tone: "you"` because it is the person\'s own words about
     themselves, which is what that group is; it is a registry field rather than a one-off column
     so it arrives in the downloadable template, the CSV parser and both editors with no other
     edit — which is also the only sane way to load thirty-eight of them at once.
     TYPE "text", NOT A NEW TYPE. Every other consumer treats a field by its type, and a new
     `long` type would have to be taught to the template, the parser, apControl() and the account
     page before it rendered anywhere. The person page opens it in a textarea by naming the key,
     which is one place, and the CSV holds a paragraph in one quoted cell perfectly well. */
  { key: "bio", label: "Biography", type: "text", tone: "you",
    aliases: ["biography", "about me", "bio blurb", "personal statement"],
    takes: "A few sentences in their own words \u2014 what they do here, what they study, what they do outside it. Shown on their page to anyone signed in." },
  /* FOOD, FROM THE LEADERSHIP ONBOARDING FORM (the onboarding port, 23 November 2026;
     his ruling the same day: the form's one food question is two answers here, stored
     apart). `foodPreferences` is ordinary — pizza toppings and cookie choices, the
     things an order is built from, in the person's own group with their other
     own-words fields. `foodAllergies` is not ordinary: an allergy is a health fact,
     so it is `profile: false` — it never joins the member account page's own-fields
     list, and the directory payload is a whitelist it is not on — and it is read on
     the person's record by the admins who order food, nowhere else. Until this build
     both halves were UNSTORED_KEYS in the form sync: the form asked, and Connect kept
     neither answer. */
  { key: "foodPreferences", label: "Food preferences", type: "text", tone: "you",
    aliases: ["food preferences", "food prefs", "favourite pizza toppings", "favorite pizza toppings"],
    takes: "Their favourite and disliked pizza toppings and their favourite cookies, as they wrote them. Used when food is ordered." },
  { key: "foodAllergies", label: "Allergens and intolerances", type: "text", tone: "you", profile: false,
    aliases: ["allergies", "allergens", "intolerances", "food allergies"],
    takes: "Allergens and intolerances only — not preferences. Kept off the directory and the member account page; read by the admins who order food." },
  /* THE PROFESSIONAL-DEVELOPMENT INTERESTS. Added 14 November 2026 on his ruling from the
     Decisions Dashboard ("Gap fix \u2014 Prof Dev Interests: Add the field"). Until now the tags
     the monthly professional-development newsletter matches events to lived only in the EXEC
     workbook's Roster column and the newsletter kit's mirror of it, so the newsletter depended
     on a hand-kept spreadsheet column. The cell holds the same comma-separated codes the Roster
     holds, in the newsletter's fixed vocabulary (PROF_DEV_TAGS in netlify/lib/store.mjs).
     ADMIN-SET, AND NOT ON THE ONBOARDING STRING. The tags are assigned by judgment from a
     person's majors, role and bio \u2014 they are not asked on the onboarding form \u2014 so an admin
     sets them here and the member only reads their own, in Employment Details on My Account.
     That is why there is no `pick`: the choices machinery checks a whole cell against a
     single-value list, and this cell names several. Like the SPILL role, the set is enforced
     by its own reader (`type: "tags"`) and its own refusal in adminSavePerson.
     `tone: "program"` and NOT "core": core would make it a super admin's alone, and this is
     Executive work \u2014 any admin sets it through the ordinary profile editor. It grants
     nothing anywhere; it is read by the newsletter process and by nobody else on the site. */
  { key: "profDevInterests", label: "Prof Dev Interests", type: "tags", tone: "program",
    aliases: ["prof dev", "professional development interests", "pd interests", "newsletter tags"],
    takes: "The interest tags the monthly professional-development newsletter matches events to, from its fixed list \u2014 COMM, PSYCH, PREHEALTH and the rest \u2014 separated by commas. Set by an admin from the person's majors, role and bio; the member sees their own and does not edit them. A tag that is not on the list is refused, so what is stored is always a set the newsletter can match." },
  /* ---- WHAT USED TO BE HERE, AND WHY IT IS NOT ----
     RELEASE C1. Four entries stood at the end of this list — W2M, Online RRRR, Signer
     training and Reading info verified — each `type: "training"`, each naming a requirement
     the roster upload created and then filled in. Nicholas's ruling: "Remove those, those are
     separate processes, they weren't meant to go on the intranet."

     HE WAS OFFERED THE SOFTER READING — keep the four cells as ordinary information on a
     person's record — AND CHOSE THE STRICTER ONE. The four spreadsheet columns are DISCARDED.
     Nothing from them reaches this site: not a requirement, not a plan row, not a `req:`
     completion, and not text on anybody's profile.

     THE ENTRIES ARE GONE RATHER THAN FLAGGED, and that is the whole design. A write path that
     drops part of its input has to say what it dropped, and this site already has exactly one
     sentence for that — "The column X is not a field this site knows, so it was ignored." —
     emitted by adminImportPeople in BOTH halves for any header `fieldForHeader()` does not
     recognise. Taking the four out of this list puts them on that path, with no second
     mechanism to build, no second list to keep in step, and no second way for a column to be
     swallowed in silence. THE ALIASES WENT WITH THEM, so "w2m done", "rrrr", "signer",
     "(staff) verified reading info" and the rest are unrecognised too — which is what makes
     the warning fire on the real workbook and not only on a file that spells the header the
     long way.

     COMPLETIONS ALREADY IMPORTED ARE NOT TOUCHED. `req:w2m` and its three siblings are real
     records of things people really did; they stay in the year-scoped `progress` table and
     simply stop resolving to anything a member sees. Deleting completion history to tidy an
     interface is the thing this project is most against. The plan ROWS the old importer
     created are removed, self-healingly, on the first read of the plan after deploy — see
     ensureBuiltInTraining() in netlify/actions/training.mjs.

     `readTraining` below is KEPT even though nothing is typed `training` any more: it is the
     reader gates/fixtures/cell-reading.json describes and ops/p2_accept.mjs drives, and
     that fixture is not this release's to edit. It is on no write path in either half. */
];

/* ---------- reading a cell ---------- */

export const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/* A spreadsheet's way of saying nothing. Without this, "N/A" becomes somebody's payroll slot
   and "ERROR: No onboarding email match for [x@wisc.edu]" becomes their graduation term —
   both of which happened, and both of which then display on their profile as fact. */
const EMPTY = new Set(["", "na", "n/a", "none", "null", "nil", "-", "--", "tbd", "#n/a", "#ref!", "#value!"]);
export function isBlank(cell) {
  const t = String(cell == null ? "" : cell).trim();
  if (!t) return true;
  if (EMPTY.has(t.toLowerCase())) return true;
  /* A formula that did not find its match. Storing it would be storing a spreadsheet's
     internal problem as a fact about a person. */
  return /^(error\b|#n\/?a\b|#ref|#value)/i.test(t);
}

/* "May 2029", "2029 spring", "Spring of 2029 (Master's)" are one graduation. May means
   spring and December means fall, because that is what people mean when they write them.

   THE BARE-YEAR RULE CHANGED 31 July 2026, on Nicholas's instruction: a cell holding only a
   year now reads as SPRING of that year, "to keep the list of graduation years concise".
   Until then "2027" was stored as "2027", so a roster carrying both "2027" and "Spring 2027"
   held one graduation under two names — two bars on the dashboard, two rows in every tally,
   and a "who leaves this year" count that was wrong by however many people wrote it the short
   way. Spring is the right default because it is what an undergraduate means by "I graduate in
   2027": nearly everyone finishes in May.

   A term with NO year is still kept exactly as written. A missing year cannot be guessed, and
   inventing one would be storing a guess as a fact about a person.

   The term patterns are anchored at the START only, not on both sides. `\b(spring)\b` cannot
   match "spring2028", because "g" and "2" are both word characters and there is no boundary
   between them — which is why a spreadsheet's autofilled "spring2028" used to survive
   untouched. The month abbreviations keep both anchors: they are short enough to appear
   inside other words. */
const TERMS = [
  [/\bspring|\bmay\b/i, "Spring"],
  [/\bfall|\bautumn|\bdec(ember)?\b/i, "Fall"],
  [/\bsummer|\bjun(e)?\b|\bjul(y)?\b|\baug(ust)?\b/i, "Summer"],
  [/\bwinter|\bjan(uary)?\b/i, "Winter"],
];

/* A four-digit year wins. Failing that, a two-digit year in the range somebody could plausibly
   be graduating in — "'27", "Fall 27", "27". The range is deliberately narrow: a loose rule
   here would turn a stray "10" from a payroll slot into the year 2010. */
function yearIn(t) {
  const four = /(?:19|20)\d{2}/.exec(t);
  if (four) return four[0];
  const two = /(?:^|[^\d])'?([2-4]\d)(?!\d)/.exec(t);
  return two ? `20${two[1]}` : "";
}

/* A spreadsheet that has decided the column is a date hands back "12/2026" or "5/1/2028".
   Named here because the bare-year default made this case WORSE rather than merely coarse:
   "12/2026" used to store as "2026", which is vague but true, and would now store as
   "Spring 2026", which is a December graduation filed under Spring. A default that turns a
   vague answer into a confident wrong one has to carry the cases it swallows. */
const MONTH_TERMS = ["", "Winter", "Spring", "Spring", "Spring", "Spring",
                     "Summer", "Summer", "Summer", "Fall", "Fall", "Fall", "Fall"];
function numericMonthTerm(t) {
  const m = /^(\d{1,2})[/.-]/.exec(t);
  if (!m) return "";
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? MONTH_TERMS[n] : "";
}

export function normaliseTerm(cell) {
  if (isBlank(cell)) return "";
  const t = String(cell).trim();
  const year = yearIn(t);
  if (!year) return t;                                   // no year: keep what they wrote
  const term = (TERMS.find(([re]) => re.test(t)) || [])[1] || numericMonthTerm(t);
  return `${term || "Spring"} ${year}`;
}

/* One shape for a phone number, so a list of them can be read down. Anything that is not ten
   digits is kept exactly as written — a number that is wrong should look wrong, not be
   quietly reformatted into something that looks right. */
export function normalisePhone(cell) {
  if (isBlank(cell)) return "";
  const raw = String(cell).trim();
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (d.length !== 10) return raw;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/* The internal payroll slot, as the Accountability Tracker spells its tabs: "01 ED",
   "10I PF", "V&OD". Case and spacing are tidied so a slot matches its tab. */
export function normaliseSlot(cell) {
  if (isBlank(cell)) return "";
  return String(cell).trim().toUpperCase().replace(/\s+/g, " ");
}

export const isTruthy = (v) => /^(yes|true|1|x|y|done|complete|completed)$/i.test(String(v || "").trim());
export const isFalsy = (v) => /^(no|false|0|n)$/i.test(String(v || "").trim());

/* A training cell has three answers, not two. "Not required" is not "not done" — it means
   this person is excused, and recording it as undone puts a permanent red mark against
   somebody who was never meant to do it. */
export function readTraining(cell) {
  const t = String(cell == null ? "" : cell).trim();
  if (isBlank(t)) return "blank";
  if (/not\s*required|exempt|excused|n\/a/i.test(t)) return "excused";
  if (/needs?\s*training|todo|to do|pending|incomplete/i.test(t)) return "todo";
  if (isTruthy(t)) return "done";
  if (isFalsy(t)) return "todo";
  return "todo";
}

export function readTier(cell) {
  const t = String(cell || "").trim().toLowerCase();
  if (["member", "director", "super", "webadmin"].includes(t)) return t;
  /* The display words, so a file written the way the site shows the tier still reads. */
  if (t === "web administrator" || t === "web admin") return "webadmin";
  if (isTruthy(t)) return "director";
  if (isFalsy(t)) return "member";
  return "";
}

/* Everything a cell goes through on its way in. Returns the value to store, and whether it
   was changed — so a dry run can show what it tidied instead of doing it silently. */
export function readCell(field, cell) {
  const raw = String(cell == null ? "" : cell).trim();
  if (isBlank(raw)) return { value: "", tidied: raw !== "" ? `"${raw}" reads as blank` : "" };
  switch (field.type) {
    case "term": {
      const v = normaliseTerm(raw);
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
    case "phone": {
      const v = normalisePhone(raw);
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
    case "slot": {
      const v = normaliseSlot(raw);
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
    /* An unrecognised SPILL role stores BLANK and says so on the dry run, rather than storing
       a word the desk and the training rule will never match. Same discipline the Directorate
       column uses: exact against a closed set, never a substring. */
    case "spill": {
      const v = spillRoleFromWord(raw);
      if (!v) return { value: "", tidied: `"${raw}" is not a SPILL role, so nothing was set` };
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
    /* A tag that is not on the newsletter's list stores NOTHING and says so on the dry run,
       the same discipline as the SPILL role above: a code nothing can match, stored, would
       read as an interest the person does not have. The stored spelling is the vocabulary's
       own order, so two people with the same interests hold the same cell. */
    case "tags": {
      const tags = profDevTagsFromWord(raw);
      if (tags === null) return { value: "", tidied: `"${raw}" names a tag that is not a Prof Dev Interest, so nothing was set` };
      const v = tags.join(", ");
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
    /* PT-2 (PENTEST-20260904, addendum 9 Batch 1, 5 Oct 2026) — every other cell is stored as plain text: markup and any
       stray angle bracket removed (plain(), the site's one rule), with no length cap, because a cap nobody expected would
       cut somebody's text silently. Nothing renders these unescaped; this is defence in depth. Twin: readRegCell. */
    default: {
      const v = plain(raw, Infinity);
      return { value: v, tidied: v !== raw ? `"${raw}" → "${v}"` : "" };
    }
  }
}

/* ---------- header matching ---------- */

const LOOKUP = new Map();
for (const f of FIELDS) {
  LOOKUP.set(norm(f.key), f);
  LOOKUP.set(norm(f.label), f);
  for (const a of f.aliases || []) LOOKUP.set(norm(a), f);
}
export const fieldForHeader = (header) => LOOKUP.get(norm(header)) || null;

/* An import instruction, not a second stored membership field. Roles remain the membership record. */
export const spillMemberHeader = (header) => ["spillmember", "badgerspillmember"].includes(norm(header));
export const spillMemberYes = isTruthy;

export const PROFILE_FIELDS = FIELDS.filter((f) => f.profile !== false);

export function templateCsv() {
  return FIELDS.map((f) => f.label).join(",") + "\n";
}

/* "Payroll ID" means two different things in two different exports, and the first real
   upload proved it: a column with that header arrived full of Workday numbers and they were
   stored as tracker slots, so every payroll deep link would have pointed at nothing.
   The header cannot settle it; the value can. A slot looks like "01 ED", "10I PF" or "V&OD" —
   digits and letters with a space, or an ampersand. A Workday id is six or more digits and
   nothing else. Anything that does not look like either is left where the header put it,
   because guessing twice is worse than guessing once. */
const LOOKS_LIKE_WORKDAY = /^\d{6,}$/;
/* Short, and it has a letter in it somewhere: "01 ED", "10I PF", "V&OD". The letter is the
   whole test — a Workday number is nothing but digits, so anything with a letter in it is
   not one. Written this way rather than as a pattern of the slots that exist today, because
   the tracker gains a tab every year and a stricter rule would quietly stop recognising them. */
const LOOKS_LIKE_SLOT = /^(?=.{1,8}$)(?=.*[A-Z])[A-Z0-9&]+(?: [A-Z0-9&]+)?$/;

export function resolvePayroll(profile) {
  const moved = [];
  const slot = String(profile.payrollSlot || "").trim();
  const workday = String(profile.workdayId || "").trim();

  if (slot && LOOKS_LIKE_WORKDAY.test(slot) && !workday) {
    profile.workdayId = slot;
    delete profile.payrollSlot;
    moved.push(`"${slot}" is a Workday number, not a tracker slot — filed as Workday ID`);
  } else if (workday && LOOKS_LIKE_SLOT.test(workday.toUpperCase()) && !slot) {
    profile.payrollSlot = workday.toUpperCase();
    delete profile.workdayId;
    moved.push(`"${workday}" is a tracker slot, not a Workday number — filed as Payroll slot`);
  }
  return moved;
}

/* DATA-005, 28 August 2026 — THE FOURTH QUOTER, AND THE ONE PLACE THE RULE IS WRITTEN TWICE.
 *
 * It was written twice because this file was believed to be import-light: ops/p2_registry.mjs
 * copies it ALONE into a temp directory to prove that adding one field to the registry needs no
 * other edit, and importing netlify/lib/csv.mjs here would have been a second thing that had to
 * travel with it.
 *
 * THAT CONSTRAINT IS GONE, 29 August 2026, and this comment is corrected rather than removed
 * because the arrangement it describes is still what the code does. The claim had already
 * stopped being true — line 1 imports ./store.mjs — and the temp copy now points its relative
 * imports at the real library, so this file may import whatever it needs. The mirror stays for
 * now because changing it is a change to what this function IS, not to a constraint on it, and
 * nothing about the mirror is unsafe while something checks it.
 *
 * So the rule is mirrored by hand, the same arrangement netlify/lib/sanitize.mjs describes for
 * the two sanitisers — and, as there, something checks that the two agree rather than trusting
 * that they do: ops/p16_csvformula.mjs runs THIS function and the shared `csvCell` over the same
 * corpus and requires byte-identical output. See csv.mjs for why an apostrophe and why these
 * five characters.
 *
 * NOTHING IN PRODUCTION CALLS THIS TODAY — measured 28 August 2026, the only caller in the tree
 * is p2_registry. It is escaped anyway, because "no caller" is a fact about today and this is
 * exported. */
export function rowToCsv(values) {
  const cell = (v) => {
    const raw = String(v == null ? "" : v);
    const t = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return templateCsv() + FIELDS.map((f) => cell(values[f.key])).join(",") + "\n";
}
