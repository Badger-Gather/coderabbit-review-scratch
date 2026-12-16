/* problems.mjs — PROBLEM REPORTS: the automatic record of a problem a member was shown with a reference ID, and
 * the one email a burst of problems sends (his direction of 14 November 2026).
 *
 * THE RECORD. Reference IDs already exist (ERR-002, 3 September 2026): netlify/functions/api.mjs mints one per
 * request and the client shows it beside the one failure a member cannot act on. Until now the failure itself was
 * recorded nowhere durable — the function log's line was all there was. Now the router's own failure path calls
 * recordProblem() below, so every server failure lands in `problem_reports` (migration 060) with its reference,
 * when it happened, who was signed in ("" when nobody was), the action they were running, and the error detail
 * the server has. A failure that happens in the browser (the crash screen) is reported by the screen itself
 * through the public `reportProblem` action, and is kept only when the server has no row for that reference —
 * the server's row is the fuller one. One row per reference per source; a repeat report of the same problem
 * changes nothing. NO REPORT ASKS THE MEMBER ANYTHING: there is no form, no extra click, and no reason field —
 * why-recording is banned (his ruling of 14 November 2026). This is not the member-written Issue Reports
 * (netlify/actions/reports.mjs): those are a person's own words about a page, sent on purpose; these are the
 * system's own record of its failures, written whether anyone reports anything or not.
 *
 * THE EMAIL. When many problems land in a short window, ONE email goes out — never one per problem. It is a row
 * in mail_outbox, kind `prob_alert`, approved when queued, from directors@ like the report alerts, registered in
 * the mail registry as an automatic kind, so the Sending Hold and the burst guard treat it the way they treat
 * every other kind. The rule, all of it set on the problem alert settings card of Admin › Report and
 * Problem Alerts: at least `threshold` problems
 * (built-in 10) inside `windowMin` minutes (built-in 60) queue one email, and no second email is queued inside
 * the same window, so a burst that keeps going is emailed about at most once a window. The switch is ON as
 * built — the feature was directed, not offered — and a super admin can turn it off on the same card.
 *
 * THE ADDRESSES. The card carries its own two addresses, and a blank one falls back to the report alert
 * addresses (netlify/actions/reportalerts.mjs) — the routing that already exists for admin alert email — whose
 * own built-in is nicholas@badgersupports.org. So as built, with nothing saved anywhere, a burst emails
 * nicholas@badgersupports.org, and the card shows the addresses in force.
 *
 * NOTHING FAILS BECAUSE OF THIS. recordProblem catches and logs every error and answers; it is called from the
 * router's failure path, after the member's own answer is already decided, and a problem recording itself must
 * never become a second problem.
 *
 * Twin: the Mock's adminProblems, adminSaveProblems, adminRetryProblemAlert, reportProblem and
 * mockQueueProblemAlert in repo/assets/js/app.js. ops/suite_problemreports.mjs compares the two.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { kvGet, shortId, shownName } from "../lib/store.mjs";
import { withBeat, beatOf } from "../lib/quiet.mjs";
import { MAIL_SITE, MAIL_COLOR, MAIL_FONT, mailEsc, mailOneLine, mailShell } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import { invSenderOk } from "./invites.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { readSession } from "../lib/auth.mjs";
import { rptView, rptAddressOk, RPT_DEFAULT_RECIPIENT } from "./reportalerts.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs), like the report alerts': a saved wording
   wins as written, placeholders or not, so the email's words are editable in Admin › Mail › Email Templates. */
const fmt = fmtSrv;

export const PROB_KEY = "problem_alerts";
export const PROB_KIND = "prob_alert";
export const PROB_DEFAULT_THRESHOLD = 10;
export const PROB_DEFAULT_WINDOW_MIN = 60;
export const PROB_THRESHOLD_MIN = 2, PROB_THRESHOLD_MAX = 500;
export const PROB_WINDOW_MIN = 5, PROB_WINDOW_MAX = 1440;
/* How many problem reports the Admin screen lists, and how many failed alert emails it shows. */
const PROB_LIST_MAX = 50;
const PROB_FAILED_MAX = 10;
const PROB_ID_RE = /^m-[0-9a-f]{12}$/;
export const PROB_REF_RE = /^[0-9a-f]{6}$/;

