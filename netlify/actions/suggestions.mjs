/* suggestions.mjs — RESOURCE SUGGESTIONS. SUGGEST-20OCT, 20 October 2026.
 *
 * His message of 20 October 2026: "similar to the games, I want an ability for people to make suggerstions for updating
 * the resoruces, when they click on the flag, they should be able to make a suggestion for a particular field, it
 * should show them what the original field says". The games' flag is Report an Issue (reports.mjs); this is its twin
 * for the Resource Finder. A member presses the flag on a resource, chooses one field, reads what it says now, writes
 * what it should say, and presses Send Suggestion. Admin › Resource Suggestions lists them for a director to close.
 *
 * WHAT A ROW IS. Somebody ACTED: they wrote a suggestion and pressed Send Suggestion. Nothing here is written because a
 * resource, a flag or the form was shown (iron rule 5's second sentence). The row keeps their name, as an issue report
 * does — a suggestion nobody can ask about is one nobody can check.
 *
 * WHAT THE FIELD SAID IS THE BROWSER'S. The library a member reads is the shipped file with Admin's saved changes over
 * it, assembled in the browser (findData() in repo/assets/js/app.js). This file stores what the member was shown, as the
 * browser sent it, so the row says what they were correcting even after the resource has changed. Nothing here
 * re-reads the library: a second copy of that assembly would be a second place for it to drift.
 *
 * POINTS ON SENDING, his answer of 20 October 2026 ("Points on sending"), as Report an Issue pays for a report sent:
 * rewardSuggestion() in netlify/lib/rewards.mjs, once a suggestion, switched and priced in Admin › Rewards.
 *
 * Tier `user` to send — any signed-in member, their own name off the session, never off the body. Tier `admin` to
 * read and to close, his answer of 20 October 2026 ("Any resource editor"): the directors and super admins who can
 * change a resource are the ones who read what members suggested changing.
 *
 * Twin: the Mock's sendResourceSuggestion, adminSuggestions and adminSetSuggestion in repo/assets/js/app.js.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { plain } from "../lib/sanitize.mjs";
import { shownName } from "../lib/store.mjs";
import { rewardSuggestion } from "../lib/rewards.mjs";
import { queueReportAlert } from "./reportalerts.mjs";
import { effectiveCatalog } from "./spill.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* HOW LONG A SUGGESTION MAY BE. The box's maxlength reads SUGGEST_MAX in app.js, the Mock's twin. */
export const SUGGEST_MAX = 2000;
/* HOW LONG WHAT THE FIELD SAID MAY BE. The longest field a resource carries is under this. Twin: SUGGEST_WAS_MAX. */
export const SUGGEST_WAS_MAX = 2000;
/* HOW MANY ONE MEMBER MAY SEND IN 24 HOURS — the "obvious abuse" line, as for issue reports. Twin: SUGGEST_DAY_MAX. */
export const SUGGEST_DAY_MAX = 30;
/* WHICH PART OF A RESOURCE A SUGGESTION IS ABOUT: the fields the card and Additional Details show, by the names the
   library uses, and `other` for anything else. Twin: SUGGEST_FIELDS in app.js, which also carries each one's label. */
export const SUGGEST_FIELDS = ["name", "what", "best", "cat", "cost", "where", "step", "phone", "limits", "long",
  "eligibility", "hours", "email", "actUrl", "other"];
export const SUGGEST_STATUS = ["open", "done", "dismissed"];
/* A CLOSED SUGGESTION IS DELETED TWELVE MONTHS AFTER IT WAS CLOSED, as a closed issue report is, so the notice's one
   number covers it. An open one is kept until somebody closes it. Twin: SUGGEST_RETAIN_DAYS in app.js. */
export const SUGGEST_RETAIN_DAYS = 365;
/* A SCREEN IS NOT A DATABASE: the newest 500, open first. Twin: SUGGEST_PAGE in app.js. */
export const SUGGEST_PAGE = 500;

