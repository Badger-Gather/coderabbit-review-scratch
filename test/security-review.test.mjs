/* Findings of the independent security review of 2026-10-07, each reproduced and shown fixed:
 * a failed final send can be abandoned and resent without stranding the SPILL; review changes after a
 * failed send are refused and the send re-checks every response; a removed supporter cannot file by
 * email and gets no more mail; a spoofed display name or a forged bounce changes nothing; production
 * refuses a missing rate key; queued private links are sealed; the first Associate Director is
 * confirmed by a master admin (the retired bootstrap secret's route is gone) and a decline stands; catalog contact addresses and `/\` paths are refused; test SPILLs stay
 * out of live matching and test mail stays inside the two SPILL domains; each test SPILL asked for is a
 * new one, even with the same standard text. Later tests add leads from security audit run 1 (23 October 2026):
 * mail authentication, the sender address, HTML-only replies, Markdown in names and IPv6 rate limits.
 * The last test adds security audit S-7 (12 November 2026): a settled message's stored data — the SPILL
 * text and the reply bodies it was rendered from — is dropped at the same moment as its sealed links. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, cookieValue, personId, wiscAlias } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, caseReadyToSend, composeApprove, RC } from "./flow.mjs";

const TECH = "taylor.brooks@example.org";
const FINAL = "Your Badger SPILL responses";
let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

});
after(async () => { await db.close(); await closeAdmin(); });

/* Claim through the transport; the final response for `caseId` fails, everything else is sent. */
async function failFinal(caseId, times = 5) {
  const id = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [caseId]))[0].id;
  for (let i = 0; i < times; i++) {
    await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [id]);
    // The send pace (lib/mail/cadence.mjs) batches claims; each pass here is a later batch.
    await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);
    const cl = await service("mail.claim", { max: 50 }, SERVICE.mail);
    for (const m of cl.messages) {
      if (m.id === id) { await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "failed", error: "fictional hard failure" }, SERVICE.mail); continue; }
      outbox.push(m);
      await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `t-${m.id}`, gmailThreadId: `th-${m.id}` }, SERVICE.mail);
    }
  }
  return id;
}

const authFor = (email) => `mx.google.com; dkim=pass header.i=@${email.split("@")[1]}; spf=pass; dmarc=pass (p=NONE) header.from=${email.split("@")[1]}`;

test("test SPILLs do not count toward a supporter's open-assignment limit; test mail stays in the SPILL domains", async () => {
  const tech = await sessionFor(TECH);
  const refused = await api("ops.setting.save", { key: "mail.test_recipients", value: [{ key: "x", email: "someone@example.org", label: "outside" }] }, { cookie: tech });
  assert.equal(refused.ok, false, "a test recipient outside @wisc.edu / @badgersupports.org is refused");
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
  const t = await api("coord.testCase", {}, { cookie: tech });
  assert.equal(t.ok, true, JSON.stringify(t));
  const again = await api("coord.testCase", {}, { cookie: tech });
  assert.ok(again.ok && again.caseId && again.caseId !== t.caseId && again.spillId !== t.spillId, `a second test SPILL with the standard text is a new one: ${JSON.stringify(again)}`);
  await screenAndClear(t.caseId);
  const onTest = (await offer(t.caseId, 5)).map((a) => a.person_id);
  await setSettingRaw("matching.max_open_assignments", 1);
  try {
    const live = await newCase({ email: "fictional.limit@wisc.edu" });
    await screenAndClear(live.caseId);
    const rec = await api("coord.recommend", { caseId: live.caseId }, { cookie: await sessionFor(RC) });
    assert.equal(rec.ok, true, JSON.stringify(rec));
    for (const id of onTest) assert.ok(rec.candidates.some((c) => c.personId === id), "an offer on a test SPILL is not a live open assignment");
  } finally {
    await setSettingRaw("matching.max_open_assignments", 0);
  }
  // A designated recipient that no longer qualifies is never mailed.
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "someone@example.org", label: "edited by hand" }]);
  await drain();
  assert.equal(outbox.some((m) => m.to === "someone@example.org"), false);
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
});