const MSG = {
  stale: () => fmt("srv:prob:stale", "Unable to Save. Somebody changed the problem alerts since you opened them. Reload and make your change again."),
  on: () => fmt("srv:prob:on", "Unable to Save. Choose On or Off."),
  threshold: () => fmt("srv:prob:threshold", "Unable to Save. Choose a whole number of problems from 2 to 500."),
  window: () => fmt("srv:prob:window", "Unable to Save. Choose a whole number of minutes from 5 to 1440."),
  recipient: () => fmt("srv:prob:recipient", "Unable to Save. Enter one badgersupports.org or wisc.edu email address, or leave it blank to use the report alert address."),
  director: () => fmt("srv:prob:director", "Unable to Save. Enter one badgersupports.org or wisc.edu email address for the second address, or leave it blank."),
  same: () => fmt("srv:prob:same", "Unable to Save. Enter a different address for the second address."),
  retry: () => fmt("srv:prob:retry", "Unable to Try Again. That alert is no longer waiting to be tried again."),
};

/* The settings as both halves answer them: every field present, the defaults where nothing was saved. The
   switch is on as built — the feature was directed — where Report Alerts' switch is off as built because
   that feature was offered. */
export function probView(v) {
  const s = v && typeof v === "object" ? v : {};
  return {
    on: s.on !== false,
    threshold: Number.isInteger(s.threshold) && s.threshold >= PROB_THRESHOLD_MIN && s.threshold <= PROB_THRESHOLD_MAX ? s.threshold : PROB_DEFAULT_THRESHOLD,
    windowMin: Number.isInteger(s.windowMin) && s.windowMin >= PROB_WINDOW_MIN && s.windowMin <= PROB_WINDOW_MAX ? s.windowMin : PROB_DEFAULT_WINDOW_MIN,
    recipient: typeof s.recipient === "string" ? s.recipient : "",
    director: typeof s.director === "string" ? s.director : "",
    version: Number.isInteger(s.version) && s.version > 0 ? s.version : 0,
    updatedAt: s.updatedAt || null,
    updatedBy: typeof s.updatedBy === "string" ? s.updatedBy : "",
  };
}
/* A save checked in a fixed order, so both halves refuse the same body with the same sentence. A blank
   address is a good save here — it is the fallback instruction, not a missing one — so there is no
   need-recipient refusal; two identical non-blank addresses are still refused, as the report alerts refuse
   them, because the second row would be the same email twice. */
export function probCheck(body) {
  const b = body || {};
  if (typeof b.on !== "boolean") return { problem: "on" };
  if (!Number.isInteger(b.threshold) || b.threshold < PROB_THRESHOLD_MIN || b.threshold > PROB_THRESHOLD_MAX) return { problem: "threshold" };
  if (!Number.isInteger(b.windowMin) || b.windowMin < PROB_WINDOW_MIN || b.windowMin > PROB_WINDOW_MAX) return { problem: "window" };
  const recipient = typeof b.recipient === "string" ? b.recipient.trim().toLowerCase() : null;
  if (recipient === null || (recipient !== "" && !rptAddressOk(recipient))) return { problem: "recipient" };
  const director = typeof b.director === "string" ? b.director.trim().toLowerCase() : null;
  if (director === null || (director !== "" && !rptAddressOk(director))) return { problem: "director" };
  if (director && director === recipient) return { problem: "same" };
  return { next: { on: b.on, threshold: b.threshold, windowMin: b.windowMin, recipient, director } };
}
/* Every address an alert goes to, in order, each once: this card's address or the Report Alerts one in its
   place, then the same for the second address; the Report Alerts built-in when even that chain is empty. */
export function probAddresses(st, rptSt) {
  const out = [];
  const first = (st && st.recipient) || (rptSt && rptSt.recipient) || "";
  const second = (st && st.director) || (rptSt && rptSt.director) || "";
  for (const a of [first, second]) if (rptAddressOk(a) && !out.includes(a)) out.push(a);
  if (!out.length) out.push(RPT_DEFAULT_RECIPIENT);
  return out;
}

async function readSettings() { return probView(await kvGet(PROB_KEY, null)); }
async function readRptSettings() { return rptView(await kvGet("report_alerts", null)); }

