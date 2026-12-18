/* The Sheets synchronization outbox. A write that a workbook reports on calls syncTouch() inside
 * the same transaction, so a committed change can never be missed by the reports, and an
 * uncommitted one can never appear in them. The pull compacts to the latest state per record. */

export const TOPICS = ["case_report", "assignment_report", "supporter_report", "practice_report", "membership_report", "inbound_report", "identity",
  // Student Supporter applications and the forms filled in on SPILL (domain/applicants.mjs, domain/forms.mjs).
  "applicant_report", "form_application", "form_topic_form", "form_resource_form", "form_onboarding_form", "form_agreement_form"];

export async function syncTouch(db, topic, recordKey) {
  if (!TOPICS.includes(topic)) throw new Error(`unknown sync topic ${topic}`);
  await db.query(`INSERT INTO sync_outbox (topic, record_key) VALUES ($1, $2)`, [topic, String(recordKey)]);
}
