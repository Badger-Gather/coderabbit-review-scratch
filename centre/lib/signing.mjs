/* Signed instructions, the centre's side (Connect multi-organisation
 * Phase 5). The field order per kind is the contract the instances verify
 * against — it matches netlify/lib/centre-service.mjs exactly. A payload is
 * built in exactly its kind's order and signed as the JSON of that ordered
 * object; nothing else about the envelope is trusted by either side. The
 * kinds carry status, instance disable, and reinstate only — no
 * account-level power, and no member content. */

import crypto from "node:crypto";
import { signEd25519 } from "./crypto.mjs";

export const KIND_FIELDS = {
  "connect-central-status": ["v", "kind", "id", "instance", "admin", "issuedAt"],
  "connect-central-disable": ["v", "kind", "id", "instance", "reason", "admin", "issuedAt", "expiresAt"],
  "connect-central-reinstate": ["v", "kind", "id", "instance", "disable", "admin", "issuedAt", "expiresAt"],
};

export function buildPayload(kind, fields) {
  const order = KIND_FIELDS[kind];
  if (!order) throw new Error(`unknown instruction kind ${kind}`);
  const payload = {};
  for (const f of order) {
    if (!(f in fields)) throw new Error(`instruction ${kind} is missing field ${f}`);
    payload[f] = fields[f];
  }
  return payload;
}

export function signPayload(privateJwk, payload) {
  return signEd25519(privateJwk, Buffer.from(JSON.stringify(payload), "utf8"));
}

export const payloadSha = (payload) => crypto.createHash("sha256").update(JSON.stringify(payload), "utf8").digest("hex");
export const newInstructionId = () => crypto.randomUUID();
