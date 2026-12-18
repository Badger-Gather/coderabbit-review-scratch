/* Signed instructions, the console's side (multi-campus Phase 5). The field
 * order per kind is the contract the instances verify against — it matches
 * netlify/lib/domain/central-disable.mjs (Phase 2, W7) for the disable and
 * netlify/lib/domain/central-channel.mjs for the kinds Phase 5 adds. A
 * payload is built in exactly its kind's order and signed as the JSON of that
 * ordered object; nothing else about the envelope is trusted by either side. */

import crypto from "node:crypto";
import { signEd25519 } from "./crypto.mjs";

export const KIND_FIELDS = {
  "spill-central-disable": ["v", "kind", "id", "campus", "email", "reason", "admin", "issuedAt", "expiresAt"],
  "spill-central-reinstate": ["v", "kind", "id", "campus", "email", "admin", "issuedAt", "expiresAt"],
  "spill-central-status": ["v", "kind", "id", "campus", "admin", "issuedAt"],
  "spill-central-distribution": ["v", "kind", "id", "campus", "admin", "issuedAt", "pkgSha", "pkg"],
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
