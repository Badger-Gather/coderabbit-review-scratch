/* Onboarding pack actions (multi-campus Phase 5, W7). A campus's pack opens
 * against the current version; checking an item records who checked it and
 * when, and nothing else — no reason is asked, per the standing rule. The
 * registry record carries the pack version from the first open on. */

import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { getInstance } from "./registry.mjs";
import { packItems, CURRENT_PACK_VERSION } from "./pack.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);

async function packState(db, instanceId, version) {
  const r = await db.query(
    `SELECT item_id, done, by_name, at FROM console_onboarding WHERE instance_id = $1 AND pack_version = $2`,
    [instanceId, version]);
  const byId = new Map(r.rows.map((row) => [row.item_id, row]));
  return packItems(version).map((item) => {
    const row = byId.get(item.id);
    /* The step's wording is a console text line (packitem.<id>), whose
     * default is the label pack.mjs carries — an admin's edit wins. */
    return { ...item, label: txt(`packitem.${item.id}`), done: !!row?.done, by: row?.by_name || null, at: row?.at || null };
  });
}

export const PACK_ACTIONS = {
  "console.pack.get": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const version = instance.packVersion || CURRENT_PACK_VERSION;
      if (!instance.packVersion) {
        await db.query(`UPDATE console_instances SET pack_version = $2, updated_at = NOW() WHERE id = $1`, [instance.id, version]);
      }
      const items = await packState(db, instance.id, version);
      await audit(db, { adminName: admin.name, action: "console.instance_viewed", target: instance.id, details: { view: "pack", version } });
      return { version, items, complete: items.every((i) => i.done) };
    },
  },
  "console.pack.check": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const version = instance.packVersion || CURRENT_PACK_VERSION;
      const itemId = String(body.itemId || "");
      if (!packItems(version).some((i) => i.id === itemId)) throw fail("console.pack_item_unknown", txt("packsrv.itemUnknown"));
      const done = !!body.done;
      await db.query(
        `INSERT INTO console_onboarding (instance_id, pack_version, item_id, done, by_name, at) VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (instance_id, pack_version, item_id) DO UPDATE SET done = EXCLUDED.done, by_name = EXCLUDED.by_name, at = NOW()`,
        [instance.id, version, itemId, done, done ? admin.name : null]);
      await audit(db, { adminName: admin.name, action: done ? "console.pack_checked" : "console.pack_unchecked", target: instance.id, details: { item: itemId, version } });
      const items = await packState(db, instance.id, version);
      return { version, items, complete: items.every((i) => i.done) };
    },
  },
};