/* ---- what the email says ---- */
const probLink = () => MAIL_SITE + "/#/admin/problems";
function probFrame(heading, rows, text) {
  const C = MAIL_COLOR, F = MAIL_FONT;
  const p = (s, extra) => '<p style="margin:0 0 12px 0;font-family:' + F + ';font-size:15px;line-height:22px;color:' + C.ink + ';' + (extra || "") + '">' + s + "</p>";
  const body = rows.map((r) => r.link
    ? p('<a href="' + mailEsc(r.link) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(r.words) + "</a>")
    : p(mailEsc(r.words))).join("");
  const foot = fmt("srv:prob:foot", "You received this email because problem alerts are enabled in Connect under Admin → Report and Problem Alerts. Sign in to open the review link.");
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs), in place of the bare private frame drawn here before — the same
     rows, the same foot line, the same plain text; the banner, the Baloo 2 heading and the
     footer band are the frame's. */
  const html = mailShell(heading, body, foot, false);
  return { html, text: [heading, ""].concat(text, ["", foot]).join("\n") };
}
/* The burst email: how many problems, over how long, the newest one's reference, and the way in. */
export function probRenderBurst({ n, mins, ref }) {
  const subject = fmt("srv:prob:subject", "Connect problems: {n} in the last {mins} minutes", { n, mins });
  const count = fmt("srv:prob:count", "{n} problems were recorded in the last {mins} minutes.", { n, mins });
  const latest = fmt("srv:prob:latest", "Most recent reference: {ref}", { ref });
  const review = fmt("srv:prob:review", "Review Problem Reports");
  const rows = [{ words: count }, { words: latest }, { words: review, link: probLink() }];
  return { subject, ...probFrame(subject, rows, [count, latest, review + ": " + probLink()]) };
}
/* The drawing the Email Templates preview shows: fixed sample numbers, no record read. */
export function probSample() { return probRenderBurst({ n: 12, mins: 60, ref: "a1b2c3" }); }

/* ---- the record ---- */
/* WHO AN ALERT IS FILED UNDER, the report alerts' rule (alertOwner there): mail_outbox.username must name an
   account, and the claim skips rows whose account is switched off — so the super admin who last saved these
   settings while active, else the first active super admin by address; "" when there is none, and then
   nothing is queued. Twin: mockProbOwner in repo/assets/js/app.js. */
async function probOwner(savedBy) {
  const rows = await sql`SELECT username FROM people WHERE active = TRUE AND (username = ${savedBy || ""} OR tier = 'super')
                          ORDER BY (username = ${savedBy || ""}) DESC, username LIMIT 1`;
  return rows.length ? rows[0].username : "";
}
/* THE BURST RULE, run after a problem is recorded: enough problems inside the window, and no alert email
   already queued or sent inside the same window, queues exactly one email per address. Never throws. */
