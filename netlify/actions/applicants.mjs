/* Portal › Applicants — Membership's view of Student Supporter applications: where each one is,
 * training check-in, answers and uploads, invitations and declines, CSV copies. Reading needs
 * applicants.read; changing anything needs applicants.manage (both Membership Coordinator). */

import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import * as apps from "../lib/domain/applicants.mjs";
import { refuseIfBackup } from "../lib/sessions.mjs";
import { head, effectiveSite } from "../lib/content.mjs";
import { memberView } from "../lib/domain/membership.mjs";
import * as forms from "../lib/domain/forms.mjs";
import { FORM_KEYS } from "../../site/shared/forms.mjs";
import { reminderFor } from "../lib/domain/reminders.mjs";
import { getSetting } from "../lib/settings.mjs";

const uuid = (v) => { const s = String(v || ""); if (!/^[0-9a-f-]{36}$/.test(s)) throw new SpillError("not_found", "not found", { status: 404 }); return s; };
const testingFilter = async (db) => ({ includeTest: await testingOn(db) });

export const applicantStaffActions = {
  "applicants.overview": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db }) { return apps.overview(db, await testingFilter(db)); },
  },
  // Bringing applications in from the old Google Form, and the emails for those people.
  "applicants.import.preview": {
    auth: "staff", perm: "applicants.manage", write: false,
    async run({ db, body }) { return apps.importPreview(db, body.rows, { testing: await testingOn(db) }); },
  },
  "applicants.import": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) { return apps.importApplications(db, principal, { rows: body.rows, hash: body.hash, testing: await testingOn(db) }); },
  },
  "applicants.imported": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db }) { return apps.importedSummary(db, { testing: await testingOn(db) }); },
  },
  "applicants.emailImported": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true, bulkSend: true,
    async run({ db, principal, body, session }) { refuseIfBackup(session); return apps.emailImported(db, principal, { kind: body.kind, testing: await testingOn(db) }); },
  },
  /* Training Check-In: every session SPILL knows, past ones too, one session's sign-ups, and every training on record. */
  "applicants.training": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) { return apps.trainingView(db, { ...(await testingFilter(db)), session: String(body.session || "").slice(0, 80) }); },
  },
  /* A workbook check-in that matched no application: the applications it could belong to, and linking it to one. */
  "applicants.checkin.candidates": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) { return apps.checkInCandidates(db, uuid(body.eventId)); },
  },
  "applicants.checkin.link": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true,
    async run({ db, principal, body }) { return apps.linkCheckIn(db, principal, uuid(body.eventId), uuid(body.applicantId)); },
  },
  "applicants.list": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) {
      const rows = await apps.progressRows(db, await testingFilter(db));
      const stage = String(body.stage || "");
      const session = String(body.session || "");
      const q = String(body.q || "").trim().toLowerCase().slice(0, 80);
      // The Connect stage filter keeps its label's plain meaning — everyone with no Connect account
      // linked yet: the computed `connect` stage is only that road's last step (attended, every form
      // in), so an exact stage match hid everyone still on their way to an account.
      const noAccountYet = (r) => !r.person_id && !["declined", "withdrawn", "active"].includes(r.stage);
      const out = rows.filter((r) => (!stage || (stage === "connect" ? noAccountYet(r) : r.stage === stage)) && (!session || r.training_event_id === session)
        && (!q || `${r.name} ${r.email} ${r.ref} ${r.display_id || ""}`.toLowerCase().includes(q)));
      return { applicants: out.map(apps.publicRow) };
    },
  },
  "applicants.detail": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, principal, body }) {
      const out = await apps.detail(db, uuid(body.id));
      if (out.applicant.isTest && !(await testingOn(db))) throw new SpillError("not_found", "application not found", { status: 404 });
      // The reminder this application needs now, for the button on its page (reminders.mjs), and the missed-training rule.
      // Once Connect has made their account, their membership record too: this page is where they are onboarded,
      // their forms read and they are activated (membership.mjs › applicationOf).
      const personId = (await db.query(`SELECT person_id FROM applicants WHERE id = $1`, [out.applicant.id])).rows[0]?.person_id;
      return { ...out, reminder: await reminderFor(db, principal, "applicant", out.applicant.id),
        missedAfterDays: Number(await getSetting(db, "applications.missed_after_days", 5)),
        member: personId && principal.has("membership.read") ? await memberView(db, personId, { practice: principal.has("practice.review") }) : null };
    },
  },
  /* The applicant's emails again, for the receipts' "Check again" (and their automatic re-check). */
  "applicants.emails": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) {
      const id = uuid(body.id);
      const a = (await db.query(`SELECT is_test FROM applicants WHERE id = $1`, [id])).rows[0];
      if (!a || (a.is_test && !(await testingOn(db)))) throw new SpillError("not_found", "application not found", { status: 404 });
      return { emails: await apps.applicantEmails(db, id) };
    },
  },
  "applicants.response": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) {
      const { response: r, def, files } = await forms.responseById(db, uuid(body.id));
      /* A test response opens when Testing Mode is on, or when the reader turned on
       * "Include test accounts" on the Form Answers list and followed its row here. The
       * permission is the same either way (applicants.read); the flag only widens the read. */
      if (r.is_test && !(await testingOn(db)) && body.includeTest !== true) throw new SpillError("not_found", "not found", { status: 404 });
      const editedBy = r.edited_by ? ((await db.query(`SELECT name FROM people WHERE id = $1`, [r.edited_by])).rows[0] || {}).name || "" : "";
      return { response: { id: r.id, ref: r.response_ref, form: r.form_key, version: r.forms_version, submittedAt: r.submitted_at, name: r.name, email: r.email, isTest: !!r.is_test, group: r.group || "other",
        applicantRef: r.applicant_ref || "", applicantId: r.applicant_id || null, answers: r.answers, original: r.original_answers || null,
        editedAt: r.edited_at || null, editedBy }, def, files, sessions: await forms.sessionNames(db) };
    },
  },
  /* Mark an uploaded file checked (WF-19): the reviewer's look is what turns an RRR or
   * Agreement upload into readiness evidence. */
  "applicants.fileCheck": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const r = await forms.markFileChecked(db, principal, { fileId: uuid(body.id) });
      // The check can be the last thing onboarding was waiting for: everything in, so
      // (auto) ask for the Connect account, as a form Send does (WF-19).
      if (r.applicantId) await apps.maybeRequestConnect(db, r.applicantId);
      return r;
    },
  },
  /* An uploaded file, for Membership to look at. Opening one is recorded. */
  "applicants.file": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, principal, body }) {
      const f = await forms.fileById(db, uuid(body.id));
      await audit(db, { actorId: principal.personId, action: "applicant.file_viewed", targetType: "form_file", targetId: f.id });
      return { file: { id: f.id, name: f.name, mime: f.mime, size: f.size, dataBase64: Buffer.from(f.bytes).toString("base64") } };
    },
  },
  "applicants.forms": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, body }) {
      const key = String(body.form || "");
      if (!FORM_KEYS.includes(key)) throw new SpillError("not_found", "unknown form", { status: 404 });
      /* Test responses are in when Testing Mode is on, or when the reader turned on
       * "Include test accounts" on this list. Off (the default) is the view as it was.
       * The Who choice is the reader's too: everyone (the default), this year's applicants,
       * or Active Supporters — the list is for everyone's answers, not applicants' alone. */
      const who = ["applicants", "actives"].includes(String(body.who || "")) ? String(body.who) : "everyone";
      const includeTest = (await testingOn(db)) || body.includeTest === true;
      const out = await forms.responsesFor(db, key, { includeTest, limit: 500, who });
      return { form: key, who, year: out.year, total: out.total, def: out.def, sessions: await forms.sessionNames(db),
        // The files on this form's responses still waiting for a reviewer's check (WF-19):
        // Form Answers is where that job is seen and done, not only inside one response.
        unchecked: await forms.uncheckedFilesFor(db, key, { includeTest }),
        rows: out.rows.map((r) => ({ id: r.id, ref: r.response_ref, name: r.name, email: r.email, submittedAt: r.submitted_at, version: r.forms_version, answers: r.answers, isTest: r.is_test, group: r.group })) };
    },
  },
  /* A CSV copy: the applicants list, or every response to one form this program year. */
  "applicants.csv": {
    auth: "staff", perm: "applicants.read", write: false,
    async run({ db, principal, body }) {
      const what = String(body.what || "");
      let out;
      if (what === "applicants") {
        const rows = await apps.progressRows(db);
        const words = apps.applicantWords(effectiveSite((await head(db, "site")).data));
        const lines = rows.map((r) => apps.reportRow(r, words));
        const header = lines.length ? Object.keys(lines[0]) : Object.keys(apps.reportRow({ formsDone: 0, formsNeeded: 0 }, words));
        out = { filename: `applicants-${(await apps.overview(db)).year}.csv`, csv: forms.csvOf(header, lines.map((l) => header.map((h) => l[h]))) };
      } else if (FORM_KEYS.includes(what)) {
        out = await forms.formCsv(db, what);
      } else throw new SpillError("request.invalid", "unknown export");
      await audit(db, { actorId: principal.personId, action: "applicant.export", details: { what } });
      return out;
    },
  },

  /* Corrections and overrides (domain/applicants.mjs › editApplicant): no email. */
  "applicants.edit": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const id = uuid(body.id);
      const a = (await db.query(`SELECT is_test FROM applicants WHERE id = $1`, [id])).rows[0];
      if (!a || (a.is_test && !(await testingOn(db)))) throw new SpillError("not_found", "application not found", { status: 404 });
      return apps.editApplicant(db, principal, id, body.changes);
    },
  },
  "applicants.response.edit": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const id = uuid(body.id);
      const r = (await db.query(`SELECT is_test FROM form_responses WHERE id = $1`, [id])).rows[0];
      if (!r || (r.is_test && !(await testingOn(db)))) throw new SpillError("not_found", "not found", { status: 404 });
      return forms.editResponse(db, principal, id, body.answers);
    },
  },
  "applicants.decide": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true,
    async run({ db, principal, body }) {
      return apps.decide(db, principal, uuid(body.id), { decision: String(body.decision || ""), notify: body.notify !== false });
    },
  },
  "applicants.attendance": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true,
    async run({ db, principal, body }) {
      const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(uuid);
      return apps.setAttendance(db, principal, ids, String(body.value || ""));
    },
  },
  /* Training Check-In for Membership's own people with no application this year: attendance evidence only, no email. */
  "applicants.memberAttendance": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(uuid);
      return apps.setMemberAttendance(db, principal, ids, String(body.value || ""), { sessionId: String(body.session || "").slice(0, 80) });
    },
  },
  "applicants.session": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true,
    async run({ db, principal, body }) {
      return apps.changeSession(db, { id: uuid(body.id) }, String(body.eventId || ""), { actorId: principal.personId, notify: body.notify !== false });
    },
  },
  /* Ask the intranet for the Connect account now: when the setting is "manual", or to try again. */
  "applicants.connect": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) { return apps.requestConnect(db, uuid(body.id), { actorId: principal.personId, reason: "membership" }); },
  },
  /* Confirm their address by hand, then ask for the Connect account (domain › confirmAddressByHand). */
  "applicants.confirmAddress": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) { return apps.confirmAddressByHand(db, principal, uuid(body.id), { understood: body.understood === true }); },
  },
  "applicants.resend": {
    auth: "staff", perm: "applicants.manage", previewMail: true, holdMail: true,
    async run({ db, principal, body }) { return apps.resendLink(db, principal, uuid(body.id)); },
  },
  "applicants.withdraw": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      if (body.confirm !== true) throw new SpillError("request.invalid", "confirm first");
      await apps.withdraw(db, { id: uuid(body.id) }, { actorId: principal.personId });
      await audit(db, { actorId: principal.personId, action: "applicant.withdrawn", targetType: "applicant", targetId: body.id });
      return {};
    },
  },
};
