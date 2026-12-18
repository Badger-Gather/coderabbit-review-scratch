/* Rotating the identity encryption key re-encrypts every active mapping; addresses still resolve
 * with only the new key afterwards. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await db.close(); await closeAdmin(); });

test("rotate-identity-key moves every mapping to the new key", { skip: !process.env.SPILL_TEST_PG }, async () => {
  const c = await newCase({ email: "fictional.rotate@wisc.edu" });
  const { tx: tx0 } = await import("../netlify/lib/db.mjs");
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const link = "http://localhost:8888/response/#t=fictional-rotation-token";
  const q = await tx0((t) => enqueue(t, { kind: "recipient_link", dedupeKey: "rotation-sealed", caseId: c.caseId, recipient: { kind: "submitter", ref: c.caseId },
    vars: { spill_id: c.spillId, link_expiry_days: "30" }, sealedVars: { private_link: link } }));
  const oldRing = process.env.SPILL_IDENTITY_ENC_KEYS;
  const newKey = `k2:${crypto.randomBytes(32).toString("base64")}`;
  const env = { ...process.env, SPILL_DATABASE_URL: process.env.SPILL_TEST_PG.replace(/\/postgres$/, `/${db.name}`), SPILL_IDENTITY_ENC_KEYS: `${oldRing},${newKey}`, SPILL_IDENTITY_ENC_ACTIVE: "k2" };
  const dry = JSON.parse(execFileSync(process.execPath, ["ops/rotate-identity-key.mjs"], { env, encoding: "utf8" }));
  assert.equal(dry.reencrypted, 1);
  assert.equal(dry.resealedQueuedLinks, 1);
  assert.match((await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [c.caseId]))[0].email_enc, /^k1\./);
  const done = JSON.parse(execFileSync(process.execPath, ["ops/rotate-identity-key.mjs", "--apply"], { env, encoding: "utf8" }));
  assert.equal(done.applied, true);
  assert.match((await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [c.caseId]))[0].email_enc, /^k2\./);
  process.env.SPILL_IDENTITY_ENC_KEYS = newKey;
  process.env.SPILL_IDENTITY_ENC_ACTIVE = "k2";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { addressForCase } = await import("../netlify/lib/identity.mjs");
  assert.equal(await tx((t) => addressForCase(t, c.caseId)), "fictional.rotate@wisc.edu");
  // A private link waiting in the queue was re-sealed too, and still renders with only the new key.
  assert.match((await sql(`SELECT render_spec->>'sealed' AS s FROM outbound_messages WHERE id = $1`, [q.id]))[0].s, /^k2\./);
  const { renderMessage } = await import("../netlify/lib/mail/queue.mjs");
  const msg = (await sql(`SELECT * FROM outbound_messages WHERE id = $1`, [q.id]))[0];
  assert.ok((await tx((t) => renderMessage(t, msg))).text.includes(link));
});
