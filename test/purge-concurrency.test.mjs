/* Identity-mapping purge (preview, blockers, execution, what stops working, no re-creation) and
 * concurrency (simultaneous approvals and sends never duplicate an offer or a final email). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, cookieValue } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, caseReadyToSend, RC } from "./flow.mjs";

let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

test("approving the same offers twice at once dispatches each offer exactly once; another coordinator is refused", async () => {
  const c = await newCase();
  await screenAndClear(c.caseId);
  const rc1 = await sessionFor(RC);
  const rc2 = await sessionFor("sam.okafor@example.org");
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc1 });
  let d = await caseDetail(c.caseId, rc1);
  await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: rec.candidates.slice(0, 5).map((x) => x.personId) }, { cookie: rc1 });
  d = await caseDetail(c.caseId, rc1);
  const ids = d.assignments.map((a) => a.id);
  // A double press by the person working on it, and the same press by a coordinator who isn't (claims.mjs).
  const [a, b, other] = await Promise.all([
    api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: ids }, { cookie: rc1 }),
    api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: ids }, { cookie: rc1 }),
    api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: ids }, { cookie: rc2 }),
  ]);
  assert.equal(other.code, "claim.required", JSON.stringify(other));
  assert.equal([a, b].filter((r) => r.ok).length, 1, JSON.stringify([a, b]));
  assert.equal([a, b].find((r) => !r.ok).code, "version.conflict");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer'`, [c.caseId]))[0].n, 5);
});

test("simultaneous final sends queue one email; the package cannot be sent twice", async () => {
  const c = await caseReadyToSend();
  const rc1 = await sessionFor(RC);
  const rc2 = await sessionFor("sam.okafor@example.org");
  const d = await caseDetail(c.caseId, rc1);
  const results = await Promise.all([rc1, rc2, rc1].map((ck) => api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: ck })));
  assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
  await drain();
  assert.equal(outbox.filter((m) => m.to === c.email && m.subject.startsWith("Your Badger SPILL responses")).length, 1);
  S.sent = c;
});

test("purge preview: default selection is completed, non-escalated SPILLs; open ones are blocked with reasons", async () => {
  const open = await newCase({ email: "fictional.stillopen@wisc.edu" });
  S.open = open;
  const av = await sessionFor("avery.chen@example.org");
  const p = await api("purge.preview", { selection: {} }, { cookie: av });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.ok(p.items.some((i) => i.spillId === S.sent.spillId && !i.blockers.length));
  const byId = await api("purge.preview", { selection: { caseIds: [open.caseId] } }, { cookie: av });
  assert.ok(byId.items[0].blockers.includes("workflow still open"));
  assert.ok(byId.linksAndSessions >= 0);
  assert.equal((await api("purge.preview", { selection: {} }, { cookie: await sessionFor(RC) })).code, "perm.denied", "coordinators cannot purge");
  S.preview = p;
});

test("purge execution: exact confirmation, stale preview refused, mapping and links gone, nothing recreates it", async () => {
  const av = await sessionFor("avery.chen@example.org");
  // The SPILLer has a live private session before the purge.
  const f = outbox.find((m) => m.to === S.sent.email && m.subject.startsWith("Your Badger SPILL responses"));
  const token = /#t=([A-Za-z0-9_-]+)/.exec(f.text)[1];
  const ex = await api("recipient.exchange", { token });
  const rck = cookieValue(ex.setCookies, "__Host-spill_rcpt");
  assert.equal((await api("recipient.view", {}, { cookie: rck })).ok, true);
  const wrong = await api("purge.execute", { selection: S.preview.selection, previewHash: S.preview.previewHash, confirm: "purge it" }, { cookie: av });
  assert.equal(wrong.code, "purge.confirm_mismatch");
  const stale = await api("purge.execute", { selection: S.preview.selection, previewHash: "0".repeat(64), confirm: S.preview.confirmPhrase }, { cookie: av });
  assert.equal(stale.code, "purge.preview_stale");
  const r = await api("purge.execute", { selection: S.preview.selection, previewHash: S.preview.previewHash, confirm: S.preview.confirmPhrase, note: "fictional test" }, { cookie: av });
  assert.equal(r.ok, true, JSON.stringify(r));
  const ident = (await sql(`SELECT * FROM identity.submitter_identities WHERE case_id = $1`, [S.sent.caseId]))[0];
  assert.equal(ident.email_enc, null);
  assert.equal(ident.salt, null);
  // Case content and history are kept; a non-identifying purge record exists.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses r JOIN assignments a ON a.id = r.assignment_id WHERE a.case_id = $1`, [S.sent.caseId]))[0].n, 3);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM identity_tombstones WHERE case_id = $1`, [S.sent.caseId]))[0].n, 1);
  // Existing link and session stop working; renewals and lost-link requests reach nobody.
  assert.equal((await api("recipient.view", {}, { cookie: rck })).ok, false);
  assert.equal((await api("recipient.exchange", { token })).code, "link.revoked");
  await drain();   // flush anything queued before the purge (e.g. the open case's confirmation)
  const before = outbox.length;
  await api("recipient.renew", { token });
  await api("recipient.lost", { email: S.sent.email, captchaToken: "ok" });
  await drain();
  assert.deepEqual(outbox.slice(before).map((m) => `${m.subject} -> ${m.to}`), [], "no identity-dependent email after purge");
  // The coordinator sees "Identity mapping purged", not an address.
  const rc = await sessionFor(RC);
  assert.equal((await api("coord.identity", { caseId: S.sent.caseId }, { cookie: rc })).code, "identity.purged");
  // Identity Sync sees the purge and the tombstone; a restore that brings the row back is re-purged.
  const pull = await service("identity.pull", { cursor: null }, SERVICE.identity);
  const row = pull.changes.find((x) => x.spillId === S.sent.spillId);
  assert.equal(row.status, "purged");
  assert.equal(row.email, null);
  const tombs = await service("identity.tombstones", {}, SERVICE.identity);
  assert.ok(tombs.purged.some((t) => t.spillId === S.sent.spillId));
  await sql(`UPDATE identity.submitter_identities SET email_enc = 'k1.restored.ciphertext.tag', salt = 'restored', purged_at = NULL WHERE case_id = $1`, [S.sent.caseId]);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { enforceTombstones, storeIdentity, prepareIdentity } = await import("../netlify/lib/identity.mjs");
  assert.equal(await tx((t) => enforceTombstones(t)), 1);
  assert.equal((await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [S.sent.caseId]))[0].email_enc, null);
  await assert.rejects(() => tx((t) => storeIdentity(t, S.sent.caseId, prepareIdentity("someone@wisc.edu"))), /purged/i);
});

test("after a restore from an older backup, the ledger reapplies the purge before the site reopens", { skip: !process.env.SPILL_TEST_PG }, async () => {
  const { execFileSync } = await import("node:child_process");
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  // Simulate a backup taken before the purge: mapping present, tombstone and purge record absent.
  await sql(`DELETE FROM identity_tombstones WHERE case_id = $1`, [S.sent.caseId]);
  await sql(`UPDATE identity.submitter_identities SET email_enc = 'k1.restored.ciphertext.tag', salt = 'restored', purged_at = NULL WHERE case_id = $1`, [S.sent.caseId]);
  const ledger = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ledger-")), "ledger.json");
  fs.writeFileSync(ledger, JSON.stringify({ purges: [{ purgeId: "x", spillIds: [S.sent.spillId] }] }));
  const url = process.env.SPILL_TEST_PG.replace(/\/postgres$/, `/${db.name}`);
  const dry = JSON.parse(execFileSync(process.execPath, ["ops/reapply-purges.mjs", "--ledger", ledger], { env: { ...process.env, SPILL_DATABASE_URL: url }, encoding: "utf8" }));
  assert.deepEqual(dry.toPurge, [S.sent.spillId]);
  assert.equal((await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [S.sent.caseId]))[0].email_enc !== null, true, "dry run changed nothing");
  const done = JSON.parse(execFileSync(process.execPath, ["ops/reapply-purges.mjs", "--ledger", ledger, "--apply"], { env: { ...process.env, SPILL_DATABASE_URL: url }, encoding: "utf8" }));
  assert.equal(done.applied, true);
  assert.equal((await sql(`SELECT email_enc FROM identity.submitter_identities WHERE case_id = $1`, [S.sent.caseId]))[0].email_enc, null);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM identity_tombstones WHERE case_id = $1`, [S.sent.caseId]))[0].n, 1);
});
