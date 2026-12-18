/* Fresh proof for bulk email sends (the owner's split ruling, 23 November 2026; migration
 * 072, lib/stepup.mjs): a bulk send — an email to many people at once — runs only on a
 * fresh session, one whose holder proved it is them with the step-up passkey within the
 * last 15 minutes. The preview is never gated, a hold is gated like a send, and a
 * single-recipient send is not gated at all. The ceremonies here are built by hand: a
 * P-256 key pair from node:crypto, CBOR encoded here, signed the way an authenticator
 * signs — the same bytes the browser suite's virtual authenticator produces.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { sha256Hex } from "../netlify/lib/crypto.mjs";

const MEMBERSHIP = "morgan.lee@example.org";   // Membership Coordinator: sends the group emails
const EDITOR = "casey.kim@example.org";        // Technical Coordinator: editor test sends
const ORIGIN = "http://localhost:8888";        // the origin helpers.api sends, and config's dev default
const RP_ID = "localhost";

let db, templateKey = null, batchN = 0;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
});
after(async () => { await db.close(); await closeAdmin(); });

const tokenOf = (cookie) => decodeURIComponent(cookie.split("=").slice(1).join("="));
const ageSession = async (cookie) => {
  await sql(`UPDATE staff_sessions SET auth_at = NOW() - INTERVAL '2 hours' WHERE token_hash = $1`, [sha256Hex(tokenOf(cookie))]);
};
const customCount = async () => (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email' AND template_key = $1`, [templateKey]))[0].n;
const CREATE = { name: "Fresh Proof Note", subject: "Fresh proof note", heading: "Fresh proof", body: "Hello {{first_name}}." };
const customSend = (cookie, extra = {}) => api("mail.custom.send",
  { audience: "supporters", batch: `fp-batch-${String(++batchN).padStart(4, "0")}`, ...(templateKey ? { templateKey } : { create: CREATE }), ...extra },
  { cookie });

/* ---------- a hand-built authenticator ---------- */
const b64 = (buf) => Buffer.from(buf).toString("base64url");
function encHead(major, n) {
  const m = major << 5;
  if (n < 24) return Buffer.from([m | n]);
  if (n < 256) return Buffer.from([m | 24, n]);
  if (n < 65536) { const b = Buffer.alloc(3); b[0] = m | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = m | 26; b.writeUInt32BE(n, 1); return b;
}
function cborEnc(v) {
  if (typeof v === "number") return v >= 0 ? encHead(0, v) : encHead(1, -1 - v);
  if (typeof v === "string") { const b = Buffer.from(v, "utf8"); return Buffer.concat([encHead(3, b.length), b]); }
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) { const b = Buffer.from(v); return Buffer.concat([encHead(2, b.length), b]); }
  if (v instanceof Map) { const parts = [encHead(5, v.size)]; for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val)); return Buffer.concat(parts); }
  throw new Error("cborEnc: unsupported value");
}
function makeAuthenticator() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const cose = new Map([[1, 2], [3, -7], [-1, 1],
    [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]);
  return { privateKey, credentialId: crypto.randomBytes(32), cose };
}
function authData({ attested = null, signCount = 0 } = {}) {
  const head = Buffer.alloc(37);
  crypto.createHash("sha256").update(RP_ID).digest().copy(head, 0);
  head[32] = attested ? 0x01 | 0x04 | 0x40 : 0x01 | 0x04;
  head.writeUInt32BE(signCount, 33);
  if (!attested) return head;
  const credHead = Buffer.alloc(18);
  credHead.writeUInt16BE(attested.credentialId.length, 16);
  return Buffer.concat([head, credHead, attested.credentialId, cborEnc(attested.cose)]);
}
const clientData = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN, crossOrigin: false }), "utf8");
function registration(auth, challenge) {
  const attObj = new Map([["fmt", "none"], ["authData", authData({ attested: auth })], ["attStmt", new Map()]]);
  return { attestationObject: b64(cborEnc(attObj)), clientDataJSON: b64(clientData("webauthn.create", challenge)), transports: ["internal"] };
}
function assertion(auth, challenge, signCount, { key = auth.privateKey, userHandle = "" } = {}) {
  const ad = authData({ signCount });
  const cd = clientData("webauthn.get", challenge);
  const signed = Buffer.concat([ad, crypto.createHash("sha256").update(cd).digest()]);
  return { authenticatorData: b64(ad), clientDataJSON: b64(cd),
    signature: b64(crypto.sign("sha256", signed, { key, dsaEncoding: "der" })), userHandle };
}

