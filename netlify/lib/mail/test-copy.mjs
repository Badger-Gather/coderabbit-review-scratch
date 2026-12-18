/* A CAUGHT EMAIL, SENT FOR REAL TO A TEST INBOX — testing mode only (netlify/lib/testing.mjs).
 *
 * While testing mode is on, every email SPILL would send is caught in the test mailbox. A master admin may
 * also have each one sent to a single designated test recipient, through the test transport
 * (mail/transports.mjs), to see it arrive in a real inbox. And an email a signed-in person pressed send
 * on is also sent to that person's own inbox, through the live transport (kind presser_copy, below).
 * Either copy is the caught email exactly as it was
 * rendered, under a note saying who it would have gone to (a name, never an address). The note also
 * carries the copy's own reference, which the transport searches its Sent folder for. Its wording is fixed:
 * it is a testing note, and nobody sees it outside testing. */

import { SpillError } from "../errors.mjs";
import { escapeHtml } from "../../../site/shared/markup.mjs";
import { EMAIL_LOGO_PATH } from "../../../site/shared/render-email.mjs";
import { inlineLogoSrc, wavesFromSite } from "./logo.mjs";
import { siteOrigin } from "../testing-flag.mjs";

export const COPY_KIND = "test_copy";
/* The copy addressed to whoever pressed send (the owner, 25 November 2026): in testing mode the live
 * transport is given these, and no other transport ever is. */
export const PRESSER_COPY_KIND = "presser_copy";
export const COPY_SUBJECT_PREFIX = "[Development] ";

export function copyNote(about, reference) {
  return `Development mode: a copy of an email Badger SPILL caught instead of sending. It would have gone to ${about || "its recipient"}, who was sent nothing. Reference: ${reference}`;
}

export async function renderTestCopy(db, msg, { logoSrc } = {}) {
  const data = (msg.render_spec && msg.render_spec.data) || {};
  const row = (await db.query(`SELECT subject, html, text_body FROM test_mailbox WHERE id = $1`, [Number(data.mailboxId) || 0])).rows[0];
  if (!row) throw new SpillError("not_found", "the caught email is no longer in the test mailbox");
  const note = copyNote(String(data.about || ""), msg.id);
  // The caught email names the logo and waves inline; a transport that doesn't attach them gets the site's address.
  const origin = await siteOrigin(db);
  const logo = logoSrc === inlineLogoSrc ? inlineLogoSrc : `${origin}${EMAIL_LOGO_PATH}`;
  const kept = String(row.html || "").split(`src="${inlineLogoSrc}"`).join(`src="${escapeHtml(logo)}"`);
  const html = logoSrc === inlineLogoSrc ? kept : wavesFromSite(kept, origin);
  const banner = `<div style="margin:0;padding:12px 16px;background:#fff4d6;border-bottom:2px solid #8a5a00;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1f1f1f">${escapeHtml(note)}</div>`;
  return {
    subject: (COPY_SUBJECT_PREFIX + String(row.subject || "")).slice(0, 300),
    preheader: note,
    html: /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (tag) => `${tag}\n${banner}`) : banner + html,
    text: `${note}\n\n${row.text_body || ""}`,
  };
}
