/* Release actions (multi-campus Phase 5, W5). Checking a release reads the
 * instance's status over the signed channel, so it is one of the acts
 * verified by the admin's passkey (21 November 2026); cutting, offering
 * and holds are the console's own records and need only the session. */

import { createRelease, listReleases, offerRelease, setHold, checkInstanceRelease } from "./releases.mjs";
import { getInstance } from "./registry.mjs";
import { requireVerification } from "./passkeys.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const need = (v, code, message) => { if (v == null || v === "") throw fail(code, message); return v; };
const inst = async (db, body) => getInstance(db, need(body.instanceId, "console.instance_required", txt("validation.instanceRequired")));

export const RELEASE_ACTIONS = {
  "console.releases.list": {
    auth: "ready",
    run: async ({ db }) => listReleases(db),
  },
  "console.releases.create": {
    auth: "ready",
    run: async ({ db, body, admin }) => createRelease(db, { tag: need(body.tag, "console.release_tag", txt("validation.releaseTagRequired")), notes: body.notes || "", actor: admin.name }),
  },
  "console.releases.offer": {
    auth: "ready",
    run: async ({ db, body, admin }) => offerRelease(db, { instance: await inst(db, body), tag: need(body.tag, "console.release_tag", txt("validation.releaseTagRequired")), actor: admin.name }),
  },
  "console.releases.hold": {
    auth: "ready",
    run: async ({ db, body, admin }) => {
      if (typeof body.held !== "boolean") throw fail("console.hold_required", txt("validation.holdRequired"));
      return setHold(db, { instance: await inst(db, body), held: body.held, reason: body.reason || "", actor: admin.name });
    },
  },
  "console.releases.check": {
    auth: "ready",
    run: async ({ db, body, admin, headers }) => {
      const instance = await inst(db, body);
      await requireVerification(db, admin, "console.releases.check", body, headers);
      return checkInstanceRelease(db, { instance, admin });
    },
  },
};
