/* records.mjs — A MEMBER'S OWN RECORDS REQUEST: FILED FROM INSIDE THE PORTAL, ACTED ON BY
 * THE SITE ITSELF. RECORDS-REQUEST, 5 December 2026.
 *
 * His direction of 5 December 2026: the records-request feature built for Badger SPILL is
 * built for Connect too, and handling is automated. A signed-in member files from
 * #/records — identity is the member's own sign-in, so no emailed link is needed and the
 * username comes from the session, never from the request body. Filing is the action:
 *
 *   · ACCESS — the copy is assembled from every store in the data map that holds the
 *     member's own record content (netlify/lib/recordscore.mjs; sign-in secrets, live
 *     sessions and one-time codes are never emailed) and emailed to the member's own
 *     address as kind rec_copy. The page shows only the standing confirmation; no
 *     record content is ever shown back on the page.
 *   · DELETION — the purge runs (recordscore.mjs, PURGE ORDER), the account ends as a
 *     husk, and the member is emailed what was deleted and what was kept and why, as
 *     kind rec_notice. A purge step that fails puts the request in `failed` state in
 *     front of the super admin and NO completion notice is queued — the member is never
 *     told a purge completed when part of it did not.
 *   · CORRECTION — free words cannot be applied by a machine honestly, so the request
 *     waits in `needs_coordinator` state (the stored state's name predates the ruling
 *     below; it means waiting on the super admin); the super admin applies the change
 *     in the ordinary tools and writes the member's notice in the pane
 *     (adminRecordsNotice), or closes the request with no further email
 *     (adminRecordsClose).
 *
 * THE HANDLER IS THE SUPER ADMIN (his ruling, 6 December 2026: "It can just go to
 * my super admin account."). Records requests are handled by, and routed to, the
 * super admin account — he is the handler and the decision-maker — not to directors
 * or a leadership group: the three handler actions (adminRecordsRequests,
 * adminRecordsNotice, adminRecordsClose) are tier `super`, the pane is superOnly,
 * and the prompts reach only the super tier. THE PROMPTS, both built (his words of
 * 5 December 2026: "prompt the coordinator somehow, either in Today and/or as a
 * pop up" — Connect has no Today list, so the queue count on the Admin tile is its
 * Today equivalent, and both surfaces exist): the Admin › Records Requests pane
 * carries a tile count of the requests waiting (queuecounts.mjs, counted only for
 * the super tier), and a super admin opening the portal with requests waiting sees
 * one pop-up per session naming the count and offering the pane.
 *
 * THE MAIL. Both kinds are approved as queued and rendered from srv: copy keys at queue
 * time, like the passkey notes; the sender takes them only while it runs as directors@
 * (recordsClaimable, wired into mail.mjs). The deletion notice is filed under the
 * member's own username against the husk the purge leaves — the outbox's username is a
 * foreign key to people with ON DELETE CASCADE, so the husk outlives the notice, and
 * recordsSweep (recordscore.mjs) deletes the husk once the notice has settled. The
 * claimable gate therefore admits an inactive account for exactly one thing: a deletion
 * notice filed by that account's own completed request.
 *
 * A member may not delete the site out from under its last active super admin: the same
 * guard the people actions use (wouldEmptySuper) refuses, in words, before anything runs.
 *
 * Twin: the Mock's records block in repo/assets/js/app.js answers the same shapes against
 * the demo store. Proof: ops/suite_records.mjs.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { plain } from "../lib/sanitize.mjs";
import { shortId, shownName, wouldEmptySuper } from "../lib/store.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { mailShell, mailEsc } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import {
  RECORDS_KINDS, RECORDS_WORDS_MAX, RECORDS_DAY_MAX, RECORDS_PAGE,
  assembleExport, purgeMember, recordsSweep, recordsShape, keptLine,
} from "../lib/recordscore.mjs";

const fmt = fmtSrv;
const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

export const RECORDS_MAIL_KINDS = ["rec_copy", "rec_notice"];
/* HOW LONG A COORDINATOR'S WRITTEN NOTICE MAY BE. The pane's textarea maxlength reads NOTICE_WORDS_MAX in app.js, the Mock's twin. */
export const NOTICE_WORDS_MAX = 4000;

