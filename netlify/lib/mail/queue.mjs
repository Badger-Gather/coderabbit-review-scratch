/* THE OUTBOUND QUEUE.
 *
 *   enqueue   one row per message, unique by dedupe_key, so a retried request, a double press or two
 *             coordinators approving at once can never create a second copy. No address is stored:
 *             the recipient is a reference (case, person, applicant or test key) resolved at claim time.
 *             Secrets in a message (a private-link token) are sealed in render_spec and dropped once
 *             the message is settled; the rendered body is handed to the transport, never stored.
 *             The message's data blocks (a SPILL's screened text, the response bodies) are dropped at
 *             the same moment (security audit S-7, 2026-11-12): "settled" is sent, suppressed or
 *             cancelled. A row that can still be sent from — queued, held, claimed, uncertain, or
 *             failed awaiting an operator's retry — keeps its data, as it keeps its sealed values.
 *   claim     a transport (the Mail Transport Apps Script, or the local sink) leases messages. Each
 *             claim is an attempt; pre-send checks run first and SUPPRESS anything the current state
 *             no longer warrants (a flagged case, a cancelled offer, a reminder whose action is done).
 *   result    "sent" means the mail service accepted it — not that it was delivered. "uncertain"
 *             (or a lease that expires with no report) is never retried automatically: a blind retry
 *             can send twice. An operator or the transport's Sent-folder search reconciles it.
 *
 * Sending happens only when the environment gate (SPILL_SENDING_ENABLED) is on AND the operator's
 * mode is "live" — or "test", in which only test messages (template tests, fictional test SPILLs)
 * are released. "paused" holds everything. In TESTING MODE (netlify/lib/testing-flag.mjs) the mode is
 * "captured": messages go only to the test mailbox in the database (netlify/lib/testing.mjs), whatever
 * the environment gate and the operator's mode say, and no transport may claim them. Two exceptions,
 * both copies of a caught email (mail/test-copy.mjs): the copies a master admin may ask for, which only
 * a test transport is given, and the copy addressed to whoever pressed send, which only the live
 * transport is given — the diversion is bypassed for that copy alone (the owner, 25 November 2026).
 *
 * A test transport (a key with mail:test, mail/transports.mjs) is given test mail only. While one is
 * configured, the live transport is given real mail only.
 *
 * HELD MAIL (the owner, 11 October 2026: "an option to send it to the mail queue to be held, where you can unheld
an action its sender chose to hold queues its emails as 'held' (holdWatch, below) — in testing mode too (the testing-mode exception of 25 November 2026 was reversed on
 * 4 December 2026, audit fix F-02; lib/router.mjs, where the press is made). No transport takes a
 * held email. Releasing it (releaseHeld) makes it 'queued' again with the time it had, and every pre-send check
 * still runs when it is taken; discarding it cancels it. Whoever held mail is reminded each morning while it waits
 * (domain/held-mail.mjs).
 *
 * THE SEND PACE (lib/mail/cadence.mjs, Nicholas 3 December 2026): ordinary mail goes out in batches at the
 * pace set in Settings. The transport's claim asks for the gate (claim's `gate` option — only the service
 * API's mail.claim passes it, so tests and the local sink are never paced); while the batch window is shut
 * the claim hands out nothing, and nextDue below holds the transport's shortcut answer until the window
 * opens. flushQueue (the Mail Queue's Send Now) opens the window so the mail that is due and waiting
 * on the pace goes at once — mail scheduled for later keeps its time. The
 * claim discipline itself is untouched, so a press racing a scheduled batch can never send twice.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { getSetting } from "../settings.mjs";
import { config } from "../config.mjs";
import { newOutboundId, newOutboundDisplayId, newReplyToken } from "../ids.mjs";
import { versionData, head } from "../content.mjs";
import { renderEmail } from "../../../site/shared/render-email.mjs";
import { addressForCase, sealSecret, openSecret } from "../identity.mjs";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { isAllowedAddress } from "../../../site/shared/address.mjs";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { testingOn, siteOrigin } from "../testing-flag.mjs";
import { inlineLogoSrc, inlineImages } from "./logo.mjs";
import { openPicture, withPicture } from "./opens.mjs";
import { testTransportConfigured } from "./transports.mjs";
import { noteMailQueued, wakeMailTransportNow } from "./wake.mjs";
import { noteMailVolume } from "./volume.mjs";
import { renderTestCopy, PRESSER_COPY_KIND } from "./test-copy.mjs";
import { masterAccounts, masterAddress } from "../master.mjs";
import { tooSoon } from "./reminder-gap.mjs";
import { gateOpen, markReleased, nextWindowAt, openWindowNow } from "./cadence.mjs";

export const MAX_ATTEMPTS = 5;
/* A refused send is tried again after 2, 4, 8, 16… minutes, never more than 30 (the owner, 24 October 2026: "Known routine
 * delivery failures retry autonomously within 30 minutes"), whatever MAX_ATTEMPTS becomes. The Mail Transport's
 * one-minute timer takes it when it is due; no visit is needed. */
export const RETRY_CAP_MINUTES = 30;
export const retryDelayMinutes = (attempts) => Math.max(1, Math.min(RETRY_CAP_MINUTES, 2 ** Number(attempts || 0)));
export const RECIPIENT_KINDS = ["submitter", "person", "applicant", "test", "subscriber", "platform", "rights"];

