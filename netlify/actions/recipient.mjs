/* Public browser actions (intake, private-link exchange, link renewal) and the recipient view. */

import { tx } from "../lib/db.mjs";
import { config, missingFor } from "../lib/config.mjs";
import { SpillError } from "../lib/errors.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { getSetting } from "../lib/settings.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { validateIntake, recordIntake } from "../lib/domain/cases.mjs";
import { instanceOpen } from "../lib/setup.mjs";
import { noteIntakeFailure } from "../lib/domain/alerts.mjs";
import * as recipient from "../lib/domain/recipient.mjs";
import { endRecipientSession } from "../lib/sessions.mjs";
import { cookie, clearCookie, readCookie, RECIPIENT_COOKIE } from "../lib/http.mjs";

/* The SPILL form's own work (intake.submit). */
async function submitSpill({ body, db, ip, passedCheck }) {
  const c = config();
  const testing = await testingOn(db);
  // While testing mode is on, the form is on a break (Nicholas, 24 November 2026): the page shows the
  // break notice (actions/public.mjs) and a submission that somehow still arrives is refused with the
  // break's own error, so the writer sees that same notice. Nothing is recorded — a real SPILL sent
  // during testing used to be filed as a test SPILL and deleted when testing was switched off.
  if (testing) throw new SpillError("intake.break", "on a break");
  // A campus still being set up takes no SPILLs (lib/setup.mjs).
  if (!(await instanceOpen(db))) throw new SpillError("intake.notopen", "this SPILL service is not open yet");
  if (!c.intakeEnabledEnv || (await getSetting(db, "intake.enabled", false)) !== true) throw new SpillError("intake.closed", "intake closed");
  if ((await getSetting(db, "intake.break", false)) === true) throw new SpillError("intake.break", "on a break");
  const missing = missingFor("intake");
  if (missing.length) throw new SpillError("config.missing", `intake not configured: ${missing.join(", ")}`, { status: 503 });
  if (body.attachments || body.files) throw new SpillError("request.invalid", "attachments are not accepted");
  const minLength = Number(await getSetting(db, "intake.min_length", 20));
  const maxLength = Number(await getSetting(db, "intake.max_length", 5000));
  const clean = validateIntake({ email: body.email, message: body.message }, { minLength, maxLength });
  await verifyCaptcha(body.captchaToken, ip);
  await passedCheck();
  const nonce = /^[A-Za-z0-9_-]{16,64}$/.test(String(body.nonce || "")) ? String(body.nonce) : null;
  const r = await tx((t) => recordIntake(t, { address: clean.address, message: clean.message, nonce, isTest: false }));
  return { receipt: { reference: r.spillId } };
}

/* Why a SPILL was refused, when the reason is ours: configuration missing, the CAPTCHA service unreachable or refusing
 * SPILL's key (lib/captcha.mjs answers those 503), or anything unexpected. Null for the SPILLer's own (too short, the
 * check not done, the form closed). */
function ourFault(e) {
  if (!(e instanceof SpillError)) return "server";
  if (e.code === "config.missing") return "config";
  if (e.code === "captcha.failed" && e.status >= 500) return "captcha";
  return null;
}

export const recipientActions = {
  /* Validate → CAPTCHA (server-side) → one transaction that records the case, the encrypted
   * identity mapping and the queued confirmation → only then "received". A refusal whose reason is ours, not
   * the SPILLer's, is counted for the alerts (lib/domain/alerts.mjs): never what they wrote or who they are. */
  "intake.submit": {
    auth: "public", tx: false, captcha: true, rate: ["intake.ip", "intake.ip.day", "intake.global"],
    async run(args) {
      try { return await submitSpill(args); }
      catch (e) {
        const reason = ourFault(e);
        if (reason) { try { await noteIntakeFailure(args.db, reason); } catch { /* counting must never change the answer */ } }
        throw e;
      }
    },
  },

  "recipient.exchange": {
    auth: "public", rate: ["recipient.exchange.ip"],
    async run({ body, db, setCookie }) {
      const s = await recipient.exchange(db, String(body.token || ""));
      setCookie(cookie(RECIPIENT_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* Renew from an expired link: always the same answer, whatever happened. */
  "recipient.renew": {
    auth: "public", rate: ["recipient.exchange.ip"],
    async run({ body, db }) {
      await recipient.renewFromExpired(db, String(body.token || ""));
      return {};
    },
  },

  "recipient.lost": {
    auth: "public", tx: false, rate: ["recipient.lost.ip"],
    async run({ body, db, ip, defer }) {
      await verifyCaptcha(body.captchaToken, ip);
      // After the answer (security audit run 1): an address with a delivered SPILL costs a new link, its email and a case
      // event, and the time that took told it from one with none, though the answer is the same for both.
      const email = String(body.email || "");
      await defer("lost link", () => tx((t) => recipient.renewByAddress(t, email)));
      return {};
    },
  },

  "recipient.view": {
    auth: "recipient", rate: ["recipient.read.ip"],
    async run({ db, recipient: session }) {
      return { view: await recipient.view(db, session) };
    },
  },

  "recipient.close": {
    auth: "public", rate: ["session.close.ip"],
    async run({ db, req, setCookie }) {
      await endRecipientSession(db, readCookie(req, RECIPIENT_COOKIE));
      setCookie(clearCookie(RECIPIENT_COOKIE));
      return {};
    },
  },
};
