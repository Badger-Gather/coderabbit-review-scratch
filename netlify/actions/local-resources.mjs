/* Local resource actions (multi-campus Phase 2, W4): a standalone campus's own catalogue,
 * kept by its coordinators (resources.map, the topic map's permission). Every action
 * refuses as not set up when the catalogue is Connect's. A saved change refreshes the
 * catalogue at once through the same sync the worker runs, so what a coordinator saves
 * is what supporters are offered; a failed refresh is the worker's to retry and never
 * fails the save. */

import * as local from "../lib/domain/local-resources.mjs";
import { syncCatalog } from "../lib/domain/resources.mjs";

async function refreshed(db, out) { try { await syncCatalog(db); } catch { /* the worker retries */ } return out; }

export const localResourceActions = {
  "resources.local.list": {
    auth: "staff", perm: "resources.map", write: false,
    async run({ db }) { local.requireLocalResources(); return local.listLocal(db); },
  },
  "resources.local.create": {
    auth: "staff", perm: "resources.map",
    async run({ db, principal, body }) { local.requireLocalResources(); return refreshed(db, await local.createLocal(db, principal, body)); },
  },
  "resources.local.update": {
    auth: "staff", perm: "resources.map",
    async run({ db, principal, body }) { local.requireLocalResources(); return refreshed(db, await local.updateLocal(db, principal, body.id, body)); },
  },
  "resources.local.state": {
    auth: "staff", perm: "resources.map",
    async run({ db, principal, body }) { local.requireLocalResources(); return refreshed(db, await local.setState(db, principal, body.id, body.move)); },
  },
  "resources.local.hidden": {
    auth: "staff", perm: "resources.map",
    async run({ db, principal, body }) { local.requireLocalResources(); return refreshed(db, await local.setHidden(db, principal, body.id, body.hidden)); },
  },
  "resources.local.package": {
    auth: "staff", perm: "resources.map", write: false,
    async run({ db, body }) { local.requireLocalResources(); return local.packageFor(db, body.id); },
  },
};
