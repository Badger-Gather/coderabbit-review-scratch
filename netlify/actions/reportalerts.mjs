/* reportalerts.mjs — REPORT ALERTS: an email to each of two addresses when a member, the website or a bug report sends Connect a
 * report (CONNECT-NOTIFICATION-SETTINGS parts 1 and 2).
 *
 * ON AS SHIPPED — production switched it on (10 Nov 2026) and the shipped default follows it; a super admin may switch it off. One kv row, `report_alerts`, holds the switch, the two addresses (`recipient`
 * and `director`), which kinds of report alert, and the timing. Switching on needs both addresses, and they must differ.
 * Every alert goes to each address as its own row, so one address failing never holds back the other. While it is off, or a kind is off, a report queues nothing. Saving the settings
 * queues nothing and sends nothing.
 *
 * WHAT AN ALERT SAYS: the kind of report, the resource's name when the report is about one, and a link to the
 * screen where it is reviewed — never who sent it, their address, or what they wrote. The link still needs a sign-in
 * and the permission that screen already asks for.
 *
 * HOW IT LEAVES: as a row in mail_outbox, kind `rpt_alert`, approved when queued, from directors@ like the volunteer and
 * invitation emails. netlify/actions/mail.mjs hands one to the sender only while the switch is on AND the sender runs
 * as directors@ at version 2 or later (invSenderOk); it retries a passing refusal the way it retries those, and keeps
 * these rows out of the Email pane. A failed one is shown here with Try Again.
 *
 * TIMING: "now" queues one email per report per address, named by the report and the address
 * (dedupe_key rpt:<category>:<ref>:<address>), so a report delivered twice is still one email to each. "daily" keeps one email per Madison day per recipient (rpt:day:<date>:<address>), due
 * at the chosen hour, and redraws it from that day's counts while it is still approved; a row the sender has taken is
 * never touched again, and a later report goes into the next day's.
 *
 * A REPORT NEVER FAILS BECAUSE OF THIS: queueReportAlert catches and logs every error and answers.
 *
 * Twin: the Mock's adminReportAlerts, adminSaveReportAlerts, adminRetryReportAlert and mockQueueReportAlert in
 * repo/assets/js/app.js. ops/suite_reportalerts.mjs compares the two.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { kvGet, shortId, shownName } from "../lib/store.mjs";
import { withBeat, beatOf } from "../lib/quiet.mjs";
import { MAIL_SITE, MAIL_TZ, MAIL_COLOR, MAIL_FONT, mailEsc, mailOneLine, mailShell } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays } from "../lib/volcore.mjs";
import { invSenderOk } from "./invites.mjs";
import { effectiveCatalog } from "./spill.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs): a wording saved in the overrides
   document wins over the built-in as written, placeholders or not, so its email wording is editable in
   Admin › Mail › Email Templates like the word-store families'. Unprimed, fmtSrv answers with the
   built-in — the same words the key-ignoring fmt here always produced. */
const fmt = fmtSrv;

export const RPT_KEY = "report_alerts";
export const RPT_KIND = "rpt_alert";
export const RPT_CATEGORIES = ["resource", "website", "issue"];
export const RPT_TIMINGS = ["now", "daily"];
export const RPT_DEFAULT_RECIPIENT = "nicholas@badgersupports.org";
export const RPT_DEFAULT_HOUR = 8;
export const RPT_DEFAULT_DIRECTOR = "directors@badgersupports.org";
/* How many failed alerts the screen lists. */
const RPT_FAILED_MAX = 10;
const RPT_ID_RE = /^m-[0-9a-f]{12}$/;

const MSG = {
  stale: () => fmt("srv:rpt:stale", "Unable to Save. Somebody changed the report alerts since you opened them. Reload and make your change again."),
  on: () => fmt("srv:rpt:on", "Unable to Save. Choose On or Off."),
  recipient: () => fmt("srv:rpt:recipient", "Unable to Save. Enter one badgersupports.org or wisc.edu email address."),
  needRecipient: () => fmt("srv:rpt:need-recipient", "Unable to Switch On. Enter the address the alerts go to."),
  director: () => fmt("srv:rpt:director", "Unable to Save. Enter one badgersupports.org or wisc.edu email address for the director."),
  needDirector: () => fmt("srv:rpt:need-director", "Unable to Switch On. Enter the director's address as well."),
  same: () => fmt("srv:rpt:same", "Unable to Save. Enter a different address for the director."),
  categories: () => fmt("srv:rpt:categories", "Unable to Save. Tick or untick each kind of report."),
  timing: () => fmt("srv:rpt:timing", "Unable to Save. Choose At Once or Once a Day."),
  hour: () => fmt("srv:rpt:hour", "Unable to Save. Choose an hour from 0 to 23."),
  retry: () => fmt("srv:rpt:retry", "Unable to Try Again. That alert is no longer waiting to be tried again."),
};

