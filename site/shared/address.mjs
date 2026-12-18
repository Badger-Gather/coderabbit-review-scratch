/* Which addresses may submit a SPILL — one copy of the rule, imported by the homepage form and by
 * the server. The server is the gate; the browser copy only gives faster feedback.
 *
 * The campus's own domains, from its campus config (site/shared/campus.generated.mjs, generated
 * from campus/*.json — multi-campus Phase 1, W2): matched exactly. Not a subdomain
 * (`x@cs.example.edu`), not a suffix (`x@example.edu.example.com`), not a lookalike
 * (`x@examp1e.edu`, or a homoglyph with a Cyrillic letter). Only plain ASCII is accepted, so a
 * homoglyph cannot pass. For UW–Madison the config lists wisc.edu and badgersupports.org,
 * exactly the pair this module held before it read the config.
 *
 * A permitted domain does not prove the writer owns the mailbox. That is proved later, by the
 * private response link only that mailbox receives.
 */

import { CAMPUS } from "./campus.generated.mjs";

export const ALLOWED_DOMAINS = Object.freeze([...CAMPUS.intake.domains]);
export const MAX_ADDRESS_LENGTH = 254;

const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/;

/* Returns { ok: true, address } or { ok: false, reason } where reason is a registry error key. */
export function normalizeAddress(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return { ok: false, reason: "email.required" };
  if (raw.length > MAX_ADDRESS_LENGTH) return { ok: false, reason: "email.invalid" };
  // ASCII only: refuses homoglyphs and internationalised lookalikes outright.
  if (!/^[\x21-\x7e]+$/.test(raw)) return { ok: false, reason: "email.invalid" };
  const lower = raw.toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at < 1 || lower.indexOf("@") !== at) return { ok: false, reason: "email.invalid" };
  const local = lower.slice(0, at);
  const domain = lower.slice(at + 1);
  if (!LOCAL_PART.test(local) || local.includes("..")) return { ok: false, reason: "email.invalid" };
  if (!ALLOWED_DOMAINS.includes(domain)) return { ok: false, reason: "email.domain" };
  return { ok: true, address: `${local}@${domain}` };
}

export function isAllowedAddress(input) {
  return normalizeAddress(input).ok;
}

/* Replies & Exceptions shows only mail from the campus's reply domain (the owner, 16 October 2026:
 * for UW–Madison, wisc.edu): the same exact match as above, so not a subdomain or a lookalike.
 * `address` is already a bare, lower-case mailbox. A campus config may set no reply domain, and
 * then no address is a reply address. */
export const REPLY_DOMAIN = CAMPUS.intake.replyDomain ?? null;
export function isReplyAddress(address) {
  if (!REPLY_DOMAIN) return false;
  const a = String(address || "");
  return a.slice(a.lastIndexOf("@") + 1) === REPLY_DOMAIN && a.indexOf("@") === a.lastIndexOf("@") && a.indexOf("@") > 0;
}
