/* (e) Mail Transport: nothing happens unless enabled; a send reports `sent` with Gmail ids, a
 * pre-send refusal reports `failed`, anything thrown mid-send reports `uncertain`; reconciliation
 * waits for the search index; inbound mail is posted once and labelled, never deleted. A test transport
 * (v13.2) sends as its own account and reads only replies to its plus address. */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, addInboundThread, CREDS } from "./harness.mjs";

const msg = (id, n) => ({ id, attempt: n || 1, to: `fictional.spiller.${id.slice(-2).toLowerCase()}@wisc.edu`, fromName: "Badger SPILL",
  from: "spill@badgersupports.org", replyTo: "spill@badgersupports.org", subject: `Subject ${id}`, html: `<p>Hello</p><p>Reference: ${id}</p>`,
  text: `Hello\n\nReference: ${id}`, reference: id, threadHint: null });

function backend(messages, extra = {}) {
  const results = [];
  const handler = (call) => {
    if (call.op === "mail.claim") return { body: { ok: true, mode: "live", messages } };
    if (call.op === "mail.result") { results.push(call.payload); return { body: { ok: true, status: call.payload.outcome } }; }
    if (extra[call.op]) return extra[call.op](call);
    return { body: { ok: true } };
  };
  return { handler, results };
}

test("disabled by default: no claim, no send, no inbox read, no reconcile", () => {
  const { ctx, state } = loadProject("mail-transport", { props: CREDS });
  assert.equal(ctx.sendQueued().skipped, "disabled");
  assert.equal(ctx.scanInbox().skipped, "disabled");
  assert.equal(ctx.reconcileUncertain().skipped, "disabled");
  assert.equal(state.fetches.length, 0);
  assert.equal(state.gmail.sent.length, 0);
  const off = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "TRUE " } });
  assert.equal(off.ctx.sendQueued().skipped, "disabled", "only the exact string \"true\" enables");
});

test("sent with ids on success; uncertain when sendEmail throws mid-send; failed when refused before sending", () => {
  const be = backend([msg("OM-AAAAAAAAA1"), msg("OM-BBBBBBBBB2"), msg("OM-CCCCCCCCC3")]);
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: be.handler });
  // First send succeeds, second throws an unexpected error, third is refused before sending.
  let n = 0;
  const original = ctx.GmailApp.sendEmail;
  ctx.GmailApp.sendEmail = function (...args) {
    n += 1;
    if (n === 2) throw new Error("We're sorry, a server error occurred. Please wait a bit and try again.");
    if (n === 3) throw new Error("Invalid email: fictional.spiller.cc@wisc.edu");
    return original.apply(this, args);
  };
  const out = ctx.sendQueued();
  assert.equal(out.processed, 3);
  assert.equal(be.results.length, 3);
  const [ok, unsure, refused] = be.results;
  assert.equal(ok.id, "OM-AAAAAAAAA1");
  assert.equal(ok.outcome, "sent");
  assert.equal(ok.attempt, 1);
  assert.match(ok.gmailMessageId, /^[0-9a-f]{16}$/);
  assert.match(ok.gmailThreadId, /^t-/);
  assert.match(ok.rfcMessageId, /^<.+@mail\.gmail\.com>$/);
  assert.equal(unsure.outcome, "uncertain");
  assert.equal(refused.outcome, "failed");
  assert.equal(refused.error, "Invalid email: [address]", "the reported error is scrubbed of addresses");
  // One Gmail send for the one that went; nothing retried in the loop.
  assert.equal(state.gmail.sent.length, 1);
  const sentMsg = state.gmail.sent[0];
  assert.equal(sentMsg.opts.name, "Badger SPILL");
  assert.equal(sentMsg.opts.replyTo, "spill@badgersupports.org");
  assert.equal(sentMsg.opts.from, undefined, "no send-as unless SPILL_SEND_AS is set");
});

