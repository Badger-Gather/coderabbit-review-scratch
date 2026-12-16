/* ops/standalone-probes.mjs — STANDALONE OPERATION, PROBED FROM INSIDE THE INSTANCE.
 *
 * Multi-organisation Phase 2, 30 November 2026. This file is not run on its own: ops/standalone.test.mjs
 * generates netlify/lib/instance.generated.mjs from a NON-HOME organisation's config, then starts this
 * file as a child process with a scrubbed environment (nothing inherited but PATH and HOME), and this
 * file boots the real function against a fresh in-memory database and drives it the way
 * ops/suite_passkeys.mjs drives it — through the router's own entry point, with a software authenticator
 * for the passkey ceremonies. Two modes, named by STANDALONE_MODE:
 *
 *   doorless — org/example.json, a fictional second organisation: every door keyring unset, no Google
 *              client configured, no mail keys. Proves the instance runs whole on its own config: its
 *              own operator account, its own sign-in surface, password / invitation / reset-code /
 *              passkey sign-in with Google absent, its own settings written and read back, the health
 *              registry reporting its connections as states rather than crashing, and every server
 *              door shut — five answering exactly what an action that does not exist answers, the
 *              form-sync door refusing in its own handler's words, recorded as the exception it is.
 *   paired   — the same fictional organisation with its SPILL door recorded as paired in a temporary
 *              config, and the door's keyring present in the environment. Proves the pairing is
 *              configuration and keyrings alone: the same build, the door shut unsigned and open to a
 *              correctly signed call, and no other door opened by it.
 *
 *   wizard   — Phase 3, 30 November 2026: the doorless flow, run with the secrets a real
 *              provisioning run generated (ops/provision-instance.mjs --target local --apply
 *              against this same config; the standalone suite reads them out of the instance's
 *              environment file). Its point is provenance: the instance below was stood up by
 *              the provisioning script, and it walks the setup wizard (section 3B, which the
 *              doorless run also walks) to open on its own evidence.
 *
 * Every person and every fact here is fictional. It opens no network connection. Prints one line per
 * check and a tally; the exit code is the result.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
for (const k of ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "TURNSTILE_VERIFY_URL"]) delete process.env[k];
const MODE = String(process.env.STANDALONE_MODE || "");
if (MODE === "doorless" || MODE === "wizard") {
  for (const k of ["SPILL_SERVICE_KEYS", "SPILL_SSO_SECRET", "SPILL_SSO_CLIENTS", "SPILL_SSO_ISSUER",
                   "PUBLIC_SITE_SERVICE_KEYS", "PUBLIC_SSO_SECRET", "PUBLIC_SSO_CLIENTS", "PUBLIC_SSO_ISSUER",
                   "FORM_SYNC_SERVICE_KEYS", "MAIL_TRANSPORT_KEY", "NEWSLETTER_INGEST_KEY", "EMAIL_SENDS_KEY",
                   "VOL_BACKUP_KEY", "WALL_NOTES_URL",
                   "GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI"]) delete process.env[k];
}
import crypto from "node:crypto";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nStandalone operation — mode ${MODE || "(unset)"}, in-process, no network\n${"=".repeat(70)}`);
if (MODE !== "doorless" && MODE !== "paired" && MODE !== "wizard") { console.log(" FAIL STANDALONE_MODE must be doorless, paired or wizard"); process.exit(1); }

const { INSTANCE } = await import("../netlify/lib/instance.generated.mjs");
const { sql } = await import("../netlify/lib/db.mjs");
const { WEB_ADMIN_ACCOUNT, AREAS, acadYear } = await import("../netlify/lib/store.mjs");
const { TZ } = await import("../netlify/lib/evtime.mjs");
const { default: handler } = await import("../netlify/functions/api.mjs");

const ORIGIN = "https://connect.example.edu";
const RP_ID = "connect.example.edu";
const OPERATOR = "admin@example.edu";
const MEMBER = "member@example.edu";
const BOOT_SECRET = String(process.env.BOOTSTRAP_SECRET || "");

const cookieOf = (res, name) => {
  const all = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  const c = all.find((x) => x && x.startsWith(name + "="));
  return c ? c.slice(name.length + 1).split(";")[0] : "";
};
async function apiRaw(text, headers = {}) {
  const res = await handler(new Request(ORIGIN + "/api", {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: text,
  }), {});
  const t = await res.text();
  let json = null; try { json = JSON.parse(t); } catch { json = null; }
  return { res, json, text: t, cookie: cookieOf(res, "__Host-bsi_sess") || cookieOf(res, "bsi_sess") };
}
const api = (action, body = {}, cookie = "", headers = {}) =>
  apiRaw(JSON.stringify({ action, ...body }), { ...(cookie ? { cookie: `bsi_sess=${cookie}` } : {}), ...headers });

/* ------------------------------------------------- the software authenticator
 * The same construction as ops/suite_passkeys.mjs: a real EC P-256 key pair signing real WebAuthn
 * payloads, so the server's verification runs in full. */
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
  if (v instanceof Map) {
    const parts = [cborHead(5, v.size)];
    for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val));
    return Buffer.concat(parts);
  }
  throw new Error("cborEnc: unsupported " + typeof v);
}
const sha256 = (x) => crypto.createHash("sha256").update(x).digest();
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
    const authData = Buffer.concat([sha256(rpId), Buffer.from([flags]), (() => { const b = Buffer.alloc(4); b.writeUInt32BE(this.counter); return b; })(),
      Buffer.alloc(16), len, this.credId, this.cose()]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", authData], ["attStmt", new Map()]]));
    return { id: this.id, response: { attestationObject: b64u(attestationObject), clientDataJSON: b64u(clientDataJSON), transports: ["internal"] } };
  }
  assertion({ challenge, origin = ORIGIN, rpId = RP_ID }) {
    const cd = Buffer.alloc(4); cd.writeUInt32BE(++this.counter);
    const authData = Buffer.concat([sha256(rpId), Buffer.from([0x05]), cd]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
    const raw = crypto.sign("sha256", Buffer.concat([authData, sha256(clientDataJSON)]), { key: this.priv, dsaEncoding: "ieee-p1363" });
    return { id: this.id, response: { authenticatorData: b64u(authData), clientDataJSON: b64u(clientDataJSON), signature: b64u(raw) } };
  }
}

