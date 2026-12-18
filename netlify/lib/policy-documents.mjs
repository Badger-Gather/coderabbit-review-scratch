/* The Badger SPILL AI Policy as Connect publishes it (contract §12, policy-revisions-v1; seam agreed
 * 5 November 2026, Connect's producer built 9 November 2026). SPILL asks Connect for the current
 * document on each sync and keeps it exactly as sent: the body is stored unparsed and unreserialised,
 * its SHA-256 is the revision id, and Connect's source order (epoch, sequence) decides what may
 * replace what. A stale, reordered or foreign answer never replaces the last valid words, and a
 * failed fetch changes nothing — the failure is reported, not papered over.
 *
 * What the portal shows still comes from site/shared/ai-policy.mjs, updated by a release. These
 * tables are how SPILL knows whether what it shows is what Connect currently holds: while the two
 * differ, the policy page is stale and new agreements are refused (domain/ai-policy.mjs › agree). */

import { createHash } from "node:crypto";
import { AI_POLICY } from "../../site/shared/ai-policy.mjs";

export const POLICY_DOC_ID = "spill-ai-use";
export const MAX_POLICY_BODY_BYTES = 262144;

export function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/* An answer is believed only whole: the shape, the document, the size, and the hash of the exact
 * bytes, all checked before anything is parsed or stored. Returns { ok, doc } or { ok: false, why }. */
export function verifyDocumentAnswer(out) {
  if (!out || typeof out !== "object" || out.ok !== true) return { ok: false, why: "refused" };
  if (out.schema !== 1 || out.capability !== "policy-revisions-v1" || out.bodyFormat !== "connect-notice-json-v1") {
    return { ok: false, why: "shape" };
  }
  if (out.docId !== POLICY_DOC_ID) return { ok: false, why: "document" };
  if (typeof out.body !== "string" || !out.body) return { ok: false, why: "body" };
  if (Buffer.byteLength(out.body, "utf8") > MAX_POLICY_BODY_BYTES) return { ok: false, why: "oversize" };
  const hash = sha256Hex(out.body);
  if (out.sha256 !== hash || out.revisionId !== hash) return { ok: false, why: "hash" };
  const cur = out.current;
  if (!cur || typeof cur !== "object" || cur.sha256 !== hash || typeof cur.version !== "string" || !cur.version) {
    return { ok: false, why: "current" };
  }
  const so = cur.sourceOrder;
  if (!so || !/^[0-9a-f]{32}$/.test(String(so.epoch || "")) || !Number.isSafeInteger(so.sequence) || so.sequence < 0) {
    return { ok: false, why: "order" };
  }
  return {
    ok: true,
    doc: {
      docId: POLICY_DOC_ID, revision: hash, version: String(out.version || cur.version),
      body: out.body, mintedAt: typeof out.mintedAt === "string" ? out.mintedAt : null,
      material: typeof out.material === "boolean" ? out.material : null,
      epoch: String(so.epoch), sequence: so.sequence,
    },
  };
}

/* Keep a verified document. The revision row is immutable; the current pointer moves only forward
 * in Connect's own order. Same epoch and a lower sequence is stale; an equal sequence must name the
 * same revision; a different epoch is a lineage SPILL cannot judge, so it is held, never adopted. */
export async function storeDocument(db, doc) {
  await db.query(
    `INSERT INTO policy_document_revisions (doc_id, revision, version, body, minted_at, material)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (doc_id, revision) DO NOTHING`,
    [doc.docId, doc.revision, doc.version, doc.body, doc.mintedAt, doc.material]);
  const cur = (await db.query(`SELECT revision, epoch, sequence FROM policy_document_current WHERE doc_id = $1`, [doc.docId])).rows[0];
  if (!cur) {
    await db.query(`INSERT INTO policy_document_current (doc_id, revision, epoch, sequence) VALUES ($1, $2, $3, $4)`,
      [doc.docId, doc.revision, doc.epoch, doc.sequence]);
    return { stored: "advanced" };
  }
  if (cur.epoch !== doc.epoch) return { stored: "held", why: "lineage" };
  if (doc.sequence < Number(cur.sequence)) return { stored: "stale" };
  if (doc.sequence === Number(cur.sequence)) {
    return cur.revision === doc.revision ? { stored: "same" } : { stored: "held", why: "order" };
  }
  await db.query(`UPDATE policy_document_current SET revision = $2, sequence = $3, updated_at = NOW() WHERE doc_id = $1`,
    [doc.docId, doc.revision, doc.sequence]);
  return { stored: "advanced" };
}

/* One sync's ask. Any failure — Connect unreachable, a refusal, words that fail verification — keeps
 * the last valid document and says so; nothing here throws for those. */
export async function refreshPolicyDocument(db, fetchDoc) {
  let out;
  try { out = await fetchDoc(); } catch (e) { return { fresh: false, why: (e && e.code) || "unavailable" }; }
  const v = verifyDocumentAnswer(out);
  if (!v.ok) return { fresh: false, why: v.why };
  const r = await storeDocument(db, v.doc);
  return { fresh: r.stored === "advanced" || r.stored === "same", ...r, version: v.doc.version, revision: v.doc.revision };
}

/* What SPILL holds as Connect's current document, if it has ever been told: { version, revision, epoch, sequence }. */
export async function heldCurrent(db) {
  const r = (await db.query(
    `SELECT c.revision, c.epoch, c.sequence, r.version FROM policy_document_current c
       JOIN policy_document_revisions r ON r.doc_id = c.doc_id AND r.revision = c.revision
      WHERE c.doc_id = $1`, [POLICY_DOC_ID])).rows[0];
  return r ? { version: r.version, revision: r.revision, epoch: r.epoch, sequence: Number(r.sequence) } : null;
}

/* The pair the policy page shows (site/shared/ai-policy.mjs), and whether Connect currently holds
 * different words — the stale-page test the seam names. */
export async function displayedPair(db) {
  const held = await heldCurrent(db);
  const pair = { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256 };
  // The seam's rule is same-version: a corrected body under the same version still satisfies, and
  // agreements keep their own hash. Only a different version makes what SPILL shows stale.
  const stale = !!held && held.version !== pair.version;
  return { ...pair, stale, held };
}
