/* WRITE AN EMAIL (the owner, 23 November 2026: "build a feature where someone can create an
 * email from scratch and send it, and have it be saved as a template").
 *
 * The composer in Mail › Write an Email: write a subject, a heading, a body and an optional
 * button; pick an audience the site already knows how to address; the send is shown first
 * (the router's preview) and can be held, like the other group sends.
 *
 * SENDING AND SAVING ARE SEPARATE ACTS (the combine, 3 December 2026: Email Templates is the
 * only place template wording is written). Sending a new email sends it once, as written:
 * the definition travels with the queued rows (render_spec.customDef, read by
 * lib/mail/queue.mjs › renderMessage) and no template is created and nothing is published.
 * Saving the email as a template is its own press (saveCustomTemplate below): the definition
 * is published into the email content through the editor's own save-and-publish path
 * (content.mjs › saveDraft + publishKeys — the write editor.save makes), so it lives with
 * the shipped templates — listed and editable in Website & Email › Email Templates, reusable
 * here by key. There is no draft state: saving publishes, as everywhere in the editor since
 * 21 November 2026. A saved template's wording is later edited in the editor, never here;
 * here it is only picked and sent.
 *
 * Who may send: the permission that already governs writing to that audience (below) — the
 * actions take no capability of their own and widen nothing. Every send and every template
 * creation is audited. A message stands down at send time when its recipient no longer
 * belongs (the preSend hook): suspended, switched off, no longer active, no longer a
 * coordinator, or an application withdrawn or decided. */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { enqueue, hooks } from "./queue.mjs";
import { head, saveDraft, publishKeys, digest } from "../content.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { firstName } from "../domain/assignments.mjs";
import { activeSupporters } from "../domain/membership.mjs";
import { importedOpen } from "../domain/applicants.mjs";
import { stagesFor } from "../domain/readiness.mjs";
import { holdsRoleSql, rolesFromLabels } from "../roles.mjs";
import { DEFAULT_FOOTER, isCustomTemplateKey } from "../../../site/shared/email-templates.mjs";
import { customBase } from "../../../site/shared/render-email.mjs";

export const CUSTOM_KIND = "custom_email";
const LEADERSHIP_ROLES = ["associate_director", "membership_coordinator", "operations_coordinator", "response_coordinator", "technical_coordinator"];

/* The audiences, who may write to each, and the editor audience a template written for
 * them is filed under. Subscribers are not here: Recruitment › Campaigns already writes
 * to them. */
export const CUSTOM_AUDIENCES = {
  supporters: { perm: "membership.year", audience: "supporter" },
  coordinators: { perm: "membership.year", audience: "staff" },
  applicants: { perm: "applicants.manage", audience: "applicant" },
};

const firstWord = (name) => String(name || "").trim().split(/\s+/)[0] || "";

async function audienceRows(db, audience, { testing }) {
  if (audience === "supporters") {
    const { rows } = await activeSupporters(db, { testing });
    return rows.map((p) => ({ recipient: { kind: "person", ref: p.id }, firstName: firstName(p), isTest: p.account_kind === "fixture" }));
  }
  if (audience === "coordinators") {
    const roles = LEADERSHIP_ROLES.map((r) => holdsRoleSql("intranet_roles", r)).join(" OR ");
    const rows = (await db.query(
      `SELECT id, name, preferred_name, account_kind FROM people
        WHERE NOT removed_from_spill AND intranet_active AND suspended_at IS NULL
          AND account_kind IN ('intranet','fixture') AND ($1 OR account_kind = 'intranet')
          AND (${roles})
        ORDER BY name`, [!!testing])).rows;
    return rows.map((p) => ({ recipient: { kind: "person", ref: p.id }, firstName: firstName(p), isTest: p.account_kind === "fixture" }));
  }
  if (audience === "applicants") {
    const rows = await importedOpen(db, { testing });
    return rows.map((a) => ({ recipient: { kind: "applicant", ref: a.id }, firstName: firstWord(a.name), isTest: !!a.is_test }));
  }
  return [];
}

/* The audiences this person may write to, with how many people each holds right now. */
export async function customAudiences(db, principal, { testing = false } = {}) {
  const out = [];
  for (const [id, def] of Object.entries(CUSTOM_AUDIENCES)) {
    if (!principal.has(def.perm)) continue;
    out.push({ id, count: (await audienceRows(db, id, { testing })).length });
  }
  return out;
}

