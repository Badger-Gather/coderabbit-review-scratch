/* FEEDBACK — an optional rating and an optional testimonial from the private response page.
 *
 * Kept apart on purpose, and the page says so: a rating and a testimonial are two separate requests
 * into two tables that share nothing, and neither row holds the SPILL, the package, the session, an
 * address, a network address or a time finer than the month. Neither is written to the audit log. A
 * valid private-page session is required (so only someone who received responses can rate), but
 * nothing about that session is kept.
 *
 * One rating per recipient session (owner ruling, 7 December 2026, on live-behaviour audit
 * LB-1): a session that has rated is refused a second rating (feedback.already_rated, E725).
 * The limit is per session — a fresh link starts a fresh session, which may rate once itself;
 * it is not one rating per response, per SPILL or per person. The session row carries the
 * spent flag (migration 098); the rating row itself still holds nothing about the session.
 *
 * A testimonial is published only after a content editor approves it: approval adds its words to the
 * Testimonials list (panel.testimonials.items) and publishes that list at once — there is no separate
 * Publish step (17 November 2026, the owner's ruling). The submission's own copy of the words is
 * cleared once it is decided.
 */

import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { tx } from "../lib/db.mjs";
import { purgeCdn } from "../lib/cdn.mjs";
import { getSetting } from "../lib/settings.mjs";
import * as content from "../lib/content.mjs";

const TESTIMONIALS_KEY = "panel.testimonials.items";
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, n);

/* Add one testimonial to the end of the Testimonials list and publish the list at once: approval is what
 * puts it live (17 November 2026, the owner's ruling — no Publish step follows). The list is still written
 * through the draft, the editors' conflict machinery; publishKeys then takes that one key live in the same
 * transaction, and any other draft keys stay drafts. Returns the publish result. */
async function appendTestimonial(db, principal, quote, attribution = "") {
  /* Publishing the Testimonials list is publishing site content, so the editor's own
   * rule (editor.save) applies here too: content.edit alone never puts words live
   * (audit S02 HIGH-3). The check stands in this one door — both feedback.add and an
   * approving feedback.decide walk through it, and any future caller meets it too. */
  if (!principal.has("content.publish")) throw new SpillError("perm.denied", "publishing needs the content.publish permission", { status: 403 });
  const draft = await content.getDraft(db, "site");
  const pub = await content.head(db, "site");
  const meta = draft.meta || {};
  const current = Object.prototype.hasOwnProperty.call(meta, TESTIMONIALS_KEY) && meta[TESTIMONIALS_KEY].value !== null
    ? meta[TESTIMONIALS_KEY].value : content.effectiveValue("site", pub.data, TESTIMONIALS_KEY);
  const list = Array.isArray(current) ? current : [];
  if (list.length >= 40) throw new SpillError("content.invalid", "the Testimonials list is full (40); remove one first");
  const r = await content.saveDraft(db, "site", { [TESTIMONIALS_KEY]: { value: [...list, { quote, attribution }], base: content.digest(current ?? null) } },
    { actorId: principal.personId, actorName: principal.name });
  if (r.conflicts.length) throw new SpillError("version.conflict", "someone changed the testimonials list just now; try again", { status: 409 });
  return content.publishKeys(db, "site", [TESTIMONIALS_KEY], { actorId: principal.personId, note: "testimonial approved" });
}

/* The Testimonials list as it stands: the value waiting in the draft for this key when one is
 * stored (an approval builds on that same value), else the published value. */
async function currentTestimonials(db) {
  const draft = await content.getDraft(db, "site");
  const pub = await content.head(db, "site");
  const meta = draft.meta || {};
  return Object.prototype.hasOwnProperty.call(meta, TESTIMONIALS_KEY) && meta[TESTIMONIALS_KEY].value !== null
    ? meta[TESTIMONIALS_KEY].value : content.effectiveValue("site", pub.data, TESTIMONIALS_KEY);
}

/* Write the whole Testimonials list and publish that one key at once. The list is still written
 * through the draft, the editors' conflict machinery; publishKeys then takes that one key live in
 * the same transaction, and any other draft keys stay drafts. Returns the publish result. */
