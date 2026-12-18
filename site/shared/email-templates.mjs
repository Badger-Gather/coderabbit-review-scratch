/* Default email templates and the rules every edited template must keep.
 *
 * A template decides how a message LOOKS and what it SAYS. It never decides who receives it, when
 * it is sent, what a deadline is or whether an approval happened: those come from records and are
 * supplied as variables. An editor can move, reword or remove ordinary sections, and can remove
 * any variable - the SPILL ID included (the owner, 17 November 2026: a placeholder is an option,
 * never a requirement). Publishing is refused only if a template loses a required data section.
 * Each template's `required` list below records the variables its own default wording uses; it
 * is kept as that record and is not enforced.
 *
 * Block types
 *   heading {text}          paragraph {text}        callout {text, tone: info|alert}
 *   button {label, href}    divider {}              image {src, alt, width}
 *   message {}  — the screened SPILL (offers) / the scenario (practice)     [data]
 *   intro {}    — the practice scenario's assignment introduction          [data]
 *   feedback {} — coordinator feedback                                     [data]
 *   responses {label} — the three approved responses                       [data]
 *   resources {heading, linkLabel} — the approved resources                [data]
 * Text fields accept the markup in markup.mjs and {{variables}} from the template's list.
 *
 * A template's `look` is the format its card is drawn in (email-looks.mjs): one of the five, or none for its
 * audience's. An editor can pick another for it (an edited template's `look`).
 *
 * Every template starts with a headline, even one as plain as "Notice" (the owner, 16 October 2026: "all of the emails by
 * default should have some sort of headline. Even if it's as simple as Reminder or Notice"); in most formats it goes
 * on the band under the logo. An editor can reword or remove it like any heading.
 *
 * The names in the defaults are the campus's own, read from its campus config (multi-campus
 * Phase 1): at UW–Madison they render exactly the words that stood here before.
 */

import { CAMPUS } from "./campus.generated.mjs";
import { subCampusText } from "./campus-defaults.mjs";

export const LINK_VARS = ["assignment_link", "practice_link", "private_link", "feedback_link", "portal_link", "review_link", "site_link", "new_spill_link",
  "join_link", "applicants_link", "unsubscribe_link", "training_link", "signin_link"];

/* Every variable an editor can insert, with a description for the picker. Values always come from
 * authorised records at send time; the picker only inserts the placeholder. */
const RAW_VARIABLES = {
  unsubscribe_link: "Private link to leave the recruitment mailing list",
  training_link: "Published Student Supporter training and registration page",
  recruitment_subject: "Approved recruitment message subject",
  reference: "The message’s reference code (for replies and support)",
  spill_id: "SPILL ID",
  assignment_id: "Assignment ID",
  practice_id: "Practice ID",
  first_name: "Recipient’s preferred first name (supporters, trainees and applicants)",
  name: "The platform admin’s own name (platform admin mail only)",
  signin_link: "The platform admin’s one-time sign-in link (platform admin mail only)",
  link_minutes: "How long the sign-in link works, in minutes (platform admin mail only)",
  received_local: "When the SPILL was received (local time)",
  decision_due_local: "Accept/decline deadline (local time, with zone)",
  response_window_hours: "Response window length in hours (fixed when the offer is sent)",
  expected_response_hours: "When responses usually reach the person who wrote in, in hours (from the deadline settings: normal or finals)",
  response_due_local: "Exact response deadline (known after acceptance)",
  response_due_local_short: "Exact response deadline, short form",
  response_deadline_instructions: "Sentence explaining the response window starts at acceptance",
  new_due_local: "New deadline after a coordinator change",
  reviewer_name: "Reviewing coordinator’s name",
  coordinator_contact: "How to reach the coordinators (the SPILL mailbox)",
  ssid: "Supporter ID (activation confirmation)",
  program_year: "Program year",
  position_title: "The leadership position an appointment carries (Leadership Applications emails)",
  effective_date: "An appointment's effective date (Leadership Applications emails)",
  sent_date: "Date the final response was sent",
  link_expiry_days: "How many days a private link works",
  notice_text: "Operational notice text (staff messages)",
  flagged_at: "When a SPILL was flagged (staff messages)",
  assignment_link: "Link to the assignment in the portal",
  practice_link: "Link to the practice SPILL in the portal",
  private_link: "The SPILLer’s private response link",
  feedback_link: "The private response link, opened at the optional rating and testimonial",
  portal_link: "Link to the portal",
  forms_text: "The form or forms named in a forms redo request",
  back_on_text: "How the supporter turns their offers back on",
  review_link: "Protected link to the leadership review",
  site_link: "Link to the Badger SPILL homepage",
  new_spill_link: "Link to send a new SPILL",
  session_name: "The applicant’s Student Supporter Training session (its name)",
  session_when: `When that training session is (${CAMPUS.campus.timeZoneLabel})`,
  session_where: "Where that training session is",
  join_link: "The applicant’s private onboarding page (their session, forms and next steps)",
  applicants_link: "Link to Portal › Applicants",
  new_count: "How many applications arrived since yesterday",
  waiting_count: "How many applications are waiting for a decision",
  claimed_count: "How many things the person is working on are waiting for them (morning reminder)",
  claimed_list: "The SPILLs and reviews they're working on that wait for them, one per line, by reference (morning reminder)",
  missing_list: "The steps a Student Supporter still has to do this program year, one per line (requirements reminder)",
  held_count: "How many emails are held in the mail queue waiting to be released (morning reminder)",
  held_list: "The held emails by kind, one line each with how many (morning reminder)",
  alert_title: "What went wrong, in a few words (alert)",
  alert_text: "What went wrong, in a sentence: how many and since when (alert)",
  alert_detail: "What to check or do about it (alert)",
};

const hiring = "Questions? Email [hiring@badgersupports.org](mailto:hiring@badgersupports.org).";
const linkNote = "Your personal link works for {{link_expiry_days}} days. If it expires, open it to request a new one.";

const crisis = "Badger SPILL is not a crisis service. If you are in immediate danger, call **911**. For urgent mental health support, call or text **988** or call the UHS 24/7 crisis line at **608-265-5600 (option 9)**.";
const footer = "Badger SPILL · a Badger Supports program · UW–Madison";

/* The recruitment subscription stream is the one stream that works like marketing mail, so its
 * footer also carries the organisation's postal address (compliance rule 5, ruled 1 December 2026).
 * The address is the one the sites already publish — Connect's mail templates carry the same one.
 * Every other stream keeps the plain footer above. */
const ORG_POSTAL_ADDRESS = "333 East Campus Mall, Office 38 · Madison, WI 53715";
const recruitmentFooter = `${footer} · ${ORG_POSTAL_ADDRESS}`;

/* Text every email shares, edited once for all of them (Content › Emails › Every email). The ID is
 * the message's own (OM-…): it is always printed under the footer so any email can be traced in the
 * portal, and a reply that quotes it is filed with the right SPILL. Only its label is editable. */
const RAW_EMAIL_SHARED = { idLabel: "Email ID", logoAlt: "Badger SPILL" };
export const EMAIL_SHARED_LIMITS = { idLabel: 40, logoAlt: 80 };

