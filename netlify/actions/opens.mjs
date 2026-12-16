/* opens.mjs — HOW MANY TIMES EACH KIND OF EMAIL IS OPENED. 16 October 2026 (addendum 14).
 *
 * WHY THIS FILE EXISTS AT ALL, stated plainly because the next person to read it will have read CLAUDE.md first and
 * found the opposite rule there.
 *
 * Iron rule 5 says "No behavioural tracking, ever." Nicholas made the third dated exception to it on 16 October 2026,
 * after 16 September 2026 (netlify/actions/usage.mjs) and 3 October 2026 (Recognition), in these words: "an embeded
 * tracking pixel on all of the emails from now on, there should be 3 types, one for internal newsletters, one for
 * external newsletters, and one for emails I might send, the goal of this is to track open rates … There should be a
 * dashboard in admin to be able to track opens, and be able to know when an email was sent, sort of like a timeline so
 * you can attribute the data to the different types of emails." He chose a random code in each email's picture over
 * one shared address per type after being told Gmail's image proxy caches a shared address and would undercount.
 *
 * IT REVERSES A RECORDED DECISION. Commit 5dde8ca (9 October 2026, Admin › Email) says "No tracking picture", and
 * migration 026 and netlify/actions/mail.mjs said nothing records an open. This ruling replaces that for every email
 * Connect or the newsletter sends from now on.
 *
 * THE BOUNDARY — THIS IS THE WHOLE OF THE CARVE-OUT:
 *   · AN OPEN ROW HOLDS EXACTLY: the type, the send id, the random code, and the time. Never an IP address, a user
 *     agent, a cookie, a referrer, a location, or anything that names or identifies a person. The picture's request is
 *     read for its PATH and nothing else, and nothing about it is written to the function log.
 *   · NO TABLE, LOG, PROPERTY OR DRAFT RECORD EVER HOLDS A RECIPIENT AND A RANDOM CODE TOGETHER. mail_outbox keeps a
 *     rendered email beside its recipient, so the picture is added AFTER that row is written: by mailTransport's claim,
 *     in the reply handed to the sender, and stored nowhere. A code Connect or the newsletter mints is first written on
 *     this site when somebody's mail reader fetches it. The newsletter's draft record (pdDrafts:<issue>) holds no code.
 *     The one copy of a code beside an address is the email itself, in the sending account's Sent folder — the email,
 *     not a record about it.
 *   · COUNTS ARE ESTIMATES, AND THE DASHBOARD SAYS SO: Apple Mail fetches pictures before anyone reads, Gmail fetches
 *     through its own server and may answer repeat opens from its copy, and UW mail may block pictures by default.
 *   · IT DOES NOT TELL ANYBODY WHO OPENED AN EMAIL, which is what the privacy notice promises. So a send's figures are
 *     shown only when it reached at least OPEN_FLOOR people: a count of one open of an email sent to one person would
 *     say exactly who opened it.
 *   · ONLY THE ACCOUNTS ON THE EMAIL SENDERS LIST (kv `email_owner_accounts`) open the counts, register a send, copy a
 *     picture — and send email from Admin › Email at all. The server decides; a hidden button is not the guard.
 *
 * NOTHING HERE WRITES BECAUSE SOMETHING WAS SHOWN ON THIS SITE. The fetch of a picture is the one act recorded, and it
 * happens in a mail reader, not on a page of Connect. Rule 5's second sentence is untouched for every screen here.
 *
 * Twin: the Mock's adminEmailOpens, adminEmailSendNew, adminEmailPicture, adminEmailSendSave, adminEmailSendRemove and
 * adminEmailOwners in repo/assets/js/app.js. registerEmailSend and markEmailSent have no twin: the demo has no
 * newsletter script (gates/parity.mjs names them). The picture's address and drawing are the shared block (MAILTPL in
 * netlify/lib/mailtpl.mjs). The privacy notice's sentence for this is in modules/legal.json, section 2, version 2.3.
 */

import crypto from "node:crypto";
import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, shortId, shownName } from "../lib/store.mjs";
import { sameHash } from "../lib/auth.mjs";
import { plain } from "../lib/sanitize.mjs";
import { openFetchRecordable } from "../lib/ratelimit.mjs";
import { EMAIL_TYPES, EMAIL_SEND_RE, EMAIL_CODE_RE, mailOpenAddress, mailOpenPicture } from "../lib/mailtpl.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { mailKindsWhere } from "../lib/mailkinds.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* ONE MAILBOX CANNOT INFLATE A SEND. A code's fetch is counted at most once a minute and at most OPEN_CODE_MAX times in
   all, and a send counts no more distinct codes than it handed out (`issued`) or reached (`recipients`). */