/* The saved custom templates, from the published email content. */
export async function customTemplates(db) {
  const data = (await head(db, "email")).data || {};
  const out = [];
  for (const [k, stored] of Object.entries(data.templates || {})) {
    const base = customBase(k, stored);
    if (base) out.push({ key: k, label: base.label, subject: stored.subject || "", audience: base.audience });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

export const CUSTOM_LIMITS = { name: 80, subject: 160, heading: 300, body: 20000, buttonLabel: 80 };

const cleanText = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48).replace(/_+$/g, "");

/* The composer's fields, checked, as a template definition. The body is plain text:
 * paragraphs split on blank lines, the way a one-off's body is drawn. The button links to
 * the portal, the site, or a full https address the writer gives. */
export function cleanCreate(raw, audience) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SpillError("mail.custom_invalid", "the new email is missing", { status: 400 });
  const name = cleanText(raw.name, CUSTOM_LIMITS.name);
  const subject = cleanText(raw.subject, CUSTOM_LIMITS.subject);
  const heading = cleanText(raw.heading, CUSTOM_LIMITS.heading);
  const body = typeof raw.body === "string" ? raw.body.trim().slice(0, CUSTOM_LIMITS.body) : "";
  if (!name) throw new SpillError("mail.custom_invalid", "give the email a name — it becomes the template's name", { status: 400 });
  if (!subject) throw new SpillError("mail.custom_invalid", "a custom email needs a subject", { status: 400 });
  if (!heading) throw new SpillError("mail.custom_invalid", "a custom email needs a heading", { status: 400 });
  if (!body) throw new SpillError("mail.custom_invalid", "a custom email needs a body", { status: 400 });
  const slug = slugOf(name);
  if (!slug) throw new SpillError("mail.custom_invalid", "the name needs a letter or a number in it", { status: 400 });
  const blocks = [{ type: "heading", text: heading }];
  for (const p of body.split(/\n[ \t]*\n/).map((x) => x.trim()).filter(Boolean)) blocks.push({ type: "paragraph", text: p });
  const buttonLabel = cleanText(raw.buttonLabel, CUSTOM_LIMITS.buttonLabel);
  if (buttonLabel) {
    const link = String(raw.buttonLink || "portal");
    const href = link === "portal" ? "{{portal_link}}" : link === "site" ? "{{site_link}}" : link;
    if (href !== "{{portal_link}}" && href !== "{{site_link}}" && !/^https:\/\/[^\s]+$/.test(href))
      throw new SpillError("mail.custom_invalid", "the button's link must be the portal, the site, or a full https:// address", { status: 400 });
    blocks.push({ type: "button", label: buttonLabel, href });
  }
  return { key: `custom_${slug}`, def: { custom: true, label: name,
    description: "Written in Mail › Write an Email and saved as a template.",
    audience: CUSTOM_AUDIENCES[audience].audience, subject, preheader: "", blocks, footer: DEFAULT_FOOTER } };
}

/* Send to an audience: an email composed in this call (sent once, as written — its
 * definition rides in the queued rows' render_spec and no template is created), or a saved
 * custom template picked by key. `batch` is the composer's own id for this send: a retried
 * or repeated call with the same batch queues nothing twice. */