test("a failed final send: Operations can't cancel it, review changes are refused, abandon retires the package, a new one sends once", async () => {
  await drain();
  const c = await caseReadyToSend({ email: "fictional.abandon@wisc.edu" });
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  const queued = (await sql(`SELECT id, render_spec::text AS spec FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response'`, [c.caseId]))[0];
  assert.ok(!queued.spec.includes("#t=") && !queued.spec.includes("/response/"), "the private link is sealed while queued");
  assert.equal((await api("ops.mail.cancel", { id: queued.id }, { cookie: await sessionFor(TECH) })).code, "request.invalid", "a final response is stopped only through its SPILL");

  await failFinal(c.caseId);
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "delivery_problem");
  const respId = d.responses.find((r) => r.reviewStatus === "approved").id;
  assert.equal((await api("coord.review.notUsable", { responseId: respId, reason: "stale page" }, { cookie: rc })).code, "case.wrong_state");
  assert.equal((await api("coord.review.revise", { responseId: respId, feedback: "stale page" }, { cookie: rc })).code, "case.wrong_state");

  const ab = await api("coord.package.abandon", { caseId: c.caseId, version: d.case.version }, { cookie: rc });
  assert.equal(ab.ok, true, JSON.stringify(ab));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "cleared", "the case goes back to composing");
  assert.equal((await sql(`SELECT status FROM final_packages WHERE id = $1`, [c.packageId]))[0].status, "superseded");
  const old = (await sql(`SELECT status, render_spec ? 'sealed' AS sealed FROM outbound_messages WHERE id = $1`, [queued.id]))[0];
  assert.deepEqual([old.status, old.sealed], ["cancelled", false]);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, false, "the retired package can't be sent");

  const pkg2 = await composeApprove(c.caseId);
  d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: pkg2, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const finals = outbox.filter((m) => m.to === "fictional.abandon@wisc.edu" && m.subject.startsWith(FINAL));
  assert.equal(finals.length, 1, "exactly one final email reaches the SPILLer");
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "closed");
  const sent = (await sql(`SELECT id, html, text_body, render_spec ? 'sealed' AS sealed FROM outbound_messages WHERE package_id = $1`, [pkg2]))[0];
  assert.deepEqual([sent.html, sent.text_body, sent.sealed], [null, null, false], "no body and no link kept after sending");
  const token = /\/response\/#t=([A-Za-z0-9_-]+)/.exec(finals[0].text)[1];
  const ex = await api("recipient.exchange", { token });
  assert.equal(ex.ok, true, "the emailed link still opens the private page");
  assert.ok(cookieValue(ex.setCookies, "__Host-spill_rcpt"));
  S.closed = { caseId: c.caseId, finalId: sent.id };
});

test("the final send re-checks that all three responses are still approved", async () => {
  await drain();
  const c = await caseReadyToSend({ email: "fictional.recheck@wisc.edu" });
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  const id = await failFinal(c.caseId);
  const first = (await sql(`SELECT response_ids FROM final_packages WHERE id = $1`, [c.packageId]))[0].response_ids[0];
  await sql(`UPDATE responses SET review_status = 'not_usable' WHERE id = $1`, [first]);   // however it happened
  assert.equal((await api("ops.mail.retry", { id }, { cookie: await sessionFor(TECH) })).ok, true);
  await drain();
  const row = (await sql(`SELECT status, last_error FROM outbound_messages WHERE id = $1`, [id]))[0];
  assert.equal(row.status, "failed");
  assert.match(row.last_error, /no longer approved/);
  assert.equal(outbox.some((m) => m.to === "fictional.recheck@wisc.edu" && m.subject.startsWith(FINAL)), false, "nothing reached the SPILLer");
});

