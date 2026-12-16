/* ops/phase5-probes.mjs — PHASE 5: THE CENTRE CONSOLE, EXERCISED END TO END.
 *
 * Multi-organisation Phase 5, 2 December 2026 — authorised by Nicholas's tap
 * the day the Phase 4 testing piece landed. ops/phase5.test.mjs drives two
 * modes:
 *
 *   uw    — the generated module is instance #1's own (org/badger-supports.json,
 *           which pins no centre key): the centre's three actions answer
 *           byte-identically to an action that does not exist, the Phase 2
 *           parity rule, because UW's channel is closed.
 *   walk  — the generated module is a TEMPORARY variant of org/lakeshore.json
 *           pinning the centre public key the driver generated through the
 *           centre key tool's own code (the committed lakeshore.json is not
 *           edited). The instance is provisioned fresh by the driver, walked
 *           to open on its own evidence (the Phase 4 path), and the centre
 *           console — booted in-process over a temporary PGlite database,
 *           its admin created through the centre-admin code path, its
 *           sends routed in-process to the instance's handler — reads its
 *           status, disables it, and reinstates it, with the negatives.
 *
 * Every person and every fact here is fictional. The only network use is
 * none: the console's sends are routed in-process, and UW's live build is
 * read by the driver, not here. Prints one line per check and a tally; the
 * exit code is the result. */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
for (const k of ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "TURNSTILE_VERIFY_URL",
                 "SPILL_SERVICE_KEYS", "SPILL_SSO_SECRET", "SPILL_SSO_CLIENTS", "SPILL_SSO_ISSUER",
                 "PUBLIC_SITE_SERVICE_KEYS", "PUBLIC_SSO_SECRET", "PUBLIC_SSO_CLIENTS", "PUBLIC_SSO_ISSUER",
                 "FORM_SYNC_SERVICE_KEYS", "NEWSLETTER_INGEST_KEY", "EMAIL_SENDS_KEY",
                 "VOL_BACKUP_KEY", "WALL_NOTES_URL",
                 "GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI"]) delete process.env[k];
