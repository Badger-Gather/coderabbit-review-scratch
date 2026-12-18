/* HOW OFTEN EACH KIND OF EMAIL IS OPENED, NEVER BY WHOM.
 *
 * The owner, 16 October 2026: "I want to embed the email tracking pixel into all of the emails to be able to track if
 * they were opened, it doesn't need to be individualize, just aggregate, look at how this was done on connect. The
 * dashboard to view the results should be restricted to admin." It reverses "There is no tracking pixel"
 * (site/shared/render-email.mjs) for every email sent from now on, as Connect's ruling of the same day did there
 * (its netlify/actions/opens.mjs, whose boundary this follows).
 *
 * THE BOUNDARY:
 *   · Each email handed to the sender carries one transparent 1 × 1 picture at the end, whose address names the email's
 *     template and a random code signed with a key only the server holds, so a made-up address counts nothing. It is
 *     added by the claim (queue.mjs), after the queued row was written, in what the sender is given and nowhere else:
 *     no table, log or audit row holds a code beside a recipient. The one copy of the two together is the email itself,
 *     in the sending account's Sent folder. Previews, the test mailbox and drafts carry no picture.
 *   · AN OPEN ROW HOLDS EXACTLY: the code, the template, whether it was test mail, the day it was first opened and how
 *     many fetches counted. Never an IP address, a browser, a cookie, a referrer, a place, an account or a time of day.
 *     The picture's request is read for its path and nothing else, and nothing about it is logged.
 *   · COUNTS ARE ESTIMATES, AND THE DASHBOARD SAYS SO: Apple Mail fetches pictures before anyone reads; Gmail fetches
 *     through its own server and may answer a repeat open from its copy; Outlook and UW mail may hide pictures until
 *     the reader allows them.
 *   · IT NEVER TELLS ANYONE WHO OPENED AN EMAIL. Figures for a template and period are shown only once at least
 *     OPEN_FLOOR emails carried the picture: one open of one email would say who opened it.
 *   · THE TECHNICAL COORDINATOR SEES THEM, AND ADMINS WITH THEM (the `mail.opens` permission:
 *     master-only until the owner's ruling of 7 December 2026 gave it to the Technical
 *     Coordinator - the site_reports duty in roles.mjs - superseding his ruling of
 *     16 October 2026). The server decides.
 *   · Without SPILL_RATE_KEY there is no key to sign with, so no email carries a picture (fail closed). */

import crypto from "node:crypto";
import { config } from "../config.mjs";
import { hmacB64u } from "../crypto.mjs";
import { escapeHtml } from "../../../site/shared/markup.mjs";
import { TEMPLATES } from "../../../site/shared/email-templates.mjs";

export const OPEN_FLOOR = 5;
export const OPEN_FETCH_MAX = 20;
export const OPEN_KEEP_DAYS = 730;
export const OPEN_PERIODS = [30, 90, 365];
const WEEKS = 12;

export const OPEN_PATH = "/api/public/open";
const KEY_RE = /^[a-z][a-z0-9_]{0,59}$/;
const CODE_RE = /^[A-Za-z0-9_-]{32}$/;

/* The transparent 1 × 1 GIF every picture address answers with, whatever it records. */
export const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

const signingKey = () => { const k = config().rateKey; return k ? hmacB64u(k, "spill-email-opens-v1") : null; };
const sign = (key, templateKey, isTest, nonce) => hmacB64u(key, `${templateKey}\u0000${isTest ? 1 : 0}\u0000${nonce}`).slice(0, 16);

/* The picture for one email, or "" when there is no key. */
export function openPicture({ origin, templateKey, isTest }) {
  const key = signingKey();
  if (!key || !KEY_RE.test(String(templateKey || ""))) return "";
  const nonce = crypto.randomBytes(12).toString("base64url");
  const src = `${String(origin || "").replace(/\/$/, "")}${OPEN_PATH}/${templateKey}/${nonce}${sign(key, templateKey, isTest, nonce)}.gif`;
  return `<img src="${escapeHtml(src)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;margin:0;padding:0">`;
}

/* The email with its picture at the very end, after everything a reader sees. */
export function withPicture(html, picture) {
  if (!picture) return html;
  const s = String(html || "");
  return /<\/body>/i.test(s) ? s.replace(/<\/body>/i, `${picture}\n</body>`) : s + picture;
}

/* What a fetched address says, or null when it is not one this server signed. */
export function readAddress(path) {
  const m = /^\/api\/public\/open\/([a-z][a-z0-9_]{0,59})\/([A-Za-z0-9_-]{32})\.gif$/.exec(String(path || ""));
  const key = signingKey();
  if (!m || !key || !CODE_RE.test(m[2])) return null;
  const [templateKey, code] = [m[1], m[2]];
  const nonce = code.slice(0, 16), sig = code.slice(16);
  for (const isTest of [false, true]) {
    if (crypto.timingSafeEqual(Buffer.from(sign(key, templateKey, isTest, nonce)), Buffer.from(sig))) return { templateKey, code, isTest };
  }
  return null;
}

