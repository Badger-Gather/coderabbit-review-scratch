/* FICTIONAL FIXTURES — shared by the dev server, the fake intranet and the tests.
 *
 * Every person, address, message and case here is invented. Staff and supporter addresses use the
 * reserved example.org domain so nothing can ever be delivered to a real mailbox; SPILLer addresses
 * must pass the intake domain rule, so they use obviously fictional local parts on the two allowed
 * domains and are only ever "sent" to the local sink. The resource catalog fixture is a small set of
 * public campus services copied from the intranet's baseline file for display only — production
 * reads the live, approved export.
 */

export const FIXTURE_PEOPLE = [
  { sub: "sub_fx_jordan", email: "jordan.rivera@example.org", name: "Jordan Rivera", preferredName: "Jordan", pronouns: "they/them", spillRoles: ["SPILL Response Coordinator"], confirm: ["response_coordinator"] },
  { sub: "sub_fx_sam", email: "sam.okafor@example.org", name: "Sam Okafor", preferredName: "Sam", pronouns: "he/him", spillRoles: ["SPILL Response Coordinator", "SPILL Student Supporter"], confirm: ["response_coordinator"] },
  { sub: "sub_fx_priya", email: "priya.natarajan@example.org", name: "Priya Natarajan", preferredName: "Priya", pronouns: "she/her", spillRoles: ["Associate Director of Badger SPILL"], confirm: ["associate_director"] },
  { sub: "sub_fx_avery", email: "avery.chen@example.org", name: "Avery Chen", preferredName: "Avery", pronouns: "she/they", spillRoles: ["Associate Director of Badger SPILL"], confirm: ["associate_director"] },
  { sub: "sub_fx_morgan", email: "morgan.lee@example.org", name: "Morgan Lee", preferredName: "Morgan", pronouns: "she/her", spillRoles: ["SPILL Membership Coordinator"], confirm: [] },
  { sub: "sub_fx_casey", email: "casey.kim@example.org", name: "Casey Kim", preferredName: "Casey", pronouns: "they/them", spillRoles: ["SPILL Technical Coordinator"], confirm: [] },
  { sub: "sub_fx_taylor", email: "taylor.brooks@example.org", name: "Taylor Brooks", preferredName: "Taylor", pronouns: "he/him", spillRoles: ["SPILL Operations Coordinator"], confirm: [] },
  { sub: "sub_fx_rowan", email: "rowan.pending@example.org", name: "Rowan Ellis", preferredName: "Rowan", pronouns: "they/them", spillRoles: ["SPILL Response Coordinator"], confirm: [] },
  // Active Student Supporters. `history` is the response history each supporter carries into the
  // year from before this system — the legacy counts on their supporter_years row, the same place
  // the workbook migration puts a real supporter's earlier responses (migration 003). Matching
  // adds it to the responses counted in SPILL, so the Offer step's Selection Reason lines show a
  // spread: some supporters busy and recent, some quiet, and Emery and Hollis with none at all,
  // so the empty wording still shows. Days are counted back from the load, so a fresh load always
  // shows the same spread (owner's direction, 25 November 2026: demonstrate supporters who have
  // responded to things).
  { sub: "sub_fx_alex", email: "alex.moreno@example.org", name: "Alex Moreno", preferredName: "Alex", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9001", comfort: { "adjusting-to-college": 2, "loneliness-and-isolation": 2, "academic-stress": 1 }, history: { responses: 5, lastDaysAgo: 3 } } },
  { sub: "sub_fx_blake", email: "blake.oneill@example.org", name: "Blake O’Neill", preferredName: "Blake", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9002", comfort: { "adjusting-to-college": 2, "academic-stress": 2, "relationships": 1 }, history: { responses: 2, lastDaysAgo: 12 } } },
  { sub: "sub_fx_charlie", email: "charlie.nguyen@example.org", name: "Charlie Nguyen", preferredName: "Charlie", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9003", comfort: { "loneliness-and-isolation": 2, "relationships": 2, "adjusting-to-college": 1 }, history: { responses: 1, lastDaysAgo: 5 } } },
  { sub: "sub_fx_dana", email: "dana.walsh@example.org", name: "Dana Walsh", preferredName: "Dana", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9004", comfort: { "adjusting-to-college": 1, "family": 2, "loneliness-and-isolation": 1 }, history: { responses: 3, lastDaysAgo: 19 } } },
  { sub: "sub_fx_emery", email: "emery.santos@example.org", name: "Emery Santos", preferredName: "Emery", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9005", comfort: { "adjusting-to-college": 2, "identity": 2, "loneliness-and-isolation": 2 } } },
  { sub: "sub_fx_finley", email: "finley.adeyemi@example.org", name: "Finley Adeyemi", preferredName: "Finley", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9006", comfort: { "adjusting-to-college": 1, "academic-stress": 2 }, history: { responses: 1, lastDaysAgo: 45 } } },
  { sub: "sub_fx_gray", email: "gray.lindqvist@example.org", name: "Gray Lindqvist", preferredName: "Gray", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9007", comfort: { "adjusting-to-college": 2, "loneliness-and-isolation": 1, "family": 1 }, history: { responses: 4, lastDaysAgo: 2 } } },
  { sub: "sub_fx_hollis", email: "hollis.park@example.org", name: "Hollis Park", preferredName: "Hollis", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9008", comfort: { "adjusting-to-college": 2 }, availability: "Unavailable" } },
  // The one supporter who has answered the grief topic at all — and answered Not Comfortable (comfort 0),
  // so a grief SPILL honestly matches nobody (scenario SC-14). Added for the Testing Mode scenario
  // library, 24 November 2026; no other fixture supporter covers grief-and-loss.
  { sub: "sub_fx_wren", email: "wren.nakamura@example.org", name: "Wren Nakamura", preferredName: "Wren", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9009", comfort: { "grief-and-loss": 0, "family": 1 }, history: { responses: 2, lastDaysAgo: 45 } } },
  // Trainees: Student Supporters not yet activated (no SSID)
  { sub: "sub_fx_harper", email: "harper.quinn@example.org", name: "Harper Quinn", preferredName: "Harper", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } },
  { sub: "sub_fx_indigo", email: "indigo.reyes@example.org", name: "Indigo Reyes", preferredName: "Indigo", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } },
  { sub: "sub_fx_jules", email: "jules.bennett@example.org", name: "Jules Bennett", preferredName: "Jules", spillRoles: ["SPILL Student Supporter"], trainee: { complete: false } },
  // A newcomer with nothing done yet, for walking the whole journey as a new Student Supporter would.
  // Testing mode › Fictional People › Reset puts them back here (netlify/lib/testing.mjs › resetFictionalPerson).
  { sub: "sub_fx_robin", email: "robin.newcomer@example.org", name: "Robin Newcomer", preferredName: "Robin", spillRoles: ["SPILL Student Supporter"], trainee: { kinds: [] }, aiPolicy: false },
  // An intranet member with no SPILL role: must not reach the portal.
  { sub: "sub_fx_kai", email: "kai.outsider@example.org", name: "Kai Outsider", preferredName: "Kai", spillRoles: [] },
];

export const FIXTURE_TOPICS = [
  ["adjusting-to-college", "Adjusting to college"], ["loneliness-and-isolation", "Loneliness and isolation"], ["academic-stress", "Academic stress"],
  ["relationships", "Relationships"], ["family", "Family"], ["identity", "Identity"], ["grief-and-loss", "Grief and loss"],
];

export const FICTIONAL_SPILLER = "fictional.spiller.one@wisc.edu";
export const FICTIONAL_SPILLER_2 = "fictional.spiller.two@badgersupports.org";
export const FICTIONAL_MESSAGE = "i have people to sit with in class but nobody i can randomly text to get dinner. i stopped going to my club bc i missed a few meetings during midterms and now it feels awkward going back. everyone else seems to have found their people already. idk what i'm doing wrong.";

/* A small export in the contract's PublicResource shape. */
export const FIXTURE_RESOURCES = [
  { id: "mental-health-services", name: "Mental Health Services (UHS)", summary: "UHS counseling, groups, workshops and 24/7 crisis support for UW–Madison students.", bestFor: "Ongoing counseling, groups, workshops or crisis support.", nextStep: "Call 608-265-5600; option 2 for appointments, option 9 for 24/7 crisis support.", action: { label: "Call 608-265-5600", channel: "call", url: "https://www.uhs.wisc.edu/mental-health/" }, url: "https://www.uhs.wisc.edu/mental-health/", contact: { phone: "608-265-5600" }, location: { where: "333 East Campus Mall, Madison, WI 53715", campus: "on_campus" }, hours: "Weekdays; 24/7 crisis line", cost: { code: "free", note: "free" }, eligibility: "UW–Madison students", categories: ["mental_emotional_health"], primaryCategory: "mental_emotional_health", modality: ["in_person", "virtual", "phone"], audience: ["students"], availability: ["24_7", "weekdays"], verifiedAt: "2026-07-28" },
  { id: "mhs-let-s-talk", name: "Let’s Talk (UHS)", summary: "Free, informal drop-in conversations with a UHS counselor.", bestFor: "A first conversation without an appointment.", nextStep: "Check the Let’s Talk schedule and drop in.", action: { label: "See the schedule", channel: "web", url: "https://www.uhs.wisc.edu/mental-health/lets-talk/" }, url: "https://www.uhs.wisc.edu/mental-health/lets-talk/", contact: {}, location: { campus: "on_campus" }, categories: ["mental_emotional_health"], primaryCategory: "mental_emotional_health", modality: ["in_person", "virtual"], audience: ["students"], cost: { code: "free", note: "free" }, verifiedAt: "2026-07-28" },
  { id: "badger-supports-peer-support-groups", name: "Badger Supports Peer Support Groups", summary: "Student-led peer support groups that meet weekly.", bestFor: "Meeting other students in a supportive group.", nextStep: "Find a group time on the Badger Supports website.", action: { label: "Find a group", channel: "web", url: "https://badgersupports.org" }, url: "https://badgersupports.org", contact: {}, location: { campus: "on_campus" }, categories: ["identity_belonging", "mental_emotional_health"], primaryCategory: "identity_belonging", modality: ["in_person"], audience: ["students"], cost: { code: "free", note: "free" }, verifiedAt: "2026-07-28" },
  { id: "osas", name: "Office of Student Assistance and Support", summary: "Help navigating campus resources and difficult situations.", bestFor: "Not sure where to start.", nextStep: "Contact OSAS by phone or online.", action: { label: "Contact OSAS", channel: "web", url: "https://osas.wisc.edu/" }, url: "https://osas.wisc.edu/", contact: { phone: "608-263-5700" }, location: { campus: "on_campus" }, categories: ["navigation_general"], primaryCategory: "navigation_general", modality: ["in_person", "phone", "email"], audience: ["students"], availability: ["weekdays"], cost: { code: "free", note: "free" }, verifiedAt: "2026-07-28" },
  { id: "greater-university-tutoring-service", name: "Greater University Tutoring Service (GUTS)", summary: "Free tutoring and study skills support.", bestFor: "Feeling behind in classes.", nextStep: "Request a tutor online.", action: { label: "Request tutoring", channel: "web", url: "https://guts.wisc.edu/" }, url: "https://guts.wisc.edu/", contact: {}, location: { campus: "on_campus" }, categories: ["academic_learning"], primaryCategory: "academic_learning", modality: ["in_person", "virtual"], audience: ["students"], availability: ["semester_schedule"], cost: { code: "free", note: "free" }, verifiedAt: "2026-07-28" },
  { id: "wisconsin-union-involvement", name: "Student Organization Office", summary: "Find student organizations and ways to get involved.", bestFor: "Looking for community and belonging.", nextStep: "Browse organizations on WIN.", action: { label: "Browse organizations", channel: "web", url: "https://win.wisc.edu/" }, url: "https://win.wisc.edu/", contact: {}, location: { campus: "on_campus" }, categories: ["identity_belonging"], primaryCategory: "identity_belonging", modality: ["in_person", "virtual"], audience: ["students"], cost: { code: "free", note: "free" }, verifiedAt: "2026-07-28" },
  // Seven more from Connect's library, so the Resources page's filter has every cost, eligibility, availability, access
  // and location to offer locally (site/shared/resource-filters.mjs).
  { id: "crisis-text-line", name: "Crisis Text Line", summary: "Text HOME to 741741 to connect with a trained crisis counselor by text.", bestFor: "Crisis support by text.", nextStep: "Text HOME to 741741 for support.", action: { label: "Text HOME to 741741", channel: "text", url: "https://www.crisistextline.org/" }, url: "https://www.crisistextline.org/", contact: {}, location: { campus: "national" }, hours: "24/7", cost: { code: "free", note: "free" }, eligibility: "anyone", categories: ["mental_emotional_health", "safety_survivor_support", "identity_belonging"], primaryCategory: "safety_survivor_support", modality: ["text", "chat"], audience: ["general_public"], availability: ["24_7"], verifiedAt: "2026-07-28" },
  { id: "tellurian-behavioral-health", name: "Tellurian Behavioral Health", summary: "A Madison nonprofit offering substance use treatment and 24-hour urgent help; the first phone screening is free.", bestFor: "Madison treatment when meetings are not enough", nextStep: "Call for a free, confidential phone screening.", action: { label: "Call for a free screening", channel: "phone", url: "https://www.tellurian.org/" }, url: "https://www.tellurian.org/", contact: { phone: "608-222-7311" }, location: { where: "Madison, WI", campus: "madison_community" }, cost: { code: "varies", note: null }, categories: ["mental_emotional_health"], primaryCategory: "mental_emotional_health", modality: ["in_person", "phone", "virtual"], audience: ["students", "general_public"], availability: ["24_7"], verifiedAt: "2026-08-01" },
  { id: "recwell-student-gym-membership", name: "RecWell student gym membership", summary: "Your student fees already pay for the campus gyms, so you just show your Wiscard and walk in.", bestFor: "free gym, pool and courts if you are enrolled", nextStep: "Take your Wiscard to the Nick or Bakke front desk.", action: { label: "See what your membership includes", channel: "web", url: "https://recwell.wisc.edu/students/" }, url: "https://recwell.wisc.edu/students/", contact: { phone: "608-262-8244" }, location: { where: "Nicholas Recreation Center and Bakke Recreation & Wellbeing Center", campus: "on_campus" }, cost: { code: "free_or_covered", note: null }, categories: ["physical_health"], primaryCategory: "physical_health", modality: ["in_person"], audience: ["students", "undergraduates", "graduate_students"], availability: ["weekdays", "weekends", "evenings"], verifiedAt: "2026-08-01" },
  { id: "psychology-today", name: "Psychology Today", summary: "Search Psychology Today’s therapist directory by location, specialty, insurance, identity, and service format.", bestFor: "Stress, anxiety, depression, recovery, counseling, or emotional support.", nextStep: "Open the official page for current access details.", action: { label: "View Psychology Today", channel: "view", url: "https://www.psychologytoday.com/us/therapists" }, url: "https://www.psychologytoday.com/us/therapists", contact: {}, location: { campus: "national" }, cost: { code: "unknown", note: null }, eligibility: "anyone", categories: ["physical_health", "mental_emotional_health", "identity_belonging", "disability_access", "navigation_general"], primaryCategory: "mental_emotional_health", modality: ["virtual"], audience: ["general_public"], verifiedAt: "2026-07-28" },
  { id: "group-fitness-classes", name: "Group Fitness Classes", summary: "Over a hundred instructor-led classes a week, including cycling, Zumba, barre, HIIT, strength and water fitness.", bestFor: "structured workouts alongside other people, no experience needed", nextStep: "Buy a pass online or a drop-in at the desk.", action: { label: "See classes and buy a pass", channel: "web", url: "https://recwell.wisc.edu/groupfitness/" }, url: "https://recwell.wisc.edu/groupfitness/", contact: { phone: "608-262-8244" }, location: { where: "Nicholas Recreation Center and Bakke Recreation & Wellbeing Center", campus: "on_campus" }, cost: { code: "paid", note: null }, categories: ["physical_health"], primaryCategory: "physical_health", modality: ["in_person"], audience: ["students", "undergraduates", "graduate_students"], availability: ["weekdays", "evenings"], verifiedAt: "2026-08-01" },
  { id: "international-student-services", name: "International Student Services", summary: "Get immigration advising, programs, and support for navigating life as an international student at UW–Madison.", bestFor: "Community, identity-based support, peer connection, or belonging.", nextStep: "Call 608-262-2044.", action: { label: "Call 608-262-2044", channel: "call", url: "https://iss.wisc.edu/" }, url: "https://iss.wisc.edu/", contact: { phone: "608-262-2044" }, location: { where: "702 Langdon Street, Madison, WI 53706, Suite 130", campus: "on_campus" }, hours: "Mon–Fri 8:30am–4pm", cost: { code: "free", note: "free" }, eligibility: "UW–Madison international students and scholars", categories: ["academic_learning", "identity_belonging", "navigation_general"], primaryCategory: "identity_belonging", modality: ["virtual", "phone", "email"], audience: ["students", "international_students"], availability: ["weekdays"], verifiedAt: "2026-07-28" },
  { id: "kidskare-hourly-back-up-child-care", name: "KidsKare: Hourly/Back-Up Child Care", summary: "Get reduced-rate back-up child care; enrolled parenting students receive 50 free hours per semester after approval, with a $25 registration fee.", bestFor: "Child care, parenting, pregnancy, lactation, or family support.", nextStep: "Open the official page for current access details.", action: { label: "View KidsKare: Hourly/Back-Up Child Care", channel: "view", url: "https://occfr.wisc.edu/find-child-care/hourly-back-up-child-care/" }, url: "https://occfr.wisc.edu/find-child-care/hourly-back-up-child-care/", contact: {}, location: { campus: "on_campus" }, cost: { code: "free", note: "students: 50 free hours per semester; $25 registration fee" }, eligibility: "current UW–Madison parenting students, faculty, and staff with children ages 6 months through 4 years", categories: ["food_essential_needs", "parenting_child_care"], primaryCategory: "parenting_child_care", modality: ["in_person", "virtual"], audience: ["students", "student_parents", "faculty_staff"], availability: ["semester_schedule"], verifiedAt: "2026-07-28" },
];

export function fixtureExport(resources = FIXTURE_RESOURCES, { version = "fixture-v1" } = {}) {
  return { ok: true, schema: 1, catalogVersion: version, sourceUpdatedAt: "2026-10-01T12:00:00.000Z",
    publication: { version: 1, updatedAt: "2026-10-01T12:00:00.000Z", updatedBy: "Fixture", count: resources.length }, unchanged: false, resources };
}

/* Fictional Student Supporter Training sessions in the contract's shape (INTRANET-API.md §7), dated
 * from today so there is always something upcoming. The third is marked full. */
export function fixtureTrainingEvents(now = new Date()) {
  const ymd = (days) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now.getTime() + days * 86400000));
  const mk = (n, days, start, end, extra = {}) => ({
    id: `fx-training-${n}`, name: `Student Supporter Training — Session ${n}`, date: ymd(days), endDate: ymd(days), start, end,
    startUtc: null, endUtc: null, location: "Red Gym, Room 104", whoFor: "UW–Madison students who want to become Student Supporters",
    description: "Learn how Badger SPILL works and practise writing supportive responses. Attend all three sessions.",
    signupUrl: "https://badgersupports.org/", full: false, ...extra });
  return [mk(1, 6, "18:00", "20:00"), mk(2, 13, "18:00", "20:00"), mk(3, 20, "10:00", "15:00", { full: true })];
}

/* Seed a database the way production gets its people (through applyIntranetPerson), then add the
 * SPILL-owned facts: role confirmations, activation, current-year status, comfort scores, and
 * onboarding evidence for trainees. */
export async function seedFixtures(db, { now = new Date(), withResources = true } = {}) {
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { applyExport } = await import("../netlify/lib/domain/resources.mjs");
  for (const [key, label] of FIXTURE_TOPICS) await db.query(`INSERT INTO topics (key, label) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [key, label]);
  const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
  const ids = {};
  for (const f of FIXTURE_PEOPLE) {
    const { person } = await applyIntranetPerson(db, { ...f, active: true, profileVersion: "fixture" }, { source: "fixture" });
    ids[f.email] = person.id;
    for (const role of f.confirm || []) {
      await db.query(`UPDATE role_confirmations SET status = 'confirmed', decided_at = NOW(), note = 'fixture' WHERE person_id = $1 AND role = $2`, [person.id, role]);
    }
    if (f.supporter) {
      await db.query(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,'2025-09-01T15:00:00Z') ON CONFLICT DO NOTHING`, [person.id, f.supporter.ssid]);
      await db.query(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
                      VALUES ($1,$2,'Returning','Active',$3,NOW()) ON CONFLICT DO NOTHING`, [person.id, year, f.supporter.availability || "Available"]);
      // Carried-in response history (see FIXTURE_PEOPLE): an update, not part of the insert, so a
      // re-load of a world that already stands restates it against the new load date.
      if (f.supporter.history) {
        await db.query(`UPDATE supporter_years SET legacy_responses = $3, legacy_last_response_at = $4 WHERE person_id = $1 AND program_year = $2`,
          [person.id, year, f.supporter.history.responses, new Date(now.getTime() - f.supporter.history.lastDaysAgo * 86400000)]);
      }
      for (const [topic, score] of Object.entries(f.supporter.comfort || {})) {
        await db.query(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES ($1,$2,$3,$4,NOW(),'fixture') ON CONFLICT DO NOTHING`,
          [person.id, topic, score, score === 2 ? "Very Comfortable" : score === 1 ? "Somewhat Comfortable" : "Not Comfortable"]);
      }
      // A filed Resource Experience response, as the supporter's own submission leaves it:
      // matching requires the form's information on file, not only the checklist tick.
      const { EXPERIENCE_OPTIONS } = await import("../site/shared/forms.mjs");
      await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
                      VALUES ($1,'resource_form',1,$2,NULL,$3,$4,$5,FALSE,NOW()) ON CONFLICT (response_ref) DO NOTHING`,
        [`F-FX-${f.sub.replace("sub_fx_", "").toUpperCase()}`, year, person.id, f.email,
          JSON.stringify({ experience: { academic: EXPERIENCE_OPTIONS[1], mental_health: EXPERIENCE_OPTIONS[0], social: EXPERIENCE_OPTIONS[2] } })]);
    }
    if (f.trainee) await seedTraineeEvidence(db, f, now);
    // Every fictional person has agreed to the Badger SPILL AI Policy, except the one who shows the prompt.
    if (f.aiPolicy !== false) {
      const { AI_POLICY } = await import("../site/shared/ai-policy.mjs");
      await db.query(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [person.id, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256, now]);
    }
  }
  if (withResources) await applyExport(db, fixtureExport());
  return ids;
}

/* A fictional trainee's onboarding evidence, as the fixtures start it. */
export async function seedTraineeEvidence(db, f, now = new Date()) {
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  const kinds = f.trainee.kinds || (f.trainee.complete ? ["application", "training_attendance", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form"] : ["application", "training_attendance"]);
  if (!kinds.length) return;
  await ingestEvents(db, kinds.map((kind) => ({ sourceEventId: `fixture:${f.sub}:${kind}`, kind, email: f.email, occurredAt: new Date(now.getTime() - 86400000).toISOString(), value: true,
    detail: kind === "topic_form" ? { topics: { "Adjusting to college": "Very Comfortable", "Academic stress": "Somewhat Comfortable" } } : {} })), { source: "fixture" });
}

/* Fictional Student Supporter applicants (testing mode), one at each early stage: waiting for review,
 * invited to training, and attended with one onboarding form in. Their sessions are the fictional ones
 * above. Every row is a test row; turning testing mode off removes them. */
export const FIXTURE_APPLICANTS = [
  { ref: "AP-FXQUINN1", name: "Quinn Avalos", pronouns: "she/her", email: "quinn.avalos@example.org", status: "applied", session: 1, daysAgo: 1,
    why: "I worked at my hometown library last summer and spent a lot of time helping people who came in with questions. I liked being someone they could talk to, but I didn't always know how to help. A friend told me about SPILL and I think the training would be a good opportunity to learn how to listen and respond better.",
    resource: "I like going to the Memorial Union Terrace in the morning before it's busy. It's a nice place to take a short break from school and get outside." },
  { ref: "AP-FXREMY01", name: "Remy Castillo", pronouns: "he/him", email: "remy.castillo@example.org", status: "invited", session: 1, daysAgo: 3,
    why: "I used SPILL during my first semester when I was having trouble adjusting. It meant a lot to get a response from another student who understood. I'd like to offer that to other people and learn how to do it well.",
    resource: "The Lakeshore Path. I like walking toward Picnic Point when I need to get out of my apartment. A few friends have started coming with me on Sundays." },
  { ref: "AP-FXSAGE01", name: "Sage Whitford", pronouns: "they/them", email: "sage.whitford@example.org", status: "invited", session: 2, daysAgo: 9, attended: true, topicForm: true,
    why: "I transferred as a junior and know how uncomfortable it can feel to be new in a group. I've gotten involved in mentoring through my department and really enjoy it. I'd like to help students who don't necessarily feel comfortable talking to someone they know.",
    resource: "The pool at Bakke. I like going for a swim when I need a break from school. I'd encourage people to check the Rec Well schedule and access information first." },
];

export async function seedFictionalApplicants(db, { now = new Date() } = {}) {
  const { cleanEvent } = await import("../netlify/lib/domain/training.mjs");
  const events = fixtureTrainingEvents(now).map(cleanEvent);
  const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
  let n = 0;
  for (const f of FIXTURE_APPLICANTS) {
    const e = events[f.session - 1];
    const at = new Date(now.getTime() - f.daysAgo * 86400000);
    const r = await db.query(
      `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, is_test, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,$12,$12) ON CONFLICT (ref) DO NOTHING RETURNING id`,
      [f.ref, year, f.email, f.name, f.pronouns, f.status, e.id, JSON.stringify(e), f.attended ? "attended" : "rsvp", f.attended ? now : null, f.status === "invited" ? at : null, at]);
    if (!r.rows.length) continue;
    const id = r.rows[0].id;
    n++;
    const answers = { eligibility: true, name: f.name, pronouns: f.pronouns, email: f.email, graduation: "Spring 2028",
      why: f.why, resource: f.resource,
      commitment: true, session: e.id, ai: true };
    await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, email, answers, is_test, submitted_at)
                    VALUES ($1,'application',1,$2,$3,$4,$5,TRUE,$6)`, [`F-FX${f.ref.slice(5)}A`, year, id, f.email, JSON.stringify(answers), at]);
    await db.query(`INSERT INTO applicant_events (applicant_id, at, kind, details) VALUES ($1,$2,'applied',$3)`, [id, at, JSON.stringify({ session: e.id, fictional: true })]);
    if (f.attended) {
      await db.query(`INSERT INTO readiness_events (source_event_id, email, kind, value, occurred_at, detail, source) VALUES ($1,$2,'training_attendance',TRUE,$3,$4,'spill')
                      ON CONFLICT (source_event_id) DO NOTHING`, [`spill:test:fixture:${f.ref}:attendance`, f.email, now, JSON.stringify({ session: e.name })]);
    }
    if (f.topicForm) {
      await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, email, answers, is_test, submitted_at)
                      VALUES ($1,'topic_form',1,$2,$3,$4,$5,TRUE,$6)`, [`F-FX${f.ref.slice(5)}T`, year, id, f.email, JSON.stringify({ comfort: { academic: "Very Comfortable", loneliness: "Somewhat Comfortable", roommate: "Very Comfortable" } }), now]);
      await db.query(`INSERT INTO readiness_events (source_event_id, email, kind, value, occurred_at, detail, source) VALUES ($1,$2,'topic_form',TRUE,$3,'{}','spill')
                      ON CONFLICT (source_event_id) DO NOTHING`, [`spill:test:fixture:${f.ref}:topic_form`, f.email, now]);
    }
  }
  return n;
}