/* The mail kinds of the recruitment subscription stream (domain/recruitment.mjs): the one stream
 * that works like marketing mail, so a claimed message of one of these kinds carries a
 * List-Unsubscribe header naming the same per-person unsubscribe the message body links to
 * (compliance rule 5, ruled 1 December 2026). No other kind carries the header. */
export const RECRUITMENT_MAIL_KINDS = ["recruitment_intro", "recruitment_training", "recruitment_preferences", "recruitment_summary", "recruitment_custom"];

/* Domain modules register per-kind behaviour here (see domain/*.mjs). */
export const hooks = {
  preSend: {},      // kind → async (db, msg) => null | {suppress: reason} | {fail: reason}
  dispatchVars: {}, // kind → async (db, msg, claimedAt) => extra vars (deadlines fixed at dispatch)
  onSent: {},       // kind → async (db, msg, attempt) => void
  onFailed: {},     // kind → async (db, msg, reason) => void
};

/* A preview (mail/preview.mjs) runs an action and rolls it back; while it runs, every message the
 * action queues is noted here so the preview can show it. Outside a preview there is no store. */
export const queuedWatch = new AsyncLocalStorage();

/* Held: while an action runs with { hold: true } (lib/router.mjs), its emails are queued as 'held', with who held
 * them. The store is { by: personId }. */
export const holdWatch = new AsyncLocalStorage();

/* Pressed: while a staff action runs (lib/router.mjs), every message it queues is stamped with who
 * pressed — the person themselves, or the master admin behind an Act As session. The stamp rides in
 * render_spec (a person id, never an address) and is read only by the test mailbox's capture
 * (netlify/lib/testing.mjs), which owes that person a copy of what they sent while testing mode is on.
 * Work outside a staff action — the worker, a schedule, a public form — has no store and no stamp.
 * The store is { by: personId }. */
export const presserWatch = new AsyncLocalStorage();

export async function enqueue(db, spec) {
  const {
    kind, templateKey = kind, dedupeKey, caseId = null, assignmentId = null, practiceAttemptId = null, packageId = null,
    recipient, vars = {}, sealedVars = null, data = {}, createdBy = null, notBefore = null, replyToken = null, threadHint = null,
    emailVersion = null, themeVersion = null, isTest = false,
  } = spec;
  if (!dedupeKey) throw new Error("enqueue needs a dedupe key");
  if (!recipient || !RECIPIENT_KINDS.includes(recipient.kind) || !recipient.ref) throw new Error("enqueue needs a recipient reference");
  const presser = presserWatch.getStore() || null;
  const ev = emailVersion ?? (await head(db, "email")).version;
  const tv = themeVersion ?? (await head(db, "theme")).version;
  const id = newOutboundId();
  const displayId = await newOutboundDisplayId(db);
  const held = holdWatch.getStore() || null;
  const r = await db.query(
    `INSERT INTO outbound_messages (id, dedupe_key, kind, template_key, case_id, assignment_id, practice_attempt_id, package_id,
        recipient_kind, recipient_ref, render_spec, reply_token, thread_hint, email_version, theme_version, status, not_before, is_test, created_by,
        held_at, held_by, display_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$19::text,COALESCE($16, NOW()),$17,$18,
        CASE WHEN $19::text = 'held' THEN NOW() END, $20::uuid, $21)
     ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [id, dedupeKey, kind, templateKey, caseId, assignmentId, practiceAttemptId, packageId, recipient.kind, String(recipient.ref),
     JSON.stringify({ vars, data, ...(presser ? { presser: presser.by } : {}), ...(sealedVars ? { sealed: sealSecret(JSON.stringify(sealedVars)) } : {}) }), replyToken || newReplyToken(), threadHint, ev, tv, notBefore, !!isTest, createdBy,
     held ? "held" : "queued", held ? held.by || null : null, displayId]);
  if (r.rows.length) {
    const watching = queuedWatch.getStore();
    if (watching) watching.push(r.rows[0].id);
    // New sendable mail joins the wake batch for the on-demand Mail Transport (mail/wake.mjs):
    // one wake sends the whole burst. Held mail does not join: it joins when it is released.
    // A note inside a transaction that later rolls back is harmless — the transport simply
    // claims nothing. Only mail due now counts towards the wake's trigger (a message made
    // for later is counted when something makes it due); the daily volume count
    // (mail/volume.mjs) counts the new row either way.
    if (!held) {
      await noteMailVolume({ queued: 1 });
      await noteMailQueued(db, { add: notBefore && new Date(notBefore).getTime() > Date.now() ? 0 : 1 });
    }
    return { id: r.rows[0].id, created: true };
  }
  const existing = (await db.query(`SELECT id FROM outbound_messages WHERE dedupe_key = $1`, [dedupeKey])).rows[0];
  return { id: existing.id, created: false };
}

export async function suppressWhere(db, whereSql, params, reason) {
  const r = await db.query(
    `UPDATE outbound_messages SET status = 'suppressed', suppressed_reason = $${params.length + 1}, render_spec = render_spec - 'sealed' - 'data', updated_at = NOW()
      WHERE status IN ('queued','held') AND (${whereSql}) RETURNING id`, [...params, reason]);
  return r.rows.length;
}

export async function sendingMode(db) {
  const env = config().sendingEnabledEnv;
  const mode = await getSetting(db, "mail.mode", "paused");
  if (await testingOn(db)) return { env, mode, effective: "captured", testing: true };
  return { env, mode, effective: env ? mode : "paused" };
}

/* The two account-end emails (domain/membership.mjs) exist to reach a person whose account has
 * just ended, so their address resolves even though the account is inactive or removed. Every
 * other kind stands down for an ended account, as the person rule below does. */
const ACCOUNT_END_KINDS = new Set(["account_removed", "account_graduated"]);

async function resolveRecipient(db, msg) {
  if (msg.recipient_kind === "submitter") return addressForCase(db, msg.recipient_ref);
  if (msg.recipient_kind === "person") {
    const p = (await db.query(`SELECT email, intranet_active, removed_from_spill FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
    if (!p) throw new SpillError("not_found", "recipient person missing");
    if ((!p.intranet_active || p.removed_from_spill) && !ACCOUNT_END_KINDS.has(msg.kind)) throw new SpillError("recipient.inactive", "recipient account no longer active");
    return p.email;
  }
  if (msg.recipient_kind === "applicant") {
    // Someone who applied on /apply/: the address they applied with. A withdrawn application gets nothing.
    const a = (await db.query(`SELECT email, status FROM applicants WHERE id = $1`, [msg.recipient_ref])).rows[0];
    if (!a) throw new SpillError("not_found", "applicant missing");
    if (a.status === "withdrawn") throw new SpillError("recipient.inactive", "application withdrawn");
    return a.email;
  }
  if (msg.recipient_kind === "platform") {
    // A platform admin (Phase 2, W8): the address is the reference, and it resolves
    // only while the campus config still names it — removal from the list stops mail.
    const { platformAdminFor } = await import("../domain/platform.mjs");
    const admin = platformAdminFor(msg.recipient_ref);
    if (!admin) throw new SpillError("recipient.inactive", "platform admin no longer named");
    return admin.email;
  }
  if (msg.recipient_kind === "rights") {
    // A submitter rights verification link (domain/rights.mjs): the reference is the address
    // sealed with the identity key, so the queue row names nobody; it is opened only here,
    // to send. A reference that will not open is an address SPILL cannot write to.
    const { openSecret } = await import("../identity.mjs");
    try { return openSecret(msg.recipient_ref); }
    catch { throw new SpillError("recipient.inactive", "rights address cannot be opened"); }
  }
  if (msg.recipient_kind === "subscriber") {
    const s = (await db.query(`SELECT email,active,is_test FROM recruitment_subscribers WHERE id::text=$1`,[msg.recipient_ref])).rows[0];
    if (!s || !s.active || s.is_test !== msg.is_test) throw new SpillError("recipient.inactive", "subscription inactive");
    return s.email;
  }
  const list = (await getSetting(db, "mail.test_recipients", [])) || [];
  const hit = list.find((r) => r.key === msg.recipient_ref || r.email === msg.recipient_ref);
  if (!hit || !isAllowedAddress(hit.email)) throw new SpillError("mail.no_test_recipients", "test recipient no longer designated");
  return hit.email;
}

