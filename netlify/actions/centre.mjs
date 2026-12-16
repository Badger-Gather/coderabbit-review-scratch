/* centre.mjs — THE CENTRE CONSOLE'S DOOR INTO THE INSTANCE (Connect
 * multi-organisation Phase 5).
 *
 * Three actions, and only these: centreStatus, centreDisable,
 * centreReinstate. They are the instance side of the centre console's
 * signed channel (netlify/lib/centre-service.mjs holds the verification;
 * centre/README.md in this repo holds the console's side of the story).
 *
 * "Server only" in the signed doors' sense (netlify/actions/spill.mjs):
 * tier `public` with its own lock — here, the centre's Ed25519 signature,
 * verified against the centre public key this instance's own config pins
 * (centre.publicKey). When the config pins nothing, the channel is closed
 * and all three actions answer EXACTLY like an unknown action — the
 * Phase 2 parity rule: same words, same status, so the door does not
 * announce itself. The signed payload names the authorising platform
 * admin; there is no in-instance platform-admin account, and the channel
 * carries no account-level power and no member content. */

import { applyCentreStatus, applyCentreDisable, applyCentreReinstate, centrePinnedKey } from "../lib/centre-service.mjs";
import { UNKNOWN } from "./spill.mjs";

export const centreRoutes = {
  centreStatus: {
    tier: "public",
    async run({ body }) {
      if (!centrePinnedKey()) return UNKNOWN();
      return applyCentreStatus(body);
    },
  },
  centreDisable: {
    tier: "public",
    async run({ body }) {
      if (!centrePinnedKey()) return UNKNOWN();
      return applyCentreDisable(body);
    },
  },
  centreReinstate: {
    tier: "public",
    async run({ body }) {
      if (!centrePinnedKey()) return UNKNOWN();
      return applyCentreReinstate(body);
    },
  },
};