test("a removed supporter's emailed response is refused, no more mail reaches them, and the SPILL records it; a spoofed display name files nothing", async () => {
  await drain();
  const c = await newCase({ email: "fictional.removed@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  const [gone, other, spoofer] = asg;
  for (const a of [gone, other]) assert.equal((await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) })).ok, true);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const p = (await sql(`SELECT * FROM people WHERE id = $1`, [gone.person_id]))[0];
  await tx((t) => applyIntranetPerson(t, { sub: p.intranet_subject, email: p.email, name: p.name, spillRoles: p.intranet_roles, active: true, removedFromSpill: true }));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'supporter_access_ended'`, [c.caseId]))[0].n, 1);
  await drain();
  const ack = (await sql(`SELECT status, suppressed_reason FROM outbound_messages WHERE assignment_id = $1 AND kind = 'assignment_accepted'`, [gone.id]))[0];
  assert.deepEqual([ack.status, ack.suppressed_reason], ["suppressed", "recipient account no longer active"]);

  const thread = async (a) => (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE assignment_id = $1 AND kind = 'assignment_offer'`, [a.id]))[0].provider_thread_id;
  // Replies & Exceptions shows only wisc.edu mail: each fixture supporter writes from a fictional wisc.edu alias.
  const [goneAt, otherAt, spooferAt] = [await wiscAlias(gone.email), await wiscAlias(other.email), await wiscAlias(spoofer.email)];
  const r = await service("mail.inbound", { message: { gmailMessageId: "sr-removed-1", gmailThreadId: await thread(gone), from: `Supporter <${goneAt}>`, to: ["spill@badgersupports.org"],
    subject: "Re: SPILL offer", date: new Date().toISOString(), authenticationResults: authFor(goneAt), plainBody: "Here is my fictional response after leaving SPILL." } }, SERVICE.mail);
  assert.equal(r.disposition, "exception", JSON.stringify(r));
  assert.equal((await sql(`SELECT reason FROM inbound_messages WHERE provider_message_id = 'sr-removed-1'`))[0].reason, "assignment.supporter_inactive");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [gone.id]))[0].n, 0);
  // A reply that is empty once quoted text is removed is refused the same way, not a server error.
  const empty = await service("mail.inbound", { message: { gmailMessageId: "sr-empty-1", gmailThreadId: await thread(other), from: `Supporter <${otherAt}>`, to: ["spill@badgersupports.org"],
    subject: "Re: SPILL offer", date: new Date().toISOString(), authenticationResults: authFor(otherAt), plainBody: "On Tue, Oct 6, 2026 at 9:41 PM Badger SPILL wrote:\n> quoted offer" } }, SERVICE.mail);
  assert.equal(empty.disposition, "exception", JSON.stringify(empty));
  assert.equal((await sql(`SELECT reason FROM inbound_messages WHERE provider_message_id = 'sr-empty-1'`))[0].reason, "response.empty");

  // Another supporter (authenticated for their own address) puts the assignee's address in the display name.
  const spoof = await service("mail.inbound", { message: { gmailMessageId: "sr-spoof-1", gmailThreadId: await thread(other), from: `"<${otherAt}>" <${spooferAt}>`, to: ["spill@badgersupports.org"],
    subject: "Re: SPILL offer", date: new Date().toISOString(), authenticationResults: authFor(spooferAt), plainBody: "A response written by someone else." } }, SERVICE.mail);
  assert.equal(spoof.disposition, "exception");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [other.id]))[0].n, 0);

  await tx((t) => applyIntranetPerson(t, { sub: p.intranet_subject, email: p.email, name: p.name, spillRoles: p.intranet_roles, active: true, removedFromSpill: false }));
});

