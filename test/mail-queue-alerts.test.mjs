/* The owner, 11 October 2026: the mail queue's Send All and Cancel All, each action answering with the rows it changed
 * (no reload), an email's ID opening the email itself (and one about a SPILL only for someone who may read SPILLs), Held
 * Mail's Discard All; and the alerts when mail stops going out or SPILLs can't be sent (lib/domain/alerts.mjs).
 * Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, get, setSettingRaw, sessionFor, drain, service, SERVICE } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
let ops;
let rc;
let supporter;
const TECH = "taylor.brooks@example.org";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  ops = await sessionFor(TECH);
  rc = await sessionFor(RC);
  supporter = await sessionFor("alex.moreno@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);
const person = async (email) => (await sql(`SELECT id FROM people WHERE email = $1`, [email]))[0].id;
async function queued(kind, { held = false, later = true, tag = Math.random().toString(36).slice(2) } = {}) {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const morgan = await person("morgan.lee@example.org");
  const q = await inTx((t) => enqueue(t, { kind, dedupeKey: `fictional:${kind}:${tag}`, recipient: { kind: "person", ref: morgan }, vars: {},
    notBefore: later ? new Date(Date.now() + 3 * 86400000) : null }));
  if (held) await sql(`UPDATE outbound_messages SET status = 'held', held_at = NOW() WHERE id = $1`, [q.id]);
  return q.id;
}
const row = async (id) => (await sql(`SELECT * FROM outbound_messages WHERE id = $1`, [id]))[0];

/* ---------------------------------------------------------------- the mail queue */

test("Send All: every listed email still queued is due now; a held one is NOT released (workflow review S2: held.release is the one release path)", async () => {
  const a = await queued("applications_digest");
  const b = await queued("applications_digest", { held: true });
  const done = await queued("applications_digest");
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE id = $1`, [done]);
  const r = await api("ops.mail.sendNow", { ids: [a, b, done, "om 0000000000"] }, { cookie: ops });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.sent, 1);
  assert.equal(r.released, 0);
  assert.deepEqual(r.messages.map((m) => m.id).sort(), [a, b, done].sort(), "the rows asked about, as they are now");
  const ma = await row(a);
  assert.equal(ma.status, "queued");
  assert.ok(new Date(ma.not_before) <= new Date(), "due now");
  const mb = await row(b);
  assert.equal(mb.status, "held", "a held email named by ID stays held");
  assert.equal(mb.released_by, null, "and says nobody released it");
  assert.equal((await row(done)).status, "cancelled", "a cancelled email stays cancelled");
  assert.equal((await api("ops.mail.sendNow", { ids: [a] }, { cookie: supporter })).code, "perm.denied");
});

test("Cancel All skips a final response and says so, and never cancels held mail by ID (workflow review S2: held.discard is its path); one Cancel answers with its row", async () => {
  const a = await queued("applications_digest");
  const b = await queued("applications_digest", { held: true });
  const fr = await queued("final_response");
  const r = await api("ops.mail.cancel", { ids: [a, b, fr] }, { cookie: ops });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.cancelled, 1);
  assert.equal(r.skipped, 1);
  assert.equal((await row(fr)).status, "queued", "a final response is stopped only from its SPILL");
  assert.equal((await row(b)).status, "held", "a held email named by ID stays held");
  assert.equal((await api("ops.mail.cancel", { id: b }, { cookie: ops })).code, "request.invalid", "one Cancel by ID refuses held mail too");
  const c = await queued("applications_digest");
  const one = await api("ops.mail.cancel", { id: c }, { cookie: ops });
  assert.equal(one.ok, true);
  assert.equal(one.messages.length, 1);
  assert.equal(one.messages[0].status, "cancelled");
  assert.equal((await api("ops.mail.cancel", { id: fr }, { cookie: ops })).code, "request.invalid");
});

test("an email's ID opens the email; one about a SPILL only for someone who may read SPILLs; looking changes nothing", async () => {
  const id = await queued("applications_digest", { later: false });
  let v = await api("ops.mail.view", { id }, { cookie: ops });
  assert.equal(v.ok, true, JSON.stringify(v).slice(0, 300));
  assert.equal(v.preview.id, id);
  assert.equal(v.preview.status, "queued");
  assert.ok(v.preview.subject && v.preview.html.includes("<"), "drawn as it arrives");
  await drain();
  v = await api("ops.mail.view", { id }, { cookie: ops });
  assert.equal(v.preview.status, "sent");
  assert.ok(v.preview.sentAt);
  assert.ok(!/\{\{\s*[a-z_]+_link\s*\}\}/.test(v.preview.html), "a link dropped once sent shows the placeholder, not {{…}}");

  // A SPILL's own emails: the SPILLer's confirmation, and a supporter's offer still waiting to go.
  const c = await newCase({ email: "fictional.view@wisc.edu" });
  const receipt = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 ORDER BY created_at LIMIT 1`, [c.caseId]))[0].id;
  const refused = await api("ops.mail.view", { id: receipt }, { cookie: ops });
  assert.equal(refused.code, "mail.case_content");
  assert.equal((await api("ops.queue", { id: receipt }, { cookie: ops })).messages[0].about_spill, true, "the queue says which IDs won't open");
  assert.equal((await api("ops.mail.view", { id }, { cookie: supporter })).code, "perm.denied", "the mail queue is not a supporter's to open");
  assert.equal((await api("ops.mail.view", { id }, { cookie: rc })).ok, true, "a Response Coordinator opens it since the sunset fold (6 December 2026) gave that role the operations set");

  await screenAndClear(c.caseId);
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  let d = await caseDetail(c.caseId, rc);
  const p = await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: [rec.candidates[0].personId] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(c.caseId, rc);
  const ap = await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  const offer = (await sql(`SELECT id, assignment_id FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer' AND status = 'queued'`, [c.caseId]))[0];
  assert.ok(offer, "an offer waits in the queue");
  // A Response Coordinator who has also been given the mail queue may open it, and drawing it fixes no response window.
  await setSettingRaw("roles.permissions", { response_coordinator: { add: ["ops.queue"] } });
  const both = await sessionFor(RC);
  const seen = await api("ops.mail.view", { id: offer.id }, { cookie: both });
  assert.equal(seen.ok, true, JSON.stringify(seen).slice(0, 300));
  assert.equal((await sql(`SELECT response_hours FROM assignments WHERE id = $1`, [offer.assignment_id]))[0].response_hours, null, "looking settled nothing");
  await setSettingRaw("roles.permissions", {});
  await drain();
});

