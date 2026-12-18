/* Platform-admin access, instance side (multi-campus Phase 2, W8; narrowed by
 * Nicholas's ruling of 7 December 2026 on confidentiality finding F-1). A named
 * admin from the campus config signs in by a one-time emailed link and reads the
 * instance's aggregate information only — the counts, totals and service figures
 * named in PLATFORM_AGGREGATE_ACTIONS — never a record about a person or a case,
 * and changes nothing. Session starts are audited under their own name. Removal
 * from the config ends access at once. The request door answers the same for an
 * address it does not list, so the list cannot be probed. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, loadApp, api, setTestEnv, seed } from "./helpers.mjs";

let db1, tx, platform;
const PAT = { name: "Pat Platform", email: "pat.platform@example.edu" };
let platformCookie = "";

before(async () => {
  db1 = await freshDatabase();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  platform = await import("../netlify/lib/domain/platform.mjs");
  platform.setPlatformAdminsForTest([PAT]);
  await loadApp();
  setTestEnv();
  await seed();
});
after(async () => { await db1.close(); await closeAdmin(); });

test("the request door answers alike for listed and unlisted addresses; only the listed one is mailed a link", async () => {
  const listed = await api("platform.request", { email: PAT.email });
  const unlisted = await api("platform.request", { email: "mallory@example.edu" });
  assert.deepEqual(listed, unlisted);
  assert.equal(listed.ok, true);
  const tokens = await sql(`SELECT admin_email FROM platform_tokens`);
  assert.deepEqual(tokens.map((t) => t.admin_email), [PAT.email]);
  const mail = await sql(`SELECT kind, render_spec FROM outbound_messages WHERE kind = 'platform_signin'`);
  assert.equal(mail.length, 1);
  assert.ok(String(mail[0].render_spec.vars.signin_link).includes("/platform/?token="));
});

test("the link exchanges once for a session; the session cannot write, and its old whole-visibility reads are refused", async () => {
  const mail = await sql(`SELECT render_spec FROM outbound_messages WHERE kind = 'platform_signin'`);
  const token = new URL(mail[0].render_spec.vars.signin_link).searchParams.get("token");
  const exchanged = await api("platform.exchange", { token });
  assert.equal(exchanged.ok, true, JSON.stringify(exchanged).slice(0, 200));
  assert.equal(exchanged.name, PAT.name);
  const setCookie = (exchanged.setCookies || []).find((c) => c.startsWith("__Host-spill_platform="));
  assert.ok(setCookie, "a platform cookie is set");
  platformCookie = setCookie.split(";")[0];
  const again = await api("platform.exchange", { token });
  assert.equal(again.ok, false, "the link is one use");
  const me = await api("platform.me", {}, { cookie: platformCookie });
  assert.deepEqual({ name: me.name, email: me.email }, PAT);
  const queue = await api("coord.queue", { tab: "active" }, { cookie: platformCookie });
  assert.equal(queue.ok, false, "the case queue is a record read, refused since the F-1 ruling");
  assert.equal(queue.code, "perm.denied");
  const write = await api("coord.screen", { caseId: "00000000-0000-0000-0000-000000000000", version: 1 }, { cookie: platformCookie });
  assert.equal(write.ok, false);
  assert.equal(write.code, "perm.denied");
  const signinAudit = await sql(`SELECT details FROM audit_log WHERE action = 'platform.signin'`);
  assert.equal(signinAudit.length, 1);
  assert.equal(signinAudit[0].details.name, PAT.name);
});

test("a case read is refused, and nothing is viewed or recorded as viewed", async () => {
  await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref)
             VALUES ('SPILL-TEST-1', '2026-27', 'cleared', NOW(), 'ref-test') ON CONFLICT (spill_id) DO NOTHING`);
  const cases = await sql(`SELECT id FROM cases ORDER BY received_at LIMIT 1`);
  assert.ok(cases.length, "a case exists");
  const view = await api("coord.case", { caseId: cases[0].id }, { cookie: platformCookie });
  assert.equal(view.ok, false, JSON.stringify(view).slice(0, 200));
  assert.equal(view.code, "perm.denied");
  const audits = await sql(`SELECT details FROM audit_log WHERE action = 'platform.case_viewed' AND target_id = $1`, [cases[0].id]);
  assert.equal(audits.length, 0, "no view happened, so no view is audited");
  const events = await sql(`SELECT actor_kind, details FROM case_events WHERE case_id = $1 AND event = 'case_viewed'`, [cases[0].id]);
  assert.equal(events.filter((e) => e.actor_kind === "platform").length, 0);
});

test("the aggregate reads still answer under a platform session", async () => {
  for (const name of ["ops.metrics", "ops.health", "ops.opens", "feedback.summary", "reminders.summary"]) {
    const r = await api(name, {}, { cookie: platformCookie });
    assert.equal(r.ok, true, `${name} should answer: ${JSON.stringify(r).slice(0, 200)}`);
  }
});

test("every aggregate read leaves a per-read record, and a refused read leaves none", async () => {
  await sql(`DELETE FROM audit_log WHERE action = 'platform.read'`);
  for (const name of ["ops.metrics", "ops.health"]) {
    const r = await api(name, {}, { cookie: platformCookie });
    assert.equal(r.ok, true, `${name} should answer`);
  }
  const refused = await api("coord.case", { caseId: "00000000-0000-0000-0000-000000000000" }, { cookie: platformCookie });
  assert.equal(refused.ok, false);
  const rows = await sql(`SELECT details FROM audit_log WHERE action = 'platform.read'`);
  assert.equal(rows.length, 2, "one record per aggregate read, and none for the refused read");
  assert.deepEqual(rows.map((r) => r.details.read).sort(), ["ops.health", "ops.metrics"]);
  for (const r of rows) {
    assert.equal(r.details.name, PAT.name, "the record names the admin whose session read");
    assert.ok(r.details.session, "the record names the session");
  }
});

test("reads about a person or a case are refused across the families", async () => {
  const refused = [
    "coord.queue", "coord.case", "coord.caseHistory", "coord.email", "lead.list", "lead.case", "lead.log",
    "applicants.list", "applicants.detail", "applicants.overview", "member.person", "member.pipeline",
    "held.list", "held.view", "ops.audit", "ops.signins", "ops.queue", "purge.preview", "purge.ledger",
    "work.today", "people.directory", "concern.list", "rights.list", "editor.state", "portal.content", "me",
  ];
  for (const name of refused) {
    const r = await api(name, { caseId: "00000000-0000-0000-0000-000000000000" }, { cookie: platformCookie });
    assert.equal(r.ok, false, `${name} should be refused`);
    assert.equal(r.code, "perm.denied", `${name} should be refused as perm.denied, got ${r.code}`);
  }
});

test("removal from the config ends access at once, and sign-out revokes", async () => {
  platform.setPlatformAdminsForTest([]);
  const me = await api("platform.me", {}, { cookie: platformCookie });
  assert.equal(me.ok, false);
  const queue = await api("coord.queue", { tab: "active" }, { cookie: platformCookie });
  assert.equal(queue.ok, false);
  platform.setPlatformAdminsForTest([PAT]);
  const back = await api("platform.me", {}, { cookie: platformCookie });
  assert.equal(back.ok, true, "still listed again, the live session reads once more");
  const out = await api("platform.signout", {}, { cookie: platformCookie });
  assert.equal(out.ok, true);
  const gone = await api("platform.me", {}, { cookie: platformCookie });
  assert.equal(gone.ok, false);
});

test("one link exchanged twice at once mints exactly one session (security verification S8)", async () => {
  await api("platform.request", { email: PAT.email });
  const mails = await sql(`SELECT render_spec FROM outbound_messages WHERE kind = 'platform_signin' ORDER BY created_at DESC`);
  const link = String(mails[0].render_spec.vars.signin_link);
  const token = new URL(link).searchParams.get("token");
  assert.ok(token, "the mailed link carries its token");
  const before = (await sql(`SELECT COUNT(*)::int AS n FROM platform_sessions`))[0].n;
  const both = await Promise.all([api("platform.exchange", { token }), api("platform.exchange", { token })]);
  assert.equal(both.filter((r) => r.ok).length, 1, "exactly one of the two exchanges succeeds");
  const after = (await sql(`SELECT COUNT(*)::int AS n FROM platform_sessions`))[0].n;
  assert.equal(after - before, 1, "exactly one session was minted");
});