test("the logo goes inline: the claim says it can, and each message naming cid:spill-logo gets the image attached", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString("base64");
  const claims = [];
  const results = [];
  const withLogo = { ...msg("OM-EEEEEEEEE5"), html: '<img src="cid:spill-logo" alt="Badger SPILL"><p>Reference: OM-EEEEEEEEE5</p>' };
  const handler = (call) => {
    if (call.op === "mail.claim") {
      claims.push(call.payload);
      return { body: { ok: true, mode: "live", messages: [withLogo, msg("OM-FFFFFFFFF6")], inline: {
        "spill-logo": { contentType: "image/png", name: "badger-spill-logo.png", base64: png },
        "not a cid!": { contentType: "image/png", base64: png },
        "script": { contentType: "text/html", base64: png } } } };
    }
    if (call.op === "mail.result") { results.push(call.payload); return { body: { ok: true, status: call.payload.outcome } }; }
    return { body: { ok: true } };
  };
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: handler });
  ctx.sendQueued();
  assert.equal(claims[0].inline, true);
  const [a, b] = state.gmail.sent;
  assert.deepEqual(Object.keys(a.opts.inlineImages), ["spill-logo"], "only a well-formed image, and only the one the message names");
  const blob = a.opts.inlineImages["spill-logo"];
  assert.equal(blob.getContentType(), "image/png");
  assert.equal(Buffer.from(blob.getBytes()).toString("base64"), png);
  assert.equal(b.opts.inlineImages, undefined, "a message that doesn't name it gets nothing attached");
  assert.deepEqual(results.map((r) => r.outcome), ["sent", "sent"]);
});

test("SPILL_SEND_AS is used as the from address when set", () => {
  const be = backend([msg("OM-DDDDDDDDD4")]);
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true", SPILL_SEND_AS: "spill@badgersupports.org" }, fetchHandler: be.handler });
  ctx.sendQueued();
  assert.equal(state.gmail.sent[0].opts.from, "spill@badgersupports.org");
});

test("reconcile: found in Sent → found:true; not found → found:false; too recent → left alone", () => {
  const recent = new Date(Date.now() - 5 * 60000).toISOString();
  const old = new Date(Date.now() - 90 * 60000).toISOString();
  const reconciled = [];
  const be = backend([], {
    "mail.uncertainList": () => ({ body: { ok: true, messages: [
      { id: "OM-EEEEEEEEE5", reference: "OM-EEEEEEEEE5", claimedAt: old },
      { id: "OM-FFFFFFFFF6", reference: "OM-FFFFFFFFF6", claimedAt: old },
      { id: "OM-GGGGGGGGG7", reference: "OM-GGGGGGGGG7", claimedAt: recent },
    ] } }),
    "mail.reconcile": (call) => { reconciled.push(call.payload); return { body: { ok: true, status: call.payload.found ? "sent" : "queued" } }; },
  });
  const { ctx } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: be.handler });
  ctx.GmailApp.sendEmail("someone@example.org", "x", "body\nReference: OM-EEEEEEEEE5", {});
  const out = ctx.reconcileUncertain();
  assert.equal(out.checked, 3);
  assert.equal(reconciled.length, 2);
  assert.equal(reconciled[0].id, "OM-EEEEEEEEE5");
  assert.equal(reconciled[0].found, true);
  assert.ok(reconciled[0].gmailMessageId);
  assert.equal(reconciled[1].found, false);
  assert.ok(out.results.find((r) => r.id === "OM-GGGGGGGGG7").waiting);
});

