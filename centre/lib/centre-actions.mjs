/* Instance disable and reinstate (Connect multi-organisation Phase 5).
 * The centre can disable a whole instance at once only for safety or abuse —
 * the console offers those two reasons and no other, and the instance
 * enforces the same pair. This is an instance-level act: it names no
 * account and carries no member content. Issuing signs the instruction and
 * sends it to the one instance; the instance's answer (applied, or a named
 * refusal) is the result shown, and refusals stay visible here rather than
 * disappearing. Reinstatement is likewise a centre act, signed the same
 * way; there is no instance-side lift — the instance refuses those itself.
 *
 * A closed instance (its config pins no centre key) is refused before
 * anything is signed (registry.mjs, assertActionable). Both acts are
 * verified by the issuing admin's passkey (passkeys.mjs): the request
 * carries a fresh assertion bound to the act and its parameters, the
 * console signs with the centre's key, and no admin presents a key of
 * their own — there are none. The validations above the verification (the
 * reason pair, the pin gate) run first, so a request that fails them never
 * reaches the ceremony. */

import { audit } from "./audit.mjs";
import { CentreError } from "./auth.mjs";
import { getInstance, assertActionable } from "./registry.mjs";
import { sendInstruction } from "./instance-client.mjs";
import { requireVerification } from "./passkeys.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new CentreError(code, message, status);
const LIFETIME_HOURS = 48;

async function recordDisable(db, row) {
  await db.query(
    `INSERT INTO centre_disables (instruction_id, instance_id, reason, admin_name, expires_at, outcome, refusal)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (instruction_id) DO NOTHING`,
    [row.instructionId, row.instanceId, row.reason, row.adminName, row.expiresAt, row.outcome, row.refusal || null]);
}

export const CENTRE_ACTIONS = {
  "centre.disable.list": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const r = await db.query(
        `SELECT * FROM centre_disables WHERE instance_id = $1 ORDER BY issued_at DESC LIMIT 100`, [instance.id]);
      await audit(db, { adminName: admin.name, action: "centre.instance_viewed", target: instance.id, details: { view: "disables" } });
      return { disables: r.rows };
    },
  },

  "centre.disable.issue": {
    auth: "ready",
    run: async ({ db, admin, body, headers, fetchImpl }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      const reason = String(body.reason || "");
      if (reason !== "safety" && reason !== "abuse") {
        throw fail("centre.disable_reason", txt("centre.reasonOnly"));
      }
      await requireVerification(db, admin, "centre.disable.issue", body, headers);
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + LIFETIME_HOURS * 3600 * 1000);
      const { payload, data } = await sendInstruction(db, instance, {
        kind: "connect-central-disable", action: "centreDisable",
        fields: { reason, issuedAt: issuedAt.toISOString(), expiresAt: expiresAt.toISOString() },
        admin, fetchImpl,
      });
      const outcome = data.ok ? "applied" : "refused";
      await recordDisable(db, {
        instructionId: payload.id, instanceId: instance.id, reason,
        adminName: admin.name, expiresAt: expiresAt.toISOString(),
        outcome, refusal: data.ok ? null : data.refused || "unknown",
      });
      await audit(db, {
        adminName: admin.name, action: data.ok ? "centre.disable_issued" : "centre.disable_refused",
        target: instance.id, details: { reason, instruction: payload.id, refused: data.refused || null },
      });
      return { outcome, refusal: data.refused || null, data };
    },
  },

  "centre.disable.reinstate": {
    auth: "ready",
    run: async ({ db, admin, body, headers, fetchImpl }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      const row = (await db.query(
        `SELECT * FROM centre_disables WHERE instance_id = $1 AND outcome = 'applied' ORDER BY issued_at DESC LIMIT 1`,
        [instance.id])).rows[0];
      if (!row) throw fail("centre.disable_unknown", txt("centre.disableUnknown"), 404);
      /* The disable is chosen FIRST, and the verification binds its
       * instruction id (fix round): the assertion the admin made names
       * this disable, so a proof minted against an earlier disable cannot
       * be spent lifting a later one. */
      await requireVerification(db, admin, "centre.disable.reinstate", { ...body, disableInstructionId: row.instruction_id }, headers);
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + LIFETIME_HOURS * 3600 * 1000);
      const { payload, data } = await sendInstruction(db, instance, {
        kind: "connect-central-reinstate", action: "centreReinstate",
        /* The payload names the disable it lifts (fix round 2): the same
         * instruction id the verification bound, carried on the wire, so
         * the instance can refuse a reinstate aimed at any other disable
         * than the one standing. */
        fields: { disable: row.instruction_id, issuedAt: issuedAt.toISOString(), expiresAt: expiresAt.toISOString() },
        admin, fetchImpl,
      });
      await db.query(
        `UPDATE centre_disables SET outcome = $2, refusal = $3, reinstated_by = $4, reinstated_at = NOW(), reinstate_instruction = $5 WHERE instruction_id = $1`,
        [row.instruction_id, data.ok ? "reinstated" : "reinstate_refused", data.ok ? null : data.refused || "unknown", admin.name, payload.id]);
      await audit(db, {
        adminName: admin.name, action: data.ok ? "centre.disable_reinstated" : "centre.reinstate_refused",
        target: instance.id, details: { instruction: payload.id, disable: row.instruction_id, refused: data.refused || null },
      });
      return { outcome: data.ok ? "reinstated" : "reinstate_refused", refusal: data.refused || null, data };
    },
  },
};
