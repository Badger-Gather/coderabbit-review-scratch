/* invites.mjs — ACCOUNT INVITATIONS. 21 October 2026 (INVITE-21OCT), and the sending rule of 23 October 2026.
 *
 * His request of 21 October 2026: "I want in the add person on Badger Supports Connect to have the staff member fill
 * out an onboarding link, the director fills out permission information and sends the staff member either a link or an
 * automated email to fill out the forms to make the intranet account." And of 23 October (INVITE-EMAIL-SETTING): "build
 * this as a setting". The rules both halves share are netlify/lib/invitecore.mjs; the table is migration 034; the
 * person's page is repo/invite.html; the Mock's twin of every action here is in repo/assets/js/app.js under the same names.
 *
 * NOTHING IS MADE UNTIL THE PERSON FINISHES. An invitation is a row in account_invites and nothing else: no row in
 * people, no credential, no session for the address. finishInvite makes the account through the roster import's own
 * path (netlify/actions/people.mjs), so an invited account obeys every rule an uploaded one does, then sets the password
 * the person chose, records their acceptance of the privacy notice, closes the invitation and hands back a session.
 *
 * ONLY THE HASH IS STORED. The token is 32 random bytes in the link's #t=; account_invites keeps its SHA-256, so a copy
 * of the table opens nothing. The link itself appears in exactly two places: the director's screen, in the reply to
 * the press that made it, and the invitation email's button. It is never in `_log`, so Change History never holds one,
 * and an invitation email is shown only to a super admin, under Pending Invites, and cleared once it has gone.
 *
 * APPROVE (APPLICATION-FORMS-24OCT, 24 October 2026). Website Forms' Approve on a staff or volunteer application is
 * adminInviteCreate with `application`: the same invitation, always a Member, with the fields the application fixes
 * (invitecore.mjs, invFromApplication) and the pronouns and phone it carried in `prefill`, which the person's page shows
 * filled in for them to keep or change. Only someone who may read that application approves it. source_ref keeps the
 * application's ref, so the opened application lists its invitations.
 *
 * THERE IS NO 'opened' STATE. Opening the link is being shown something; the standing rule writes a flag only when
 * somebody acts (CLAUDE.md rule 5). inviteOpen writes nothing.
 *
 * THE SENDING RULE (kv `invite_settings`, a super admin's to set): "director" queues Email the Invite as approved,
 * from directors@badgersupports.org; "super" queues it for a super admin's review. Until one has chosen it is "super".
 * Once the invitation email has gone, its reminders and the welcome follow without another review. Copy the Link
 * works under both. The words are kv `invite_mail_words`. Both keys are written literally here, for p11_siteroll.
 */

import { hiringInviteCompleted, hiringApplicationDecision, hiringBeginInviteFinish, hiringEndInviteFinish } from "./hiring.mjs";
import crypto from "node:crypto";
import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { kvGet, kvSet, shortId, shownName, PHOTO_MAX_CHARS, PHOTO_LARGE_MAX_CHARS, portraitUploadOf, writeProfilePhoto, isSuperTier } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { mailIsAddress } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import {
  INV_REMIND_DAYS, INV_TIERS, INV_HOW, INV_KINDS, INV_TOKEN_RE, INV_PASSWORD_MIN, INV_DIRECTOR_FIELDS,
  invPersonKeys, INV_TEXT, INV_SEND, INV_SEND_WORDS, invSendOf, invCanInvite, invMaskAddress, invInviteLink,
  invExpiresAt, invUntilWords, invRemindAt, invCleanWords, invMergeWords, invWordsLog, invSample, invMailRender,
  INV_APP_AS, invAppAs, invFromApplication,
} from "../lib/invitecore.mjs";
import { setOwnPassword } from "../lib/auth.mjs";
import { recordAcceptance, currentNoticeVersion } from "../lib/notice.mjs";
import { recordServiceWrite } from "../lib/editlog.mjs";
import { FIELDS } from "../lib/fields.mjs";
import { CHOICE_KEY, choiceList, choiceMatch, choiceClosed } from "../lib/choices.mjs";
import { socialUrlOf } from "../lib/weburl.mjs";
import { isEmailOwner, OPENS_MSG } from "./opens.mjs";
import { photoUploadOf } from "./spill.mjs";
import { peopleRoutes, msgInviteExists } from "./people.mjs";
import { approveMail } from "./mail.mjs";
import { applicationForInvite } from "./publicsite.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const iso = (v) => (v ? new Date(v).toISOString() : "");
const hashOf = (t) => crypto.createHash("sha256").update("invite:" + t).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");
const INVITE_ID_RE = /^inv-[0-9a-f]{12}$/;