test("inbound: each message is posted once, labelled with the backend's answer, never removed", () => {
  const posted = [];
  const be = backend([], {
    "mail.inbound": (call) => { posted.push(call.payload.message); return { body: { ok: true, disposition: "imported", label: "SPILL/Imported" } }; },
  });
  // SPILL_TRANSPORT_ROLE: what the first claim of a live transport records (see the test-transport tests below).
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true", SPILL_TRANSPORT_ROLE: "live" }, fetchHandler: be.handler });
  const thread = addInboundThread(state, { id: "18c0000000000001", from: "Alex Moreno <alex.moreno@example.org>", to: "spill+rabc123def456@badgersupports.org",
    subject: "Re: SPILL offer SPILL-0001-1", plain: "ACCEPT\n\nOn Tue someone wrote:\n> quoted",
    headers: { "Message-ID": "<reply-1@example.org>", "In-Reply-To": "<orig@mail.gmail.com>", "Authentication-Results": "mx.google.com; dmarc=pass header.from=example.org" } });
  // Our own outbound copy in the same thread is never posted back.
  thread.messages.push(Object.assign(Object.create(Object.getPrototypeOf(thread.messages[0])), { ...thread.messages[0], id: "18c0000000000002", from: "Badger SPILL <spill@badgersupports.org>", headers: {} }));
  const first = ctx.scanInbox();
  assert.equal(first.posted, 1);
  assert.equal(posted.length, 1);
  const m = posted[0];
  assert.equal(m.gmailMessageId, "18c0000000000001");
  assert.equal(m.gmailThreadId, thread.getId());
  assert.equal(m.rfcMessageId, "<reply-1@example.org>");
  assert.equal(m.inReplyTo, "<orig@mail.gmail.com>");
  assert.deepEqual([...m.to], ["spill+rabc123def456@badgersupports.org"]);
  assert.match(m.authenticationResults, /dmarc=pass/);
  assert.equal(m.attachmentCount, 0);
  assert.deepEqual(thread.labels, ["SPILL/Imported"]);
  // A second scan does not post it again (remembered), and nothing was deleted.
  const second = ctx.scanInbox();
  assert.equal(second.posted, 0);
  assert.equal(posted.length, 1);
  assert.equal(thread.messages.length, 2);
});

test("an inbound refusal is retried next run, not marked seen", () => {
  let refuse = true;
  const be = backend([], { "mail.inbound": () => (refuse ? { body: { ok: false, code: "maintenance" } } : { body: { ok: true, disposition: "triage", label: "SPILL/Triage" } }) });
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true", SPILL_TRANSPORT_ROLE: "live" }, fetchHandler: be.handler });
  const thread = addInboundThread(state, { id: "18c0000000000009", from: "someone@wisc.edu", to: "spill@badgersupports.org", subject: "Re: your responses", plain: "thank you" });
  assert.equal(ctx.scanInbox().refused, 1);
  refuse = false;
  assert.equal(ctx.scanInbox().posted, 1);
  assert.deepEqual(thread.labels, ["SPILL/Triage"]);
});

/* ---- v13.2: the test transport ---- */

const TESTER = "fictional.tester@badgersupports.org";
const TESTER_REPLY = "fictional.tester+spill@badgersupports.org";

function recordSearches(ctx) {
  const queries = [];
  const search = ctx.GmailApp.search;
  ctx.GmailApp.search = function (q, ...rest) { queries.push(q); return search.call(this, q, ...rest); };
  return queries;
}

