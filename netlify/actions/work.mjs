/* Today, the notification centre and the portal search. Every signed-in person may ask; what comes back
 * is built only from the sources their own capabilities already open (lib/domain/work.mjs), so nobody
 * sees more here than on the screens themselves. Nothing returned carries SPILL text, a reply, an email
 * address or a phone number.
 *
 * work.today and notify.list bring the person's notifications up to date as they read; that
 * bookkeeping touches only their own rows, so both are reads for rate limiting. notify.summary
 * does not: it is asked for every minute by every open tab, so it reads the counts only
 * (lib/domain/work.mjs › summaryCounts) and never reconciles. work.today's reply carries that
 * same summary, folded in from the items it already built, so a boot that lands on Today (or
 * the People page) needs no second build for the counts. */

import { SpillError } from "../lib/errors.mjs";
import { holdsAnyRoleSql, rolesFromLabels } from "../lib/roles.mjs";
import { searchScore } from "../../site/shared/search-match.mjs";
import { workFor, counts, visibleItem, summaryCounts, navCountsOf, digestOfItems } from "../lib/domain/work.mjs";
import * as notes from "../lib/domain/notifications.mjs";
import { alertsFor } from "../lib/domain/alerts.mjs";
import { liveMarksDigest } from "../lib/live-marks.mjs";
import { publishedBundle, head } from "../lib/content.mjs";
import { portalDestinationsFor } from "../lib/portal-destinations.mjs";
import { resolveContent } from "../../site/shared/registry.mjs";
import { search as searchResources } from "../lib/domain/resources.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { searchSettings } from "../lib/settings-search.mjs";
import { allSettingWords } from "../lib/settings.mjs";

async function todayFor(db, principal) {
  const items = await workFor(db, principal);
  await notes.reconcile(db, principal.personId, items);
  return items;
}

const KEY = /^[a-z]+(:[A-Za-z0-9_.-]{1,80}){0,3}$/;
const cleanQuery = (q) => String(q || "").replace(/\s+/g, " ").trim().slice(0, 80);

