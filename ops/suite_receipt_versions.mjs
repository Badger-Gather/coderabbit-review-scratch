/* ops/suite_receipt_versions.mjs — WHICH WORDS EACH APPLICATION RECEIPT WAS RENDERED FROM.
 *
 * A receipt's body is cleared once it is delivered, so the words it carried are kept as versions: one record per
 * version of a cycle's receipt subject and message, under kv `ver:hiring-receipt:<cycle>:<n>`, inserted once and
 * never rewritten. Every queued receipt names the version and SHA-256 it was rendered from, and the website's own
 * template name when the website sends one. Who edits the words does not change: the cycle's settings, super tier.
 *
 * This suite drives the real handlers through the function's entry point as fictional signed-in callers and the
 * website's signed call, then the Mock's twin cut from app.js, and proves:
 *   · tiers — a member and a director cannot save the words; a director reads a receipt's version; signed out, refused;
 *   · stale — a save against an older settings version is refused and adds no version;
 *   · history — a version is added only when the receipt words change, earlier versions stay byte for byte, and
 *     going back to earlier words takes a new number;
 *   · receipts — a receipt queued before a change keeps its version, one queued after gets the new one, and the
 *     kept words re-render the queued subject after the body is cleared;
 *   · the website's call — its template name is kept once beside the version; unsigned it is an unknown action;
 *   · the Mock — the same saves, refusals, numbering and hashes, and the same receipt fields on the lifecycle read.
 *
 *   node ops/suite_receipt_versions.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres (BSI_LOCAL_DB); no
 * network. Every person, record and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
process.env.MAIL_TRANSPORT_KEY = "suite-receipt-versions-transport-key-not-for-live";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_receipt_versions: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_receipt_versions"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nApplication receipt words: versions kept, each receipt names its own — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { HIRING_SETTINGS_DEFAULTS, receiptWordsSha, renderHiringMail } = await imp("netlify/lib/hiring-lifecycle.mjs");
const { publicSiteRoutes: P } = await imp("netlify/actions/publicsite.mjs");
const { receiptVersionFor } = await imp("netlify/actions/hiring.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

/* ---------------------------------------------------------------- callers */
const SUPER = "rv-super@example.org", DIR = "rv-director@example.org", MEM = "rv-member@example.org";
/* The director is in Executive, whose directors read every application form. */
for (const [u, name, tier, profile] of [[SUPER, "Sasha Fictional", "super", {}], [DIR, "Dana Fictional", "director", { area: "Executive" }], [MEM, "Mika Fictional", "member", {}]])
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;
async function post(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { ok: false, error: text }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [DIR, "director"], [MEM, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, JSON.stringify(agreed));
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const asSuper = as(SUPER), asDir = as(DIR), asMem = as(MEM);

const KEY_ID = "suite-receipt-versions", SECRET = "suite-receipt-versions-key-not-a-secret-01";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  return res.json();
}