export const OPEN_GAP_SECONDS = 60;
export const OPEN_CODE_MAX = 20;
/* HIS OWN COMPOSE WINDOW. A picture pasted into Gmail is fetched by Gmail as he writes; a code copied from the dashboard
   is not counted for this long after it was made. */
export const OPEN_QUIET_MINUTES = 10;
/* THE FEWEST PEOPLE A SEND MAY HAVE REACHED BEFORE ITS FIGURES ARE SHOWN — see the boundary above. */
export const OPEN_FLOOR = 5;
/* HOW LONG AN OPEN IS KEPT: two years, so one academic year can be read beside the last. A send's own row (a label, a
   time, a count) is kept until somebody removes it. Enforced by the dashboard's read, below, behind asMaintenance. */
export const OPEN_RETAIN_DAYS = 730;
export const OPEN_PERIODS = [30, 90, 365];
const SENDS_PAGE = 200;
/* A SEND'S CURVE: its opens in each of the days after it went. */
const CURVE_DAYS = 14;
const OWNERS_MAX = 20;
const LABEL_MAX = 120;
const RECIPIENTS_MAX = 100000;

const MSG = {
  unknown: () => fmt("srv:opens:unknown", "Unknown action."),
  owner: () => fmt("srv:opens:owner", "Unable to Continue. Your account is not listed under Who Can Send in Admin › Email."),
  ownerSend: () => fmt("srv:opens:owner-send", "Unable to Send. Your account is not listed under Who Can Send in Admin › Email."),
  type: () => fmt("srv:opens:type", "Unable to Save. Choose Internal, External or Personal."),
  newType: () => fmt("srv:opens:new-type", "Unable to Save. Choose External or Personal."),
  label: () => fmt("srv:opens:label", "Unable to Save. Enter a label."),
  count: () => fmt("srv:opens:count", "Unable to Save. Enter the number of people it went to, as a whole number."),
  when: () => fmt("srv:opens:when", "Unable to Save. Enter the date and time it was sent."),
  gone: () => fmt("srv:opens:gone", "Unable to Continue. That send no longer exists."),
  manualOnly: () => fmt("srv:opens:manual-only", "Unable to Copy. A picture can be copied only for a send made on this screen."),
  fixed: () => fmt("srv:opens:fixed", "Unable to Save. Admin › Email records this send's people and time itself."),
  ownersSuper: () => fmt("srv:opens:owners-super", "Unable to Save. Only a super admin account can be listed under Who Can Send."),
  ownersMax: () => fmt("srv:opens:owners-max", "Unable to Save. The list holds at most {n} accounts.", { n: OWNERS_MAX }),
};

/* ---------- the picture ---------- */

/* 43 BYTES: a 1×1 GIF whose one pixel is transparent. The same bytes answer every fetch, whatever is recorded. */
export const OPEN_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");
/* THE HEADERS HE NAMED, plus two: `nosniff`, as every other answer here carries, and a resource policy that lets a mail
   reader on another site show it. netlify.toml's [[headers]] do not reach a function's answer (measured on /api), so
   this list is the whole of what a mail reader is told. */
export const OPEN_HEADERS = {
  "content-type": "image/gif",
  "content-length": String(OPEN_GIF.length),
  "cache-control": "no-store, no-cache, must-revalidate, private",
  pragma: "no-cache",
  expires: "0",
  "cross-origin-resource-policy": "cross-origin",
  "x-content-type-options": "nosniff",
};
const PATH_RE = /^\/o\/(internal|external|personal)\/(s-[0-9a-f]{12})\/([A-Za-z0-9_-]{22,64})\.gif$/;

/* A fresh code: 16 random bytes, URL-safe. Never written anywhere by this function. */
export function newOpenCode() {
  return crypto.randomBytes(16).toString("base64url");
}

/* THE ROUTE. Called by netlify/functions/api.mjs for every GET or HEAD under /o/, with the path alone — the request
   object never reaches this file. A GET whose path names a real send of that type may be counted; a HEAD never is (a
   link checker is not a reader). The answer is the picture and status 200 whatever happened. The one line this can
   print names no request. */