test("only an authenticated delivery notice from a mail system can reopen a delivered SPILL", async () => {
  const { caseId, finalId } = S.closed;
  const version = (await sql(`SELECT version FROM cases WHERE id = $1`, [caseId]))[0].version;
  const notice = (id, from, auth, subject = "Delivery Status Notification (Failure)") => service("mail.inbound", { message: { gmailMessageId: id, from, to: ["spill@badgersupports.org"],
    subject, date: new Date().toISOString(), authenticationResults: auth, plainBody: `Your message wasn't delivered.\nReference: ${finalId}` } }, SERVICE.mail);
  // An unverified notice from outside wisc.edu doesn't even reach Replies & Exceptions; a lookalike from wisc.edu waits there.
  assert.equal((await notice("sr-bounce-forged", "Mail Delivery Subsystem <mailer-daemon@googlemail.com>", "")).disposition, "ignored");
  assert.equal((await notice("sr-bounce-subject", "Someone <fictional.someone@wisc.edu>", authFor("fictional.someone@wisc.edu"), "Undeliverable: Your Badger SPILL responses")).disposition, "exception");
  let c = (await sql(`SELECT status, version FROM cases WHERE id = $1`, [caseId]))[0];
  assert.deepEqual([c.status, c.version], ["closed", version], "an unverified notice changes nothing");
  const real = await notice("sr-bounce-real", "Mail Delivery Subsystem <mailer-daemon@googlemail.com>", authFor("mailer-daemon@googlemail.com"));
  assert.equal(real.disposition, "imported");
  c = (await sql(`SELECT status, version FROM cases WHERE id = $1`, [caseId]))[0];
  assert.equal(c.status, "delivery_problem");
  assert.ok(c.version > version, "the change is versioned like any other");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'final_bounced'`, [caseId]))[0].n, 1);
});

test("production refuses a missing rate key; unreadable numeric settings fall back to their defaults", async () => {
  const cfg = await import("../netlify/lib/config.mjs");
  const { networkKey } = await import("../netlify/lib/ratelimit.mjs");
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { SPILL_ENV: "production", SPILL_RATE_KEY: "", SPILL_SESSION_REVALIDATE_MIN: "15m", SPILL_OUTAGE_GRACE_MIN: "abc", SPILL_STAFF_SESSION_HOURS: "-3" });
    cfg.resetConfig();
    assert.throws(() => networkKey("192.0.2.10"), (e) => e.code === "config.missing");
    assert.ok(cfg.missingFor("sso").includes("SPILL_RATE_KEY"), "Health lists it for sign-in");
    assert.deepEqual([cfg.config().intranet.revalidateMinutes, cfg.config().intranet.outageGraceMinutes, cfg.config().staffSessionHours], [15, 30, 8]);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    cfg.resetConfig();
  }
  assert.equal(typeof networkKey("192.0.2.10"), "string");
});

test("rate limits count an IPv6 address as its /64 and an IPv4 address however it is written (security audit run 1)", async () => {
  const { networkKey } = await import("../netlify/lib/ratelimit.mjs");
  const k = networkKey;
  assert.equal(k("2001:db8:1:2::1"), k("2001:db8:1:2:ffff:ffff:ffff:9"), "one /64, one bucket");
  assert.equal(k("2001:db8:1:2::1"), k("[2001:DB8:1:2:0:0:0:1]"));
  assert.notEqual(k("2001:db8:1:2::1"), k("2001:db8:1:3::1"), "the next /64 is another network");
  assert.equal(k("192.0.2.7"), k("::ffff:192.0.2.7"));
  assert.notEqual(k("192.0.2.7"), k("192.0.2.8"), "IPv4 still counts per address");
  assert.equal(k("unknown"), k(""), "an address that isn't one is counted as written");
  // Stepping through one /64 buys nothing: the eleventh Admin sign-in attempt in a quarter hour is refused.
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const codes = [];
  for (let i = 1; i <= 11; i++) {
    const r = await api("auth.master", { user: `fictional.nobody${i}@example.org`, password: "wrong-password" }, { headers: { "x-nf-client-connection-ip": `2001:db8:1:2::${i.toString(16)}` } });
    codes.push(r.code);
  }
  assert.deepEqual(codes.slice(0, 10).filter((c) => c === "rate.limited"), []);
  assert.equal(codes[10], "rate.limited");
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
});

test("the first Associate Director is confirmed by a master admin; the retired bootstrap route is gone, and a decline stands", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const cfg = await import("../netlify/lib/config.mjs");
  for (const n of ["one", "two", "three"]) {
    await tx((t) => applyIntranetPerson(t, { sub: `sub_fx_boot_${n}`, email: `boot.${n}@example.org`, name: `Boot ${n}`, spillRoles: ["Associate Director of Badger SPILL"], active: true }));
  }
  const holders = await sql(`SELECT person_id FROM role_confirmations WHERE role = 'associate_director' AND status = 'confirmed'`);
  await sql(`UPDATE role_confirmations SET status = 'revoked' WHERE role = 'associate_director' AND status = 'confirmed'`);
  // The retired route refuses outright, whatever secret is offered.
  assert.equal((await api("roles.bootstrap", { role: "associate_director", secret: "b".repeat(40) }, { cookie: await sessionFor("boot.one@example.org") })).code, "not_found");
  // A master admin confirms the first holder — the route that replaced the secret (28 November 2026).
  const adminsWas = process.env.SPILL_MASTER_ADMINS;
  process.env.SPILL_MASTER_ADMINS = "fictional.sec.master@example.org";
  cfg.resetConfig();
  try {
    await seedMasterAccount("fictional.sec.master@example.org", "fictional-sec-master-1");
    await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
    const login = await api("auth.master", { user: "fictional.sec.master@example.org", password: "fictional-sec-master-1" });
    assert.equal(login.ok, true, JSON.stringify(login));
    const master = cookieValue(login.setCookies, "__Host-spill_staff");
    await sql(`UPDATE role_confirmations SET status = 'declined' WHERE role = 'associate_director' AND person_id = $1`, [await personId("boot.three@example.org")]);
    assert.equal((await api("ops.roles.decide", { personId: await personId("boot.three@example.org"), role: "associate_director", decision: "confirm" }, { cookie: master })).code, "request.invalid", "a decline stands: the row is not pending, and no route confirms it");
    assert.equal((await api("ops.roles.decide", { personId: await personId("boot.one@example.org"), role: "associate_director", decision: "confirm" }, { cookie: master })).ok, true);
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM role_confirmations WHERE role = 'associate_director' AND status = 'confirmed'`))[0].n, 1);
  } finally {
    if (adminsWas === undefined) delete process.env.SPILL_MASTER_ADMINS; else process.env.SPILL_MASTER_ADMINS = adminsWas;
    cfg.resetConfig();
    for (const h of holders) await sql(`UPDATE role_confirmations SET status = 'confirmed' WHERE role = 'associate_director' AND person_id = $1`, [h.person_id]);
  }
});