test("a test transport names its account, sends as itself (never SPILL_SEND_AS), and reads only replies to its plus address", () => {
  const claims = [];
  const heartbeats = [];
  const handler = (call) => {
    if (call.op === "mail.claim") {
      claims.push(call.payload);
      return { body: { ok: true, mode: "test", test: true, replyTo: TESTER_REPLY, messages: [{ ...msg("OM-HHHHHHHHH8"), from: TESTER, replyTo: TESTER_REPLY }] } };
    }
    if (call.op === "mail.result") return { body: { ok: true, status: "sent" } };
    if (call.op === "mail.inbound") return { body: { ok: true, disposition: "ignored", label: "SPILL/Ignored" } };
    if (call.op === "sync.heartbeat") { heartbeats.push(call.payload); return { body: { ok: true } }; }
    return { body: { ok: true } };
  };
  const { ctx, state } = loadProject("mail-transport", { effectiveUser: TESTER, fetchHandler: handler,
    props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true", SPILL_SEND_AS: "spill@badgersupports.org", SPILL_INBOUND_QUERY: "in:inbox newer_than:2d" } });
  const queries = recordSearches(ctx);

  ctx.sendQueued();
  assert.equal(claims[0].account, TESTER, "the claim says which account it runs as");
  assert.equal(state.props.SPILL_TRANSPORT_ROLE, "test");
  assert.equal(state.props.SPILL_TEST_REPLY_TO, TESTER_REPLY);
  const sent = state.gmail.sent[0];
  assert.equal(sent.opts.from, undefined, "test mail never goes out as the SPILL address");
  assert.equal(sent.from, TESTER);
  assert.equal(sent.opts.replyTo, TESTER_REPLY);

  addInboundThread(state, { id: "18c0000000000010", from: "someone@wisc.edu", to: TESTER_REPLY, subject: "Re: test", plain: "ACCEPT" });
  ctx.scanInbox();
  const scan = queries.filter((q) => !/^in:sent /.test(q));   // not the Sent-folder lookups after sending
  assert.equal(scan.length, 1);
  assert.match(scan[0], /^\{to:fictional\.tester\+spill@badgersupports\.org cc:fictional\.tester\+spill@badgersupports\.org deliveredto:fictional\.tester\+spill@badgersupports\.org\} -in:sent/);
  assert.ok(!scan[0].includes("in:inbox newer_than:2d"), "SPILL_INBOUND_QUERY never widens a test transport's scan");
  assert.equal(heartbeats.at(-1).project, "mail-transport-test", "Operations › Health tells the two transports apart");
});

test("before the first claim nothing is read; a live claim forgets a test address; a malformed one leaves nothing to read", () => {
  let answer = { ok: true, mode: "live", test: false, messages: [] };
  const handler = (call) => (call.op === "mail.claim" ? { body: answer } : { body: { ok: true, disposition: "imported", label: "SPILL/Imported" } });
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: handler });
  const queries = recordSearches(ctx);
  assert.equal(ctx.scanInbox().skipped, "role unknown");
  assert.equal(queries.length, 0, "Gmail was not searched");

  state.props.SPILL_TRANSPORT_ROLE = "test";
  state.props.SPILL_TEST_REPLY_TO = TESTER_REPLY;
  ctx.sendQueued();
  assert.equal(state.props.SPILL_TRANSPORT_ROLE, "live");
  assert.equal(state.props.SPILL_TEST_REPLY_TO, undefined);
  ctx.scanInbox();
  assert.match(queries.at(-1), /to:spill@badgersupports\.org/, "the live transport reads the SPILL mailbox's mail, as before");

  answer = { ok: true, mode: "test", test: true, replyTo: "everyone@badgersupports.org", messages: [] };
  ctx.sendQueued();
  assert.equal(state.props.SPILL_TRANSPORT_ROLE, "test");
  assert.equal(state.props.SPILL_TEST_REPLY_TO, undefined);
  const before = queries.length;
  assert.equal(ctx.scanInbox().skipped, "role unknown");
  assert.equal(queries.length, before, "a test transport without a plus address reads nothing");

  answer = { ok: true, mode: "live", messages: [] };
  ctx.sendQueued();
  assert.equal(state.props.SPILL_TRANSPORT_ROLE, "live", "a backend from before v13.2 has only a live transport");
});

