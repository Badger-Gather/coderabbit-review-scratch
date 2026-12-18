/* ONE-OFF EMAILS (the owner, 12 November 2026: from the confirm popup, "not use the template
 * and send a unique email as a one-off", and be able to store one-offs for future use).
 *
 * A one-off replaces the WORDING of the emails an action queues, for that send only. It rides
 * in the queued row's render_spec (`oneOff: { subject, body }`): renderMessage
 * (lib/mail/queue.mjs) draws the subject and body through the template's own look, footer
 * and shared text instead of the template's blocks, with the message's ordinary merge
 * values applied the way the template preview applies them. The shared template is never
 * written: the published email content version and its data are byte-identical before and
 * after a one-off send that saves nothing (test/email-oneoff.test.mjs proves it) — an
 * explicit save writes only the template's stored one-off list, never its wording — and a template's data blocks
 * (the SPILL, responses, resources…) are NOT carried into a one-off — the body the person
 * wrote is the whole body. A merge token the values don't supply stays literal in the
 * template's rendering too (fill leaves unknown tokens), except link variables, which the
 * preview and dispatch settle the same way as for a template.
 *
 * The router applies a one-off inside the sending transaction, after the preview's
 * fingerprint has been checked against the rows as the template would have written them —
 * so a one-off send is bound to the same recipients and context the sender approved, with
 * only the wording changed. Each message gets an audit row (mail.one_off) and its
 * render_spec keeps the one-off wording and a `oneOffSend` mark, so it can be told apart
 * from a template send in the mail queue afterwards.
 *
 * STORED ONE-OFFS live in the email content itself (the combine, 3 December 2026:
 * Email Templates is the only store of saved email wording), under
 * oneoffs.<templateKey> in the published email data — moved there from the email_oneoffs
 * table by migration 091, which leaves that table in place, retired. A stored one-off is
 * scoped to the template it was written from: a confirm popup offers only the stored
 * one-offs of the template it is showing, and the template's page in Email Templates
 * lists the same one-offs, where their wording is edited and deleted through the editor's
 * own save-and-publish path. They are starting points a person picks — never listed with
 * the shared templates, never sent automatically, and using one never writes back to the
 * stored copy; only an explicit save (under a name, or save-over with the stored id)
 * writes the list. Who may see, save and delete them through this module: whoever holds
 * the send permission of the context the template belongs to (CONTEXT_PERMS below — the
 * same capabilities that already govern sending those emails; the popup itself is only
 * reachable through a send action the caller was already permitted to run). Editing them
 * in the editor takes the editor's own permission, as for any email wording. Nothing is
 * widened. */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { head, saveDraft, publishKeys, digest } from "../content.mjs";
import { TEMPLATES } from "../../../site/shared/email-templates.mjs";

export const ONEOFF_LIMITS = { name: 80, subject: 300, body: 20000 };

/* The send permission of a template's context, where one governs it. Templates not listed
 * are internal or automatic (ops alerts, reminders between the system and staff) and fall
 * back to ANY_SEND_PERMS: any of them is already a send permission somewhere. */
export const CONTEXT_PERMS = {
  assignment_offer: "case.dispatch", assignment_accepted: "case.dispatch",
  decision_reminder: "case.dispatch", response_reminder: "case.dispatch",
  revision_request: "case.review", assignment_cancelled: "case.dispatch",
  deadline_changed: "case.dispatch", question_asked: "case.dispatch",
  question_answered: "case.dispatch",
  practice_assignment: "practice.send", practice_accepted: "practice.send",
  practice_decision_reminder: "practice.send", practice_response_reminder: "practice.send",
  practice_feedback: "practice.send", practice_approved: "practice.send",
  final_response: "case.send", recipient_link: "case.send",
  portal_update: "membership.year",
  application_received: "applicants.manage", application_account_exists: "applicants.manage",
  application_invited: "applicants.manage", training_changed: "applicants.manage",
  training_reminder: "applicants.manage", training_missed: "applicants.manage",
  application_declined: "applicants.manage", applicant_link: "applicants.manage",
  application_transition: "applicants.manage", application_reminder: "applicants.manage",
};
export const ANY_SEND_PERMS = ["case.dispatch", "case.send", "case.review", "practice.send",
  "applicants.manage", "recruitment.approve", "membership.year"];

export function mayUseOneoffs(principal, templateKey) {
  if (!principal) return false;
  const perm = CONTEXT_PERMS[templateKey];
  return perm ? principal.has(perm) : ANY_SEND_PERMS.some((p) => principal.has(p));
}

