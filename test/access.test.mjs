/* Role and assignment isolation, confidential-role confirmation, account revocation, and signed
 * service requests. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, service, SERVICE, setSettingRaw, personId } from "./helpers.mjs";
import { newCase, screenAndClear, offer, RC } from "./flow.mjs";

let db; let C; let asg;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  C = await newCase();
  await screenAndClear(C.caseId);
  asg = await offer(C.caseId, 5);
});
after(async () => { await db.close(); await closeAdmin(); });

test("a supporter sees only their own assignment, and only the screened text", async () => {
  const [mine, theirs] = asg;
  const ck = await sessionFor(mine.email);
  const own = await api("supporter.assignment", { id: mine.id }, { cookie: ck });
  assert.equal(own.ok, true);
  assert.ok(own.message.length > 10);
  const other = await api("supporter.assignment", { id: theirs.id }, { cookie: ck });
  assert.equal(other.code, "assignment.not_found");
  const accept = await api("supporter.accept", { id: theirs.id }, { cookie: ck });
  assert.equal(accept.code, "assignment.not_yours");
  for (const action of ["coord.case", "coord.queue", "coord.identity", "lead.list", "member.pipeline", "purge.preview", "editor.state", "ops.health"]) {
    const r = await api(action, { caseId: C.caseId, scope: "site" }, { cookie: ck });
    assert.equal(r.code, "perm.denied", `${action} must be refused for a supporter`);
  }
});

test("technical administrator, membership coordinator and content editor never reach case content", async () => {
  for (const email of ["taylor.brooks@example.org", "morgan.lee@example.org", "casey.kim@example.org"]) {
    const ck = await sessionFor(email);
    for (const action of ["coord.case", "coord.identity", "lead.case", "coord.queue"]) {
      const r = await api(action, { caseId: C.caseId }, { cookie: ck });
      assert.equal(r.code, "perm.denied", `${email} ${action}`);
    }
  }
  // The tech admin's queue view carries no address and no body.
  const q = await api("ops.queue", {}, { cookie: await sessionFor("taylor.brooks@example.org") });
  assert.equal(q.ok, true);
  const dump = JSON.stringify(q);
  assert.equal(dump.includes("@wisc.edu"), false);
  assert.equal(/html|text_body|render_spec/.test(dump), false);
});

test("an intranet member with no SPILL role cannot use the portal", async () => {
  const r = await api("me", {}, { cookie: await sessionFor("kai.outsider@example.org") });
  assert.equal(r.code, "auth.no_spill_access");
});

test("a confidential role assigned on the intranet waits until an Associate Director (or a master admin) confirms it", async () => {
  const rowan = await sessionFor("rowan.pending@example.org");
  const me = await api("me", {}, { cookie: rowan });
  assert.equal(me.ok, true);
  assert.deepEqual(me.pendingRoles, ["response_coordinator"]);
  assert.equal((await api("coord.queue", {}, { cookie: rowan })).code, "perm.denied");
  // The retired setup secret confirmed only the first Associate Director, never a Response
  // Coordinator; the route itself is gone now (28 November 2026), and confirms nobody.
  const boot = await api("roles.bootstrap", { role: "response_coordinator", secret: "x".repeat(40) }, { cookie: rowan });
  assert.equal(boot.code, "not_found");
  // A Response Coordinator no longer confirms another, and nobody confirms themselves; an Associate Director does.
  const rowanId = await personId("rowan.pending@example.org");
  const taylorId = await personId("taylor.brooks@example.org");
  const toConfirm = async (cookie) => (await api("work.today", {}, { cookie })).items.filter((x) => x.kind === "roles.confirm").map((x) => x.key);
  // The Operations Coordinator's confirmation stands on the same Today list since the owner's
  // grant of 6 December 2026 gave that role the confidential case queue.
  assert.deepEqual((await toConfirm(await sessionFor("priya.natarajan@example.org"))).sort(), [`role:${rowanId}:response_coordinator`, `role:${taylorId}:operations_coordinator`].sort(), "on an Associate Director's Today");
  assert.deepEqual(await toConfirm(await sessionFor(RC)), [], "not on a Response Coordinator's");
  assert.deepEqual(await toConfirm(rowan), []);
  assert.equal((await api("ops.roles.decide", { personId: rowanId, role: "response_coordinator", decision: "confirm" }, { cookie: await sessionFor(RC) })).code, "perm.denied");
  assert.equal((await api("ops.roles.decide", { personId: rowanId, role: "response_coordinator", decision: "confirm" }, { cookie: rowan })).code, "perm.denied");
  const ok = await api("ops.roles.decide", { personId: rowanId, role: "response_coordinator", decision: "confirm" }, { cookie: await sessionFor("priya.natarajan@example.org") });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal((await api("coord.queue", {}, { cookie: rowan })).ok, true);
});

test("nobody confirms their own role, however their id is spelt", async () => {
  const priya = await personId("priya.natarajan@example.org");
  await sql(`INSERT INTO role_confirmations (person_id, role, status) VALUES ($1, 'response_coordinator', 'pending')`, [priya]);
  const ck = await sessionFor("priya.natarajan@example.org");
  const hex = priya.replace(/-/g, "");
  for (const spelt of [priya, priya.toUpperCase(), `{${priya}}`, hex, `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 24)}-${hex.slice(24, 28)}-${hex.slice(28)}`]) {
    const r = await api("ops.roles.decide", { personId: spelt, role: "response_coordinator", decision: "confirm" }, { cookie: ck });
    assert.equal(r.code, "perm.denied", spelt);
    assert.match(r.message, /your own role/);
  }
  assert.equal((await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [priya]))[0].status, "pending");
  await sql(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [priya]);
});

test("deactivation on the intranet ends sessions and removes access at once; an address change keeps the person", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const target = asg[2];
  const ck = await sessionFor(target.email);
  assert.equal((await api("supporter.assignments", {}, { cookie: ck })).ok, true);
  const p = (await sql(`SELECT * FROM people WHERE id = $1`, [target.person_id]))[0];
  // Address change: same subject, new address, same person row and SSID.
  await tx((t) => applyIntranetPerson(t, { sub: p.intranet_subject, email: "renamed.supporter@example.org", aliases: [p.email], name: p.name, spillRoles: p.intranet_roles, active: true }));
  const after = (await sql(`SELECT p.id, p.email, s.ssid FROM people p JOIN supporters s ON s.person_id = p.id WHERE p.intranet_subject = $1`, [p.intranet_subject]));
  assert.equal(after.length, 1);
  assert.equal(after[0].id, p.id);
  assert.equal(after[0].email, "renamed.supporter@example.org");
  // Deactivation.
  await tx((t) => applyIntranetPerson(t, { sub: p.intranet_subject, email: "renamed.supporter@example.org", name: p.name, spillRoles: p.intranet_roles, active: false }));
  const r = await api("supporter.assignments", {}, { cookie: ck });
  assert.equal(r.ok, false);
  assert.ok(["auth.expired", "auth.no_spill_access"].includes(r.code), r.code);
  const rec = await api("coord.recommend", { caseId: C.caseId }, { cookie: await sessionFor(RC) });
  assert.equal(rec.candidates.some((c) => c.personId === p.id), false, "inactive account is not matchable");
});

test("signed service requests: bad signature, replayed nonce, wrong scope and unknown op are refused alike", async () => {
  assert.equal((await service("ping", {}, SERVICE.sync)).ok, true);
  assert.equal((await service("ping", {}, SERVICE.sync, { tamper: true })).status, 401);
  const fixedNonce = "replayednonce0000000001";
  assert.equal((await service("ping", {}, SERVICE.sync, { nonce: fixedNonce })).ok, false, "signature covers the nonce, so a swapped nonce fails");
  assert.equal((await service("mail.claim", {}, SERVICE.sync)).status, 401, "sync key cannot claim mail");
  assert.equal((await service("identity.pull", {}, SERVICE.mail)).status, 401, "mail key cannot read identity rows");
  assert.equal((await service("no.such.op", {}, SERVICE.sync)).status, 401);
  // A true replay: the same signed request twice.
  const { handle } = await import("../netlify/lib/router.mjs");
  const { signHeaders } = await import("../netlify/lib/service-auth.mjs");
  const raw = JSON.stringify({ op: "ping" });
  const h = signHeaders({ keyId: SERVICE.sync.id, secret: SERVICE.sync.secret, path: "/api/service", body: raw });
  const send = () => handle(new Request("http://localhost:8888/api/service", { method: "POST", headers: { "content-type": "application/json", ...h }, body: raw }));
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 401);
});
