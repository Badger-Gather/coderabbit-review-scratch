/* Step-up passkey actions (lib/stepup.mjs): the status Your Account reads, the two halves
 * of enrolment, the two halves of a proof, and removal. Every one is bound to the
 * session's own person — no action here takes a person id from the body, so a passkey can
 * only ever be enrolled, proved or removed by its holder, on their own session. */

import { stepupStatus, registerOptions, registerFinish, proveOptions, proveFinish, removePasskey } from "../lib/stepup.mjs";

export const stepupActions = {
  "stepup.status": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, session }) { return stepupStatus(db, { principal, session }); },
  },
  "stepup.register.options": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, req }) { return registerOptions(db, { principal, session, req }); },
  },
  "stepup.register.finish": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, req, body }) { return registerFinish(db, { principal, session, req, body }); },
  },
  "stepup.prove.options": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, req }) { return proveOptions(db, { principal, session, req }); },
  },
  "stepup.prove.finish": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, req, body }) { return proveFinish(db, { principal, session, req, body }); },
  },
  "stepup.remove": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, session, body }) { return removePasskey(db, { principal, session, body }); },
  },
};