const MSG = {
  address: () => fmt("srv:inv:address", "Unable to Invite. Enter the email address the account will be."),
  hasAccount: (address) => fmt("srv:inv:has-account", "Unable to Invite. {address} already has an account.", { address }),
  open: (address) => fmt("srv:inv:open", "Unable to Invite. {address} already has an invitation waiting. Find it under Pending Invites.", { address }),
  tier: () => fmt("srv:inv:tier", "Unable to Invite. Choose Member or Director."),
  director: () => fmt("srv:inv:director", "Unable to Invite. Only a super admin can invite a director."),
  how: () => fmt("srv:inv:how", "Unable to Invite. Choose Email the Invite or Copy the Link."),
  appTier: () => fmt("srv:inv:app-tier", "Unable to Invite. An approved application is invited as a Member."),
  appAs: () => fmt("srv:inv:app-as", "Unable to Invite. Choose Staff or Volunteer."),
  none: () => fmt("srv:inv:none", "That invitation is not on the site. Reload the page."),
  gone: () => fmt("srv:inv:gone", "That invitation was already finished or cancelled. Reload the page."),
  act: () => fmt("srv:inv:act", "Unable to Continue. Choose Resend, Email Instead, Copy New Link, Cancel or Invite Again."),
  superOnly: () => fmt("srv:inv:super-only", "Only a super admin can do that."),
  sendChoice: () => fmt("srv:inv:send-choice", "Unable to Save. Choose Director's press or Super admin approves."),
  nothingToSend: () => fmt("srv:inv:nothing-to-send", "Unable to Send. That invitation has no email waiting."),
  words: (p, n, tag) => ({
    empty: fmt("srv:inv:w-empty", "Unable to Save. Nothing was changed."),
    key: fmt("srv:inv:w-key", "Unable to Save. That is not part of an invitation email."),
    type: fmt("srv:inv:w-type", "Unable to Save. Enter words."),
    long: fmt("srv:inv:w-long", "Unable to Save. That part can be at most {n} characters.", { n }),
    var: fmt("srv:inv:w-var", "Unable to Save. {tag} cannot be filled in there.", { tag }),
    need: fmt("srv:inv:w-need", "Unable to Save. That part has to keep {tag}.", { tag }),
  }[p] || fmt("srv:inv:w-other", "Unable to Save. Check the email words and try again.")),
  wordsKind: () => fmt("srv:inv:words-kind", "Unable to Send. Choose one of the invitation emails."),
  /* Said to the person the invitation is for. */
  badLink: () => fmt("srv:inv:bad-link", "This link is not working. It may have been replaced by a newer one — use the newest email or link you were sent, or ask the director who invited you."),
  expired: () => fmt("srv:inv:expired", "This invitation has expired. Ask the director who invited you to send a new one."),
  cancelled: () => fmt("srv:inv:cancelled", "This invitation was cancelled. Ask the director who invited you if you think that is a mistake."),
  completed: () => fmt("srv:inv:completed", "This invitation has already been used to make an account. Sign in instead."),
  held: () => fmt("srv:inv:held", "This invitation is waiting for a super admin to confirm it. Nothing was made."),
  /* Why it waits, as Pending Invites shows it to a super admin. */
  heldLost: () => fmt("srv:inv:held-lost", "The person who invited them can no longer give this permission."),
  heldGone: () => fmt("srv:inv:held-gone", "The account that sent this invitation is no longer on the site."),
  password: (n) => fmt("srv:inv:password", "Unable to Create Your Account. Choose a password of at least {n} characters.", { n }),
  long: (label, n) => fmt("srv:inv:long", "Unable to Create Your Account. {label} can be at most {n} characters.", { label, n }),
  photo: () => fmt("srv:inv:photo", "Unable to Create Your Account. That photo could not be used. Choose a JPEG or PNG, or leave it out."),
  failed: () => fmt("srv:inv:failed", "Unable to Create Your Account. Nothing was made. Try again, or ask the director who invited you."),
  badIg: () => fmt("srv:links:bad-ig", "Unable to Save. That is not an Instagram handle or profile address."),
  badLi: () => fmt("srv:links:bad-li", "Unable to Save. That is not a LinkedIn profile address."),
};

/* The import's two private helpers, the same words: an off-list choice is refused here, where the import would only
   leave it out (netlify/actions/people.mjs, choiceStore / choiceRefusal). */
async function choiceStore() {
  const stored = await kvGet(CHOICE_KEY, {});
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}
function choiceRefusal(field, stored) {
  const choices = choiceList(field, stored).filter((c) => !c.off).map((c) => c.l).join(", ");
  return fmt("srv:people:choice-refused", "Unable to Save. Choose {label} from its list: {choices}.", { label: field.label, choices });
}
const fieldOf = (key) => FIELDS.find((f) => f.key === key) || { key, label: key };
async function nameMap(usernames) {
  const want = [...new Set(usernames.filter(Boolean))];
  const out = new Map();
  if (!want.length) return out;
  for (const r of await sql`SELECT username, name FROM people WHERE username = ANY(${want})`) out.set(r.username, shownName(r.name || ""));
  return out;
}
function wordsProblem(m) {
  return MSG.words(m.problem, INV_TEXT[m.key] ? INV_TEXT[m.key].max : 0, "{" + m.name + "}");
}
const lapsed = (r) => r.state === "sent" && new Date(r.expires_at).getTime() <= Date.now();
const stateOf = (r) => (lapsed(r) ? "expired" : r.state);