/* An address alerts may go to: one address on badgersupports.org or wisc.edu. */
export function rptAddressOk(v) {
  return typeof v === "string" && v.length <= 254 && /^[A-Za-z0-9._%+-]+@(badgersupports\.org|wisc\.edu)$/i.test(v);
}
/* The settings as both halves answer them: every field present, the defaults where nothing was saved. */
export function rptView(v) {
  const s = v && typeof v === "object" ? v : {};
  const c = s.categories && typeof s.categories === "object" ? s.categories : {};
  const hour = Number.isInteger(s.hour) && s.hour >= 0 && s.hour <= 23 ? s.hour : RPT_DEFAULT_HOUR;
  return {
    on: s.on !== false,
    recipient: typeof s.recipient === "string" ? s.recipient : RPT_DEFAULT_RECIPIENT,
    director: typeof s.director === "string" ? s.director : RPT_DEFAULT_DIRECTOR,
    categories: { resource: c.resource !== false, website: c.website !== false, issue: c.issue !== false },
    timing: RPT_TIMINGS.includes(s.timing) ? s.timing : "now",
    hour,
    version: Number.isInteger(s.version) && s.version > 0 ? s.version : 0,
    updatedAt: s.updatedAt || null,
    updatedBy: typeof s.updatedBy === "string" ? s.updatedBy : "",
  };
}
/* A save checked in a fixed order, so both halves refuse the same body with the same sentence. */
export function rptCheck(body) {
  const b = body || {};
  if (typeof b.on !== "boolean") return { problem: "on" };
  const recipient = typeof b.recipient === "string" ? b.recipient.trim().toLowerCase() : null;
  if (recipient === null || (recipient !== "" && !rptAddressOk(recipient))) return { problem: "recipient" };
  if (b.on && !recipient) return { problem: "needRecipient" };
  const director = typeof b.director === "string" ? b.director.trim().toLowerCase() : null;
  if (director === null || (director !== "" && !rptAddressOk(director))) return { problem: "director" };
  if (b.on && !director) return { problem: "needDirector" };
  if (director && director === recipient) return { problem: "same" };
  const c = b.categories;
  if (!c || typeof c !== "object" || Array.isArray(c) || RPT_CATEGORIES.some((k) => typeof c[k] !== "boolean")) return { problem: "categories" };
  if (!RPT_TIMINGS.includes(b.timing)) return { problem: "timing" };
  if (!Number.isInteger(b.hour) || b.hour < 0 || b.hour > 23) return { problem: "hour" };
  return { next: { on: b.on, recipient, director, categories: { resource: c.resource, website: c.website, issue: c.issue }, timing: b.timing, hour: b.hour } };
}

/* ---- what an alert says ---- */
const rptLink = (category) => MAIL_SITE + (category === "issue" ? "/#/admin/reports" : "/#/admin/suggestions");
function rptKindWords(category, detail) {
  if (category === "issue") return fmt("srv:rpt:kind-issue", "Issue report");
  if (category === "website") {
    if (detail === "problem") return fmt("srv:rpt:kind-web-problem", "Website report: a problem with a resource");
    if (detail === "new") return fmt("srv:rpt:kind-web-new", "Website report: a new resource to add");
    return fmt("srv:rpt:kind-web-update", "Website report: an update to a resource");
  }
  return fmt("srv:rpt:kind-resource", "Resource suggestion from a member");
}
const rptCountWords = (category) => category === "issue" ? fmt("srv:rpt:count-issue", "Issue reports")
  : category === "website" ? fmt("srv:rpt:count-website", "Website resource reports")
  : fmt("srv:rpt:count-resource", "Resource suggestions from members");
const rptReview = (category) => category === "issue" ? fmt("srv:rpt:review-issue", "Review Issue Reports")
  : fmt("srv:rpt:review-suggestions", "Review Resource Suggestions");
