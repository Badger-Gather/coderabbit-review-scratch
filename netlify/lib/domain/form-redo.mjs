/* FORM REDO REQUESTS — a coordinator asks a supporter to fill in a matching form again
 * (the owner, 3 December 2026).
 *
 * The two forms matching reads are Coverage & Comfort (topic_form) and Student Supporters'
 * Resource Experience (resource_form). A request is one row per form in form_redo_requests
 * (migration 091): who it was asked of, who asked, and when — never why; reason prompts are
 * banned on this site. While a request stands uncleared:
 *
 *   · matching treats that form as not filed — assignments.mjs › supporterFacts and
 *     readiness.mjs › matchingFormsState both read this table, so the forms gate refuses the
 *     supporter for that form exactly as if no answers were on file;
 *   · the supporter's own My forms shows the form as to-do again (applications.mjs › myforms.list);
 *   · the old answers stay untouched on file, and the Forms pop-up shows them marked as the
 *     previous answers, with the request's who and when beside them.
 *
 * The supporter clears a form's request by filling that form in again in the portal
 * (forms.mjs › submitForm clears the row in the same transaction); matching then counts the
 * new answers. Asking again while a request stands is a no-op — no second row (the partial
 * unique index forbids one) and no second email. One request action sends one email per
 * supporter, naming the form or forms that action newly asked for.
 *
 * Who may ask: the permission that guards the Forms pop-up, case.match — the actions
 * (netlify/actions/coordinator.mjs › coord.formsRedo / coord.formsRedoBulk) hold it; this
 * module is the work underneath. Mail to a fictional person follows the site's rule for
 * audience mail (lib/mail/custom.mjs): it is queued as test mail, never real mail.
 */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { enqueue } from "../mail/queue.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { head } from "../content.mjs";
import { effectiveForm } from "../../../site/shared/forms.mjs";

export const REDO_FORM_KEYS = ["topic_form", "resource_form"];

/* Whether each matching form's information is on file for this person, read the way matching
 * reads it (readiness.mjs › matchingFormsState's stores, without that function's redo overlay):
 * Coverage & Comfort is the topic_comfort rows; Resource Experience is a filed response, the
 * person's own or their applicant record's. */
export async function formsOnFile(db, personId) {
  const coverage = (await db.query(`SELECT 1 FROM topic_comfort WHERE person_id = $1 LIMIT 1`, [personId])).rows.length > 0;
  const resource = (await db.query(
    `SELECT 1 FROM form_responses WHERE form_key = 'resource_form'
       AND (person_id = $1 OR applicant_id IN (SELECT id FROM applicants WHERE person_id = $1)) LIMIT 1`, [personId])).rows.length > 0;
  return { topic_form: coverage, resource_form: resource };
}

/* The requests standing against these people now: person id → [{ formKey, by, byId, at }].
 * `by` is the requester's display name, for the pop-up and the record. */
export async function outstandingRedo(db, personIds) {
  const out = new Map(personIds.map((id) => [id, []]));
  if (!personIds.length) return out;
  const rows = (await db.query(
    `SELECT rr.person_id, rr.form_key, rr.requested_by, rr.requested_at,
            COALESCE(rq.preferred_name, rq.name) AS by_name
       FROM form_redo_requests rr LEFT JOIN people rq ON rq.id = rr.requested_by
      WHERE rr.person_id = ANY($1::uuid[]) AND rr.cleared_at IS NULL
      ORDER BY rr.requested_at`, [personIds])).rows;
  for (const r of rows) out.get(r.person_id).push({ formKey: r.form_key, by: r.by_name || "", byId: r.requested_by, at: r.requested_at });
  return out;
}

