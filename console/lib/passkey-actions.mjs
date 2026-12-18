/* Passkey actions (Nicholas's ruling, 21 November 2026). The ceremonies
 * themselves live in passkeys.mjs, modelled on Connect's; this table is
 * their registration into the console app. Two are public — the passkey
 * sign-in door, which opens a session exactly as the password door does —
 * and the rest sit behind a ready session: enrolment and removal of the
 * admin's own passkeys, the in-place re-proofs that refresh a stale
 * session, and the step-up challenge a verified act's assertion answers. */

import { credentialsOf, credShape, registerOptions, registerFinish, removePasskey,
         verifyOptions, reproofPassword, reproofOptions, reproofFinish,
         signinOptions, signinFinish } from "./passkeys.mjs";

export const PASSKEY_ACTIONS = {
  "console.passkey.signinOptions": {
    auth: "public",
    run: async ({ db, body, headers, ip }) => signinOptions(db, body, headers, ip),
  },
  "console.passkey.signinFinish": {
    auth: "public",
    run: async ({ db, body, headers, ip, setCookie }) => {
      const { token, admin } = await signinFinish(db, body, headers, ip);
      setCookie(token);
      return { admin };
    },
  },
  "console.passkeys.list": {
    auth: "ready",
    run: async ({ db, admin }) => ({ passkeys: (await credentialsOf(db, admin.id)).map(credShape) }),
  },
  "console.passkeys.registerOptions": {
    auth: "ready",
    run: async ({ db, admin, headers, ip }) => registerOptions(db, admin, headers, ip),
  },
  "console.passkeys.registerFinish": {
    auth: "ready",
    run: async ({ db, admin, body, headers, ip }) => registerFinish(db, admin, body, headers, ip),
  },
  "console.passkeys.remove": {
    auth: "ready",
    run: async ({ db, admin, body, ip }) => removePasskey(db, admin, body, ip),
  },
  "console.verify.options": {
    auth: "ready",
    run: async ({ db, admin, body, headers }) => verifyOptions(db, admin, body, headers),
  },
  "console.verify.password": {
    auth: "ready",
    run: async ({ db, admin, token, body, ip }) => reproofPassword(db, admin, token, body, ip),
  },
  "console.verify.passkeyOptions": {
    auth: "ready",
    run: async ({ db, admin, headers }) => reproofOptions(db, admin, headers),
  },
  "console.verify.passkeyFinish": {
    auth: "ready",
    run: async ({ db, admin, token, body, headers, ip }) => reproofFinish(db, admin, token, body, headers, ip),
  },
};