/* ---------- the gate ---------- */

test("a fresh session sends a bulk email as before", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  const pv = await customSend(ck, { preview: true });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  const r = await customSend(ck);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.queued > 0, "the group email queued");
  templateKey = r.template.key;
  assert.equal(await customCount(), r.queued);
  // The sends below go by template key, so the email is saved as a template first —
  // sending alone no longer saves one (the combine, 3 December 2026).
  const saved = await api("mail.custom.saveTemplate", { audience: "supporters", create: CREATE }, { cookie: ck });
  assert.equal(saved.ok, true, JSON.stringify(saved));
});

test("a stale session is refused at the send press — send and hold alike — and only there", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  await ageSession(ck);
  const before = await customCount();
  const pv = await customSend(ck, { preview: true });
  assert.equal(pv.ok, true, `the preview is never gated: ${JSON.stringify(pv)}`);
  const send = await customSend(ck);
  assert.equal(send.status, 403, JSON.stringify(send));
  assert.equal(send.code, "auth.stepup_required");
  assert.equal(send.reauthRequired, true, "the refusal carries the marker the pop-up answers");
  const hold = await customSend(ck, { hold: true });
  assert.equal(hold.code, "auth.stepup_required", "a hold queues the same bulk mail, so it is gated the same way");
  assert.equal(await customCount(), before, "nothing was queued");
});

test("a single-recipient send is not gated", async () => {
  const ck = await sessionFor(EDITOR);
  await ageSession(ck);
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.messageId, "the test email went to its one recipient");
});

/* ---------- enrolment and the proof ---------- */