async function maybeQueueBurst(nowMs) {
  const st = await readSettings();
  if (!st.on) return { queued: 0 };
  const win = st.windowMin;
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM problem_reports WHERE created_at > NOW() - (${win} || ' minutes')::interval`;
  if (n < st.threshold) return { queued: 0 };
  const recent = await sql`SELECT id FROM mail_outbox WHERE kind = ${PROB_KIND} AND state <> 'removed'
                            AND created_at > NOW() - (${win} || ' minutes')::interval LIMIT 1`;
  if (recent.length) return { queued: 0 };
  const to = probAddresses(st, await readRptSettings());
  const owner = await probOwner(st.updatedBy);
  if (!owner) { console.error("problem alert not queued: no active super admin to file it under"); return { queued: 0 }; }
  const latest = await sql`SELECT ref FROM problem_reports ORDER BY created_at DESC, id LIMIT 1`;
  const m = probRenderBurst({ n, mins: win, ref: latest.length ? latest[0].ref : "" });
  const bucket = Math.floor(nowMs / (win * 60000));
  let queued = 0;
  for (const addr of to) {
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body)
      VALUES (${"m-" + shortId(12)}, ${PROB_KIND}, ${owner}, ${addr}, 'approved', ${owner}, ${owner},
              NOW(), NOW(), ${JSON.stringify({ count: n, windowMin: win })}::jsonb, ${"prob:" + bucket + ":" + addr},
              ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    queued += rows.length;
  }
  if (queued) await wakeMailSender(queued);
  return { queued };
}
/* Record one problem. `a` is { ref, source, username, action, page, detail }: the reference the member was
   shown, where the failure happened ('server' from the router's failure path, 'client' from the crash
   screen), who was signed in ("" for nobody), what they were doing, and the error detail there is. One row
   per reference per source — a repeat is a no-op, and the answer says whether this call wrote the row.
   Called with asMaintenance so the recording never counts as an edit. NEVER THROWS. */
export async function recordProblem(a, nowMs = Date.now()) {
  try {
    const ref = String((a && a.ref) || "");
    if (!PROB_REF_RE.test(ref)) return { recorded: false };
    const source = a.source === "client" ? "client" : "server";
    const rows = await asMaintenance(() => sql`
      INSERT INTO problem_reports (id, ref, source, username, action, page, detail)
      VALUES (${"p-" + shortId(12)}, ${ref}, ${source},
              ${mailOneLine(a.username || "").slice(0, 254)}, ${mailOneLine(a.action || "").slice(0, 80)},
              ${mailOneLine(a.page || "").slice(0, 120)}, ${String(a.detail || "").slice(0, 1200)})
      ON CONFLICT DO NOTHING RETURNING id`);
    if (!rows.length) return { recorded: false };
await maybeQueueBurst(nowMs).catch((e) => console.error("problem alert check failed", (e && e.message) || e));
    return { recorded: true };
  } catch (e) {
    console.error("problem not recorded", (a && a.ref) || "", (e && e.message) || e);
    return { recorded: false, failed: true };
  }
}
/* The approved, due alert emails the sender may take, by id: none while the switch is off. mail.mjs asks only
   for a sender running as directors@ (invSenderOk), as it does for the report alerts. */
/* The switch and the owner, settled before any counting, exactly as reportalerts'
   rptGate settles them for its family: shared by probClaimable and the mail check's
   aggregate count (NC-6, netlify/actions/mail.mjs), so the two can never disagree
   about whether alerts may go. */
async function probGate() {
  const st = await readSettings();
  if (!st.on) return false;
  const owner = await probOwner(st.updatedBy);
  if (owner) {
    /* ASK BEFORE WRITING (CONNECT-AWAKE, 9 December 2026). The same shape as report alerts'
       gate (netlify/actions/reportalerts.mjs): this gate is asked on every mail sender check,
       and an UPDATE that runs whether or not a waiting alert needs re-owning counts as a
       change to the quiet layer even when it moves no row, which kept the database awake.
       Ask first; write only when there is a row to move. */
    const stray = await sql`SELECT 1 FROM mail_outbox o
       WHERE o.kind = ${PROB_KIND} AND o.state = 'approved'
         AND EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
       LIMIT 1`;
    if (stray.length) {
      await asMaintenance(() => sql`UPDATE mail_outbox o SET username = ${owner}
        WHERE o.kind = ${PROB_KIND} AND o.state = 'approved'
          AND EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)`);
    }
  }
  return true;
}
/* For the mail check's aggregate count: the gate above, and nothing else. */
export async function probCheckGate() { return probGate(); }
export async function probClaimable(max) {
  if (!(await probGate())) return [];
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`SELECT o.id FROM mail_outbox o WHERE o.kind = ${PROB_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
                            AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                          ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}

const iso = (v) => (v ? new Date(v).toISOString() : null);
const mailRowShape = (r) => ({ id: r.id, to: r.to_addr, subject: r.subject || "", state: r.state, tries: Number(r.tries || 0),
  error: r.error || "", sendAfter: iso(r.send_after), sentAt: iso(r.sent_at) });
const reportShape = (r) => ({ id: r.id, ref: r.ref, source: r.source, username: r.username || "",
  name: r.name ? shownName(r.name) : "", action: r.action || "", page: r.page || "", detail: r.detail || "", at: iso(r.created_at) });