/* One person's standing requests, for the Forms pop-up's per-form state. */
export async function redoForForm(db, personId, formKey) {
  const m = await outstandingRedo(db, [personId]);
  return (m.get(personId) || []).find((r) => r.formKey === formKey) || null;
}

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/* Ask each of `personIds` to fill in each of `formKeys` again. Per person and form, exactly
 * one of: requested (a new row, and the form is named in the person's email), outstanding
 * (a request already stands — nothing is written and nothing is sent), or notFiled (the form
 * is not on file, so there is nothing to redo — matching already treats it as missing).
 * Returns { people: [{ personId, requested, outstanding, notFiled, redoState }], emailed };
 * redoState carries each new request's who and when, so the Forms pop-up can mark the form
 * in place — it cannot refetch, because the request itself ends the person's candidacy and
 * coord.personForms is scoped to candidates. */
export async function requestFormsRedo(db, actor, { personIds, formKeys }) {
  const keys = REDO_FORM_KEYS.filter((k) => formKeys.includes(k));
  if (!keys.length) throw new SpillError("request.invalid", "no form named", { status: 400 });
  // The forms' titles as they stand (forms.mjs › formsContent reads the same head); read here
  // rather than imported, so this module and forms.mjs never import each other in a circle.
  const h = await head(db, "forms");
  const titles = Object.fromEntries(keys.map((k) => [k, effectiveForm(k, h.data || {}).title]));
  const origin = await siteOrigin(db);
  const people = [];
  let emailed = 0;
  for (const personId of personIds) {
    const person = (await db.query(`SELECT id, name, preferred_name, email, account_kind, intranet_active, removed_from_spill FROM people WHERE id = $1`, [personId])).rows[0];
    if (!person) throw new SpillError("not_found", "person not found", { status: 404 });
    if (!person.intranet_active || person.removed_from_spill) { people.push({ personId, requested: [], outstanding: [], notFiled: [], redoState: [], standingState: [], skipped: true }); continue; }
    const onFile = await formsOnFile(db, personId);
    const standing = new Map((await outstandingRedo(db, [personId])).get(personId).map((r) => [r.formKey, r]));
    const batchId = crypto.randomUUID();
    const entry = { personId, requested: [], outstanding: [], notFiled: [], redoState: [],
      standingState: [...standing.values()].filter((r) => keys.includes(r.formKey)).map((r) => ({ formKey: r.formKey, by: r.by, at: r.at })) };
    for (const key of keys) {
      if (standing.has(key)) { entry.outstanding.push(key); continue; }
      if (!onFile[key]) { entry.notFiled.push(key); continue; }
      let row;
      try {
        row = (await db.query(
          `INSERT INTO form_redo_requests (person_id, form_key, requested_by, batch_id) VALUES ($1,$2,$3,$4)
           RETURNING requested_at, (SELECT COALESCE(preferred_name, name) FROM people WHERE id = $3) AS by_name`,
          [personId, key, actor.personId, batchId])).rows[0];
      } catch (e) {
        // Two presses raced: the other one stands (the partial unique index held), so this
        // form is outstanding, not requested — the same no-op a sequential repeat gives.
        if (e && e.code === "23505") { entry.outstanding.push(key); continue; }
        throw e;
      }
      entry.requested.push(key);
      entry.redoState.push({ formKey: key, by: row.by_name || "", at: row.requested_at });
    }
    if (entry.requested.length) {
      await audit(db, { actorId: actor.personId, action: "forms.redo_requested", targetType: "person", targetId: personId,
        details: { forms: entry.requested } });
      const names = entry.requested.map((k) => titles[k]);
      await enqueue(db, {
        kind: "forms_redo", recipient: { kind: "person", ref: personId },
        dedupeKey: `forms_redo:${batchId}`,
        vars: {
          first_name: firstName(person.preferred_name || person.name),
          forms_text: names.length === 2 ? `${names[0]} and ${names[1]}` : names[0],
          portal_link: `${origin}/portal/#/myforms`,
        },
        isTest: person.account_kind === "fixture",
        createdBy: actor.personId,
      });
      emailed++;
    }
    people.push(entry);
  }
  return { people, emailed };
}
