/* First-run setup wizard actions (multi-campus Phase 3, W2; lib/setup.mjs).
 * Running the wizard is a leadership act: a master admin, or a person holding
 * roles.confirm or settings.program. The domain refuses whenever setup does
 * not apply to this instance or it is already open, so on Badger SPILL these
 * actions answer but can never change anything. */

import crypto from "node:crypto";
import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { getSetting } from "../lib/settings.mjs";
import { enqueue, sendingMode } from "../lib/mail/queue.mjs";
import * as setup from "../lib/setup.mjs";

const PERMS = ["roles.confirm", "settings.program"];

export const setupActions = {
  "setup.state": {
    auth: "staff", perm: PERMS, write: false,
    async run({ db }) { return setup.setupState(db); },
  },

  "setup.confirm": {
    auth: "staff", perm: PERMS,
    async run({ db, principal, body }) { return setup.confirmStep(db, principal, String(body.step || "")); },
  },

  "setup.open": {
    auth: "staff", perm: PERMS,
    async run({ db, principal }) { return setup.openInstance(db, principal); },
  },

  /* The mail step's route choice (Phase 3, W3): the campus's own transport,
   * or the centre's mail service named in the campus config. */
  "setup.mailroute": {
    auth: "staff", perm: PERMS,
    async run({ db, principal, body }) { return setup.setMailRoute(db, principal, String(body.route || "")); },
  },

  /* The mail step's test: one test email through the ordinary queue (the only
   * way mail ever leaves), to the signed-in admin's own address, or to the
   * first designated test recipient when the caller is a master account,
   * which holds no address. The outbound row is the step's evidence. The test
   * never changes the sending mode (audit fix F-05, 4 December 2026): if mail
   * is paused, the email waits in the queue until the campus switches mail on
   * in Settings. */
  "setup.testmail": {
    auth: "staff", perm: PERMS,
    async run({ db, principal }) {
      let recipient = null;
      if (!principal.master && principal.personId) recipient = { kind: "person", ref: principal.personId };
      if (!recipient) {
        const list = (await getSetting(db, "mail.test_recipients", [])) || [];
        if (list.length) recipient = { kind: "test", ref: list[0].key };
      }
      if (!recipient) {
        throw new SpillError("setup.no_test_recipient",
          "no address to send the test to: sign in as a campus admin, or name a test recipient in Operations › Settings › Mail first",
          { status: 409 });
      }
      await setup.requireTestMailSetup(db);
      const m = await enqueue(db, {
        kind: "setup_test", templateKey: "setup_test", dedupeKey: `setup_test:${crypto.randomUUID()}`,
        isTest: true, createdBy: principal.personId, recipient,
      });
      await audit(db, { actorId: principal.personId, action: "setup.testmail", targetType: "outbound", targetId: m.id, details: {} });
      return { messageId: m.id, mode: await sendingMode(db), state: await setup.setupState(db) };
    },
  },
};