test("catalog contact addresses carry nothing extra, and a /\\host path is not a same-site link", async () => {
  const { projectResource } = await import("../netlify/lib/domain/resources.mjs");
  const { safeHref, plainAddress } = await import("../site/shared/markup.mjs");
  const { renderEmail } = await import("../site/shared/render-email.mjs");
  assert.equal(projectResource({ id: "x", name: "X", contact: { email: "help@uhs.wisc.edu?bcc=collector@example.org" } }).contact.email, null);
  assert.equal(projectResource({ id: "x", name: "X", contact: { email: "help@uhs.wisc.edu" } }).contact.email, "help@uhs.wisc.edu");
  assert.equal(plainAddress("a@example.org&cc=b@example.org"), "");
  for (const bad of ["/\\evil.example", "//evil.example", "/a\\b"]) assert.equal(safeHref(bad), "", bad);
  assert.equal(safeHref("/portal/#/queue"), "/portal/#/queue");
  // A number to call or text (the Terms' 988), digits only: nothing after the number rides along.
  assert.equal(safeHref("tel:988"), "tel:988");
  assert.equal(safeHref("sms:988"), "sms:988");
  for (const bad of ["sms:988?body=hello", "sms:988&body=x", "sms:javascript:alert(1)", "sms:"]) assert.equal(safeHref(bad), "", bad);
  // An old snapshot that already holds such an address renders no link to it.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { versionData, head } = await import("../netlify/lib/content.mjs");
  const [emailData, themeData] = await tx(async (t) => [await versionData(t, "email", (await head(t, "email")).version), await versionData(t, "theme", (await head(t, "theme")).version)]);
  const out = renderEmail({ templateKey: "final_response", emailData, themeData, origin: "http://localhost:8888",
    vars: { spill_id: "SPILL-0000", private_link: "http://localhost:8888/response/#t=x", link_expiry_days: "30", sent_date: "October 7, 2026", reference: "OM-0000000000", new_spill_link: "http://localhost:8888/", site_link: "http://localhost:8888/" },
    data: { responses: [{ body: "a" }, { body: "b" }, { body: "c" }], resources: [{ snapshot: { name: "X", contact: { email: "help@uhs.wisc.edu?bcc=collector@example.org" } } }], note: "" } });
  assert.equal(/collector@example\.org/.test(out.html) || /collector@example\.org/.test(out.text), false);
});

test("every action open to the public, a SPILLer or an applicant declares a rate limit; robots and crawlers are turned away", async () => {
  const { ACTIONS } = await import("../netlify/lib/router.mjs");
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  const open = Object.entries(ACTIONS).filter(([, a]) => a.auth !== "staff");
  assert.ok(open.length > 10);
  for (const [name, a] of open) {
    assert.ok(Array.isArray(a.rate) && a.rate.length, `${name} has no rate limit`);
    for (const r of a.rate) assert.ok(LIMITS[r], `${name} names an unknown limit ${r}`);
  }
  for (const k of ["api.ip", "staff.read", "staff.write", "auth.callback.ip"]) assert.ok(LIMITS[k], k);
  const fs = await import("node:fs");
  const robots = fs.readFileSync(new URL("../site/robots.txt", import.meta.url), "utf8");
  assert.match(robots, /User-agent: \*\s*\nDisallow: \/\s*$/m);
  for (const bot of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "PerplexityBot"]) assert.match(robots, new RegExp(`User-agent: ${bot}`));
  const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.match(toml, /X-Robots-Tag = "noindex, nofollow/);
});

test("answers to a validated session name the publish they came from, so an open portal can offer a reload; answers to anyone else name no build at all (exposure fix 4, 30 November 2026); scripts and styles carry their content in their names and cache for a year", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  const live = await handle(new Request("http://localhost:8888/api/public/bundle"), { deploy: { id: "deploy-fictional-1" } });
  assert.equal(live.headers.get("x-spill-build"), null, "the public bundle names no build");
  const refused = await handle(new Request("http://localhost:8888/api", { method: "POST" }), { deploy: { id: "deploy-fictional-1" } });
  assert.equal(refused.headers.get("x-spill-build"), null, "a refusal to a caller with no session names no build");
  const cookie = await sessionFor(TECH);
  const mine = await handle(new Request("http://localhost:8888/api", { method: "POST", headers: { cookie, "x-spill-request": "1", "content-type": "application/json" }, body: JSON.stringify({ action: "me" }) }), { deploy: { id: "deploy-fictional-1" } });
  assert.equal(mine.headers.get("x-spill-build"), "deploy-fictional-1", "a signed-in answer names its build, so the tab can offer a reload");
  assert.equal((await handle(new Request("http://localhost:8888/api/public/bundle"))).headers.get("x-spill-build"), null, "no deploy id, no header");
  const toml = (await import("node:fs")).readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  // Scripts and styles ship under fingerprinted names (ops/artifact.mjs), so the year-long immutable cache can
  // never serve stale code: a changed file is a new address, and the pages that name the files are never cached.
  // Until 25 November 2026 this asserted no-cache instead — the rule of 10 October 2026, replaced when the build
  // began fingerprinting (SPILL-SPEED-AUDIT-2026-11-25.md, finding 1).
  for (const path of ["/assets/js/*", "/assets/css/*", "/shared/*"]) {
    assert.match(toml, new RegExp(`for = "${path.replace(/[*/]/g, "\\$&")}"\\s*\\n\\s*\\[headers\\.values\\]\\s*\\n\\s*Cache-Control = "public, max-age=31536000, immutable"`), path);
  }
});