const MODE = String(process.env.PHASE5_MODE || "");
import crypto from "node:crypto";
import fs from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nPhase 5 centre console — mode ${MODE || "(unset)"}, in-process, no network\n${"=".repeat(70)}`);
if (!["uw", "walk"].includes(MODE)) { console.log(" FAIL PHASE5_MODE must be uw or walk"); process.exit(1); }

const { INSTANCE } = await import("../netlify/lib/instance.generated.mjs");
const { default: handler } = await import("../netlify/functions/api.mjs");

/* The form sync is off in the shipped code (netlify/lib/sync-off.mjs, his ruling of
 * 10 December 2026); this exercise proves the door's working path — the armed push
 * answered while the instance is open, and the centre disable's own closed answer
 * while the disable stands — so the switch is lifted for it here. The off state
 * itself is proved in ops/suite_quiet.mjs §11. The lift lives in this file, not in
 * the driver: ops/phase5.test.mjs runs these probes as a child process, and the
 * switch is per-process state, so a lift in the driver could never reach the door. */
const { useSyncOff } = await import("../netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

const cookieOf = (res, name) => {
  const all = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  const c = all.find((x) => x && x.startsWith(name + "="));
  return c ? c.slice(name.length + 1).split(";")[0] : "";
};
async function apiRaw(text, headers = {}, origin = "https://connect.lakeshore.edu") {
  const res = await handler(new Request(origin + "/api", {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: text,
  }), {});
  const t = await res.text();
  let json = null; try { json = JSON.parse(t); } catch { json = null; }
  return { res, json, text: t, cookie: cookieOf(res, "__Host-bsi_sess") || cookieOf(res, "bsi_sess") };
}
const api = (action, body = {}, cookie = "", headers = {}, origin) =>
  apiRaw(JSON.stringify({ action, ...body }), { ...(cookie ? { cookie: `bsi_sess=${cookie}` } : {}), ...headers }, origin);

/* ================================================================ UW mode */
if (MODE === "uw") {
  head("UW · the home instance's channel is closed, by parity");
  check("the generated module is instance #1's own", INSTANCE.org.id === "badger-supports", J(INSTANCE.org));
  check("instance #1 pins no centre key", INSTANCE.centre && INSTANCE.centre.publicKey === "", J(INSTANCE.centre));
  const unknown = await api("zzzNoSuchActionPhase5", {}, "", {}, "https://home.badgersupports.org");
  check("the baseline: an action that does not exist", !!unknown.json && unknown.json.ok === false, J(unknown.json));
  for (const action of ["centreStatus", "centreDisable", "centreReinstate"]) {
    const r = await api(action, { payload: { kind: "connect-central-status" }, signature: "AAAA" }, "", {}, "https://home.badgersupports.org");
    check(`the ${action} door, unpinned, is indistinguishable from missing — same words, same status`,
      r.text === unknown.text && r.res.status === unknown.res.status, `${r.text} (status ${r.res.status})`);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

/* =============================================================== walk mode */
const ORIGIN = "https://connect.lakeshore.edu";
const OPERATOR = "admin@lakeshore.edu";
const MEMBER = "member@lakeshore.edu";
const BOOT_SECRET = String(process.env.BOOTSTRAP_SECRET || "");

/* ---- the instance walk to open (the Phase 4 pilot path, condensed) ---- */
head("1 · The instance is its own, and walks to open on its own evidence");
check("the generated module names the Lakeshore organisation", INSTANCE.org.id === "lakeshore", J(INSTANCE.org));
check("the variant pins the centre key the driver generated",
  !!(INSTANCE.centre && /^[A-Za-z0-9_-]{43}$/.test(INSTANCE.centre.publicKey || "")), J(INSTANCE.centre));
const boot1 = await api("bootstrap", { secret: BOOT_SECRET, username: OPERATOR, name: "Lakeshore Operator", password: "phase5-operator-pass-1", tier: "webadmin" });
check("bootstrap creates the operator the config names", !!boot1.json && boot1.json.ok === true, J(boot1.json));
const login1 = await api("login", { username: OPERATOR, password: "phase5-operator-pass-1" });
const changed = await api("changePassword", { current: "phase5-operator-pass-1", next: "phase5-operator-pass-2" }, login1.cookie);
check("the operator's forced change completes", !!changed.json && changed.json.ok === true, J(changed.json));
let opCookie = changed.cookie;
for (const id of ["organisation", "signin", "taxonomy", "settings"]) {
  const c = await api("setupConfirmStep", { step: id }, opCookie);
  check(`the operator confirms the ${id} step`, !!c.json && c.json.ok === true, J(c.json));
}
const versions = await api("adminNoticeVersions", { docId: "legal" }, opCookie);
const seedRow = versions.json && Array.isArray(versions.json.rows) ? versions.json.rows[0] : null;
const seedRes = await api("adminNoticeVersion", { docId: "legal", sha256: seedRow ? seedRow.sha256 : "" }, opCookie);
let orgDoc = null;
try { orgDoc = JSON.parse(String((seedRes.json && seedRes.json.body) || "")); } catch { orgDoc = null; }
check("the notice seed reads back for editing", !!orgDoc && Array.isArray(orgDoc.sections), J(seedRes.json).slice(0, 200));
const ORG_WORDS = "The Lakeshore Peer Support Alliance runs this site for its own members. This notice is the alliance's own, written by its operator during setup.";
if (orgDoc) {
  for (const listName of ["sections", "terms", "access"]) {
    if (Array.isArray(orgDoc[listName])) for (const entry of orgDoc[listName]) {
      if (!entry || typeof entry !== "object") continue;
      entry.html = `<p>${ORG_WORDS}</p>`;
      if (typeof entry.h === "string") entry.h = entry.h.split("Badger Supports").join("Lakeshore Peer Support Alliance");
    }
  }
  orgDoc.title = "Lakeshore Peer Support Alliance — Privacy Notice and Terms";
  orgDoc.note = ""; orgDoc.reviewNote = "";
}
const savedNotice = await api("adminSaveNotice", { docId: "legal", body: JSON.stringify(orgDoc), baseSha256: seedRow ? seedRow.sha256 : "" }, opCookie);
check("the operator saves the organisation's own notice", !!savedNotice.json && savedNotice.json.ok === true, J(savedNotice.json));
const resSave = await api("adminSaveResources", { resources: { items: [
  { id: "lakeshore-crisis-line", name: "Lakeshore Crisis Line", what: "The alliance's own crisis and referral line, entered during setup.", cats: ["mental_emotional_health"] },
  { id: "lakeshore-safety-escort", name: "Lakeshore Safety Escort", what: "The alliance's own safety escort service, entered during setup.", cats: ["safety_survivor_support"] },
] } }, opCookie);
check("the operator saves the organisation's own resource catalogue", !!resSave.json && resSave.json.ok === true, J(resSave.json));
process.env.MAIL_TRANSPORT_KEY = String(process.env.STANDALONE_MAIL_KEY || "");
const beat = await api("mailTransport", { key: String(process.env.STANDALONE_MAIL_KEY || ""), op: "check" });
check("the organisation's mail sender checks in with the provisioned key", !!beat.json && beat.json.ok === true, J(beat.json));
const imp = await api("adminImportPeople", { csv: "Email,Name\nfirst@lakeshore.edu,First Roster\n", apply: true }, opCookie);
check("the operator imports the first roster", !!imp.json && imp.json.ok === true && imp.json.preview !== true, J(imp.json));
const attest = await api("setupConfirmStep", { step: "safety" }, opCookie);
check("the operator attests the safety content is the organisation's own", !!attest.json && attest.json.ok === true, J(attest.json));
const live = await api("setupGoLive", {}, opCookie);
check("go-live succeeds on the completed evidence", !!live.json && live.json.ok === true && live.json.live === true, J(live.json));
await api("acceptNotice", {}, opCookie);
const inv = await api("adminInviteCreate", { username: MEMBER, name: "Lakeshore Member", how: "link", fields: { name: "Lakeshore Member" } }, opCookie);
const token = inv.json && inv.json.link ? (inv.json.link.split("#t=")[1] || "") : "";
const finished = await api("inviteFinish", { token, password: "phase5-member-pass-1", fields: {} });
check("the invited member finishes and holds a session", !!finished.json && finished.json.ok === true && !!finished.cookie, J(finished.json));
let memberCookie = finished.cookie;
await api("acceptNotice", {}, memberCookie);
const memberLogin = await api("login", { username: MEMBER, password: "phase5-member-pass-1" });
check("the member signs in on the open instance", !!memberLogin.json && memberLogin.json.ok === true, J(memberLogin.json));
if (memberLogin.cookie) memberCookie = memberLogin.cookie;

/* ---- the centre console, booted in-process ---- */
head("2 · The centre console: its admin, its key, its registry");
const { openCentreDb } = await import("../centre/lib/db.mjs");
const { buildCentreApp } = await import("../centre/lib/server-app.mjs");
const { createCentreAdmin, readStartingPassword } = await import("../centre/ops/centre-admin.mjs");
const { TestAuthenticator, HOST_HEADERS, readyCookie, enrol, verified } = await import("../centre/test/authenticator.mjs");
const { buildPayload, signPayload } = await import("../centre/lib/signing.mjs");
const { registryFieldsFromConfig, registeredFieldsHash } = await import("../centre/lib/registry.mjs");
/* Registration's bound hash (fix round 2), computed the way the console
 * page computes it: over the field set the config names, plus the address
 * and kind the registration carries. */
const regHash = (config, baseUrl, kind) => registeredFieldsHash({ ...registryFieldsFromConfig(config), baseUrl, kind });

const sentEnvelopes = [];
const fetchImpl = async (url, opts) => {
  const body = JSON.parse(opts.body);
  sentEnvelopes.push(body);
  const r = await apiRaw(opts.body, {}, ORIGIN);
  return { status: r.res.status, json: async () => r.json };
};
const cdb = await openCentreDb({ CENTRE_DB_DIR: String(process.env.CENTRE_DB_DIR || "") });
const capp = buildCentreApp(cdb, { fetchImpl });
async function ccall(body, cookie = "") {
  const headers = { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) };
  const out = await capp.handle({ method: "POST", path: "/api", headers, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
const { credFile } = await createCentreAdmin(cdb, String(process.env.CENTRE_HOME || ""), { name: "Pat Platform", email: "pat@example.org" });
const startPw = readStartingPassword(credFile);
check("the admin was created through the centre-admin code path, password in the credential file only", !!startPw, credFile);
const patCookie = await readyCookie(ccall, "pat@example.org", startPw, "pat's own long password 42");
check("the admin signs in and the forced first change completes", !!patCookie && patCookie.includes("centre="), patCookie.slice(0, 20));
const pat = new TestAuthenticator();
await enrol(ccall, patCookie, pat);
const pkList = await ccall({ action: "centre.passkeys.list" }, patCookie);
check("the admin enrols a passkey with a software authenticator", !!pkList.json && pkList.json.passkeys.length === 1, J(pkList.json));

/* A verified act whose body carries more than its bound parameters (the
 * register act's config), run the way centre/test/authenticator.mjs's
 * verified() runs the rest. */
async function verifiedExtra(act, params, extra = {}) {
  const opts = await ccall({ action: "centre.verify.options", act, params }, patCookie);
  if (opts.status !== 200) throw new Error(`verify.options for ${act}: ${JSON.stringify(opts.json)}`);
  const assertion = pat.assert(opts.json.publicKey.challenge);
  return ccall({ action: act, ...params, ...extra, assertion }, patCookie);
}

const uwConfig = JSON.parse(fs.readFileSync(String(process.env.PHASE5_UW_CONFIG || ""), "utf8"));
const regNoStep = await ccall({ action: "centre.instances.register", config: uwConfig, baseUrl: "https://home.badgersupports.org" }, patCookie);
check("registering an instance without step-up is refused by the console (a verified act, fix round)",
  !!regNoStep.json && regNoStep.json.code === "centre.verification_required", J(regNoStep.json));
const regUw = await verifiedExtra("centre.instances.register", { instanceId: "badger-supports", baseUrl: "https://home.badgersupports.org", kind: "netlify", configHash: regHash(uwConfig, "https://home.badgersupports.org", "netlify") }, { config: uwConfig });
check("UW registered from its config shows the channel CLOSED (no pin)",
  !!regUw.json && regUw.json.ok === true && regUw.json.instance.pinState === "closed", J(regUw.json));
const uwRefresh = await verified(ccall, patCookie, pat, "centre.instances.refresh", { instanceId: "badger-supports" }).catch((e) => ({ json: { code: "threw", error: String(e) } }));
check("a status read on UW is refused by the console before anything is signed",
  !!uwRefresh.json && uwRefresh.json.code === "centre.instance_closed", J(uwRefresh.json));
const uwGot = await ccall({ action: "centre.instances.get", instanceId: "badger-supports" }, patCookie);
check("nothing was delivered to UW", !!uwGot.json && Array.isArray(uwGot.json.deliveries) && uwGot.json.deliveries.length === 0, J(uwGot.json && uwGot.json.deliveries));

const lakeConfig = JSON.parse(fs.readFileSync(String(process.env.PHASE5_LAKE_CONFIG || ""), "utf8"));
const regLake = await verifiedExtra("centre.instances.register", { instanceId: "lakeshore", baseUrl: ORIGIN, kind: "local", configHash: regHash(lakeConfig, ORIGIN, "local") }, { config: lakeConfig });
check("Lakeshore registered from the pinned variant shows the channel pinned",
  !!regLake.json && regLake.json.ok === true && regLake.json.instance.pinState === "pinned", J(regLake.json));

/* ---- the walk ---- */
head("3 · Status, disable, reinstate — the channel walked");
const noStep = await ccall({ action: "centre.instances.refresh", instanceId: "lakeshore" }, patCookie);
check("a status read without step-up is refused by the console",
  !!noStep.json && noStep.json.code === "centre.verification_required" && noStep.json.enrolRequired === false, J(noStep.json));
const status = await verified(ccall, patCookie, pat, "centre.instances.refresh", { instanceId: "lakeshore" });
check("a status read with step-up applies and files health in the registry",
  !!status.json && status.json.ok === true && !!status.json.instance.health && status.json.instance.health.ok === true, J(status.json));
check("the health carries the instance's aggregate counts — operations data only",
  !!status.json && status.json.instance.health.counts.accounts >= 3 && status.json.instance.health.counts.admins >= 1, J(status.json.instance.health.counts));

/* ---- arming for the fix round's probes: a signed door, a passkey, a
 * remembered device and a Google state, all minted while the instance is
 * open, so the disable can be proved against completions already in
 * flight. The software authenticator is phase4-probes.mjs's construction. */
const RP_ID = "connect.lakeshore.edu";
function cborHead(major, arg) {
  const m = major << 5;
  if (arg < 24) return Buffer.from([m | arg]);
  if (arg < 256) return Buffer.from([m | 24, arg]);
  if (arg < 65536) { const b = Buffer.alloc(3); b[0] = m | 25; b.writeUInt16BE(arg, 1); return b; }
  const b = Buffer.alloc(5); b[0] = m | 26; b.writeUInt32BE(arg, 1); return b;
}
function cborEnc(v) {
  if (Buffer.isBuffer(v)) return Buffer.concat([cborHead(2, v.length), v]);
  if (typeof v === "string") { const b = Buffer.from(v, "utf8"); return Buffer.concat([cborHead(3, b.length), b]); }
  if (typeof v === "number") {
    if (Number.isInteger(v) && v >= 0) return cborHead(0, v);
    if (Number.isInteger(v) && v < 0) return cborHead(1, -1 - v);
    throw new Error("cborEnc: float not needed here");
  }
  if (Array.isArray(v)) return Buffer.concat([cborHead(4, v.length), ...v.map(cborEnc)]);
  if (v instanceof Map) { const parts = [cborHead(5, v.size)]; for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val)); return Buffer.concat(parts); }
  throw new Error("cborEnc: unsupported " + typeof v);
}
const sha256b = (x) => crypto.createHash("sha256").update(x).digest();
const b64u = (b) => Buffer.from(b).toString("base64url");
class SoftAuth {
  constructor() {
    this.credId = crypto.randomBytes(32);
    const kp = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.priv = kp.privateKey;
    const jwk = kp.publicKey.export({ format: "jwk" });
    this.x = Buffer.from(jwk.x, "base64url"); this.y = Buffer.from(jwk.y, "base64url");
    this.counter = 0;
  }
  get id() { return b64u(this.credId); }
  cose() { return cborEnc(new Map([[1, 2], [3, -7], [-1, 1], [-2, this.x], [-3, this.y]])); }
  attestation({ challenge, origin = ORIGIN, rpId = RP_ID, flags = 0x45 }) {
    const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length);
    const authData = Buffer.concat([sha256b(rpId), Buffer.from([flags]), (() => { const b = Buffer.alloc(4); b.writeUInt32BE(this.counter); return b; })(),
      Buffer.alloc(16), len, this.credId, this.cose()]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", authData], ["attStmt", new Map()]]));
    return { id: this.id, response: { attestationObject: b64u(attestationObject), clientDataJSON: b64u(clientDataJSON), transports: ["internal"] } };
  }
  assertion({ challenge, origin = ORIGIN, rpId = RP_ID }) {
    const cd = Buffer.alloc(4); cd.writeUInt32BE(++this.counter);
    const authData = Buffer.concat([sha256b(rpId), Buffer.from([0x05]), cd]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
    const raw = crypto.sign("sha256", Buffer.concat([authData, sha256b(clientDataJSON)]), { key: this.priv, dsaEncoding: "ieee-p1363" });
    return { id: this.id, response: { authenticatorData: b64u(authData), clientDataJSON: b64u(clientDataJSON), signature: b64u(raw) } };
  }
}
head("2B · Arming the doors the fix round closes, while the instance is open");
const memberAuth = new SoftAuth();
const pkRegOpts = await api("passkeyRegisterOptions", {}, memberCookie);
const pkRegFin = await api("passkeyRegisterFinish", memberAuth.attestation({ challenge: pkRegOpts.json && pkRegOpts.json.publicKey ? pkRegOpts.json.publicKey.challenge : "" }), memberCookie);
check("the member enrols a passkey while the instance is open", !!pkRegFin.json && pkRegFin.json.ok === true && pkRegFin.json.added === true, J(pkRegFin.json));
const pkAuthOpts = await api("passkeyAuthOptions", { email: MEMBER });
const pkChallenge = pkAuthOpts.json && pkAuthOpts.json.publicKey ? pkAuthOpts.json.publicKey.challenge : "";
check("a passkey authentication challenge is minted before the disable", !!pkChallenge, J(pkAuthOpts.json));
const remLogin = await api("login", { username: MEMBER, password: "phase5-member-pass-1", remember: true });
const memberRemember = remLogin.json && remLogin.json.remember ? String(remLogin.json.remember) : "";
check("a remembered device is minted before the disable", !!memberRemember, J(remLogin.json).slice(0, 120));

const SPILL_SECRET = "phase5-spill-secret-not-real-0123456789";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ "phase5-test": { secret: SPILL_SECRET } });
const signSpill = (rawBody) => {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(18).toString("base64url");
  const base = `${ts}\n${nonce}\nPOST\n/api\n${crypto.createHash("sha256").update(rawBody).digest("hex")}`;
  const sig = crypto.createHmac("sha256", SPILL_SECRET).update(base).digest("base64url");
  return { "x-spill-key-id": "phase5-test", "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig };
};
const spillCall = async (action, body = {}) => {
  const text = JSON.stringify({ action, ...body });
  return apiRaw(text, signSpill(text));
};
const doorArmed = await spillCall("spillAccountStatus", { subjects: [] });
check("the armed SPILL door answers a signed call while the instance is open", !!doorArmed.json && doorArmed.json.ok === true, J(doorArmed.json));

/* The form-sync door, armed the same way (fix round 2, N4): its own
 * keyring, the same signature scheme under the x-public-* headers.
 * formSyncPush alone is exercised — no policy-sync mapping is armed. */
const FORM_SECRET = "phase5-form-sync-secret-key-0123456789";
process.env.FORM_SYNC_SERVICE_KEYS = JSON.stringify({ "phase5-form": { secret: FORM_SECRET } });
const signForm = (rawBody) => {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(18).toString("base64url");
  const base = `${ts}\n${nonce}\nPOST\n/api\n${crypto.createHash("sha256").update(rawBody).digest("hex")}`;
  const sig = crypto.createHmac("sha256", FORM_SECRET).update(base).digest("base64url");
  return { "x-public-key-id": "phase5-form", "x-public-timestamp": ts, "x-public-nonce": nonce, "x-public-signature": sig };
};
const formCall = async (action, body = {}) => {
  const text = JSON.stringify({ action, ...body });
  return apiRaw(text, signForm(text));
};
const formArmed = await formCall("formSyncPush", { events: [] });
check("the armed form-sync door answers a signed push while the instance is open", !!formArmed.json && formArmed.json.ok === true, J(formArmed.json));

const G_CLIENT = "123456789012-abcdefghijklmnop.apps.googleusercontent.com";
const G_SECRET = "phase5-google-secret-not-real-01";
process.env.GOOGLE_SIGNIN_CLIENT_ID = G_CLIENT;
process.env.GOOGLE_SIGNIN_CLIENT_SECRET = G_SECRET;
process.env.GOOGLE_SIGNIN_REDIRECT_URI = `${ORIGIN}/api/google/callback`;
const GA = await import("../netlify/lib/google-auth.mjs");
const GKEY = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const gjwk = { ...GKEY.publicKey.export({ format: "jwk" }), kid: "phase5-k1", alg: "RS256", use: "sig" };
const gCodes = new Map();
const gb64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
GA.setGoogleTransport({
  now: () => Date.now(),
  fetch: async (u, opts = {}) => {
    const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (u === "https://www.googleapis.com/oauth2/v3/certs") return answer(200, { keys: [gjwk] });
    if (u === "https://oauth2.googleapis.com/token") {
      const f = new URLSearchParams(String(opts.body || ""));
      const rec = gCodes.get(f.get("code"));
      if (!rec || f.get("client_secret") !== G_SECRET || f.get("client_id") !== G_CLIENT ||
          crypto.createHash("sha256").update(f.get("code_verifier") || "").digest("base64url") !== rec.challenge) {
        return answer(400, { error: "invalid_grant" });
      }
      gCodes.delete(f.get("code"));
      const claims = { iss: "https://accounts.google.com", aud: G_CLIENT, azp: G_CLIENT, sub: "g-sub-phase5-member",
        email: MEMBER, email_verified: true, hd: "lakeshore.edu",
        iat: Math.floor(Date.now() / 1000) - 5, exp: Math.floor(Date.now() / 1000) + 3600, nonce: rec.nonce };
      const h = gb64({ alg: "RS256", kid: "phase5-k1", typ: "JWT" }), pl = gb64(claims);
      return answer(200, { id_token: `${h}.${pl}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${pl}`), GKEY.privateKey).toString("base64url")}` });
    }
    throw new Error("the exercise opens no network connection: " + u);
  },
});
const gStartRaw = await apiRaw(JSON.stringify({ action: "googleStart", email: MEMBER, door: "main" }), {});
const gUrl = gStartRaw.json && gStartRaw.json.ok ? new URL(gStartRaw.json.url) : null;
const gBinder = (() => {
  const all = typeof gStartRaw.res.headers.getSetCookie === "function" ? gStartRaw.res.headers.getSetCookie() : [gStartRaw.res.headers.get("set-cookie") || ""];
  const c = all.find((x) => x && x.startsWith(GA.BINDER_COOKIE + "="));
  return c ? c.slice(GA.BINDER_COOKIE.length + 1).split(";")[0] : "";
})();
check("a Google sign-in state is minted before the disable", !!gUrl && !!gBinder, J(gStartRaw.json).slice(0, 160));

