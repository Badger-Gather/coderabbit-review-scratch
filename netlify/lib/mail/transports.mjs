/* WHICH MAIL TRANSPORT IS ASKING. A Mail Transport's key (SPILL_SERVICE_KEYS) says what it may send:
 *
 *   mail:transport  the live transport. Runs as the SPILL mailbox and sends real mail when the sending
 *                   mode is Live, and test mail too, unless a test transport is configured.
 *   mail:test       a test transport. Runs as a staff account (an @badgersupports.org or @wisc.edu
 *                   address), so test mail can be seen working before the SPILL mailbox exists, and keeps
 *                   coming from that account after it does. It is given test mail only, never a real
 *                   SPILLer's or supporter's mail, whatever the sending mode says; while testing mode is
 *                   on, it is given the copies a master admin asked for (testing.mjs). Replies to test
 *                   mail go to the account's own plus address (testReplyAddress), so its inbox scan reads
 *                   those and nothing else of the account's mail, and the backend files only replies about
 *                   test mail from it (domain/inbound.mjs).
 *
 * A key holding both is the live transport. Each transport sees only its own messages — claims, results,
 * uncertain sends, reconciliation, bounces — so neither can report on, or search its Sent folder for,
 * mail the other sent (a "not found" there would send it twice). */

import { config } from "../config.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";

export const LIVE_SCOPE = "mail:transport";
export const TEST_SCOPE = "mail:test";
export const MAIL_SCOPES = Object.freeze([LIVE_SCOPE, TEST_SCOPE]);

export const isTestTransport = (scopes) => (scopes || []).includes(TEST_SCOPE) && !(scopes || []).includes(LIVE_SCOPE);

/* Is a test transport configured? Then test mail is kept for it, and the live transport sends real mail only. */
export function testTransportConfigured() {
  return Object.values(config().serviceKeys).some((k) => isTestTransport(k.scopes));
}

/* Where replies to test mail go: the test account's own plus address. Null for anything but a plain
 * @badgersupports.org or @wisc.edu account. */
export function testReplyAddress(account) {
  const n = normalizeAddress(account);
  if (!n.ok || n.address.split("@")[0].includes("+")) return null;
  const [local, domain] = n.address.split("@");
  return `${local}+spill@${domain}`;
}

/* The messages a transport with these scopes may see, as a condition on outbound_messages. */
export function ownMessages(scopes) {
  if (isTestTransport(scopes)) return "is_test";
  return testTransportConfigured() ? "NOT is_test" : "TRUE";
}

/* Its name on Operations › Health. */
export const healthName = (scopes) => (isTestTransport(scopes) ? "apps-script.mail-transport-test" : "apps-script.mail-transport");