export async function openPicture(pathname, method) {
  const m = PATH_RE.exec(String(pathname || ""));
  if (m && method === "GET") {
    try { await recordOpen(m[1], m[2], m[3]); }
    catch { console.error("email open count unavailable"); }
  }
  return new Response(method === "HEAD" ? null : OPEN_GIF, { status: 200, headers: OPEN_HEADERS });
}

/* ONE STATEMENT, so the per-code limits and the send's ceiling are read and written together. A send made on the
   dashboard counts only the codes the dashboard minted, once their quiet minutes have passed; any other send counts a
   code it has seen before, or a new one while its distinct codes are fewer than it handed out or reached. */
/* A dead address, remembered briefly (burn hunt round 2, 11 December 2026).
   A fetch that recorded nothing — an unknown send, a maxed code, the wrong
   type — still paid the day-count note's read and write and the statement
   below, so a scanner or a mail proxy re-fetching a dead picture every few
   minutes woke the database each time to record nothing, and could hold it
   awake inside its five-minute suspend. This instance remembers a
   no-record attempt for ten minutes and answers repeats in that window
   without either payment — but only once the counting gap itself has
   passed: a repeat inside OPEN_GAP_SECONDS still pays, as it always has
   (the database is awake from the first fetch then anyway, and the day's
   meter still counts every good fetch). A fetch that records clears the
   memory. Nothing about the caller is kept — the send and code are the
   picture's own address, already the row's shape. */
const openDead = new Map();
const OPEN_DEAD_MS = 10 * 60 * 1000;
/* Suites: age the remembered dead attempts, so the window can be proved
   without waiting out the gap. */
export function useOpenDead(ageMs) {
  for (const [k, at] of openDead) openDead.set(k, at - ageMs);
}
export async function recordOpen(type, sendId, code) {
  if (EMAIL_TYPES.indexOf(type) === -1 || !EMAIL_SEND_RE.test(sendId) || !EMAIL_CODE_RE.test(code)) return false;
  const attemptKey = sendId + "/" + code;
  const deadAt = openDead.get(attemptKey);
  if (deadAt !== undefined) {
    const age = Date.now() - deadAt;
    if (age >= OPEN_GAP_SECONDS * 1000 && age < OPEN_DEAD_MS) return false;
    if (age >= OPEN_DEAD_MS) openDead.delete(attemptKey);
  }
  if (!(await openFetchRecordable())) return false;
  const rows = await sql`
    INSERT INTO email_opens (type, send_id, code)
    SELECT s.type, s.id, ${code}::text FROM email_sends s
     WHERE s.id = ${sendId} AND s.type = ${type}
       AND NOT EXISTS (SELECT 1 FROM email_opens o
                        WHERE o.send_id = s.id AND o.code = ${code}
                          AND o.at > NOW() - (${OPEN_GAP_SECONDS} || ' seconds')::interval)
       AND (SELECT COUNT(*) FROM email_opens o WHERE o.send_id = s.id AND o.code = ${code}) < ${OPEN_CODE_MAX}
       AND CASE WHEN s.source = 'manual'
             THEN EXISTS (SELECT 1 FROM email_codes c
                           WHERE c.code = ${code} AND c.send_id = s.id
                             AND c.minted_at < NOW() - (${OPEN_QUIET_MINUTES} || ' minutes')::interval)
             ELSE EXISTS (SELECT 1 FROM email_opens o WHERE o.send_id = s.id AND o.code = ${code})
                  OR (SELECT COUNT(DISTINCT o.code) FROM email_opens o WHERE o.send_id = s.id) < GREATEST(s.issued, s.recipients)
           END
    RETURNING send_id`;
  if (rows.length > 0) openDead.delete(attemptKey);
  else {
    if (openDead.size > 5000) openDead.clear();
    openDead.set(attemptKey, Date.now());
  }
  return rows.length > 0;
}

/* ---------- sends ---------- */

const iso = (v) => (v ? new Date(v).toISOString() : null);
function wholeCount(v) {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= RECIPIENTS_MAX ? n : null;
}

/* A new send, and its id. Called by registerEmailSend, by the dashboard's New Send, and by Admin › Email's Send
   (netlify/actions/mail.mjs), each with its own source. */