const MSG = {
  kind: () => fmt("srv:records:refuse-kind", "Choose the kind of request first."),
  words: () => fmt("srv:records:refuse-words", "Say what should be corrected. Nothing was filed."),
  limit: () => fmt("srv:records:refuse-limit", "You have filed the most requests allowed in a day. Nothing more was filed — try again tomorrow."),
  gone: () => fmt("srv:records:refuse-gone", "Your account could not be found. Nothing was filed."),
  lastSuper: () => fmt("srv:records:refuse-last-super", "This account is the site's last active super admin, so it cannot be deleted from here. Ask another super admin to change its permission first. Nothing was deleted."),
  notFound: () => fmt("srv:records:refuse-not-found", "That request is no longer there."),
  settled: () => fmt("srv:records:refuse-settled", "That request is already settled. No email was sent."),
  noticeWords: () => fmt("srv:records:refuse-notice-words", "Write the notice first. Nothing was sent."),
  noAddress: () => fmt("srv:records:refuse-no-address", "That request no longer names an address to write to. Close it instead."),
};

const p = (inner) => `<p style="margin:0 0 16px 0;font-size:16px;line-height:26px;">${inner}</p>`;

/* Render one records email. paragraphs: plain strings, one <p> each; the text twin joins
   them with blank lines. */
function recordsDraw(subjectKey, subjectDefault, headingKey, headingDefault, paragraphs, footKey, footDefault) {
  const subject = fmt(subjectKey, subjectDefault);
  const heading = fmt(headingKey, headingDefault);
  const foot = fmt(footKey, footDefault);
  const html = mailShell(heading, paragraphs.map((t) => p(mailEsc(t))).join(""), foot);
  const text = [heading, "", ...paragraphs, "", foot].join("\n");
  return { subject, html, text };
}

/* The access copy: the assembled export is the body, framed by two editable lines.
   A section the assembly could not read is NAMED in the email (tier-2 review note
   N2, 6 December 2026): a copy that quietly omits a store is a wrong copy, so the
   member is told which part is missing rather than left to trust a partial copy. */
function copyDraw(exportText, missing) {
  const intro = fmt("srv:records:mail-copy-intro", "Here is the copy of the records Badger Supports Connect holds about you, as you requested. It covers your account, your stated preferences, your points and badges, your training progress, your goals, your Compass and quiz records, your volunteering and event sign-ups, the forms you sent through the website, your onboarding answers, your exit survey, your RRR completions, your project assignments and requests, the shoutouts you posted, and the suggestions and reports you sent.");
  const outro = fmt("srv:records:mail-copy-outro", "If something here is wrong, you can file a correction request from the same page. If you did not request this copy, tell a director.");
  const paragraphs = [intro, exportText];
  if (Array.isArray(missing) && missing.length) {
    paragraphs.push(fmt("srv:records:mail-copy-missing", "Part of this copy could not be read and is missing: {sections}. File a correction request from the same page and we will send a complete copy.", { sections: missing.join(", ") }));
  }
  paragraphs.push(outro);
  return recordsDraw("srv:records:mail-copy-subject", "Your Badger Supports Connect records",
    "srv:records:mail-copy-heading", "Your Connect records",
    paragraphs,
    "srv:records:mail-foot", "Sent by Badger Supports Connect because a records request was filed on this account.");
}