const disNoStep = await ccall({ action: "centre.disable.issue", instanceId: "lakeshore", reason: "safety" }, patCookie);
check("a disable without step-up is refused by the console", !!disNoStep.json && disNoStep.json.code === "centre.verification_required", J(disNoStep.json));
const stillIn = await api("login", { username: MEMBER, password: "phase5-member-pass-1" });
check("the member still signs in — the refused disable changed nothing", !!stillIn.json && stillIn.json.ok === true, J(stillIn.json));
const badReasonConsole = await ccall({ action: "centre.disable.issue", instanceId: "lakeshore", reason: "policy" }, patCookie);
check("a reason other than safety/abuse is refused by the console", !!badReasonConsole.json && badReasonConsole.json.code === "centre.disable_reason", J(badReasonConsole.json));

const dis = await verified(ccall, patCookie, pat, "centre.disable.issue", { instanceId: "lakeshore", reason: "safety" });
check("a disable with step-up (safety) is applied by the instance", !!dis.json && dis.json.ok === true && dis.json.outcome === "applied", J(dis.json));
const NOT_OPEN = "This site is not open yet. Its operator is still setting it up.";
const memberRefused = await api("login", { username: MEMBER, password: "phase5-member-pass-1" });
check("while disabled, a member's sign-in refuses with the setup gate's closed answer",
  !!memberRefused.json && memberRefused.json.ok === false && memberRefused.json.error === NOT_OPEN && memberRefused.json.setup === true, J(memberRefused.json));