export async function createSend({ type, label, source, createdBy, issued, sentNow }) {
  const id = "s-" + shortId(12);
  await sql`
    INSERT INTO email_sends (id, type, label, source, created_by, issued, sent_at)
    VALUES (${id}, ${type}, ${plain(label, LABEL_MAX)}, ${source}, ${createdBy || ""}, ${Math.max(0, issued || 0)},
            ${sentNow ? new Date().toISOString() : null})`;
  return id;
}
/* The picture for one email of a send, with a code made for it. Admin › Email's sender takes these at claim time. */
export function pictureFor(type, sendId) {
  return mailOpenPicture(type, sendId, newOpenCode());
}
/* How many pictures were handed out for each send, counted after the claim that handed them out. */
export async function countIssued(bySend) {
  for (const id of Object.keys(bySend)) {
    await sql`UPDATE email_sends SET issued = issued + ${bySend[id]} WHERE id = ${id}`;
  }
}
/* An email Admin › Email's sender reported sent: one more person reached, and the send's time is its first email's. */
export async function countSent(sendId) {
  if (!sendId) return;
  await sql`UPDATE email_sends SET recipients = recipients + 1, sent_at = COALESCE(sent_at, NOW()) WHERE id = ${sendId}`;
}

/* A code minted on the dashboard, written with its send and the time — never with an address, which the dashboard
   never sees. */
async function mintManual(send) {
  const code = newOpenCode();
  await sql`INSERT INTO email_codes (code, send_id) VALUES (${code}, ${send.id})`;
  await sql`UPDATE email_sends SET issued = issued + 1 WHERE id = ${send.id}`;
  return { code, address: mailOpenAddress(send.type, send.id, code), picture: mailOpenPicture(send.type, send.id, code) };
}

/* ---------- who may ---------- */

/* THE EMAIL SENDERS LIST — kv `email_owner_accounts`, usernames, edited by super admins (adminEmailOwners). Seeded by
   migration 030. A list and not one address so that a future student leader can be added without a code change. */
export async function emailOwners() {
  const v = await kvGet("email_owner_accounts", []);
  const list = Array.isArray(v) ? v : [];
  return [...new Set(list.map((x) => String(x == null ? "" : x).trim().toLowerCase()).filter(Boolean))];
}
/* On the list, and still an active super admin: the list is the door, the tier is the frame round it. */
export async function isEmailOwner(username) {
  const who = String(username || "").toLowerCase();
  if (!who || (await emailOwners()).indexOf(who) === -1) return false;
  const rows = await sql`SELECT 1 FROM people WHERE username = ${who} AND tier IN ('super', 'webadmin') AND active`;
  return rows.length > 0;
}
/* What Admin › Email shows of the list: each account and its name, and the super admins who could be added. */
export async function ownersView() {
  const owners = await emailOwners();
  /* Sorted here, by code point, rather than by the database's collation, so the Mock sorts them the same way. */
  const supers = (await sql`SELECT username, name, active FROM people WHERE tier IN ('super', 'webadmin')`).map((r) => ({ ...r, name: String(r.name || "") }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
  const by = new Map(supers.map((r) => [r.username, r]));
  return {
    owners: owners.map((u) => ({ username: u, name: by.has(u) ? shownName(by.get(u).name || "") : "",
                                 known: by.has(u) && by.get(u).active !== false })),
    supers: supers.filter((r) => r.active !== false).map((r) => ({ username: r.username, name: shownName(r.name || "") })),
  };
}

/* ---------- the dashboard's figures ---------- */

function sendShape(r, curve) {
  const reach = Math.max(Number(r.recipients || 0), Number(r.issued || 0));
  const shown = reach >= OPEN_FLOOR;
  const recipients = Number(r.recipients || 0);
  const uniq = shown ? Number(r.uniq || 0) : null;
  return {
    id: r.id, type: r.type, label: r.label || "", source: r.source, createdAt: iso(r.created_at), sentAt: iso(r.sent_at),
    createdBy: r.created_by || "", recipients, issued: Number(r.issued || 0), shown,
    unique: uniq, total: shown ? Number(r.total || 0) : null,
    rate: shown && recipients > 0 ? Math.round((uniq / recipients) * 1000) / 10 : null,
    curve: shown ? curve : null,
  };
}

/* Madison's calendar day for an instant, as YYYY-MM-DD. */
function chicagoDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(ms));
}