async function publishTestimonials(db, principal, current, items, note) {
  const r = await content.saveDraft(db, "site", { [TESTIMONIALS_KEY]: { value: items, base: content.digest(current ?? null) } },
    { actorId: principal.personId, actorName: principal.name });
  if (r.conflicts.length) throw new SpillError("version.conflict", "someone changed the testimonials list just now; try again", { status: 409 });
  return content.publishKeys(db, "site", [TESTIMONIALS_KEY], { actorId: principal.personId, note });
}


async function feedbackOpen(db) {
  if ((await getSetting(db, "feedback.enabled", true)) !== true) throw new SpillError("feedback.closed", "feedback is switched off");
}

export const feedbackActions = {
  "recipient.rate": {
    auth: "recipient", rate: ["feedback.ip", "feedback.global"],
    async run({ db, body, recipient: session }) {
      await feedbackOpen(db);
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new SpillError("request.invalid", "a rating is a whole number from 1 to 5");
      /* One rating per recipient session (the ruling in this file's header): the session's
       * spent flag is claimed atomically, so two sends racing in one session still land only
       * one rating. The claim is the only trace — the rating row below holds nothing about
       * this session, and an invalid rating never reaches the claim, so it spends nothing. */
      const claimed = await db.query(
        `UPDATE recipient_sessions SET rated = TRUE WHERE token_hash = $1 AND NOT rated RETURNING token_hash`,
        [session.token_hash]);
      if (!claimed.rows.length) throw new SpillError("feedback.already_rated", "you have already rated these responses", { status: 409 });
      await db.query(`INSERT INTO experience_ratings (rating, month) VALUES ($1, date_trunc('month', NOW())::date)`, [rating]);
      return {};
    },
  },

  "recipient.testimonial": {
    auth: "recipient", rate: ["feedback.ip", "feedback.global"],
    async run({ db, body }) {
      await feedbackOpen(db);
      if (body.consent !== true) throw new SpillError("feedback.consent", "agree to share these words first");
      const text = clean(body.text, 1200);
      if (text.length < 10) throw new SpillError("feedback.too_short", "write a little more");
      await db.query(`INSERT INTO testimonial_submissions (body, month) VALUES ($1, date_trunc('month', NOW())::date)`, [text]);
      return {};
    },
  },

  "feedback.summary": {
    auth: "staff", perm: ["content.edit", "leadership.read"], write: false,
    async run({ db }) {
      const months = (await db.query(
        `SELECT to_char(month, 'YYYY-MM') AS month, COUNT(*)::int AS n, ROUND(AVG(rating)::numeric, 2)::float AS average,
                COUNT(*) FILTER (WHERE rating = 1)::int AS r1, COUNT(*) FILTER (WHERE rating = 2)::int AS r2, COUNT(*) FILTER (WHERE rating = 3)::int AS r3,
                COUNT(*) FILTER (WHERE rating = 4)::int AS r4, COUNT(*) FILTER (WHERE rating = 5)::int AS r5
           FROM experience_ratings WHERE NOT is_test GROUP BY month ORDER BY month DESC LIMIT 24`)).rows;
      const all = (await db.query(`SELECT COUNT(*)::int AS n, ROUND(AVG(rating)::numeric, 2)::float AS average FROM experience_ratings WHERE NOT is_test`)).rows[0];
      const pending = (await db.query(`SELECT COUNT(*)::int AS n FROM testimonial_submissions WHERE status = 'pending'`)).rows[0].n;
      return { months, overall: all, pending, enabled: (await getSetting(db, "feedback.enabled", true)) === true };
    },
  },

  "feedback.submissions": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db }) {
      return { submissions: (await db.query(
        `SELECT id, body, to_char(month, 'YYYY-MM') AS month, is_test FROM testimonial_submissions WHERE status = 'pending' ORDER BY month, id LIMIT 200`)).rows };
    },
  },

  /* The published list, for this tab's own list editor: the whole list is edited here, under this
   * tab's publish rule (combine, 3 December 2026). */
  "feedback.list": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db }) {
      const current = await currentTestimonials(db);
      const list = Array.isArray(current) ? current : [];
      return { items: list.filter((it) => it && typeof it === "object").map((it) => ({ quote: String(it.quote ?? ""), attribution: String(it.attribution ?? "") })) };
    },
  },

  /* The whole list as edited here — words, order, removals — published at once, the list's one
   * publish rule. The Website tab no longer edits this field; it summarises it and links here.
   * Own transaction so the CDN purge can run after the commit. */
  "feedback.setList": {
    auth: "staff", perm: "content.edit", tx: false,
    async run({ principal, body }) {
      if (!Array.isArray(body.items)) throw new SpillError("request.invalid", "items");
      if (body.items.length > 40) throw new SpillError("content.invalid", "the Testimonials list is full (40); remove one first");
      const items = body.items.map((it) => ({ quote: clean(it && it.quote, 1200), attribution: clean(it && it.attribution, 120) }));
      if (items.some((it) => !it.quote)) throw new SpillError("content.invalid", "every testimonial needs its words — fill in the empty one or remove it");
      await tx(async (db) => {
        const current = await currentTestimonials(db);
        const published = await publishTestimonials(db, principal, current, items, "testimonials list edited");
        await audit(db, { actorId: principal.personId, action: "feedback.testimonials_edited", targetType: "content", targetId: TESTIMONIALS_KEY });
        await audit(db, { actorId: principal.personId, action: "content.publish", targetType: "content", targetId: `site@${published.version}`, details: { keys: [TESTIMONIALS_KEY], by: "list edit" } });
      });
      await purgeCdn();
      return { count: items.length };
    },
  },

  /* A testimonial an editor adds directly (from another source, with the writer's agreement). It goes
   * live at once, like an approved one. Own transaction so the CDN purge can run after the commit. */
  "feedback.add": {
    auth: "staff", perm: "content.edit", tx: false,
    async run({ principal, body }) {
      const quote = clean(body.quote, 1200);
      if (quote.length < 10) throw new SpillError("feedback.too_short", "write a little more");
      await tx(async (db) => {
        const published = await appendTestimonial(db, principal, quote, clean(body.attribution, 120));
        await audit(db, { actorId: principal.personId, action: "feedback.testimonial_added", targetType: "content", targetId: TESTIMONIALS_KEY });
        await audit(db, { actorId: principal.personId, action: "content.publish", targetType: "content", targetId: `site@${published.version}`, details: { keys: [TESTIMONIALS_KEY], by: "add" } });
      });
      await purgeCdn();
      return {};
    },
  },

  /* Approve: the words (as edited here, if they were) join the Testimonials list and go live at once.
   * Decline: gone. Own transaction so the CDN purge can run after the commit. */
  "feedback.decide": {
    auth: "staff", perm: "content.edit", tx: false,
    async run({ principal, body }) {
      const out = await tx(async (db) => {
        const s = (await db.query(`SELECT * FROM testimonial_submissions WHERE id = $1 FOR UPDATE`, [String(body.id || "")])).rows[0];
        if (!s || s.status !== "pending") throw new SpillError("request.invalid", "that submission has already been decided");
        const approve = body.decision === "approve";
        if (!approve && body.decision !== "decline") throw new SpillError("request.invalid", "decision");
        let published = null;
        if (approve) {
          const quote = clean(body.quote ?? s.body, 1200);
          if (quote.length < 10) throw new SpillError("feedback.too_short", "write a little more");
          published = await appendTestimonial(db, principal, quote);
        }
        await db.query(`UPDATE testimonial_submissions SET status = $2, body = '', decided_by = $3, decided_at = NOW() WHERE id = $1`,
          [s.id, approve ? "approved" : "declined", principal.personId]);
        await audit(db, { actorId: principal.personId, action: approve ? "feedback.testimonial_approved" : "feedback.testimonial_declined", targetType: "testimonial", targetId: s.id });
        if (published) await audit(db, { actorId: principal.personId, action: "content.publish", targetType: "content", targetId: `site@${published.version}`, details: { keys: [TESTIMONIALS_KEY], by: "approval" } });
        return { approved: approve, published: !!published };
      });
      if (out.published) await purgeCdn();
      return { approved: out.approved };
    },
  },
};