test("enrolment, the proof, and the send that follows it", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  const auth = makeAuthenticator();
  let st = await api("stepup.status", {}, { cookie: ck });
  assert.deepEqual([st.fresh, st.passkeys.length], [true, 0], "a new session is fresh, with no passkey yet");

  // Enrol by hand: options, the attestation, the finish.
  const opts = await api("stepup.register.options", {}, { cookie: ck });
  assert.equal(opts.ok, true, JSON.stringify(opts));
  const handle = opts.publicKey.user.id;
  const fin = await api("stepup.register.finish",
    { challenge: opts.publicKey.challenge, label: "Test Key", response: registration(auth, opts.publicKey.challenge) }, { cookie: ck });
  assert.equal(fin.ok, true, JSON.stringify(fin));
  st = await api("stepup.status", {}, { cookie: ck });
  assert.equal(st.passkeys.length, 1);
  assert.equal(st.passkeys[0].label, "Test Key");

  // The same authenticator cannot be added twice.
  const opts2 = await api("stepup.register.options", {}, { cookie: ck });
  const dupe = await api("stepup.register.finish",
    { challenge: opts2.publicKey.challenge, label: "Again", response: registration(auth, opts2.publicKey.challenge) }, { cookie: ck });
  assert.equal(dupe.status, 409, JSON.stringify(dupe));

  // Age the session: enrolment closes and the bulk send refuses, until the proof.
  await ageSession(ck);
  st = await api("stepup.status", {}, { cookie: ck });
  assert.equal(st.fresh, false);
  assert.equal((await api("stepup.register.options", {}, { cookie: ck })).reauthRequired, true, "enrolment asks for the proof first");
  assert.equal((await customSend(ck)).code, "auth.stepup_required");

  // The proof: options, the assertion, the finish — and the session is fresh again.
  const po = await api("stepup.prove.options", {}, { cookie: ck });
  assert.equal(po.ok, true, JSON.stringify(po));
  const proof = { challenge: po.publicKey.challenge, id: b64(auth.credentialId),
    response: assertion(auth, po.publicKey.challenge, 1, { userHandle: handle }) };
  const pf = await api("stepup.prove.finish", proof, { cookie: ck });
  assert.equal(pf.ok, true, JSON.stringify(pf));
  st = await api("stepup.status", {}, { cookie: ck });
  assert.equal(st.fresh, true, "the proof stamped the session");

  // The same proof cannot be spent twice.
  assert.equal((await api("stepup.prove.finish", proof, { cookie: ck })).code, "auth.stepup_failed", "the challenge was spent");

  // And the send that was refused now goes.
  const sent = await customSend(ck);
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.ok(sent.queued > 0);

  // The counter rule: an assertion whose count does not pass the stored one is refused.
  await ageSession(ck);
  const po2 = await api("stepup.prove.options", {}, { cookie: ck });
  const stale = await api("stepup.prove.finish", { challenge: po2.publicKey.challenge, id: b64(auth.credentialId),
    response: assertion(auth, po2.publicKey.challenge, 1, { userHandle: handle }) }, { cookie: ck });
  assert.equal(stale.code, "auth.stepup_failed", "count 1 against a stored 1");
  assert.equal((await api("stepup.status", {}, { cookie: ck })).fresh, false, "the stamp did not move");

  // A forged assertion — the right challenge, the wrong key — is refused the same way.
  const po3 = await api("stepup.prove.options", {}, { cookie: ck });
  const forged = await api("stepup.prove.finish", { challenge: po3.publicKey.challenge, id: b64(auth.credentialId),
    response: assertion(auth, po3.publicKey.challenge, 2, { key: makeAuthenticator().privateKey, userHandle: handle }) }, { cookie: ck });
  assert.equal(forged.code, "auth.stepup_failed");
  assert.equal((await api("stepup.status", {}, { cookie: ck })).fresh, false);

  // Removal asks for the proof first, then works, then the passkey is gone.
  assert.equal((await api("stepup.remove", { credentialId: b64(auth.credentialId) }, { cookie: ck })).reauthRequired, true);
  const po4 = await api("stepup.prove.options", {}, { cookie: ck });
  const pf4 = await api("stepup.prove.finish", { challenge: po4.publicKey.challenge, id: b64(auth.credentialId),
    response: assertion(auth, po4.publicKey.challenge, 2, { userHandle: handle }) }, { cookie: ck });
  assert.equal(pf4.ok, true, JSON.stringify(pf4));
  assert.equal((await api("stepup.remove", { credentialId: b64(auth.credentialId) }, { cookie: ck })).ok, true);
  st = await api("stepup.status", {}, { cookie: ck });
  assert.equal(st.passkeys.length, 0);
  assert.equal((await api("stepup.remove", { credentialId: b64(auth.credentialId) }, { cookie: ck })).status, 404, "already gone");
});

test("a challenge belongs to the session that asked for it", async () => {
  const mine = await sessionFor(MEMBERSHIP);
  const auth = makeAuthenticator();
  const opts = await api("stepup.register.options", {}, { cookie: mine });
  const fin = await api("stepup.register.finish",
    { challenge: opts.publicKey.challenge, label: "Mine", response: registration(auth, opts.publicKey.challenge) }, { cookie: mine });
  assert.equal(fin.ok, true, JSON.stringify(fin));
  const handle = opts.publicKey.user.id;
  await ageSession(mine);
  const po = await api("stepup.prove.options", {}, { cookie: mine });
  const body = { challenge: po.publicKey.challenge, id: b64(auth.credentialId),
    response: assertion(auth, po.publicKey.challenge, 1, { userHandle: handle }) };
  const other = await sessionFor(EDITOR);
  assert.equal((await api("stepup.prove.finish", body, { cookie: other })).code, "auth.stepup_failed",
    "another person's session cannot spend it");
  assert.equal((await api("stepup.prove.finish", body, { cookie: mine })).ok, true,
    "and it is still there for its own session");
});
