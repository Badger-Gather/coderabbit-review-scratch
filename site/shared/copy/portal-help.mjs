/* Help & Tutorials (portal/help.js) and the words of every tutorial (portal/tutorials.js). Same format as
 * portal.mjs: [key, default, type, options]. A tutorial's stop is help.tut.<tutorial>.<stop>.heading/.body; the
 * SPILL tutorial keeps the walkthrough's own words (coord.coach.*). */

const T = (key, text, max = 120, vars = [], label = key.split(".").slice(1).join(" › ")) => [key, text, "text", { label, max, vars }];
const P = (key, text, max = 500, vars = [], label = key.split(".").slice(1).join(" › ")) => [key, text, "para", { label, max, vars }];

/* Every tutorial, in its order on Help & Tutorials (the ids are portal/tutorials.js's; ops/tutorial-gates.mjs checks
 * that the two lists agree), and the icon on its card. */
export const TUTORIAL_IDS = ["tour", "concern", "directory", "spill", "queue", "flag", "triage", "practiceSend", "practiceReview", "coverage", "applicants", "activate", "roster",
  "reminders", "held", "suspend", "leadership", "confirm", "purge", "health", "settings", "recruitmentSettings", "mailQueue", "signins", "siteText", "emails",
  "assignment", "practice", "away"];
const ICONS = { tour: "compass", concern: "lock", directory: "users", spill: "inbox", queue: "inbox", flag: "flag", triage: "mail", practiceSend: "send", practiceReview: "check", coverage: "calendar",
  applicants: "user", activate: "check", roster: "users", reminders: "bell", held: "mail", suspend: "lock", leadership: "flag", confirm: "shield",
  purge: "eyeoff", health: "pulse", settings: "sliders", recruitmentSettings: "mail", mailQueue: "mail", signins: "key", siteText: "pencil", emails: "mail",
  assignment: "inbox", practice: "check", away: "calendar" };
// The words each tutorial is named by (Show Me Around and How a SPILL Works keep the keys they had before Help & Tutorials).
export const tutorialTitleKey = (id) => ({ tour: "help.tour.title", spill: "coord.coach.title" })[id] || `help.tut.${id}.title`;

/* Besides its words, each tutorial's icon and whether it is listed (the owner, 17 October 2026: "Be sure all parts of
 * tutorials are easily editable"). Its stops (what each points at, on which screen) are portal/tutorials.js's, checked
 * against the recording it plays. */
const card = (id, name) => [
  [`help.tut.${id}.icon`, ICONS[id], "icon", { label: `Tutorial “${name}”: icon on its card` }],
  [`help.tut.${id}.visible`, true, "bool", { label: `Tutorial “${name}”: listed on Help & Tutorials` }],
];

/* One tutorial: its card, its title, the line under it, and each stop's heading and words, labelled for the editor by
 * the tutorial's name and the stop's number. */
const tut = (id, title, summary, stops) => [
  ...card(id, title),
  T(`help.tut.${id}.title`, title, 60, [], `Tutorial “${title}”: title`),
  T(`help.tut.${id}.summary`, summary, 200, [], `Tutorial “${title}”: the line under its title`),
  ...stops.flatMap(([stop, heading, body], n) => [
    T(`help.tut.${id}.${stop}.heading`, heading, 60, [], `Tutorial “${title}”, stop ${n + 1}: heading`),
    P(`help.tut.${id}.${stop}.body`, body, 400, [], `Tutorial “${title}”, stop ${n + 1}: words`)]),
];