/* ---------------------------------------------------------------- fixture */
const SUP = { u: SUPER, t: "super", a: true };
await kvSet("email_owner_accounts", [SUPER]);
await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
const training = { id: "rv-training", name: "Fictional Training", date: "2030-02-01", start: "18:00", end: "19:00", where: "Fictional Room", status: "published", type: "training" };
await sql`INSERT INTO events(id,data) VALUES(${training.id},${JSON.stringify(training)}::jsonb)`;
const created = await P.adminSaveHiringCycle.run({ body: { label: "Fictional Cycle", reason: "Fictional", expectedVersion: 0 }, session: SUP });
const cycle = created.saved;
await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application"], reason: "Fictional", expectedVersion: created.version }, session: SUP });
const base = { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER, enabled: true, trainingEventId: training.id, reminderHours: 24 };
const WORDS_A = { receiptSubject: "Fictional receipt subject A", receiptBody: "Hi {name},\n\nFictional words A for {reference}.\n\n{link}" };
const WORDS_B = { receiptSubject: "Fictional receipt subject B", receiptBody: "Hi {name},\n\nFictional words B for {reference}.\n\n{link}" };
let version = 0;
const save = async (caller, over, expected = version) => {
  const r = await caller("adminSaveHiringSettings", { cycleId: cycle, expectedVersion: expected, reason: "Fictional", settings: { ...base, ...over } });
  if (r.ok) version = r.settings.version;
  return r;
};
const versionsKv = async () => (await sql`SELECT key, value, updated_at FROM kv WHERE key LIKE ${"ver:hiring-receipt:" + cycle + ":%"} ORDER BY key`);
const apply = (r, form) => sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,cycle_id)
  VALUES(${r},${form},'Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }])}::jsonb,
  ${JSON.stringify({ name: "Fictional Applicant", email: `${r}@example.org` })}::jsonb,'[]'::jsonb,${new Date().toISOString()},${cycle})`;
const receiptRow = async (ref) => (await sql`SELECT subject, body, html, meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`);

/* ---------------------------------------------------------------- 1 · saving the words */
head("1 · Saving receipt words — super tier, stale refusal, append only");
const memberSave = await save(asMem, WORDS_A, 0);
const dirSave = await save(asDir, WORDS_A, 0);
const anonSave = await post("adminSaveHiringSettings", { cycleId: cycle, expectedVersion: 0, reason: "Fictional", settings: { ...base, ...WORDS_A } });
check("a member, a director and a signed-out caller cannot save the words, and no version is kept",
  memberSave.ok === false && dirSave.ok === false && anonSave.ok === false && (await versionsKv()).length === 0, JSON.stringify([memberSave, dirSave, anonSave]));
const s1 = await save(asSuper, WORDS_A);
const kv1 = await versionsKv();
check("a super admin's first save keeps version 1: the exact words, their hash, who saved and when",
  s1.ok === true && kv1.length === 1 && kv1[0].key.startsWith("ver:") && kv1[0].value.version === 1 && kv1[0].value.subject === WORDS_A.receiptSubject &&
  kv1[0].value.body === WORDS_A.receiptBody && kv1[0].value.sha256 === receiptWordsSha(WORDS_A) && kv1[0].value.savedBy === SUPER && !!Date.parse(kv1[0].value.at),
  JSON.stringify({ s1: String(s1.error || s1.ok), kv1 }));
check("the settings read lists the versions, newest first", Array.isArray(s1.receiptVersions) && s1.receiptVersions.length === 1 && s1.receiptVersions[0].version === 1);
const stale = await save(asSuper, WORDS_B, version - 1);
check("a save against an older settings version is refused and keeps no version", stale.ok === false && (await versionsKv()).length === 1, JSON.stringify(stale));
const other = await save(asSuper, { ...WORDS_A, acceptedSubject: "Fictional acceptance subject" });
check("a save that leaves the receipt words alone keeps no new version", other.ok === true && (await versionsKv()).length === 1);

/* ---------------------------------------------------------------- 2 · receipts name their words */
head("2 · Each queued receipt names the version it was rendered from");
const REF1 = "rv-hiring-0001", REF2 = "rv-hiring-0002";
await apply(REF1, "staff-application");
const t1 = await signed("publicReceipt", { dedupeKey: "rv-dedupe-1", ref: REF1, form: "staff-application", template: "public.staff-application.receipt", to: `${REF1}@example.org` });
const r1 = (await receiptRow(REF1))[0];
check("the website's call queues one receipt naming version 1 and its hash", t1.ok === true && !!r1 && r1.meta.receiptVersion === 1 &&
  r1.meta.receiptSha256 === receiptWordsSha(WORDS_A) && r1.subject === WORDS_A.receiptSubject, JSON.stringify({ t1, meta: r1 && r1.meta }));
check("the website's template name is kept beside the version", r1 && r1.meta.websiteTemplate === "public.staff-application.receipt");
await signed("publicReceipt", { ref: REF1, form: "staff-application", template: "public.other.receipt", to: `${REF1}@example.org` });
check("a repeated call never replaces the template name kept first", (await receiptRow(REF1))[0].meta.websiteTemplate === "public.staff-application.receipt");
const life1 = await asDir("adminHiringLifecycle", { ref: REF1 });
check("a director's read of the receipt shows its version, hash and the website's template name", life1.ok === true &&
  life1.lifecycle.receipt.version === 1 && life1.lifecycle.receipt.sha256 === receiptWordsSha(WORDS_A) &&
  life1.lifecycle.receipt.websiteTemplate === "public.staff-application.receipt", JSON.stringify(life1.lifecycle && life1.lifecycle.receipt));
const memLife = await asMem("adminHiringLifecycle", { ref: REF1 });
check("a member cannot read it", memLife.ok === false);
const v1Before = JSON.stringify(kv1[0].value), v1At = String(kv1[0].updated_at);
const s2 = await save(asSuper, WORDS_B);
const kv2 = await versionsKv();
check("changed words keep version 2 beside version 1, and version 1 is unchanged byte for byte", s2.ok === true && kv2.length === 2 &&
  kv2[1].value.version === 2 && kv2[1].value.sha256 === receiptWordsSha(WORDS_B) && JSON.stringify(kv2[0].value) === v1Before && String(kv2[0].updated_at) === v1At,
  JSON.stringify(kv2.map((r) => r.value.version)));
check("the earlier receipt still names version 1", (await receiptRow(REF1))[0].meta.receiptVersion === 1);
await apply(REF2, "volunteer-application");
await signed("publicReceipt", { ref: REF2, form: "volunteer-application", to: `${REF2}@example.org` });
const r2 = (await receiptRow(REF2))[0];
check("a receipt queued after the change names version 2 and no template name it was not sent", !!r2 && r2.meta.receiptVersion === 2 &&
  r2.meta.receiptSha256 === receiptWordsSha(WORDS_B) && r2.subject === WORDS_B.receiptSubject && !("websiteTemplate" in r2.meta), JSON.stringify(r2 && r2.meta));
const s3 = await save(asSuper, WORDS_A);
const kv3 = await versionsKv();
check("going back to the first words takes version 3; versions 1 and 2 are untouched", s3.ok === true && kv3.length === 3 && kv3[2].value.version === 3 &&
  kv3[2].value.sha256 === kv3[0].value.sha256 && JSON.stringify(kv3[0].value) === v1Before && JSON.stringify(kv3[1].value) === JSON.stringify(kv2[1].value));
check("the settings read lists versions 3, 2, 1", JSON.stringify((s3.receiptVersions || []).map((v) => v.version)) === "[3,2,1]");
const WORDS_X = { receiptSubject: "Fictional race subject X", receiptBody: "Fictional race words X {link}" }, WORDS_Y = { receiptSubject: "Fictional race subject Y", receiptBody: "Fictional race words Y {link}" };
const raced = await Promise.all([receiptVersionFor(cycle, WORDS_X, SUPER), receiptVersionFor(cycle, WORDS_Y, SUPER)]);
const kvRace = await versionsKv();
check("two different words saved at once take two numbers; neither overwrites the other", raced[0].version !== raced[1].version && kvRace.length === 5 &&
  kvRace.some((r) => r.value.subject === WORDS_X.receiptSubject) && kvRace.some((r) => r.value.subject === WORDS_Y.receiptSubject) && JSON.stringify(kvRace[0].value) === v1Before,
  JSON.stringify({ raced, n: kvRace.map((r) => [r.value.version, r.value.subject]) }));
/* Delivery clears the body; the version's words still re-render what was sent. */
await sql`UPDATE mail_outbox SET body='', html='' WHERE ref_hiring=${REF1} AND kind='hir_receipt'`;
const kept = (await receiptRow(REF1))[0], words = kv3.find((r) => r.value.version === kept.meta.receiptVersion).value;
const app1 = (await sql`SELECT s.*, c.label AS cycle_label FROM public_form_submissions s LEFT JOIN hiring_cycles c ON c.id=s.cycle_id WHERE s.ref=${REF1}`)[0];
const again = renderHiringMail("hir_receipt", { ...base, receiptSubject: words.subject, receiptBody: words.body }, app1, { link: "https://home.badgersupports.org/application-status.html#t=" + "x".repeat(43) });
check("after the body is cleared, the named version's words re-render the receipt's subject and hash to its sha256",
  kept.body === "" && again.subject === kept.subject && receiptWordsSha({ receiptSubject: words.subject, receiptBody: words.body }) === kept.meta.receiptSha256);

/* ---------------------------------------------------------------- 3 · the website's call unsigned */
head("3 · The website's call unsigned answers like an unknown action");
const unknown = await post("noSuchActionAnywhere", {});
const unsigned = await post("publicReceipt", { ref: REF1, form: "staff-application", to: `${REF1}@example.org`, template: "public.unsigned" });
check("unsigned publicReceipt answers exactly as an action that does not exist, and keeps nothing",
  JSON.stringify(unsigned) === JSON.stringify(unknown) && (await receiptRow(REF1))[0].meta.websiteTemplate === "public.staff-application.receipt", JSON.stringify({ unsigned, unknown }));

/* ---------------------------------------------------------------- 4 · the Mock */
head("4 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const A = appSrc.indexOf("    /* HIRING LIFECYCLE: same settings"), B = appSrc.indexOf("    function mockWsNameKey(", A);
const D1 = appSrc.indexOf('      if (action === "adminHiringSettings") {'), D2 = appSrc.indexOf('      if (action === "adminHiringDecisionPreview") {', D1);
check("the Mock's hiring block and its dispatch are found in app.js", A !== -1 && B > A && D1 !== -1 && D2 > D1 && appSrc.slice(A, B).includes("function mockHLReceiptVersion("));
const MCYCLE = "hc-" + "a".repeat(12), MREF = "rv-mock-0001";
const ident = (k, v) => v, copy = (v) => JSON.parse(JSON.stringify(v));
const makeMock = new Function("edt", "fmt", "mockWsCopy", "mockHiringConfig", "mockIsEmailOwner", "mockWsTierOf", "put", "shownName", "MOCK_CYCLE_RE",
  "mockWsComplete", "mockWsRows", "mockWsApplication", "MOCK_WS_APPROVE", "crypto", "TextEncoder",
  appSrc.slice(A, B) + "\nreturn function (action, p, s, rec, u, done) {\n" + appSrc.slice(D1, D2) + "\nreturn done({ ok: false, error: 'not cut' });\n};");
let mockState = { users: { [SUPER]: { tier: "super" }, [DIR]: { tier: "director", admin: true }, [MEM]: { tier: "member" } }, events: [training], hiringSenderVerified: true,
  rows: [{ ref: MREF, form: "staff-application", formTitle: "Fictional Application", cycleId: MCYCLE, receivedAt: new Date().toISOString(), answers: { name: "Fictional Applicant", email: `${MREF}@example.org` }, files: [] }],
  mailOutbox: [] };
const dispatch = makeMock(ident, ident, copy, () => ({ cycles: [{ id: MCYCLE, label: "Fictional Cycle" }] }), (s, u) => u === SUPER,
  (rec) => String((rec && rec.tier) || (rec && rec.admin ? "director" : "member")), (next) => { mockState = copy(next); }, (n) => n, /^hc-[0-9a-f]{12}$/,
  () => [], (s) => s.rows, () => ({}), ["staff-application", "volunteer-application"], crypto.webcrypto, TextEncoder);
const mock = (u) => (action, p) => new Promise((resolve, reject) => {
  const s = copy(mockState);
  Promise.resolve(dispatch(action, copy(p), s, s.users[u], u, resolve)).catch(reject);
});
let mversion = 0;
const msave = async (u, over, expected = mversion) => {
  const r = await mock(u)("adminSaveHiringSettings", { cycleId: MCYCLE, expectedVersion: expected, reason: "Fictional", settings: { ...base, ...over } });
  if (r.ok) mversion = r.settings.version;
  return r;
};
const mlist = () => ((mockState.hiringLifecycle || {}).receiptVersions || {})[MCYCLE] || [];
const mm = await msave(MEM, WORDS_A, 0), md = await msave(DIR, WORDS_A, 0);
check("Mock: a member and a director cannot save the words, and no version is kept", mm.ok === false && md.ok === false && mlist().length === 0, JSON.stringify([mm, md]));
const m1 = await msave(SUPER, WORDS_A);
check("Mock: a super admin's first save keeps version 1 with the server's hash and record shape", m1.ok === true && mlist().length === 1 &&
  mlist()[0].sha256 === receiptWordsSha(WORDS_A) && JSON.stringify(Object.keys(mlist()[0]).sort()) === JSON.stringify(Object.keys(kv1[0].value).sort()) && mlist()[0].savedBy === SUPER,
  JSON.stringify({ m1: m1.error || m1.ok, list: mlist() }));
check("Mock: the settings read lists the versions in the server's shape", Array.isArray(m1.receiptVersions) && m1.receiptVersions.length === 1 &&
  JSON.stringify(Object.keys(m1).filter((k) => k !== "_log").sort()) === JSON.stringify(Object.keys(s1).filter((k) => k !== "_log").sort()), JSON.stringify([Object.keys(m1), Object.keys(s1)]));
const mstale = await msave(SUPER, WORDS_B, mversion - 1);
check("Mock: a stale save is refused with the server's words and keeps no version", mstale.ok === false && mstale.error === stale.error && mlist().length === 1, JSON.stringify(mstale));
await msave(SUPER, { ...WORDS_A, acceptedSubject: "Fictional acceptance subject" });
check("Mock: a save that leaves the receipt words alone keeps no new version", mlist().length === 1);
const mv1 = JSON.stringify(mlist()[0]);
await msave(SUPER, WORDS_B); await msave(SUPER, WORDS_A);
check("Mock: changed words take 2, going back takes 3, and version 1 is unchanged", JSON.stringify(mlist().map((v) => v.version)) === "[1,2,3]" &&
  JSON.stringify(mlist()[0]) === mv1 && mlist()[1].sha256 === receiptWordsSha(WORDS_B) && mlist()[2].sha256 === mlist()[0].sha256);
mockState.mailOutbox.push({ id: "m-aaaaaaaaaaaa", kind: "hir_receipt", ref_hiring: MREF, dedupe_key: `hir:${MREF}:receipt`, state: "sent", created_at: new Date().toISOString(),
  meta: { cycleId: MCYCLE, receiptVersion: 1, receiptSha256: receiptWordsSha(WORDS_A), websiteTemplate: "public.staff-application.receipt" } });
const mlife = await mock(DIR)("adminHiringLifecycle", { ref: MREF });
check("Mock: a director's read of the receipt shows the same fields as the server's", mlife.ok === true &&
  JSON.stringify(Object.keys(mlife.lifecycle.receipt).sort()) === JSON.stringify(Object.keys(life1.lifecycle.receipt).sort()) &&
  mlife.lifecycle.receipt.version === 1 && mlife.lifecycle.receipt.websiteTemplate === "public.staff-application.receipt", JSON.stringify(mlife.lifecycle && mlife.lifecycle.receipt));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
