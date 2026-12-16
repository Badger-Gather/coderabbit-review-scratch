/* newsletters.mjs — THE LEADERS MAILING LIST ON ANNOUNCEMENTS & NEWSLETTERS. 3 October 2026.
 *
 * His request, 3 October 2026: archive every message sent to
 * leaders-badgersupports@g-groups.wisc.edu on the intranet, looking like the original email,
 * with a preview, a highlights pop-up and a full page, and keep it current automatically.
 * His rulings the same day:
 *   · everyone signed in reads the archive; a director can Hide any one entry;
 *   · the feeder runs in directors@badgersupports.org, the shared account, not a person's;
 *   · summaries and highlights are drawn from the email itself by rules — no outside service,
 *     no key, no cost, nothing invented (netlify/lib/mailhtml.mjs);
 *   · Google Apps Script returns ONLY as a mail feeder that posts into this function with a
 *     secret key. The site stays on Netlify; the architecture contract is otherwise unchanged;
 *   · only the current list address is imported, not the address it replaced in July 2026;
 *   · calendar invitations and "shared with you" notices are left out.
 *
 * THE FEEDER IS A CALLER WITH NO SESSION, so `ingestNewsletter` is tier `public` and carries its
 * own lock, the shape `bootstrap` in api.mjs already uses: NEWSLETTER_INGEST_KEY must be set in
 * Netlify and must match, compared in constant time. Unset means the action does not exist, and
 * a wrong key gets the same answer as an unknown action, so the door does not announce itself.
 *
 * THE PAUSE IS ON THE SERVER, not only in the script. `newsletter_import.paused` is one kv row a
 * super admin flips on Admin › Announcements & Newsletters. While it is on, an import is refused
 * with `paused: true` and the feeder leaves the message for the next run — so pausing loses
 * nothing, and resuming picks up exactly where it stopped.
 *
 * ERRORS ARE REPORTED TO A PLACE A DIRECTOR READS. The feeder posts each failure here
 * (`op: "report"`), and every check-in stamps `lastCheckAt`, so the admin pane shows when the
 * feeder last ran, when it last imported, and the last thing that went wrong. A feeder that has
 * stopped running shows as a check-in that is getting old, not as silence.
 *
 * NOTHING HERE RECORDS WHO READ WHAT. Opening an entry is a read; no row is written (iron rule 9).
 */

/* NL-1, 21 November 2026 — THE STAFF LIST JOINS THE ARCHIVE, AND ITS MAIL IS FOR STAFF ONLY.
 *
 * Nicholas directed: the refresh also captures mail delivered through
 * staff-badgersupports@g-groups.wisc.edu, and entries from that list are shown only to staff.
 * Capture mirrors the leaders rule — delivered through the group, by the headers the feeder
 * already sends (to, cc, bcc, Delivered-To, List-Id) — and the acceptance guard is widened,
 * not weakened: a message addressed to neither list is still refused, for the reason the
 * guard exists (a bug in a shared mailbox must not put private mail on the site).
 *
 * Every row now names its list (migration 068, the `list` column, the address itself). A
 * message delivered through both lists is a leaders entry: its sender chose the wider
 * audience too, and the ordinary cross-post carries both addresses in its To header, so the
 * one copy's headers settle which entry it is.
 *
 * WHO READS A STAFF ENTRY: a person whose own record says Staff (profile.memberType, the
 * test netlify/actions/emailcheck.mjs already spells), and the tiers that administer the
 * archive — session.a, director and above, the same people who may Hide an entry. Anyone
 * else is answered exactly as if the entry were not there, the same not-found sentence a
 * hidden entry gets, so the read does not confirm a staff entry exists.
 */

import { sql, asCheckIn } from "../lib/db.mjs";
import { markClean, cleanMark, beat, beatOf, withBeat } from "../lib/quiet.mjs";
import { kvGet, kvSet, shortId } from "../lib/store.mjs";
import { sameHash } from "../lib/auth.mjs";
import { plain } from "../lib/sanitize.mjs";
import { prepareEmail, isAutomaticNotice } from "../lib/mailhtml.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { syncOff } from "../lib/sync-off.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* The lists this archive reads. A message the feeder sends that is not addressed to one of
   them is refused — the feeder runs inside a shared mailbox, and a bug there must not be able
   to put a director's private mail on the site. The leaders list is read by everyone signed
   in; the staff list (NL-1) is read by staff only — see canReadStaff below. */
