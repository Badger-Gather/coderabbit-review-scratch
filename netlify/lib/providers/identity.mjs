/* The identity/session provider seam. Both providers expose the same interface:
 *
 *   pkcePair() -> { verifier, challenge }                                  (synchronous)
 *   ssoRedirectUrl({ state, challenge, nonce, origin, provider })
 *     -> Promise<the address the browser is sent to, to begin sign-in>
 *   exchangeCode(db, { code, verifier, nonce, origin }) -> Promise<assertion>
 *   verifyAssertion(token) -> assertion                                    (synchronous)
 *   signinQuotes() -> Promise<{ quotes: [{ text, name }], google: boolean }>
 *   signinMissing() -> [names of what the sign-in door still needs]        (synchronous)
 *
 * An assertion is the roster record shape people.mjs applies ({ sub, email, name, ... }):
 * whichever provider proved the person, the person is applied the same way.
 */

import * as connect from "./connect-identity.mjs";
import * as standalone from "./standalone-identity.mjs";
import { providerKind } from "./index.mjs";

const impl = providerKind("identity") === "standalone" ? standalone : connect;

export const pkcePair = impl.pkcePair;
export const ssoRedirectUrl = impl.ssoRedirectUrl;
export const exchangeCode = impl.exchangeCode;
export const verifyAssertion = impl.verifyAssertion;
export const signinQuotes = impl.signinQuotes;
export const signinMissing = impl.signinMissing;
