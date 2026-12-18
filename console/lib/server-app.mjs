/* The composed console (multi-campus Phase 5). Every workstream's actions are
 * registered here, so this file plus app.mjs's core table is the whole list of
 * what the console can be asked to do. Both wrappers (the local server and the
 * Netlify function) build the app through this one function. */

import { createConsoleApp } from "./app.mjs";
import { REGISTRY_ACTIONS } from "./registry-actions.mjs";
import { SHARE_ACTIONS } from "./share-actions.mjs";
import { DISABLE_ACTIONS } from "./disable-actions.mjs";
import { RELEASE_ACTIONS } from "./release-actions.mjs";
import { BACKUP_ACTIONS } from "./backup-actions.mjs";
import { PACK_ACTIONS } from "./pack-actions.mjs";
import { TEXT_ACTIONS } from "./text-actions.mjs";
import { PASSKEY_ACTIONS } from "./passkey-actions.mjs";

export function buildConsoleApp(db) {
  return createConsoleApp({ db, extraActions: { ...REGISTRY_ACTIONS, ...SHARE_ACTIONS, ...DISABLE_ACTIONS, ...RELEASE_ACTIONS, ...BACKUP_ACTIONS, ...PACK_ACTIONS, ...TEXT_ACTIONS, ...PASSKEY_ACTIONS } });
}
