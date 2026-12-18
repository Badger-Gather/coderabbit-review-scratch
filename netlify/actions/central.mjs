/* The central channel's delivery doors (multi-campus Phase 2, W7; Phase 5,
 * W2–W4). The centre holds no session on a campus instance, so the doors are
 * public in the router's sense — each instruction's credential is its own
 * signature, verified in domain/central-disable.mjs (the disable) and
 * domain/central-channel.mjs (status, distribution, reinstate) against the
 * centre key pinned in the campus config. They are banned from the public site
 * surface like the other sign-in doors, and each is rate-limited on its own
 * bucket. Refusals are logged by the domain before they answer; the channel
 * kinds answer theirs as values, the disable throws its as errors — both
 * arrive as { ok: false, ... } at the door.
 *
 * The channel actions run outside the router's transaction (tx: false): the
 * channel spends an instruction id and applies its effect in one transaction
 * of its own, so a refusal can be logged through the pool and still answer. */

import { applyCentralDisable } from "../lib/domain/central-disable.mjs";
import { applyStatus, applyDistribution, applyReinstate } from "../lib/domain/central-channel.mjs";

export const centralActions = {
  "central.disable": {
    auth: "public", rate: ["central.disable.ip"],
    run: async ({ db, body }) => applyCentralDisable(db, { payload: body.payload, signature: body.signature }),
  },
  "central.status": {
    auth: "public", rate: ["central.status.ip"], tx: false,
    run: async ({ db, body }) => applyStatus(db, { payload: body.payload, signature: body.signature }),
  },
  "central.distribution": {
    auth: "public", rate: ["central.distribution.ip"], tx: false, upload: true,
    run: async ({ db, body }) => applyDistribution(db, { payload: body.payload, signature: body.signature }),
  },
  "central.reinstate": {
    auth: "public", rate: ["central.reinstate.ip"], tx: false,
    run: async ({ db, body }) => applyReinstate(db, { payload: body.payload, signature: body.signature }),
  },
};