async function board(days) {
  const sends = await sql`
    SELECT s.*, COALESCE(o.uniq, 0) AS uniq, COALESCE(o.total, 0) AS total
      FROM email_sends s
      LEFT JOIN (SELECT o.send_id, COUNT(DISTINCT o.code)::int AS uniq, COUNT(*)::int AS total
                   FROM email_opens o JOIN email_sends x ON x.id = o.send_id
                  WHERE x.sent_at IS NOT NULL AND o.at >= x.sent_at
                  GROUP BY o.send_id) o ON o.send_id = s.id
     WHERE COALESCE(s.sent_at, s.created_at) >= NOW() - (${days} || ' days')::interval
     ORDER BY COALESCE(s.sent_at, s.created_at) DESC, s.id
     LIMIT ${SENDS_PAGE}`;
  const ids = sends.map((r) => r.id);
  const curveRows = ids.length ? await sql`
    SELECT o.send_id, FLOOR(EXTRACT(EPOCH FROM (o.at - s.sent_at)) / 86400)::int AS d, COUNT(*)::int AS n
      FROM email_opens o JOIN email_sends s ON s.id = o.send_id
     WHERE s.id = ANY(${ids}) AND s.sent_at IS NOT NULL AND o.at >= s.sent_at
       AND o.at < s.sent_at + (${CURVE_DAYS} || ' days')::interval
     GROUP BY o.send_id, d` : [];
  const curves = new Map();
  for (const r of curveRows) {
    if (!curves.has(r.send_id)) curves.set(r.send_id, new Array(CURVE_DAYS).fill(0));
    const d = Number(r.d);
    if (d >= 0 && d < CURVE_DAYS) curves.get(r.send_id)[d] = Number(r.n);
  }
  const list = sends.map((r) => sendShape(r, curves.get(r.id) || new Array(CURVE_DAYS).fill(0)));

  /* THE SUMMARY AND THE CHART COUNT ONLY THE SENDS WHOSE FIGURES ARE SHOWN, so neither can be read back into a figure
     the timeline holds back. */
  const summary = EMAIL_TYPES.map((t) => {
    const mine = list.filter((x) => x.type === t && x.shown && x.sentAt);
    const recipients = mine.reduce((a, x) => a + x.recipients, 0);
    const uniq = mine.reduce((a, x) => a + x.unique, 0);
    return { type: t, sends: mine.length, recipients, unique: uniq, total: mine.reduce((a, x) => a + x.total, 0),
             rate: recipients > 0 ? Math.round((uniq / recipients) * 1000) / 10 : null };
  });
  const hours = await sql`
    SELECT s.type, date_trunc('hour', o.at) AS h, COUNT(*)::int AS n
      FROM email_opens o JOIN email_sends s ON s.id = o.send_id
     WHERE s.sent_at IS NOT NULL AND o.at >= s.sent_at AND o.at >= NOW() - (${days} || ' days')::interval
       AND GREATEST(s.recipients, s.issued) >= ${OPEN_FLOOR}
     GROUP BY s.type, h`;
  /* CALENDAR DAYS, counted back from Madison's today by date arithmetic — never by stepping 24 hours, which skips the
     day a clock change shortens. */
  const [ty, tm, td] = chicagoDay(Date.now()).split("-").map(Number);
  const uniqDays = [];
  for (let i = days - 1; i >= 0; i--) uniqDays.push(new Date(Date.UTC(ty, tm - 1, td - i)).toISOString().slice(0, 10));
  const series = {};
  EMAIL_TYPES.forEach((t) => { series[t] = uniqDays.map(() => 0); });
  for (const r of hours) {
    const i = uniqDays.indexOf(chicagoDay(new Date(r.h).getTime()));
    if (i !== -1 && series[r.type]) series[r.type][i] += Number(r.n);
  }
  const marks = list.filter((x) => x.sentAt && x.shown).map((x) => ({ id: x.id, type: x.type, label: x.label,
    day: chicagoDay(Date.parse(x.sentAt)) })).filter((x) => uniqDays.indexOf(x.day) !== -1);
  return { sends: list, summary, chart: { days: uniqDays, series, marks } };
}

async function purgeOld() {
  await asMaintenance(async () => {
    await sql`DELETE FROM email_opens WHERE at < NOW() - (${OPEN_RETAIN_DAYS} || ' days')::interval`;
    await sql`DELETE FROM email_codes WHERE minted_at < NOW() - (${OPEN_RETAIN_DAYS} || ' days')::interval`;
  });
}