/* Count one fetch: the first makes the email's row, later ones add to it up to OPEN_FETCH_MAX. */
export async function recordOpen(db, path) {
  const o = readAddress(path);
  if (!o) return false;
  await db.query(
    `INSERT INTO email_opens (code, template_key, is_test, day) VALUES ($1, $2, $3, (NOW() AT TIME ZONE 'UTC')::date)
     ON CONFLICT (code) DO UPDATE SET fetches = LEAST(email_opens.fetches + 1, ${OPEN_FETCH_MAX})`,
    [o.code, o.templateKey, o.isTest]);
  return true;
}

export async function sweepOpens(db) {
  await db.query(`DELETE FROM email_opens WHERE day < (NOW() AT TIME ZONE 'UTC')::date - $1::int`, [OPEN_KEEP_DAYS]);
}

/* The dashboard (Operations › Email Opens): each template's emails that carried the picture in the last `days`, how many
 * of them were opened and how often, and a week-by-week line for one template or all; figures under OPEN_FLOOR are
 * withheld. Test mail is counted apart, as a check that the picture works. */
export async function openFigures(db, { days = 30, template = "" } = {}) {
  const period = OPEN_PERIODS.includes(Number(days)) ? Number(days) : OPEN_PERIODS[0];
  const only = TEMPLATES[template] ? template : "";
  const sent = (await db.query(
    `SELECT template_key, COUNT(*)::int AS n FROM outbound_messages
      WHERE status = 'sent' AND has_picture AND NOT is_test AND sent_at >= NOW() - ($1 * INTERVAL '1 day')
      GROUP BY template_key`, [period])).rows;
  const opened = (await db.query(
    `SELECT template_key, COUNT(*)::int AS n, COALESCE(SUM(fetches), 0)::int AS fetches FROM email_opens
      WHERE NOT is_test AND day >= (NOW() AT TIME ZONE 'UTC')::date - $1::int GROUP BY template_key`, [period])).rows;
  const byKey = new Map();
  for (const r of sent) byKey.set(r.template_key, { sent: r.n, opened: 0, fetches: 0 });
  for (const r of opened) { const x = byKey.get(r.template_key) || { sent: 0, opened: 0, fetches: 0 }; x.opened = r.n; x.fetches = r.fetches; byKey.set(r.template_key, x); }
  const figure = (sentN, openedN, fetches) => (sentN >= OPEN_FLOOR
    ? { sent: sentN, shown: true, opened: Math.min(openedN, sentN), opens: fetches, rate: Math.min(openedN, sentN) / sentN }
    : { sent: sentN, shown: false });
  const rows = [...byKey.entries()].filter(([k]) => TEMPLATES[k]).map(([k, x]) => ({ template: k, ...figure(x.sent, x.opened, x.fetches) }))
    .sort((a, b) => b.sent - a.sent || a.template.localeCompare(b.template));
  const all = rows.reduce((acc, r) => { const x = byKey.get(r.template); acc.sent += x.sent; acc.opened += Math.min(x.opened, x.sent); acc.fetches += x.fetches; return acc; }, { sent: 0, opened: 0, fetches: 0 });

  // Week by week, newest last: the emails sent that week, and the emails first opened that week.
  const weekSent = (await db.query(
    `SELECT date_trunc('week', sent_at AT TIME ZONE 'UTC')::date AS week, COUNT(*)::int AS n FROM outbound_messages
      WHERE status = 'sent' AND has_picture AND NOT is_test
        AND sent_at AT TIME ZONE 'UTC' >= date_trunc('week', NOW() AT TIME ZONE 'UTC') - INTERVAL '${WEEKS - 1} weeks'
        AND ($1 = '' OR template_key = $1) GROUP BY 1`, [only])).rows;
  const weekOpened = (await db.query(
    `SELECT date_trunc('week', day::timestamp)::date AS week, COUNT(*)::int AS n, COALESCE(SUM(fetches), 0)::int AS fetches FROM email_opens
      WHERE NOT is_test AND day >= (date_trunc('week', NOW() AT TIME ZONE 'UTC') - INTERVAL '${WEEKS - 1} weeks')::date
        AND ($1 = '' OR template_key = $1) GROUP BY 1`, [only])).rows;
  const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
  const start = new Date(); start.setUTCHours(0, 0, 0, 0); start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) - 7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(start); d.setUTCDate(d.getUTCDate() + 7 * i);
    const w = iso(d);
    const s = weekSent.find((r) => iso(r.week) === w), o = weekOpened.find((r) => iso(r.week) === w);
    return { week: w, ...figure(s ? s.n : 0, o ? o.n : 0, o ? o.fetches : 0) };
  });

  const test = (await db.query(
    `SELECT COUNT(*)::int AS n FROM email_opens WHERE is_test AND day >= (NOW() AT TIME ZONE 'UTC')::date - $1::int`, [period])).rows[0].n;
  return { days: period, periods: OPEN_PERIODS, floor: OPEN_FLOOR, template: only, rows, total: figure(all.sent, all.opened, all.fetches), weeks, testOpened: test,
    keepDays: OPEN_KEEP_DAYS, signing: !!signingKey() };
}
