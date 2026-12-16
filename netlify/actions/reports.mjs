/* reports.mjs — ISSUE REPORTS. REPORTS-7OCT, 7 October 2026.
 *
 * His message of 7 October 2026: "give every question a unique ID so members can use it to report issues, have a
 * report option in the intranet that has them describe the issue or what needs to be fixed that collates in admin
 * where I can have you fix them". His answers the same evening: every quiz question carries an ID; Report an Issue
 * under every question AND the footer's Report a Bug open this one form; a report keeps the member's name; and Admin
 * has Copy for Claude, which copies every open report as one block of text to paste into a session.
 *
 * WHAT A ROW IS. Somebody ACTED: they wrote what is wrong and pressed Send Report. Nothing here is written because a
 * question, an ID or the form was shown (iron rule 5's second sentence). The row keeps their name because he chose
 * that — a report nobody can follow up is a report nobody can fix — and the Privacy Notice needs its sentence before
 * this reaches members; that sentence is his to add, in Admin › Privacy Notice.
 *
 * THE QUESTION ID IS THE BROWSER'S. qrefId() in repo/assets/js/app.js derives it from the question's own permanent
 * key. This file stores the ID, the key and the question's words as the browser sent them, so a report names its
 * question even when the ID was typed by hand into the footer's form. Nothing here recomputes the ID: a second copy
 * of the hash would be a second place for it to drift.
 *
 * Tier `user` to send — any signed-in member, their own name off the session, never off the body. Tier `super` to
 * read and to close: the list carries members' names and their words, and he asked for it on his own screen.
 * POINTS (REPORT-POINTS, 8 October 2026), his answer: "uncapped points when it is sent, and more points when a super admin
 * marks it fixed, don't be stingy on the points". rewardReport() in netlify/lib/rewards.mjs pays both, each once a report.
 *
 * Twin: the Mock's sendReport, adminReports and adminSetReport in repo/assets/js/app.js.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { queueReportAlert } from "./reportalerts.mjs";
import { plain } from "../lib/sanitize.mjs";
import { shownName } from "../lib/store.mjs";
import { rewardReport } from "../lib/rewards.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* HOW LONG A REPORT MAY BE. The box's maxlength reads REPORT_MAX in app.js, the Mock's twin. */
export const REPORT_MAX = 2000;
/* HOW MANY ONE MEMBER MAY SEND IN 24 HOURS. No honest report meets it; it is the "obvious abuse" line, so a stuck key
   or a script cannot bury the list. Twin: REPORT_DAY_MAX in app.js. */
export const REPORT_DAY_MAX = 30;
/* WHICH QUIZ A REPORT IS ABOUT, from the ID's letter: C, F, P, W, T. '' is the footer's general report. */
export const REPORT_GAMES = ["compass", "buildings", "offcampus", "wtb", "training", ""];
export const REPORT_STATUS = ["open", "fixed", "dismissed"];
/* A CLOSED REPORT IS DELETED TWELVE MONTHS AFTER IT WAS CLOSED, the period sign-in and feature-use records get, so the
   notice's one number covers it. An open report is kept until somebody closes it. Twin: REPORT_RETAIN_DAYS in app.js. */
export const REPORT_RETAIN_DAYS = 365;
/* A SCREEN IS NOT A DATABASE: the newest 500, open first. Twin: REPORT_PAGE in app.js. */
export const REPORT_PAGE = 500;

const MSG = {
  describe: () => fmt("srv:reports:describe", "Unable to Send. Describe the issue."),
  limit: () => fmt("srv:reports:limit", "Unable to Send. The limit is {n} reports in 24 hours. Try again tomorrow.", { n: REPORT_DAY_MAX }),
  status: () => fmt("srv:reports:status", "Unable to Save. Choose Fixed, Dismissed or Open."),
  gone: () => fmt("srv:reports:gone", "Unable to Save. That report no longer exists."),
};

/* WHAT A BODY MAY CARRY, each field bounded and character-checked. The Mock's reportFieldsM() is the same rule. */
export function reportFields(body) {
  const b = body || {};
  const page = String(b.page == null ? "" : b.page);
  return {
    ref: String(b.ref == null ? "" : b.ref).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12),
    game: REPORT_GAMES.includes(String(b.game == null ? "" : b.game)) ? String(b.game == null ? "" : b.game) : "",
    qkey: plain(b.qkey, 600),
    qtext: plain(b.qtext, 500),
    page: page.indexOf("#/") === 0 ? plain(page, 200) : "",
    words: plain(b.words, REPORT_MAX),
  };
}

/* One list row, the shape both halves answer. `name` is the sender as the roster shows them; `by_name` is whoever
   closed it. */
function shape(r) {
  return {
    id: Number(r.id), username: r.username, name: r.name ? shownName(r.name) : "", ref: r.ref, game: r.game, qkey: r.qkey,
    qtext: r.qtext, page: r.page, words: r.words, status: r.status, status_by: r.status_by || "",
    by_name: r.by_name ? shownName(r.by_name) : "",
    status_at: r.status_at ? new Date(r.status_at).toISOString() : null, at: new Date(r.at).toISOString(),
  };
}