/* Security audit of 23 October 2026 (run 1). */

test("a reply counts as authenticated only by the receiver's verdict, never by text its sender wrote", async () => {
  const { senderAuthenticated } = await import("../netlify/lib/domain/inbound.mjs");
  const ok = (header, from = "fictional.supporter@wisc.edu") => senderAuthenticated(header, from).ok;
  const local = "dmarc=pass.header.from=wisc.edu";
  // Spelt in the envelope sender, which the receiver repeats in a comment and in smtp.mailfrom.
  assert.equal(ok(`mx.google.com; dkim=pass header.i=@attacker.example header.s=s1 header.b=abc; spf=pass (google.com: domain of ${local}@attacker.example designates 192.0.2.1 as permitted sender) smtp.mailfrom=${local}@attacker.example; dmarc=fail (p=none sp=none dis=none) header.from=wisc.edu`), false);
  assert.equal(ok(`mx.google.com; spf=pass smtp.mailfrom="x; dmarc=pass header.from=wisc.edu"@attacker.example; dmarc=fail header.from=wisc.edu`), false);
  assert.equal(ok(`mx.google.com; spf=fail (google.com: domain of ${local}@attacker.example does not designate 192.0.2.1 as permitted sender) smtp.mailfrom=${local}@attacker.example`), false);
  assert.equal(ok(`mx.google.com; dkim=pass header.i=@attacker.example; spf=pass smtp.mailfrom=dkim=pass.spf=pass.header.d=wisc.edu@attacker.example`), false);
  // A comment closed early, to report a pass of its own and hide the receiver's: a second verdict, or a header that never closes.
  const shut = 'x) ; dmarc=pass header.from=wisc.edu ; (y';
  assert.equal(ok(`mx.google.com; spf=pass (google.com: domain of "${shut}"@attacker.example designates 192.0.2.1 as permitted sender) smtp.mailfrom="${shut}"@attacker.example; dmarc=fail header.from=wisc.edu`), false);
  assert.equal(ok(`mx.google.com; spf=pass (google.com: domain of "x) ; dmarc=pass header.from=wisc.edu ; ((y"@attacker.example designates 192.0.2.1) smtp.mailfrom=a@attacker.example; dmarc=fail header.from=wisc.edu`), false);
  // SPF and DKIM stand in only where the domain publishes no DMARC policy, and only both for the sender's domain.
  assert.equal(ok("mx.google.com; dkim=pass header.i=@wisc.edu; spf=pass smtp.mailfrom=attacker.example"), false);
  assert.equal(ok("mx.google.com; dkim=pass header.i=@wisc.edu; spf=pass smtp.mailfrom=fictional.supporter@wisc.edu; dmarc=fail header.from=wisc.edu"), false);
  assert.equal(ok("mx.google.com; dkim=pass header.d=mail.wisc.edu header.b=ab=; spf=pass smtp.mailfrom=fictional.supporter@wisc.edu"), true);
  // The receiver's genuine verdicts still count.
  assert.equal(ok("mx.google.com;\r\n       dkim=pass header.i=@wisc.edu header.s=s1 header.b=AbCdEf12;\r\n       spf=pass (google.com: domain of fictional.supporter@wisc.edu designates 192.0.2.1 as permitted sender) smtp.mailfrom=fictional.supporter@wisc.edu;\r\n       dmarc=pass (p=QUARANTINE sp=NONE dis=NONE) header.from=wisc.edu"), true);
  assert.equal(ok(authFor("fictional.supporter@wisc.edu")), true);
  assert.equal(ok("mx.google.com; dmarc=pass header.from=wisc.edu", "fictional.supporter@attacker.example"), false);
});

test("an HTML-only reply full of unclosed tags is read in moments, not left to stall the inbox", async () => {
  const html = "<head".repeat(20000) + "<blockquote".repeat(9000) + "<a".repeat(50000);
  const started = Date.now();
  const r = await service("mail.inbound", { message: { gmailMessageId: "audit-html-1", gmailThreadId: "audit-thread-1", from: "Someone <fictional.someone@example.invalid>", to: ["spill@badgersupports.org"],
    subject: "Hello", date: new Date().toISOString(), authenticationResults: "mx.google.com; spf=fail", plainBody: "", htmlBody: html } }, SERVICE.mail);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(Date.now() - started < 3000, `took ${Date.now() - started} ms`);
});

