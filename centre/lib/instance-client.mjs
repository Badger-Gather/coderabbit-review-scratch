/* Talking to an instance (Connect multi-organisation Phase 5). The console
 * reaches an instance the only way anything does: a POST to its /api with a
 * signed instruction ({ action, payload, signature }). There is no console
 * back door, no shared secret, and no direct database contact — an instance
 * that will not verify the signature answers a refusal, and the refusal is
 * what the console records. Every send is recorded in centre_deliveries and
 * in the audit, under the sending admin's name, with the payload's hash
 * (never a private key, never member content — status answers carry counts
 * and check results only).
 *
 * The signature is the CENTRE's: the console signs with its own server-side
 * key (centre-key.mjs), and only from inside a request that has just passed
 * the authorising admin's passkey step-up — the gated actions verify before
 * they call here (passkeys.mjs). The payload still names the authorising
 * admin, and the instance's own record of the instruction names them too.
 * Refusals are normalised here, once: the channel kinds answer
 * { ok: false, refused }, and callers downstream only ever see `refused`. */

import { buildPayload, signPayload, payloadSha, newInstructionId } from "./signing.mjs";
import { centrePrivateJwk } from "./centre-key.mjs";
import { recordHealth, recordDelivery } from "./registry.mjs";
import { audit } from "./audit.mjs";
import { CentreError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new CentreError(code, message, status);

export async function postInstruction(instance, action, payload, signature, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  if (!instance.baseUrl) throw fail("centre.instance_unreachable", txt("detail.noBaseUrl", { program: instance.programName }));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${instance.baseUrl.replace(/\/$/, "")}/api`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-connect-request": "1" },
      body: JSON.stringify({ action, payload, signature }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") throw fail("centre.instance_bad_reply", txt("detail.badReply", { program: instance.programName }));
    if (data.ok === false && !data.refused && typeof data.code === "string") data.refused = data.code;
    return data;
  } catch (e) {
    if (e instanceof CentreError) throw e;
    throw fail("centre.instance_unreachable", txt(e.name === "AbortError" ? "detail.unreachableTimeout" : "detail.unreachableFailed", { program: instance.programName }), 502);
  } finally { clearTimeout(timer); }
}

/* Sign and send one instruction, record the delivery, and return the
 * instance's answer. Refusals (data.ok false with `refused`) are answers,
 * returned for the caller to show; transport failures throw after being
 * recorded. */
export async function sendInstruction(db, instance, { kind, action, fields, admin, fetchImpl } = {}) {
  const payload = buildPayload(kind, { v: 1, kind, id: newInstructionId(), instance: instance.id, admin: admin.name, ...fields });
  const signature = signPayload(centrePrivateJwk(), payload);
  const sha = payloadSha(payload);
  let data;
  try {
    data = await postInstruction(instance, action, payload, signature, { fetchImpl });
  } catch (e) {
    await recordDelivery(db, { id: payload.id, instanceId: instance.id, kind, adminName: admin.name, payloadSha: sha, result: { error: e.code || "unreachable" } });
    await audit(db, { adminName: admin.name, action: "centre.instruction_failed", target: instance.id, details: { kind, instruction: payload.id, error: e.code || "unreachable" } });
    throw e;
  }
  await recordDelivery(db, { id: payload.id, instanceId: instance.id, kind, adminName: admin.name, payloadSha: sha, result: data });
  await audit(db, {
    adminName: admin.name,
    action: data.ok ? "centre.instruction_sent" : "centre.instruction_refused",
    target: instance.id,
    details: { kind, instruction: payload.id, refused: data.refused || null, payloadSha: sha },
  });
  return { payload, data };
}

/* The status read: asks the instance for its build and migration state, its
 * own checks and its aggregate counts, and files the answer as the
 * registry's health for it. A refusal or a silent instance files as not
 * healthy, with the reason — the registry shows what is true. */
export async function readStatus(db, instance, { admin, fetchImpl } = {}) {
  try {
    const { data } = await sendInstruction(db, instance, {
      kind: "connect-central-status", action: "centreStatus",
      fields: { issuedAt: new Date().toISOString() }, admin, fetchImpl,
    });
    if (!data.ok) {
      await recordHealth(db, instance.id, { ok: false, detail: txt("detail.statusRefused", { code: data.refused || "unknown" }) });
      return { health: { ok: false, detail: txt("detail.statusRefusedShort", { code: data.refused || "unknown" }) }, data };
    }
    const checks = Array.isArray(data.checks) ? data.checks : [];
    const ok = checks.every((c) => c.ok);
    await recordHealth(db, instance.id, { ok, checks, counts: data.counts || {}, detail: ok ? "" : txt("detail.checksFailing") });
    return { health: { ok, checks, counts: data.counts || {} }, data };
  } catch (e) {
    await recordHealth(db, instance.id, { ok: false, detail: txt("detail.notAnswering", { code: e.code || "unreachable" }) });
    throw e;
  }
}
