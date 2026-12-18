/* CONNECT SYNC — WHAT A FINISHED FORM SENDS TO CONNECT AFTER THE ACCOUNT EXISTS.
 *
 * Account creation (domain/applicants.mjs › processConnect) sends an applicant's own
 * answers once, and Connect writes each only where its field is still blank. Two of
 * Nicholas's rulings of 23 November 2026 widen that:
 *
 *   · A form finished or corrected AFTER the account exists re-sends the answers,
 *     and the person's newer answer replaces the older one in Connect (the
 *     spillProfileUpdate door). The Wiscard answer rides along — the onboarding
 *     form has always collected it; until now it crossed nowhere.
 *   · The Badger Supports Volunteer Agreement, agreed here, is recorded in Connect
 *     as a dated acceptance (the spillAgreementAcceptance door), like every other
 *     agreement. SPILL's portal owns the agreement's words, so the send carries
 *     the forms version agreed under and the SHA-256 of the words as SPILL showed
 *     them — the section headings, texts and the agreement question's label, in
 *     order, from the definition the response was answered on (formAt).
 *
 * Both sends are for a person Connect knows: the SPILL person behind the owner must
 * carry an intranet subject. Before the account exists there is nothing to update —
 * processConnect sends the profile and the agreement when it makes the account, so
 * a filing made earlier is not lost. A campus whose roster is its own (standalone)
 * has no Connect to send to, and an unconfigured intranet is skipped the same way
 * processConnect skips it. A failed send throws to its caller: from submitForm the
 * after-commit wrapper logs it and the answers wait for the next form or the next
 * account run; nothing here keeps its own queue, because Connect's side of both
 * doors is idempotent — the same answers again answer `current`, and the same
 * agreement ref with the same facts answers `existing`.
 */

import crypto from "node:crypto";
import { profileAnswers, latestResponse, formAt } from "./forms.mjs";
import { profileUpdate, agreementAcceptance } from "../intranet.mjs";
import { usesConnect } from "../providers/index.mjs";
import { missingFor } from "../config.mjs";

const ready = () => usesConnect("roster") && !missingFor("intranetSync").length;

/* The SPILL person behind an owner, with their Connect linkage, or null. */
async function personFor(db, owner) {
  if (owner.personId) {
    return (await db.query(`SELECT id, email, intranet_subject FROM people WHERE id = $1`, [owner.personId])).rows[0] || null;
  }
  if (owner.applicantId) {
    const a = (await db.query(`SELECT person_id FROM applicants WHERE id = $1`, [owner.applicantId])).rows[0];
    if (a && a.person_id) {
      return (await db.query(`SELECT id, email, intranet_subject FROM people WHERE id = $1`, [a.person_id])).rows[0] || null;
    }
  }
  return null;
}

/* The pronouns the application holds for this owner, if any: Connect takes them
   beside the profile, as it does at account creation. */
async function pronounsFor(db, owner) {
  if (!owner.applicantId) return "";
  const a = (await db.query(`SELECT pronouns FROM applicants WHERE id = $1`, [owner.applicantId])).rows[0];
  return (a && a.pronouns) || "";
}

/* The person's current profile answers, sent to Connect to replace what it holds.
   Answers nothing when there is nothing new to say: no Connect account yet, no
   profile answers on file. */
export async function syncConnectProfile(db, owner) {
  if (!ready() || owner.isTest) return { skipped: true };
  const person = await personFor(db, owner);
  if (!person || !person.intranet_subject) return { skipped: true };
  const profile = await profileAnswers(db, owner);
  const pronouns = await pronounsFor(db, owner);
  if (!Object.keys(profile).length && !pronouns) return { sent: 0 };
  const out = await profileUpdate([{ ref: `profile:${person.id}`, sub: person.intranet_subject,
    email: person.email, ...(pronouns ? { pronouns } : {}), profile }]);
  return { sent: 1, results: (out && out.results) || [] };
}

/* The SHA-256 of the agreement's words as the definition shows them: each section's
   heading and text and each question's label, in the order they are read. */
export function agreementSha(def) {
  const words = (def.sections || []).map((s) =>
    [s.heading || "", s.text || "", ...(s.questions || []).map((q) => q.label || "")].join("\n")).join("\n\n");
  return crypto.createHash("sha256").update(words).digest("hex");
}

/* The person's Volunteer Agreement, sent to Connect to be recorded as a dated
   acceptance. The latest response is the acceptance: the agreement question is
   required, so a filed response is an agreed one. */
export async function syncConnectAgreement(db, owner) {
  if (!ready() || owner.isTest) return { skipped: true };
  const person = await personFor(db, owner);
  if (!person || !person.intranet_subject) return { skipped: true };
  const r = await latestResponse(db, owner, "agreement_form");
  if (!r) return { sent: 0 };
  const def = await formAt(db, "agreement_form", r.forms_version);
  const out = await agreementAcceptance([{ ref: r.response_ref, sub: person.intranet_subject,
    email: person.email, version: String(r.forms_version), sha256: agreementSha(def),
    acceptedAt: new Date(r.submitted_at).toISOString() }]);
  return { sent: 1, results: (out && out.results) || [] };
}