test("Held Mail: release and discard say which emails moved; Discard All takes every one the person may see", async () => {
  const member = await sessionFor("morgan.lee@example.org");
  const a = await queued("applications_digest", { held: true });
  const b = await queued("applications_digest", { held: true });
  const c = await queued("applications_digest", { held: true });
  const r = await api("held.release", { ids: [a] }, { cookie: ops });
  assert.deepEqual(r.ids, [a]);
  const one = await api("held.discard", { ids: [b] }, { cookie: ops });
  assert.deepEqual(one.ids, [b]);
  const all = await api("held.discard", { all: true }, { cookie: ops });
  assert.ok(all.ids.includes(c));
  assert.equal((await row(c)).status, "cancelled");
  assert.equal((await api("held.discard", {}, { cookie: member })).code, "request.invalid", "neither ids nor all discards nothing");
});

/* ---------------------------------------------------------------- alerts */

const alerts = async () => (await import("../netlify/lib/domain/alerts.mjs")).alertsNow((await import("../netlify/lib/db.mjs")).viaPool());
const kinds = async () => (await alerts()).map((a) => a.kind).sort();
async function setEnv(vars) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) delete process.env[k]; else process.env[k] = v; }
  (await import("../netlify/lib/config.mjs")).resetConfig();
}

test("SPILLs refused for a reason on our side are counted (never the SPILLer's own), and Operations and the Response Coordinators hear", async () => {
  const captcha = await import("../netlify/lib/captcha.mjs");
  const spill = (n, token) => api("intake.submit", { email: "fictional.alert@wisc.edu", message: "A fictional SPILL long enough to pass the length check.", captchaToken: token, nonce: `alert-${n}-${Date.now()}` });
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'intake%'`);
  assert.equal((await spill(0, "fail")).code, "captcha.failed", "the SPILLer's own failed check");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM intake_failures`))[0].n, 0, "isn't counted");
  captcha.setCaptchaFetch(async () => ({ json: async () => ({ success: false, "error-codes": ["invalid-input-secret"] }) }));
  try {
    for (let i = 1; i <= 3; i++) {
      const r = await spill(i, "ok");
      assert.equal(r.code, "captcha.failed");
      assert.equal(r.status, 503);
    }
  } finally {
    captcha.setCaptchaFetch(async (url, opts) => ({ json: async () => ({ success: String(opts.body.get("response")) !== "fail" }) }));
  }
  const rows = await sql(`SELECT * FROM intake_failures`);
  assert.equal(rows.length, 3);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["at", "id", "reason"], "when and why, nothing else");
  const a = (await alerts()).find((x) => x.kind === "intake.failing");
  assert.ok(a, "an alert");
  assert.equal(a.vars.reason, "captcha");

  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "intake.failing").key, "portal.alert.intake.failing");
  assert.ok((await api("notify.summary", {}, { cookie: ops })).alerts.some((x) => x.kind === "intake.failing"));
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  // The email: once a day each, to Operations and the Response Coordinators; it stands down once the problem clears.
  const { alertEmails } = await import("../netlify/lib/domain/alerts.mjs");
  const first = await inTx((t) => alertEmails(t));
  assert.ok(first.sent >= 2, JSON.stringify(first));
  assert.equal((await inTx((t) => alertEmails(t))).sent, 0, "not twice in a day");
  const to = (await sql(`SELECT p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref WHERE m.kind = 'ops_alert'`)).map((r) => r.email);
  assert.ok(to.includes(TECH) && to.includes(RC), to.join(", "));
  assert.ok(!to.includes("alex.moreno@example.org"));
  await sql(`DELETE FROM intake_failures`);
  await drain();
  const after = await sql(`SELECT status, suppressed_reason FROM outbound_messages WHERE kind = 'ops_alert'`);
  assert.ok(after.every((m) => m.status === "suppressed" && m.suppressed_reason === "alert cleared"), JSON.stringify(after));
});

