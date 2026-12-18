/* SEE THE EMAIL BEFORE IT GOES — what an action would send, without sending or saving anything.
 *
 * An action opts in with `previewMail: true` in its table; the browser asks with `preview: true`. The
 * router checks sign-in, capability and rate limits as for the real thing, then this runs the action in
 * a transaction, renders every message it queued exactly as the worker would, and rolls the whole
 * transaction back: no message, link, audit row or status change survives. A message whose dedupe key
 * already exists is not queued again, so it is not shown: it would not be sent again either.
 *
 * Private links are minted when a message is queued, and that is rolled back, so the preview shows a
 * placeholder in their place. The email ID is given when the real message is queued.
 *
 * Only an action that touches nothing but this database may opt in: a call to another service cannot
 * be rolled back. */

import crypto from "node:crypto";
import { tx } from "../db.mjs";
import { canonicalJson } from "../crypto.mjs";
import { openSecret } from "../identity.mjs";
import { queuedWatch, renderMessage, hooks } from "./queue.mjs";
import { applyOneOff } from "./oneoff.mjs";
import { previewLogoSrc } from "./logo.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { LINK_VARS } from "../../../site/shared/email-templates.mjs";

export const PREVIEW_ID = "OM-PREVIEW";
export const PREVIEW_SHOWN = 25;   // a bulk check-in can queue many; the rest are counted, not drawn

class RolledBack extends Error {}

export async function previewMail(run, { oneOff = null, principal = null } = {}) {
  let out = null;
  try {
    await tx(async (db) => {
      const ids = [];
      await queuedWatch.run(ids, () => run(db));
      // A one-off preview: the wording is laid over the queued rows inside this transaction,
      // so what is drawn is the one-off exactly as it would arrive; the rollback takes the
      // wording (and its audit rows) with everything else.
      if (oneOff) await applyOneOff(db, principal, ids, oneOff);
      out = await renderQueued(db, ids);
      throw new RolledBack();
    });
  } catch (e) {
    if (!(e instanceof RolledBack)) throw e;
  }
  return out;
}

async function renderQueued(db, ids) {
  const rows = ids.length
    ? (await db.query(`SELECT * FROM outbound_messages WHERE id = ANY($1::text[]) ORDER BY not_before, array_position($1::text[], id)`, [ids])).rows
    : [];
  return { previews: await renderRows(db, rows.slice(0, PREVIEW_SHOWN)), total: rows.length, previewHash: approvalHash(rows) };
}

/* THE APPROVAL A PREVIEW GIVES (P S3; the owner, 24 October 2026: "decisions and bulk messages require director preview
 * and explicit approval"). A fingerprint of what the action would queue: each email's kind, template, recipient, the
 * template and theme versions it would be written with, and the words it is given. Left out: times written as the action
 * runs (vars ending _local or _at), what is settled when it is sent (deadlines written at dispatch), sealed private links
 * and the email's own ID, so looking twice with nothing changed gives the same fingerprint, a minute later too. The send carries it (lib/router.mjs › runAction); if what it would queue now differs — a
 * template published, someone added or no longer due — the send is refused and nothing is queued. */
const CLOCK_VAR = /(_local|_at)$/;   // a time written as the action runs (received_local, flagged_at): not what was approved
const steady = (vars) => Object.fromEntries(Object.entries(vars || {}).filter(([k]) => !CLOCK_VAR.test(k)));
export function approvalHash(rows) {
  const items = rows.map((m) => ({ kind: m.kind, template: m.template_key, to: `${m.recipient_kind}:${m.recipient_ref}`, test: !!m.is_test,
    email: m.email_version, theme: m.theme_version, vars: steady((m.render_spec || {}).vars), data: (m.render_spec || {}).data || {},
    customDef: (m.render_spec || {}).customDef || null }))
    .map((x) => canonicalJson(x)).sort();
  return crypto.createHash("sha256").update(items.join("\n")).digest("hex").slice(0, 16);
}

/* The fingerprint of the emails `ids` queued, read inside the sending transaction. */
export async function approvalHashOf(db, ids) {
  const rows = ids.length ? (await db.query(`SELECT * FROM outbound_messages WHERE id = ANY($1::text[])`, [ids])).rows : [];
  return approvalHash(rows);
}

/* Messages drawn as they will arrive, private links as placeholders. Also how held mail is looked at before it
 * is released (domain/held-mail.mjs), with each one's own ID. */
export async function renderRows(db, rows, { keepId = false } = {}) {
  const previews = [];
  const placeholder = `${(await siteOrigin(db))}/#preview`;
  for (const msg of rows) {
    const spec = msg.render_spec || {};
    // An email already sent is drawn for the time it went.
    const at = msg.status === "sent" && msg.sent_at ? new Date(msg.sent_at) : new Date();
    const extra = hooks.dispatchVars[msg.kind] ? await hooks.dispatchVars[msg.kind](db, msg, at) : {};
    if (spec.sealed) for (const k of Object.keys(JSON.parse(openSecret(spec.sealed)))) extra[k] = placeholder;
    // A private link is dropped once its email is sent or stopped: its place shows the placeholder, not {{private_link}}.
    for (const k of LINK_VARS) if (!(spec.vars && spec.vars[k]) && !(k in extra)) extra[k] = placeholder;
    const r = await renderMessage(db, { ...msg, id: keepId ? msg.id : PREVIEW_ID, render_spec: { vars: spec.vars, data: spec.data, draftEmail: spec.draftEmail, draftTheme: spec.draftTheme, ...(spec.oneOff ? { oneOff: spec.oneOff } : {}), ...(spec.customDef ? { customDef: spec.customDef } : {}) } }, extra,
      { logoSrc: previewLogoSrc() });
    previews.push({
      ...(keepId ? { id: msg.id } : {}),
      kind: msg.kind, template: msg.template_key, ...(spec.oneOff ? { oneOff: true } : {}), to: { kind: msg.recipient_kind, name: await recipientName(db, msg) }, isTest: msg.is_test,
      notBefore: msg.not_before, subject: r.subject, html: r.html, text: r.text,
      ...(keepId ? { status: msg.status, sentAt: msg.sent_at || null } : {}),
    });
  }
  return previews;
}

/* One email from the mail queue drawn as it arrives, or arrived (Operations › Mail Queue, the email ID). Some kinds
 * settle their response window when they are drawn (hooks.dispatchVars), so it is drawn inside a savepoint that is
 * rolled back: looking changes nothing. */
export async function viewMessage(db, msg) {
  await db.query("SAVEPOINT mail_view");
  try { return (await renderRows(db, [msg], { keepId: true }))[0]; }
  finally { await db.query("ROLLBACK TO SAVEPOINT mail_view"); }
}

/* A name to show, never an address. A SPILLer has no name here; the browser says "the SPILLer". */
export async function recipientName(db, msg) {
  if (msg.recipient_kind === "subscriber") return (await db.query(`SELECT name FROM recruitment_subscribers WHERE id::text=$1`,[msg.recipient_ref])).rows[0]?.name || "";
  if (msg.recipient_kind === "applicant") {
    return (await db.query(`SELECT name FROM applicants WHERE id = $1`, [msg.recipient_ref])).rows[0]?.name || "";
  }
  if (msg.recipient_kind === "person") {
    const p = (await db.query(`SELECT name, preferred_name FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
    return p ? (p.preferred_name || p.name || "") : "";
  }
  return "";
}