function rptFrame(heading, rows, text) {
  const C = MAIL_COLOR, F = MAIL_FONT;
  const p = (s, extra) => '<p style="margin:0 0 12px 0;font-family:' + F + ';font-size:15px;line-height:22px;color:' + C.ink + ';' + (extra || "") + '">' + s + "</p>";
  const body = rows.map((r) => r.link
    ? p('<a href="' + mailEsc(r.link) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(r.words) + "</a>")
    : p(mailEsc(r.words))).join("");
  const foot = fmt("srv:rpt:foot", "You received this email because report alerts are enabled in Connect under Admin → Report and Problem Alerts. Sign in to open the review links.");
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs), in place of the bare private frame drawn here before — the same
     rows, the same foot line, the same plain text; the banner, the Baloo 2 heading and the
     footer band are the frame's. */
  const html = mailShell(heading, body, foot, false);
  return { html, text: [heading, ""].concat(text, ["", foot]).join("\n") };
}
/* One report, at once. `rname` is the resource's name as the report row holds it, or "". */
export function rptRenderOne(category, detail, rname) {
  const kind = rptKindWords(category, detail), name = mailOneLine(rname).slice(0, 200), link = rptLink(category);
  const subject = fmt("srv:rpt:subject-one", "New on Connect: {kind}", { kind });
  const rows = [{ words: kind }];
  const text = [kind];
  if (name) {
    const r = fmt("srv:rpt:resource", "Resource: {name}", { name });
    rows.push({ words: r }); text.push(r);
  }
  rows.push({ words: rptReview(category), link }); text.push(rptReview(category) + ": " + link);
  return { subject, ...rptFrame(subject, rows, text) };
}
/* One Madison day's alerts, from that day's counts. */
export function rptRenderDay(day, counts) {
  const p = String(day).split("-").map(Number);
  const when = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString("en-US", { timeZone: MAIL_TZ, weekday: "long", month: "long", day: "numeric" });
  const total = RPT_CATEGORIES.reduce((n, k) => n + (Number(counts && counts[k]) || 0), 0);
  const subject = fmt("srv:rpt:subject-day", "Connect reports for {when}: {n} new", { when, n: total });
  const rows = [], text = [];
  for (const k of RPT_CATEGORIES) {
    const n = Number(counts && counts[k]) || 0;
    if (!n) continue;
    const line = rptCountWords(k) + ": " + n;
    rows.push({ words: line }, { words: rptReview(k), link: rptLink(k) });
    text.push(line, rptReview(k) + ": " + rptLink(k));
  }
  return { subject, ...rptFrame(subject, rows, text) };
}
/* When a daily alert queued at `nowMs` leaves: the chosen hour, Madison time, today, or tomorrow once it has passed. */
export function rptSlot(nowMs, hour) {
  const hh = (hour < 10 ? "0" : "") + hour + ":00";
  let day = volLocal(new Date(nowMs).toISOString()).date;
  let at = volInstant(day, hh);
  if (Date.parse(at) <= nowMs) { day = volAddDays(day, 1); at = volInstant(day, hh); }
  return { day, at, hh };
}

async function readSettings() { return rptView(await kvGet(RPT_KEY, null)); }
/* Every address an alert goes to, in order, each once: the recipient, then the director. */
export function rptAddresses(st) {
  const out = [];
  for (const a of [st && st.recipient, st && st.director]) if (rptAddressOk(a) && !out.includes(a)) out.push(a);
  return out;
}

/* ---- the queue ----
   `a` is { category, ref, res, detail }: `ref` names the report (its row id, or the website's ref), `res` its
   resource's library id or "", `detail` the website report's kind. Nothing about who sent it. */
/* WHO AN ALERT IS FILED UNDER. mail_outbox.username must name an account (a foreign key that cascades on removal), and the
   claim skips rows whose account is switched off. So: the super admin who last saved the settings while they are active,
   otherwise the first active super admin by address; "" when there is none, and then nothing is queued.
   Twin: mockRptOwner in repo/assets/js/app.js. */
async function alertOwner(savedBy) {
  const rows = await sql`SELECT username FROM people WHERE active = TRUE AND (username = ${savedBy || ""} OR tier IN ('super', 'webadmin'))
                          ORDER BY (username = ${savedBy || ""}) DESC, username LIMIT 1`;
  return rows.length ? rows[0].username : "";
}
/* A resource's name as Connect's own library holds it (effectiveCatalog, the Resources page's answer), looked up by id.
   Never the text a report carried: that is the reporter's, and an alert carries none of it. "" when nothing matches. */