export const NEWSLETTER_LIST = "leaders-badgersupports@g-groups.wisc.edu";
export const NEWSLETTER_STAFF_LIST = "staff-badgersupports@g-groups.wisc.edu";
export const NEWSLETTER_LISTS = [NEWSLETTER_LIST, NEWSLETTER_STAFF_LIST];
const SETTINGS_KEY = "newsletter_import";
const HTML_MAX = 600000;
const LIST_MAX = 300;

/* The status row, with every field present so a reader never meets `undefined`. */
export async function importSettings() {
  const v = (await kvGet(SETTINGS_KEY, null)) || {};
  return {
    paused: v.paused === true,
    lastCheckAt: v.lastCheckAt || "",
    lastImportAt: v.lastImportAt || "",
    lastError: v.lastError || "",
    lastErrorAt: v.lastErrorAt || "",
  };
}
/* NL3OCT-1 — THE PANE REPORTS A FAILURE ONLY WHILE IT IS THE NEWEST THING THAT HAPPENED. The stored error is kept as the
   feeder left it; an import that succeeded after it makes it history, and the pane stops showing it. Twin:
   nlPaneSettingsM in repo/assets/js/app.js. */
export function paneSettings(st) {
  const stale = !!st.lastError && !!st.lastImportAt && !(st.lastErrorAt > st.lastImportAt);
  return stale ? { ...st, lastError: "", lastErrorAt: "" } : st;
}
async function saveSettings(patch) {
  const cur = await importSettings();
  /* The key written out, not the constant: ops/p11_siteroll.mjs reads every kvSet's key off the
     source to decide whether a restore point must carry it, and it names this one as not. */
  return kvSet("newsletter_import", { ...cur, ...patch });
}
/* As the panes show it: a check-in answered without the database (netlify/lib/quiet.mjs) leaves its time in Blobs,
   not in this row, and is laid over it, so a feeder answered that way is still seen to be running. */
async function shownSettings() {
  return paneSettings(withBeat(await importSettings(), "lastCheckAt", await beatOf("newsletter")));
}
/* What Admin › Maintenance › Health shows about the feeder (netlify/actions/health.mjs): the pane's own read. */
export async function newsletterHealthFacts() {
  return { keySet: !!process.env.NEWSLETTER_INGEST_KEY, settings: await shownSettings() };
}
/* The word the public Status page takes from a check (netlify/lib/quiet.mjs › beat): paused while a super admin has
   paused imports, a problem while the pane would show one. */
const feederPub = (st) => (st.paused ? "paused" : paneSettings(st).lastError ? "problem" : "");

/* The row as the screens read it. `html` only when one entry is asked for. `list` is the
   address of the list the message came through (migration 068); a row shaped from a read
   that did not select it answers the leaders address, which is what every row was before
   the staff list joined. */
function shape(r, { full = false, admin = false } = {}) {
  const o = {
    id: r.id, subject: r.subject, author: r.author,
    sent: new Date(r.sent_at).toISOString(), kind: r.kind,
    summary: r.summary, highlights: Array.isArray(r.highlights) ? r.highlights : [],
    list: r.list || NEWSLETTER_LIST,
  };
  if (admin) { o.hidden = !!r.hidden; o.edited = !!r.edited; o.pictures = r.pictures; o.dropped = r.dropped; }
  if (full) o.html = r.html;
  return o;
}

/* WHAT A DIRECTOR MAY SAVE as highlights, one copy of the rule. Plain text throughout; a link is
   kept only when it is an ordinary web or mail address. Twin: mockCleanHighlights() in
   repo/assets/js/app.js. */