/* ---------------------------------------------------------------- 0 · the instance is its own */
head("0 · The config in force is the fictional organisation's");
check("the generated module names the example organisation", INSTANCE.org.id === "example", J(INSTANCE.org));
check("the operator account is the config's own", INSTANCE.operator.account === OPERATOR && WEB_ADMIN_ACCOUNT === OPERATOR, WEB_ADMIN_ACCOUNT);
check("the programme name is the config's own", INSTANCE.org.programName === "Example Connect", INSTANCE.org.programName);
check("the Google domains are the config's own", JSON.stringify(INSTANCE.identity.googleDomains) === JSON.stringify(["example.edu"]), J(INSTANCE.identity.googleDomains));
check("the time zone is the config's own, in both exports", INSTANCE.year.timezone === "America/New_York" && TZ === "America/New_York", TZ);
check("the taxonomy the code serves is the config's own",
  JSON.stringify(AREAS) === JSON.stringify([
    { id: "outreach", title: "Outreach" }, { id: "support", title: "Peer Support" }, { id: "operations", title: "Operations" }]),
  J(AREAS));
check("no SPILL roles ride along unpaired", INSTANCE.taxonomy.spill.roles.length === 0, J(INSTANCE.taxonomy.spill));
check("the year turns on the config's boundary in the config's zone",
  acadYear(new Date("2026-07-01T03:30:00Z")) === 2025 && acadYear(new Date("2026-07-01T04:30:00Z")) === 2026,
  `${acadYear(new Date("2026-07-01T03:30:00Z"))} / ${acadYear(new Date("2026-07-01T04:30:00Z"))} — 04:30Z is 00:30 in New York and 23:30 in Chicago, so only the config's zone gives 2026`);
