/* THE PAIRED CHECK — contract §12, policy-revisions-v1, against Connect's producer exactly as built
 * (commit af049cc on its branch session7-20261109, 9 November 2026). SPILL's real signer sends; the
 * real Connect handler answers on its own local database (PGlite, BSI_LOCAL_DB=1); SPILL's real
 * verifier (netlify/lib/policy-documents.mjs) judges the document answer. A pass means the two halves
 * interoperate, not just that each agrees with itself or with the fake.
 *
 *   INTRANET_PATCHED_DIR=<a copy of Connect at af049cc, node_modules linked>
 *     node --test test/intranet/policy-revisions-paired.test.mjs
 *
 * Skipped, saying so, when INTRANET_PATCHED_DIR is unset. The copy is never modified. */

import test, { before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AI_POLICY } from "../../site/shared/ai-policy.mjs";
import { verifyDocumentAnswer } from "../../netlify/lib/policy-documents.mjs";

const DIR = process.env.INTRANET_PATCHED_DIR || "";
const ORIGIN = "https://home.badgersupports.org";
const CALLBACK = "https://badgerspill.org/api/auth/callback";
const KEY_ID = "spill-2026a";
const SECRET = crypto.randomBytes(32).toString("hex");
const SSO = crypto.randomBytes(32).toString("hex");
const skip = DIR ? false : "INTRANET_PATCHED_DIR is not set — point it at a copy of Connect at af049cc to run the paired check";

let handler, sql, signHeaders;
let docAnswer, personSub;

before(async () => {
  if (!DIR) return;
  Object.assign(process.env, {
    BSI_LOCAL_DB: "1",
    SPILL_SERVICE_KEYS: JSON.stringify({ [KEY_ID]: { secret: SECRET } }),
    SPILL_SSO_SECRET: SSO,
    SPILL_SSO_CLIENTS: JSON.stringify({ "badger-spill": { redirect: [CALLBACK] } }),
    SPILL_SSO_ISSUER: ORIGIN,
    SPILL_ENV: "test", INTRANET_ORIGIN: ORIGIN, INTRANET_CLIENT_ID: "badger-spill", INTRANET_SSO_SECRET: SSO,
  });
  const imp = (p) => import(pathToFileURL(path.join(DIR, p)).href);
  handler = (await imp("netlify/functions/api.mjs")).default;
  ({ sql } = await imp("netlify/lib/db.mjs"));
  ({ signHeaders } = await import("../../netlify/lib/service-auth.mjs"));
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES ('paired@wisc.edu', 'Paired Check Person', 'member', TRUE, FALSE, ${JSON.stringify({ spillRole: "SPILL Student Supporter" })}::jsonb)`;
});

async function call(body, { signed = true } = {}) {
  const raw = JSON.stringify(body);
  const headers = { "content-type": "text/plain;charset=UTF-8" };
  if (signed) Object.assign(headers, signHeaders({ keyId: KEY_ID, secret: SECRET, path: "/api", body: raw }));
  const res = await handler(new Request(`${ORIGIN}/api`, { method: "POST", headers, body: raw }));
  return res.json();
}
const signed = (body) => call(body);

test("the document: Connect's current words, and SPILL's verifier believes them whole", { skip }, async () => {
  const unsigned = await call({ action: "spillPolicyDocument", docId: "spill-ai-use" }, { signed: false });
  assert.equal(unsigned.ok, false, "unsigned is refused like an unknown action");
  docAnswer = await signed({ action: "spillPolicyDocument", docId: "spill-ai-use" });
  assert.equal(docAnswer.ok, true, JSON.stringify(docAnswer).slice(0, 200));
  const v = verifyDocumentAnswer(docAnswer);
  assert.equal(v.ok, true, JSON.stringify(v));
  assert.equal(docAnswer.version, AI_POLICY.version, "the version SPILL's page shows");
  assert.equal(docAnswer.revisionId, AI_POLICY.intranetSha256, "the hash SPILL's page carries: the same words");
  assert.equal(Buffer.byteLength(docAnswer.body, "utf8"), 4292, "the built-in v1.0 body, as the contract records");
  const byHash = await signed({ action: "spillPolicyDocument", revision: docAnswer.revisionId });
  assert.equal(byHash.body, docAnswer.body, "answered by hash, the same exact bytes");
  const unknown = await signed({ action: "spillPolicyDocument", revision: "0".repeat(64) });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.unknownRevision, true);
  const other = await signed({ action: "spillPolicyDocument", docId: "another-doc" });
  assert.equal(other.ok, false, "another document is refused");
});

test("recorded evidence: an agreement delivered late is kept with its original facts", { skip }, async () => {
  const feed = await signed({ action: "spillAccountFeed", since: null, limit: 10, capabilities: ["policy-revisions-v1"] });
  assert.equal(feed.ok, true, JSON.stringify(feed).slice(0, 200));
  const person = feed.people.find((p) => p.email === "paired@wisc.edu");
  assert.ok(person, "the seeded person crosses the feed");
  personSub = person.sub;
  assert.ok("spillAiPolicyRevision" in person, "the capability carries the field");
  assert.equal(person.spillAiPolicyRevision, null, "no agreement yet");

  const item = { kind: "recorded-evidence", ref: "paired-check-1", sub: personSub, docId: "spill-ai-use",
    version: docAnswer.version, sha256: docAnswer.sha256, acceptedAt: new Date().toISOString() };
  const send = (items) => signed({ action: "spillPolicyAcceptance", acceptances: items });
  assert.equal((await send([item])).results[0].outcome, "recorded");
  assert.equal((await send([item])).results[0].outcome, "existing", "the same ref with the same facts");
  const reused = await send([{ ...item, acceptedAt: new Date(Date.now() - 60000).toISOString() }]);
  assert.equal(reused.results[0].outcome, "refused");
  assert.equal(reused.results[0].reason, "ref-reused");
  const unknownRev = await send([{ ...item, ref: "paired-check-2", sha256: "0".repeat(64) }]);
  assert.equal(unknownRev.results[0].outcome, "unknown-revision");
  const future = await send([{ ...item, ref: "paired-check-3", acceptedAt: new Date(Date.now() + 3600000).toISOString() }]);
  assert.equal(future.results[0].outcome, "refused");
  assert.equal(future.results[0].reason, "accepted-at-future");
  const noRef = await send([{ ...item, ref: "" }]);
  assert.equal(noRef.results[0].reason, "ref-missing");

  const after = await signed({ action: "spillAccountFeed", since: null, limit: 10, capabilities: ["policy-revisions-v1"] });
  const me = after.people.find((p) => p.sub === personSub);
  assert.equal(me.spillAiPolicyRevision.evidence.acceptedSha256, docAnswer.sha256, "the evidence is the recorded agreement");
  assert.equal(me.spillAiPolicyRevision.evidence.provenance, "badger-spill");
  assert.equal(me.spillAiPolicyRevision.current.satisfiesCurrent, true);
  const plain = await signed({ action: "spillAccountFeed", since: null, limit: 10 });
  assert.ok(!("spillAiPolicyRevision" in plain.people.find((p) => p.sub === personSub)), "without the capability, nothing changes");
});
