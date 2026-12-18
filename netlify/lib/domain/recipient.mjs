/* THE SPILLer'S PRIVATE VIEW — mailbox-based authorisation without an intranet account.
 *
 *   · The emailed link carries a random token in the URL FRAGMENT (#t=…). Fragments are never sent
 *     to a server, never appear in access logs, and never leave in a Referer header.
 *   · The page exchanges the token for a short session bound to one case and one approved package,
 *     then removes the fragment from the address bar.
 *   · Tokens are stored only as hashes (the queued email seals its link with the identity key until
 *     it is sent), expire (recipient.invitation_days), and are revoked by an
 *     identity purge. Opening one changes nothing about the case.
 *   · A fresh link always goes to the address on file — never to an address typed on the page.
 */

import { randomToken, sha256Hex } from "../crypto.mjs";
import { SpillError } from "../errors.mjs";
import { createRecipientSession } from "../sessions.mjs";
import { enqueue } from "../mail/queue.mjs";
import { getSetting } from "../settings.mjs";
import { identityStatus, casesForAddress } from "../identity.mjs";
import { revisionData, currentState } from "./resources.mjs";
import { caseEvent } from "../audit.mjs";
import { siteOrigin } from "../testing-flag.mjs";

export async function createInvitation(db, { caseId, packageId, reason, days }) {
  const token = randomToken(32);
  const d = days || Number(await getSetting(db, "recipient.invitation_days", 30));
  await db.query(`INSERT INTO recipient_invitations (token_hash, case_id, package_id, expires_at, reason) VALUES ($1,$2,$3, NOW() + ($4 * INTERVAL '1 day'), $5)`,
    [sha256Hex(token), caseId, packageId, d, reason]);
  return { token, days: d };
}

export async function exchange(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const inv = (await db.query(`SELECT * FROM recipient_invitations WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!inv) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  if (inv.revoked_at) throw new SpillError("link.revoked", "link revoked", { status: 410 });
  if (new Date(inv.expires_at) <= new Date()) throw new SpillError("link.expired", "link expired", { status: 410 });
  const pkg = (await db.query(`SELECT status FROM final_packages WHERE id = $1`, [inv.package_id])).rows[0];
  if (!pkg || pkg.status !== "sent") throw new SpillError("link.invalid", "nothing to show yet", { status: 400 });
  return createRecipientSession(db, { caseId: inv.case_id, packageId: inv.package_id });
}

/* The approved package as sent, plus (separately labelled) the current state of each resource. */
export async function view(db, session) {
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1 AND case_id = $2 AND status = 'sent'`, [session.package_id, session.case_id])).rows[0];
  if (!pkg) throw new SpillError("recipient.session_expired", "nothing to show", { status: 401 });
  const c = (await db.query(`SELECT final_sent_at FROM cases WHERE id = $1`, [session.case_id])).rows[0];
  const responses = (await db.query(`SELECT id, body FROM responses WHERE id = ANY($1)`, [pkg.response_ids])).rows;
  const ordered = pkg.response_ids.map((id) => responses.find((r) => r.id === id)).filter(Boolean).map((r) => ({ body: r.body }));
  const resources = [];
  for (const r of pkg.resources || []) {
    const asSent = await revisionData(db, r.resourceId, r.revision);
    const st = await currentState(db, r.resourceId);
    const current = st && st.status === "published" && st.current_revision !== r.revision ? await revisionData(db, r.resourceId, st.current_revision) : null;
    resources.push({ asSent, note: r.note || "", withdrawn: !st || st.status === "withdrawn", current });
  }
  return { sentAt: c ? c.final_sent_at : null, responses: ordered, resources, siteVersion: pkg.site_version, rated: !!session.rated };
}

async function linksToday(db, caseId) {
  return Number((await db.query(
    `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'recipient_link' AND created_at > NOW() - INTERVAL '1 day'`, [caseId])).rows[0].n);
}

async function sendFreshLink(db, caseId, why) {
  const max = Number(await getSetting(db, "recipient.link_requests_per_day", 3));
  if ((await linksToday(db, caseId)) >= max) return false;
  if ((await identityStatus(db, caseId)) !== "active") return false;
  const pkg = (await db.query(`SELECT id FROM final_packages WHERE case_id = $1 AND status = 'sent' ORDER BY version DESC LIMIT 1`, [caseId])).rows[0];
  if (!pkg) return false;
  const c = (await db.query(`SELECT spill_id, is_test FROM cases WHERE id = $1`, [caseId])).rows[0];
  const inv = await createInvitation(db, { caseId, packageId: pkg.id, reason: why });
  await enqueue(db, {
    kind: "recipient_link", dedupeKey: `recipient_link:${caseId}:${sha256Hex(inv.token).slice(0, 16)}`, caseId, packageId: pkg.id, isTest: c.is_test,
    recipient: { kind: "submitter", ref: caseId },
    vars: { spill_id: c.spill_id, link_expiry_days: String(inv.days) },
    sealedVars: { private_link: `${(await siteOrigin(db))}/response/#t=${inv.token}` },
  });
  await caseEvent(db, caseId, "recipient_link_sent", { actorKind: "recipient", details: { why } });
  return true;
}

/* From an expired (or revoked-by-expiry) link: renew to the address on file. Always answers the same. */
export async function renewFromExpired(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) return;
  const inv = (await db.query(`SELECT * FROM recipient_invitations WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!inv) return;
  await sendFreshLink(db, inv.case_id, "renewed_expired_link");
}

/* "Lost your link?": match the typed address against delivered cases WITHOUT any stored
 * fingerprint (per-case salts), and email only the address on file. Always answers the same. */
export async function renewByAddress(db, address) {
  const ids = await casesForAddress(db, address, { statuses: ["sent", "closed", "delivery_problem"], limit: 3000 });
  for (const id of ids.slice(0, 5)) await sendFreshLink(db, id, "lost_link_request");
  return ids.length;
}
