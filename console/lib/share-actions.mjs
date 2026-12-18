/* Share-approval actions (multi-campus Phase 5, W3). Registered into the
 * console app beside the core table. Importing a proposal is the operator
 * recording what a campus submitted; deciding and retiring act under the
 * signed-in admin's name and distribute over the channel. Since
 * 21 November 2026 an approval and a retirement are verified by the
 * admin's passkey before anything is decided or sent (passkeys.mjs) — the
 * distribution is signed with the centre's key. A decline distributes
 * nothing and needs no verification, as it needed no key before. */

import { importShareRequest, listShareRequests, decideShareRequest, retireShareRequest } from "./shares.mjs";
import { requireVerification } from "./passkeys.mjs";
import { getInstance, listInstances } from "./registry.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const need = (v, code, message) => { if (v == null || v === "") throw fail(code, message); return v; };

async function targets(db) {
  const { instances } = await listInstances(db);
  return instances;
}

export const SHARE_ACTIONS = {
  "console.shares.list": {
    auth: "ready",
    run: async ({ db }) => listShareRequests(db),
  },
  "console.shares.import": {
    auth: "ready",
    run: async ({ db, body, admin }) => {
      const instance = await getInstance(db, need(body.instanceId, "console.instance_required", txt("validation.instanceRequiredShare")));
      need(body.pkg, "console.package_required", txt("validation.packageRequired"));
      return { request: await importShareRequest(db, { instance, pkgText: body.pkg, actor: admin.name }) };
    },
  },
  "console.shares.decide": {
    auth: "ready",
    run: async ({ db, body, admin, headers }) => {
      const id = need(body.requestId, "console.share_required", txt("validation.shareRequired"));
      if (typeof body.approve !== "boolean") throw fail("console.decision_required", txt("validation.decisionRequired"));
      if (body.approve) await requireVerification(db, admin, "console.shares.decide", body, headers);
      return decideShareRequest(db, {
        id, approve: body.approve, note: body.note || "", admin,
        instances: await targets(db),
      });
    },
  },
  "console.shares.retire": {
    auth: "ready",
    run: async ({ db, body, admin, headers }) => {
      const id = need(body.requestId, "console.share_required", txt("validation.shareRequired"));
      await requireVerification(db, admin, "console.shares.retire", body, headers);
      return retireShareRequest(db, { id, admin, instances: await targets(db) });
    },
  },
};
