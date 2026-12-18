/* Fictional sample data for previews and test sends. Nothing here is a real person, message or
 * case; it exists so the editor never needs live case content to show what an email looks like.
 * The addresses in it are the campus's own, from its campus config (multi-campus Phase 1, W6). */

import { CAMPUS } from "./campus.generated.mjs";

export const SAMPLE_VARS = {
  unsubscribe_link: `${CAMPUS.site.origin}/get-involved/#unsubscribe=fictional-preview`,
  training_link: `${CAMPUS.site.origin}/get-involved/`,
  recruitment_subject: "A recruitment update",
  reference: "OM-SAMPLE0001",
  count: "3",
  error_count: "6",
  error_lines: "- E900 · server.error — action ops.health, signed in as staff: 4 times, first seen Tue, Oct 6, 2026 at 9:41 PM CDT, last seen Wed, Oct 7, 2026 at 8:12 AM CDT. References: SAMP-0001.\n- Test — E900 · server.error — action practice.send, signed in as staff: 2 times, first seen Tue, Oct 6, 2026 at 9:41 PM CDT, last seen Tue, Oct 6, 2026 at 9:52 PM CDT. References: SAMP-0002.",
  spill_id: "SPILL-0042",
  assignment_id: "SPILL-0042-2",
  practice_id: "PRAC-0007",
  first_name: "Robin",
  received_local: "Tuesday, October 6, 2026 at 9:41 PM CDT",
  decision_due_local: "Wednesday, October 7, 2026 at 9:41 AM CDT",
  response_window_hours: "24",
  expected_response_hours: "48",
  response_due_local: "Thursday, October 8, 2026 at 10:05 AM CDT",
  response_due_local_short: "Thu, Oct 8, 2026 at 10:05 AM CDT",
  response_deadline_instructions: "Once you accept, you’ll have 24 hours to send your response; your exact due time is confirmed when you accept.",
  new_due_local: "Friday, October 9, 2026 at 5:00 PM CDT",
  reviewer_name: "Jordan (sample coordinator)",
  coordinator_contact: CAMPUS.mail.defaultSenderAddress,
  ssid: "#1042",
  program_year: "2026-27",
  position_title: "SPILL Response Coordinator",
  effective_date: "January 5, 2027",
  sent_date: "October 10, 2026",
  link_expiry_days: "30",
  notice_text: "SPILL-0042 has two approved responses; a third is needed before the final package can be sent.",
  flagged_at: "Wednesday, October 7, 2026 at 8:12 AM CDT",
  assignment_link: `${CAMPUS.site.origin}/portal/#/assignments/sample`,
  practice_link: `${CAMPUS.site.origin}/portal/#/practice/sample`,
  private_link: `${CAMPUS.site.origin}/response/#t=sample-link-not-valid`,
  case_count: "2",
  link_expiry_hours: "24",
  address_change_line: "Your email address on those SPILLs is now the new address you confirmed.",
  request_kind_line: "delete",
  handler_words: "One of your SPILLs is still being worked on, so it is being held safely until it is finished. Everything else has been deleted, and we will write again when the held SPILL is deleted too.",
  feedback_link: `${CAMPUS.site.origin}/response/#t=sample-link-not-valid&s=feedback`,
  portal_link: `${CAMPUS.site.origin}/portal/`,
  back_on_text: "When you're ready to respond to SPILLs again, turn your offers back on under Your Account in the portal.",
  forms_text: "Coverage & Comfort: SPILL Topics and Student Supporters' Resource Experience",
  review_link: `${CAMPUS.site.origin}/portal/#/leadership/sample`,
  site_link: `${CAMPUS.site.origin}/`,
  new_spill_link: `${CAMPUS.site.origin}/`,
  session_name: "Student Supporter Training (sample)",
  session_when: "Wednesday, October 21 · 5:00 PM–6:00 PM",
  session_where: "Student Activity Center, room 4210 (sample)",
  join_link: `${CAMPUS.site.origin}/join/#t=sample-link-not-valid`,
  name: "Pat Platform",
  signin_link: `${CAMPUS.site.origin}/platform/?token=sample-link-not-valid`,
  link_minutes: "30",
  applicants_link: `${CAMPUS.site.origin}/portal/#/applicants`,
  new_count: "3",
  waiting_count: "2",
  claimed_count: "3",
  claimed_list: "- **SPILL-0042**: Choose Student Supporters\n- **SPILL-0045**: Responses to Review: 2\n- 1 task(s) you took on Today",
  missing_list: "- RRR Complete\n- Agreement Signed",
  held_count: "4",
  held_list: "- 3 × Forms Reminder\n- 1 × Training Reminder",
  alert_title: "SPILLs Can’t Be Sent",
  failure: "The mail service refused the message.",
  reported_by: "Jordan Rivera",
  alert_text: "4 SPILLs were refused in the last hour because of a problem on our side (the CAPTCHA check).",
  alert_detail: "Check Operations › Health, and the Cloudflare Turnstile keys in the Netlify settings.",
};