export async function invWords() { return invCleanWords(await kvGet("invite_mail_words", null)); }
async function sendRule() {
  const send = invSendOf(await kvGet("invite_settings", null));
  return { send, words: INV_SEND_WORDS[send] };
}

/* The test email Admin › Email Senders sends a super admin (mail.mjs adminInviteWordsTest). */
export async function invTestEmail(body, me) {
  const kind = String((body && body.kind) || "");
  if (INV_KINDS.indexOf(kind) === -1) return { error: MSG.wordsKind() };
  let words = await invWords();
  if (body && body.words) {
    const m = invMergeWords(words, body.words);
    if (m.problem) return { error: wordsProblem(m) };
    words = m.words;
  }
  const mail = invMailRender(kind, invSample(kind, me, Date.now()), { words, test: true });
  return { mail, replyTo: VOL_SENDER, fromName: VOL_FROM_NAME };
}

/* THE SENDER. Only the Apps Script sender that runs AS directors@, version 2 or later, takes an invitation email. */
export function invSenderOk(who) {
  return !!who && Number(who.version) >= 2 && String(who.account || "").trim().toLowerCase() === VOL_SENDER;
}
/* Approved, due invitation emails whose invitation is still open on the same link. One whose invitation closed, ran
   out or got a newer link is removed and its words cleared; one whose inviter is inactive waits. */