/* THE OPEN REPORTS ON EACH BADGER COMPASS QUESTION, for Recognition's count beside it (compass.mjs adminCompass). */
export async function openReportsByQuestion() {
  const rows = await sql`
    SELECT qkey, COUNT(*)::int AS n FROM issue_reports
     WHERE status = 'open' AND game IN ('compass', 'buildings')
     GROUP BY qkey`;
  return new Map(rows.map((r) => [r.qkey, r.n]));
}

export const reportRoutes = {
  /* ---------- sendReport · tier `user` ----------
     The member's own row, their name off the session. Kept out of the change history: a report is not a change to
     the site, and the history is not a record of who reported what. One press, one row: netlify/lib/idem.mjs. */
  sendReport: {
    tier: "user",
    async run({ body, session }) {
      const f = reportFields(body);
      if (!f.words) return no(MSG.describe());
      const sent = await sql`
        SELECT COUNT(*)::int AS n FROM issue_reports WHERE username = ${session.u} AND at > NOW() - INTERVAL '1 day'`;
      if (sent[0].n >= REPORT_DAY_MAX) return no(MSG.limit());
      const rows = await asMaintenance(() => sql`
        INSERT INTO issue_reports (username, ref, game, qkey, qtext, page, words)
        VALUES (${session.u}, ${f.ref}, ${f.game}, ${f.qkey}, ${f.qtext}, ${f.page}, ${f.words})
        RETURNING id`);
      const id = Number(rows[0].id);
      /* The report alert, if switched on: never the sender's name or words (netlify/actions/reportalerts.mjs). */
      await queueReportAlert({ category: "issue", ref: id, res: "" });
      /* POINTS FOR SENDING (REPORT-POINTS). Written as maintenance, as the report is, so the change history does not grow a
         list of who reported; a second press is the first reply again (netlify/lib/idem.mjs), so it never pays twice. The
         reply names the reward, or why nothing was paid, for the page's one reward note. */
      const r = await asMaintenance(() => rewardReport(session.u, id, f.ref, "sent"));
      return ok({ id, ref: f.ref, reward: r.row && r.row.points + r.row.coins > 0 ? r.row : null,
                  rewardWhy: r.why ? { why: `report-${r.why}`, n: r.n || 0 } : null });
    },
  },

  /* ---------- adminReports · tier `super` ----------
     Every report, open first and newest first, with the member's name. The twelve-month deletion of closed reports
     runs here, on the read, so the screen never shows a row the notice says is gone; it is housekeeping, so it is
     kept out of the change history. */
  adminReports: {
    tier: "super",
    async run() {
      await asMaintenance(() => sql`
        DELETE FROM issue_reports
         WHERE status <> 'open' AND status_at < NOW() - (${REPORT_RETAIN_DAYS} || ' days')::interval`);
      const rows = await sql`
        SELECT r.*, COALESCE(p.name, '') AS name, COALESCE(b.name, '') AS by_name
          FROM issue_reports r
          LEFT JOIN people p ON p.username = r.username
          LEFT JOIN people b ON b.username = r.status_by
         ORDER BY (r.status = 'open') DESC, r.at DESC, r.id DESC
         LIMIT ${REPORT_PAGE}`;
      const open = await sql`SELECT COUNT(*)::int AS n FROM issue_reports WHERE status = 'open'`;
      return ok({ reports: rows.map(shape), open: open[0].n, page: REPORT_PAGE });
    },
  },

  /* ---------- adminSetReport · tier `super` ----------
     Fixed, Dismissed, or back to Open. Recorded in the change history with the status before and after. */
  adminSetReport: {
    tier: "super",
    async run({ body, session }) {
      const status = String(body.status == null ? "" : body.status);
      if (!REPORT_STATUS.includes(status)) return no(MSG.status());
      const id = Math.trunc(Number(body.id));
      const was = Number.isSafeInteger(id) && id > 0 ? await sql`SELECT id, status, username, ref FROM issue_reports WHERE id = ${id}` : [];
      if (!was.length) return no(MSG.gone());
      const open = status === "open";
      const rows = await sql`
        UPDATE issue_reports
           SET status = ${status}, status_by = ${open ? "" : session.u}, status_at = ${open ? null : new Date().toISOString()}
         WHERE id = ${id}
        RETURNING id, status, status_by, status_at`;
      const r = rows[0];
      /* POINTS WHEN IT IS FIXED (REPORT-POINTS): its sender is paid once a report — reopening it and fixing it again finds
         the key taken, and Dismissed pays nothing. The reply names who was paid and what, for the toast, under `paid`:
         `reward` is always the caller's own, and api() would show it to the super admin as theirs. */
      let paid = null;
      if (status === "fixed") {
        const p = await rewardReport(was[0].username, id, was[0].ref, "fixed");
        if (p.row && p.row.points + p.row.coins > 0) {
          const who = await sql`SELECT name FROM people WHERE username = ${was[0].username}`;
          paid = { points: p.row.points, coins: p.row.coins, name: shownName((who[0] && who[0].name) || was[0].username.split("@")[0]) };
        }
      }
      return ok({
        report: { id: Number(r.id), status: r.status, status_by: r.status_by || "", status_at: r.status_at ? new Date(r.status_at).toISOString() : null },
        paid,
        _log: { target: String(id), prev: { status: was[0].status }, next: { status } },
      });
    },
  },
};
