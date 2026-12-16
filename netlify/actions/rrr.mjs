/* rrr.mjs — THE RRR COMPLETION'S DOORS (3 December 2026).
 *
 * The record itself lives in netlify/lib/rrr.mjs; this file is only the doors,
 * each with its own gate, on the patterns the site already has. The Onboarding
 * pane's read (adminOnboarding) stays read-only: nothing here is called by it.
 *
 *   myRrr — tier `user`: the signed-in member's own standing for this program
 *     year, for the RRR card on their Training page. It answers for the
 *     session's own account and no other — no action here takes a username
 *     from the request.
 *   fileMyRrr — tier `user`: the member files a screenshot of their Canvas
 *     completion page. The image arrives already shrunk by the page (the photo
 *     pipeline's encodeFit) and is stored on the completion row itself.
 *   adminRrrUpload — tier `admin`, the Onboarding pane's own tier: the admin
 *     uploads a spreadsheet (or a pasted list) of the email addresses of
 *     people who completed RRR, the page extracts the addresses, and this door
 *     records completion for each one that matches a person. The answer names
 *     what was recorded, who was already on record, and every address that
 *     matched nobody — an unmatched address is reported, never dropped.
 */

import { fmtSrv } from "../lib/srvtext.mjs";
import { rrrYear, rrrStatusFor, applyRrrEmails, recordRrrScreenshot } from "../lib/rrr.mjs";
import { exemptionForLabel } from "../lib/exemptions.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv;

/* The screenshot ceiling, in data-URL characters. The page's encoder targets
   700,000 and steps down until it fits; this is the hard stop behind it, sized
   so a full completion page stays readable — the form headshot's 24,000 would
   shrink a screenshot's text past reading. */
const SHOT_MAX_CHARS = 800000;
const SHOT_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/* One upload can carry a whole campus roster; past this the answer would be
   unreadable and the file is not a class list any more. */
const UPLOAD_MAX = 2000;

const MSG = {
  image: () => fmt("srv:rrr:image", "That file is not a screenshot Connect can keep. Choose a JPG or PNG of your completion page."),
  tooBig: () => fmt("srv:rrr:toobig", "That screenshot is too large to keep. Try again — the page shrinks it before sending."),
  empty: () => fmt("srv:rrr:empty", "No email addresses were found in that file. Choose the spreadsheet Canvas gave you, with one address per person."),
  tooMany: () => fmt("srv:rrr:toomany", "That file holds more addresses than one upload can take. Split it and upload each part."),
};

export const rrrRoutes = {
  myRrr: {
    tier: "user",
    async run({ session }) {
      const year = await rrrYear();
      const row = await rrrStatusFor(session.u, year);
      /* The year's training exemption covers RRR too (netlify/lib/exemptions.mjs):
         reported beside `done`, never as it — an exempt member has filed nothing. */
      const ex = await exemptionForLabel(session.u, year);
      return ok({
        year,
        done: !!row,
        exempt: !!ex,
        filedAt: row ? row.created_at : "",
        source: row ? row.source : "",
      });
    },
  },

  fileMyRrr: {
    tier: "user",
    async run({ body, session }) {
      const image = String((body && body.image) || "");
      if (!SHOT_RE.test(image)) return no(MSG.image());
      if (image.length > SHOT_MAX_CHARS) return no(MSG.tooBig());
      const year = await rrrYear();
      await recordRrrScreenshot(session.u, year, image);
      const row = await rrrStatusFor(session.u, year);
      return ok({ year, done: true, filedAt: row ? row.created_at : "", source: "screenshot" });
    },
  },

  adminRrrUpload: {
    tier: "admin",
    async run({ body, session }) {
      const emails = Array.isArray(body && body.emails) ? body.emails : [];
      if (!emails.length) return no(MSG.empty());
      if (emails.length > UPLOAD_MAX) return no(MSG.tooMany());
      const year = await rrrYear();
      const out = await applyRrrEmails(emails, year, session.u);
      return ok({ year, ...out });
    },
  },
};