const memberActionRefused = await api("boot", {}, memberCookie);
check("while disabled, a member's session action refuses the same way",
  !!memberActionRefused.json && memberActionRefused.json.ok === false && memberActionRefused.json.error === NOT_OPEN, J(memberActionRefused.json));
const opLogin = await api("login", { username: OPERATOR, password: "phase5-operator-pass-2" });
check("the config-named operator still signs in while disabled", !!opLogin.json && opLogin.json.ok === true && !!opLogin.cookie, J(opLogin.json));
if (opLogin.cookie) opCookie = opLogin.cookie;
await api("acceptNotice", {}, opCookie).catch(() => {});
const opState = await api("setupState", {}, opCookie);
check("the operator reads the disable state where setup state is surfaced, naming reason, admin and time",
  !!opState.json && !!opState.json.centreDisable && opState.json.centreDisable.reason === "safety" && opState.json.centreDisable.admin === "Pat Platform" && !!opState.json.centreDisable.at,
  J(opState.json && opState.json.centreDisable));
check("the disable never touched setup.live", !!opState.json && opState.json.live === true, J(opState.json && { live: opState.json.live }));

/* ---- the fix round: while the disable stands, every other door closes ---- */
head("3B · While the disable stands: signed doors, sign-in completions, submissions, operator writes");
const doorRefused = await spillCall("spillAccountStatus", { subjects: [] });
check("while disabled, a signed SPILL-door call refuses with the closed answer",
  !!doorRefused.json && doorRefused.json.ok === false && doorRefused.json.error === NOT_OPEN && doorRefused.json.setup === true, J(doorRefused.json));
