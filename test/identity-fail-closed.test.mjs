/* Identity Sync fails closed (audit stage 04, CRITICAL F1; fixed 4 December 2026).
 *
 * The fault: addressesForCases swallowed a missing key ring and per-row decryption failures,
 * so identityPull served a live case as { email: null, status: "purged" } with an advanced
 * cursor — and the Identity Sync script wrote that wipe into the restricted workbook, acked
 * it, and never asked again. The contract now: "purged" is a recorded state only (purged_at
 * or a tombstone). A mapping that cannot be read stops the pull with an error; nothing is
 * served for the case and there is no cursor to ack. A recorded purge still flows as purged. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { newCase } from "./flow.mjs";
import { resetConfig } from "../netlify/lib/config.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { purgeIdentity } from "../netlify/lib/identity.mjs";
import { syncTouch } from "../netlify/lib/outbox.mjs";

let db;
let c;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  c = await newCase({ email: "fictional.spiller.zz@wisc.edu" });
});
after(async () => { await db.close(); await closeAdmin(); });

const pull = () => service("identity.pull", { cursor: "0", limit: 200 }, SERVICE.identity);
const mine = (res) => (res.changes || []).find((x) => x.caseKey === c.caseId);

test("with keys present, the pull serves the case active with its address", async () => {
  const res = await pull();
  assert.equal(res.ok, true, JSON.stringify(res));
  const ch = mine(res);
  assert.ok(ch, "the new case is in the pull");
  assert.equal(ch.status, "active");
  assert.equal(ch.email, "fictional.spiller.zz@wisc.edu");
});

test("with the key ring removed, the pull refuses — no purged change, nothing to ack", async () => {
  const enc = process.env.SPILL_IDENTITY_ENC_KEYS;
  const act = process.env.SPILL_IDENTITY_ENC_ACTIVE;
  delete process.env.SPILL_IDENTITY_ENC_KEYS;
  delete process.env.SPILL_IDENTITY_ENC_ACTIVE;
  resetConfig();
  try {
    const res = await pull();
    assert.equal(res.ok, false, JSON.stringify(res));
    assert.equal(mine(res), undefined, "no change for the case is served at all");
    assert.doesNotMatch(JSON.stringify(res), /"purged"/, "the refusal never reads as a purge");
  } finally {
    process.env.SPILL_IDENTITY_ENC_KEYS = enc;
    process.env.SPILL_IDENTITY_ENC_ACTIVE = act;
    resetConfig();
  }
  const again = await pull();
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(mine(again).status, "active", "with keys restored the case is served active again — nothing was wiped or skipped");
  assert.equal(mine(again).email, "fictional.spiller.zz@wisc.edu");
});

test("one undecryptable row stops the pull the same way", async () => {
  const rows = await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [c.caseId]);
  const original = rows[0].email_enc;
  const corrupted = ["zz", ...original.split(".").slice(1)].join(".");
  await sql(`UPDATE identity.submitter_identities SET email_enc = $1 WHERE case_id = $2`, [corrupted, c.caseId]);
  try {
    const res = await pull();
    assert.equal(res.ok, false, JSON.stringify(res));
    assert.equal(mine(res), undefined, "the undecryptable case is not served as purged");
  } finally {
    await sql(`UPDATE identity.submitter_identities SET email_enc = $1 WHERE case_id = $2`, [original, c.caseId]);
  }
  const again = await pull();
  assert.equal(mine(again).status, "active");
});

test("a recorded purge still flows through as purged", async () => {
  const actor = (await sql(`SELECT id FROM people LIMIT 1`))[0];
  await tx(async (d) => {
    const p = await d.query(
      `INSERT INTO identity_purges (performed_by, selection, case_count, preview_hash, note) VALUES ($1, $2, 1, 'fail-closed-test', '') RETURNING id`,
      [actor.id, JSON.stringify({ kind: "single" })]);
    await purgeIdentity(d, c.caseId, p.rows[0].id, c.spillId);
    await syncTouch(d, "identity", c.caseId);
  });
  const res = await pull();
  assert.equal(res.ok, true, JSON.stringify(res));
  const ch = mine(res);
  assert.ok(ch, "the purged case is in the pull");
  assert.equal(ch.status, "purged");
  assert.equal(ch.email, null);
});

test("a case whose mapping row is absent stops the pull rather than reading as purged", async () => {
  const c2 = await newCase({ email: "fictional.absent@wisc.edu" });
  await sql(`DELETE FROM identity.submitter_identities WHERE case_id = $1`, [c2.caseId]);
  const res = await pull();
  assert.equal(res.ok, false, JSON.stringify(res));
  assert.equal((res.changes || []).find((x) => x.caseKey === c2.caseId), undefined, "the absent mapping is not served as purged");
});
