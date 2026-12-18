/* Local training actions (multi-campus Phase 2, W5): a standalone campus's own sessions
 * and attendance recording, kept by Membership (membership.roster, as the roster is).
 * Every action refuses as not set up when training is Connect's. A saved session
 * refreshes the homepage's snapshot through the same sync the worker runs. */

import * as local from "../lib/domain/local-training.mjs";
import { syncTraining } from "../lib/domain/training.mjs";

async function refreshed(db, out) { try { await syncTraining(db); } catch { /* the worker retries */ } return out; }

export const localTrainingActions = {
  "training.local.list": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db }) { local.requireLocalTraining(); return local.listSessions(db); },
  },
  "training.local.create": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { local.requireLocalTraining(); return refreshed(db, await local.createSession(db, principal, body)); },
  },
  "training.local.update": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { local.requireLocalTraining(); return refreshed(db, await local.updateSession(db, principal, body.id, body)); },
  },
  "training.local.remove": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { local.requireLocalTraining(); return refreshed(db, await local.removeSession(db, principal, body.id)); },
  },
  "training.local.attend": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { local.requireLocalTraining(); return local.recordAttendance(db, principal, body); },
  },
};