export async function invClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  return asMaintenance(async () => {
    const rows = await sql`SELECT o.id, o.meta, i.state AS istate, i.expires_at, i.links, p.active
      FROM mail_outbox o LEFT JOIN account_invites i ON i.id = o.ref_invite LEFT JOIN people p ON p.username = o.username
      WHERE o.kind = ANY(${INV_KINDS}) AND o.state = 'approved' AND o.held_at IS NULL AND COALESCE(o.send_after, o.created_at) <= NOW()
      ORDER BY COALESCE(o.send_after, o.created_at) LIMIT ${lim * 4}`;
    const keep = [], dead = [];
    for (const r of rows) {
      const live = r.istate === "sent" && r.expires_at && new Date(r.expires_at).getTime() > Date.now() &&
        Number((r.meta || {}).links) === Number(r.links);
      if (!live) dead.push(r.id);
      else if (r.active !== false) keep.push(r.id);
    }
    if (dead.length) {
      await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = 'invitation closed', html = '', body = '',
        meta = meta || '{"removedBy":"system"}'::jsonb WHERE id = ANY(${dead}) AND state = 'approved'`;
    }
    return keep.slice(0, lim);
  });
}
async function closeInviteMail(inviteId, why) {
  return sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why}, html = '', body = '',
    meta = meta || '{"removedBy":"system"}'::jsonb
    WHERE ref_invite = ${inviteId} AND state IN ('pending', 'approved', 'failed') RETURNING id`;
}
/* The invitation and its two reminders, drawn now with the live link, under the sending rule in force now. */
async function queueInvMail(inv, token, inviterName) {
  const words = await invWords();
  const { send } = await sendRule();
  const d = { person: { name: inv.name, address: inv.username }, inviter: { name: inviterName }, link: invInviteLink(token),
    expiresAt: iso(inv.expires_at), replyTo: VOL_SENDER };
  const ends = new Date(inv.expires_at).getTime();
  const parts = [["invite", "inv_invite", new Date().toISOString()]]
    .concat(INV_REMIND_DAYS.map((n) => ["r" + n, "inv_remind", invRemindAt(iso(inv.link_at), n)]));
  let queued = 0;
  for (const [tag, kind, at] of parts) {
    if (!at || Date.parse(at) >= ends) continue;
    const m = invMailRender(kind, d, { words });
    const id = "m-" + shortId(12);
    const meta = JSON.stringify({ links: inv.links, part: tag });
    const dedupe = "inv:" + inv.id + ":" + inv.links + ":" + tag;
    const rows = send === "director"
      ? await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
          ref_invite, meta, dedupe_key, reply_to, from_name, subject, html, body)
          VALUES (${id}, ${kind}, ${inv.created_by}, ${inv.username}, 'approved', ${inv.created_by}, ${inv.created_by}, NOW(),
          ${at}::timestamptz, ${inv.id}, ${meta}::jsonb, ${dedupe}, ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`
      : await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, send_after,
          ref_invite, meta, dedupe_key, reply_to, from_name, subject, html, body)
          VALUES (${id}, ${kind}, ${inv.created_by}, ${inv.username}, 'pending', ${inv.created_by},
          ${at}::timestamptz, ${inv.id}, ${meta}::jsonb, ${dedupe}, ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    queued += rows.length;
  }
  if (queued && send === "director") await wakeMailSender(queued);
  return { queued, send };
}

/* What the director set, as the import's cells would hold it. Closed choices are matched to their list, and refused
   when off it. Answers { payload } or { error }. */
async function directorPayload(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const stored = await choiceStore();
  const payload = {};
  for (const key of INV_DIRECTOR_FIELDS) {
    if (key === "tier" || src[key] == null) continue;
    const f = fieldOf(key);
    let v = plain(String(src[key]), 400).trim();
    if (v && choiceClosed(f)) {
      const m = choiceMatch(f, v, stored);
      if (m === null) return { error: choiceRefusal(f, stored) };
      v = m;
    }
    if (v) payload[key] = v;
  }
  return { payload };
}
async function makeInvite({ address, name, tier, how, payload, actor, prev = "", source = "add_account", sourceRef = "", prefill = {} }) {
  const token = newToken();
  const id = "inv-" + shortId(12);
  const [inv] = await sql`INSERT INTO account_invites (id, prev, username, name, tier, payload, source, source_ref, how, token_hash,
      created_by, expires_at, prefill)
    VALUES (${id}, ${prev}, ${address}, ${name}, ${tier}, ${JSON.stringify(payload)}::jsonb, ${source}, ${sourceRef}, ${how},
      ${hashOf(token)}, ${actor}, ${invExpiresAt(Date.now())}::timestamptz, ${JSON.stringify(prefill || {})}::jsonb) RETURNING *`;
  return { inv, token };
}
async function inviterName(u) {
  return (await nameMap([u])).get(u) || "";
}
function shown(r, names, mail) {
  return {
    id: r.id, prev: r.prev, username: r.username, name: r.name, tier: r.tier, how: r.how, source: r.source,
    state: stateOf(r), links: r.links, payload: r.payload || {},
    createdBy: r.created_by, createdByName: names.get(r.created_by) || "", createdAt: iso(r.created_at),
    linkAt: iso(r.link_at), expiresAt: iso(r.expires_at), until: invUntilWords(iso(r.expires_at)),
    heldAt: iso(r.held_at), heldWhy: r.held_why, completedAt: iso(r.completed_at),
    cancelledAt: iso(r.cancelled_at), cancelledBy: r.cancelled_by, releasedBy: r.released_by,
    ...(mail ? { mail } : {}),
  };
}
export const canSeeInvite = (session, r) => isSuperTier(session.t) || r.created_by === session.u || r.tier === "member";
const canSee = canSeeInvite;

/* THE PERSON FINISHING. Called by api.mjs's public inviteFinish route, which opens the session. Answers
   { ok, username, tier, person } or { ok:false, error }. */
export async function finishInvite({ token, password, fields, photo, portrait, ip = "", userAgent = "" }) {
  const t = String(token || "");
  if (!INV_TOKEN_RE.test(t)) return no(MSG.badLink());
  const [inv] = await sql`SELECT * FROM account_invites WHERE token_hash = ${hashOf(t)}`;
  if (!inv) return no(MSG.badLink());
  if (inv.state === "completed") return no(MSG.completed());
  if (inv.state === "cancelled") return no(MSG.cancelled());
  if (inv.state === "held") return no(MSG.held());
  if (inv.state === "expired" || lapsed(inv)) return no(MSG.expired());
  const finishGuard = inv.source_ref ? await hiringBeginInviteFinish(inv.id) : { ok: true };
  if (!finishGuard.ok) return no(fmt("srv:inv:hiring-finish-held", "Unable to Create Your Account. The application is being reviewed. Contact the hiring team."));
  try {
  /* THE TIER, ASKED AGAIN: whoever invited them (or released the hold) must still be able to give this permission. */
  const actor = inv.released_by || inv.created_by;
  const [who] = await sql`SELECT username, tier, active FROM people WHERE username = ${actor}`;
  if (!who || who.active === false || !invCanInvite(who.tier, inv.tier)) {
    await sql`UPDATE account_invites SET state = 'held', held_at = NOW(),
      held_why = ${who ? MSG.heldLost() : MSG.heldGone()}
      WHERE id = ${inv.id} AND state = 'sent'`;
    return no(MSG.held());
  }
  const [had] = await sql`SELECT username FROM people WHERE lower(username) = ${inv.username.toLowerCase()}`;
  if (had) return no(msgInviteExists());
  const pw = String(password || "");
  if (pw.length < INV_PASSWORD_MIN) return no(MSG.password(INV_PASSWORD_MIN));
  const src = fields && typeof fields === "object" && !Array.isArray(fields) ? fields : {};
  const stored = await choiceStore();
  const mine = {};
  for (const key of invPersonKeys(inv.payload)) {
    if (src[key] == null) continue;
    const f = fieldOf(key), max = key === "bio" ? 4000 : 400;
    const raw = String(src[key]).trim();
    if (raw.length > max) return no(MSG.long(f.label, max));
    let v = plain(raw, max).trim();
    if (!v) continue;
    if (choiceClosed(f)) {
      const m = choiceMatch(f, v, stored);
      if (m === null) return no(choiceRefusal(f, stored));
      v = m;
    }
    if (key === "instagram" && socialUrlOf(key, v) == null) return no(MSG.badIg());
    if (key === "linkedin" && socialUrlOf(key, v) == null) return no(MSG.badLi());
    mine[key] = v;
  }
  let pic = null;
  if (photo) {
    pic = photoUploadOf(photo);
    if (!pic || pic.length > PHOTO_MAX_CHARS) return no(MSG.photo());
  }
  if (portrait && (!pic || !portraitUploadOf(portrait))) return no(MSG.photo());
  /* THE ACCOUNT, through the import: Email, the director's cells, the person's, Active and Permission. No password
     column, so the import writes no credential; setOwnPassword below writes the person's own. */
  const cells = [[fieldOf("username").label, inv.username]];
  for (const [k, v] of Object.entries(inv.payload || {})) cells.push([fieldOf(k).label, v]);
  for (const [k, v] of Object.entries(mine)) cells.push([fieldOf(k).label, v]);
  cells.push([fieldOf("active").label, "TRUE"], [fieldOf("tier").label, inv.tier]);
  const q = (s) => (/[",\r\n]/.test(String(s)) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s));
  const csv = cells.map((c) => q(c[0])).join(",") + "\n" + cells.map((c) => q(c[1])).join(",") + "\n";
  const session = { u: actor, t: who.tier };
  const invite = { insertOnly: true, chosen: true };
  const imp = peopleRoutes.adminImportPeople;
  const look = await imp.run({ body: { csv }, session, invite });
  const rejected = look && (Array.isArray(look.rejected) ? look.rejected.length : Number(look.rejected || 0));
  if (!look || !look.ok || Number(look.created) !== 1 || rejected || Number(look.permissionsIgnored || 0)) {
    return no((look && !look.ok && look.error) || MSG.failed());
  }
  const claimed = await sql`UPDATE account_invites SET state = 'completed', completed_at = NOW(), closed_at = NOW()
    WHERE id = ${inv.id} AND state = 'sent' AND expires_at > NOW() RETURNING id`;
  if (!claimed.length) return no(MSG.badLink());
  const username = inv.username.toLowerCase();
  const put = await imp.run({ body: { csv, apply: true, only: [username] }, session, invite });
  if (!put || !put.ok || !Number(put.imported)) {
    await sql`UPDATE account_invites SET state = 'sent', completed_at = NULL, closed_at = NULL WHERE id = ${inv.id}`;
    return no((put && !put.ok && put.error) || MSG.failed());
  }
  await setOwnPassword(username, pw);
  if (pic) {
    await writeProfilePhoto(username, pic, portrait || "");
    await asMaintenance(() => sql`UPDATE people SET updated_at = NOW() WHERE username = ${username}`);
    /* Tell the public website the new account's photo is there — by a dynamic import, as
       spill.mjs reaches the same note: public.mjs stands in a static loop that runs through
       this file (public → formwords → publicsite → hiring → invites), and a static import
       from here lets evaluation reach formwords before publicsite has initialised. */
    try { await (await import("./public.mjs")).noteTeamPhoto(username); } catch { /* the account is made; the website's freshness window bounds the rest */ }
  }
  /* THE WELCOME goes the way the invitation went: if its email went, the welcome follows without another review. */
  const went = await sql`SELECT approved_by FROM mail_outbox WHERE ref_invite = ${inv.id} AND kind = 'inv_invite'
    AND state IN ('approved', 'sending', 'sent') ORDER BY created_at DESC LIMIT 1`;
  const ids = (put.welcomes && put.welcomes.ids) || [];
  if (went.length && ids.length) await approveMail(ids, went[0].approved_by || inv.created_by);
  await recordAcceptance({ username, ip, userAgent });
  await closeInviteMail(inv.id, "invitation finished");
  await hiringInviteCompleted({ id: inv.id, source_ref: inv.source_ref, username });
  const [person] = await sql`SELECT * FROM people WHERE username = ${username}`;
  await recordServiceWrite({ actor: username, name: shownName((person && person.name) || inv.name || ""), action: "inviteFinish",
    target: username, summary: "finished an invitation", prev: { state: "sent" }, next: { state: "completed", tier: inv.tier } });
  return ok({ username, tier: inv.tier, person });
  } finally {
    if (finishGuard.reservation) await hiringEndInviteFinish(inv.id, finishGuard.reservation);
  }
}

export const inviteRoutes = {
  /* WHO LETS AN INVITATION EMAIL GO. Read with no `settings`; a super admin's choice otherwise. */
  adminInviteSettings: {
    tier: "super", async run({ body, session }) {
    const raw = await kvGet("invite_settings", null);
    const was = invSendOf(raw);
    const view = (r) => ({ send: invSendOf(r), chosen: !!(r && r.send), changedBy: (r && r.changedBy) || "", changedAt: (r && r.changedAt) || "" });
    const reply = (r, extra) => ok({ settings: view(r), choices: INV_SEND, words: INV_SEND_WORDS, ...extra });
    if (!body || body.settings == null) return reply(raw);
    const send = body.settings && body.settings.send;
    if (INV_SEND.indexOf(send) === -1) return no(MSG.sendChoice());
    if (raw && raw.send === send) return reply(raw);
    const next = { send, changedBy: session.u, changedAt: new Date().toISOString() };
    await kvSet("invite_settings", next);
    return reply(next, { _log: { target: "invite_settings", prev: { send: raw && raw.send ? was : null }, next: { send } } });
  } },
  adminInviteWords: {
    tier: "super", async run({ body }) {
    const was = await invWords();
    if (!body || body.words == null) return ok({ stored: was });
    const m = invMergeWords(was, body.words);
    if (m.problem) return no(wordsProblem(m));
    await kvSet("invite_mail_words", m.words);
    const log = invWordsLog(was, m.words, body.words);
    return ok({ stored: m.words, _log: { target: "invite_mail_words", prev: log.prev, next: log.next } });
  } },
  adminInviteCreate: {
    tier: "admin", async run({ body, session }) {
    const b = body || {};
    const address = String(b.username || b.address || "").trim().toLowerCase();
    if (!mailIsAddress(address)) return no(MSG.address());
    const tier = String(b.tier || "member");
    if (INV_TIERS.indexOf(tier) === -1) return no(MSG.tier());
    if (!invCanInvite(session.t, tier)) return no(MSG.director());
    /* APPROVE (APPLICATION-FORMS-24OCT). Only someone who may read the application approves it
       (netlify/actions/publicsite.mjs, applicationForInvite), always as a Member, and the fields the application
       fixes are fixed here whatever the screen sent: a volunteer answer is a Volunteer at role level Volunteer, a
       staff answer is Staff or Volunteer as the director chose. The director's address, name and other fields stand. */
    let app = null;
    if (b.application != null) {
      const found = await applicationForInvite(session, b.application);
      if (found.error) return no(found.error);
      if (tier !== "member") return no(MSG.appTier());
      let as = invAppAs(found.row.form, String(b.as || ""));
      /* A volunteer award approves as an acceptance does (23 November 2026): the invitation is
         always a Volunteer, and the award's level — not the fill's standing Volunteer — is the
         roleLevel the account starts with. */
      const award = await hiringApplicationDecision(found.row.ref);
      if (!award) return no(fmt("srv:inv:application-not-accepted", "Unable to Invite. Review and accept this application first."));
      if (award.decision === "volunteer") as = "Volunteer";
      if (INV_APP_AS.indexOf(as) === -1) return no(MSG.appAs());
      app = { ref: found.row.ref, as, fill: invFromApplication(found.row.form, as, found.row.answers, found.row.optionIds) };
      if (award.decision === "volunteer") app.fill.fields.roleLevel = award.awardLevel;
      const given = b.fields && typeof b.fields === "object" && !Array.isArray(b.fields) ? b.fields : {};
      b.fields = { ...given, memberType: app.fill.fields.memberType };
      if (app.fill.fields.roleLevel) b.fields.roleLevel = app.fill.fields.roleLevel;
      if (!String(given.name || "").trim()) b.fields.name = app.fill.fields.name;
    }
    const how = String(b.how || "link");
    if (INV_HOW.indexOf(how) === -1) return no(MSG.how());
    if ((await sql`SELECT 1 FROM people WHERE lower(username) = ${address}`).length) return no(MSG.hasAccount(address));
    const open = await sql`SELECT * FROM account_invites WHERE lower(username) = ${address} AND state IN ('sent', 'held')`;
    for (const r of open) {
      if (!lapsed(r)) return no(MSG.open(address));
      await sql`UPDATE account_invites SET state = 'expired', closed_at = NOW() WHERE id = ${r.id} AND state = 'sent'`;
      await closeInviteMail(r.id, "invitation expired");
    }
    const p = await directorPayload(b.fields);
    if (p.error) return no(p.error);
    const name = plain(String((b.fields && b.fields.name) || b.name || ""), 200).trim();
    const { inv, token } = await makeInvite({ address, name, tier, how, payload: p.payload, actor: session.u,
      prev: INVITE_ID_RE.test(String(b.prev || "")) ? b.prev : "",
      ...(app ? { source: app.fill.source, sourceRef: app.ref, prefill: app.fill.prefill } : {}) });
    const mail = how === "email" ? await queueInvMail(inv, token, await inviterName(session.u)) : null;
    return ok({ invite: shown(inv, new Map()), link: invInviteLink(token), mail, sendRule: await sendRule(),
      _log: { target: address, summary: app ? (how === "email" ? "approved an application and invited by email"
        : "approved an application and invited by link") : how === "email" ? "invited by email" : "invited by link",
        next: { tier, how, ...(app ? { application: app.ref, as: app.as } : {}) } } });
  } },
  adminInvites: {
    tier: "admin", async run({ body, session }) {
    const isSuper = isSuperTier(session.t);
    if (body && body.id) {
      const [r] = await sql`SELECT * FROM account_invites WHERE id = ${String(body.id)}`;
      if (!r || !canSee(session, r)) return no(MSG.none());
      const names = await nameMap([r.created_by]);
      const mail = isSuper ? await sql`SELECT id, kind, state, send_after, sent_at, subject, html FROM mail_outbox
        WHERE ref_invite = ${r.id} ORDER BY send_after` : [];
      return ok({ invite: shown(r, names, mail.map((m) => ({ id: m.id, kind: m.kind, state: m.state, sendAfter: iso(m.send_after),
        sentAt: iso(m.sent_at), subject: m.subject, html: m.html }))), sendRule: await sendRule() });
    }
    const rows = isSuper
      ? await sql`SELECT * FROM account_invites ORDER BY created_at DESC LIMIT 500`
      : await sql`SELECT * FROM account_invites WHERE created_by = ${session.u} OR tier = 'member' ORDER BY created_at DESC LIMIT 500`;
    const names = await nameMap(rows.map((r) => r.created_by));
    const mails = new Map();
    if (isSuper && rows.length) {
      for (const m of await sql`SELECT ref_invite, kind, state, send_after FROM mail_outbox WHERE ref_invite = ANY(${rows.map((r) => r.id)})
        AND state <> 'removed' ORDER BY send_after`) {
        if (!mails.has(m.ref_invite)) mails.set(m.ref_invite, []);
        mails.get(m.ref_invite).push({ kind: m.kind, state: m.state, sendAfter: iso(m.send_after) });
      }
    }
    return ok({ invites: rows.map((r) => shown(r, names, isSuper ? mails.get(r.id) || [] : null)), sendRule: await sendRule() });
  } },
  adminInviteAct: {
    tier: "admin", async run({ body, session }) {
    const b = body || {};
    const act = String(b.act || "");
    const [r] = await sql`SELECT * FROM account_invites WHERE id = ${String(b.id || "")}`;
    if (!r || !canSee(session, r)) return no(MSG.none());
    const isSuper = isSuperTier(session.t);
    const log = (summary, next) => ({ target: r.username, summary, prev: { state: stateOf(r), how: r.how }, next });
    if (act === "resend" || act === "email" || act === "link") {
      if (r.state !== "sent" && !(r.state === "held" && isSuper)) return no(MSG.gone());
      if (!invCanInvite(session.t, r.tier)) return no(MSG.director());
      const token = newToken();
      const how = act === "link" ? "link" : "email";
      const [inv] = await sql`UPDATE account_invites SET how = ${how}, links = links + 1, token_hash = ${hashOf(token)},
        link_at = NOW(), expires_at = ${invExpiresAt(Date.now())}::timestamptz WHERE id = ${r.id} AND state = ${r.state} RETURNING *`;
      if (!inv) return no(MSG.gone());
      await closeInviteMail(r.id, "a new link took its place");
      const mail = how === "email" ? await queueInvMail(inv, token, await inviterName(inv.created_by)) : null;
      return ok({ invite: shown(inv, new Map()), link: invInviteLink(token), mail, sendRule: await sendRule(),
        _log: log(act === "link" ? "copied a new link" : act === "email" ? "emailed instead" : "resent", { how, links: inv.links }) });
    }
    if (act === "cancel") {
      const done = await sql`UPDATE account_invites SET state = 'cancelled', cancelled_at = NOW(), cancelled_by = ${session.u},
        closed_at = NOW() WHERE id = ${r.id} AND state IN ('sent', 'held') RETURNING id`;
      if (!done.length) return no(MSG.gone());
      await closeInviteMail(r.id, "invitation cancelled");
      return ok({ _log: log("cancelled", { state: "cancelled" }) });
    }
    if (act === "again") {
      if (r.state === "completed" || (r.state === "sent" && !lapsed(r)) || r.state === "held") return no(MSG.gone());
      if (!invCanInvite(session.t, r.tier)) return no(MSG.director());
      if ((await sql`SELECT 1 FROM people WHERE lower(username) = ${r.username.toLowerCase()}`).length) return no(MSG.hasAccount(r.username));
      /* ONE OPEN INVITATION PER ADDRESS, as adminInviteCreate keeps it: a newer one still waiting refuses, and one that ran
         out is closed as expired, so Invite Again on an old row cannot stand a second open invitation beside a newer one. */
      const others = await sql`SELECT * FROM account_invites WHERE lower(username) = ${r.username.toLowerCase()}
        AND state IN ('sent', 'held') AND id <> ${r.id}`;
      for (const o of others) {
        if (!lapsed(o)) return no(MSG.open(r.username));
        await sql`UPDATE account_invites SET state = 'expired', closed_at = NOW() WHERE id = ${o.id} AND state = 'sent'`;
        await closeInviteMail(o.id, "invitation expired");
      }
      if (r.state === "sent") {
        await sql`UPDATE account_invites SET state = 'expired', closed_at = NOW() WHERE id = ${r.id} AND state = 'sent'`;
        await closeInviteMail(r.id, "invitation expired");
      }
      const how = INV_HOW.indexOf(b.how) === -1 ? r.how : b.how;
      const { inv, token } = await makeInvite({ address: r.username, name: r.name, tier: r.tier, how, payload: r.payload || {},
        actor: session.u, prev: r.id, source: r.source, sourceRef: r.source_ref, prefill: r.prefill || {} });
      const mail = how === "email" ? await queueInvMail(inv, token, await inviterName(session.u)) : null;
      return ok({ invite: shown(inv, new Map()), link: invInviteLink(token), mail, sendRule: await sendRule(),
        _log: { target: r.username, summary: "invited again", next: { tier: r.tier, how } } });
    }
    if (act === "send") {
      if (!isSuper) return no(MSG.superOnly());
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      if (stateOf(r) !== "sent") return no(MSG.gone());
      const sent = await sql`UPDATE mail_outbox SET state = 'approved', approved_by = ${session.u}, approved_at = NOW(),
        send_after = CASE WHEN kind = 'inv_invite' THEN NOW() ELSE send_after END
        WHERE ref_invite = ${r.id} AND state = 'pending' AND (meta->>'links')::int = ${r.links} RETURNING id`;
      if (!sent.length) return no(MSG.nothingToSend());
      await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = 'reminder time passed in review', html = '',
        body = '', meta = meta || '{"removedBy":"system"}'::jsonb
        WHERE ref_invite = ${r.id} AND kind = 'inv_remind' AND state = 'approved' AND send_after < NOW()`;
      await wakeMailSender();
      return ok({ approved: sent.length, _log: log("approved the invitation email", { approved: sent.length }) });
    }
    if (act === "release") {
      if (!isSuper) return no(MSG.superOnly());
      const done = await sql`UPDATE account_invites SET state = 'sent', released_by = ${session.u},
        expires_at = GREATEST(expires_at, ${invExpiresAt(Date.now())}::timestamptz) WHERE id = ${r.id} AND state = 'held' RETURNING id`;
      if (!done.length) return no(MSG.gone());
      return ok({ _log: log("released a held invitation", { state: "sent", releasedBy: session.u }) });
    }
    return no(MSG.act());
  } },
  /* THE PERSON'S PAGE, OPENED. Writes nothing (the notice version is read as housekeeping). */
  inviteOpen: {
    tier: "public",
    shape(body) {
      return INV_TOKEN_RE.test(String((body && body.token) || "")) ? null : no(MSG.badLink());
    },
    async run({ body }) {
    const t = String((body && body.token) || "");
    if (!INV_TOKEN_RE.test(t)) return no(MSG.badLink());
    const [inv] = await sql`SELECT * FROM account_invites WHERE token_hash = ${hashOf(t)}`;
    if (!inv) return no(MSG.badLink());
    if (inv.state === "completed") return no(MSG.completed(), { state: "completed" });
    if (inv.state === "cancelled") return no(MSG.cancelled(), { state: "cancelled" });
    if (inv.state === "held") return no(MSG.held(), { state: "held" });
    if (inv.state === "expired" || lapsed(inv)) return no(MSG.expired(), { state: "expired" });
    const stored = await choiceStore();
    const director = INV_DIRECTOR_FIELDS.filter((k) => k !== "tier" && inv.payload && inv.payload[k])
      .map((k) => ({ key: k, label: fieldOf(k).label, value: inv.payload[k] }));
    const prefill = inv.prefill && typeof inv.prefill === "object" ? inv.prefill : {};
    const person = invPersonKeys(inv.payload).map((k) => {
      const f = fieldOf(k);
      return { key: k, label: f.label, max: k === "bio" ? 4000 : 400,
        ...(choiceClosed(f) ? { choices: choiceList(f, stored).filter((c) => !c.off).map((c) => c.l) } : {}),
        ...(typeof prefill[k] === "string" && prefill[k] ? { value: prefill[k] } : {}) };
    });
    const notice = await asMaintenance(() => currentNoticeVersion());
    return ok({ address: invMaskAddress(inv.username), name: inv.name, tier: inv.tier, director, person,
      until: invUntilWords(iso(inv.expires_at)), notice, passwordMin: INV_PASSWORD_MIN, photoMax: PHOTO_MAX_CHARS, portraitMax: PHOTO_LARGE_MAX_CHARS });
  } },
};

export { MSG as INV_MSG };