export const workActions = {
  "work.today": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) {
      const items = await todayFor(db, principal);
      const c = counts(items);
      const unread = await notes.unreadCount(db, principal.personId);
      // The notification summary, folded in from the items just built (the same values a
      // notify.summary at this moment reported before the fold): the shell takes its counts,
      // alerts and marks from here at boot instead of building Today a second time.
      const summary = { unread, open: c.action, urgent: c.urgent, nav: navCountsOf(items),
        practice: { send: items.filter((x) => x.kind === "person.practice").length, review: items.filter((x) => x.kind === "practice.review").length },
        alerts: await alertsFor(db, principal), marks: await liveMarksDigest(db, principal, digestOfItems(items)) };
      return { items: items.map(({ actor, sig, ...it }) => it), counts: c, unread, at: new Date().toISOString(), summary };
    },
  },

  /* Take a task that has no owner column of its own, or hand it back. A SPILL is claimed with
   * coord.claim and a leadership review with lead.assign, as before. */
  "work.claim": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      const key = String(body.key || "");
      if (!KEY.test(key)) throw new SpillError("request.invalid", "bad key");
      const it = await visibleItem(db, principal, key);
      if (!it || it.claim !== "task") throw new SpillError("work.gone", "that task is no longer open", { status: 409 });
      const held = (await db.query(`SELECT person_id, kind FROM work_claims WHERE task_key = $1 FOR UPDATE`, [key])).rows[0];
      if (held && held.kind === it.kind && held.person_id !== principal.personId && body.takeOver !== true) {
        throw new SpillError("work.taken", "someone else has this task", { status: 409 });
      }
      await db.query(`INSERT INTO work_claims (task_key, kind, person_id) VALUES ($1,$2,$3)
                      ON CONFLICT (task_key) DO UPDATE SET kind = EXCLUDED.kind, person_id = EXCLUDED.person_id, claimed_at = NOW()`, [key, it.kind, principal.personId]);
      return {};
    },
  },
  "work.release": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      await db.query(`DELETE FROM work_claims WHERE task_key = $1 AND person_id = $2`, [String(body.key || ""), principal.personId]);
      return {};
    },
  },

  "notify.summary": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) {
      // Counts and marks only (lib/domain/work.mjs › summaryCounts): no Today build and no
      // reconcile on this path — the portal asks every minute, so an alert
      // (lib/domain/alerts.mjs) reaches an open portal within one, and the counts move with
      // the work itself. `practice`: the counts beside Supporters › Practice and its tabs
      // (none without practice.send / practice.review).
      // `nav`: the section bar's counts beside SPILL Queue, Replies & Exceptions and
      // Leadership Review (summaryCounts tallies them from the same items).
      // `marks`: what the list pages watch, so an open one redraws itself when its records change (lib/live-marks.mjs).
      const { counts: c, practice, nav, digest } = await summaryCounts(db, principal);
      return { unread: await notes.unreadCount(db, principal.personId), open: c.action, urgent: c.urgent, practice, nav, alerts: await alertsFor(db, principal),
        marks: await liveMarksDigest(db, principal, digest) };
    },
  },
  "notify.list": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) {
      const items = await todayFor(db, principal);
      const c = counts(items);
      return { notifications: await notes.list(db, principal.personId, items), unread: await notes.unreadCount(db, principal.personId), open: c.action, urgent: c.urgent };
    },
  },
  "notify.read": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, body }) {
      await notes.markRead(db, principal.personId, { ids: Array.isArray(body.ids) ? body.ids : null, key: body.key ? String(body.key) : null });
      return { unread: await notes.unreadCount(db, principal.personId) };
    },
  },
  "notify.readAll": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) { await notes.markRead(db, principal.personId); return { unread: 0 }; },
  },
  "notify.dismiss": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, body }) { await notes.dismiss(db, principal.personId, body.id); return { unread: await notes.unreadCount(db, principal.personId) }; },
  },

  /* SPILL references, people, practice IDs, catalog resources and settings the person may open.
   * Tasks and pages are matched in the browser from what it already has; settings are matched
   * here, from the settings catalogue (lib/settings-search.mjs), because their names are not
   * shipped to the browser. A result is a reference, a name and a status — people found through
   * the Directory carry a name and their roles only, so the search shows strictly less than the
   * Directory page it lands on. The queries gather the candidates the person's own capabilities
   * open, exactly as before; the shared matcher (site/shared/search-match.mjs, the browser
   * half's own) then ranks them — an exact reference or a name as typed first, a name a
   * word-form or a small typo away behind it — and, when a name was spelled in a way nobody
   * is, looks for the name it most likely meant among the same people. Ranking never widens
   * what a query can reach. Two matches happen on text the result never carries: a person also
   * matches on their address and its aliases (membership.read, the same gate as the name), and
   * a SPILL also matches on what its conversation says — the original and screened messages
   * and the replies, the text coord.case shows — only for a case.read holder, the capability
   * that opens a SPILL in the coordinator view. Someone without it gets no conversation match,
   * not even as a count: the group simply omits them. */
  "portal.search": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, body }) {
      const q = cleanQuery(body.q);
      const out = { spills: [], people: [], practice: [], resources: [], settings: [] };
      if (q.length < 2) return { q, ...out };
      out.settings = searchSettings(principal, q, allSettingWords((await head(db, "site")).data));
      const can = (c) => principal.has(c);
      const ranked = (rows, textOf, min = 0) => rows
        .map((r) => ({ r, s: searchScore(q, textOf(r)) }))
        .filter(({ s }) => s >= min)
        .sort((a, b) => b.s - a.s)
        .slice(0, 8)
        .map(({ r }) => r);
      if (can("case.read")) {
        out.spills = ranked((await db.query(
          `SELECT id, spill_id AS ref, status, is_test FROM cases WHERE strpos(lower(spill_id), lower($1)) > 0 ORDER BY received_at DESC LIMIT 40`, [q])).rows,
          (r) => r.ref)
          .map((r) => ({ id: r.id, ref: r.ref, status: r.status, test: !!r.is_test, href: `#/cases/${r.id}` }));
        // What the conversation says, not only its reference: the SPILL itself (as received and as
        // screened) and the replies written to it — the same text coord.case opens for this holder.
        // The text test is spelled as a LIKE so the trigram indexes on the two body columns
        // (migration 084) can serve it; the pattern is built in SQL from the words as typed —
        // lowered there, as strpos lowered them, with the needle's own LIKE characters
        // escaped — so it is the same substring test, character for character.
        const byText = (await db.query(
          `SELECT c.id, c.spill_id AS ref, c.status, c.is_test FROM cases c
            WHERE EXISTS (SELECT 1 FROM case_messages m WHERE m.case_id = c.id AND lower(m.body) LIKE '%' || replace(replace(replace(lower($1), '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%')
               OR EXISTS (SELECT 1 FROM responses r
                           WHERE r.case_id = c.id AND lower(r.body) LIKE '%' || replace(replace(replace(lower($1), '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%')
            ORDER BY c.received_at DESC LIMIT 8`, [q])).rows;
        const seen = new Set(out.spills.map((r) => r.id));
        out.spills.push(...byText.filter((r) => !seen.has(r.id)).map((r) => ({ id: r.id, ref: r.ref, status: r.status, test: !!r.is_test, href: `#/cases/${r.id}` })));
      } else if (can("leadership.read")) {
        out.spills = ranked((await db.query(
          `SELECT c.id, c.spill_id AS ref, c.status, c.is_test FROM cases c JOIN leadership_reviews l ON l.case_id = c.id
            WHERE strpos(lower(c.spill_id), lower($1)) > 0 ORDER BY c.received_at DESC LIMIT 40`, [q])).rows,
          (r) => r.ref)
          .map((r) => ({ id: r.id, ref: r.ref, status: r.status, test: !!r.is_test, href: `#/leadership/${r.id}` }));
      }
      if (can("assignment.own")) {
        const mine = ranked((await db.query(
          `SELECT a.id, a.assignment_id, c.spill_id AS ref, c.is_test, CASE WHEN c.status IN ('flagged','closed_flagged') THEN 'held_flagged' ELSE a.status END AS status
             FROM assignments a JOIN cases c ON c.id = a.case_id
            WHERE a.person_id = $2 AND a.status NOT IN ('proposed','approved','withdrawn_proposal') AND NOT (a.status = 'cancelled' AND a.offer_sent_at IS NULL) AND (strpos(lower(c.spill_id), lower($1)) > 0 OR strpos(lower(a.assignment_id), lower($1)) > 0)
            ORDER BY a.updated_at DESC LIMIT 40`, [q, principal.personId])).rows,
          (r) => `${r.ref} ${r.assignment_id || ""}`);
        out.spills.push(...mine.map((r) => ({ id: r.id, ref: r.ref, status: r.status, kind: "assignment", test: !!r.is_test, href: `#/assignments/${r.id}` })));
      }
      if (can("membership.read")) {
        // Scored on every form of the name, not only the preferred one the row displays:
        // the query above matches the full name too, and a search for it must keep the row.
        const nameText = (r) => `${r.full_name} ${r.preferred_name} ${r.ref || ""}`;
        const found = ranked((await db.query(
          `SELECT p.id, COALESCE(NULLIF(p.preferred_name, ''), p.name) AS name, p.name AS full_name, COALESCE(p.preferred_name, '') AS preferred_name, p.account_kind, s.ssid AS ref FROM people p LEFT JOIN supporters s ON s.person_id = p.id
            WHERE NOT p.removed_from_spill AND p.account_kind IS DISTINCT FROM 'master'
              AND (s.person_id IS NOT NULL OR ${holdsAnyRoleSql("p.intranet_roles")})
              AND (strpos(lower(p.name), lower($1)) > 0 OR strpos(lower(p.preferred_name), lower($1)) > 0 OR strpos(lower(COALESCE(s.ssid, '')), lower($1)) > 0
                   OR strpos(lower(p.email), lower($1)) > 0 OR EXISTS (SELECT 1 FROM unnest(p.aliases) al WHERE strpos(lower(al), lower($1)) > 0))
            ORDER BY p.name LIMIT 40`, [q])).rows,
          nameText);
        if (!found.length) found.push(...ranked((await db.query(
          `SELECT p.id, COALESCE(NULLIF(p.preferred_name, ''), p.name) AS name, p.name AS full_name, COALESCE(p.preferred_name, '') AS preferred_name, p.account_kind, s.ssid AS ref FROM people p LEFT JOIN supporters s ON s.person_id = p.id
            WHERE NOT p.removed_from_spill AND p.account_kind IS DISTINCT FROM 'master'
              AND (s.person_id IS NOT NULL OR ${holdsAnyRoleSql("p.intranet_roles")})
            ORDER BY p.name LIMIT 300`, [])).rows,
          nameText, 40));
        out.people.push(...found.map((r) => ({ id: r.id, name: r.name, ref: r.ref || "", kind: "member", test: r.account_kind === "fixture", href: `#/membership/${r.id}` })));
      }
      /* The Directory's people, for anyone who may open the Directory but not the membership
       * pages: the same list the Directory draws (lib/domain/directory.mjs), matched by name.
       * A name and their roles only — never an address — so a result shows less than the page
       * it lands on, which the same person may already open. */
      if (can("directory.read") && !can("membership.read")) {
        const testing = await testingOn(db);
        out.people.push(...(await db.query(
          `SELECT p.id, COALESCE(NULLIF(p.preferred_name, ''), p.name) AS name, p.intranet_roles, p.account_kind FROM people p
            WHERE p.intranet_active AND NOT p.removed_from_spill AND ${holdsAnyRoleSql("p.intranet_roles")}
              AND (p.account_kind = 'intranet' OR ($2 AND p.account_kind = 'fixture'))
              AND (strpos(lower(p.name), lower($1)) > 0 OR strpos(lower(p.preferred_name), lower($1)) > 0)
            ORDER BY p.name LIMIT 8`, [q, testing])).rows
          .map((r) => ({ id: r.id, name: r.name, roles: rolesFromLabels(r.intranet_roles), kind: "directory", test: r.account_kind === "fixture", href: `#/directory?q=${encodeURIComponent(r.name)}` })));
      }
      if (can("applicants.read")) {
        const found = ranked((await db.query(
          `SELECT a.id, a.name, a.ref, a.display_id, a.status, a.is_test FROM applicants a JOIN program_years y ON y.label = a.program_year AND y.is_current
            WHERE (strpos(lower(a.name), lower($1)) > 0 OR strpos(lower(a.ref), lower($1)) > 0 OR strpos(lower(COALESCE(a.display_id, '')), lower($1)) > 0) ORDER BY a.created_at DESC LIMIT 40`, [q])).rows,
          (r) => `${r.name} ${r.ref || ""} ${r.display_id || ""}`);
        if (!found.length) found.push(...ranked((await db.query(
          `SELECT a.id, a.name, a.ref, a.display_id, a.status, a.is_test FROM applicants a JOIN program_years y ON y.label = a.program_year AND y.is_current
            ORDER BY a.created_at DESC LIMIT 300`, [])).rows,
          (r) => `${r.name} ${r.ref || ""} ${r.display_id || ""}`, 40));
        out.people.push(...found.map((r) => ({ id: r.id, name: r.name, ref: r.display_id || r.ref, status: r.status, kind: "applicant", test: !!r.is_test, href: `#/applicants/${r.id}` })));
      }
      if (can("practice.review")) {
        out.practice = ranked((await db.query(
          `SELECT a.id, a.practice_id AS ref, a.status, p.account_kind, COALESCE(NULLIF(p.preferred_name, ''), p.name) AS name, p.name AS full_name FROM practice_attempts a JOIN people p ON p.id = a.person_id
            WHERE strpos(lower(a.practice_id), lower($1)) > 0 OR strpos(lower(p.name), lower($1)) > 0 ORDER BY a.created_at DESC LIMIT 40`, [q])).rows,
          (r) => `${r.ref} ${r.name || ""} ${r.full_name || ""}`)
          .map((r) => ({ id: r.id, ref: r.ref, status: r.status, name: r.name, test: r.account_kind === "fixture", href: `#/practice-review/${r.id}` }));
      } else if (can("practice.own")) {
        out.practice = ranked((await db.query(
          `SELECT a.id, a.practice_id AS ref, a.status, p.account_kind FROM practice_attempts a JOIN people p ON p.id = a.person_id
            WHERE a.person_id = $2 AND strpos(lower(a.practice_id), lower($1)) > 0 ORDER BY a.created_at DESC LIMIT 40`,
          [q, principal.personId])).rows, (r) => r.ref)
          .map((r) => ({ id: r.id, ref: r.ref, status: r.status, test: r.account_kind === "fixture", href: `#/practice/${r.id}` }));
      }
      /* The published catalog, for the roles that may browse it: the same search the library
       * panels run (lib/domain/resources.mjs). A result is a name and its topic, landing on the
       * public Resources page — the catalog's own home. Roles without resources.browse get
       * nothing here, not even a count. */
      if (can("resources.browse")) {
        const found = await searchResources(db, { q, pageSize: 8 });
        out.resources = found.resources.map((r) => ({ id: r.id, name: r.name, category: r.primaryCategory || null, href: "/resources/" }));
      }
      return { q, ...out };
    },
  },

  /* The portal's destinations for this person, offered by the public site's search (Resources
   * and Explore) while they are signed in: the mirror of the portal search offering the
   * website's pages. Staff-only like the search itself — a signed-out call is refused, so the
   * public search shows a signed-out visitor exactly what it showed before. The list is built
   * from the caller's own capabilities (lib/portal-destinations.mjs); nothing in it is personal
   * and no SPILL text rides along. */
  "portal.destinations": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) {
      const words = resolveContent((await publishedBundle(db)).content);
      return { destinations: portalDestinationsFor(principal, words) };
    },
  },
};