const RAW_TEMPLATES = {
  intake_confirmation: {
    label: "Intake confirmation", audience: "submitter", automatic: true,
    description: "Sent automatically after a SPILL is safely recorded. Never repeats the message.",
    variables: ["reference", "spill_id", "received_local", "expected_response_hours", "site_link", "new_spill_link"],
    required: ["spill_id"], requiredBlocks: [],
    subject: "We received your SPILL",
    preheader: "Fellow students will be invited to write back after your message is reviewed.",
    blocks: [
      { type: "heading", text: "Thank you for writing to us" },
      { type: "paragraph", text: "We’ve received your SPILL. Thank you for taking the time to share what’s on your mind." },
      { type: "paragraph", text: "A Response Coordinator will review your message and invite trained Student Supporters to write back. A coordinator reviews their responses before we email them to you, along with a private link." },
      { type: "paragraph", text: "You can usually expect responses within **{{expected_response_hours}} hours**. It may take a little longer depending on supporter availability." },
      { type: "paragraph", text: "There’s nothing else you need to do right now. If you didn’t submit a SPILL, please reply to this email." },
      { type: "callout", tone: "alert", text: crisis },
    ],
    footer,
  },

  assignment_offer: {
    label: "Assignment offer (initial or replacement)", audience: "supporter", automatic: false,
    description: "Sent only after a Response Coordinator approves the offer. One email per supporter.",
    variables: ["reference", "first_name", "spill_id", "assignment_id", "decision_due_local", "response_window_hours", "assignment_link", "coordinator_contact"],
    required: ["assignment_id", "decision_due_local", "response_window_hours", "assignment_link"], requiredBlocks: [],
    subject: "SPILL offer {{assignment_id}}",
    preheader: "Accept or decline by {{decision_due_local}}.",
    blocks: [
      { type: "heading", text: "You have a new SPILL offer" },
      { type: "paragraph", text: "Hi {{first_name}}, a Response Coordinator has offered you a SPILL." },
      { type: "paragraph", text: "**Accept or decline by:** {{decision_due_local}}. If you accept, you’ll have **{{response_window_hours}} hours** from acceptance to submit your response." },
      { type: "paragraph", text: "Please answer this offer. If you decline, a Response Coordinator may offer this SPILL to another supporter." },
      { type: "message", heading: "The SPILL" },
      { type: "button", label: "Accept or decline", href: "{{assignment_link}}" },
      { type: "paragraph", text: "To decide by email, reply with **ACCEPT** or **DECLINE** on the first line. After accepting, you can reply with your response above the quoted text. Keep the original subject line. It’s okay to decline if you’re unavailable or uncomfortable with the topic." },
    ],
    footer,
  },

  assignment_accepted: {
    label: "Acceptance confirmation", audience: "supporter", automatic: true,
    description: "Confirms the exact response deadline once a supporter accepts.",
    variables: ["reference", "first_name", "spill_id", "assignment_id", "response_due_local", "response_window_hours", "assignment_link"],
    required: ["assignment_id", "response_due_local"], requiredBlocks: [],
    subject: "Accepted: {{assignment_id}}",
    preheader: "You have until {{response_due_local}} to write back.",
    blocks: [
      { type: "heading", text: "Thanks for accepting" },
      { type: "paragraph", text: "Hi {{first_name}}, your response for {{assignment_id}} is due **{{response_due_local}}**." },
      { type: "button", label: "Write your response", href: "{{assignment_link}}" },
      { type: "paragraph", text: "Prefer email? Reply to the original offer with your response above the quoted text." },
    ],
    footer,
  },

  decision_reminder: {
    label: "Reminder — decision due", audience: "supporter", automatic: true,
    description: "Sent on the reminder schedule only while the offer still awaits a decision.",
    variables: ["reference", "first_name", "assignment_id", "decision_due_local", "assignment_link"],
    required: ["assignment_id", "decision_due_local"], requiredBlocks: [],
    subject: "Reminder: SPILL offer {{assignment_id}}",
    preheader: "Your decision is due {{decision_due_local}}.",
    blocks: [
      { type: "heading", text: "Your SPILL offer is waiting" },
      { type: "paragraph", text: "Hi {{first_name}}, please accept or decline {{assignment_id}} by **{{decision_due_local}}**." },
      { type: "button", label: "Accept or decline", href: "{{assignment_link}}" },
    ],
    footer,
  },

  supporter_paused: {
    label: "Offers paused after repeated declines", audience: "supporter", automatic: true,
    description: "Sent when a supporter's offers pause automatically after they decline several SPILLs in a row (setting matching.decline_pause_at). Availability, not discipline: it tells them they are paused and how offers turn back on.",
    variables: ["reference", "first_name", "portal_link", "back_on_text"], required: [], requiredBlocks: [],
    subject: "Your SPILL offers are paused",
    preheader: "Here’s how to resume offers when you’re ready.",
    blocks: [
      { type: "heading", text: "New offers are paused for now" },
      { type: "paragraph", text: "Hi {{first_name}}, since you’ve declined your last few SPILL offers, new offers have been paused. This isn’t a penalty — we understand your availability can change." },
      { type: "paragraph", text: "{{back_on_text}}" },
      { type: "button", label: "Manage your availability", href: "{{portal_link}}" },
    ],
    footer,
  },
  forms_redo: {
    label: "Forms redo request", audience: "supporter", automatic: true,
    description: "Sent when a coordinator asks a supporter to fill in Coverage & Comfort and/or Student Supporters' Resource Experience again. Until they do, matching treats the form as not filed.",
    variables: ["reference", "first_name", "forms_text", "portal_link"], required: [], requiredBlocks: [],
    subject: "Please fill in your SPILL forms again",
    preheader: "Fresh answers are needed before you can be offered a SPILL.",
    blocks: [
      { type: "heading", text: "Your forms need fresh answers" },
      { type: "paragraph", text: "Hi {{first_name}}, please fill in {{forms_text}} again. Until you do, you can't be offered SPILLs — matching reads the form as not filed." },
      { type: "button", label: "Fill in your forms", href: "{{portal_link}}" },
    ],
    footer,
  },

  response_reminder: {
    label: "Reminder — response due", audience: "supporter", automatic: true,
    description: "Sent on the reminder schedule only while an accepted response is still outstanding.",
    variables: ["reference", "first_name", "assignment_id", "response_due_local", "response_due_local_short", "assignment_link"],
    required: ["assignment_id", "response_due_local"], requiredBlocks: [],
    subject: "Reminder: response for {{assignment_id}} due {{response_due_local_short}}",
    preheader: "Please submit your response by {{response_due_local}}.",
    blocks: [
      { type: "heading", text: "Your SPILL response is due soon" },
      { type: "paragraph", text: "Hi {{first_name}}, a reminder that your response for {{assignment_id}} is due **{{response_due_local}}**." },
      { type: "button", label: "Finish your response", href: "{{assignment_link}}" },
    ],
    footer,
  },

  revision_request: {
    label: "Revision request (live SPILL)", audience: "supporter", automatic: false,
    description: "Sent when a Response Coordinator requests a revision with specific feedback.",
    variables: ["reference", "first_name", "assignment_id", "response_due_local", "assignment_link"],
    required: ["assignment_id"], requiredBlocks: ["feedback"],
    subject: "Revision requested: {{assignment_id}}",
    preheader: "Read your coordinator’s feedback and revise your response.",
    blocks: [
      { type: "heading", text: "Feedback on your response" },
      { type: "paragraph", text: "Hi {{first_name}}, thank you for writing back. Your Response Coordinator has requested a revision to {{assignment_id}}." },
      { type: "feedback", heading: "Feedback" },
      { type: "button", label: "Revise your response", href: "{{assignment_link}}" },
    ],
    footer,
  },

  assignment_cancelled: {
    label: "Assignment no longer needed", audience: "supporter", automatic: false,
    description: "Optional notice when a coordinator cancels an outstanding assignment.",
    variables: ["reference", "first_name", "assignment_id"],
    required: ["assignment_id"], requiredBlocks: [],
    subject: "No longer needed: {{assignment_id}}",
    preheader: "You don’t need to take any further action.",
    blocks: [
      { type: "heading", text: "Your assignment is no longer needed" },
      { type: "paragraph", text: "Hi {{first_name}}, you no longer need to complete {{assignment_id}}. Thank you for making time to support fellow students." },
    ],
    footer,
  },

  deadline_changed: {
    label: "Deadline changed by a coordinator", audience: "supporter", automatic: false,
    description: "Sent when a coordinator changes a deadline.",
    variables: ["reference", "first_name", "assignment_id", "new_due_local", "assignment_link"],
    required: ["assignment_id", "new_due_local"], requiredBlocks: [],
    subject: "Deadline updated: {{assignment_id}}",
    preheader: "Check your updated deadline: {{new_due_local}}.",
    blocks: [
      { type: "heading", text: "Your deadline has been updated" },
      { type: "paragraph", text: "Hi {{first_name}}, the new deadline for {{assignment_id}} is **{{new_due_local}}**." },
      { type: "button", label: "View assignment", href: "{{assignment_link}}" },
    ],
    footer,
  },

  practice_assignment: {
    label: "Practice SPILL assignment", audience: "trainee", automatic: false,
    description: "Sent when a coordinator selects trainees, previews and clicks Send.",
    variables: ["reference", "first_name", "practice_id", "decision_due_local", "response_window_hours", "response_deadline_instructions", "practice_link", "reviewer_name", "coordinator_contact"],
    required: ["practice_id", "practice_link"], requiredBlocks: ["intro", "message"],
    subject: "Your Practice SPILL ({{practice_id}})",
    preheader: "Accept or decline by {{decision_due_local}}.",
    blocks: [
      { type: "heading", text: "Your first step in practicing peer support" },
      { type: "paragraph", text: "Hi {{first_name}}," },
      { type: "intro" },
      { type: "message", heading: "Practice SPILL {{practice_id}}" },
      { type: "button", label: "Open your Practice SPILL", href: "{{practice_link}}" },
      { type: "paragraph", text: "Accept or decline in the portal, or reply with **ACCEPT** or **DECLINE** on the first line. After accepting, you can reply with your response above the quoted text. Keep the original subject line." },
      { type: "paragraph", text: "Your reviewing coordinator is {{reviewer_name}}. Questions? Reply to this email or contact {{coordinator_contact}}." },
    ],
    footer,
  },

  practice_accepted: {
    label: "Practice acceptance confirmation", audience: "trainee", automatic: true,
    description: "Confirms the exact practice response deadline after acceptance.",
    variables: ["reference", "first_name", "practice_id", "response_due_local", "practice_link"],
    required: ["practice_id", "response_due_local"], requiredBlocks: [],
    subject: "Practice accepted: {{practice_id}}",
    preheader: "Your practice response is due {{response_due_local}}.",
    blocks: [
      { type: "heading", text: "Thanks for accepting your Practice SPILL" },
      { type: "paragraph", text: "Hi {{first_name}}, your response for {{practice_id}} is due **{{response_due_local}}**." },
      { type: "button", label: "Write your practice response", href: "{{practice_link}}" },
    ],
    footer,
  },

  practice_decision_reminder: {
    label: "Practice reminder — decision due", audience: "trainee", automatic: true,
    description: "Sent only while the practice offer still awaits a decision.",
    variables: ["reference", "first_name", "practice_id", "decision_due_local", "practice_link"],
    required: ["practice_id", "decision_due_local"], requiredBlocks: [],
    subject: "Reminder: Practice SPILL {{practice_id}}",
    preheader: "Your decision is due {{decision_due_local}}.",
    blocks: [
      { type: "heading", text: "Your practice offer is waiting" },
      { type: "paragraph", text: "Hi {{first_name}}, please accept or decline Practice SPILL {{practice_id}} by **{{decision_due_local}}**." },
      { type: "button", label: "Open your Practice SPILL", href: "{{practice_link}}" },
    ],
    footer,
  },

  practice_response_reminder: {
    label: "Practice reminder — response due", audience: "trainee", automatic: true,
    description: "Sent only while an accepted practice response is still outstanding.",
    variables: ["reference", "first_name", "practice_id", "response_due_local", "response_due_local_short", "practice_link"],
    required: ["practice_id", "response_due_local"], requiredBlocks: [],
    subject: "Reminder: practice response due {{response_due_local_short}}",
    preheader: "Please submit your practice response by {{response_due_local}}.",
    blocks: [
      { type: "heading", text: "Your practice response is due soon" },
      { type: "paragraph", text: "Hi {{first_name}}, a reminder that your practice response for {{practice_id}} is due **{{response_due_local}}**." },
      { type: "button", label: "Finish your practice response", href: "{{practice_link}}" },
    ],
    footer,
  },

  practice_feedback: {
    label: "Practice feedback — revision requested", audience: "trainee", automatic: false,
    description: "Sent only after the reviewing coordinator approves the specific feedback.",
    variables: ["reference", "first_name", "practice_id", "practice_link", "reviewer_name"],
    required: ["practice_id"], requiredBlocks: ["feedback"],
    subject: "Feedback on your Practice SPILL ({{practice_id}})",
    preheader: "Read your coordinator’s feedback before resubmitting.",
    blocks: [
      { type: "heading", text: "Feedback on your Practice SPILL" },
      { type: "paragraph", text: "Hi {{first_name}}, thank you for your practice response. {{reviewer_name}} has shared some feedback for your next draft." },
      { type: "feedback", heading: "Feedback" },
      { type: "button", label: "Revise your practice response", href: "{{practice_link}}" },
    ],
    footer,
  },

  practice_approved: {
    label: "Practice approved", audience: "trainee", automatic: true,
    description: "Sent after the practice response is approved. Does not say the person is registered. Its button opens the portal, where the trainee’s remaining steps are listed.",
    variables: ["reference", "first_name", "practice_id", "portal_link"],
    required: ["practice_id"], requiredBlocks: [],
    subject: "Your Practice SPILL is approved",
    preheader: "Check your remaining steps to become a Student Supporter.",
    blocks: [
      { type: "heading", text: "Your practice response is approved!" },
      { type: "paragraph", text: "Hi {{first_name}}, your response for {{practice_id}} has been approved. Thanks for the time you put into it!" },
      { type: "paragraph", text: "Once your remaining onboarding steps are complete and a Membership Coordinator approves your activation, we’ll email you to confirm your registration as a Student Supporter." },
      { type: "button", label: "View your remaining steps", href: "{{portal_link}}" },
    ],
    footer,
  },

  activation_confirmation: {
    label: "Activation confirmation", audience: "supporter", automatic: true,
    description: "Sent only after Membership records the activation.",
    variables: ["reference", "first_name", "ssid", "program_year", "portal_link"],
    required: ["ssid"], requiredBlocks: [],
    subject: "You’re a registered Student Supporter!",
    preheader: "You’re ready to set your availability for {{program_year}}.",
    blocks: [
      { type: "heading", text: "Welcome to the Student Supporter team!" },
      { type: "paragraph", text: "Hi {{first_name}}, you’re officially a registered Badger SPILL Student Supporter for {{program_year}}. Your supporter ID is {{ssid}}." },
      { type: "paragraph", text: "When you’re ready to support fellow students, set your availability in the portal. Thank you for joining us!" },
      { type: "button", label: "Set your availability", href: "{{portal_link}}" },
    ],
    footer,
  },

  account_removed: {
    label: "Account removed", audience: "supporter", automatic: true,
    description: "Sent when a person's Badger SPILL account is removed.",
    variables: ["reference", "first_name"],
    required: [], requiredBlocks: [],
    subject: "Your Badger SPILL account has been removed",
    preheader: "Your access to the Badger SPILL portal has ended.",
    blocks: [
      { type: "heading", text: "Your account has been removed" },
      { type: "paragraph", text: "Hi {{first_name}}, your Badger SPILL account has been removed." },
      { type: "paragraph", text: "You can no longer sign in to the Badger SPILL portal." },
      { type: "paragraph", text: "Questions about your account go to hiring@badgersupports.org." },
    ],
    footer,
  },

  account_graduated: {
    label: "Graduated — account closed", audience: "supporter", automatic: true,
    description: "Sent when a person is marked graduated and their Badger SPILL account closes.",
    variables: ["reference", "first_name"],
    required: [], requiredBlocks: [],
    subject: "Your Badger SPILL account has closed",
    preheader: "You have been marked graduated, and your portal access has ended.",
    blocks: [
      { type: "heading", text: "Your account has closed" },
      { type: "paragraph", text: "Hi {{first_name}}, you have been marked as graduated. Your Badger SPILL account is now closed." },
      { type: "paragraph", text: "You can no longer sign in to the Badger SPILL portal." },
      { type: "paragraph", text: "Thank you for your work as a Student Supporter." },
      { type: "paragraph", text: "Questions about your account go to hiring@badgersupports.org." },
    ],
    footer,
  },

  final_response: {
    label: "Final response to the SPILLer", audience: "submitter", automatic: false,
    // The owner, 16 October 2026: "a more stylied final response email … something with the waves" (render-email.mjs).
    look: "waves",
    description: "Sent only after a Response Coordinator approves this exact package.",
    variables: ["reference", "spill_id", "sent_date", "private_link", "feedback_link", "link_expiry_days", "new_spill_link"],
    required: ["private_link"], requiredBlocks: ["responses", "resources"],
    // The owner, 17 November 2026: no SPILL ID in a subject that goes to a student. The ID still
    // prints beside the Email ID under the footer (render-email.mjs), and stays in the editor.
    subject: "Your Badger SPILL responses are ready",
    preheader: "Fellow UW–Madison students have written back to you.",
    blocks: [
      { type: "heading", text: "Your Student Supporters have written back" },
      { type: "paragraph", text: "Thank you for sharing what’s on your mind. Your responses from fellow students are below." },
      { type: "responses", label: "Response {{n}}" },
      // The AI policy (the owner, 9 October 2026), as on the site's pop-up.
      { type: "heading", text: "Written by students, for students" },
      { type: "paragraph", text: "Each response is written by a trained Student Supporter and reviewed by a student Response Coordinator before it reaches you." },
      { type: "paragraph", text: "Student Supporters write their own responses, without generative AI. AI-assisted responses are not accepted." },
      { type: "paragraph", text: "Your message must never be entered into generative AI tools, even with identifying details removed." },
      { type: "resources", heading: "Resources you might find helpful", linkLabel: "View resource" },
      { type: "button", label: "Read your responses online", href: "{{private_link}}" },
      { type: "paragraph", text: "Your private link works for {{link_expiry_days}} days. Please don’t share it." },
      { type: "paragraph", text: "SPILL is one-time written peer support. Replies to this email go to a coordinator when they’re next working, not to your Student Supporters. You’re welcome to [send a new SPILL]({{new_spill_link}}) whenever you have something new to share." },
      { type: "paragraph", text: "If you’d like, [tell us how it went]({{feedback_link}}). You can leave a rating, share a few words for our website, or skip both. Feedback is not linked to your SPILL or email address." },
      { type: "callout", tone: "alert", text: crisis },
    ],
    footer,
  },

  recipient_link: {
    label: "New private link", audience: "submitter", automatic: true,
    description: "Sent when someone asks for a fresh link. Goes only to the address on file.",
    variables: ["reference", "spill_id", "private_link", "link_expiry_days"],
    required: ["private_link"], requiredBlocks: [],
    subject: "Your new Badger SPILL link",
    preheader: "A fresh link to read your Student Supporters’ responses.",
    blocks: [
      { type: "heading", text: "Here’s your new link" },
      { type: "paragraph", text: "You can read the responses from your Student Supporters again using the link below." },
      { type: "button", label: "Open your responses", href: "{{private_link}}" },
      { type: "paragraph", text: "This link works for {{link_expiry_days}} days. Please keep it private. If you didn’t request it, you can ignore this email." },
    ],
    footer,
  },

  rights_link: {
    label: "Submitter request link", audience: "submitter", automatic: true,
    description: "Sent when someone starts a request to see, correct, or delete what SPILL holds about them. Goes only to the address they submitted from, and only when it matches a SPILL. Names no SPILL.",
    variables: ["private_link", "link_expiry_hours"],
    required: ["private_link"], requiredBlocks: [],
    subject: "Your Badger SPILL request link",
    preheader: "A link to start your request, valid for a short time.",
    blocks: [
      { type: "heading", text: "Start your request" },
      { type: "paragraph", text: "You asked for a link to request what Badger SPILL holds about you. Open the link below to write your request." },
      { type: "button", label: "Start your request", href: "{{private_link}}" },
      { type: "paragraph", text: "This link works for {{link_expiry_hours}} hours and can be used once. Please keep it private. If you didn’t ask for it, you can ignore this email." },
    ],
    footer,
  },

  /* The rights automation's notices (rights-jobs.mjs): the three standard notices, the
   * customised notice's fixed frame, and the correction's address-proof link. All go to
   * the rights recipient kind — the sealed address on the request, opened only at send.
   * No notice ever carries case content. */
  rights_notice_deleted: {
    label: "Records request: deletion complete", audience: "submitter", automatic: true,
    description: "Sent when a deletion request has been carried out and verified. States what was deleted, the two non-identifying things kept and why, and the honest limits. Names no SPILL.",
    variables: ["case_count"],
    required: [], requiredBlocks: [],
    subject: "Your Badger SPILL records request is complete",
    preheader: "Your deletion request has been carried out.",
    blocks: [
      { type: "heading", text: "Your records request is complete" },
      { type: "paragraph", text: "You asked us to delete what Badger SPILL holds about you. That is done. We deleted {{case_count}} SPILL(s) sent from your email address, and the records about them. We keep two things: a record that a deletion was carried out, and a one-way scrambled code of your address that only stops it being added back from an old list. It cannot be read or turned back into your address, and it does not stop you sending a new SPILL." },
      { type: "paragraph", text: "Emails already sent to you stay in your mailbox and in ours, and copies held in backups and workbook history are not edited — they are removed as those are replaced on their normal cycle." },
    ],
    footer,
  },

  rights_notice_access_ready: {
    label: "Records request: your copy is ready", audience: "submitter", automatic: true,
    description: "The access delivery itself: carries the one-time link to the download page, where the copy is generated inside the person's session. The copy is never attached to an email and never stored assembled.",
    variables: ["private_link", "link_expiry_days"],
    required: ["private_link"], requiredBlocks: [],
    subject: "Your Badger SPILL records are ready",
    preheader: "A one-time link to download your records.",
    blocks: [
      { type: "heading", text: "Your records are ready" },
      { type: "paragraph", text: "You asked for a copy of what Badger SPILL holds about you. Your copy is ready. Open the link below to download it." },
      { type: "button", label: "Download your records", href: "{{private_link}}" },
      { type: "paragraph", text: "The link works once and stops working after {{link_expiry_days}} days. Please keep it private. If you didn’t ask for it, you can ignore this email." },
    ],
    footer,
  },

  rights_notice_correction: {
    label: "Records request: correction recorded", audience: "submitter", automatic: true,
    description: "Sent when a correction has been applied: the person's statement attached beside the original, which is kept unchanged, and the address line for the outcome (rights-jobs.mjs › CORRECTION_LINES).",
    variables: ["case_count", "address_change_line"],
    required: [], requiredBlocks: [],
    subject: "Your Badger SPILL correction is recorded",
    preheader: "Your correction has been attached to your records.",
    blocks: [
      { type: "heading", text: "Your correction is recorded" },
      { type: "paragraph", text: "You asked us to correct what Badger SPILL holds about you. Your correction, in your own words, is now attached to {{case_count}} SPILL(s) and is shown beside the original wording wherever it is read. The original wording is kept unchanged, with your correction beside it. {{address_change_line}}" },
    ],
    footer,
  },

  rights_notice_custom: {
    label: "Records request: a notice in a handler's words", audience: "submitter", automatic: true,
    description: "The customised track's fixed frame: a handler's own words inside it, written on the Leadership rights screen when the standard notice cannot tell the whole story (a held SPILL, a follow-up, a judgement, a failure). Sent only by a person's press; the words are kept only in the sent email itself, never in the request record or the audit log.",
    variables: ["request_kind_line", "handler_words"],
    required: ["handler_words"], requiredBlocks: [],
    subject: "About your Badger SPILL records request",
    preheader: "An update on your records request.",
    blocks: [
      { type: "heading", text: "About your records request" },
      { type: "paragraph", text: "You asked us to {{request_kind_line}} what Badger SPILL holds about you. {{handler_words}}" },
      { type: "paragraph", text: "If you have questions, reply to this email." },
    ],
    footer,
  },

  rights_address_proof: {
    label: "Records request: confirm a new address", audience: "submitter", automatic: true,
    description: "Sent to the NEW address a correction names. Opening the link is the second mailbox's proof; only then do the records move to it. Goes to the new address, never the old one.",
    variables: ["private_link", "link_expiry_days"],
    required: ["private_link"], requiredBlocks: [],
    subject: "Confirm your new email address for your Badger SPILL records",
    preheader: "One link confirms this address is yours.",
    blocks: [
      { type: "heading", text: "Confirm your new address" },
      { type: "paragraph", text: "You asked us to move what Badger SPILL holds about you to this email address. Open the link below to confirm this address is yours. Your records move only when this link is opened." },
      { type: "button", label: "Confirm this address", href: "{{private_link}}" },
      { type: "paragraph", text: "This link works once and stops working after {{link_expiry_days}} days. If you didn’t ask for this, you can ignore this email — nothing will change." },
    ],
    footer,
  },

  leadership_alert: {
    label: "Leadership review alert", audience: "staff", automatic: true,
    description: "Minimal metadata and a protected link. Never includes the SPILL or any identity.",
    variables: ["reference", "spill_id", "flagged_at", "review_link"],
    required: ["spill_id", "review_link"], requiredBlocks: [],
    subject: "A SPILL needs leadership review ({{spill_id}})",
    preheader: "Sign in to review the flagged SPILL.",
    blocks: [
      { type: "heading", text: "Leadership review needed" },
      { type: "paragraph", text: "SPILL {{spill_id}} was flagged for leadership review on {{flagged_at}}." },
      { type: "button", label: "Open leadership review", href: "{{review_link}}" },
      { type: "paragraph", text: "For privacy, the message and any identity information are available only in the portal to authorized reviewers." },
    ],
    footer,
  },

  coordinator_notice: {
    label: "Coordinator notice", audience: "staff", automatic: true,
    description: "Operational notices for coordinators (for example a package that can’t be sent).",
    variables: ["reference", "spill_id", "notice_text", "portal_link"],
    required: ["notice_text"], requiredBlocks: [],
    subject: "Badger SPILL: {{spill_id}} needs attention",
    preheader: "Open the portal to review the notice.",
    blocks: [
      { type: "heading", text: "A SPILL needs your attention" },
      { type: "paragraph", text: "{{notice_text}}" },
      { type: "button", label: "Review in the portal", href: "{{portal_link}}" },
    ],
    footer,
  },
  /* The strike threshold alert (G10; owner ruling, 2 December 2026): sent to the coordinators who can
   * manage offers when a supporter's strikes this year reach the count set in Settings. It names the
   * supporter and the count and links to the supporter's record. Nothing is suspended, paused or
   * restricted by it — any action is a coordinator's own decision on that record. */
  strike_threshold_alert: {
    label: "Strike threshold alert", audience: "staff", automatic: true,
    description: "Sent to coordinators when a supporter reaches the strike count set in Settings (matching.strikes_alert_at). Names the supporter and the count. No suspension or pause is applied; any action is a coordinator's decision on the supporter's record.",
    variables: ["reference", "name", "count", "portal_link"],
    required: ["name", "count", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL: {{name}} has reached {{count}} strikes",
    preheader: "Open the supporter's record to review.",
    blocks: [
      { type: "heading", text: "Strike count reached" },
      { type: "paragraph", text: "{{name}} has {{count}} strikes this year. A strike is recorded when a supporter accepts a SPILL, misses the response deadline and does not notify." },
      { type: "paragraph", text: "Nothing has been suspended or paused. A suspension is made from the supporter's record." },
      { type: "button", label: "Open the Record", href: "{{portal_link}}" },
    ],
    footer,
  },
  /* A Student Supporter's question about a SPILL, and its answer (netlify/lib/domain/questions.mjs; the owner, 19 October
   * 2026). Neither carries the question or the answer: either can quote the SPILL, so both are read in the portal. */
  question_asked: {
    label: "A Student Supporter has a question", audience: "staff", automatic: true,
    description: "Sent when a Student Supporter asks a question from their assignment: to the SPILL’s coordinator, or to every Response Coordinator while nobody is working on it. Carries the SPILL and assignment IDs and a portal link, never the question. Not sent once it has been answered or withdrawn.",
    variables: ["reference", "first_name", "spill_id", "assignment_id", "portal_link"],
    required: ["spill_id", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL: a question about {{spill_id}}",
    preheader: "A Student Supporter is waiting for a coordinator’s answer.",
    blocks: [
      { type: "heading", text: "A Student Supporter has a question" },
      { type: "paragraph", text: "Hi {{first_name}}, the supporter assigned to {{assignment_id}} has asked a question about {{spill_id}}. You can read and answer it on the SPILL in the portal." },
      { type: "button", label: "Read and answer", href: "{{portal_link}}" },
      { type: "paragraph", text: "For privacy, the question is not included in this email." },
    ],
    footer,
  },
  question_answered: {
    label: "Your question was answered", audience: "supporter", automatic: true,
    description: "Sent to the Student Supporter when a coordinator answers the question they asked from their assignment. Carries the assignment ID and a portal link, never the question or the answer. Not sent if the SPILL is flagged or the assignment cancelled first.",
    variables: ["reference", "first_name", "assignment_id", "assignment_link"],
    required: ["assignment_id", "assignment_link"], requiredBlocks: [],
    subject: "Your question was answered: {{assignment_id}}",
    preheader: "Read your coordinator’s answer in the portal.",
    blocks: [
      { type: "heading", text: "Your coordinator has answered" },
      { type: "paragraph", text: "Hi {{first_name}}, a coordinator has answered your question about {{assignment_id}}." },
      { type: "button", label: "Read the answer", href: "{{assignment_link}}" },
      { type: "paragraph", text: "Have another question? Use **Ask a Question** on your assignment. Replies to this email won’t reach the assignment." },
    ],
    footer,
  },
  claim_reminder: {
    label: "What you're working on (morning reminder)", audience: "staff", automatic: true,
    description: "Sent once a morning to anyone working on a SPILL, a leadership review or a task taken on Today when the next step is theirs and nothing has happened on it for 12 hours. Lists SPILLs by reference only.",
    variables: ["reference", "first_name", "claimed_count", "claimed_list", "portal_link"],
    required: ["claimed_list", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL: your pending tasks",
    preheader: "Tasks awaiting your next step: {{claimed_count}}.",
    blocks: [
      { type: "heading", text: "Your morning check-in" },
      { type: "paragraph", text: "Hi {{first_name}}, these items are waiting for your next step:" },
      { type: "paragraph", text: "{{claimed_list}}" },
      { type: "button", label: "Open Today", href: "{{portal_link}}" },
      { type: "paragraph", text: "If you can’t continue, select **Unclaim** or **Assign** on the item so another coordinator can pick it up." },
    ],
    footer,
  },
};

/* ---------- reminders by hand and held mail (netlify/lib/domain/reminders.mjs, held-mail.mjs) ---------- */
Object.assign(RAW_TEMPLATES, {
  requirements_reminder: {
    label: "Reminder — this year’s Student Supporter steps", audience: "supporter", automatic: false,
    description: "Sent by Membership from More › Reminders or a Student Supporter’s page to a returning or onboarding Student Supporter with steps still to do this program year (not someone still applying: their reminders are the applicant ones). At most once a day each; not sent if the steps are done by the time it goes.",
    variables: ["reference", "first_name", "program_year", "missing_list", "portal_link"],
    required: ["missing_list", "portal_link"], requiredBlocks: [],
    subject: "Complete your Student Supporter steps",
    preheader: "Here’s what’s left for {{program_year}}.",
    blocks: [
      { type: "heading", text: "Your remaining steps for this year" },
      { type: "paragraph", text: "Hi {{first_name}}, here’s what you still need to complete to be a Student Supporter for {{program_year}}:" },
      { type: "paragraph", text: "{{missing_list}}" },
      { type: "button", label: "View your remaining steps", href: "{{portal_link}}" },
      { type: "paragraph", text: "Once you’ve completed these steps, a coordinator will send your practice SPILL or activate your membership, as appropriate." },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  held_mail_reminder: {
    label: "Held mail waiting (morning reminder)", audience: "staff", automatic: true,
    description: "Sent once a morning to whoever held emails in the mail queue, and to Membership Coordinators, while held emails wait to be released. Counts them by kind; never names anyone.",
    variables: ["reference", "first_name", "held_count", "held_list", "portal_link"],
    required: ["held_count", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL: held mail needs review",
    preheader: "Emails awaiting review: {{held_count}}.",
    blocks: [
      { type: "heading", text: "Held mail is waiting for review" },
      { type: "paragraph", text: "Hi {{first_name}}, these emails are on hold until a coordinator reviews them:" },
      { type: "paragraph", text: "{{held_list}}" },
      { type: "button", label: "Open Held Mail", href: "{{portal_link}}" },
      { type: "paragraph", text: "Review each email. Select **Release** to send it or **Discard** if it shouldn’t be sent." },
    ],
    footer,
  },
});

/* ---------- alerts (netlify/lib/domain/alerts.mjs) ---------- */
Object.assign(RAW_TEMPLATES, {
  ops_alert: {
    label: "Alert — the SPILL form is failing or quiet", audience: "staff", automatic: true,
    description: "Sent to the Technical Coordinator, each SPILL Admin and the Response Coordinators when the SPILL form refuses SPILLs for a reason on our side, or no SPILL has arrived for some days while it is open. Once a day while it lasts; not sent if it has cleared by then. Its words come from Content › portal.alert.*, the same as the red line in the portal.",
    variables: ["reference", "first_name", "alert_title", "alert_text", "alert_detail", "portal_link"],
    required: ["alert_text", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL alert: {{alert_title}}",
    preheader: "Review the current issue in the portal.",
    blocks: [
      { type: "heading", text: "{{alert_title}}" },
      { type: "paragraph", text: "Hi {{first_name}}, {{alert_text}}" },
      { type: "paragraph", text: "{{alert_detail}}" },
      { type: "button", label: "Review alert in the portal", href: "{{portal_link}}" },
      { type: "paragraph", text: "This reminder is sent daily while the issue persists. The same alert appears at the top of the portal." },
    ],
    footer,
  },
  delivery_alert: {
    label: "Alert — a final email could not be delivered", audience: "staff", automatic: true,
    description: "Sent to the Technical Coordinator, each SPILL Admin and the master admin when a coordinator presses Email Operations on a SPILL whose final email could not be delivered. At most once a day per person for the same failed email, and not sent if the SPILL has moved on by then.",
    variables: ["reference", "first_name", "spill_id", "failure", "reported_by", "portal_link"],
    required: ["spill_id", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL alert: the final email for {{spill_id}} could not be delivered",
    preheader: "A coordinator asked Operations to look at a failed delivery.",
    blocks: [
      { type: "heading", text: "A final email could not be delivered" },
      { type: "paragraph", text: "Hi {{first_name}}, the final email for {{spill_id}} could not be delivered: {{failure}}" },
      { type: "paragraph", text: "{{reported_by}} asked Operations to look." },
      { type: "button", label: "Open the SPILL", href: "{{portal_link}}" },
    ],
    footer,
  },
  error_digest: {
    label: "Server errors (morning summary)", audience: "staff", automatic: true,
    description: "Sent once a morning to the Technical Coordinator, each SPILL Admin and the master admin when a server error (the E9xx kind, the ones that show \"Something went wrong\") has happened since the last summary; not sent on a quiet day, and errors that arrive after it has gone wait for the next day's. Each line is one kind of error with its count, its first and last seen times, and the most recent references. A line holds no person, no case and nothing anyone typed.",
    variables: ["reference", "first_name", "error_count", "error_lines", "portal_link"],
    required: ["error_lines", "portal_link"], requiredBlocks: [],
    subject: "Badger SPILL: server errors — {{error_count}} since the last summary",
    preheader: "The server errors on Badger SPILL since the last summary.",
    blocks: [
      { type: "heading", text: "Server errors since the last summary" },
      { type: "paragraph", text: "Hi {{first_name}}, these server errors happened on Badger SPILL since the last summary — {{error_count}} in all. Each line is one kind of error; the references at the end of a line find the exact requests in the logs." },
      { type: "paragraph", text: "{{error_lines}}" },
      { type: "button", label: "Open Operations", href: "{{portal_link}}" },
      { type: "paragraph", text: "This summary is sent once a day, and only on a day when a server error has happened." },
    ],
    footer,
  },
});

/* ---------- Student Supporter applications (netlify/lib/domain/applicants.mjs) ---------- */
const sessionBlock = { type: "callout", tone: "info", text: "**{{session_name}}**\n{{session_when}}\n{{session_where}}" };
Object.assign(RAW_TEMPLATES, {
  application_received: {
    label: "Application received (waiting for review)", audience: "applicant", automatic: true,
    description: "Sent when someone applies while applications are reviewed by Membership first (Settings › applications.review = manual).",
    variables: ["reference", "first_name", "session_name", "session_when", "session_where", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "We received your Badger SPILL application",
    preheader: "We’ll be in touch about the training session you selected.",
    blocks: [
      { type: "heading", text: "Thanks for applying, {{first_name}}!" },
      { type: "paragraph", text: "We’ve received your Student Supporter application. A Membership Coordinator will review it and email you about your selected training session:" },
      sessionBlock,
      { type: "paragraph", text: "You can track your application or choose a different session on your onboarding page." },
      { type: "button", label: "View your application", href: "{{join_link}}" },
      { type: "paragraph", text: linkNote },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  application_account_exists: {
    label: "Applied with an address that already has an account", audience: "applicant", automatic: true,
    description: "Sent instead of taking an application whose address already belongs to someone with Badger SPILL access (a Student Supporter or a coordinator). The apply page says the same as always, so nobody learns who has an account; at most one a day per person.",
    variables: ["first_name", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "You already have a Badger SPILL account",
    preheader: "Sign in to see your next steps. No new application is needed.",
    blocks: [
      { type: "heading", text: "You already have a Badger SPILL account" },
      { type: "paragraph", text: "Hi {{first_name}}, we received an application using this email address. It’s already connected to your Badger SPILL account, so we didn’t create a new application." },
      { type: "paragraph", text: "Sign in with your existing Badger Supports Connect account to see your next steps for this year." },
      { type: "button", label: "Sign in to Badger SPILL", href: "{{portal_link}}" },
      { type: "paragraph", text: "If you didn’t apply, you can ignore this email. Questions? Reply here or email [hello@badgersupports.org](mailto:hello@badgersupports.org)." },
    ],
    footer,
  },
  platform_signin: {
    label: "Platform admin sign-in link", audience: "staff", automatic: true,
    description: "Sent when a named platform admin asks for a sign-in link. The link signs one named person in once, for platform-admin read access: everything visible, nothing changeable.",
    variables: ["name", "signin_link", "link_minutes"],
    required: ["signin_link"], requiredBlocks: [],
    subject: "Your SPILL platform admin sign-in link",
    preheader: "Valid for one use within {{link_minutes}} minutes.",
    blocks: [
      { type: "heading", text: "Sign in as a platform admin" },
      { type: "paragraph", text: "Hi {{name}}, use this link to sign in as a platform admin with read-only access to this campus SPILL." },
      { type: "button", label: "Sign in", href: "{{signin_link}}" },
      { type: "paragraph", text: "This link works once within {{link_minutes}} minutes. Please keep it private. If you didn’t request it, you can ignore this email." },
    ],
    footer,
  },
  setup_test: {
    label: "Setup wizard test email", audience: "staff", automatic: true,
    description: "Sent by the first-run setup wizard (Phase 3, W2) when a campus admin tests mail: one test message through the ordinary queue, to their own address or a designated test recipient. Its outbound row is the mail step's evidence.",
    variables: ["reference"],
    required: [], requiredBlocks: [],
    subject: "SPILL setup: test email",
    preheader: "Your test message was delivered.",
    blocks: [
      { type: "heading", text: "Your test email arrived" },
      { type: "paragraph", text: "This is a test from the SPILL setup wizard. Receiving it confirms that this mailbox can send email. You can mark the Mail step complete in the wizard." },
      { type: "paragraph", text: "No SPILL was sent. This message was sent only to the designated test recipient and is marked as a test in the mail queue." },
    ],
    footer,
  },
  application_invited: {
    label: "Invited to training", audience: "applicant", automatic: true,
    description: "Sent when an application is accepted for training: at once, or when Membership invites someone who was waiting for review.",
    variables: ["reference", "first_name", "session_name", "session_when", "session_where", "join_link", "link_expiry_days"],
    required: ["session_when", "join_link"], requiredBlocks: [],
    subject: "You’re invited to Student Supporter Training",
    preheader: "{{session_when}} · {{session_where}}",
    blocks: [
      { type: "heading", text: "See you at training, {{first_name}}!" },
      { type: "paragraph", text: "Thank you for your interest in supporting fellow Badgers. You’re invited to attend the following in-person Student Supporter Training:" },
      sessionBlock,
      { type: "paragraph", text: "Training is required. If you can’t make it, choose another session on your onboarding page. Your onboarding forms will open after you attend." },
      { type: "button", label: "View your training details", href: "{{join_link}}" },
      { type: "paragraph", text: linkNote },
      { type: "paragraph", text: "Questions? [hiring@badgersupports.org](mailto:hiring@badgersupports.org). Accessibility requests? [hello@badgersupports.org](mailto:hello@badgersupports.org)." },
    ],
    footer,
  },
  application_no_session: {
    label: "Application received (no training session open yet)", audience: "applicant", automatic: true,
    description: "Sent when someone applies while no Student Supporter Training session is open, so they couldn't choose one: at once in auto review, or in manual review when Membership invites them and sessions still aren't open. Training stays required, and the “Training sessions are open” email follows when a session opens.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "We received your Badger SPILL application",
    preheader: "No training sessions are open right now. We’ll email you when one opens.",
    blocks: [
      { type: "heading", text: "Thanks for applying, {{first_name}}!" },
      { type: "paragraph", text: "We received your application to be a Badger SPILL Student Supporter. No Student Supporter Training sessions are open right now, so you couldn’t choose one. That’s OK: your application is complete without one." },
      { type: "paragraph", text: "Attending training is still required before you can become a Student Supporter. We’ll email you when a session opens so you can choose one. Until then, your onboarding page shows where your application is." },
      { type: "button", label: "Open your onboarding page", href: "{{join_link}}" },
      { type: "paragraph", text: linkNote },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  training_available: {
    label: "Training sessions are open — choose a session", audience: "applicant", automatic: true,
    description: "Sent when a Student Supporter Training session is open and an applicant who applied without one still hasn't chosen: once per applicant for each session that leads the open list. Stands down if they choose a session, withdraw or are declined before it goes out.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Student Supporter Training sessions are open",
    preheader: "Choose your session. It only takes a minute.",
    blocks: [
      { type: "heading", text: "Training is open, {{first_name}}" },
      { type: "paragraph", text: "Student Supporter Training sessions are now open. Choose the one you can attend on your onboarding page and we’ll save you a spot." },
      { type: "paragraph", text: "Attending training is required before you can become a Student Supporter." },
      { type: "button", label: "Choose a session", href: "{{join_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  training_changed: {
    label: "Training session changed", audience: "applicant", automatic: true,
    description: "Sent when an applicant (or Membership) moves them to another training session.",
    variables: ["reference", "first_name", "session_name", "session_when", "session_where", "join_link", "link_expiry_days"],
    required: ["session_when", "join_link"], requiredBlocks: [],
    subject: "Your training session has changed",
    preheader: "{{session_when}} · {{session_where}}",
    blocks: [
      { type: "heading", text: "Your updated training details" },
      { type: "paragraph", text: "Hi {{first_name}}, here are your updated Student Supporter Training details:" },
      sessionBlock,
      { type: "button", label: "View your training details", href: "{{join_link}}" },
      { type: "paragraph", text: "If you didn’t make this change, you can choose another session on your onboarding page or email [hiring@badgersupports.org](mailto:hiring@badgersupports.org)." },
    ],
    footer,
  },
  training_reminder: {
    label: "Reminder — training session", audience: "applicant", automatic: true,
    description: "Sent before the applicant’s training session (Settings › applications.reminder_hours). Not sent if the session changed or they withdrew.",
    variables: ["reference", "first_name", "session_name", "session_when", "session_where", "join_link", "link_expiry_days"],
    required: ["session_when"], requiredBlocks: [],
    subject: "Reminder: Student Supporter Training {{session_when}}",
    preheader: "Location: {{session_where}}",
    blocks: [
      { type: "heading", text: "Your training is coming up" },
      { type: "paragraph", text: "Hi {{first_name}}, we look forward to seeing you at Student Supporter Training:" },
      sessionBlock,
      { type: "paragraph", text: "Can’t make it? Please choose another session so we can offer your spot to someone else." },
      { type: "button", label: "View or change your session", href: "{{join_link}}" },
    ],
    footer,
  },
  training_missed: {
    label: "Missed training — choose another session", audience: "applicant", automatic: true,
    description: "Sent when Membership marks an applicant as not at their session, then again every few days while they haven’t chosen another (Settings › applications.nudge_days and nudge_max). Stops once they choose one.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "We missed you at training",
    preheader: "You can still choose another training session.",
    blocks: [
      { type: "heading", text: "We missed you at training, {{first_name}}" },
      { type: "paragraph", text: "If you’re still interested in becoming a Student Supporter, you’re welcome to choose another available training session on your onboarding page." },
      { type: "button", label: "Choose another session", href: "{{join_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  application_declined: {
    label: "Application not moved forward", audience: "applicant", automatic: false,
    description: "Sent only when Membership declines an application and chooses to email the applicant.",
    variables: ["reference", "first_name"],
    required: [], requiredBlocks: [],
    subject: "Your Badger SPILL application",
    preheader: "An update on your Student Supporter application.",
    blocks: [
      { type: "heading", text: "Thank you for your interest" },
      { type: "paragraph", text: "Hi {{first_name}}, thank you for applying to be a Badger SPILL Student Supporter." },
      { type: "paragraph", text: "We aren’t able to move forward with your application this time. You’re welcome to apply again in a future semester or explore other ways to get involved with [Badger Supports](https://badgersupports.org)." },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  forms_open: {
    label: "Onboarding forms are open", audience: "applicant", automatic: true,
    description: "Sent when Membership records that the applicant attended training.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Your Student Supporter onboarding forms are ready",
    preheader: "Complete your forms to receive a Practice SPILL.",
    blocks: [
      { type: "heading", text: "Thanks for coming to training, {{first_name}}!" },
      { type: "paragraph", text: "Your onboarding forms are ready. They cover your topic comfort, resource knowledge, Recognize, Respond, Refer completion and volunteer agreement." },
      { type: "button", label: "Complete your onboarding forms", href: "{{join_link}}" },
      { type: "paragraph", text: "Once your forms are complete, a coordinator will send you a Practice SPILL." },
      { type: "paragraph", text: linkNote },
    ],
    footer,
  },
  forms_reminder: {
    label: "Reminder — onboarding forms", audience: "applicant", automatic: true,
    description: "Sent every few days after training while forms are still missing (Settings › applications.nudge_days and nudge_max). Not sent once they’re all in.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Reminder: complete your onboarding forms",
    preheader: "Your Practice SPILL is the next step.",
    blocks: [
      { type: "heading", text: "Your onboarding forms are waiting" },
      { type: "paragraph", text: "Hi {{first_name}}, you still have onboarding forms to complete. Once they’re in, a coordinator will send you a Practice SPILL." },
      { type: "button", label: "Finish your onboarding forms", href: "{{join_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  connect_setup: {
    label: "Connect account made — choose a password", audience: "applicant", automatic: true,
    description: "Sent when Connect makes the applicant’s Badger Supports Connect account, once their onboarding forms are in (Settings › applications.connect_accounts). On their onboarding page, “Set up my account” opens a one-time page to choose a password.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days", "portal_link"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Your Badger Supports Connect account is ready",
    preheader: "Set up your password to access the Student Supporter portal.",
    blocks: [
      { type: "heading", text: "Your Connect account is ready, {{first_name}}!" },
      { type: "paragraph", text: "Your onboarding forms are in. We’ve created your Badger Supports Connect account so you can sign in to the Student Supporter portal and receive your Practice SPILL." },
      { type: "button", label: "Set up my account", href: "{{join_link}}" },
      { type: "paragraph", text: "On your onboarding page, select **Set up my account** to choose a password. " + linkNote },
    ],
    footer,
  },
  connect_existing: {
    label: "Connect account found — sign in", audience: "applicant", automatic: true,
    description: "Sent instead of “Connect account made” when the applicant’s address already has a Badger Supports Connect account: it is linked to Badger SPILL and they sign in with the password they already have.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "You’re all set on Badger Supports Connect",
    preheader: "Use your existing Connect account to sign in.",
    blocks: [
      { type: "heading", text: "You’re ready to sign in, {{first_name}}" },
      { type: "paragraph", text: "Your onboarding forms are in, and we’ve linked your existing Badger Supports Connect account to SPILL. Sign in to the Student Supporter portal to receive your Practice SPILL." },
      { type: "button", label: "Sign in to the portal", href: "{{portal_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  connect_reminder: {
    label: "Reminder — set up your Connect account", audience: "applicant", automatic: true,
    description: "Sent every few days after the Connect account is made while the applicant hasn’t signed in to the Student Supporter portal (Settings › applications.nudge_days and nudge_max). Stops once they have.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days", "portal_link"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Reminder: set up your Student Supporter access",
    preheader: "Sign in to get ready for your Practice SPILL.",
    blocks: [
      { type: "heading", text: "Your Connect account is waiting" },
      { type: "paragraph", text: "Hi {{first_name}}, sign in to the Student Supporter portal with your Badger Supports Connect account to receive your Practice SPILL. If you haven’t chosen a password yet, you can set one on your onboarding page." },
      { type: "button", label: "Open your onboarding page", href: "{{join_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  applicant_link: {
    label: "New onboarding link", audience: "applicant", automatic: true,
    description: "Sent when an applicant asks for a new link, applies again with the same address, or Membership resends it. Goes only to the address they applied with.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Your Badger SPILL onboarding link",
    preheader: "View your training details, forms and next steps.",
    blocks: [
      { type: "heading", text: "Here’s your onboarding link" },
      { type: "paragraph", text: "Hi {{first_name}}, use this new link to return to your Badger SPILL onboarding page." },
      { type: "button", label: "Open your onboarding page", href: "{{join_link}}" },
      { type: "paragraph", text: "This personal link works for {{link_expiry_days}} days. If you didn’t request it, you can ignore this email." },
    ],
    footer,
  },
  application_transition: {
    label: "Applications have moved (imported applicants)", audience: "applicant", automatic: false,
    description: "Sent by hand from Applicants › Imported Applications, once to each person whose Google Form application was imported, to say SPILL now runs its own onboarding.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Your Badger SPILL application has a new home",
    preheader: "View your next steps on your new onboarding page.",
    blocks: [
      { type: "heading", text: "Your application has a new home" },
      { type: "paragraph", text: "Hi {{first_name}}, thank you for applying to be a Student Supporter! We’ve moved your Google Form application to Badger SPILL’s website. You don’t need to apply again." },
      { type: "paragraph", text: "Use your onboarding page to choose a training session, track your application and complete your forms when they open." },
      { type: "button", label: "Open your onboarding page", href: "{{join_link}}" },
      { type: "paragraph", text: linkNote },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  application_reminder: {
    label: "Reminder — your next step (choose a session)", audience: "applicant", automatic: false,
    description: "Sent by hand from Applicants › Imported Applications to imported applicants who are still on their way, and from More › Reminders or an applicant’s page to anyone who hasn’t chosen a training session: at most once a day each.",
    variables: ["reference", "first_name", "join_link", "link_expiry_days"],
    required: ["join_link"], requiredBlocks: [],
    subject: "Reminder: your Student Supporter application",
    preheader: "Choose a training session or check your next step.",
    blocks: [
      { type: "heading", text: "Ready for your next step?" },
      { type: "paragraph", text: "Hi {{first_name}}, if you haven’t chosen a Student Supporter Training session yet, you can do so on your onboarding page. You can also check what’s next there." },
      { type: "button", label: "Open your onboarding page", href: "{{join_link}}" },
      { type: "paragraph", text: linkNote },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  // The supporters' sibling of application_transition (the owner, 24 October 2026: "a transition email for all active
  // student supporters too").
  supporter_transition: {
    label: "Badger SPILL has moved (active Student Supporters)", audience: "supporter", automatic: false,
    description: "Sent by hand from Membership › Active Supporters, once to each Student Supporter active this program year, to say Badger SPILL now runs on its own website and how to sign in.",
    variables: ["reference", "first_name", "program_year", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "Badger SPILL has a new home",
    preheader: "Use your existing Connect account to sign in.",
    blocks: [
      { type: "heading", text: "Welcome to SPILL’s new home" },
      { type: "paragraph", text: "Hi {{first_name}}, thank you for supporting fellow students this year. Badger SPILL now has its own website and Student Supporter portal. You’re already set up for {{program_year}} — no need to apply again." },
      { type: "paragraph", text: "Sign in with your Badger Supports Connect account. Offers still arrive by email; you can accept them, write responses and manage your availability in the portal." },
      { type: "button", label: "Open the Student Supporter portal", href: "{{portal_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },
  // The portal-changes announcement (the owner, 23 November 2026: "an option to send an email to all of the
  // student supporters that a transition has happened to the portal, a one time thing, not bound to the
  // applications"). The wording below is the proposed draft: it is a template like any other, so an admin
  // edits it in the editor before sending. Sent by hand from Membership › Active Supporters, once to each
  // Student Supporter active this program year (membership.mjs › emailPortalUpdate).
  portal_update: {
    label: "Portal changes (active Student Supporters)", audience: "supporter", automatic: false,
    description: "Sent by hand from Membership › Active Supporters, once to each Student Supporter active this program year, to say the portal has changed: Leadership Opportunities in Your Account, shorter wording across the portal, and times shown as Central time.",
    variables: ["reference", "first_name", "program_year", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "What’s new in the SPILL portal",
    preheader: "Leadership opportunities, clearer wording and Central time.",
    blocks: [
      { type: "heading", text: "A few updates to your portal" },
      { type: "paragraph", text: "Hi {{first_name}}, here’s what’s new in Badger SPILL:" },
      { type: "paragraph", text: "**Leadership opportunities:** In Your Account, Student Supporters can record interest in SPILL Coordinator roles, and Coordinators can apply for Associate Director of SPILL." },
      { type: "paragraph", text: "**Clearer wording:** Instructions are shorter and easier to scan." },
      { type: "paragraph", text: "**Central time:** All times in the portal and SPILL emails are shown in Central time." },
      { type: "button", label: "Open the Student Supporter portal", href: "{{portal_link}}" },
      { type: "paragraph", text: hiring },
    ],
    footer,
  },

  applications_digest: {
    label: "New applications (morning summary)", audience: "staff", automatic: true,
    description: "Sent to Membership Coordinators once a morning when applications arrived since the day before (Settings › applications.digest).",
    variables: ["reference", "new_count", "waiting_count", "applicants_link"],
    required: ["new_count", "applicants_link"], requiredBlocks: [],
    subject: "Badger SPILL: new applications — {{new_count}}",
    preheader: "Awaiting a decision: {{waiting_count}}.",
    blocks: [
      { type: "heading", text: "Your morning applications summary" },
      { type: "paragraph", text: "**New since yesterday morning:** {{new_count}} · **Awaiting a decision:** {{waiting_count}}." },
      { type: "button", label: "Review applicants", href: "{{applicants_link}}" },
    ],
    footer,
  },
  advancement_appointed: {
    label: "Leadership appointment confirmed", audience: "staff", automatic: true,
    description: "Sent to a SPILL leader when their appointment to a Coordinator or Associate Director role is confirmed in SPILL (Leadership Applications).",
    variables: ["reference", "first_name", "position_title", "effective_date", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "Appointment confirmed: {{position_title}}",
    preheader: "Effective {{effective_date}}, subject to onboarding and role confirmation.",
    blocks: [
      { type: "heading", text: "Congratulations on your appointment, {{first_name}}!" },
      { type: "paragraph", text: "You’ve been appointed {{position_title}}, effective **{{effective_date}}**. Your role begins once onboarding is complete and your role is confirmed in SPILL. Check your progress in Your Account under Leadership Opportunities." },
      { type: "button", label: "View your next steps", href: "{{portal_link}}" },
    ],
    footer,
  },
  advancement_activated: {
    label: "Leadership role activated", audience: "staff", automatic: true,
    description: "Sent to a SPILL leader when their appointed role has landed from Connect and been confirmed in SPILL, and the appointment takes effect (Leadership Applications).",
    variables: ["reference", "first_name", "position_title", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "Your SPILL role is active: {{position_title}}",
    preheader: "Your appointment is now in effect.",
    blocks: [
      { type: "heading", text: "Welcome to your new role, {{first_name}}!" },
      { type: "paragraph", text: "Your appointment as {{position_title}} is now in effect. Thank you for stepping into a leadership role with Badger SPILL." },
      { type: "button", label: "Open the portal", href: "{{portal_link}}" },
    ],
    footer,
  },
  advancement_open: {
    label: "Leadership applications open", audience: "staff", automatic: true,
    description: "Sent to a SPILL member who recorded interest in a leadership position when its applications open (Leadership Applications).",
    variables: ["reference", "first_name", "position_title", "portal_link"],
    required: ["portal_link"], requiredBlocks: [],
    subject: "Applications are open: {{position_title}}",
    preheader: "Apply for the leadership opportunity you expressed interest in.",
    blocks: [
      { type: "heading", text: "Leadership applications are open" },
      { type: "paragraph", text: "Hi {{first_name}}, you expressed interest in {{position_title}}. Applications are now open! You can apply in Your Account under Leadership Opportunities." },
      { type: "button", label: "Start your application", href: "{{portal_link}}" },
    ],
    footer,
  },
});

Object.assign(RAW_TEMPLATES, {
  "recruitment_intro": {
    "label": "Recruitment introduction",
    "audience": "applicant",
    "automatic": true,
    "description": "One introduction after explicit recruitment signup.",
    "variables": [
      "reference",
      "first_name",
      "site_link",
      "training_link",
      "unsubscribe_link"
    ],
    "required": [
      "unsubscribe_link",
      "training_link"
    ],
    "requiredBlocks": [],
    "subject": "Welcome to Badger SPILL",
    "preheader": "Learn how to support fellow UW–Madison students.",
    "blocks": [
      {
        "type": "heading",
        "text": "Thanks for your interest in Badger SPILL!"
      },
      {
        "type": "paragraph",
        "text": "Badger SPILL is a Badger Supports program offering written peer support by students, for students. We’ll let you know when new Student Supporter Training sessions are announced."
      },
      {
        "type": "button",
        "label": "Explore Student Supporter Training",
        "href": "{{training_link}}"
      },
      {
        "type": "button",
        "label": "Unsubscribe",
        "href": "{{unsubscribe_link}}"
      }
    ],
    "footer": recruitmentFooter
  },
  "recruitment_preferences": {
    "label": "Recruitment contact preferences",
    "audience": "applicant",
    "automatic": true,
    "description": "One introduction confirming explicitly selected recruitment contact preferences.",
    "variables": [
      "reference",
      "first_name",
      "site_link",
      "training_link",
      "unsubscribe_link"
    ],
    "required": [
      "unsubscribe_link",
      "training_link"
    ],
    "requiredBlocks": [],
    "subject": "Your Badger SPILL email preferences",
    "preheader": "You’re signed up for the updates you selected.",
    "blocks": [
      {
        "type": "heading",
        "text": "Thanks for staying connected"
      },
      {
        "type": "paragraph",
        "text": "We’ve saved your email preferences for Badger SPILL, a Badger Supports program offering written peer support from fellow students."
      },
      {
        "type": "button",
        "label": "Explore Student Supporter Training",
        "href": "{{training_link}}"
      },
      {
        "type": "button",
        "label": "Unsubscribe",
        "href": "{{unsubscribe_link}}"
      }
    ],
    "footer": recruitmentFooter
  },
  "recruitment_training": {
    "label": "Recruitment training announcement",
    "audience": "applicant",
    "automatic": true,
    "description": "One announcement per new training and active subscriber.",
    "variables": [
      "reference",
      "first_name",
      "site_link",
      "training_link",
      "unsubscribe_link",
      "session_name",
      "session_when",
      "session_where"
    ],
    "required": [
      "unsubscribe_link",
      "training_link",
      "session_name",
      "session_when"
    ],
    "requiredBlocks": [],
    "subject": "Student Supporter Training: {{session_name}}",
    "preheader": "{{session_when}} · {{session_where}}",
    "blocks": [
      {
        "type": "heading",
        "text": "Join us for Student Supporter Training"
      },
      {
        "type": "paragraph",
        "text": "{{session_name}}\n\n{{session_when}}\n\n{{session_where}}"
      },
      {
        "type": "button",
        "label": "View training and registration",
        "href": "{{training_link}}"
      },
      {
        "type": "button",
        "label": "Unsubscribe",
        "href": "{{unsubscribe_link}}"
      }
    ],
    "footer": recruitmentFooter
  },
  "recruitment_summary": {
    "label": "Recruitment training summary",
    "audience": "applicant",
    "automatic": true,
    "description": "A current training summary at the team-selected cadence, for subscribers who chose summaries.",
    "variables": [
      "reference",
      "first_name",
      "site_link",
      "training_link",
      "unsubscribe_link",
      "notice_text"
    ],
    "required": [
      "unsubscribe_link",
      "training_link",
      "notice_text"
    ],
    "requiredBlocks": [],
    "subject": "Upcoming Student Supporter Training",
    "preheader": "Find a training session that works for you.",
    "blocks": [
      {
        "type": "heading",
        "text": "Find your next training session"
      },
      {
        "type": "paragraph",
        "text": "{{notice_text}}"
      },
      {
        "type": "button",
        "label": "View training and registration",
        "href": "{{training_link}}"
      },
      {
        "type": "button",
        "label": "Unsubscribe",
        "href": "{{unsubscribe_link}}"
      }
    ],
    "footer": recruitmentFooter
  },
  "recruitment_custom": {
    "label": "Custom recruitment message",
    "audience": "applicant",
    "automatic": false,
    "description": "A director previews and approves a custom mailing-list message.",
    "variables": [
      "reference",
      "first_name",
      "site_link",
      "training_link",
      "unsubscribe_link",
      "notice_text",
      "recruitment_subject"
    ],
    "required": [
      "unsubscribe_link",
      "notice_text"
    ],
    "requiredBlocks": [],
    "subject": "{{recruitment_subject}}",
    "preheader": "News from the Badger SPILL team.",
    "blocks": [
      {
        "type": "heading",
        "text": "An update from Badger SPILL"
      },
      {
        "type": "paragraph",
        "text": "{{notice_text}}"
      },
      {
        "type": "button",
        "label": "Unsubscribe",
        "href": "{{unsubscribe_link}}"
      }
    ],
    "footer": recruitmentFooter
  }
});

/* The campus's own names stand in its template defaults (multi-campus Phase 1, W6): the
 * substitution is the content overlay's (campus-defaults.mjs), and at UW–Madison it changes
 * nothing. The shared pieces above (the crisis line, the footer, the hiring address) are
 * covered because they are built into the templates they appear in. */
export const VARIABLES = subCampusText(RAW_VARIABLES);
export const EMAIL_SHARED = subCampusText(RAW_EMAIL_SHARED);
export const TEMPLATES = subCampusText(RAW_TEMPLATES);

export const TEMPLATE_KEYS = Object.keys(TEMPLATES);
export const DATA_BLOCKS = ["message", "intro", "feedback", "responses", "resources"];
export const BLOCK_TYPES = ["heading", "paragraph", "callout", "button", "divider", "image", ...DATA_BLOCKS];

/* The footer every shipped template carries, exported so an email written from scratch
 * (below) starts with the same one. */
export const DEFAULT_FOOTER = footer;

/* CUSTOM TEMPLATES (the owner, 23 November 2026: "create an email from scratch and send it,
 * and have it be saved as a template"). A custom template is a whole template definition an
 * admin wrote in Mail › Write an Email, stored in the published email content under
 * templates.<key> with `custom: true` — the same store, the same editor, the same publish
 * path as every shipped template; only its definition travels with the content instead of
 * shipping in this file. Its key is `custom_` plus a slug of its name. It may use only the
 * variables a from-scratch send supplies (the recipient's first name and the two general
 * links), and only the ordinary section types: it has no records to draw data sections
 * from. render-email.mjs › customBase shapes a stored definition into a template. */
export const CUSTOM_TEMPLATE_VARS = ["reference", "first_name", "portal_link", "site_link"];
export const CUSTOM_BLOCK_TYPES = ["heading", "paragraph", "callout", "button", "divider", "image"];
export const CUSTOM_TEMPLATE_KEY = /^custom_[a-z0-9]+(?:_[a-z0-9]+)*$/;
export const isCustomTemplateKey = (key) => typeof key === "string" && CUSTOM_TEMPLATE_KEY.test(key) && !TEMPLATES[key];