/* The sample links name the campus’s own address. A preview or test send puts them on the address SPILL is on (the testing
 * address while testing mode is on), so a test email's buttons open the site being tested. */
const SAMPLE_ORIGIN = `${CAMPUS.site.origin}`;
export function sampleVarsAt(origin) {
  return Object.fromEntries(Object.entries(SAMPLE_VARS).map(([k, v]) =>
    [k, typeof v === "string" && v.startsWith(`${SAMPLE_ORIGIN}/`) ? origin + v.slice(SAMPLE_ORIGIN.length) : v]));
}

export const SAMPLE_DATA = {
  message: "This is a sample SPILL used only for previews. I’ve been feeling stretched thin between classes and my job, and I don’t know how to tell my roommates I need quieter evenings without it turning into a whole thing.",
  intro: "You have been assigned a Practice SPILL! This is a chance to apply the virtual peer support skills we practiced in training before responding to a SPILL. If your response needs improvement, you will receive specific feedback to implement. Please review the practice SPILL and either accept or decline it by {{decision_due_local}}. {{response_deadline_instructions}} Once your practice response is approved, your remaining onboarding requirements are complete, and Membership approves your activation, you will receive an email confirming you’re a registered Student Supporter!",
  feedback: "Sample feedback: you reflected their feelings well in the first paragraph. Try ending with one concrete, gentle next step rather than three, so it feels manageable.",
  responses: [
    { body: "Sample response one. It sounds like you’re carrying a lot right now — classes, work, and the energy it takes to share a space with people. Wanting quieter evenings isn’t asking for too much.\n\nOne thing that sometimes helps is naming the need before the frustration builds." },
    { body: "Sample response two. Thank you for writing this out. Balancing a job with coursework is genuinely hard, and it makes sense that home would need to feel restful." },
    { body: "Sample response three. You don’t have to have the perfect words for your roommates. Starting with how you’ve been feeling, rather than what they’re doing, can make the conversation easier to begin." },
  ],
  resources: [
    { resourceId: "sample-1", revision: "sample", snapshot: { name: "Sample Campus Wellbeing Center", summary: "Fictional listing used only for previews.", bestFor: "Talking through stress", nextStep: "Book a free drop-in conversation.", url: `${CAMPUS.site.origin}/`, action: { label: "Visit", url: `${CAMPUS.site.origin}/` }, contact: { phone: "608-555-0100", email: "" }, hours: "Weekdays 9–5", cost: { code: "free", note: "Free" } }, note: "" },
    { resourceId: "sample-2", revision: "sample", snapshot: { name: "Sample Housing Mediation Service", summary: "Fictional listing used only for previews.", bestFor: "Roommate conversations", nextStep: "Request a mediation appointment online.", url: `${CAMPUS.site.origin}/`, action: { label: "Request", url: `${CAMPUS.site.origin}/` }, contact: { email: `sample@${CAMPUS.site.origin.replace("https://", "")}` }, hours: "", cost: { code: "free", note: "Free" } }, note: "" },
  ],
};
