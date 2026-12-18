/* Disable issuance (multi-campus Phase 5, W4; control decision 1). The
 * centre can disable an account at once only for safety or abuse — the form
 * offers those two reasons and no other, and the instance enforces the same
 * pair. Issuing signs the Phase 2 payload and sends it to the one
 * instance; the instance's answer (applied, already in force, or a named
 * refusal) is the result shown, and refusals stay visible here rather than
 * disappearing. Reinstatement is likewise a console act, signed the same
 * way; there is no campus-side lift to reinstate over — the instance
 * refuses those itself.
 *
 * UW–Madison is refused before anything is signed (registry rule, W9).
 *
 * Since 21 November 2026 both acts are verified by the issuing admin's
 * passkey (passkeys.mjs): the request carries a fresh assertion bound to
 * the act and its parameters, the console signs with the centre's key, and
 * no admin presents a key of their own — there are none any more. The
 * validations above the verification (the reason pair, UW's gate, the
 * record's state) still run first, so a request that fails them never
 * reaches the ceremony. */

import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { getInstance, assertActionable } from "./registry.mjs";
import { sendInstruction } from "./instance-client.mjs";
import { requireVerification } from "./passkeys.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const LIFETIME_HOURS = 48;

async function recordDisable(db, row) {
  await db.query(
    `INSERT INTO console_disables (instruction_id, instance_id, email, reason, admin_name, expires_at, outcome, refusal)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (instruction_id) DO NOTHING`,
    [row.instructionId, row.instanceId, row.email, row.reason, row.adminName, row.expiresAt, row.outcome, row.refusal || null]);
}

export const DISABLE_ACTIONS = {
  "console.disable.list": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const r = await db.query(
        `SELECT * FROM console_disables WHERE instance_id = $1 ORDER BY issued_at DESC LIMIT 100`, [instance.id]);
      await audit(db, { adminName: admin.name, action: "console.instance_viewed", target: instance.id, details: { view: "disables" } });
      return { disables: r.rows };
    },
  },

  "console.disable.issue": {
    auth: "ready",
    run: async ({ db, admin, body, headers }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      const email = String(body.email || "").trim().toLowerCase();
      const reason = String(body.reason || "");
      if (!email || !email.includes("@")) throw fail("console.disable_email", txt("disablesrv.emailRequired"));
      if (reason !== "safety" && reason !== "abuse") {
        throw fail("console.disable_reason", txt("disablesrv.reasonOnly"));
      }
      await requireVerification(db, admin, "console.disable.issue", body, headers);
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + LIFETIME_HOURS * 3600 * 1000);
      const { payload, data } = await sendInstruction(db, instance, {
        kind: "spill-central-disable", action: "central.disable",
        fields: { email, reason, issuedAt: issuedAt.toISOString(), expiresAt: expiresAt.toISOString() },
        admin,
      });
      const outcome = data.ok ? "applied" : "refused";
      await recordDisable(db, {
        instructionId: payload.id, instanceId: instance.id, email, reason,
        adminName: admin.name, expiresAt: expiresAt.toISOString(),
        outcome, refusal: data.ok ? null : data.refused || "unknown",
      });
      await audit(db, {
        adminName: admin.name, action: data.ok ? "console.disable_issued" : "console.disable_refused",
        target: instance.id, details: { email, reason, instruction: payload.id, refused: data.refused || null },
      });
      return { outcome, refusal: data.refused || null, data };
    },
  },

  "console.disable.reinstate": {
    auth: "ready",
    run: async ({ db, admin, body, headers }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      const row = (await db.query(
        `SELECT * FROM console_disables WHERE instruction_id = $1 AND instance_id = $2`,
        [String(body.instructionId || ""), instance.id])).rows[0];
      if (!row) throw fail("console.disable_unknown", txt("disablesrv.unknown"), 404);
      if (row.outcome === "reinstated") throw fail("console.disable_already_reinstated", txt("disablesrv.alreadyReinstated"));
      await requireVerification(db, admin, "console.disable.reinstate", body, headers);
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + LIFETIME_HOURS * 3600 * 1000);
      const { payload, data } = await sendInstruction(db, instance, {
        kind: "spill-central-reinstate", action: "central.reinstate",
        fields: { email: row.email, issuedAt: issuedAt.toISOString(), expiresAt: expiresAt.toISOString() },
        admin,
      });
      await db.query(
        `UPDATE console_disables SET outcome = $2, refusal = $3, reinstated_by = $4, reinstated_at = NOW(), reinstate_instruction = $5 WHERE instruction_id = $1`,
        [row.instruction_id, data.ok ? "reinstated" : "reinstate_refused", data.ok ? null : data.refused || "unknown", admin.name, payload.id]);
      await audit(db, {
        adminName: admin.name, action: data.ok ? "console.disable_reinstated" : "console.reinstate_refused",
        target: instance.id, details: { email: row.email, instruction: payload.id, disable: row.instruction_id, refused: data.refused || null },
      });
      return { outcome: data.ok ? "reinstated" : "reinstate_refused", refusal: data.refused || null, data };
    },
  },
};