const doorRefused2 = await spillCall("spillResourceExport", {});
check("while disabled, the signed resource export refuses the same way",
  !!doorRefused2.json && doorRefused2.json.ok === false && doorRefused2.json.error === NOT_OPEN, J(doorRefused2.json));
const formRefused = await formCall("formSyncPush", { events: [] });
check("while disabled, a signed form-sync push refuses with the closed answer (fix round 2)",
  !!formRefused.json && formRefused.json.ok === false && formRefused.json.error === NOT_OPEN && formRefused.json.setup === true, J(formRefused.json));
const resumeRefused = await api("resume", { remember: memberRemember });
check("while disabled, resume refuses for a non-operator — and does not spend the token",
  !!resumeRefused.json && resumeRefused.json.ok === false && resumeRefused.json.error === NOT_OPEN, J(resumeRefused.json));
const pkFinRefused = await api("passkeyAuthFinish", memberAuth.assertion({ challenge: pkChallenge }));
check("while disabled, a passkey sign-in completion refuses for a non-operator, with the closed answer",
  !!pkFinRefused.json && pkFinRefused.json.ok === false && pkFinRefused.json.error === NOT_OPEN && pkFinRefused.json.setup === true, J(pkFinRefused.json));
const gCode = "code-" + crypto.randomBytes(12).toString("base64url");
if (gUrl) gCodes.set(gCode, { nonce: gUrl.searchParams.get("nonce"), challenge: gUrl.searchParams.get("code_challenge") });
const gRes = await handler(new Request(`${ORIGIN}/api/google/callback?code=${encodeURIComponent(gCode)}&state=${encodeURIComponent(gUrl ? gUrl.searchParams.get("state") : "")}`, {
  method: "GET", headers: gBinder ? { cookie: `${GA.BINDER_COOKIE}=${gBinder}` } : {},
}), {});
const gLoc = gRes.headers.get("location") || "";
check("while disabled, a Google callback completion refuses for a non-operator whose state was minted before the disable — a 303 to off, and no session",
  gRes.status === 303 && gLoc === "/?google=off#/signin" && !cookieOf(gRes, "__Host-bsi_sess") && !cookieOf(gRes, "bsi_sess"), gLoc);
