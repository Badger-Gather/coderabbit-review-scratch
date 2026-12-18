/* Talking to an instance (multi-campus Phase 5, W2). The console reaches an
 * instance the only way anything does: a POST to its /api with a signed
 * instruction. There is no console back door, no shared secret, and no direct
 * database contact — an instance that will not verify the signature answers a
 * refusal, and the refusal is what the console records. Every send is
 * recorded in console_deliveries and in the audit, under the sending admin's
 * name, with the payload's hash (never a private key, never case content —
 * status answers carry counts and check results only).
 *
 * The signature is the CENTRE's (21 November 2026): the console signs with
 * its own server-side key (centre-key.mjs), and only from inside a request
 * that has just passed the authorising admin's passkey step-up — the gated
 * actions verify before they call here (passkeys.mjs). The payload still
 * names the authorising admin, and the instance's audit records who
 * authorised the act. Before that ruling each admin signed with their own
 * key, presented per send; no admin holds a key any more.
 *
 * The instance's door is its ordinary action API, so the request carries the
 * header that API requires of every caller (x-spill-request) and no Origin —
 * a server-to-server call is not a browser's cross-site post, and the door
 * tells the two apart itself. Refusals arrive in two dialects and are
 * normalised here, once: the channel kinds answer { ok: false, refused },
 * while the Phase 2 disable door throws, and its error code (central.*) is
 * the refusal. Callers downstream only ever see `refused`.
 *
 * A local instance answers at its loopback base URL while its own server
 * runs; a deployed instance at its domain. An instance that does not answer
 * is recorded as not answering — never as healthy (spec, W2). */

import { buildPayload, signPayload, payloadSha, newInstructionId } from "./signing.mjs";
import { centrePrivateJwk } from "./centre-key.mjs";
import { recordHealth, recordDelivery } from "./registry.mjs";
import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);

export async function postInstruction(instance, action, payload, signature, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  if (!instance.baseUrl) throw fail("console.instance_unreachable", txt("detail.noBaseUrl", { program: instance.programName }));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${instance.baseUrl.replace(/\/$/, "")}/api`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-spill-request": "1" },
      body: JSON.stringify({ action, payload, signature }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") throw fail("console.instance_bad_reply", txt("detail.badReply", { program: instance.programName }));
    if (data.ok === false && !data.refused && typeof data.code === "string") data.refused = data.code;
    return data;
  } catch (e) {
    if (e instanceof ConsoleError) throw e;
    throw fail("console.instance_unreachable", txt(e.name === "AbortError" ? "detail.unreachableTimeout" : "detail.unreachableFailed", { program: instance.programName }), 502);
  } finally { clearTimeout(timer); }
}

/* Sign and send one instruction, record the delivery, and return the
 * instance's answer. Refusals (data.ok false with `refused`) are answers,
 * returned for the caller to show; transport failures throw after being
 * recorded as the health fact they are when `healthOnFailure` is set. */
export async function sendInstruction(db, instance, { kind, action, fields, admin, fetchImpl } = {}) {
  const payload = buildPayload(kind, { v: 1, kind, id: newInstructionId(), campus: instance.id, admin: admin.name, ...fields });
  const signature = signPayload(centrePrivateJwk(), payload);
  const sha = payloadSha(payload);
  let data;
  try {
    data = await postInstruction(instance, action, payload, signature, { fetchImpl });
  } catch (e) {
    await recordDelivery(db, { id: payload.id, instanceId: instance.id, kind, adminName: admin.name, payloadSha: sha, result: { error: e.code || "unreachable" } });
    await audit(db, { adminName: admin.name, action: "console.instruction_failed", target: instance.id, details: { kind, instruction: payload.id, error: e.code || "unreachable" } });
    throw e;
  }
  await recordDelivery(db, { id: payload.id, instanceId: instance.id, kind, adminName: admin.name, payloadSha: sha, result: data });
  await audit(db, {
    adminName: admin.name,
    action: data.ok ? "console.instruction_sent" : "console.instruction_refused",
    target: instance.id,
    details: { kind, instruction: payload.id, refused: data.refused || null, payloadSha: sha },
  });
  return { payload, data };
}

/* The status read (W2): asks the instance for its schema state, its own
 * setup checks and its counts, and files the answer as the registry's health
 * for it. A refusal or a silent instance files as not healthy, with the
 * reason — the registry shows what is true, not what is hoped. */
export async function readStatus(db, instance, { admin, fetchImpl } = {}) {
  try {
    const { data } = await sendInstruction(db, instance, {
      kind: "spill-central-status", action: "central.status",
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