export async function sendCustom(db, actor, body, { testing = false } = {}) {
  const audience = String((body && body.audience) || "");
  const def = CUSTOM_AUDIENCES[audience];
  if (!def) throw new SpillError("request.invalid", "unknown audience", { status: 400 });
  if (!actor.has(def.perm)) throw new SpillError("forbidden", "not allowed to write to this audience", { status: 403 });
  const batch = String((body && body.batch) || "");
  if (!/^[A-Za-z0-9-]{8,80}$/.test(batch)) throw new SpillError("request.invalid", "the send has no batch id", { status: 400 });

  let key, label, emailVersion = null, composedDef = null;
  if (body.create) {
    const made = cleanCreate(body.create, audience);
    key = made.key; label = made.def.label; composedDef = made.def;
    /* A name a saved template already carries is that template's: the send would be filed
     * under its key in the mail queue, so the writer picks the saved template or chooses
     * another name — the same refusal as when creation rode along with the send. */
    const pub = await head(db, "email");
    if ((pub.data && pub.data.templates && pub.data.templates[key]) || !isCustomTemplateKey(key))
      throw new SpillError("mail.custom_exists", "a template with that name already exists — pick it from the saved templates, or choose another name", { status: 409 });
    emailVersion = pub.version;
  } else {
    key = String(body.templateKey || "");
    const pub = await head(db, "email");
    const base = customBase(key, ((pub.data || {}).templates || {})[key]);
    if (!base) throw new SpillError("request.invalid", "unknown template", { status: 400 });
    label = base.label; emailVersion = pub.version;
  }

  const rows = await audienceRows(db, audience, { testing });
  if (!rows.length) throw new SpillError("mail.custom_empty", "that audience has nobody in it right now", { status: 400 });
  const origin = await siteOrigin(db);
  const vars = (r) => ({ first_name: r.firstName, portal_link: `${origin}/portal/`, site_link: `${origin}/` });
  let queued = 0;
  for (const r of rows) {
    const q = await enqueue(db, { kind: CUSTOM_KIND, templateKey: key, dedupeKey: `custom_email:${batch}:${r.recipient.kind}:${r.recipient.ref}`,
      recipient: r.recipient, vars: vars(r), data: { audience }, createdBy: actor.personId, emailVersion, isTest: r.isTest });
    if (q && q.created) {
      queued += 1;
      /* A composed email's definition rides with its rows: renderMessage reads
       * render_spec.customDef for them, so sending never touches the email content. */
      if (composedDef) await db.query(`UPDATE outbound_messages SET render_spec = render_spec || $2::jsonb WHERE id = $1`,
        [q.id, JSON.stringify({ customDef: composedDef })]);
    }
  }
  await audit(db, { actorId: actor.personId, action: "mail.custom_send", details: { template: key, audience, queued, created: false } });
  return { queued, template: { key, label, created: false } };
}

/* Save the email being composed as a template — the one write path for custom templates:
 * the definition is published into the email content through the editor's own
 * save-and-publish path, so the template lives with the shipped templates and is edited in
 * Website & Email › Email Templates, never here. */
export async function saveCustomTemplate(db, actor, body) {
  const audience = String((body && body.audience) || "");
  const def = CUSTOM_AUDIENCES[audience];
  if (!def) throw new SpillError("request.invalid", "unknown audience", { status: 400 });
  if (!actor.has(def.perm)) throw new SpillError("forbidden", "not allowed to write to this audience", { status: 403 });
  const made = cleanCreate(body && body.create, audience);
  const key = made.key, label = made.def.label;
  // The published head first, then the draft: the order editor.save locks them in.
  await db.query(`SELECT version FROM content_heads WHERE scope = 'email' FOR UPDATE`);
  const pub = await head(db, "email");
  if ((pub.data && pub.data.templates && pub.data.templates[key]) || !isCustomTemplateKey(key))
    throw new SpillError("mail.custom_exists", "a template with that name already exists — pick it from the saved templates, or choose another name", { status: 409 });
  const saved = await saveDraft(db, "email", { [`templates.${key}`]: { value: made.def, base: digest(null) } },
    { actorId: actor.personId, actorName: actor.name, allOrNothing: true });
  if (saved.conflicts.length || !saved.applied) throw new SpillError("content.conflict", "the template could not be saved", { status: 409 });
  const out = await publishKeys(db, "email", [`templates.${key}`], { actorId: actor.personId, note: `Custom email template: ${label}` });
  await audit(db, { actorId: actor.personId, action: "mail.custom_template", targetType: "content", targetId: `email@${out.version}`, details: { template: key, label } });
  return { template: { key, label }, version: out.version };
}

/* A custom email stands down when its recipient no longer belongs to the audience it was
 * written to. */
hooks.preSend.custom_email = async (db, msg) => {
  const audience = ((msg.render_spec || {}).data || {}).audience;
  if (msg.recipient_kind === "applicant") {
    const a = (await db.query(`SELECT status FROM applicants WHERE id = $1`, [msg.recipient_ref])).rows[0];
    if (!a || !["applied", "invited"].includes(a.status)) return { suppress: "no longer applies" };
    return null;
  }
  const p = (await db.query(`SELECT suspended_at, intranet_active, removed_from_spill, intranet_roles FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
  if (!p) return { suppress: "person missing" };
  if (p.suspended_at) return { suppress: "suspended" };
  if (!p.intranet_active || p.removed_from_spill) return { suppress: "account no longer active" };
  if (audience === "supporters") {
    const st = (await stagesFor(db, [msg.recipient_ref])).get(msg.recipient_ref);
    return st && st.readiness.annualStatus === "Active" ? null : { suppress: "no longer active" };
  }
  if (audience === "coordinators") {
    const held = rolesFromLabels(p.intranet_roles || []);
    return LEADERSHIP_ROLES.some((r) => held.includes(r)) ? null : { suppress: "no longer a coordinator" };
  }
  return null;
};