/* The deletion notice: what was deleted, in plain lines, then what was kept and why. */
const DELETED_LINES = [
  ["mailUnsent", "srv:records:del-mail", "Email addressed to you that had not been sent yet"],
  ["submissions", "srv:records:del-submissions", "Forms you sent through the website, with their files"],
  ["onboarding", "srv:records:del-onboarding", "Your onboarding answers"],
  ["exitSurveys", "srv:records:del-exits", "Your exit survey"],
  ["rrr", "srv:records:del-rrr", "Your RRR completions"],
  ["problemReports", "srv:records:del-problems", "Problem reports you filed"],
  ["formSync", "srv:records:del-sync", "Form-sync records naming your address"],
  ["invites", "srv:records:del-invites", "Invitations addressed to you"],
  ["signinAttempts", "srv:records:del-attempts", "Sign-in attempt records for your address"],
  ["photos", "srv:records:del-photos", "Your profile photo and portrait"],
  ["shoutouts", "srv:records:del-shoutouts", "Shoutouts you posted"],
  ["projects", "srv:records:del-projects", "Your project assignments and project requests"],
];
function deletionDraw(result) {
  const deleted = (result && result.deleted) || {};
  const lines = DELETED_LINES.filter(([step]) => Number(deleted[step] || 0) > 0)
    .map(([step, key, label]) => `${fmt(key, label)}: ${Number(deleted[step])}`);
  const paragraphs = [
    fmt("srv:records:mail-del-intro", "Your Badger Supports Connect account has been deleted, as you requested. Signing in is closed and the records below were deleted."),
    ...(lines.length ? [fmt("srv:records:mail-del-deleted-head", "Deleted:"), ...lines] : []),
    /* N1 (tier-2 review, 6 December 2026): these stores are cascades off the people
       row, which the purge leaves as a husk until recordsSweep removes it — after
       this notice settles, or within seven days. The old wording said they "were
       deleted" at the moment the notice was sent, which was not yet true. */
    fmt("srv:records:mail-del-cascade", "Your sign-in credentials and passkeys, points and badges, training progress, goals, volunteering records and preferences are deleted when your account itself is removed, which happens once this email has been sent, and within seven days at the latest."),
  ];
  const kept = ((result && result.kept) || []).map(keptLine).filter(Boolean);
  if (kept.length) paragraphs.push(fmt("srv:records:mail-del-kept-head", "Kept, and why:"), ...kept);
  paragraphs.push(fmt("srv:records:mail-del-outro", "If you did not request this deletion, tell a director at once."));
  return recordsDraw("srv:records:mail-del-subject", "Your Connect records were deleted",
    "srv:records:mail-del-heading", "Your Connect records were deleted",
    paragraphs,
    "srv:records:mail-foot", "Sent by Badger Supports Connect because a records request was filed on this account.");
}

/* The super admin's written notice, in the family's frame. */
function noticeDraw(words) {
  return recordsDraw("srv:records:mail-notice-subject", "An update on your records request",
    "srv:records:mail-notice-heading", "An update on your records request",
    [words],
    "srv:records:mail-foot", "Sent by Badger Supports Connect because a records request was filed on this account.");
}

export function recordsCopySample() {
  return copyDraw("Email: member@example.org\nName: Example Member\nPoints earned in total: 40");
}
export function recordsNoticeSample() {
  return noticeDraw(fmt("srv:records:mail-notice-sample", "Your correction has been applied. The phone number on your account now reads the number you gave."));
}

/* Queue one records email, approved, under the member's own username — the passkey-note
   shape. Never throws: the action that prompted it stands either way, and the caller
   records a failed queue on the request rather than reporting a notice that is not
   coming. */