const MSG = {
  resource: () => fmt("srv:suggest:resource", "Unable to Send. Choose a resource."),
  field: () => fmt("srv:suggest:field", "Unable to Send. Choose what to update."),
  describe: () => fmt("srv:suggest:describe", "Unable to Send. Write your suggestion."),
  limit: () => fmt("srv:suggest:limit", "Unable to Send. The limit is {n} suggestions in 24 hours. Try again tomorrow.", { n: SUGGEST_DAY_MAX }),
  status: () => fmt("srv:suggest:status", "Unable to Save. Choose Done, Dismissed or Open."),
  gone: () => fmt("srv:suggest:gone", "Unable to Save. That suggestion no longer exists."),
};

/* WHAT A BODY MAY CARRY, each field bounded and character-checked. The Mock's suggestionFieldsM() is the same rule. */
export function suggestionFields(body) {
  const b = body || {};
  const page = String(b.page == null ? "" : b.page);
  const field = String(b.field == null ? "" : b.field);
  return {
    res: String(b.res == null ? "" : b.res).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 120),
    rname: plain(b.rname, 200),
    field: SUGGEST_FIELDS.includes(field) ? field : "",
    was: field === "other" ? "" : plain(b.was, SUGGEST_WAS_MAX),
    page: page.indexOf("#/") === 0 ? plain(page, 200) : "",
    words: plain(b.words, SUGGEST_MAX),
  };
}

/* THE WEBSITE'S THREE RESOURCE REPORTS, filed here by publicFormIngest (netlify/actions/publicsite.mjs). A report carries
   no name and earns no points; a row names nobody, and the same `ref` delivered twice is one row. Nothing in the library
   changes until a director edits the resource. `options` is the delivery's own optionIds, because a resource's id has
   hyphens, which a form's option ids do not. Answers null for a report with nothing to file. */
export const WEBSITE_REPORT_FORMS = Object.freeze(["resource-problem", "resource-update", "resource-suggestion"]);
const FIELD_OF_OPTION = new Map(SUGGEST_FIELDS.map((f) => [f.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()), f]));
export function websiteReportRow(form, answers, options) {
  const said = (k, n) => plain(Array.isArray((answers || {})[k]) ? answers[k].join(" ") : (answers || {})[k], n);
  const res = String((options && options.resource) || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 120);
  if (form === "resource-problem") {
    const words = said("problem", SUGGEST_MAX);
    return res && words ? { kind: "problem", res, rname: said("resource", 200), field: "other", words } : null;
  }
  if (form === "resource-update") {
    const words = said("words", SUGGEST_MAX);
    const named = FIELD_OF_OPTION.get(String((options && options.field) || ""));
    return res && words ? { kind: "update", res, rname: said("resource", 200), field: named && named !== "long" ? named : "other", words } : null;
  }
  if (form === "resource-suggestion") {
    const name = said("name", 200);
    if (!name) return null;
    return { kind: "new", res: "", rname: name, field: "other", words: [said("link", 500), said("about", SUGGEST_MAX)].filter(Boolean).join("\n") || name };
  }
  return null;
}
export async function fileWebsiteReport(ref, row) {
  const put = await asMaintenance(() => sql`
    INSERT INTO resource_suggestions (username, res, rname, field, was, page, words, source, kind, ref)
    VALUES (NULL, ${row.res}, ${row.rname}, ${row.field}, '', '', ${row.words}, 'website', ${row.kind}, ${ref})
    ON CONFLICT (ref) WHERE ref IS NOT NULL DO NOTHING RETURNING id`);
  /* The report alert, if switched on: the resource's name only when the report is about one in the library. */
  if (put.length) await queueReportAlert({ category: "website", ref, res: row.res || "", detail: row.kind });
  return put.length ? "new" : "already";
}

/* NOTES FOR THE WEBSITE'S WALL OF SUPPORT. A note arrives through publicFormIngest as the form below and waits for a
   director; only an approved one is read by publicWallNotes (netlify/actions/public.mjs). The row keeps the words alone. A
   note too long is refused rather than cut. Twins: WALL_NOTE_MAX and the Mock's adminWallNotes in repo/assets/js/app.js. */
export const WALL_FORM = "wall-note";
export const WALL_NOTE_MAX = 280;
export const WALL_STATUS = ["waiting", "approved", "rejected"];
export function wallNoteText(answers) {
  const text = plain((answers || {}).note, Infinity);
  return text && text.length <= WALL_NOTE_MAX ? text : null;
}
export async function fileWallNote(ref, text) {
  const put = await asMaintenance(() => sql`
    INSERT INTO wall_of_support_notes (ref, text) VALUES (${ref}, ${text})
    ON CONFLICT (ref) DO NOTHING RETURNING id`);
  return put.length ? "new" : "already";
}

