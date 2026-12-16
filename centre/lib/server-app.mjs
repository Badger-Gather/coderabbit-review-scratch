/* The composed centre console (Connect multi-organisation Phase 5). Every
 * module's actions are registered here, so this file plus app.mjs's core
 * table is the whole list of what the console can be asked to do. Both
 * wrappers (the local server and the Netlify function) build the app
 * through this one function. `fetchImpl` is the seam the end-to-end
 * exercise uses to route sends to an in-process instance; production
 * leaves it unset and the client uses fetch. */

import { createCentreApp } from "./app.mjs";
import { REGISTRY_ACTIONS } from "./registry-actions.mjs";
import { CENTRE_ACTIONS } from "./centre-actions.mjs";
import { PASSKEY_ACTIONS } from "./passkey-actions.mjs";

export function buildCentreApp(db, { fetchImpl } = {}) {
  return createCentreApp({ db, fetchImpl, extraActions: { ...REGISTRY_ACTIONS, ...CENTRE_ACTIONS, ...PASSKEY_ACTIONS } });
}