test("verifyTransport: a mail:test key is a test transport; it needs a badgersupports.org or wisc.edu account, not the SPILL mailbox", () => {
  const ping = (scopes) => (call) => (call.op === "ping" ? { body: { ok: true, version: "2026-10-09.1", scopes } } : { body: { ok: true } });
  const test = loadProject("mail-transport", { effectiveUser: TESTER, props: { ...CREDS, SPILL_TRANSPORT_VERSION: "13.4.0" }, fetchHandler: ping(["mail:test"]) });
  const t = test.ctx.verifyTransport();
  assert.match(t.lines[0], /^Installed version: 13\.4\.0 \(source 13\.4\.1\)$/);
  assert.ok(t.lines.some((l) => /^Role: TEST transport — sends test mail only, from fictional\.tester@badgersupports\.org/.test(l)), t.text);
  assert.ok(!t.problems.some((p) => /SPILL mailbox|SPILL_SEND_AS|delegate/.test(p)), t.text);

  const personal = loadProject("mail-transport", { effectiveUser: "someone@gmail.com", props: CREDS, fetchHandler: ping(["mail:test"]) });
  assert.ok(personal.ctx.verifyTransport().problems.some((p) => /must run as an @badgersupports\.org or @wisc\.edu account/.test(p)));

  const live = loadProject("mail-transport", { effectiveUser: TESTER, props: CREDS, fetchHandler: ping(["mail:transport"]) });
  const l = live.ctx.verifyTransport();
  assert.ok(l.lines.some((x) => /^Role: LIVE transport/.test(x)), l.text);
  assert.ok(l.problems.some((p) => /running as a different account than the SPILL mailbox/.test(p)), "a live transport still has to be the SPILL mailbox");

  const neither = loadProject("mail-transport", { props: CREDS, fetchHandler: ping(["ops:sync"]) });
  assert.ok(neither.ctx.verifyTransport().problems.some((p) => /neither scope mail:transport nor mail:test/.test(p)));

  // The backend not reached (a site behind a sign-in): no role is guessed, so no live-only problem is claimed.
  const wall = () => ({ code: 401, body: "<!doctype html><title>Log in</title>" });
  const unknown = loadProject("mail-transport", { effectiveUser: TESTER, props: CREDS, fetchHandler: wall }).ctx.verifyTransport();
  assert.ok(unknown.lines.some((x) => /^Role: unknown until the backend answers/.test(x)), unknown.text);
  assert.ok(unknown.problems.some((p) => /answered "ping" with a sign-in page/.test(p)), unknown.text);
  assert.ok(!unknown.problems.some((p) => /SPILL mailbox|SPILL_SEND_AS|delegate/.test(p)), unknown.text);
  const remembered = loadProject("mail-transport", { effectiveUser: TESTER, props: { ...CREDS, SPILL_TRANSPORT_ROLE: "test" }, fetchHandler: wall }).ctx.verifyTransport();
  assert.ok(remembered.lines.some((x) => /^Role: TEST transport \(as the last claim said/.test(x)), remembered.text);
  assert.ok(!remembered.problems.some((p) => /SPILL mailbox|SPILL_SEND_AS|delegate/.test(p)), remembered.text);
});

test("a message carrying headers goes raw through the Gmail API with the headers intact; a plain message still uses GmailApp (v13.3)", () => {
  const headed = { ...msg("OM-AAAAAAAAA1"), headers: { "List-Unsubscribe": "<https://badgerspill.org/get-involved/#unsubscribe=fictional-token>" } };
  const be = backend([msg("OM-BBBBBBBBB2"), headed]);
  const raw = [];
  const handler = (call) => {
    if (call.url && call.url.includes("gmail.googleapis.com")) {
      raw.push(Buffer.from(String(call.payload.raw).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
      return { body: { id: "18c0000000000009", threadId: "t-raw" } };
    }
    return be.handler(call);
  };
  const { ctx, state } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: handler });
  const out = ctx.sendQueued();
  assert.equal(out.processed, 2);
  // Only the plain message went through GmailApp; the headed one went as a raw API message.
  assert.equal(state.gmail.sent.length, 1);
  assert.equal(state.gmail.sent[0].subject, "Subject OM-BBBBBBBBB2");
  assert.equal(raw.length, 1);
  assert.ok(raw[0].includes("List-Unsubscribe: <https://badgerspill.org/get-involved/#unsubscribe=fictional-token>"), "the header reaches the message");
  assert.ok(raw[0].includes("To: fictional.spiller.a1@wisc.edu"));
  assert.ok(raw[0].includes("Subject: Subject OM-AAAAAAAAA1"));
  const [plain, headedResult] = be.results;
  assert.equal(plain.outcome, "sent");
  assert.equal(headedResult.outcome, "sent");
  assert.equal(headedResult.gmailMessageId, "18c0000000000009", "the API's message id is reported");
  assert.equal(headedResult.gmailThreadId, "t-raw");
});

test("a raw send the API refuses before sending reports failed; an unclear API error reports uncertain (v13.3)", () => {
  const headed = () => ({ ...msg("OM-AAAAAAAAA1"), headers: { "List-Unsubscribe": "<https://badgerspill.org/get-involved/#unsubscribe=fictional-token>" } });
  const run = (apiReply) => {
    const be = backend([headed()]);
    const handler = (call) => (call.url && call.url.includes("gmail.googleapis.com") ? apiReply : be.handler(call));
    const { ctx } = loadProject("mail-transport", { props: { ...CREDS, SPILL_TRANSPORT_ENABLED: "true" }, fetchHandler: handler });
    ctx.sendQueued();
    return be.results[0];
  };
  assert.equal(run({ code: 400, body: JSON.stringify({ error: { message: "Invalid email: fictional.spiller.a1@wisc.edu" } }) }).outcome, "failed");
  assert.equal(run({ code: 500, body: JSON.stringify({ error: { message: "backend error" } }) }).outcome, "uncertain");
});
