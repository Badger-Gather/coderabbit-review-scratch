/* The Badger SPILL AI Policy: a Student Supporter who hasn't agreed to the current version can't accept an
 * offer; agreeing needs the tick, the version shown and the understanding check passed first; the agreement
 * goes to the intranet by subject (never for a fictional person) and is marked once the intranet records
 * it. The confidentiality gate (CAIQ 28, 15 November 2026) stood behind this one at the same
 * points until it was retired on 4 December 2026; the sync test below plants one of its recorded
 * agreements directly to prove it still never travels. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, screenAndClear, offer } from "./flow.mjs";
import { AI_POLICY } from "../site/shared/ai-policy.mjs";
import { CONFIDENTIALITY } from "../site/shared/confidentiality.mjs";
import { DEFAULT_AI_CHECK_QUESTIONS } from "../site/shared/ai-check.mjs";

/* The seeded check's right answers, from the questions themselves (test/ai-policy-check.test.mjs
 * covers the check in full). */
const rightAnswers = () => Object.fromEntries(DEFAULT_AI_CHECK_QUESTIONS.map((q) => [q.id, q.options.filter((o) => o.correct).map((o) => o.id)]));

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

test("the policy carries the intranet's version and hash", () => {
  assert.equal(AI_POLICY.docId, "spill-ai-use");
  assert.match(AI_POLICY.intranetSha256, /^[0-9a-f]{64}$/);
  assert.ok(AI_POLICY.sections.length >= 6);
});

test("a supporter who hasn't agreed can't accept; agreeing needs the tick and the current version", async () => {
  const c = await newCase({ email: "fictional.aipolicy@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 1);
  const a = asg[0];
  await sql(`DELETE FROM policy_acceptances WHERE person_id = $1`, [a.person_id]);
  const ck = await sessionFor(a.email);

  const me = await api("me", {}, { cookie: ck });
  assert.equal(me.aiPolicy.agreed, false, "the portal knows to ask");
  const refused = await api("supporter.accept", { id: a.id }, { cookie: ck });
  assert.equal(refused.code, "policy.ai_required");

  assert.equal((await api("policy.aiAgree", { version: AI_POLICY.version }, { cookie: ck })).code, "policy.ai_confirm");
  assert.equal((await api("policy.aiAgree", { version: "0.9", agreed: true }, { cookie: ck })).code, "policy.ai_changed");
  // The understanding check comes first (12 November 2026): no pass, no agreement.
  assert.equal((await api("policy.aiAgree", { version: AI_POLICY.version, agreed: true }, { cookie: ck })).code, "policy.ai_check_required");
  const chk = await api("policy.aiCheck", { answers: rightAnswers() }, { cookie: ck });
  assert.equal(chk.passed, true, JSON.stringify(chk));
  const ok = await api("policy.aiAgree", { version: AI_POLICY.version, agreed: true }, { cookie: ck });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.agreed, true);
  const again = await api("policy.aiAgree", { version: AI_POLICY.version, agreed: true }, { cookie: ck });
  assert.equal(again.ok, true, "agreeing twice is harmless");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM policy_acceptances WHERE person_id = $1 AND doc_id = $2`, [a.person_id, AI_POLICY.docId]))[0].n, 1);

  // The AI Policy's agreement alone suffices: the confidentiality agreement that once stood
  // behind this one (CAIQ 28) was retired on 4 December 2026 — there is no second agreement.
  const accepted = await api("supporter.accept", { id: a.id }, { cookie: ck });
  assert.equal(accepted.ok, true, JSON.stringify(accepted));
});

test("agreements go to the intranet by subject, fictional people never, and are marked once recorded", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { pushToIntranet } = await import("../netlify/lib/domain/ai-policy.mjs");
  const person = (await sql(`SELECT person_id FROM policy_acceptances ORDER BY id LIMIT 1`))[0].person_id;
  // Seeded people stand in for intranet accounts in tests; as testing mode's fictional people they are 'fixture'.
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id IN (SELECT person_id FROM policy_acceptances)`);
  let sent = [];
  const fake = async (rows) => { sent = rows; return { results: rows.map((r) => ({ ref: r.ref, outcome: "recorded" })) }; };
  let r = await tx((t) => pushToIntranet(t, fake));
  assert.equal(r.pushed, 0, "fictional people never reach the intranet");

  await sql(`UPDATE people SET account_kind = 'intranet', intranet_subject = 'sub_test_policy' WHERE id = $1`, [person]);
  // A recorded confidentiality agreement for the same person (that agreement was retired on
  // 4 December 2026; its recorded rows stand in policy_acceptances): it must never be offered
  // to the intranet — only the AI Policy's own agreements travel.
  await sql(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [person, CONFIDENTIALITY.docId, CONFIDENTIALITY.version, CONFIDENTIALITY.docSha256]);
  const refusing = async () => { throw Object.assign(new Error("refused"), { code: "auth.intranet_unavailable" }); };
  await assert.rejects(tx((t) => pushToIntranet(t, refusing)));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM policy_acceptances WHERE person_id = $1 AND doc_id = $2 AND intranet_synced_at IS NULL`, [person, AI_POLICY.docId]))[0].n, 1, "a refusal leaves it waiting");

  r = await tx((t) => pushToIntranet(t, fake));
  assert.equal(r.recorded, 1);
  assert.deepEqual(Object.keys(sent[0]).sort(), ["acceptedAt", "docId", "kind", "ref", "sha256", "sub", "version"], "only these cross");
  assert.equal(sent[0].kind, "recorded-evidence", "an agreement crosses as recorded evidence (§12, policy-revisions-v1)");
  assert.equal(sent[0].sub, "sub_test_policy");
  assert.ok(sent.every((row) => row.docId === AI_POLICY.docId), "only the AI Policy's agreements are offered");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM policy_acceptances WHERE person_id = $1 AND doc_id = 'spill-confidentiality' AND intranet_synced_at IS NULL`, [person]))[0].n, 1,
    "the recorded confidentiality agreement stays here, unsynced, as it always did");
  r = await tx((t) => pushToIntranet(t, fake));
  assert.equal(r.pushed, 0, "sent once");
});