/* A presser copy's recipient (kind 'presser_copy' only; its row carries a 'person' reference to who
 * pressed send). Resolved here rather than by resolveRecipient, whose 'person' rule — an active
 * intranet account — would refuse a master admin, the very people who use testing mode. A fictional
 * person is refused (their addresses are reserved example.org ones, undeliverable by design), as is
 * any address outside the campus domains: the same rule designated test recipients are held to. A
 * master account's row carries a reserved address by design (lib/master.mjs), so a master presser is
 * reached at the name they sign in with, when that name is itself an address on a campus domain. */
async function resolvePresser(db, msg) {
  const inactive = () => new SpillError("recipient.inactive", "no deliverable address for the person who pressed send");
  const p = (await db.query(`SELECT email, account_kind FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
  if (!p || p.account_kind === "fixture") throw inactive();
  if (isAllowedAddress(p.email || "")) return p.email;
  const name = Object.keys(masterAccounts()).find((n) => masterAddress(n) === p.email);
  if (name && isAllowedAddress(name)) return name;
  throw inactive();
}

/* `logoSrc`: renderEmail's — the site address when unset (an older transport), `cid:` for a transport that
 * attaches the logo inline, a data: URI for a preview shown in the portal (mail/logo.mjs). */
export async function renderMessage(db, msg, extraVars = {}, { logoSrc } = {}) {
  const spec = msg.render_spec || {};
  // A test send of an unpublished draft carries its draft copy inline; everything else renders from
  // the published versions pinned on the row.
  let emailData = msg.is_test && spec.draftEmail ? spec.draftEmail : await versionData(db, "email", msg.email_version);
  const themeData = msg.is_test && spec.draftTheme ? spec.draftTheme : await versionData(db, "theme", msg.theme_version);
  const sealed = spec.sealed ? JSON.parse(openSecret(spec.sealed)) : {};
  const vars = { ...(spec.vars || {}), ...sealed, ...extraVars, reference: msg.id };
  // A ONE-OFF (lib/mail/oneoff.mjs): the wording a person wrote for this send replaces the template's
  // subject and blocks, drawn with the template's own look and footer; its data blocks (the SPILL,
  // responses…) do not carry over. The shared template itself is never touched.
  // A COMPOSED EMAIL (lib/mail/custom.mjs): a Write an Email send of a not-yet-saved email
  // carries its definition on the row, so sending never creates or publishes a template.
  // Saving it as a template is the separate act (mail.custom.saveTemplate).
  if (spec.customDef && typeof spec.customDef === "object") {
    emailData = { ...(emailData || {}), templates: { ...((emailData && emailData.templates) || {}),
      [msg.template_key]: spec.customDef } };
  }
  if (spec.oneOff && typeof spec.oneOff.subject === "string" && typeof spec.oneOff.body === "string") {
    const blocks = spec.oneOff.body.split(/\n[ \t]*\n/).map((p) => p.trim()).filter(Boolean)
      .map((text) => ({ type: "paragraph", text }));
    emailData = { ...(emailData || {}), templates: { ...((emailData && emailData.templates) || {}),
      [msg.template_key]: { subject: spec.oneOff.subject, preheader: "", blocks, footer: undefined, textOverride: "" } } };
  }
  return renderEmail({ templateKey: msg.template_key, emailData, themeData, vars, data: spec.oneOff ? {} : spec.data || {}, origin: (await siteOrigin(db)), logoSrc });
}

/* Leases whose holder never reported become "uncertain". */
export async function expireLeases(db) {
  const r = await db.query(
    `UPDATE outbound_messages SET status = 'uncertain', last_error = 'lease expired without a result', updated_at = NOW()
      WHERE status = 'claimed' AND lease_until < NOW() RETURNING id, attempts`);
  for (const row of r.rows) {
    await db.query(`UPDATE outbound_attempts SET outcome = 'expired', finished_at = NOW() WHERE message_id = $1 AND attempt = $2 AND outcome IS NULL`, [row.id, row.attempts]);
  }
  return r.rows.length;
}

/* One claimed message stands down: it is recorded as suppressed, with the reason, and its sealed
 * and data material is dropped, the same as suppressWhere does for rows not yet claimed. */
async function markSuppressed(db, msg, reason) {
  await db.query(`UPDATE outbound_messages SET status = 'suppressed', suppressed_reason = $2, render_spec = render_spec - 'sealed' - 'data', updated_at = NOW() WHERE id = $1`, [msg.id, reason]);
}

/* Claim up to `max` messages. Returns { mode, messages: [{id, attempt, to, subject, html, text, ...}], touched }, where
 * `touched` counts the queued rows it changed (claimed, suppressed or failed).
 * With `inline` (a transport that attaches inline images), each message names the logo as `cid:spill-logo`
 * and the claim carries the image once: { ..., inline: { "spill-logo": { contentType, name, base64 } } }.
 * `test` is a test transport ({ account, replyTo }, mail/transports.mjs): it is given test mail only, sent
 * from its own account with replies to its plus address. Must run inside a transaction (FOR UPDATE SKIP
 * LOCKED keeps two workers apart). */
export async function claim(db, { max = 10, leaseSeconds = 120, worker = "transport", now = new Date(), capture = false, inline = false, test = null, gate = false } = {}) {
  const m = await sendingMode(db);
  const none = { mode: m.effective, messages: [], touched: 0 };
  let which;
  if (capture) {
    // The test mailbox catches everything in testing mode, except the copies made from what it caught.
    if (m.effective !== "captured") return none;
    which = "kind NOT IN ('test_copy', 'presser_copy')";
  } else if (m.effective === "captured") {
    // Testing mode. A test transport gets the copies a master admin asked for (testing.mjs) — and only
    // while the environment gate is on and sending isn't paused. The live transport gets one thing:
    // the copies addressed to whoever pressed send (testing.mjs). For those the diversion is bypassed
    // outright — no environment-gate or mail-mode condition — because the presser asked for the email
    // by pressing send; everything else stays caught.
    if (test) {
      if (!m.env || m.mode === "paused") return none;
      which = "kind = 'test_copy'";
    } else {
      which = "kind = 'presser_copy'";
    }
  } else if (m.effective === "paused") {
    return none;
  } else if (test) {
    which = "is_test AND kind NOT IN ('test_copy', 'presser_copy')";
  } else if (testTransportConfigured()) {
    // A test transport is configured: test mail is kept for it, and this transport sends real mail only.
    if (m.effective === "test") return none;
    which = "NOT is_test";
  } else {
    which = m.effective === "test" ? "is_test" : "TRUE";
  }
  /* The send pace (cadence.mjs): the transport's claim — the only caller that passes `gate` — is
   * handed nothing while the batch window is shut. Testing Mode's copies and a test transport are
   * never paced: they are not the transport's ordinary run. */
  if (gate && !capture && !test && (m.effective === "live" || m.effective === "test") && !(await gateOpen(db, now))) return none;
  const rows = (await db.query(
    `SELECT * FROM outbound_messages
      WHERE status = 'queued' AND not_before <= GREATEST($1::timestamptz, NOW()) AND ${which}
      ORDER BY not_before, created_at LIMIT $2 FOR UPDATE SKIP LOCKED`, [now, max])).rows;
  const sender = (await getSetting(db, "mail.sender", null)) || { address: CAMPUS.mail.defaultSenderAddress, name: CAMPUS.mail.defaultSenderName, plus_addressing: false };
  const out = [];
  for (const msg of rows) {
    // A reminder like one that went within reminders.gap_hours stands down (reminder-gap.mjs), then each kind's own check.
    const pre = (await tooSoon(db, msg, new Date(Math.max(now.getTime(), Date.now())))) || (hooks.preSend[msg.kind] ? await hooks.preSend[msg.kind](db, msg) : null);
    if (pre && pre.suppress) {
      await markSuppressed(db, msg, pre.suppress);
      continue;
    }
    if (pre && pre.fail) { await finalizeFailure(db, msg, pre.fail); continue; }
    let to;
    try { to = msg.kind === PRESSER_COPY_KIND ? await resolvePresser(db, msg) : await resolveRecipient(db, msg); }
    catch (e) {
      if (e.code === "recipient.inactive") {
        await markSuppressed(db, msg, "recipient account no longer active");
        continue;
      }
      await finalizeFailure(db, msg, e.code === "identity.purged" ? "Identity mapping purged" : (e.code || "recipient unavailable")); continue; }
    const attempt = msg.attempts + 1;
    const extra = hooks.dispatchVars[msg.kind] ? await hooks.dispatchVars[msg.kind](db, msg, now) : {};
    let rendered;
    try {
      rendered = msg.kind === "test_copy" || msg.kind === PRESSER_COPY_KIND
        ? await renderTestCopy(db, msg, { logoSrc: inline ? inlineLogoSrc : undefined })
        : await renderMessage(db, msg, extra, { logoSrc: inline ? inlineLogoSrc : undefined });
    } catch (e) { await finalizeFailure(db, msg, e.code === "identity.unavailable" ? "sealed link could not be opened with the current keys" : "message could not be rendered"); continue; }
    // The open-count picture (opens.mjs), for mail going to a real sender: never in the test mailbox, which the portal
    // shows. It goes in the body handed over below and nowhere else.
    const picture = capture ? "" : openPicture({ origin: await siteOrigin(db), templateKey: msg.template_key || msg.kind, isTest: !!msg.is_test });
    // Only the subject is kept: the body (which can carry a private link) goes to the transport alone.
    await db.query(
      `UPDATE outbound_messages SET status = 'claimed', attempts = $2, lease_until = $3, subject = $4, preheader = $5, html = NULL,
              text_body = NULL, rendered_at = NOW(), updated_at = NOW(), has_picture = $6 WHERE id = $1`,
      [msg.id, attempt, new Date(now.getTime() + leaseSeconds * 1000), rendered.subject, rendered.preheader, !!picture]);
    await db.query(`INSERT INTO outbound_attempts (message_id, attempt, claimed_at, worker) VALUES ($1, $2, $3, $4)`, [msg.id, attempt, now, worker]);
    const local = sender.address.split("@");
    // The recruitment stream's List-Unsubscribe header: the per-person unsubscribe link is a sealed
    // value, opened here (renderMessage above has already opened it successfully) only to hand to
    // the transport as a header. It is never stored on the row or logged.
    let headers;
    if (RECRUITMENT_MAIL_KINDS.includes(msg.kind)) {
      const sealed = msg.render_spec && msg.render_spec.sealed ? JSON.parse(openSecret(msg.render_spec.sealed)) : {};
      if (sealed.unsubscribe_link) headers = { "List-Unsubscribe": `<${sealed.unsubscribe_link}>` };
    }
    out.push({
      id: msg.id, attempt, leaseUntil: new Date(now.getTime() + leaseSeconds * 1000).toISOString(), to,
      fromName: sender.name, from: test ? test.account : sender.address,
      replyTo: test ? test.replyTo : sender.plus_addressing ? `${local[0]}+r${msg.reply_token}@${local[1]}` : sender.address,
      subject: rendered.subject, html: withPicture(rendered.html, picture), text: rendered.text, reference: msg.id, threadHint: msg.thread_hint || null,
      isTest: msg.is_test,
      ...(headers ? { headers } : {}),
    });
  }
  const touched = rows.length;
  /* A gated claim that handed mail out is the release the pace counts from. */
  if (gate && !capture && !test && out.length) await markReleased(db, now);
  return inline && out.length ? { mode: m.effective, messages: out, inline: inlineImages(out.map((x) => x.html)), touched } : { mode: m.effective, messages: out, touched };
}

/* When queued mail can next move (ms since the epoch), or null when it can move now or nothing
 * is queued. A transport's "nothing to send" holds until then. Two clocks bound the answer: a
 * message's own time (not_before) and the send pace's batch window (cadence.mjs). The answer is
 * the EARLIEST moment anything can move (audit fix F-03, 4 December 2026): mail already due
 * waits only on the window, while future mail waits for the later of its own time and the
 * window's opening. The earlier shape ignored due mail entirely and answered the later of the
 * earliest future time and the window, so one reminder set hours ahead held the transport's
 * shortcut long past the moment the due mail could have gone. */
export async function nextDue(db) {
  const due = (await db.query(`SELECT 1 FROM outbound_messages WHERE status = 'queued' AND not_before <= NOW() LIMIT 1`)).rows.length > 0;
  const r = await db.query(`SELECT MIN(not_before) AS at FROM outbound_messages WHERE status = 'queued' AND not_before > NOW()`);
  let at = r.rows[0] && r.rows[0].at ? new Date(r.rows[0].at).getTime() : null;
  const win = await nextWindowAt(db).catch(() => null);
  if (win != null) {
    at = due ? win : (at == null ? win : Math.max(at, win));
  } else if (due) {
    at = null;
  }
  return at;
}

async function finalizeFailure(db, msg, reason) {
  await db.query(`UPDATE outbound_messages SET status = 'failed', last_error = $2, updated_at = NOW() WHERE id = $1`, [msg.id, String(reason).slice(0, 300)]);
  if (hooks.onFailed[msg.kind]) await hooks.onFailed[msg.kind](db, msg, reason);
}

/* outcome: sent | failed | uncertain */
export async function recordResult(db, { id, attempt, outcome, gmailMessageId, gmailThreadId, rfcMessageId, error }) {
  const msg = (await db.query(`SELECT * FROM outbound_messages WHERE id = $1 FOR UPDATE`, [id])).rows[0];
  if (!msg) throw new SpillError("not_found", "unknown message");
  if (Number(attempt) !== msg.attempts) {
    // A late report for an older attempt: record it on the attempt, never move the message backwards.
    await db.query(`UPDATE outbound_attempts SET outcome = COALESCE(outcome, $3), finished_at = COALESCE(finished_at, NOW()), error = $4
                     WHERE message_id = $1 AND attempt = $2`, [id, attempt, outcome === "sent" ? "sent" : outcome, String(error || "").slice(0, 300)]);
    return { status: msg.status, stale: true };
  }
  if (msg.status === "sent") return { status: "sent", duplicate: true };
  const att = (await db.query(`SELECT * FROM outbound_attempts WHERE message_id = $1 AND attempt = $2`, [id, attempt])).rows[0];
  await db.query(`UPDATE outbound_attempts SET outcome = $3, finished_at = NOW(), error = $4 WHERE message_id = $1 AND attempt = $2`,
    [id, attempt, outcome, String(error || "").slice(0, 300)]);
  if (outcome === "sent") {
    const sentAt = att ? att.claimed_at : new Date();
    await db.query(
      `UPDATE outbound_messages SET status = 'sent', sent_at = $2, provider_message_id = $3, provider_thread_id = $4, rfc_message_id = $5,
              lease_until = NULL, last_error = '', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW() WHERE id = $1`,
      [id, sentAt, gmailMessageId || null, gmailThreadId || null, rfcMessageId || null]);
    if (hooks.onSent[msg.kind]) await hooks.onSent[msg.kind](db, { ...msg, sent_at: sentAt, provider_thread_id: gmailThreadId }, { claimedAt: sentAt, attempt });
    await noteMailVolume({ sent: 1 });
    return { status: "sent" };
  }
  if (outcome === "uncertain") {
    await db.query(`UPDATE outbound_messages SET status = 'uncertain', lease_until = NULL, last_error = $2, updated_at = NOW() WHERE id = $1`,
      [id, String(error || "outcome not observed").slice(0, 300)]);
    return { status: "uncertain" };
  }
  // failed: retry with backoff until MAX_ATTEMPTS, then give up and tell the owning workflow.
  if (msg.attempts >= MAX_ATTEMPTS) {
    await finalizeFailure(db, msg, error || "failed after retries");
    return { status: "failed" };
  }
  const backoffMin = retryDelayMinutes(msg.attempts);
  await db.query(`UPDATE outbound_messages SET status = 'queued', lease_until = NULL, last_error = $2, not_before = NOW() + ($3 * INTERVAL '1 minute'), updated_at = NOW() WHERE id = $1`,
    [id, String(error || "send failed").slice(0, 300), backoffMin]);
  return { status: "queued", retryInMinutes: backoffMin };
}

/* An operator (or the transport's Sent-folder search) settles an uncertain message. */
export async function reconcile(db, { id, found, gmailMessageId, gmailThreadId, rfcMessageId, actorId = null }) {
  const msg = (await db.query(`SELECT * FROM outbound_messages WHERE id = $1 FOR UPDATE`, [id])).rows[0];
  if (!msg) throw new SpillError("not_found", "unknown message");
  if (msg.status !== "uncertain") throw new SpillError("request.invalid", "message is not awaiting reconciliation");
  const att = (await db.query(`SELECT * FROM outbound_attempts WHERE message_id = $1 ORDER BY attempt DESC LIMIT 1`, [id])).rows[0];
  if (found) {
    await db.query(`UPDATE outbound_attempts SET outcome = 'reconciled_sent', finished_at = NOW() WHERE id = $1`, [att.id]);
    await db.query(`UPDATE outbound_messages SET status = 'sent', sent_at = $2, render_spec = render_spec - 'sealed' - 'data', provider_message_id = COALESCE($3, provider_message_id),
                       provider_thread_id = COALESCE($4, provider_thread_id), rfc_message_id = COALESCE($5, rfc_message_id), updated_at = NOW() WHERE id = $1`,
      [id, att.claimed_at, gmailMessageId || null, gmailThreadId || null, rfcMessageId || null]);
    if (hooks.onSent[msg.kind]) await hooks.onSent[msg.kind](db, { ...msg, sent_at: att.claimed_at, provider_thread_id: gmailThreadId }, { claimedAt: att.claimed_at, attempt: att.attempt });
    await noteMailVolume({ sent: 1 });
  } else {
    await db.query(`UPDATE outbound_attempts SET outcome = 'reconciled_unsent', finished_at = NOW() WHERE id = $1`, [att.id]);
    await db.query(`UPDATE outbound_messages SET status = 'queued', not_before = NOW(), updated_at = NOW() WHERE id = $1`, [id]);
    await noteMailVolume({ queued: 1 });
    await noteMailQueued(db);
  }
  await audit(db, { actorId, actorKind: actorId ? "person" : "service", action: "mail.reconciled", targetType: "outbound", targetId: id, details: { found: !!found } });
  return { status: found ? "sent" : "queued" };
}

/* Operator: try a failed message again (same message, same dedupe key — never a second copy). */
export async function retryFailed(db, id, actorId) {
  const r = await db.query(`UPDATE outbound_messages SET status = 'queued', not_before = NOW(), last_error = '', updated_at = NOW()
                             WHERE id = $1 AND status = 'failed' RETURNING kind`, [id]);
  if (!r.rows.length) throw new SpillError("request.invalid", "only a failed message can be retried");
  await audit(db, { actorId, action: "mail.retry", targetType: "outbound", targetId: id });
  await noteMailVolume({ queued: 1 });
  await noteMailQueued(db);
}

/* Try a bounced message again: it was accepted once, then the delivery notice came back, so the
 * row stands at 'sent' with the bounce as delivery evidence. The SAME row goes back to queued and
 * the evidence clears — a new attempt starts clean, and the dedupe key still allows only this one
 * copy. The caller owns any state that has to move with the retry (for a final response, the
 * package and the SPILL: domain/packages.mjs › retryFailedSend). */
export async function requeueBounced(db, id, actorId) {
  const r = await db.query(`UPDATE outbound_messages SET status = 'queued', not_before = NOW(), last_error = '', delivery_status = 'unknown', delivery_detail = '', updated_at = NOW()
                             WHERE id = $1 AND status = 'sent' AND delivery_status = 'bounced' RETURNING kind`, [id]);
  if (!r.rows.length) throw new SpillError("request.invalid", "only a bounced message can be retried this way");
  await audit(db, { actorId, action: "mail.retry", targetType: "outbound", targetId: id });
  await noteMailVolume({ queued: 1 });
  await noteMailQueued(db);
}

/* Send now (the owner, 10 October 2026: "an option to immediately send an email, or manually push an email
 * to be sent out in the mail queue"): a queued message's time becomes now, so the Mail Transport takes it on
 * its next run — and the press wakes the on-demand transport at once (mail/wake.mjs, 13 December
 * 2026), there being no timer left to take it. Everything a send checks still applies when it is taken: sending mode,
 * testing mode, a SPILL that was flagged or finished. The press also opens the batch window
 * (cadence.mjs, openWindowNow): while the window is shut the transport's gated claim hands out
 * nothing, so without the opening this press would still wait on the pace — Send Now must make
 * the mail go now (audit fix F-04, 4 December 2026). Returns the sending mode, so the screen can
 * say when it will really go. */
export async function sendNow(db, id, actorId) {
  const r = await db.query(`UPDATE outbound_messages SET not_before = LEAST(not_before, NOW()), updated_at = NOW()
                             WHERE id = $1 AND status = 'queued' RETURNING kind`, [id]);
  if (!r.rows.length) throw new SpillError("mail.not_queued", "only a queued message can be sent now");
  await openWindowNow(db);
  await audit(db, { actorId, action: "mail.send_now", targetType: "outbound", targetId: id, details: { kind: r.rows[0].kind } });
  await wakeMailTransportNow({ db, count: 1 });
  return { mode: (await sendingMode(db)).effective };
}

/* Send All on the mail queue (the owner, 11 October 2026: "a button to cancel all, or send all"): every one of `ids`
 * still queued becomes due now. Held mail is never released here (workflow review S2, 3 December
 * 2026): held.release is the one release path, so a held ID in the list is left held, untouched —
 * `released` in the reply is kept for the screen's wording and is always 0. The rest are left as
 * they are. When the press made anything due it opens the batch window too, like the per-row
 * press (audit fix F-04, 4 December 2026). Returns how many and the sending mode. */
export async function sendNowMany(db, ids, actorId) {
  const list = [...new Set((ids || []).map(String))].slice(0, 500);
  const r = await db.query(
    `UPDATE outbound_messages SET status = 'queued', not_before = LEAST(not_before, NOW()), updated_at = NOW()
      WHERE id = ANY($1::text[]) AND status = 'queued' RETURNING id, kind`, [list]);
  if (r.rows.length) {
    await openWindowNow(db);
    await audit(db, { actorId, action: "mail.send_now", details: { count: r.rows.length, released: 0, kinds: [...new Set(r.rows.map((x) => x.kind))] } });
    await wakeMailTransportNow({ db, count: r.rows.length });
  }
  return { sent: r.rows.length, released: 0, ids: r.rows.map((x) => x.id), mode: (await sendingMode(db)).effective };
}

/* Send Now on the Mail Queue (Nicholas, 3 December 2026): the batch window opens, so the mail
 * that is due and waiting on the pace goes on the transport's next claim — through the same
 * claim, with the same pre-send checks; the press also wakes the on-demand transport at once
 * (mail/wake.mjs, 13 December 2026). Mail scheduled for
 * later keeps its time (audit fix F-04, 4 December 2026): a reminder set for next week is not
 * waiting on the pace, and an earlier shape of this press rewrote every queued row's time to
 * now, dragging future mail in with the waiting mail. Held mail is not flushed either: it waits
 * for a person, and Release stays the one action that lets it go. Returns how many emails were
 * waiting on the pace and the sending mode, so the screen says when they go. */
export async function flushQueue(db, actorId) {
  const r = await db.query(
    `UPDATE outbound_messages SET not_before = LEAST(not_before, NOW()), updated_at = NOW()
      WHERE status = 'queued' AND not_before <= NOW() RETURNING id`);
  await openWindowNow(db);
  if (r.rows.length) {
    await audit(db, { actorId, action: "mail.send_now", details: { count: r.rows.length, all: true } });
    await wakeMailTransportNow({ db, count: r.rows.length });
  }
  return { sent: r.rows.length, mode: (await sendingMode(db)).effective };
}

/* Held mail let go: 'queued' again, keeping the time it was made for (a reminder for next week still waits for
 * next week). `ids` are the emails to release, or null for every held email `where` allows (a SQL condition on m,
 * the caller's own scope). Returns how many were released and the sending mode, so the screen says when they go. */
export async function releaseHeld(db, actorId, { ids = null, where = "TRUE", params = [] } = {}) {
  const list = ids ? [...new Set(ids.map(String))].slice(0, 500) : null;
  const n = params.length;
  const r = await db.query(
    `UPDATE outbound_messages m SET status = 'queued', released_at = NOW(), released_by = $${n + 1}, updated_at = NOW()
      WHERE m.status = 'held' AND (${where}) AND ($${n + 2}::text[] IS NULL OR m.id = ANY($${n + 2}::text[])) RETURNING m.id, m.kind, m.not_before`,
    [...params, actorId, list]);
  if (r.rows.length) {
    await audit(db, { actorId, action: "mail.release", details: { count: r.rows.length, kinds: [...new Set(r.rows.map((x) => x.kind))] } });
    await noteMailVolume({ queued: r.rows.length });
    // Only the released rows that are due now count towards the wake's trigger (mail/wake.mjs):
    // a reminder let go early for next week must not fire — or close — a batch today.
    const dueNow = r.rows.filter((x) => !(new Date(x.not_before).getTime() > Date.now())).length;
    if (dueNow > 0) await noteMailQueued(db, { add: dueNow });
  }
  return { released: r.rows.length, ids: r.rows.map((x) => x.id), mode: (await sendingMode(db)).effective };
}

/* Held mail thrown away: cancelled, as Cancel does to a queued email. `ids`, or every held email `where` allows when
 * `all` is true (Discard All); neither discards nothing. */
export async function discardHeld(db, actorId, { ids = null, all = false, where = "TRUE", params = [] }) {
  const list = all ? null : [...new Set((ids || []).map(String))].slice(0, 500);
  if (list && !list.length) return { discarded: 0, ids: [] };
  const n = params.length;
  const r = await db.query(
    `UPDATE outbound_messages m SET status = 'cancelled', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW()
      WHERE m.status = 'held' AND (${where}) AND ($${n + 1}::text[] IS NULL OR m.id = ANY($${n + 1}::text[])) RETURNING m.id`, [...params, list]);
  if (r.rows.length) await audit(db, { actorId, action: "mail.discard_held", details: { count: r.rows.length } });
  return { discarded: r.rows.length, ids: r.rows.map((x) => x.id) };
}

export async function cancelMessage(db, id, actorId) {
  const k = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [id])).rows[0];
  // A final response is stopped only through its SPILL (abandon), which also resets the case.
  if (k && k.kind === "final_response") throw new SpillError("request.invalid", "abandon a final response from its SPILL");
  const r = await db.query(`UPDATE outbound_messages SET status = 'cancelled', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW() WHERE id = $1 AND status IN ('queued','failed') RETURNING id`, [id]);
  if (!r.rows.length) throw new SpillError("request.invalid", "only a queued or failed message can be cancelled");
  await audit(db, { actorId, action: "mail.cancel", targetType: "outbound", targetId: id });
}

/* Cancel All: every one of `ids` that can still be stopped. A final response is skipped, as Cancel refuses it, and
 * counted, so the screen can say where it is stopped instead. Held mail is not cancelled here
 * either (workflow review S2): held mail is discarded only through held.discard, its scoped path. */
export async function cancelMany(db, ids, actorId) {
  const list = [...new Set((ids || []).map(String))].slice(0, 500);
  const r = await db.query(`UPDATE outbound_messages SET status = 'cancelled', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW()
                             WHERE id = ANY($1::text[]) AND status IN ('queued','failed') AND kind <> 'final_response' RETURNING id`, [list]);
  const skipped = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE id = ANY($1::text[]) AND status IN ('queued','failed') AND kind = 'final_response'`, [list])).rows[0].n;
  if (r.rows.length) await audit(db, { actorId, action: "mail.cancel", details: { count: r.rows.length } });
  return { cancelled: r.rows.length, skipped, ids: r.rows.map((x) => x.id) };
}

/* Delivery evidence (bounce/delay notices found in the mailbox) — separate from acceptance. Returns the
 * matched messages; what a bounce means for a SPILL is decided by domain/inbound.mjs (applyBounce). */
export async function recordBounce(db, { reference, rfcMessageId, kind, detail }) {
  const r = await db.query(
    `UPDATE outbound_messages SET delivery_status = $3, delivery_detail = $4, updated_at = NOW()
      WHERE (id = $1 OR ($2::text IS NOT NULL AND rfc_message_id = $2)) AND status = 'sent' RETURNING id, kind, case_id`,
    [reference || "", rfcMessageId || null, kind === "delay" ? "delayed" : "bounced", String(detail || "").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[address]").slice(0, 300)]);
  return r.rows;
}