/* One list row, the shape both halves answer. `name` is the sender as the roster shows them; `by_name` is whoever
   closed it. */
function shape(r) {
  return {
    id: Number(r.id), username: r.username || "", name: r.name ? shownName(r.name) : "", source: r.source || "connect", kind: r.kind || "update",
    res: r.res, rname: r.rname,
    field: r.field, was: r.was, page: r.page, words: r.words, status: r.status, status_by: r.status_by || "",
    by_name: r.by_name ? shownName(r.by_name) : "",
    status_at: r.status_at ? new Date(r.status_at).toISOString() : null, at: new Date(r.at).toISOString(),
  };
}

const wallShape = (r) => ({
  id: Number(r.id), text: r.text, status: r.status, status_by: r.status_by || "", by_name: r.by_name ? shownName(r.by_name) : "",
  status_at: r.status_at ? new Date(r.status_at).toISOString() : null, at: new Date(r.at).toISOString(),
});

export const suggestionRoutes = {
  /* ---------- adminWallNotes · tier `admin` ----------
     The notes waiting first, then newest first. The twelve-month deletion of rejected notes runs here, on the read. */
  adminWallNotes: {
    tier: "admin",
    async run() {
      await asMaintenance(() => sql`
        DELETE FROM wall_of_support_notes
         WHERE status = 'rejected' AND status_at < NOW() - (${SUGGEST_RETAIN_DAYS} || ' days')::interval`);
      const rows = await sql`
        SELECT n.*, COALESCE(b.name, '') AS by_name
          FROM wall_of_support_notes n LEFT JOIN people b ON b.username = n.status_by
         ORDER BY (n.status = 'waiting') DESC, n.at DESC, n.id DESC
         LIMIT ${SUGGEST_PAGE}`;
      const waiting = await sql`SELECT COUNT(*)::int AS n FROM wall_of_support_notes WHERE status = 'waiting'`;
      return ok({ notes: rows.map(wallShape), waiting: waiting[0].n, page: SUGGEST_PAGE });
    },
  },

  /* ---------- adminSetWallNote · tier `admin` ----------
     Approve, Reject or Withdraw, each a row in the change history. Withdrawing an approved note is rejecting it: it is
     gone from the website's next read. */
  adminSetWallNote: {
    tier: "admin",
    async run({ body, session }) {
      const status = String(body.status == null ? "" : body.status);
      if (!WALL_STATUS.includes(status)) return no(fmt("srv:wall:status", "Unable to Save. Choose Approve or Reject."));
      const id = Math.trunc(Number(body.id));
      const was = Number.isSafeInteger(id) && id > 0 ? await sql`SELECT id, status FROM wall_of_support_notes WHERE id = ${id}` : [];
      if (!was.length) return no(fmt("srv:wall:gone", "Unable to Save. That note no longer exists."));
      const waiting = status === "waiting";
      const rows = await sql`
        UPDATE wall_of_support_notes
           SET status = ${status}, status_by = ${waiting ? "" : session.u}, status_at = ${waiting ? null : new Date().toISOString()}
         WHERE id = ${id}
        RETURNING id, status, status_by, status_at`;
      const r = rows[0];
      return ok({
        note: { id: Number(r.id), status: r.status, status_by: r.status_by || "", status_at: r.status_at ? new Date(r.status_at).toISOString() : null },
        _log: { target: String(id), prev: { status: was[0].status }, next: { status } },
      });
    },
  },

  /* ---------- sendResourceSuggestion · tier `user` ----------
     The member's own row, their name off the session. Kept out of the change history: a suggestion is not a change to
     the site, and the history is not a record of who suggested what. One press, one row: netlify/lib/idem.mjs. Points on sending,
     once a suggestion: rewardSuggestion. */
  sendResourceSuggestion: {
    tier: "user",
    async run({ body, session }) {
      const f = suggestionFields(body);
      if (!f.res) return no(MSG.resource());
      /* CF-25 — the rule the screens state ("you can only suggest about a resource you can see")
         is the server's too: an id that is absent, hidden, or not approved is refused here, so a
         scripted caller cannot file suggestions — or collect the points — for nothing. */
      const cat = await effectiveCatalog();
      const item = (cat.items || []).find((it) => it && String(it.id) === String(f.res));
      if (!item || item.hidden || (item.approvalStatus && item.approvalStatus !== "approved")) return no(MSG.resource());
      if (!f.field) return no(MSG.field());
      if (!f.words) return no(MSG.describe());
      const sent = await sql`
        SELECT COUNT(*)::int AS n FROM resource_suggestions WHERE username = ${session.u} AND at > NOW() - INTERVAL '1 day'`;
      if (sent[0].n >= SUGGEST_DAY_MAX) return no(MSG.limit());
      const rows = await asMaintenance(() => sql`
        INSERT INTO resource_suggestions (username, res, rname, field, was, page, words)
        VALUES (${session.u}, ${f.res}, ${f.rname}, ${f.field}, ${f.was}, ${f.page}, ${f.words})
        RETURNING id`);
      const id = Number(rows[0].id);
      await queueReportAlert({ category: "resource", ref: id, res: f.res || "" });
      const r = await asMaintenance(() => rewardSuggestion(session.u, id, f.rname || f.res));
      return ok({ id, res: f.res, field: f.field, reward: r.row && r.row.points + r.row.coins > 0 ? r.row : null,
                  rewardWhy: r.why ? { why: `suggest-${r.why}`, n: r.n || 0 } : null });
    },
  },

  /* ---------- adminSuggestions · tier `admin` ----------
     Every suggestion, open first and newest first, with the member's name. The twelve-month deletion of closed ones
     runs here, on the read, so the screen never shows a row the notice says is gone; it is housekeeping, so it is kept
     out of the change history. */
  adminSuggestions: {
    tier: "admin",
    async run() {
      await asMaintenance(() => sql`
        DELETE FROM resource_suggestions
         WHERE status <> 'open' AND status_at < NOW() - (${SUGGEST_RETAIN_DAYS} || ' days')::interval`);
      const rows = await sql`
        SELECT r.*, COALESCE(p.name, '') AS name, COALESCE(b.name, '') AS by_name
          FROM resource_suggestions r
          LEFT JOIN people p ON p.username = r.username
          LEFT JOIN people b ON b.username = r.status_by
         ORDER BY (r.status = 'open') DESC, r.at DESC, r.id DESC
         LIMIT ${SUGGEST_PAGE}`;
      const open = await sql`SELECT COUNT(*)::int AS n FROM resource_suggestions WHERE status = 'open'`;
      return ok({ suggestions: rows.map(shape), open: open[0].n, page: SUGGEST_PAGE });
    },
  },

  /* ---------- adminSetSuggestion · tier `admin` ----------
     Done, Dismissed, or back to Open. Recorded in the change history with the status before and after. Marking one
     Done changes nothing in the library: the change itself is made with the resource's pencil or in Admin › Resources,
     which record their own row. Bulk Mark Done and Dismiss loop this one action from the browser, one suggestion at a
     time (B-03), so each is still its own row; a change to many resources at once goes through the Resource List file
     in Admin › Resources. */
  adminSetSuggestion: {
    tier: "admin",
    async run({ body, session }) {
      const status = String(body.status == null ? "" : body.status);
      if (!SUGGEST_STATUS.includes(status)) return no(MSG.status());
      const id = Math.trunc(Number(body.id));
      const was = Number.isSafeInteger(id) && id > 0 ? await sql`SELECT id, status FROM resource_suggestions WHERE id = ${id}` : [];
      if (!was.length) return no(MSG.gone());
      const open = status === "open";
      const rows = await sql`
        UPDATE resource_suggestions
           SET status = ${status}, status_by = ${open ? "" : session.u}, status_at = ${open ? null : new Date().toISOString()}
         WHERE id = ${id}
        RETURNING id, status, status_by, status_at`;
      const r = rows[0];
      return ok({
        suggestion: { id: Number(r.id), status: r.status, status_by: r.status_by || "", status_at: r.status_at ? new Date(r.status_at).toISOString() : null },
        _log: { target: String(id), prev: { status: was[0].status }, next: { status } },
      });
    },
  },
};