const surveyRefused = await api("exitSurveySubmit", { token: "phase5-no-such-token", answers: {} });
check("while disabled, a public submission (the exit survey) refuses with the closed answer",
  !!surveyRefused.json && surveyRefused.json.ok === false && surveyRefused.json.error === NOT_OPEN, J(surveyRefused.json));
const reportRefused = await api("reportProblem", { ref: "phase5-probe", source: "client", action: "boot", detail: "probe" }, memberCookie);
check("while disabled, a problem report refuses the same way",
  !!reportRefused.json && reportRefused.json.ok === false && reportRefused.json.error === NOT_OPEN, J(reportRefused.json));
const opWriteRefused = await api("adminSaveResources", { resources: { items: [
  { id: "lakeshore-crisis-line", name: "Lakeshore Crisis Line", what: "Changed while disabled.", cats: ["mental_emotional_health"] },
] } }, opCookie);
check("while disabled, an operator's mutating setup action refuses — the admitted set is read-only in effect",
  !!opWriteRefused.json && opWriteRefused.json.ok === false && opWriteRefused.json.error === NOT_OPEN, J(opWriteRefused.json));
const opImportRefused = await api("adminImportPeople", { csv: "Email,Name\nsecond@lakeshore.edu,Second Roster\n", apply: true }, opCookie);
check("while disabled, an operator's roster write refuses too",
  !!opImportRefused.json && opImportRefused.json.ok === false && opImportRefused.json.error === NOT_OPEN, J(opImportRefused.json));
