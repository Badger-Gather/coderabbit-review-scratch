/* The AI Policy as Connect publishes it (contract §12, policy-revisions-v1): SPILL stores the exact
 * bytes and hash, a stale or reordered answer never replaces the last valid words, a stale page
 * cannot agree, feed evidence is kept as recorded, and an agreement made here crosses as recorded
 * evidence with its original facts. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";
import { AI_POLICY } from "../site/shared/ai-policy.mjs";
import { sha256Hex, verifyDocumentAnswer, refreshPolicyDocument, heldCurrent } from "../netlify/lib/policy-documents.mjs";

let db, tx, docs, aiPolicy, people;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  docs = await import("../netlify/lib/policy-documents.mjs");
  aiPolicy = await import("../netlify/lib/domain/ai-policy.mjs");
  people = await import("../netlify/lib/people.mjs");
});
after(async () => { await db.close(); await closeAdmin(); });

const EPOCH = "0123456789abcdef0123456789abcdef";
function answer({ version = "1.0", body = null, sequence = 0, epoch = EPOCH } = {}) {
  const text = body ?? JSON.stringify({ docId: "spill-ai-use", version, words: `fixture words for ${version}` });
  const hash = sha256Hex(text);
  return { ok: true, schema: 1, capability: "policy-revisions-v1", bodyFormat: "connect-notice-json-v1",
    docId: "spill-ai-use", revisionId: hash, version, body: text, sha256: hash, mintedAt: null, material: null,
    current: { version, sha256: hash, sourceOrder: { epoch, sequence } }, adoption: { status: "unknown" } };
}
const refresh = (out) => tx((t) => refreshPolicyDocument(t, async () => out));

test("an answer is believed only whole: shape, document, size and the hash of the exact bytes", () => {
  assert.equal(verifyDocumentAnswer(answer()).ok, true);
  const tampered = answer(); tampered.body += " ";
  assert.equal(verifyDocumentAnswer(tampered).ok, false, "bytes that do not match their hash");
  assert.equal(verifyDocumentAnswer({ ...answer(), docId: "another-doc" }).why, "document");
  assert.equal(verifyDocumentAnswer(answer({ body: "x".repeat(262145) })).why, "oversize");
  assert.equal(verifyDocumentAnswer({ ...answer(), capability: "something-else" }).why, "shape");
  const noOrder = answer(); delete noOrder.current.sourceOrder;
  assert.equal(verifyDocumentAnswer(noOrder).why, "order");
});

test("the document is stored word for word, and the pointer follows Connect's order only forward", async () => {
  const a1 = answer({ version: "1.0", sequence: 0 });
  let r = await refresh(a1);
  assert.equal(r.fresh, true);
  const rows = await sql(`SELECT body FROM policy_document_revisions WHERE revision = $1`, [a1.sha256]);
  assert.equal(rows[0].body, a1.body, "the exact bytes, unreserialised");
  assert.deepEqual(await tx((t) => heldCurrent(t)), { version: "1.0", revision: a1.sha256, epoch: EPOCH, sequence: 0 });

  r = await refresh(a1);
  assert.equal(r.stored, "same", "the same answer again changes nothing");

  const a2 = answer({ version: "1.1", sequence: 1 });
  r = await refresh(a2);
  assert.equal(r.stored, "advanced");
  assert.equal((await tx((t) => heldCurrent(t))).version, "1.1");

  r = await refresh(a1);
  assert.equal(r.stored, "stale", "an older sequence never replaces newer words");
  assert.equal((await tx((t) => heldCurrent(t))).revision, a2.sha256);

  const clash = answer({ version: "1.1", body: JSON.stringify({ other: true }), sequence: 1 });
  r = await refresh(clash);
  assert.equal(r.stored, "held", "an equal sequence naming other words is held, never adopted");

  const foreign = answer({ version: "1.2", sequence: 2, epoch: "f".repeat(32) });
  r = await refresh(foreign);
  assert.equal(r.stored, "held", "a different epoch is a lineage SPILL cannot judge");
  assert.equal((await tx((t) => heldCurrent(t))).revision, a2.sha256);

  r = await tx((t) => refreshPolicyDocument(t, async () => { throw Object.assign(new Error("down"), { code: "auth.intranet_unavailable" }); }));
  assert.equal(r.fresh, false);
  assert.equal((await tx((t) => heldCurrent(t))).revision, a2.sha256, "a failed fetch keeps the last valid words");
});

test("a stale page cannot agree: Connect holding a different version refuses, however the page asks", async () => {
  const person = (await sql(`SELECT id FROM people LIMIT 1`))[0].id;
  const actor = { personId: person };
  // What Connect currently holds (from the test above) is version 1.1; SPILL's page still shows 1.0.
  await assert.rejects(tx((t) => aiPolicy.agree(t, actor, { version: AI_POLICY.version, agreed: true })),
    (e) => e.code === "policy.ai_changed");
  await assert.rejects(tx((t) => aiPolicy.agree(t, actor, { version: AI_POLICY.version, sha256: "0".repeat(64), agreed: true })),
    (e) => e.code === "policy.ai_changed", "a shown pair that is not the page's pair is refused on its own");
});

test("feed evidence is kept as recorded: its own version, hash and time, already held, never fabricated", async () => {
  const base = { sub: "sub_fictional_revision_evidence", email: "fictional.evidence@example.org", name: "Fictional Evidence", active: true,
    spillRoles: ["SPILL Student Supporter"] };
  const sha = "a".repeat(64);
  const at = "2026-10-20T12:00:00.000Z";
  const { person } = await tx((t) => people.applyIntranetPerson(t, { ...base,
    spillAiPolicyRevision: { evidence: { docId: "spill-ai-use", acceptedVersion: "0.9", acceptedSha256: sha, acceptedAt: at, provenance: "connect" },
      current: { satisfiesCurrent: false, evaluatedVersion: "1.1", evaluatedSha256: "b".repeat(64), sourceOrder: { epoch: EPOCH, sequence: 1 }, rule: "same-version" } } }));
  const rows = await sql(`SELECT version, sha256, accepted_at, intranet_synced_at FROM policy_acceptances WHERE person_id = $1`, [person.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, "0.9");
  assert.equal(rows[0].sha256, sha, "the recorded hash, not the current one");
  assert.equal(new Date(rows[0].accepted_at).toISOString(), at);
  assert.ok(rows[0].intranet_synced_at, "already held by Connect: never sent back");
  assert.equal((await tx((t) => aiPolicy.agreement(t, person.id))).agreed, false, "evidence for older words is not an agreement to the current ones");

  const other = await tx((t) => people.applyIntranetPerson(t, { ...base, sub: "sub_fictional_revision_unknown", email: "fictional.unknown@example.org",
    spillAiPolicyRevision: { evidence: { docId: "spill-ai-use", acceptedVersion: "0.9", acceptedSha256: null, acceptedAt: at, provenance: "unknown" }, current: null } }));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM policy_acceptances WHERE person_id = $1`, [other.person.id]))[0].n, 0,
    "a stored row with no hash stays unknown; nothing is invented for it");
});

test("an agreement made here crosses as recorded evidence, with its original facts", async () => {
  const person = (await sql(`SELECT id FROM people WHERE intranet_subject = 'sub_fictional_revision_evidence'`))[0];
  await sql(`UPDATE people SET account_kind = 'intranet' WHERE id = $1`, [person.id]);
  await sql(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1, 'spill-ai-use', '0.8', $2, '2026-10-21T12:00:00.000Z')`,
    [person.id, "c".repeat(64)]);
  let sent = [];
  const r = await tx((t) => aiPolicy.pushToIntranet(t, async (rows) => {
    sent = rows;
    return { results: rows.map((x) => ({ ref: x.ref, outcome: "recorded" })) };
  }));
  const mine = sent.find((x) => x.version === "0.8");
  assert.ok(mine, "the older agreement is sent too");
  assert.equal(mine.kind, "recorded-evidence");
  assert.equal(mine.sha256, "c".repeat(64));
  assert.equal(mine.acceptedAt, "2026-10-21T12:00:00.000Z");
  assert.ok(r.recorded >= 1);
});

test("evidence Connect cannot hold is not offered twice: an unknown-revision answer ends the delivery, and the agreement stays SPILL's own", async () => {
  const { person } = await tx((t) => people.applyIntranetPerson(t, { sub: "sub_fictional_revision_refused", email: "fictional.refused@example.org",
    name: "Fictional Refused", active: true, spillRoles: ["SPILL Student Supporter"] }));
  await sql(`UPDATE people SET account_kind = 'intranet' WHERE id = $1`, [person.id]);
  await sql(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1, 'spill-ai-use', $2, $3, '2026-10-22T12:00:00.000Z')`,
    [person.id, AI_POLICY.version, "d".repeat(64)]);
  let calls = 0;
  const refusing = async (rows) => { calls++; return { results: rows.map((x) => ({ ref: x.ref, outcome: "unknown-revision" })) }; };
  const r = await tx((t) => aiPolicy.pushToIntranet(t, refusing));
  assert.equal(r.refused, 1, "the delivery is answered, and finished");
  const rows = await sql(`SELECT intranet_synced_at, intranet_refused_at FROM policy_acceptances WHERE person_id = $1`, [person.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].intranet_synced_at, null, "not marked recorded there: it was not");
  assert.ok(rows[0].intranet_refused_at, "marked refused, so it is not offered again");
  const again = await tx((t) => aiPolicy.pushToIntranet(t, refusing));
  assert.equal(again.pushed, 0, "a second sync offers nothing");
  assert.equal(calls, 1, "the intranet is not asked again");
  assert.equal((await tx((t) => aiPolicy.agreement(t, person.id))).agreed, true, "the agreement still counts here: it is SPILL's own record");
});