async function sendById(id) {
  if (!EMAIL_SEND_RE.test(String(id || ""))) return null;
  const rows = await sql`SELECT * FROM email_sends WHERE id = ${String(id)}`;
  return rows[0] || null;
}

/* registerEmailSend and markEmailSent: the newsletter script's lock, the shape ingestNewsletter has. Unset means the
   door does not exist; a wrong key gets the answer an unknown action gets. The router asks this too, before the
   database (XSEC-3, 25 October 2026; netlify/lib/ratelimit.mjs › SERVICE_BUCKETS). */
export function keyOk(v) {
  const key = process.env.EMAIL_SENDS_KEY || "";
  return !!key && sameHash(String(v == null ? "" : v), key);
}

export const opensRoutes = {
  /* ---------- registerEmailSend · tier `public`, behind EMAIL_SENDS_KEY ----------
     The newsletter's Draft all emails: one send for the issue, type `internal` unless it says otherwise, and `recipients`
     the number of emails it is about to draft (counted as handed out). Given the `id` of a send it registered before and
     has not sent, it adds to that one instead, so drafting an issue again does not leave a second send behind. */
  registerEmailSend: {
    tier: "public",
    async run({ body }) {
      if (!keyOk(body.key)) return no(MSG.unknown());
      const type = body.type == null || body.type === "" ? "internal" : String(body.type);
      if (EMAIL_TYPES.indexOf(type) === -1) return no(MSG.type());
      const label = plain(body.label, LABEL_MAX);
      if (!label) return no(MSG.label());
      const planned = wholeCount(body.recipients);
      if (planned == null) return no(MSG.count());
      if (body.id) {
        const was = await sendById(body.id);
        if (was && was.source === "newsletter" && !was.sent_at && was.type === type) {
          await sql`UPDATE email_sends SET issued = issued + ${planned}, label = ${label} WHERE id = ${was.id}`;
          return ok({ id: was.id, type, reused: true });
        }
      }
      const id = await createSend({ type, label, source: "newsletter", createdBy: "", issued: planned });
      return ok({ id, type, reused: false });
    },
  },
  /* ---------- markEmailSent · tier `public`, behind EMAIL_SENDS_KEY ----------
     The newsletter's Send all emails: `count` is how many this run sent, added to the send; its time is the first run's. */
  markEmailSent: {
    tier: "public",
    async run({ body }) {
      if (!keyOk(body.key)) return no(MSG.unknown());
      const n = wholeCount(body.count);
      if (n == null) return no(MSG.count());
      const rows = await sql`
        UPDATE email_sends SET recipients = recipients + ${n}, sent_at = COALESCE(sent_at, NOW())
         WHERE id = ${EMAIL_SEND_RE.test(String(body.id || "")) ? String(body.id) : ""} AND source = 'newsletter'
        RETURNING id, recipients, sent_at`;
      if (!rows.length) return no(MSG.gone());
      return ok({ id: rows[0].id, recipients: Number(rows[0].recipients), sentAt: iso(rows[0].sent_at) });
    },
  },

  /* ---------- adminEmailOpens · tier `super`, and on the Email Senders list ----------
     The dashboard: every send in the period, newest first, each with its figures and its first fourteen days; the three
     types summed; and opens a day for the chart, with each send marked on the day it went. Housekeeping first. */
  adminEmailOpens: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(MSG.owner());
      await purgeOld();
      const days = OPEN_PERIODS.indexOf(Number(body.days)) !== -1 ? Number(body.days) : 90;
      /* countedKinds: the Connect kinds an open is counted for, read from the one registry
         (netlify/lib/mailkinds.mjs) so this page's coverage statement cannot drift from it. */
      return ok({ days, periods: OPEN_PERIODS, floor: OPEN_FLOOR, curveDays: CURVE_DAYS, page: SENDS_PAGE, codeMax: OPEN_CODE_MAX,
                  countedKinds: mailKindsWhere("opens", "counted"),
                  keySet: !!process.env.EMAIL_SENDS_KEY, ...(await board(days)) });
    },
  },
  /* ---------- adminEmailSendNew · tier `super`, and on the list ----------
     NEW SEND, for an email Connect does not send: an external newsletter from a mailing tool, or emails he writes
     himself. Counted from now; its first picture comes back with it. */
  adminEmailSendNew: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(MSG.owner());
      const type = String(body.type || "");
      if (type !== "external" && type !== "personal") return no(MSG.newType());
      const label = plain(body.label, LABEL_MAX);
      if (!label) return no(MSG.label());
      const recipients = wholeCount(body.recipients);
      if (recipients == null) return no(MSG.count());
      const id = await createSend({ type, label, source: "manual", createdBy: session.u, issued: 0, sentNow: true });
      if (recipients) await sql`UPDATE email_sends SET recipients = ${recipients} WHERE id = ${id}`;
      const pic = await mintManual({ id, type });
      return ok({ id, type, label, ...pic, _log: { target: id, next: { type, label, recipients } } });
    },
  },
  /* ---------- adminEmailPicture · tier `super`, and on the list ----------
     COPY A PICTURE FOR ONE EMAIL: a fresh code each press, for a send made on this screen. */
  adminEmailPicture: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(MSG.owner());
      const s = await sendById(body.id);
      if (!s) return no(MSG.gone());
      if (s.source !== "manual") return no(MSG.manualOnly());
      return ok({ id: s.id, ...(await mintManual(s)) });
    },
  },
  /* ---------- adminEmailSendSave · tier `super`, and on the list ----------
     A send's label, and — for one made here or by the newsletter — how many people it went to and when. Admin › Email's
     own sends count both themselves. */
  adminEmailSendSave: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(MSG.owner());
      const s = await sendById(body.id);
      if (!s) return no(MSG.gone());
      const prev = { label: s.label, recipients: Number(s.recipients), sentAt: iso(s.sent_at) };
      const next = { ...prev };
      if (body.label != null) {
        next.label = plain(body.label, LABEL_MAX);
        if (!next.label) return no(MSG.label());
      }
      const touchesCounts = body.recipients != null || body.sentAt !== undefined;
      if (touchesCounts && s.source === "admin-email") return no(MSG.fixed());
      if (body.recipients != null) {
        const n = wholeCount(body.recipients);
        if (n == null) return no(MSG.count());
        next.recipients = n;
      }
      if (body.sentAt === null || body.sentAt === "") {
        /* WF265-125: the editor sends null for an emptied Sent field — that is a clear,
           returning the send to Not Sent Yet, not an edit to ignore. */
        next.sentAt = null;
      } else if (body.sentAt != null) {
        const t = Date.parse(String(body.sentAt));
        if (!Number.isFinite(t) || t > Date.now() + 86400000) return no(MSG.when());
        next.sentAt = new Date(t).toISOString();
      }
      await sql`
        UPDATE email_sends SET label = ${next.label}, recipients = ${next.recipients}, sent_at = ${next.sentAt}
         WHERE id = ${s.id}`;
      return ok({ id: s.id, _log: { target: s.id, prev, next } });
    },
  },
  /* ---------- adminEmailSendRemove · tier `super`, and on the list ----------
     A send and every open counted for it, gone: a send registered by mistake, or a newsletter drafted and never sent.
     An email Admin › Email still holds keeps its place and simply stops pointing at the send. */
  adminEmailSendRemove: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(MSG.owner());
      const s = await sendById(body.id);
      if (!s) return no(MSG.gone());
      await sql`UPDATE mail_outbox SET send_id = NULL WHERE send_id = ${s.id}`;
      await sql`DELETE FROM email_sends WHERE id = ${s.id}`;
      return ok({ id: s.id, _log: { target: s.id, prev: { type: s.type, label: s.label, recipients: Number(s.recipients) } } });
    },
  },
  /* ---------- adminEmailOwners · tier `super` ----------
     THE EMAIL SENDERS LIST, edited by any super admin — the continuity answer to "only my account": a future student
     leader is added here, not in code. Each entry is a super admin account's username; Change History gets the list
     before and after. */
  adminEmailOwners: {
    tier: "super",
    async run({ body }) {
      const want = [...new Set((Array.isArray(body.owners) ? body.owners : [])
        .map((u) => String(u == null ? "" : u).trim().toLowerCase()).filter(Boolean))];
      if (want.length > OWNERS_MAX) return no(MSG.ownersMax());
      const rows = want.length ? await sql`SELECT username FROM people WHERE username = ANY(${want}) AND tier IN ('super', 'webadmin')` : [];
      if (rows.length !== want.length) return no(MSG.ownersSuper());
      const prev = await emailOwners();
      await kvSet("email_owner_accounts", want);
      return ok({ ...(await ownersView()), _log: { target: "email_owner_accounts", prev: { owners: prev }, next: { owners: want } } });
    },
  },
};

export { MSG as OPENS_MSG };