async function libraryName(res) {
  const id = String(res || "");
  if (!id) return "";
  const hit = (await effectiveCatalog()).items.find((it) => it && String(it.id) === id);
  return hit ? String(hit.name || "") : "";
}
async function queueOne(a, nowMs) {
  const st = await readSettings();
  const category = RPT_CATEGORIES.includes(a.category) ? a.category : "";
  const to = rptAddresses(st);
  if (!category || !st.on || !st.categories[category] || !to.length) return { queued: 0 };
  const owner = await alertOwner(st.updatedBy);
  if (!owner) { console.error("report alert not queued: no active super admin to file it under"); return { queued: 0 }; }
  let queued = 0;
  if (st.timing === "now") {
    const m = rptRenderOne(category, a.detail, await libraryName(a.res));
    for (const addr of to) {
      const rows = await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                 meta, dedupe_key, reply_to, from_name, subject, html, body)
        VALUES (${"m-" + shortId(12)}, ${RPT_KIND}, ${owner}, ${addr}, 'approved', ${owner}, ${owner},
                NOW(), NOW(), ${JSON.stringify({ category, timing: "now" })}::jsonb, ${"rpt:" + category + ":" + String(a.ref) + ":" + addr},
                ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
      queued += rows.length;
    }
    if (queued) await wakeMailSender(queued);
    return { queued };
  }
  for (const addr of to) queued += await countInDay(addr, category, owner, nowMs, st.hour);
  return { queued };
}
/* One report counted into one address's email for its Madison day: 1 when counted, 0 when both days' were taken. */
async function countInDay(addr, category, owner, nowMs, hour) {
  let slot = rptSlot(nowMs, hour);
  for (let i = 0; i < 2; i++) {
    const key = "rpt:day:" + slot.day + ":" + addr;
    await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name)
      VALUES (${"m-" + shortId(12)}, ${RPT_KIND}, ${owner}, ${addr}, 'approved', ${owner}, ${owner},
              NOW(), ${slot.at}::timestamptz, ${JSON.stringify({ timing: "daily", day: slot.day, counts: {} })}::jsonb, ${key},
              ${VOL_SENDER}, ${VOL_FROM_NAME})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`;
    /* Counted and redrawn only while approved: a row the sender has taken is never changed. */
    const got = await sql`
      UPDATE mail_outbox
         SET meta = jsonb_set(meta, '{counts}', COALESCE(meta->'counts', '{}'::jsonb) ||
                    jsonb_build_object(${category}::text, COALESCE((meta->'counts'->>${category}::text)::int, 0) + 1))
       WHERE dedupe_key = ${key} AND kind = ${RPT_KIND} AND state = 'approved'
      RETURNING id, meta`;
    if (got.length) {
      const m = rptRenderDay(slot.day, got[0].meta.counts);
      /* Only the newest count's drawing lands: a report counted meanwhile draws its own. */
      await sql`UPDATE mail_outbox SET subject = ${m.subject}, html = ${m.html}, body = ${m.text}
                 WHERE id = ${got[0].id} AND state = 'approved' AND meta = ${JSON.stringify(got[0].meta)}::jsonb`;
      return 1;
    }
    const next = volAddDays(slot.day, 1);
    slot = { day: next, at: volInstant(next, slot.hh), hh: slot.hh };
  }
  return 0;
}
/* Called after a report's own row is written. Never throws: a failure to queue is logged and the report stands. */
export async function queueReportAlert(a, nowMs = Date.now()) {
  try {
    return await asMaintenance(() => queueOne(a || {}, nowMs));
  } catch (e) {
    console.error("report alert not queued", (a && a.category) || "", (e && e.message) || e);
    return { queued: 0, failed: true };
  }
}
/* The approved, due alerts the sender may take, by id: none while the switch is off. mail.mjs asks only for a sender
   running as directors@ (invSenderOk). */
/* The switch and the owner, settled before any counting: off means no alerts are counted
   and nothing moves; on means an alert whose account was switched off first moves to the
   current owner, so it is neither stranded nor counted as due while the claim (which skips
   switched-off accounts) refuses it. Shared by rptClaimable and the mail check's aggregate
   count (NC-6, netlify/actions/mail.mjs), so the two can never disagree about whether
   alerts may go. */
async function rptGate() {
  const st = await readSettings();
  if (!st.on) return false;
  const owner = await alertOwner(st.updatedBy);
  if (owner) {
    /* ASK BEFORE WRITING (CONNECT-AWAKE, 9 December 2026). This gate is asked on every mail
       sender check (netlify/actions/mail.mjs, the aggregate count), and the UPDATE below ran
       on every one of those checks whether or not a waiting alert needed re-owning. A write
       statement that moves no row still counts as a change to the quiet layer
       (netlify/lib/db.mjs), so each check spoiled the note its own run had just left, the next
       check could never be answered from the note, and the database never slept. Ask first:
       the UPDATE runs exactly as before when a waiting alert is filed under a switched-off
       account, and not at all when there is nothing to move. */
    const stray = await sql`SELECT 1 FROM mail_outbox o
       WHERE o.kind = ${RPT_KIND} AND o.state = 'approved'
         AND EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
       LIMIT 1`;
    if (stray.length) {
      await asMaintenance(() => sql`UPDATE mail_outbox o SET username = ${owner}
        WHERE o.kind = ${RPT_KIND} AND o.state = 'approved'
          AND EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)`);
    }
  }
  return true;
}
/* For the mail check's aggregate count: the gate above, and nothing else. */
export async function rptCheckGate() { return rptGate(); }
export async function rptClaimable(max) {
  if (!(await rptGate())) return [];
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`SELECT o.id FROM mail_outbox o WHERE o.kind = ${RPT_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
                            AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                          ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}