/* The other way (contract §12, from 17 October 2026): an agreement made on Connect arrives on the Person and clears the
 * policy on SPILL, only for the version SPILL shows with its hash; it isn't sent back, and nothing removes one. */
test("an agreement made on Connect clears it on SPILL: the current version only, never sent back, never removed", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { agreement, pushToIntranet } = await import("../netlify/lib/domain/ai-policy.mjs");
  const base = { sub: "sub_fictional_connect_policy", email: "fictional.connectpolicy@wisc.edu", name: "Fictional Connect Agreer", active: true,
    spillRoles: ["SPILL Student Supporter"] };
  const apply = (extra) => tx((t) => applyIntranetPerson(t, { ...base, ...extra }));
  const agreed = async (id) => tx((t) => agreement(t, id));
  const now = new Date().toISOString();

  const { person } = await apply({});
  assert.equal((await agreed(person.id)).agreed, false, "a Connect that doesn't send the field changes nothing");
  for (const spillAiPolicy of [null, "yes", { version: "0.1", sha256: AI_POLICY.intranetSha256, acceptedAt: now },
    { version: AI_POLICY.version, sha256: "0".repeat(64), acceptedAt: now }, { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, acceptedAt: "not a time" },
    { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, acceptedAt: "2099-01-01T00:00:00.000Z" }]) {
    await apply({ spillAiPolicy });
    assert.equal((await agreed(person.id)).agreed, false, `ignored: ${JSON.stringify(spillAiPolicy)}`);
  }

  const at = "2026-10-16T15:04:05.000Z";
  await apply({ spillAiPolicy: { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, acceptedAt: at } });
  const a = await agreed(person.id);
  assert.equal(a.agreed, true);
  assert.equal(a.onIntranet, true, "held on Connect already");
  assert.equal(new Date(a.at).toISOString(), at, "at Connect's time");
  const logged = await sql(`SELECT details FROM audit_log WHERE action = 'policy.ai_agreed' AND target_id = $1`, [person.id]);
  assert.equal(logged.length, 1);
  assert.equal(logged[0].details.on, "connect");

  let sent = [];
  await tx((t) => pushToIntranet(t, async (rows) => { sent = rows; return { results: [] }; }));
  assert.ok(!sent.some((r) => r.sub === base.sub), "never sent back to Connect");

  await apply({ spillAiPolicy: { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, acceptedAt: at } });
  await apply({ spillAiPolicy: null });
  assert.equal((await agreed(person.id)).agreed, true, "null (a new version, or none on Connect) never removes one");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'policy.ai_agreed' AND target_id = $1`, [person.id]))[0].n, 1, "recorded once");

  // Agreed on SPILL, not yet sent: Connect saying it holds one marks it as held there, without a second record.
  const other = (await apply({ sub: "sub_fictional_connect_policy_2", email: "fictional.connectpolicy2@wisc.edu" })).person;
  await sql(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256) VALUES ($1, $2, $3, $4)`, [other.id, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256]);
  assert.equal((await agreed(other.id)).onIntranet, false);
  await apply({ sub: "sub_fictional_connect_policy_2", email: "fictional.connectpolicy2@wisc.edu",
    spillAiPolicy: { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, acceptedAt: now } });
  assert.equal((await agreed(other.id)).onIntranet, true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'policy.ai_agreed' AND target_id = $1`, [other.id]))[0].n, 0);
});