/* The wording as the browser sends it, checked. `storedId` (save over an existing stored
 * one-off) and `saveAs` (store under this name after sending) are the only extras. */
export function cleanOneOff(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SpillError("mail.oneoff_invalid", "the one-off email is missing", { status: 400 });
  const subject = typeof raw.subject === "string" ? raw.subject.trim() : "";
  const body = typeof raw.body === "string" ? raw.body.trim() : "";
  if (!subject || subject.length > ONEOFF_LIMITS.subject) throw new SpillError("mail.oneoff_invalid", "a one-off needs a subject", { status: 400 });
  if (!body || body.length > ONEOFF_LIMITS.body) throw new SpillError("mail.oneoff_invalid", "a one-off needs a body", { status: 400 });
  const out = { subject, body };
  if (raw.saveAs !== undefined && raw.saveAs !== null && raw.saveAs !== "") {
    const name = typeof raw.saveAs === "string" ? raw.saveAs.trim() : "";
    if (!name || name.length > ONEOFF_LIMITS.name) throw new SpillError("mail.oneoff_invalid", "give the stored one-off a name", { status: 400 });
    out.saveAs = name;
  }
  if (typeof raw.storedId === "string" && raw.storedId) out.storedId = raw.storedId;
  return out;
}

/* The stored one-offs of one template, from the published email content. */
async function oneOffList(db, templateKey) {
  const pub = await head(db, "email");
  const list = ((pub.data || {}).oneoffs || {})[templateKey];
  return Array.isArray(list) ? list : [];
}

/* Write one template's stored one-off list through the editor's own save-and-publish path
 * (content.mjs › saveDraft + publishKeys — the write editor.save makes), so the list lives
 * and versions with the rest of the email wording. `mutate` is given the list as it stands
 * UNDER the published head's lock and returns the list to publish, or null to write
 * nothing: building the next list inside the lock is what keeps two near-simultaneous
 * saves from publishing a stale list over each other and silently losing the first. The
 * base is the digest of the published list the next list was built from (null when the
 * template has no list yet), the base saveDraft checks. Returns whether anything was
 * written. */
async function writeOneOffs(db, principal, templateKey, mutate) {
  await db.query(`SELECT version FROM content_heads WHERE scope = 'email' FOR UPDATE`);
  const pub = await head(db, "email");
  const raw = ((pub.data || {}).oneoffs || {})[templateKey];
  const rows = mutate(Array.isArray(raw) ? raw : []);
  if (rows === null) return false;
  const saved = await saveDraft(db, "email", { [`oneoffs.${templateKey}`]: { value: rows, base: digest(raw === undefined ? null : raw) } },
    { actorId: principal ? principal.personId : null, actorName: principal ? principal.name : "", allOrNothing: true });
  if (saved.conflicts.length || !saved.applied) throw new SpillError("content.conflict", "the stored one-off could not be saved", { status: 409 });
  await publishKeys(db, "email", [`oneoffs.${templateKey}`], { actorId: principal ? principal.personId : null, note: "Stored one-off emails" });
  return true;
}

/* The stored copy a composer starts from — only checked for shape; the composer edits a
 * copy and sending never writes back unless the sender explicitly saves. */
export async function storedOneOff(db, id) {
  if (typeof id !== "string" || !id) return null;
  const pub = await head(db, "email");
  for (const [templateKey, list] of Object.entries((pub.data || {}).oneoffs || {})) {
    if (!Array.isArray(list)) continue;
    const hit = list.find((o) => o && o.id === id);
    if (hit) return { id: hit.id, template_key: templateKey, name: hit.name, kind: hit.kind || "",
      subject: hit.subject, body: hit.body, created_at: hit.createdAt || null, updated_at: hit.updatedAt || null };
  }
  return null;
}