export function cleanHighlights(raw) {
  const list = Array.isArray(raw) ? raw.slice(0, 10) : [];
  return list.map((g) => {
    const lines = Array.isArray(g && g.lines) ? g.lines.slice(0, 6) : [];
    return {
      head: plain(g && g.head, 160),
      lines: lines.map((l) => {
        const href = String((l && l.href) || "").trim();
        const o = { text: plain(l && l.text, 300) };
        if (/^(https?:\/\/|mailto:)/i.test(href) && href.length <= 2000 && !/[\s"<>]/.test(href)) o.href = href;
        return o;
      }).filter((l) => l.text),
    };
  }).filter((g) => g.head || g.lines.length);
}

const isAdmin = (session) => !!session && !!session.a;

/* WHICH LIST A MESSAGE WAS DELIVERED THROUGH, from the same headers the acceptance rule
   reads: the leaders address, the staff address, or null. Leaders is tested first, so a
   message delivered through both is the leaders entry (NL-1, in the header). A group's
   List-Id names it with a dot where the address has an @, so both spellings are tested,
   the pair of tests importAnswer has always made. */
function listOf(m) {
  const recipients = [m.to, m.cc, m.bcc, m.deliveredTo, m.listId].map((x) => String(x || "").toLowerCase()).join(" ");
  const hit = (addr) => recipients.includes(addr) || recipients.includes(addr.replace("@", "."));
  if (hit(NEWSLETTER_LIST)) return NEWSLETTER_LIST;
  if (hit(NEWSLETTER_STAFF_LIST)) return NEWSLETTER_STAFF_LIST;
  return null;
}

/* WHO MAY READ A STAFF-LIST ENTRY (NL-1): the tiers that administer the archive
   (session.a — director and above, who may already Hide an entry), and a person whose own
   record says Staff, read the way netlify/actions/emailcheck.mjs reads it. The profile is
   fetched only for a reader the tier does not already settle. */
async function canReadStaff(session) {
  if (!session || !session.u) return false;
  if (session.a) return true;
  const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
  const prof = (rows[0] && rows[0].profile) || {};
  return String(prof.memberType || "").trim().toLowerCase() === "staff";
}

export const newsletterRoutes = {
  /* The list, newest first, without the message bodies — a body is read only when somebody
     opens the full page. Hidden entries are left out for members and marked for directors.
     Staff-list entries are left out for anyone canReadStaff does not name (NL-1). */
  newsletters: {
    tier: "user",
    async run({ session }) {
      const admin = isAdmin(session);
      const staff = admin || (await canReadStaff(session));
      const rows = admin
        ? await sql`SELECT id, subject, author, sent_at, kind, summary, highlights, hidden, edited, pictures, dropped, list
                      FROM newsletters ORDER BY sent_at DESC LIMIT ${LIST_MAX}`
        : staff
          ? await sql`SELECT id, subject, author, sent_at, kind, summary, highlights, list
                        FROM newsletters WHERE hidden = FALSE ORDER BY sent_at DESC LIMIT ${LIST_MAX}`
          : await sql`SELECT id, subject, author, sent_at, kind, summary, highlights, list
                        FROM newsletters WHERE hidden = FALSE AND list = ${NEWSLETTER_LIST}
                        ORDER BY sent_at DESC LIMIT ${LIST_MAX}`;
      return ok({ newsletters: rows.map((r) => shape(r, { admin })) });
    },
  },

  newsletter: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.id || "").slice(0, 40);
      const rows = await sql`SELECT * FROM newsletters WHERE id = ${id}`;
      const r = rows[0];
      if (!r || (r.hidden && !isAdmin(session)) ||
          (r.list === NEWSLETTER_STAFF_LIST && !(await canReadStaff(session)))) {
        return no(fmt("srv:newsletters:not-found", "Unable to Open. That newsletter is not available."));
      }
      return ok({ newsletter: shape(r, { full: true, admin: isAdmin(session) }) });
    },
  },

  /* A director corrects the summary or the highlights. Marks the entry edited, so a later
     re-import of the same message leaves the correction alone. */
  adminEditNewsletter: {
    tier: "admin",
    async run({ body }) {
      const id = String(body.id || "").slice(0, 40);
      const rows = await sql`SELECT id, summary, highlights FROM newsletters WHERE id = ${id}`;
      if (!rows.length) return no(fmt("srv:newsletters:not-found", "Unable to Open. That newsletter is not available."));
      const summary = plain(body.summary, 400);
      const highlights = cleanHighlights(body.highlights);
      await sql`UPDATE newsletters SET summary = ${summary}, highlights = ${JSON.stringify(highlights)}::jsonb, edited = TRUE
                 WHERE id = ${id}`;
      const back = await sql`SELECT * FROM newsletters WHERE id = ${id}`;
      /* the summary and highlights before the write, for Change History (AD4OCT-9) */
      return ok({ newsletter: shape(back[0], { admin: true }),
                  _log: { target: id, prev: { id, summary: rows[0].summary || "", highlights: rows[0].highlights || [] } } });
    },
  },

  adminHideNewsletter: {
    tier: "admin",
    async run({ body }) {
      const id = String(body.id || "").slice(0, 40);
      const hidden = body.hidden !== false;
      /* whether it was hidden before the write, for Change History (AD4OCT-9) */
      const was = await sql`SELECT hidden FROM newsletters WHERE id = ${id}`;
      const rows = await sql`UPDATE newsletters SET hidden = ${hidden} WHERE id = ${id} RETURNING id`;
      if (!rows.length) return no(fmt("srv:newsletters:not-found", "Unable to Open. That newsletter is not available."));
      return ok({ id, hidden, _log: { target: id, prev: { id, hidden: !!(was[0] && was[0].hidden) }, next: { id, hidden } } });
    },
  },

  /* What the admin pane shows about the feeder. `keySet` says whether the Netlify variable
     exists — never its value. The counts are given per list as well as in total (NL-1), so
     the pane can say how much of the archive is the staff list's. */
  adminNewsletterImport: {
    tier: "admin",
    async run() {
      const c = await sql`SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE hidden)::int AS h,
                            COUNT(*) FILTER (WHERE list = ${NEWSLETTER_LIST})::int AS leaders,
                            COUNT(*) FILTER (WHERE list = ${NEWSLETTER_STAFF_LIST})::int AS staff
                          FROM newsletters`;
      /* `off` (sync-off.mjs, 10 December 2026): the pane reads it and says the feeder
         is off, in place of the pause switch — a resume here could not turn it on. */
      return ok({ settings: await shownSettings(), keySet: !!process.env.NEWSLETTER_INGEST_KEY,
                  off: syncOff("newsletter"),
                  count: c[0] ? c[0].n : 0, hiddenCount: c[0] ? c[0].h : 0,
                  leadersCount: c[0] ? c[0].leaders : 0, staffCount: c[0] ? c[0].staff : 0 });
    },
  },

  /* Pause and resume. Super only: it is the switch that stops the archive filling. */
  adminSetNewsletterImport: {
    tier: "super",
    async run({ body }) {
      await saveSettings({ paused: body.paused === true });
      return ok({ settings: await shownSettings() });
    },
  },

  /* THE FEEDER'S DOOR. Four operations, one key:
       check   a check-in; answers whether imports are paused, stamps lastCheckAt
       has     which of up to 100 Message-IDs are already here, so the feeder copies no
               pictures for a message it will not send
       import  one message
       report  one failure, shown on the admin pane
     A check and a `has` leave notes, and the same calls after them are answered from those notes without waking the
     database until something is written (netlify/lib/quiet.mjs). So is an import the rules alone refuse or leave out
     (importAnswer, below), while the check's note says whether imports are paused. An import that would store a
     message always reaches the database, and storing it spoils every note. */
  ingestNewsletter: {
    tier: "public",
    async quiet({ body, deploy, token }) {
      if (!ingestKeyOk(body)) return null;
      /* OFF (sync-off.mjs): the feeder's own paused answers, before any note is
       * read — an off sync leaves no note and reads none. */
      if (syncOff("newsletter")) {
        const off = newsletterOffAnswer(String(body.op || ""), body);
        if (!off) return null;
        if (String(body.op || "") === "check") await beat("newsletter", {}, "paused");
        return off;
      }
      const op = String(body.op || "");
      if (op === "has") {
        const mark = await cleanMark("nl-has", hasIds(body).sort().join("|"), deploy, token);
        return mark && mark.reply ? ok(mark.reply) : null;
      }
      if (op !== "check" && op !== "import") return null;
      const mark = await cleanMark("nl-check", "feeder", deploy, token);
      if (!mark || !mark.reply) return null;
      if (op === "import") return importAnswer(body.message || {}, mark.reply.paused === true);
      await beat("newsletter", {}, mark.pub);
      return ok(mark.reply);
    },
    async run({ body, quiet }) {
      if (!ingestKeyOk(body)) return no(fmt("srv:newsletters:unknown", "Unknown action."));
      const op = String(body.op || "");
      /* OFF (sync-off.mjs): first, before the check-in stamp — a sync that is off
       * stamps nothing, stores nothing and reads nothing. */
      if (syncOff("newsletter")) {
        const off = newsletterOffAnswer(op, body);
        if (!off) return no(fmt("srv:newsletters:unknown", "Unknown action."));
        if (op === "check") await beat("newsletter", {}, "paused");
        return off;
      }
      const now = new Date().toISOString();
      const noting = !!quiet && quiet.token !== undefined;

      if (op === "check") {
        /* behind asCheckIn: the time it ran is not a change, so it does not spoil the note it leaves */
        await asCheckIn(() => saveSettings({ lastCheckAt: now }));
        const st = await importSettings();
        /* `list` is the leaders address the check has always named; `lists` is both, since
           NL-1 — the pause in the reply covers the pair of them, as it does on the import. */
        const reply = { paused: st.paused, list: NEWSLETTER_LIST, lists: NEWSLETTER_LISTS.slice() };
        /* a check answered here checks in too, so the public Status page sees every check, not only the quiet ones */
        const pub = feederPub(st);
        await beat("newsletter", {}, pub);
        if (noting) await markClean("nl-check", "feeder", quiet.token, quiet.deploy, { reply, pub });
        return ok(reply);
      }
      if (op === "report") {
        await saveSettings({ lastError: plain(body.error, 500), lastErrorAt: now });
        return ok();
      }
      if (op === "has") {
        const ids = hasIds(body);
        const rows = ids.length ? await sql`SELECT message_id FROM newsletters WHERE message_id = ANY(${ids})` : [];
        const reply = { have: rows.map((r) => r.message_id) };
        if (noting) await markClean("nl-has", ids.slice().sort().join("|"), quiet.token, quiet.deploy, { reply });
        return ok(reply);
      }
      if (op !== "import") return no(fmt("srv:newsletters:unknown", "Unknown action."));

      const m = body.message || {};
      const early = importAnswer(m, (await importSettings()).paused);
      if (early) return early;
      /* The list this copy was delivered through, from its own headers — importAnswer has
         already refused a message delivered through neither, so this is one of the two. */
      const list = listOf(m);
      const messageId = cleanMessageId(m.messageId);
      const sent = new Date(String(m.date || ""));
      const subject = plain(m.subject, 300) || fmt("srv:newsletters:no-subject", "(no subject)");
      const prep = prepareEmail({ html: String(m.html || "").slice(0, HTML_MAX * 2), plain: String(m.plain || ""), subject, from: m.from });
      if (prep.html.length > HTML_MAX) return no(fmt("srv:newsletters:too-large", "Unable to Import. The message is too large to keep."));

      const existing = await sql`SELECT id, edited, list FROM newsletters WHERE message_id = ${messageId}`;
      if (existing.length && body.replace !== true) {
        return ok({ duplicate: true, id: existing[0].id, messageId, list: existing[0].list });
      }
      let id;
      if (existing.length) {
        id = existing[0].id;
        if (existing[0].edited) {
          await sql`UPDATE newsletters SET subject = ${subject}, author = ${prep.author}, sent_at = ${sent.toISOString()},
                     kind = ${prep.kind}, html = ${prep.html}, pictures = ${prep.pictures}, dropped = ${prep.dropped.pictures},
                     list = ${list}
                     WHERE id = ${id}`;
        } else {
          await sql`UPDATE newsletters SET subject = ${subject}, author = ${prep.author}, sent_at = ${sent.toISOString()},
                     kind = ${prep.kind}, html = ${prep.html}, summary = ${prep.summary},
                     highlights = ${JSON.stringify(prep.highlights)}::jsonb,
                     pictures = ${prep.pictures}, dropped = ${prep.dropped.pictures}, list = ${list}
                     WHERE id = ${id}`;
        }
      } else {
        id = "nl-" + shortId(10);
        /* ON CONFLICT: two runs racing on one message both reach here; the second insert does
           nothing and the read below answers with the row the first one wrote. */
        await sql`INSERT INTO newsletters (id, message_id, subject, author, sent_at, kind, summary, highlights, html, pictures, dropped, list)
                   VALUES (${id}, ${messageId}, ${subject}, ${prep.author}, ${sent.toISOString()}, ${prep.kind}, ${prep.summary},
                           ${JSON.stringify(prep.highlights)}::jsonb, ${prep.html}, ${prep.pictures}, ${prep.dropped.pictures}, ${list})
                   ON CONFLICT (message_id) DO NOTHING`;
        const back = await sql`SELECT id FROM newsletters WHERE message_id = ${messageId}`;
        id = back[0].id;
      }
      await saveSettings({ lastImportAt: now });
      /* What was STORED, read back — after a re-import of an edited entry that is the
         director's correction, not what this run derived. */
      const row = (await sql`SELECT summary, highlights, list FROM newsletters WHERE id = ${id}`)[0];
      return ok({ id, messageId, duplicate: false, replaced: existing.length > 0,
                  kind: prep.kind, quotedRemoved: prep.quoted,
                  pictures: prep.pictures, droppedPictures: prep.dropped.pictures,
                  summary: row.summary, highlights: row.highlights, list: row.list });
    },
  },
};

