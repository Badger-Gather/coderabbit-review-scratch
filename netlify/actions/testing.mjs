/* Testing mode (netlify/lib/testing.mjs): the master admin's switch, fictional data, seeing the portal
 * as a fictional person, the test mailbox, and review notes anyone signed in can leave while testing. */

import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { config } from "../lib/config.mjs";
import { showInPortal } from "../lib/mail/logo.mjs";
import * as testing from "../lib/testing.mjs";
import { createStaffSession, endStaffSession, refuseIfBackup } from "../lib/sessions.mjs";
import { loadPrincipal } from "../lib/people.mjs";
import { masterAccount } from "../lib/master.mjs";
import { cookie, readCookie, STAFF_COOKIE } from "../lib/http.mjs";
import { purgeCdn } from "../lib/cdn.mjs";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, n);

export const testingActions = {
  "testing.status": {
    auth: "staff", perm: "testing.manage", write: false,
    async run({ db }) { return { status: await testing.status(db), people: await testing.fictionalPeople(db) }; },
  },

  "testing.set": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, body }) {
      if (body.on !== true && body.on !== false) throw new SpillError("request.invalid", "on must be true or false");
      if (body.on === false && body.confirm !== "END") throw new SpillError("testing.confirm", "type END to turn development mode off");
      const out = await testing.setTesting(db, principal, body.on);
      await purgeCdn();
      return out;
    },
  },

  "testing.load": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal }) {
      const out = await testing.loadFictional(db, principal);
      await purgeCdn();
      return out;
    },
  },

  /* One stage of the fictional load (netlify/lib/testing.mjs › loadFictionalStep): the Testing
   * page drives the load stage by stage so it can show real progress, the way Copy All Photos
   * is driven pass by pass. testing.load above remains the whole load in one call. */
  "testing.loadStep": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, body }) {
      const out = await testing.loadFictionalStep(db, principal, String((body && body.stage) || ""), Number(body && body.from) || 0, clip(body && body.loadToken, 80) || null);
      if (out.stage === "scenarios" && !out.more) await purgeCdn();
      return out;
    },
  },

  /* See the portal as a fictional person. The session remembers the master admin who opened it. */
  "testing.actAs": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, req, body, session, setCookie }) {
      refuseIfBackup(session);
      await testing.requireTesting(db);
      const p = (await db.query(`SELECT id, name, account_kind, intranet_active FROM people WHERE id = $1`, [String(body.personId || "")])).rows[0];
      if (!p || p.account_kind !== "fixture" || !p.intranet_active) throw new SpillError("testing.not_fictional", "only a fictional person can be signed in as");
      const s = await createStaffSession(db, p.id, { actingFor: principal.personId, hours: config().masterSessionHours, authAt: session.auth_at });
      await endStaffSession(db, readCookie(req, STAFF_COOKIE));
      await audit(db, { actorId: principal.personId, action: "testing.act_as", targetType: "person", targetId: p.id });
      setCookie(cookie(STAFF_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return { name: p.name };
    },
  },

  /* Put a fictional trainee back to the start of onboarding. */
  "testing.reset": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, body }) { return await testing.resetFictionalPerson(db, principal, body.personId); },
  },

  /* The scenario catalogue: registry definitions plus each scenario's live state (Set 2). */
  "testing.catalogue": {
    auth: "staff", perm: "testing.manage", write: false,
    async run({ db }) { return await testing.catalogue(db); },
  },

  /* Put one seeded scenario back to its seeded state (Set 1 engine; the catalogue button is a later set). */
  "testing.resetScenario": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, body }) { return await testing.resetScenario(db, principal, body.scenarioId); },
  },

  /* Put every loaded scenario back to its seeded state at once (the catalogue's Reset All Scenarios). */
  "testing.resetAllScenarios": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal }) { return await testing.resetAllScenarios(db, principal); },
  },

  "testing.return": {
    auth: "staff", perm: "portal.access",
    async run({ db, session, req, setCookie }) {
      if (!session.acting_for) throw new SpillError("request.invalid", "this session is not seeing the portal as someone else");
      const m = (await db.query(`SELECT id, master_user, account_kind FROM people WHERE id = $1`, [session.acting_for])).rows[0];
      // A SPILL Admin (roles.mjs) goes back to their own Connect session, while they still are one.
      const labelAdmin = !!m && m.account_kind === "intranet" && !!(await loadPrincipal(db, m.id) || {}).admin;
      if (!m || (!labelAdmin && (m.account_kind !== "master" || !masterAccount(m.master_user)))) throw new SpillError("auth.inactive", "that master account is no longer configured", { status: 401 });
      // The return is not a sign-in: the session it mints carries the freshness stamp the
      // step-in carried in (authAt — itself the stamp of the session the step-in replaced),
      // so the round trip never makes anyone fresher or less marked. And a master account
      // whose Connect link stands comes back under that link (viaConnectSubject): the
      // acting session records only who opened it, not the door they came in by, so the
      // return keys on the account's CURRENT link — a linked account returns linked even
      // if it arrived by password, and a link removed mid-bounce returns unlinked, the
      // standing the account's own password door would have given it.
      const link = !labelAdmin && m.account_kind === "master"
        ? (await db.query(`SELECT connect_subject FROM master_accounts WHERE account = $1`, [m.master_user])).rows[0] : null;
      const s = await createStaffSession(db, m.id, labelAdmin
        ? { authAt: session.auth_at }
        : { hours: config().masterSessionHours, authAt: session.auth_at, viaConnectSubject: link && link.connect_subject ? String(link.connect_subject) : null });
      await endStaffSession(db, readCookie(req, STAFF_COOKIE));
      await audit(db, { actorId: m.id, action: "testing.act_as_end", targetType: "person", targetId: session.person_id });
      setCookie(cookie(STAFF_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* The test mailbox: anything queued is caught first, so the list is current. Set 4 (N6):
   * the list is paged (25 a page, newest first) and `find` narrows it the way the Mail
   * Queue's find does — by the email's ID (the one at its foot, kept here as message_id)
   * or by its subject. With no find and no page it answers the first page, as it answered
   * the newest messages before. */
  "testing.mailbox": {
    auth: "staff", perm: "testing.manage", tx: false,
    async run({ db, body }) {
      if (await testing.testingOn(db)) await testing.captureMail();
      const find = String((body && body.find) || "").trim().slice(0, 200);
      const pageSize = 25;
      const where = find ? `WHERE subject ILIKE $1 OR message_id ILIKE $1 OR id::text = $2` : "";
      const params = find ? [`%${find}%`, find] : [];
      const total = Number((await db.query(`SELECT COUNT(*) AS n FROM test_mailbox ${where}`, params)).rows[0].n);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(Math.max(1, Number(body && body.page) || 1), pages);
      const messages = (await db.query(
        `SELECT id, message_id, kind, to_address, subject, captured_at FROM test_mailbox ${where} ORDER BY id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows;
      return { messages, total, page, pages };
    },
  },
  /* Real copies of the caught emails, to one designated test recipient ("" for none). */
  "testing.copies": {
    auth: "staff", perm: "testing.manage",
    async run({ db, principal, body }) { return await testing.setCopies(db, principal, body.to); },
  },
  "testing.mail": {
    auth: "staff", perm: "testing.manage", write: false,
    async run({ db, body }) {
      const m = (await db.query(`SELECT id, kind, to_address, subject, html, text_body, captured_at FROM test_mailbox WHERE id = $1`, [Number(body.id) || 0])).rows[0];
      if (!m) throw new SpillError("not_found", "no such message", { status: 404 });
      return { message: { ...m, html: showInPortal(m.html) } };
    },
  },

  /* Review notes. Anyone signed in may leave one while testing is on (a fictional person's note is
   * credited to the master admin seeing the portal as them). */
  "testing.note": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, body }) {
      await testing.requireTesting(db);
      const text = clip(body.text, 4000);
      if (!text) throw new SpillError("request.invalid", "write a note first");
      let authorId = principal.personId;
      let authorName = principal.name;
      if (session.acting_for) {
        const m = (await db.query(`SELECT id, name FROM people WHERE id = $1`, [session.acting_for])).rows[0];
        if (m) { authorId = m.id; authorName = `${m.name} (as ${principal.name})`; }
      }
      const r = await db.query(`INSERT INTO review_notes (author_id, author_name, page, view, body) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [authorId, clip(authorName, 160), clip(String(body.page || "").replace(/#t=[A-Za-z0-9_-]+/, "#t=…"), 300), clip(body.view, 160), text]);
      return { id: r.rows[0].id };
    },
  },
  "testing.notes": {
    auth: "staff", perm: ["testing.manage", "content.edit"], write: false,
    async run({ db }) {
      return { notes: (await db.query(`SELECT id, at, author_name, page, view, body, status FROM review_notes ORDER BY status = 'done', id DESC LIMIT 500`)).rows };
    },
  },
  "testing.noteStatus": {
    auth: "staff", perm: ["testing.manage", "content.edit"],
    async run({ db, body }) {
      const status = body.status === "done" ? "done" : "open";
      const r = await db.query(`UPDATE review_notes SET status = $2 WHERE id = $1 RETURNING id`, [Number(body.id) || 0, status]);
      if (!r.rows.length) throw new SpillError("not_found", "no such note", { status: 404 });
      return { status };
    },
  },
};
