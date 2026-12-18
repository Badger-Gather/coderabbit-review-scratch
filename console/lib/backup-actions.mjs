/* Backup actions (multi-campus Phase 5, W6). */

import { recordBackup, verifyBackup, recordDrill, listBackups } from "./backups.mjs";
import { getInstance } from "./registry.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const need = (v, code, message) => { if (v == null || v === "") throw fail(code, message); return v; };
const inst = async (db, body) => getInstance(db, need(body.instanceId, "console.instance_required", txt("validation.instanceRequired")));

export const BACKUP_ACTIONS = {
  "console.backups.list": {
    auth: "ready",
    run: async ({ db }) => listBackups(db),
  },
  "console.backups.record": {
    auth: "ready",
    run: async ({ db, body, admin }) => recordBackup(db, {
      instance: await inst(db, body), location: need(body.location, "console.backup_location", txt("validation.backupLocationRequired")),
      sizeBytes: body.sizeBytes ?? null, sha: body.sha || "", actor: admin.name,
    }),
  },
  "console.backups.verify": {
    auth: "ready",
    run: async ({ db, body, admin }) => verifyBackup(db, { backupId: need(body.backupId, "console.backup_required", txt("validation.backupRequired")), actor: admin.name }),
  },
  "console.backups.drill": {
    auth: "ready",
    run: async ({ db, body, admin }) => {
      if (typeof body.ok !== "boolean") throw fail("console.drill_outcome", txt("validation.drillOutcomeRequired"));
      return recordDrill(db, { instance: await inst(db, body), ok: body.ok, detail: body.detail || "", actor: admin.name });
    },
  },
};