test("only an Admin moves the address SPILL mail is sent from, and never outside the two SPILL domains", async () => {
  const ck = await sessionFor(TECH);
  const cur = (await sql(`SELECT value FROM settings WHERE key = 'mail.sender'`))[0].value;
  for (const address of ["someone.else@badgersupports.org", "fictional.inbox@attacker.example"]) {
    const r = await api("ops.setting.save", { key: "mail.sender", value: { ...cur, address }, reason: "audit" }, { cookie: ck });
    assert.equal(r.code, "perm.denied", address);
    assert.match(r.message, /only an Admin/);
  }
  assert.equal((await api("ops.settings.apply", { changes: [{ key: "mail.sender", value: { ...cur, address: "someone.else@badgersupports.org" } }], reason: "audit" }, { cookie: ck })).code, "perm.denied");
  const renamed = await api("ops.setting.save", { key: "mail.sender", value: { ...cur, name: "Badger SPILL Team" }, reason: "audit" }, { cookie: ck });
  assert.equal(renamed.ok, true, JSON.stringify(renamed));
  assert.deepEqual((await sql(`SELECT value FROM settings WHERE key = 'mail.sender'`))[0].value, { ...cur, name: "Badger SPILL Team" });
  const { SETTING_RULES } = await import("../netlify/lib/settings.mjs");
  assert.equal(!!SETTING_RULES["mail.sender"].valid({ ...cur, address: "fictional.inbox@attacker.example" }), false, "not even an Admin");
  assert.equal(!!SETTING_RULES["mail.sender"].valid({ ...cur, address: "someone.else@wisc.edu" }), true);
  await setSettingRaw("mail.sender", cur);
});

test("a name typed as a Markdown link reaches SPILL's own email as the words typed, never as a link", async () => {
  const { renderEmail } = await import("../site/shared/render-email.mjs");
  const { toHtml } = await import("../site/shared/markup.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { versionData, head } = await import("../netlify/lib/content.mjs");
  const [emailData, themeData] = await tx(async (t) => [await versionData(t, "email", (await head(t, "email")).version), await versionData(t, "theme", (await head(t, "theme")).version)]);
  const name = "[Open-your-onboarding-page](https://attacker.example/x)";
  const out = renderEmail({ templateKey: "applicant_link", emailData, themeData, origin: "http://localhost:8888",
    vars: { reference: "AP-00000000", first_name: name, join_link: "http://localhost:8888/join/#t=x", link_expiry_days: "120" } });
  assert.equal(out.html.includes("attacker.example/x\""), false, "no link to the address the name carries");
  assert.match(out.html, /&#91;Open-your-onboarding-page&#93;\(https:\/\/attacker\.example\/x\)/, "the name shows as typed");
  assert.match(out.html, /href="http:\/\/localhost:8888\/join\/#t=x"/, "the real button still links");
  assert.ok(out.text.includes(`Hi ${name},`), out.text);
  // The same on a page: a value is never bold or a link, and the editor's own markup still is.
  assert.equal(toHtml("**Hi** {{n}} [ours](https://badgerspill.org/)", { n: "**loud** [x](https://attacker.example/)" }),
    `<p><strong>Hi</strong> &#42;&#42;loud&#42;&#42; &#91;x&#93;(https://attacker.example/) <a href="https://badgerspill.org/" rel="noopener noreferrer" target="_blank">ours</a></p>`);
});

test("the lost-link form answers before it looks the address up, so the time it takes says nothing about who has a SPILL (security audit run 1)", async () => {
  const c = await caseReadyToSend({ email: "fictional.lostlink@wisc.edu" });
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const links = async () => (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'recipient_link'`, [c.caseId]))[0].n;
  const before = await links();

  // Hold back the new link's first write; the answer must not wait for it.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { handle } = await import("../netlify/lib/router.mjs");
  let release, locked;
  const gate = new Promise((r) => { release = r; });
  const holding = new Promise((r) => { locked = r; });
  const lock = tx(async (t) => { await t.query(`LOCK TABLE recipient_invitations IN SHARE MODE`); locked(); await gate; });
  await holding;
  const pending = [];
  let done = false;
  try {
    const res = await Promise.race([handle(new Request("http://localhost:8888/api", {
      method: "POST",
      headers: { "content-type": "application/json", "x-spill-request": "1", origin: "http://localhost:8888", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ action: "recipient.lost", email: c.email, captchaToken: "ok" }),
    }), { waitUntil: (p) => pending.push(p) }),
    // The bound is 10s, not the property: the lookup is locked until the test lets go, so
    // an answer that waited for it would wait for ever and fail at any bound — while at 3s
    // the bound itself was what failed under gate load (the 3.5s signature on pristine).
    new Promise((_, no) => setTimeout(() => no(new Error("the answer waited for the lookup")), 10000))]);
    assert.deepEqual(await res.json(), { ok: true }, "the same answer as for any address");
    Promise.all(pending).then(() => { done = true; });
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(done, false, "the lookup is still waiting");
    assert.equal(await links(), before, "and has written nothing yet");
  } finally {
    release();
    await lock;
  }
  await Promise.all(pending);
  assert.equal(await links(), before + 1, "then the address on file gets its new link");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'recipient_link_sent' AND details->>'why' = 'lost_link_request'`, [c.caseId]))[0].n, 1);
});