export const PORTAL_HELP_FIELDS = [
  // ---------------------------------------------------------------- the page
  T("help.heading", "Help & Tutorials", 40),
  P("help.intro", "Practice each task using fictional SPILLs and people in a tutorial copy of SPILL.", 500),
  T("help.yourRole", "Your Role", 30),
  T("help.start", "Start Tutorial", 30),
  T("help.fab.label", "Help With This Page", 40),
  T("help.fab.one", "Tutorial: {{title}}", 80, ["title"]),
  T("help.fab.none", "No tutorial for this page yet.", 80),
  T("help.steps", "{{n}} Steps", 20, ["n"]),
  T("help.group.everyone", "Everyone", 60),
  T("help.group.response", "Response Coordinators", 60),
  T("help.group.membership", "Membership Coordinators", 60),
  T("help.group.leadership", "Associate Directors", 60),
  T("help.group.operations", "Technical and Operations Coordinators", 60),
  T("help.group.supporter", "Student Supporters", 60),
  ["help.order", TUTORIAL_IDS, "order", { label: "Help & Tutorials: the order of the tutorials (each role’s keep this order)", options: TUTORIAL_IDS,
    labels: Object.fromEntries(TUTORIAL_IDS.map((id) => [id, tutorialTitleKey(id)])) }],
  T("help.editHint", "To edit tutorial text, start the tutorial and select the pencil, Edit, then the text. Manage icons, visibility, and order in All Text.", 240),
  ...card("tour", "Show Me Around"),
  T("help.tour.title", "Show Me Around", 60, [], "Tutorial “Show Me Around”: title"),
  ...card("spill", "How a SPILL Works"),
  T("help.none", "There are no tutorials for your role yet.", 100),
  T("help.search.label", "Search the Tutorials", 40),
  T("help.search.count", "{{n}} of {{total}}", 30, ["n", "total"]),
  T("help.search.none", "No tutorials match “{{q}}”.", 100, ["q"]),
  T("help.search.in", "In: {{headings}}", 300, ["headings"]),

  // ---------------------------------------------------------------- the practice copy a tutorial runs in
  T("help.sandbox.banner", "Tutorial data only. Changes do not affect the live website.", 240, ["title", "name"]),
  T("help.sandbox.chip", "Practice copy, seen as {{name}}", 80, ["name"]),
  T("help.sandbox.exit", "Exit Tutorial", 30),
  T("help.sandbox.close", "Close the Tutorial", 40),
  T("help.sandbox.opening", "Opening the practice copy…", 60),
  T("help.sandbox.failed", "The tutorial couldn’t open. Try again in a moment.", 120),
  T("help.sandbox.left", "Tutorial closed. Nothing was saved or sent.", 120),
  T("help.sandbox.dismiss", "Dismiss", 20),
  T("help.tut.spill.end.heading", "That’s the Whole Process", 60),
  P("help.tut.spill.end.body", "Open this again from **Help & Tutorials**.", 400),
  T("help.tut.spill.preview.heading", "6 · Preview Exactly What Goes", 60),
  P("help.tut.spill.preview.body", "**Preview** shows the SPILLer’s email and private page. Approve that version before sending.", 400),

  // ---------------------------------------------------------------- Everyone
  ...tut("concern", "Report a Concern", "Raise a concern about an assignment, a response, program practices or a person. It goes to leadership only.", [
    ["raise", "Raise a Concern", "If something about an assignment, a response, program practices or a person worries you, say so here. A concern goes to **leadership** only: no Coordinator ever sees it."],
    ["about", "What It Is About", "Pick the closest one: an assignment, a response, program practices, a person, or other."],
    ["describe", "Describe It", "Write what happened, in your own words. Only leadership reads it."],
    ["followup", "Follow-up, or Stay Anonymous", "Choose **Y** and leadership can come back to you about it; **N** and they will not. Choose **Anonymous** and your name is not attached at all, so nobody can follow up."],
    ["send", "Send It", "**Send** files the concern. The page only says it has sent: a concern is never listed anywhere, not even for you."],
  ]),
  ...tut("directory", "Find People in the Directory", "See everyone with SPILL access and how to reach them.", [
    ["everyone", "Everyone in SPILL", "Everyone with SPILL access, grouped by role: Associate Directors first, then the Coordinators, then the Student Supporters."],
    ["find", "Find Someone", "Search by name, pronouns, role or email address, or narrow the list with the **Role** filter."],
    ["card", "Each Person's Card", "Their photo, name, pronouns and role. The envelope on a card opens an email to them at their Connect address."],
    ["views", "Cards or a List", "**Cards** is how the page opens. **List** shows the same people as rows, with their addresses written out."],
  ]),

  // ---------------------------------------------------------------- Response Coordinators
  ...tut("queue", "Work the Case Queue", "Find and claim queued SPILLs, or practice with a test SPILL.", [
    ["tabs", "Every SPILL, by Stage", "**Screening** holds new SPILLs. **In Progress** is with supporters, **Final Responses** is ready to package, and **Overdue** and **Leadership Review** need attention. Older and junk SPILLs are under the menu beside them."],
    ["list", "Open a SPILL", "Each row is one SPILL, with its reference, its stage and who is working on it. Select the reference to open it."],
    ["test", "Practise on a Test SPILL", "The flask makes a fictional test SPILL you can take through every step."],
    ["today", "Or Start From Today", "Today lists each SPILL waiting for a coordinator. You must **Claim** one to begin working on it."],
    ["claim", "Yours While You Work on It", "From a SPILL’s Overview you can unclaim it, hand it to another coordinator, or mark it as junk."],
  ]),
  ...tut("flag", "Flag a SPILL for Leadership", "Flag SPILLs unsuitable for Student Supporters for leadership review.", [
    ["urgency", "Only Non-Urgent SPILLs Go On", "While screening, choose the urgency. Only a **Non-Urgent** SPILL is offered to supporters."],
    ["button", "Flag for Review", "Give the reason and the urgency. The SPILL moves to Leadership Review at once, and it never returns to Student Supporters."],
    ["junk", "Spam or a Mistake?", "**Junk** closes a SPILL that isn’t a real message, without a response. It can be restored."],
    ["list", "What Leadership Sees", "The Associate Directors see each flagged SPILL here, with who flagged it and its urgency."],
    ["review", "Their Steps", "A reviewer is assigned, consults UHS advisors, decides on a Student of Concern report, and records what happened."],
  ]),
  ...tut("triage", "Replies & Exceptions", "Review SPILLer replies and mail SPILL could not file automatically.", [
    ["intro", "Mail That Needs You", "SPILL files most mail by itself. What it can’t, and every reply from a SPILLer, waits here."],
    ["replies", "Replies From SPILLers", "Read the reply and do what it needs, then **Mark Resolved** with a note of what you did."],
    ["errors", "Mail Errors", "Mail SPILL couldn’t match to a SPILL. **File as Response For…** attaches it to the right assignment for review; **Ignore** clears it, with a note."],
  ]),
  ...tut("practiceSend", "Send a Practice SPILL", "", [
    ["today", "Who Is Ready", "Today lists every trainee ready for a practice SPILL, with a button to send it."],
    ["form", "Who, What and When", "Choose the trainee, the scenario, who reviews it, and the timing policy."],
    ["send", "Preview, Then Send", "**Preview** shows the email first. Sending gives each trainee one email with their own practice link."],
    ["trainee", "What the Trainee Sees", "The same steps as a real SPILL: read it and decide on one step, write a response, suggest resources, then check and submit."],
  ]),
  ...tut("practiceReview", "Review a Practice SPILL", "", [
    ["list", "Waiting for Review", "Each submitted practice SPILL waits here for its reviewer."],
    ["scenario", "The Scenario", "The fictional SPILL the trainee answered, as they saw it."],
    ["responses", "Their Response", "Every version they’ve sent, newest first."],
    ["review", "Your Feedback", "Write your feedback and preview the email. Then approve the response, or ask for a revision."],
  ]),
  ...tut("coverage", "Check Who Can Take Offers", "View daily supporter availability for the next four weeks, including who is away.", [
    ["where", "Coverage", "Under **Supporters**, **Coverage** shows this week and the next three, from the away dates Student Supporters set under Your Account."],
    ["week", "A Week at a Time", "Each day says how many can take an offer. A week where nobody is away is one line."],
    ["away", "Who Is Away", "Open a day with someone away to see who, and until when. Matching already leaves them out on those days."],
  ]),

  // ---------------------------------------------------------------- Membership Coordinators
  ...tut("applicants", "Review Applications", "", [
    ["funnel", "Where Everyone Is", "Everyone who applied this year, in a fold for each stage, starting with those waiting for your review. Active and withdrawn applicants are folded away at the bottom."],
    ["sessions", "Training Sessions", "**Training Check-in** has each session, with who has chosen it and who attended, and a table of every session's counts. The counts for every stage are in **Overview**, under **Supporters**."],
    ["remind", "Reminders, When Needed", "Shows who needs a reminder and why. Untick anyone, preview the emails, then send."],
    ["application", "One Application", "Everything they sent, in one place."],
    ["decide", "Invite or Decline", "**Invite to Training** or **Decline**. Tick **Notify Applicant** to email them the decision. You can change your mind afterwards."],
    ["journey", "Their Journey", "Every step from application to activation, and where they are now."],
    ["unproved", "Their Address Isn’t Proved Yet", "Connect makes an account only for an address that’s proved, by opening a private link SPILL emailed. Until then their Connect Account step offers **Email Them a New Link**, or **Confirm Their Address Myself** if you know it’s theirs."],
  ]),
  ...tut("activate", "Approve an Activation", "Verify annual requirements and activate a supporter for real SPILLs.", [
    ["list", "Every Student Supporter", "Everyone with SPILL access this year, with their stage and what is still missing."],
    ["journey", "Their Journey", "Training, forms, agreement and practice: what is done and what isn’t."],
    ["activate", "Approve Activation", "Once their steps are done, approving gives them a permanent supporter ID and lets them be offered live SPILLs."],
    ["record", "Their Record", "This year’s requirements, practice SPILLs, past program years and files."],
  ]),
  ...tut("roster", "Rosters and Program Years", "Import supporters from a spreadsheet and start a new program year.", [
    ["upload", "Upload", "Add Student Supporters from a roster, or bring in form answers and alumni. Each upload shows a preview before anything changes."],
    ["year", "Program Year and Alumni", "Start the next program year, or look after the alumni list, from this menu."],
    ["list", "Who Is in SPILL", "Roster Information. Select someone to open their record."],
  ]),
  ...tut("reminders", "Send Reminders", "", [
    ["intro", "Who Is Waiting on Something", "Grouped by process, then by what they’re waiting on. Nobody gets the same reminder twice in a short time."],
    ["send", "Send Them", "Shows who would get one and why, all ticked. Untick anyone, preview the emails, then send."],
  ]),
  ...tut("held", "Held Mail", "", [
    ["intro", "Held Instead of Sent", "Emails someone chose to hold rather than send. Open one to read it exactly as it would arrive."],
    ["release", "Release or Discard", "**Release** sends it when it was due: straight away, or at its later time. **Discard** means it never goes."],
  ]),
  ...tut("suspend", "Suspend an Account", "", [
    ["record", "Their Record", "Open the supporter from Membership."],
    ["suspend", "Suspend Account", "At once they’re signed out, nothing is offered to them, and Connect is asked to suspend their account too. **Restore** lifts it."],
  ]),

  // ---------------------------------------------------------------- Associate Directors
  ...tut("leadership", "Review a Flagged SPILL", "", [
    ["list", "Flagged SPILLs", "Each SPILL a coordinator flagged, with its urgency and who flagged it. They never return to Student Supporters."],
    ["why", "Why It Is Here", "The coordinator’s reason and urgency, then the SPILL itself."],
    ["reviewer", "Take It On", "Assign it to yourself or another reviewer."],
    ["consult", "1. Consult UHS Advisors", "Record each consultation, with the advisor and what was decided."],
    ["soc", "2. Student of Concern Report", "Record whether a report was submitted, or isn’t needed."],
    ["close", "3. Disposition", "Record the outcome to close the review. The history keeps every step."],
  ]),
  ...tut("confirm", "Confirm Someone in a Role", "Roles sync from Connect. An Associate Director must confirm them before confidential access is granted.", [
    ["confirm", "Role Confirmations", "Each person waiting to be confirmed in a role. Until you confirm them, they can’t see SPILLs or identities through it."],
    ["matrix", "What Each Role Can Do", "Every permission each role starts with."],
    ["find", "Find a Permission Problem", "Check one person to see what they can and can’t do, why, and what would fix it."],
  ]),
  ...tut("purge", "Purge Identity Mappings", "Remove the link between closed SPILLs and their senders’ email addresses.", [
    ["choose", "Choose SPILLs", "Completed SPILLs, and how long ago they closed. Purging removes only the link to the address: the SPILL and its history stay."],
    ["preview", "Preview First", "**Preview** lists exactly what would be purged. Nothing changes until you confirm, and a purge can’t be undone."],
    ["records", "Purge Records", "Every purge that has been done, by whom and when."],
  ]),

  // ---------------------------------------------------------------- Technical and Operations Coordinators
  ...tut("health", "Check SPILL’s Health", "", [
    ["sending", "Sending", "Whether email is going out, and in which mode."],
    ["queue", "Mail Queue", "Emails waiting, sending, held or failed."],
    ["parts", "Integrations", "Each connection SPILL depends on: when it last worked, and what to do if it didn’t."],
    ["sync", "Sync Now", "Does what the next run would, straight away: the sync with Connect, and while the scheduler is on, its reminders and notices too. Then it says what changed."],
  ]),
  ...tut("recruitmentSettings", "Set Up Recruitment", "Set contact options, review automatic emails, and open or pause signup in Operations.", [
    ["current", "Start With the Current Settings", "Current Settings shows the saved configuration. Requests, subscribers and custom message drafts stay in Membership."],
    ["contact", "Choose What Subscribers Can Select", "Choose the options subscribers can select, and how often summaries go out. Back keeps your answers. Cancel discards this draft."],
    ["availability", "Open or Pause the Forms", "Recruitment signup and group requests have separate switches. Opening signup needs current automatic-email approval. Pausing keeps subscriptions and unsubscribe links, stops pending automatic mail, and does not backfill missed announcements."],
    ["approval", "Review Automatic Emails Separately", "An approver checks the saved choices, audiences, templates and timing before approving. A change to the configuration needs a new review. Approving does not switch on intake, the email service or the scheduler."],
  ]),
  ...tut("settings", "Make a Guided Change", "", [
    ["guided", "Guided Changes", "Each card is one change, asked as plain questions. The most used are first."],
    ["groups", "Grouped by What They Change", "New SPILLs, offers and deadlines, email, and joining SPILL each have their own colour."],
    ["all", "All Settings", "Every setting at once, for a change a card doesn’t cover."],
  ]),
  ...tut("mailQueue", "The Mail Queue", "", [
    ["list", "Queued, Sent and Stopped", "What is still waiting, or needs a decision, is open at the top; sent and cancelled emails are folded below. Select an email’s ID to see it exactly as it was sent."],
    ["send", "Send What Is Waiting", "**Send All** sends the waiting emails now, instead of at their scheduled times."],
  ]),
  ...tut("signins", "Sign-in History", "View sign-in history. Network addresses are visible only to Admins.", [
    ["last", "Last Signed In", "When each person last signed in to the portal."],
    ["log", "Sign-in Log", "Every sign-in, with its result."],
    ["bans", "Banned Addresses", "A banned network address can’t sign in to the portal or use it. The SPILL form stays open to everyone, because many students share one campus address."],
  ]),
  ...tut("siteText", "Change Website Text", "Edit website text and publish changes to make them live.", [
    ["fields", "Every Word, by Screen", "Each piece of text, with where it appears."],
    ["save", "Publish Goes Live", "Publish puts your changes live at once — there is no draft. An earlier version can be put back from History."],
    ["pencil", "Or Edit on the Page", "The round pencil at the bottom of any page edits its text where it sits."],
  ]),
  ...tut("emails", "Change an Email", "", [
    ["browse", "Every Email, by Who Gets It", "Choose an email to change."],
    ["preview", "Preview With Fictional Data", "How it will look, on a computer and a phone."],
    ["sections", "Subject, Framing and Sections", "Change its words. What a template must keep is checked before it can be published."],
    ["test", "Send a Test", "Sends the wording on this page to a test inbox before anyone gets it."],
  ]),

  // ---------------------------------------------------------------- Student Supporters
  ...tut("assignment", "Answer an Offer and Respond", "", [
    ["list", "My Assignments", "Every offer and response, with its deadline."],
    ["read", "Read It, Then Decide", "The screened message only: no name, no address. Accept or decline by the deadline."],
    ["write", "Write Your Response", "Save a draft as often as you like. Nothing is sent until you submit."],
    ["resources", "Recommend Resources", "Optional: point the coordinator to resources that might help."],
    ["submit", "Check and Submit", "Read your response once more. After you submit it, a coordinator reviews it before anything reaches the writer."],
  ]),
  ...tut("practice", "Take a Practice SPILL", "", [
    ["steps", "The Steps", "Read the SPILL and decide on the same step. Then write your response, suggest resources if you want, and check and submit."],
    ["read", "Read the Practice SPILL", "A fictional SPILL, written to practise on. Your reviewer sends feedback after you submit."],
  ]),
  ...tut("away", "Set Your Away Dates", "Set away dates to stop SPILL offers during that period.", [
    ["where", "Away Dates", "On **Your Account**, under Availability. While you’re away, coordinators can’t offer you a SPILL that could be due, and reminders wait until you’re back."],
    ["add", "Add the Days", "Choose the first and last day away, then **Add Away Dates**. For one day, choose just the first."],
    ["list", "Your Away Dates", "Each range stays until its last day passes. **Remove** takes one away if your plans change."],
  ]),
];