export async function listOneOffs(db, principal, templateKey) {
  if (!TEMPLATES[templateKey]) throw new SpillError("mail.oneoff_invalid", "unknown email", { status: 400 });
  if (!mayUseOneoffs(principal, templateKey)) throw new SpillError("forbidden", "not allowed for this email", { status: 403 });
  const rows = [...(await oneOffList(db, templateKey))].sort((a, b) =>
    String(a.name).localeCompare(String(b.name)) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
  return rows.map((r) => ({ id: r.id, name: r.name, template: templateKey, kind: r.kind || "",
    subject: r.subject, body: r.body, createdAt: r.createdAt || null, updatedAt: r.updatedAt || null }));
}

export async function saveOneOff(db, principal, { templateKey, kind = "", name, subject, body, storedId = null }) {
  const clean = cleanOneOff({ subject, body, saveAs: name });
  if (!TEMPLATES[templateKey]) throw new SpillError("mail.oneoff_invalid", "unknown email", { status: 400 });
  if (!mayUseOneoffs(principal, templateKey)) throw new SpillError("forbidden", "not allowed for this email", { status: 403 });
  const now = new Date().toISOString();
  if (storedId) {
    let found = false;
    await writeOneOffs(db, principal, templateKey, (list) => {
      const at = list.findIndex((o) => o && o.id === storedId);
      if (at < 0) return null;
      found = true;
      return list.map((o, i) => i === at ? { ...o, name: clean.saveAs, subject: clean.subject, body: clean.body, updatedAt: now } : o);
    });
    if (!found) throw new SpillError("not_found", "that stored one-off is no longer there", { status: 404 });
    await audit(db, { actorId: principal.personId, action: "mail.oneoff_store", targetType: "email_oneoff", targetId: storedId, details: { template: templateKey, over: true } });
    return storedId;
  }
  const id = crypto.randomUUID();
  const entry = { id, name: clean.saveAs, kind: String(kind || ""), subject: clean.subject, body: clean.body, createdAt: now, updatedAt: now };
  await writeOneOffs(db, principal, templateKey, (list) => [...list, entry]);
  await audit(db, { actorId: principal.personId, action: "mail.oneoff_store", targetType: "email_oneoff", targetId: id, details: { template: templateKey } });
  return id;
}

export async function deleteOneOff(db, principal, id) {
  const row = await storedOneOff(db, id);
  if (!row) throw new SpillError("not_found", "that stored one-off is no longer there", { status: 404 });
  if (!mayUseOneoffs(principal, row.template_key)) throw new SpillError("forbidden", "not allowed for this email", { status: 403 });
  await writeOneOffs(db, principal, row.template_key, (list) => {
    const next = list.filter((o) => !o || o.id !== id);
    return next.length === list.length ? null : next;
  });
  await audit(db, { actorId: principal.personId, action: "mail.oneoff_delete", targetType: "email_oneoff", targetId: id, details: { template: row.template_key } });
}

/* Put the wording on the rows an action queued (inside the sending transaction) and, when
 * the sender asked, store it. Returns how many messages carry it. Writes an audit row per
 * message: a one-off send stays tellable from a template send afterwards. */
export async function applyOneOff(db, principal, ids, oneOff) {
  if (!ids.length) return 0;
  const rows = (await db.query(`SELECT id, kind, template_key FROM outbound_messages WHERE id = ANY($1::text[])`, [ids])).rows;
  for (const m of rows) {
    await db.query(`UPDATE outbound_messages SET render_spec = render_spec || $2::jsonb WHERE id = $1`,
      [m.id, JSON.stringify({ oneOff: { subject: oneOff.subject, body: oneOff.body }, oneOffSend: true })]);
    await audit(db, { actorId: principal ? principal.personId : null, action: "mail.one_off", targetType: "outbound", targetId: m.id, details: { kind: m.kind, template: m.template_key } });
  }
  if (oneOff.saveAs && rows.length) {
    const templates = [...new Set(rows.map((m) => m.template_key))];
    for (const templateKey of templates) {
      const kind = rows.find((m) => m.template_key === templateKey).kind;
      await saveOneOff(db, principal, { templateKey, kind, name: oneOff.saveAs, subject: oneOff.subject, body: oneOff.body });
    }
  } else if (oneOff.storedId && rows.length) {
    // Save over the stored copy the sender started from — only when they explicitly asked:
    // its name stays, its wording becomes what was sent, and only in its own template's scope.
    const stored = await storedOneOff(db, oneOff.storedId);
    if (stored && rows.some((m) => m.template_key === stored.template_key)) {
      const now = new Date().toISOString();
      const wrote = await writeOneOffs(db, principal, stored.template_key, (list) => {
        const at = list.findIndex((o) => o && o.id === stored.id);
        if (at < 0) return null;
        if (list[at].subject === oneOff.subject && list[at].body === oneOff.body) return null;
        return list.map((o, i) => i === at ? { ...o, subject: oneOff.subject, body: oneOff.body, updatedAt: now } : o);
      });
      if (wrote) await audit(db, { actorId: principal ? principal.personId : null, action: "mail.oneoff_store", targetType: "email_oneoff", targetId: stored.id, details: { template: stored.template_key, over: true } });
    }
  }
  return rows.length;
}