function cleanMessageId(v) {
  const s = String(v || "").trim().replace(/^<|>$/g, "");
  return s && s.length <= 300 && !/\s/.test(s) ? s : "";
}

/* The router asks this too, before the database (XSEC-3, 25 October 2026; netlify/lib/ratelimit.mjs › SERVICE_BUCKETS). */
export function ingestKeyOk(body) {
  const key = process.env.NEWSLETTER_INGEST_KEY || "";
  return !!key && sameHash(String(body.key || ""), key);
}
const hasIds = (body) => (Array.isArray(body.messageIds) ? body.messageIds : []).slice(0, 100).map(cleanMessageId).filter(Boolean);

/* WHAT AN IMPORT IS ANSWERED BY THE RULES ALONE, before anything stored is read: paused, no Message-ID, not addressed
   to either list the archive reads, an automatic notice, or a date that cannot be read. Null when the message is one to
   keep. One copy, for the run and for the answer given without the database (ingestNewsletter.quiet). The pause is
   tested first, so the one switch stops both lists (NL-1). */
/* OFF (sync-off.mjs, 10 December 2026): what the feeder's door answers while the sync
   is off — the feeder's own paused answers, so the feeder idles exactly as it does
   under an admin's pause, and nothing is read or stamped: no lastCheckAt write, no
   stored error, no `has` read. `has` answers that nothing is here, which sends the
   feeder on to the import door, where the paused refusal stops it; a report is taken
   and dropped. Null for an operation the door does not know, so the run answers it
   as it always has. One copy, for the run and for the answer given without the
   database (ingestNewsletter.quiet). */
function newsletterOffAnswer(op, body) {
  if (op === "check") return ok({ paused: true, list: NEWSLETTER_LIST, lists: NEWSLETTER_LISTS.slice() });
  if (op === "import") return importAnswer(body.message || {}, true);
  if (op === "has") return ok({ have: [] });
  if (op === "report") return ok();
  return null;
}

function importAnswer(m, paused) {
  if (paused) return no(fmt("srv:newsletters:paused", "Import is paused. Nothing was imported."), { paused: true });
  const messageId = cleanMessageId(m.messageId);
  if (!messageId) return no(fmt("srv:newsletters:no-id", "Unable to Import. The message has no Message-ID."));
  if (!listOf(m)) {
    return no(fmt("srv:newsletters:not-list", "Unable to Import. The message is not addressed to either mailing list."));
  }
  if (isAutomaticNotice({ from: m.from, hasCalendar: m.hasCalendar === true })) return ok({ skipped: "notice", messageId });
  if (isNaN(new Date(String(m.date || "")).getTime())) return no(fmt("srv:newsletters:no-date", "Unable to Import. The message date could not be read."));
  return null;
}