async function queueRecordsMail({ kind, username, draw, requestId, actor }) {
  try {
    return await asMaintenance(async () => {
      const rows = await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                 meta, reply_to, from_name, subject, html, body)
        VALUES (${"m-" + shortId(12)}, ${kind}, ${username}, ${username}, 'approved',
                ${actor || username}, ${actor || username}, NOW(), NOW(),
                ${JSON.stringify({ request: String(requestId || "") })}::jsonb,
                ${VOL_SENDER}, ${VOL_FROM_NAME}, ${draw.subject}, ${draw.html}, ${draw.text})
        RETURNING id`;
      if (rows.length) await wakeMailSender(rows.length);
      return { queued: rows.length };
    });
  } catch (e) {
    console.error("records mail not queued", kind, username, (e && e.message) || e);
    return { queued: 0, failed: true };
  }
}

/* The approved, due records emails the sender may take, by id. Sender gate: mail.mjs asks
   only while it runs as directors@ (invSenderOk), like the passkey notes. An inactive
   account blocks its records mail — with one exception: a deletion notice filed by a
   completed deletion request, because the purge itself made the account inactive (the
   husk), and the notice is the purge's own report. */
export async function recordsClaimable(max) {
  await recordsSweep();
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`
    SELECT o.id FROM mail_outbox o WHERE o.kind = ANY(${RECORDS_MAIL_KINDS}) AND o.state = 'approved'
      AND o.held_at IS NULL AND o.send_after <= NOW()
      AND (NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
           OR (o.kind = 'rec_notice'
               AND EXISTS (SELECT 1 FROM records_requests r
                            WHERE r.kind = 'deletion' AND r.username = o.username
                              AND r.id::text = o.meta ->> 'request')))
     ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}

async function requestRow(id) {
  const rows = await sql`SELECT * FROM records_requests WHERE id = ${id}`;
  return rows.length ? rows[0] : null;
}
async function nameOf(username) {
  if (!username) return "";
  const rows = await sql`SELECT name FROM people WHERE username = ${username}`;
  return rows.length ? shownName(rows[0].name || username) : "";
}

export const recordsRoutes = {
  /* File a request. The username is the session's; the kind is validated against the
     registry; the automation runs before the reply, so the reply states what happened,
     not what will happen. */
  recordsFile: {
    tier: "user",
    async run({ body, session }) {
      const kind = String(body.kind || "");
      if (!RECORDS_KINDS.includes(kind)) return no(MSG.kind());
      const words = plain(body.words, RECORDS_WORDS_MAX);
      if (kind === "correction" && !words) return no(MSG.words());
      const u = session.u;
      const recent = await sql`SELECT COUNT(*)::int AS n FROM records_requests
                                 WHERE username = ${u} AND created_at > NOW() - INTERVAL '1 day'`;
      if (recent[0].n >= RECORDS_DAY_MAX) return no(MSG.limit());
      const me = await sql`SELECT name, tier FROM people WHERE username = ${u}`;
      if (!me.length) return no(MSG.gone());
      if (kind === "deletion" && (await wouldEmptySuper([{ username: u, tier: me[0].tier, active: false }]))) {
        return no(MSG.lastSuper());
      }
      const ins = await sql`
        INSERT INTO records_requests (username, kind, words, state)
        VALUES (${u}, ${kind}, ${words}, 'done') RETURNING *`;
      const row = ins[0];
      const id = Number(row.id);

      if (kind === "access") {
        const exp = await assembleExport(u);
        if (!exp) {
          await sql`UPDATE records_requests SET state = 'failed', result = ${JSON.stringify({ failed: ["export"] })}::jsonb WHERE id = ${id}`;
          return ok({ request: recordsShape(await requestRow(id), ""), outcome: { kind, failed: true },
                      _log: { summary: fmt("srv:records:log-filed", "Records request filed: {kind}", { kind }), target: u } });
        }
        const q = await queueRecordsMail({ kind: "rec_copy", username: u, draw: copyDraw(exp.text, exp.missing), requestId: id });
        const result = { counts: exp.counts, missing: exp.missing };
        await sql`UPDATE records_requests
                     SET result = ${JSON.stringify(result)}::jsonb,
                         notice_state = ${q.queued ? "queued" : ""},
                         state = ${q.queued ? "done" : "failed"}
                   WHERE id = ${id}`;
        return ok({ request: recordsShape(await requestRow(id), ""), outcome: { kind, emailed: !!q.queued },
                    _log: { summary: fmt("srv:records:log-filed", "Records request filed: {kind}", { kind }), target: u } });
      }

      if (kind === "correction") {
        await sql`UPDATE records_requests SET state = 'needs_coordinator' WHERE id = ${id}`;
        return ok({ request: recordsShape(await requestRow(id), ""), outcome: { kind, handler: true },
                    _log: { summary: fmt("srv:records:log-filed", "Records request filed: {kind}", { kind }), target: u } });
      }

      /* deletion */
      const res = await purgeMember(u);
      const failedSteps = res.failed || [];
      const result = { deleted: res.deleted, kept: res.kept, failed: failedSteps, husk: !failedSteps.includes("husk") };
      if (failedSteps.length) {
        await sql`UPDATE records_requests SET state = 'failed', result = ${JSON.stringify(result)}::jsonb WHERE id = ${id}`;
        return ok({ request: recordsShape(await requestRow(id), ""), outcome: { kind, failed: true },
                    _log: { summary: fmt("srv:records:log-filed", "Records request filed: {kind}", { kind }), target: u } });
      }
      const q = await queueRecordsMail({ kind: "rec_notice", username: u, draw: deletionDraw(result), requestId: id });
      await sql`UPDATE records_requests
                   SET result = ${JSON.stringify(result)}::jsonb,
                       notice_state = ${q.queued ? "queued" : ""},
                       state = ${q.queued ? "done" : "failed"}
                 WHERE id = ${id}`;
      return ok({ request: recordsShape(await requestRow(id), ""), outcome: { kind, emailed: !!q.queued },
                  _log: { summary: fmt("srv:records:log-filed", "Records request filed: {kind}", { kind }), target: u } });
    },
  },

  /* The member's own requests, newest first — states and dates only, never another
     member's, and never record content. */
  recordsMine: {
    tier: "user",
    async run({ session }) {
      const rows = await sql`SELECT * FROM records_requests WHERE username = ${session.u}
                              ORDER BY created_at DESC LIMIT 20`;
      return ok({ requests: rows.map((r) => recordsShape(r, "")) });
    },
  },

  /* The super admin's record: every request, with the waiting ones first in the pane's
     own ordering (it sorts). Runs the sweep first, so a settled deletion reads finished. */
  adminRecordsRequests: {
    tier: "super",
    async run() {
      await recordsSweep();
      const rows = await sql`
        SELECT r.*, p.name AS pname FROM records_requests r
          LEFT JOIN people p ON p.username = r.username
         ORDER BY r.created_at DESC LIMIT ${RECORDS_PAGE}`;
      const waiting = rows.filter((r) => r.state === "needs_coordinator" || r.state === "failed").length;
      return ok({ requests: rows.map((r) => recordsShape(r, r.username ? shownName(r.pname || r.username) : "")), waiting });
    },
  },

  /* The super admin sends the notice in his own words: a correction's outcome, or the
     completion report of a purge the automation could not finish cleanly (its steps are
     on the record; the words here say what was done about them). The request settles. */
  adminRecordsNotice: {
    tier: "super",
    async run({ body, session }) {
      const words = plain(body.words, NOTICE_WORDS_MAX);
      if (!words) return no(MSG.noticeWords());
      const row = await requestRow(Number(body.id || 0));
      if (!row) return no(MSG.notFound());
      if (row.state === "done") return no(MSG.settled());
      if (!row.username) return no(MSG.noAddress());
      const q = await queueRecordsMail({ kind: "rec_notice", username: row.username, draw: noticeDraw(words), requestId: Number(row.id), actor: session.u });
      if (!q.queued) return no(fmt("srv:records:refuse-queue", "The email could not be queued. Nothing was sent — try again."));
      await sql`UPDATE records_requests
                   SET state = 'done', notice_state = 'customised', notice_words = ${words},
                       handled_by = ${session.u}, handled_at = NOW()
                 WHERE id = ${Number(row.id)}`;
      const fresh = await requestRow(Number(row.id));
      return ok({ request: recordsShape(fresh, await nameOf(fresh.username)),
                  _log: { summary: fmt("srv:records:log-notice", "Records notice sent: request {id}", { id: Number(row.id) }), target: row.username } });
    },
  },

  /* Close a request with no further email: the correction was already explained another
     way, or there is nothing more to say. The record keeps who closed it and when. */
  adminRecordsClose: {
    tier: "super",
    async run({ body, session }) {
      const row = await requestRow(Number(body.id || 0));
      if (!row) return no(MSG.notFound());
      if (row.state === "done") return no(MSG.settled());
      await sql`UPDATE records_requests
                   SET state = 'done', notice_state = 'none',
                       handled_by = ${session.u}, handled_at = NOW()
                 WHERE id = ${Number(row.id)}`;
      const fresh = await requestRow(Number(row.id));
      return ok({ request: recordsShape(fresh, await nameOf(fresh.username)),
                  _log: { summary: fmt("srv:records:log-closed", "Records request closed: request {id}", { id: Number(row.id) }), target: row.username } });
    },
  },
};