if (MODE === "doorless" || MODE === "wizard") {
  check("every door is recorded closed", INSTANCE.doors.spill.paired === false && INSTANCE.doors.public.paired === false && INSTANCE.doors.formSync.paired === false, J(INSTANCE.doors));
  check("the environment carries no door keyring and no Google client",
    !process.env.SPILL_SERVICE_KEYS && !process.env.PUBLIC_SITE_SERVICE_KEYS && !process.env.FORM_SYNC_SERVICE_KEYS &&
    !process.env.GOOGLE_SIGNIN_CLIENT_ID && !process.env.MAIL_TRANSPORT_KEY);
} else {
  check("the SPILL door is recorded paired, the others still closed",
    INSTANCE.doors.spill.paired === true && INSTANCE.doors.public.paired === false && INSTANCE.doors.formSync.paired === false, J(INSTANCE.doors));
}

if (MODE === "paired") {
  /* ------------------------------------------------- the pairing: configuration and keyrings alone */
  head("P · The pairing is configuration and keyrings alone");
  const unknown = await api("zzzNoSuchActionPhase2", {});
  const sameAnswer = (a, b) => a.text === b.text && a.res.status === b.res.status;
  const unsigned = await api("spillAccountStatus", { subjects: [] });
  check("unsigned, the paired door still answers as an action that does not exist — same words, same status",
    sameAnswer(unsigned, unknown), unsigned.text);
  const SPILL_SECRET = String(process.env.STANDALONE_SPILL_SECRET || "");
  const sign = (rawBody, tsOverride) => {
    const ts = tsOverride || String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(18).toString("base64url");
    const base = `${ts}\n${nonce}\nPOST\n/api\n${crypto.createHash("sha256").update(rawBody).digest("hex")}`;
    const sig = crypto.createHmac("sha256", SPILL_SECRET).update(base).digest("base64url");
    return { "x-spill-key-id": "standalone-test", "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig };
  };
  const bodyText = JSON.stringify({ action: "spillAccountStatus", subjects: [] });
  const signed = await apiRaw(bodyText, sign(bodyText));
  check("signed with the keyring the environment carries, the door answers",
    !!signed.json && signed.json.ok === true && Array.isArray(signed.json.people), J(signed.json));
  const staleBody = JSON.stringify({ action: "spillAccountStatus", subjects: [] });
  const stale = await apiRaw(staleBody, sign(staleBody, String(Math.floor(Date.now() / 1000) - 3600)));
  check("a stale signature is refused like no signature", sameAnswer(stale, unknown), stale.text);
  const pubUnsigned = await api("publicEvents", {});
  check("pairing one door opens no other", sameAnswer(pubUnsigned, unknown), pubUnsigned.text);
  const fsrP = await api("formSyncPush", { events: [] });
  check("and the form sync door still refuses, its keyring being a different one entirely",
    !!fsrP.json && fsrP.json.ok === false && /refused/i.test(String(fsrP.json.error || "")), fsrP.text);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

/* ---------------------------------------------------------------- 1 · the sign-in surface, Google absent */
head("1 · The sign-in surface, with no Google client and the switch unread");
const cfg = await api("signinConfig", {});
check("the sign-in form is offered no Google door", !!cfg.json && cfg.json.ok === true && cfg.json.google === false, J(cfg.json));
check("the domains the form names are the instance's own", !!cfg.json && JSON.stringify(cfg.json.domains) === JSON.stringify(["example.edu"]), J(cfg.json && cfg.json.domains));
check("a fresh instance starts closed, and the sign-in answer says so (Phase 3)",
  !!cfg.json && !!cfg.json.setup && cfg.json.setup.live === false, J(cfg.json && cfg.json.setup));
const g = await api("googleStart", { email: MEMBER, door: "main" });
check("starting Google sign-in refuses cleanly — a sentence, not a crash, and no session",
  !!g.json && g.json.ok === false && !g.cookie, J(g.json));

/* ---------------------------------------------------------------- 2 · every door shut, by parity */
head("2 · Doorless: a server door answers exactly what a missing action answers");
const unknown = await api("zzzNoSuchActionPhase2", {});
check("the baseline: an action that does not exist", !!unknown.json && unknown.json.ok === false, J(unknown.json));
for (const [label, action, body] of [
  ["SPILL", "spillAccountStatus", { subjects: [] }],
  ["public website", "publicEvents", {}],
  ["mail transport", "mailTransport", {}],
  ["newsletter ingest", "ingestNewsletter", {}],
  ["volunteer backup", "volBackup", {}],
]) {
  const r = await api(action, body);
  check(`the ${label} door, unkeyed, is indistinguishable from missing — same words, same status`,
    r.text === unknown.text && r.res.status === unknown.res.status, `${r.text} (status ${r.res.status})`);
}
/* The form-sync door is the exception, and the probes record it rather than smoothing it
 * over: it refuses inside its own handler, before anything is staged, in its own words —
 * shut, but announcing itself, where the five doors above answer as if they did not exist.
 * Giving it the same parity is a behaviour change on instance #1, for a later phase to
 * decide; this phase's business is that the door is shut. */
const fsr = await api("formSyncPush", { events: [] });
check("the form sync door, unkeyed, is refused by its own handler — shut, in its own words, nothing staged",
  !!fsr.json && fsr.json.ok === false && /refused/i.test(String(fsr.json.error || "")), `${fsr.text} (status ${fsr.res.status})`);

/* ---------------------------------------------------------------- 3 · bootstrap and the password door */
head("3 · The first account is the instance's own operator, through bootstrap");
const wrongSecret = await api("bootstrap", { secret: "not-the-secret", username: OPERATOR, name: "Example Operator", password: "standalone-operator-pass-1", tier: "webadmin" });
check("bootstrap with the wrong secret answers as a missing action", wrongSecret.text === unknown.text && wrongSecret.res.status === unknown.res.status, wrongSecret.text);
const boot1 = await api("bootstrap", { secret: BOOT_SECRET, username: OPERATOR, name: "Example Operator", password: "standalone-operator-pass-1", tier: "webadmin" });
check("bootstrap creates the operator the config names", !!boot1.json && boot1.json.ok === true && boot1.json.username === OPERATOR && boot1.json.tier === "webadmin", J(boot1.json));
const login1 = await api("login", { username: OPERATOR, password: "standalone-operator-pass-1" });
check("the operator signs in with the starter password and is told to change it",
  !!login1.json && login1.json.ok === true && !!login1.cookie, J(login1.json));
const changed = await api("changePassword", { current: "standalone-operator-pass-1", next: "standalone-operator-pass-2" }, login1.cookie);
check("the forced change completes", !!changed.json && changed.json.ok === true && !!changed.cookie, J(changed.json));
let opCookie = changed.cookie;
const acceptWhileClosed = await api("acceptNotice", {}, opCookie);
check("while closed, the operator cannot accept a notice that is not the organisation's yet — and is not asked to (Phase 3)",
  !!acceptWhileClosed.json && acceptWhileClosed.json.ok === false && acceptWhileClosed.json.setup === true, J(acceptWhileClosed.json));
const bootPayload = await api("boot", {}, opCookie);
check("the member experience boots for the operator",
  !!bootPayload.json && bootPayload.json.ok === true && JSON.stringify(bootPayload.json).includes(OPERATOR), J(bootPayload.json).slice(0, 200));
const groups = await api("emailCheck", {}, opCookie);
const groupText = JSON.stringify(groups.json || {});
check("the units the instance's own tools offer are the config's, not the home organisation's",
  !!groups.json && groups.json.ok === true && ["Outreach", "Peer Support", "Operations"].every((t) => groupText.includes(t)) && !groupText.includes("Wellness & Support"),
  groupText.slice(0, 200));


/* ---------------------------------------------------------------- 3B · the setup wizard (Phase 3)
 * The instance was born closed (its content profile is "empty"). What follows is the walk
 * its operator takes: the closed refusals first, then each step finished the way the wizard
 * requires — confirmations for the configuration facts, evidence for the rest — and go-live
 * last. The mail step's key arrives as STANDALONE_MAIL_KEY (in the wizard run, the very key
 * provisioning generated into the instance's environment file) and enters the environment
 * here, at the moment the organisation's own sender would first check in: before this
 * section the instance has no mail key at all, which is what sections 0–3 ran against. */
head("3B · The setup wizard: closed at birth, opened on its own evidence");
const lookupClosed = await api("signinLookup", { email: MEMBER });
check("a member's sign-in lookup is refused while closed, with the setup flag",
  !!lookupClosed.json && lookupClosed.json.ok === false && lookupClosed.json.setup === true, J(lookupClosed.json));
const inviteClosed = await api("inviteOpen", { token: "no-such-token" });
check("an invitation cannot be opened while closed",
  !!inviteClosed.json && inviteClosed.json.ok === false && inviteClosed.json.setup === true, J(inviteClosed.json));
const noticeClosed = await api("noticeDoc", {});
check("the notice is not served while closed — it is not this organisation's yet",
  !!noticeClosed.json && noticeClosed.json.ok === false && noticeClosed.json.setup === true, J(noticeClosed.json));
const state0 = await api("setupState", {}, opCookie);
const stepOf = (st, id) => ((st.json && st.json.steps) || []).find((s) => s.id === id) || {};
check("the wizard's state reads: not live, eight steps",
  !!state0.json && state0.json.ok === true && state0.json.live === false && Array.isArray(state0.json.steps) && state0.json.steps.length === 8,
  J(state0.json && { live: state0.json.live, steps: (state0.json.steps || []).length }));
check("at birth the evidence steps are all unfinished",
  ["legal", "safety", "mail", "roster"].every((id) => stepOf(state0, id).done === false),
  J((state0.json.steps || []).map((s) => [s.id, s.done])));
const early = await api("setupGoLive", {}, opCookie);
check("go-live refuses while evidence is missing, naming what is missing",
  !!early.json && early.json.ok === false && Array.isArray(early.json.missing) && ["legal", "safety", "mail", "roster"].every((id) => early.json.missing.includes(id)),
  J(early.json));
for (const id of ["organisation", "signin", "taxonomy", "settings"]) {
  const c = await api("setupConfirmStep", { step: id }, opCookie);
  check(`the operator confirms the ${id} step from the facts in front of them`, !!c.json && c.json.ok === true, J(c.json));
}
const confEvidence = await api("setupConfirmStep", { step: "legal" }, opCookie);
check("an evidence step cannot be confirmed — it is finished by the work, not by a press",
  !!confEvidence.json && confEvidence.json.ok === false, J(confEvidence.json));
const confSafetyEarly = await api("setupConfirmStep", { step: "safety" }, opCookie);
check("the safety attestation cannot be given before the evidence exists",
  !!confSafetyEarly.json && confSafetyEarly.json.ok === false, J(confSafetyEarly.json));

/* The legal step: the organisation's own notice, entered over the shipped seed through the
 * editor's own actions — the seed read as the editor reads it, its words rewritten, the
 * result saved back against the seed's own hash. */
const versions = await api("adminNoticeVersions", { docId: "legal" }, opCookie);
const seedRow = versions.json && Array.isArray(versions.json.rows) ? versions.json.rows[0] : null;
check("the notice history shows the shipped seed and nothing else",
  !!seedRow && seedRow.mintedBy === "" && seedRow.note === "Published with the site", J(versions.json && versions.json.rows));
const seedRes = await api("adminNoticeVersion", { docId: "legal", sha256: seedRow ? seedRow.sha256 : "" }, opCookie);
let orgDoc = null;
try { orgDoc = JSON.parse(String((seedRes.json && seedRes.json.body) || "")); } catch { orgDoc = null; }
check("the seed's body reads back for editing", !!orgDoc && Array.isArray(orgDoc.sections), J(seedRes.json).slice(0, 200));
const ORG_WORDS = "The Example Peer Support Society runs this site for its own members. This notice is the society's own, written by its operator during setup.";
if (orgDoc) {
  for (const listName of ["sections", "terms", "access"]) {
    if (Array.isArray(orgDoc[listName])) for (const entry of orgDoc[listName]) {
      if (!entry || typeof entry !== "object") continue;
      entry.html = `<p>${ORG_WORDS}</p>`;
      /* One heading names the home organisation outright ("Badger Supports Content and
         Organizational Records") — an operator rewriting the notice renames it, as here. */
      if (typeof entry.h === "string") entry.h = entry.h.split("Badger Supports").join("Example Peer Support Society");
    }
  }
  orgDoc.title = "Example Peer Support Society — Privacy Notice and Terms";
  orgDoc.note = ""; orgDoc.reviewNote = "";
}
const savedNotice = await api("adminSaveNotice", { docId: "legal", body: JSON.stringify(orgDoc), baseSha256: seedRow ? seedRow.sha256 : "" }, opCookie);
check("the operator saves the organisation's own notice over the seed", !!savedNotice.json && savedNotice.json.ok === true, J(savedNotice.json));
const stateLegal = await api("setupState", {}, opCookie);
check("the legal step now reads done — the current row is the organisation's own",
  stepOf(stateLegal, "legal").done === true, J(stepOf(stateLegal, "legal")));

/* The safety step: the organisation's own catalogue, saved into its own store — never the
 * shipped fallback, which is the home organisation's resources. */
const resSave = await api("adminSaveResources", { resources: { items: [
  { id: "example-crisis-line", name: "Example Crisis Line", what: "The society's own crisis and referral line, entered during setup.", cats: ["mental_emotional_health"] },
  { id: "example-safety-escort", name: "Example Safety Escort", what: "The society's own safety escort service, entered during setup.", cats: ["safety_survivor_support"] },
] } }, opCookie);
check("the operator saves the organisation's own resource catalogue", !!resSave.json && resSave.json.ok === true, J(resSave.json));
const stateSafety = await api("setupState", {}, opCookie);
check("the safety evidence reads present, and the step waits on the operator's attestation",
  stepOf(stateSafety, "safety").evidenceOk === true && stepOf(stateSafety, "safety").done === false, J(stepOf(stateSafety, "safety")));

/* The mail step: the organisation's own sender checks in with the provisioned key. */
process.env.MAIL_TRANSPORT_KEY = String(process.env.STANDALONE_MAIL_KEY || "");
const beat = await api("mailTransport", { key: String(process.env.STANDALONE_MAIL_KEY || ""), op: "check" });
check("the organisation's mail sender checks in with the provisioned key", !!beat.json && beat.json.ok === true, J(beat.json));
const stateMail = await api("setupState", {}, opCookie);
check("the mail step now reads done", stepOf(stateMail, "mail").done === true, J(stepOf(stateMail, "mail")));

/* The roster step: the first members arrive by the operator's import, inside — nobody is
 * invited into a closed instance. */
const imp = await api("adminImportPeople", { csv: "Email,Name\nfirst@example.edu,First Roster\n", apply: true }, opCookie);
check("the operator imports the first roster — applied, not just previewed",
  !!imp.json && imp.json.ok === true && imp.json.preview !== true, J(imp.json));
const stateRoster = await api("setupState", {}, opCookie);
check("the roster step now reads done", stepOf(stateRoster, "roster").done === true, J(stepOf(stateRoster, "roster")));

const liveEarly2 = await api("setupGoLive", {}, opCookie);
check("go-live still refuses while the safety attestation is missing, naming the step",
  !!liveEarly2.json && liveEarly2.json.ok === false && Array.isArray(liveEarly2.json.missing) && liveEarly2.json.missing.includes("safety"), J(liveEarly2.json));
const attest = await api("setupConfirmStep", { step: "safety" }, opCookie);
check("the operator attests that the safety content is the organisation's own",
  !!attest.json && attest.json.ok === true, J(attest.json));
const stateSafety2 = await api("setupState", {}, opCookie);
check("the safety step now reads done", stepOf(stateSafety2, "safety").done === true, J(stepOf(stateSafety2, "safety")));

const live = await api("setupGoLive", {}, opCookie);
check("go-live succeeds on the completed evidence, and is recorded",
  !!live.json && live.json.ok === true && live.json.live === true && !!(live.json.record && live.json.record.wentLiveAt), J(live.json));
const cfgOpen = await api("signinConfig", {});
check("the sign-in answer now reports the instance open",
  !!cfgOpen.json && !!cfgOpen.json.setup && cfgOpen.json.setup.live === true, J(cfgOpen.json && cfgOpen.json.setup));
const served = await api("noticeDoc", {});
check("the notice now served is the organisation's own — its words present, the home organisation's absent",
  !!served.json && JSON.stringify(served.json).includes("Example Peer Support Society") && !JSON.stringify(served.json).includes("Badger Supports"),
  J(served.json).slice(0, 200));
const accepted = await api("acceptNotice", {}, opCookie);
check("the operator accepts their own organisation's notice, as every member will",
  !!accepted.json && accepted.json.ok === true, J(accepted.json));

/* ---------------------------------------------------------------- 4 · invitation */
head("4 · A member arrives by invitation and sets their own password");
const inv = await api("adminInviteCreate", { username: MEMBER, name: "Example Member", how: "link", fields: { name: "Example Member" } }, opCookie);
check("the operator invites by link", !!inv.json && inv.json.ok === true && typeof inv.json.link === "string", J(inv.json));
const token = inv.json && inv.json.link ? (inv.json.link.split("#t=")[1] || "") : "";
check("the link carries a well-formed token", /^[A-Za-z0-9_-]{43}$/.test(token), token.slice(0, 8));
const opened = await api("inviteOpen", { token });
check("the invitation opens for its address", !!opened.json && opened.json.ok === true, J(opened.json));
const finished = await api("inviteFinish", { token, password: "standalone-member-pass-1", fields: {} });
check("finishing the invitation makes the account and opens its session",
  !!finished.json && finished.json.ok === true && !!finished.cookie, J(finished.json));
let memberCookie = finished.cookie;
await api("acceptNotice", {}, memberCookie);
const memberBoot = await api("boot", {}, memberCookie);
check("the invited member's experience boots", !!memberBoot.json && memberBoot.json.ok === true && JSON.stringify(memberBoot.json).includes(MEMBER), J(memberBoot.json).slice(0, 200));

/* ---------------------------------------------------------------- 5 · the reset code */
head("5 · The email-code door: an admin reset, signed in with the code");
const reset = await api("adminResetPassword", { username: MEMBER }, opCookie);
check("the reset hands the operator a six-digit code", !!reset.json && reset.json.ok === true && /^\d{6}$/.test(String(reset.json.starter || "")), J(reset.json));
const codeLogin = await api("login", { username: MEMBER, password: String(reset.json.starter || "") });
check("the member signs in with the code and is told to change it", !!codeLogin.json && codeLogin.json.ok === true && !!codeLogin.cookie, J(codeLogin.json));
const changed2 = await api("changePassword", { current: String(reset.json.starter || ""), next: "standalone-member-pass-2" }, codeLogin.cookie);
check("the code's forced change completes", !!changed2.json && changed2.json.ok === true && !!changed2.cookie, J(changed2.json));
memberCookie = changed2.cookie;
await api("acceptNotice", {}, memberCookie);
const relogin = await api("login", { username: MEMBER, password: "standalone-member-pass-2" });
check("the member's own password now signs them in", !!relogin.json && relogin.json.ok === true, J(relogin.json));

/* ---------------------------------------------------------------- 6 · passkeys, on the instance's own name */
head("6 · Passkeys: enrolled and used on the instance's own domain and name");
const lookupBefore = await api("signinLookup", { email: MEMBER });
check("before enrolment the lookup offers the passkey prompt anyway (SEC-20: the answer never depends on the account's own credentials, so it cannot leak enrolment)", !!lookupBefore.json && lookupBefore.json.ok === true && lookupBefore.json.passkey === true, J(lookupBefore.json));
const auth = new SoftAuth();
const regOpts = await api("passkeyRegisterOptions", {}, memberCookie);
check("registration options carry the instance's own programme name and domain",
  !!regOpts.json && regOpts.json.ok === true && regOpts.json.publicKey && regOpts.json.publicKey.rp && regOpts.json.publicKey.rp.name === "Example Connect" && regOpts.json.publicKey.rp.id === RP_ID,
  J(regOpts.json && regOpts.json.publicKey && regOpts.json.publicKey.rp));
const regBody = auth.attestation({ challenge: regOpts.json && regOpts.json.publicKey ? regOpts.json.publicKey.challenge : "" });
const regFin = await api("passkeyRegisterFinish", regBody, memberCookie);
check("the passkey enrols", !!regFin.json && regFin.json.ok === true && regFin.json.added === true, J(regFin.json));
const lookupAfter = await api("signinLookup", { email: MEMBER });
check("the lookup now offers the passkey prompt", !!lookupAfter.json && lookupAfter.json.passkey === true, J(lookupAfter.json));
const authOpts = await api("passkeyAuthOptions", { email: MEMBER });
check("authentication options are offered", !!authOpts.json && authOpts.json.ok === true && !!authOpts.json.publicKey, J(authOpts.json));
const authFin = await api("passkeyAuthFinish", auth.assertion({ challenge: authOpts.json && authOpts.json.publicKey ? authOpts.json.publicKey.challenge : "" }), "");
check("the passkey signs the member in, with no Google anywhere in the instance",
  !!authFin.json && authFin.json.ok === true && !!authFin.cookie, J(authFin.json));

/* ---------------------------------------------------------------- 7 · the instance's own settings */
head("7 · Settings the operator writes are the settings the instance serves");
const before = await api("signinConfig", {});
const settings = await api("adminSigninSettings", {}, opCookie);
const qv = settings.json && settings.json.quotes ? settings.json.quotes.version : undefined;
check("the sign-in settings read back", !!settings.json && settings.json.ok === true && typeof qv === "number", J(settings.json && settings.json.quotes));
const QUOTE = "Example quote, written by a standalone instance's own operator.";
const setQ = await api("adminSetSigninQuotes", { show: true, add: QUOTE, expectedVersion: qv }, opCookie);
check("the operator writes a sign-in quote", !!setQ.json && setQ.json.ok === true, J(setQ.json));
const afterQ = await api("signinConfig", {});
check("the sign-in form now serves the instance's own quote",
  !!afterQ.json && Array.isArray(afterQ.json.quotes) && afterQ.json.quotes.some((q) => JSON.stringify(q).includes("standalone instance")),
  J(afterQ.json && afterQ.json.quotes));
check("the quote was not served before the operator wrote it — the write is what put it there",
  !(before.json && JSON.stringify(before.json.quotes || []).includes(QUOTE)), J(before.json && before.json.quotes));

/* ---------------------------------------------------------------- 8 · the health registry, doorless */
head("8 · The health registry reports the missing connections as states");
const health = await api("adminHealth", {}, opCookie);
check("the registry answers for a doorless instance", !!health.json && health.json.ok === true, J(health.json).slice(0, 200));
const rowArrays = Object.values(health.json || {}).filter((v) => Array.isArray(v) && v.some((e) => e && typeof e === "object" && "id" in e));
const spillRow = rowArrays.flat().find((e) => e.id === "spill");
check("the registry carries the SPILL connection as a row of its own", !!spillRow, J(health.json));
check("that row reports its key absent and no contact ever made — a state, not a crash",
  !!spillRow && (spillRow.keys || []).some((k) => k.name === "SPILL_SERVICE_KEYS" && k.present === false) && !spillRow.okAt,
  J(spillRow));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