test("mail that isn't going out: due and untaken, paused too long, a Mail Transport that stopped; and the address for an uptime monitor", async () => {
  await drain();
  assert.deepEqual(await kinds(), []);
  let res = await get("/api/health/alerts");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, alerts: [] });

  const late = await queued("applications_digest", { later: false });
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 hour' WHERE id = $1`, [late]);
  assert.deepEqual(await kinds(), ["mail.stalled"]);
  res = await get("/api/health/alerts");
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false, alerts: ["mail.stalled"] });

  await setSettingRaw("mail.mode", "paused");
  assert.deepEqual(await kinds(), [], "paused an hour ago: not yet");
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '3 hours' WHERE id = $1`, [late]);
  assert.deepEqual(await kinds(), ["mail.paused"]);
  await setSettingRaw("mail.mode", "live");
  await drain();

  await setEnv({ SPILL_MAIL_TRANSPORT: "apps_script" });
  try {
    // On demand (13 Dec 2026): the transport runs only when woken, so a quiet transport with
    // no mail waiting is not an alert. The alert is mail waiting unsent with no successful
    // check-in since it became due.
    assert.deepEqual(await kinds(), [], "no mail waiting: a silent transport is fine");
    const stuck = await queued("applications_digest", { later: false });
    await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 hour' WHERE id = $1`, [stuck]);
    const a = (await alerts()).find((x) => x.kind === "mail.transport");
    assert.ok(a && !a.since, "mail waiting and a Mail Transport that never checked in");
    assert.equal((await service("mail.claim", { max: 1 }, SERVICE.mail)).ok, true);
    assert.deepEqual(await kinds(), [], "it checked in and took the mail");
    const stuck2 = await queued("applications_digest", { later: false });
    await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 hour' WHERE id = $1`, [stuck2]);
    await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '2 hours' WHERE component = 'apps-script.mail-transport.claim'`);
    assert.ok((await kinds()).includes("mail.transport"), "mail waiting since before the last check-in");
    const { alertsFor } = await import("../netlify/lib/domain/alerts.mjs");
    const { loadPrincipal } = await import("../netlify/lib/people.mjs");
    const { viaPool } = await import("../netlify/lib/db.mjs");
    const shown = await alertsFor(viaPool(), await loadPrincipal(viaPool(), await person(RC)));
    const t = shown.find((x) => x.kind === "mail.transport");
    assert.equal(t.key, "portal.alert.mail.transport");
    assert.ok(t.since);
    await drain();
    assert.deepEqual(await kinds(), [], "the mail gone, the alert stands down");
  } finally {
    await setEnv({ SPILL_MAIL_TRANSPORT: null });
  }
});

test("a quiet form and a stopped scheduler; testing mode silences every alert", async () => {
  await sql(`UPDATE cases SET received_at = NOW() - INTERVAL '10 days'`);
  await sql(`UPDATE settings SET updated_at = NOW() - INTERVAL '10 days' WHERE key IN ('intake.enabled', 'intake.break')`);
  assert.deepEqual(await kinds(), ["intake.quiet"]);
  await setEnv({ SPILL_TESTING_ALLOWED: "1" });
  await setSettingRaw("testing.enabled", true);
  assert.deepEqual(await kinds(), [], "testing mode: nothing applies");
  await setSettingRaw("testing.enabled", false);
  await setEnv({ SPILL_TESTING_ALLOWED: null });
  await setSettingRaw("alerts.quiet_days", 0);
  assert.deepEqual(await kinds(), [], "0 never warns");
  await setSettingRaw("alerts.quiet_days", 3);

  await setEnv({ SPILL_SCHEDULER_ENABLED: "1" });
  try {
    assert.ok((await kinds()).includes("scheduler.silent"));
    const { markSuccess } = await import("../netlify/lib/health.mjs");
    await inTx((t) => markSuccess(t, "worker"));
    assert.ok(!(await kinds()).includes("scheduler.silent"));
    const me = await api("me", {}, { cookie: rc });
    assert.ok(!me.alerts.some((a) => a.kind === "scheduler.silent"), "the scheduler is Operations' alone");
  } finally {
    await setEnv({ SPILL_SCHEDULER_ENABLED: null });
  }
});
