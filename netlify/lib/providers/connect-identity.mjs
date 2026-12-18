/* The Connect identity provider: the original behaviour, unchanged. Sign-in is delegated to
 * Badger Supports Connect over the signed server-to-server contract (lib/intranet.mjs,
 * contract v1.3): SPILL redirects to Connect, Connect proves the person, and the signed
 * assertion it returns is the record people.mjs applies. */

export { pkcePair, verifyAssertion, signinQuotes } from "../intranet.mjs";
import { ssoRedirectUrl as connectSsoRedirectUrl, exchangeCode as connectExchangeCode } from "../intranet.mjs";
import { missingFor } from "../config.mjs";

/* The provider interface carries the database handle so a provider that keeps its own
 * sign-in state (the standalone provider) needs no second seam; Connect ignores it. */
export const exchangeCode = (db, args) => connectExchangeCode(args);

/* Async in the interface because the standalone provider reads its IdP's discovery
 * document to build the address; Connect's is computed at once, as before. */
export const ssoRedirectUrl = async (args) => connectSsoRedirectUrl(args);

/* What the sign-in door still needs, by name: Connect's own credential set. */
export const signinMissing = () => missingFor("sso");