const opReadWorks = await api("setupState", {}, opCookie);
check("while disabled, an operator read still works — the disable state is still readable",
  !!opReadWorks.json && !!opReadWorks.json.centreDisable && opReadWorks.json.centreDisable.reason === "safety", J(opReadWorks.json && opReadWorks.json.centreDisable));

/* ---- the fix round: the replay hole (H3), at the instance's own door ---- */
head("3C · A refusal row first, then the genuine instruction: it applies, is recorded, and cannot replay");
const h3Id = crypto.randomUUID();
const h3Wrong = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const h3Payload = buildPayload("connect-central-disable", { v: 1, kind: "connect-central-disable", id: h3Id, instance: "lakeshore", reason: "abuse", admin: "Pat Platform", issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString() });
const h3Bad = await api("centreDisable", { payload: h3Payload, signature: signPayload(h3Wrong.privateKey.export({ format: "jwk" }), h3Payload) });
check("a bad-signature envelope carrying the id is refused — its refusal row lands first",
  !!h3Bad.json && h3Bad.json.ok === false && h3Bad.json.refused === "centre.signature", J(h3Bad.json));
const h3CentreJwk = JSON.parse(String(process.env.CENTRE_SIGNING_KEY || "{}"));
const h3Good = await api("centreDisable", { payload: h3Payload, signature: signPayload(h3CentreJwk, h3Payload) });
check("the genuine instruction with that same id still applies — the refusal never occupied its slot",
  !!h3Good.json && h3Good.json.ok === true && h3Good.json.applied === true, J(h3Good.json));
const h3State = await api("setupState", {}, opCookie);
check("the second disable stands, with its own reason", !!h3State.json && !!h3State.json.centreDisable && h3State.json.centreDisable.reason === "abuse" && h3State.json.centreDisable.admin === "Pat Platform",
  J(h3State.json && h3State.json.centreDisable));

/* ---- negatives, at the instance's own door ---- */
head("4 · Negatives at the instance's door");
const appliedDisable = [...sentEnvelopes].reverse().find((e) => e.action === "centreDisable");
check("the applied disable envelope was captured from the console's own send", !!appliedDisable, "");
const replay = await api("centreDisable", appliedDisable || {});
check("a replayed instruction is refused", !!replay.json && replay.json.ok === false && replay.json.refused === "centre.replay", J(replay.json));
const other = crypto.generateKeyPairSync("ed25519");
const wrongPayload = buildPayload("connect-central-disable", { v: 1, kind: "connect-central-disable", id: crypto.randomUUID(), instance: "lakeshore", reason: "safety", admin: "Pat Platform", issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString() });
const wrongSig = signPayload(other.privateKey.export({ format: "jwk" }), wrongPayload);
const wrong = await api("centreDisable", { payload: wrongPayload, signature: wrongSig });
check("a wrong-key signature is refused", !!wrong.json && wrong.json.ok === false && wrong.json.refused === "centre.signature", J(wrong.json));
const centreJwk = JSON.parse(String(process.env.CENTRE_SIGNING_KEY || "{}"));
const expPayload = buildPayload("connect-central-disable", { v: 1, kind: "connect-central-disable", id: crypto.randomUUID(), instance: "lakeshore", reason: "safety", admin: "Pat Platform", issuedAt: new Date(Date.now() - 48 * 3600e3).toISOString(), expiresAt: new Date(Date.now() - 24 * 3600e3).toISOString() });
const expired = await api("centreDisable", { payload: expPayload, signature: signPayload(centreJwk, expPayload) });
check("an expired instruction is refused", !!expired.json && expired.json.ok === false && expired.json.refused === "centre.expired", J(expired.json));
const badPayload = buildPayload("connect-central-disable", { v: 1, kind: "connect-central-disable", id: crypto.randomUUID(), instance: "lakeshore", reason: "policy", admin: "Pat Platform", issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString() });
const badReason = await api("centreDisable", { payload: badPayload, signature: signPayload(centreJwk, badPayload) });
check("a reason other than safety/abuse is refused by the instance", !!badReason.json && badReason.json.ok === false && badReason.json.refused === "centre.reason", J(badReason.json));

/* ---- reinstate ---- */
head("5 · Reinstate, and the enrol-required refusal");
const disList = await ccall({ action: "centre.disable.list", instanceId: "lakeshore" }, patCookie);
const standingDisable = disList.json && Array.isArray(disList.json.disables) ? disList.json.disables.find((d) => d.outcome === "applied") : null;
check("the console's record names the standing disable the reinstate binds (fix round) — the console-issued safety disable; the H3 instruction went to the instance's door directly, so it is the instance's record, not the console's",
  !!standingDisable && standingDisable.reason === "safety", J(disList.json && disList.json.disables));
