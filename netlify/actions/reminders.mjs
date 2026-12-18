/* Portal › Reminders and Portal › Held Mail (the owner, 11 October 2026).
 *
 * Reminders (lib/domain/reminders.mjs): who needs a reminder email and of which type, and sending them, one person,
 * a whole type or a whole process (application, onboarding, SPILL responses) at once. Applicants' need
 * applicants.manage, Student Supporters' membership.year, practice SPILLs' practice.send, SPILLs' case.dispatch; the
 * domain reads again who needs which reminder when it sends, and leaves out anyone reminded too recently. Sending can
 * be previewed and held.
 *
 * Held mail (lib/domain/held-mail.mjs): emails an action was asked to hold, looked at, released or discarded.
 * Operations sees all of it; Membership sees its own kinds; anyone sees what they held. */

import { SpillError } from "../lib/errors.mjs";
import * as reminders from "../lib/domain/reminders.mjs";
import * as held from "../lib/domain/held-mail.mjs";
import { refuseIfBackup } from "../lib/sessions.mjs";

const REMIND = reminders.REMIND_CAPS;
const ids = (v) => {
  const list = (Array.isArray(v) ? v : [v]).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 500);
  if (list.some((x) => !/^OM-[0-9A-Z]{6,20}$/.test(x))) throw new SpillError("request.invalid", "unknown email ID", { status: 400 });
  return list;
};
const targets = (v) => (Array.isArray(v) ? v.slice(0, 300).map((t) => ({ who: String((t && t.who) || ""), id: String((t && t.id) || "") }))
  .filter((t) => reminders.WHO.includes(t.who) && /^[0-9a-f-]{36}$/.test(t.id)) : null);

export const reminderActions = {
  "reminders.list": {
    auth: "staff", perm: REMIND, write: false,
    async run({ db, principal }) { return reminders.remindersView(db, principal); },
  },
  // The counts behind the Send Reminders button on Applicants, People and SPILLs.
  "reminders.summary": {
    auth: "staff", perm: REMIND, write: false,
    async run({ db, principal }) { return reminders.remindersSummary(db, principal); },
  },
  "reminders.send": {
    auth: "staff", perm: REMIND, previewMail: true, holdMail: true, bulkSend: true,
    async run({ db, principal, body, session }) {
      refuseIfBackup(session);
      const t = targets(body.targets);
      const types = Array.isArray(body.types) ? body.types.map(String) : null;
      const processes = Array.isArray(body.processes) ? body.processes.map(String) : null;
      return reminders.sendReminders(db, principal, { targets: t && t.length ? t : null, types, processes, again: body.again === true });
    },
  },
  /* Held mail's self-scope path (WF-15): anyone who can hold mail can reach what they held —
   * heldScope (domain/held-mail.mjs) narrows every one of these to the caller's scope, so the
   * actions open to any staff principal instead of only the three Membership/Operations caps
   * that used to gate them (and the #/held screen, and the morning email's link into it). */
  "held.list": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) { return held.heldList(db, principal); },
  },
  "held.view": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, body }) { return held.heldView(db, principal, ids(body.ids)); },
  },
  "held.release": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) { return held.release(db, principal, body.all === true ? { all: true } : { ids: ids(body.ids) }); },
  },
  "held.discard": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) { return held.discard(db, principal, body.all === true ? { all: true } : { ids: ids(body.ids) }); },
  },
};