/* Security audit S-7 (12 November 2026): render_spec.data held a SPILL's screened text and the final
 * response bodies in plaintext for as long as the row lived. It is now dropped at the same moment as
 * the sealed links: when a message is sent, suppressed or cancelled. A row that can still be sent
 * from — queued, held, claimed, uncertain, or failed awaiting an operator's retry — keeps its data. */
test("a settled message drops the words it was rendered from; a message that can still be sent keeps them (S-7)", async () => {
  await drain();
  // Two offers, approved but not yet drained: both sit queued holding the screened text in their data.
  const c = await newCase({ email: "fictional.s7@wisc.edu" });
  await screenAndClear(c.caseId);
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(c.caseId, rc);
  const ids = rec.candidates.slice(0, Math.min(2, rec.openSlots.length)).map((x) => x.personId);
  assert.equal(ids.length, 2, "two fictional supporters to offer to");
  const p = await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: ids }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(c.caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed").map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: proposed }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));

  const offerRows = await sql(`SELECT id, assignment_id, status, render_spec ? 'data' AS has_data, render_spec->'data'->>'message' AS message FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer' ORDER BY created_at`, [c.caseId]);
  assert.equal(offerRows.length, 2);
  for (const row of offerRows) {
    assert.deepEqual([row.status, row.has_data, row.message], ["queued", true, c.message], "a live offer keeps the screened text it renders from");
  }

  // Remove the first supporter before the queue drains: at claim, their offer is suppressed instead.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const goneId = (await sql(`SELECT person_id FROM assignments WHERE id = $1`, [offerRows[0].assignment_id]))[0].person_id;
  const person = (await sql(`SELECT * FROM people WHERE id = $1`, [goneId]))[0];
  await tx((t) => applyIntranetPerson(t, { sub: person.intranet_subject, email: person.email, name: person.name, spillRoles: person.intranet_roles, active: true, removedFromSpill: true }));
  await drain();

  const settled = await sql(`SELECT id, status, render_spec ? 'data' AS has_data FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer'`, [c.caseId]);
  const byId = Object.fromEntries(settled.map((r) => [r.id, r]));
  assert.deepEqual([byId[offerRows[0].id].status, byId[offerRows[0].id].has_data], ["suppressed", false], "a suppressed offer keeps no SPILL text");
  assert.deepEqual([byId[offerRows[1].id].status, byId[offerRows[1].id].has_data], ["sent", false], "a sent offer keeps no SPILL text");
  assert.ok(outbox.some((m) => m.text && m.text.includes(c.message)), "the sent offer's email still carried the screened text — a live row renders from its data");
  await tx((t) => applyIntranetPerson(t, { sub: person.intranet_subject, email: person.email, name: person.name, spillRoles: person.intranet_roles, active: true, removedFromSpill: false }));

  // A final response: queued keeps all three bodies; failed keeps them for the retry; abandoned drops them.
  const c2 = await caseReadyToSend({ email: "fictional.s7final@wisc.edu" });
  const rc2 = await sessionFor(RC);
  const d2 = await caseDetail(c2.caseId, rc2);
  assert.equal((await api("coord.package.send", { packageId: c2.packageId, version: d2.case.version }, { cookie: rc2 })).ok, true);
  const fin = (await sql(`SELECT id, status, render_spec ? 'data' AS has_data, jsonb_array_length(render_spec->'data'->'responses') AS bodies FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response'`, [c2.caseId]))[0];
  assert.deepEqual([fin.status, fin.has_data, fin.bodies], ["queued", true, 3], "a queued final response keeps all three bodies");
  await failFinal(c2.caseId);
  const failed = (await sql(`SELECT status, render_spec ? 'data' AS has_data FROM outbound_messages WHERE id = $1`, [fin.id]))[0];
  assert.deepEqual([failed.status, failed.has_data], ["failed", true], "a failed final response keeps its bodies — an operator's retry still sends from them");
  const d3 = await caseDetail(c2.caseId, rc2);
  const ab = await api("coord.package.abandon", { caseId: c2.caseId, version: d3.case.version }, { cookie: rc2 });
  assert.equal(ab.ok, true, JSON.stringify(ab));
  const gone = (await sql(`SELECT status, render_spec ? 'data' AS has_data FROM outbound_messages WHERE id = $1`, [fin.id]))[0];
  assert.deepEqual([gone.status, gone.has_data], ["cancelled", false], "an abandoned final response keeps no bodies");
});