const iso = (v) => (v ? new Date(v).toISOString() : null);
const rowShape = (r) => ({ id: r.id, to: r.to_addr, subject: r.subject || "", state: r.state, tries: Number(r.tries || 0),
  error: r.error || "", sendAfter: iso(r.send_after), sentAt: iso(r.sent_at) });

export const reportAlertRoutes = {
  /* ---------- adminReportAlerts · tier `super` ----------
     The settings, whether the sender runs where alerts can go, the last alert sent, how many wait, and the failed ones. */
  adminReportAlerts: {
    tier: "super",
    async run() {
      const settings = await readSettings();
      const hb = withBeat((await kvGet("mail_transport", null)) || {}, "lastCheckAt", await beatOf("mail"));
      const last = await sql`SELECT * FROM mail_outbox WHERE kind = ${RPT_KIND} AND state = 'sent' ORDER BY sent_at DESC NULLS LAST, id LIMIT 1`;
      const failed = await sql`SELECT * FROM mail_outbox WHERE kind = ${RPT_KIND} AND state = 'failed' ORDER BY created_at DESC, id LIMIT ${RPT_FAILED_MAX}`;
      const [{ n: failedTotal }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind = ${RPT_KIND} AND state = 'failed'`;
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind = ${RPT_KIND} AND state IN ('approved', 'sending')`;
      const by = settings.updatedBy ? await sql`SELECT name FROM people WHERE username = ${settings.updatedBy}` : [];
      return ok({
        settings, updatedByName: by.length && by[0].name ? shownName(by[0].name) : "",
        senderOk: invSenderOk({ account: hb.account, version: hb.version }),
        last: last.length ? rowShape(last[0]) : null, waiting: n, failedTotal, failed: failed.map(rowShape),
      });
    },
  },

  /* ---------- adminSaveReportAlerts · tier `super` ----------
     The whole setting at once, against the version the screen read. Queues nothing and sends nothing. */
  adminSaveReportAlerts: {
    tier: "super",
    async run({ body, session }) {
      const was = await readSettings();
      if (Number(body.expectedVersion) !== was.version) return no(MSG.stale());
      const c = rptCheck(body);
      if (c.problem) return no(MSG[c.problem]());
      const next = { ...c.next, version: was.version + 1, updatedAt: new Date().toISOString(), updatedBy: session.u };
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${RPT_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE COALESCE((kv.value->>'version')::int, 0) = ${was.version}::int
        RETURNING key`;
      if (saved.length !== 1) return no(MSG.stale());
      const brief = (s) => ({ on: s.on, recipient: s.recipient, director: s.director, categories: s.categories, timing: s.timing, hour: s.hour, version: s.version });
      return ok({ settings: rptView(next), _log: { target: RPT_KEY, prev: brief(was), next: brief(next) } });
    },
  },

  /* ---------- adminRetryReportAlert · tier `super` ----------
     TRY AGAIN: a failed alert goes back in the queue, due now, with its tries counted afresh. */
  adminRetryReportAlert: {
    tier: "super",
    async run({ body }) {
      const id = String(body.id || "");
      const rows = RPT_ID_RE.test(id) ? await sql`
        UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', tries = 0, closed_at = NULL
         WHERE id = ${id} AND kind = ${RPT_KIND} AND state = 'failed'
        RETURNING id` : [];
      if (!rows.length) return no(MSG.retry());
      return ok({ id, _log: { target: id, next: { state: "approved" } } });
    },
  },
};