const reinWrong = await verified(ccall, patCookie, pat, "centre.disable.reinstate", { instanceId: "lakeshore", disableInstructionId: "not-the-standing-disable" }).catch((e) => ({ json: { code: "threw", error: String(e) } }));
check("a reinstate verified against another disable is refused by the console",
  !!reinWrong.json && reinWrong.json.ok !== true && reinWrong.json.code === "centre.verification_failed", J(reinWrong.json));

/* Fix round 2, at the instance's own door: the standing disable is now the
 * H3 instruction (section 3C, sent to the door directly), so a reinstate
 * naming the console's earlier safety disable — well signed, fresh, the
 * genuine centre key — names a disable that no longer stands, and the
 * instance refuses it on the wire binding; the disable still stands. */
const wireTimes = { issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString() };
const mismatchPayload = buildPayload("connect-central-reinstate", { v: 1, kind: "connect-central-reinstate", id: crypto.randomUUID(), instance: "lakeshore", disable: standingDisable ? standingDisable.instruction_id : "", admin: "Pat Platform", ...wireTimes });
const mismatch = await api("centreReinstate", { payload: mismatchPayload, signature: signPayload(centreJwk, mismatchPayload) });
check("a reinstate naming a different disable than the one standing is refused by the instance (fix round 2)",
  !!mismatch.json && mismatch.json.ok === false && mismatch.json.refused === "centre.disable_mismatch", J(mismatch.json));
const stillDisabled = await api("setupState", {}, opCookie);
check("the disable still stands after the mismatched reinstate — the H3 abuse disable, by its surfaced facts",
  !!stillDisabled.json && !!stillDisabled.json.centreDisable && stillDisabled.json.centreDisable.reason === "abuse" && stillDisabled.json.centreDisable.admin === "Pat Platform",
  J(stillDisabled.json && stillDisabled.json.centreDisable));
/* The matching reinstate, at the door: it names the standing H3 disable,
 * and only it lifts the instance. */
const liftPayload = buildPayload("connect-central-reinstate", { v: 1, kind: "connect-central-reinstate", id: crypto.randomUUID(), instance: "lakeshore", disable: h3Id, admin: "Pat Platform", issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString() });
const lift = await api("centreReinstate", { payload: liftPayload, signature: signPayload(centreJwk, liftPayload) });
check("a reinstate naming the standing disable is applied at the instance's door (fix round 2)",
  !!lift.json && lift.json.ok === true && lift.json.applied === true, J(lift.json));
const liftedState = await api("setupState", {}, opCookie);
check("the disable is cleared by the matching reinstate", !!liftedState.json && liftedState.json.centreDisable === null, J(liftedState.json && { centreDisable: liftedState.json.centreDisable }));

/* The console flow, end to end with matching ids: the console disables
 * again, and its reinstate — bound on the console side and on the wire to
 * that disable — is applied. */
const dis2 = await verified(ccall, patCookie, pat, "centre.disable.issue", { instanceId: "lakeshore", reason: "safety" });
check("the console disables again, so its own reinstate flow can run", !!dis2.json && dis2.json.ok === true && dis2.json.outcome === "applied", J(dis2.json));
const disList2 = await ccall({ action: "centre.disable.list", instanceId: "lakeshore" }, patCookie);
const currentStanding = disList2.json && Array.isArray(disList2.json.disables) ? disList2.json.disables.find((d) => d.outcome === "applied") : null;
check("the console's record names the new standing disable", !!currentStanding && currentStanding.instruction_id !== (standingDisable ? standingDisable.instruction_id : ""), J(disList2.json && disList2.json.disables));
const rein = await verified(ccall, patCookie, pat, "centre.disable.reinstate", { instanceId: "lakeshore", disableInstructionId: currentStanding ? currentStanding.instruction_id : "" });
check("a reinstate with step-up is applied", !!rein.json && rein.json.ok === true && rein.json.outcome === "reinstated", J(rein.json));
const backIn = await api("login", { username: MEMBER, password: "phase5-member-pass-1" });
check("the member signs in again after reinstate", !!backIn.json && backIn.json.ok === true, J(backIn.json));
const h3Replay = await api("centreDisable", { payload: h3Payload, signature: signPayload(h3CentreJwk, h3Payload) });
check("the applied H3 instruction, replayed after reinstate, is refused — it was recorded as applied",
  !!h3Replay.json && h3Replay.json.ok === false && h3Replay.json.refused === "centre.replay", J(h3Replay.json));
const resumeBack = await api("resume", { remember: memberRemember });
check("the remembered device the disable refused still resumes after reinstate — the refusal spent nothing",
  !!resumeBack.json && resumeBack.json.ok === true, J(resumeBack.json));
const opState2 = await api("setupState", {}, opCookie);
check("the disable state is cleared, and setup.live still stands", !!opState2.json && opState2.json.centreDisable === null && opState2.json.live === true, J(opState2.json && { centreDisable: opState2.json.centreDisable, live: opState2.json.live }));

const sam = await createCentreAdmin(cdb, String(process.env.CENTRE_HOME || ""), { name: "Sam Second", email: "sam@example.org" });
const samCookie = await readyCookie(ccall, "sam@example.org", readStartingPassword(sam.credFile), "sam's own long password 42");
const samRefresh = await ccall({ action: "centre.instances.refresh", instanceId: "lakeshore" }, samCookie);
check("an admin with no passkey enrolled cannot issue — the enrol-required refusal",
  !!samRefresh.json && samRefresh.json.code === "centre.verification_required" && samRefresh.json.enrolRequired === true, J(samRefresh.json));

await cdb.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