export const problemRoutes = {
  /* ---------- reportProblem · tier `public` ----------
     THE CRASH SCREEN'S OWN REPORT. The screen already shows the reference; this is it reporting the failure
     home, with no press and no question asked of the member. Public because a crash can happen signed out —
     the sign-in page is a page — and the session, when there is one, is read from the call's own token here
     rather than trusted from the body. A reference the server already holds a row for is answered without a
     second row: the server's row carries the fuller detail. Always ok: a failure to report is not a second
     failure to show a member who is already looking at a crash screen. */
  reportProblem: {
    tier: "public",
    shape(body) {
      return PROB_REF_RE.test(String((body && body.ref) || "")) ? null : ok({ recorded: false });
    },
    async run({ body, token }) {
      const ref = String((body && body.ref) || "");
      if (!PROB_REF_RE.test(ref)) return ok({ recorded: false });
      const server = await sql`SELECT id FROM problem_reports WHERE ref = ${ref} AND source = 'server' LIMIT 1`;
      if (server.length) return ok({ recorded: false });
      let username = "";
      try { const s = token ? await readSession(token) : null; if (s && s.u) username = s.u; } catch { /* anonymous */ }
      const r = await recordProblem({ ref, source: "client", username,
        page: String((body && body.page) || ""), detail: String((body && body.message) || "") });
      return ok({ recorded: !!r.recorded });
    },
  },

  /* ---------- adminProblems · tier `super` ----------
     The reports themselves (newest first), the counts, the alert settings with the addresses in force, and
     the alert email's delivery state, in the report alerts pane's shape. */
  adminProblems: {
    tier: "super",
    async run() {
      const settings = await readSettings();
      const addresses = probAddresses(settings, await readRptSettings());
      const reports = await sql`
        SELECT pr.*, COALESCE(p.name, '') AS name FROM problem_reports pr
          LEFT JOIN people p ON p.username = pr.username
         ORDER BY pr.created_at DESC, pr.id LIMIT ${PROB_LIST_MAX}`;
      const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM problem_reports`;
      const [{ hour }] = await sql`SELECT COUNT(*)::int AS hour FROM problem_reports WHERE created_at > NOW() - INTERVAL '1 hour'`;
      const [{ day }] = await sql`SELECT COUNT(*)::int AS day FROM problem_reports WHERE created_at > NOW() - INTERVAL '24 hours'`;
      const hb = withBeat((await kvGet("mail_transport", null)) || {}, "lastCheckAt", await beatOf("mail"));
      const last = await sql`SELECT * FROM mail_outbox WHERE kind = ${PROB_KIND} AND state = 'sent' ORDER BY sent_at DESC NULLS LAST, id LIMIT 1`;
      const failed = await sql`SELECT * FROM mail_outbox WHERE kind = ${PROB_KIND} AND state = 'failed' ORDER BY created_at DESC, id LIMIT ${PROB_FAILED_MAX}`;
      const [{ n: failedTotal }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind = ${PROB_KIND} AND state = 'failed'`;
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind = ${PROB_KIND} AND state IN ('approved', 'sending')`;
      const by = settings.updatedBy ? await sql`SELECT name FROM people WHERE username = ${settings.updatedBy}` : [];
      return ok({
        settings, addresses, counts: { hour, day, total }, reports: reports.map(reportShape),
        updatedByName: by.length && by[0].name ? shownName(by[0].name) : "",
        senderOk: invSenderOk({ account: hb.account, version: hb.version }),
        last: last.length ? mailRowShape(last[0]) : null, waiting: n, failedTotal, failed: failed.map(mailRowShape),
      });
    },
  },

  /* ---------- adminSaveProblems · tier `super` ----------
     The whole setting at once, against the version the screen read. Queues nothing and sends nothing. */
  adminSaveProblems: {
    tier: "super",
    async run({ body, session }) {
      const was = await readSettings();
      if (Number(body.expectedVersion) !== was.version) return no(MSG.stale());
      const c = probCheck(body);
      if (c.problem) return no(MSG[c.problem]());
      const next = { ...c.next, version: was.version + 1, updatedAt: new Date().toISOString(), updatedBy: session.u };
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${PROB_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE COALESCE((kv.value->>'version')::int, 0) = ${was.version}::int
        RETURNING key`;
      if (saved.length !== 1) return no(MSG.stale());
      const brief = (s) => ({ on: s.on, threshold: s.threshold, windowMin: s.windowMin, recipient: s.recipient, director: s.director, version: s.version });
      return ok({ settings: probView(next), addresses: probAddresses(probView(next), await readRptSettings()),
                  _log: { target: PROB_KEY, prev: brief(was), next: brief(next) } });
    },
  },

  /* ---------- adminRetryProblemAlert · tier `super` ----------
     TRY AGAIN: a failed alert email goes back in the queue, due now, with its tries counted afresh. */
  adminRetryProblemAlert: {
    tier: "super",
    async run({ body }) {
      const id = String(body.id || "");
      const rows = PROB_ID_RE.test(id) ? await sql`
        UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', tries = 0, closed_at = NULL
         WHERE id = ${id} AND kind = ${PROB_KIND} AND state = 'failed'
        RETURNING id` : [];
      if (!rows.length) return no(MSG.retry());
      return ok({ id, _log: { target: id, next: { state: "approved" } } });
    },
  },
};
