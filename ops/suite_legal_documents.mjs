/* ops/suite_legal_documents.mjs — THE PUBLIC WEBSITE'S LEGAL DOCUMENTS, PUBLISHED IN CONNECT, AND THE AGREEMENTS MADE TO THEM.
 *
 * Each document is kv `legal_doc:<doc>`, every version also kept whole as kv `ver:legal-doc:<doc>:<number>`
 * (netlify/actions/legaldocs.mjs). Super admins only: no tickable permission. A form delivery (publicFormIngest,
 * netlify/actions/publicsite.mjs) may carry `agreements`, kept with the answer only when each names the current version
 * and fingerprint. This suite drives the real handlers through the function's entry point as fictional signed-in callers
 * and the website's signed calls, then the Mock's twin cut from app.js, and proves:
 *   · tiers — a member, a director and a signed-out caller can neither read nor publish, and nothing is stored;
 *   · publishing — no reason is asked; the fingerprint is the SHA-256 of the words exactly as published;
 *   · stale — a publish against an older version is refused with the current one, and two at once keep one;
 *   · history — each publish is a new version, an earlier one is never rewritten and stays readable, and a restore
 *     cannot make a number be taken twice;
 *   · the signed read — each document's current version only; unsigned, exactly an unknown action;
 *   · agreements — a delivery naming the current version is stored with them as sent; one naming an older version,
 *     an unknown fingerprint or an unknown document is refused as out of date and nothing is stored; one without
 *     agreements is stored exactly as before;
 *   · the Mock — the same refusals in the same words, the same shapes and fingerprints, positioned below the director line.
 *
 *   node ops/suite_legal_documents.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres (BSI_LOCAL_DB); no
 * network. Every person, document and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_legal_documents: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_legal_documents"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nWebsite legal documents: super admins only, versions kept, the signed read, agreements — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
const eq = (a, b) => canonicalJson(a) === canonicalJson(b);
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;
const sha = (s) => crypto.createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex");

/* ---------------------------------------------------------------- callers */
const SUPER = "lgl-super@example.org", SUPER2 = "lgl-super2@example.org", DIR = "lgl-director@example.org", MEM = "lgl-member@example.org";
for (const [u, name, tier] of [[SUPER, "Sasha Fictional", "super"], [SUPER2, "Sky Fictional", "super"], [DIR, "Dana Fictional", "director"], [MEM, "Mika Fictional", "member"]])
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, '{}'::jsonb)`;
async function post(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [SUPER2, "super"], [DIR, "director"], [MEM, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, agreed._text);
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const asSuper = as(SUPER), asSuper2 = as(SUPER2), asDir = as(DIR), asMem = as(MEM);
const anon = (action, body) => post(action, body, "");
const SESSION_END = "Your session ended. Sign in to continue.";
const DIRECTORS = "This page is for directors.";
const SUPER_ONLY = "This is a super admin job.";

const KEY_ID = "suite-legal", SECRET = "suite-legal-key-not-a-secret-anywhere-000001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  return res.json();
}

/* ---------------------------------------------------------------- fixtures, all fictional */
const DOC = "privacy-policy", CONSENT = "workshop-consent";
/* W1 begins and ends with white space, so a fingerprint taken over anything but the exact words is caught. */
const W1 = "  Fictional privacy policy, first words.\n\nWe keep what you send us — “quoted” and accented: é.\n";
const W2 = "Fictional privacy policy, second words.\n\nChanged.";
const W3 = "Fictional privacy policy, third words.";
const publish = (caller, doc, words, expectedVersion, reason = "Fictional reason", title = "Fictional Privacy Policy") =>
  caller("adminPublishLegalDocument", { doc, expectedVersion, title, words, reason });
const versionsKv = async (doc) => await sql`SELECT key, value, updated_at FROM kv WHERE key LIKE ${"ver:legal-doc:" + doc + ":%"} ORDER BY key`;

/* ---------------------------------------------------------------- 1 · before the first publish */
head("1 · Before the first publish");
check("the three routes exist with the tiers the ruling sets: super, super, and the website's signed public read",
  ROUTES.adminLegalDocuments?.tier === "super" && ROUTES.adminPublishLegalDocument?.tier === "super" && ROUTES.publicLegalDocuments?.tier === "public");
const empty = await signed("publicLegalDocuments");
check("the signed read is { ok, schema, documents: [] }", JSON.stringify(empty) === JSON.stringify({ ok: true, schema: "bss.legal-documents/1", documents: [] }), JSON.stringify(empty));
const read0 = await asSuper("adminLegalDocuments", {});
const one0 = await asSuper("adminLegalDocuments", { doc: DOC });
check("a super admin's read lists no documents, and one never published is version 0 with no versions", read0.ok === true && Array.isArray(read0.documents) &&
  !read0.documents.length && one0.ok === true && one0.record === null && one0.version === 0 && one0.versions.length === 0, read0._text + one0._text);

/* ---------------------------------------------------------------- 2 · tiers */
head("2 · Super admins only — no tickable line");
const r = [await asMem("adminLegalDocuments", {}), await asDir("adminLegalDocuments", {}), await anon("adminLegalDocuments", {})];
check("reading: a member is refused as directors-only, a director as super-only, signed out as a lost session",
  r[0].error === DIRECTORS && r[1].error === SUPER_ONLY && r[2].error === SESSION_END, r.map((x) => x._text).join(" | "));
const w = [await publish(asMem, DOC, W1, 0), await publish(asDir, DOC, W1, 0), await anon("adminPublishLegalDocument", { doc: DOC, expectedVersion: 0, title: "T", words: W1, reason: "R" })];
check("publishing: the same three refusals, and nothing is stored", w[0].error === DIRECTORS && w[1].error === SUPER_ONLY && w[2].error === SESSION_END &&
  (await kvGet("legal_doc:" + DOC, null)) === null && (await versionsKv(DOC)).length === 0, w.map((x) => x._text).join(" | "));
const { actionsFor, GRANTS } = await imp("netlify/lib/grants.mjs");
const { PUBLIC_SITE_CAPS } = await imp("netlify/actions/publicsite.mjs");
const granted = [...actionsFor(GRANTS.map((g) => g.id))].filter((a) => /legal/i.test(a));
const caps = PUBLIC_SITE_CAPS.filter((c) => /legal|privacy|consent|policy/i.test(JSON.stringify(c)));
check("no Connect permission and no website permission a person can be ticked for names legal documents", granted.length === 0 && caps.length === 0, JSON.stringify({ granted, caps }));

/* ---------------------------------------------------------------- 3 · what a publish needs */
head("3 · Words, a title and a document id");
const bad = [
  ["blank words", await publish(asSuper, DOC, "  \n ", 0), "words", /cannot be empty/],
  ["words that are not text", await asSuper("adminPublishLegalDocument", { doc: DOC, expectedVersion: 0, title: "T", words: ["x"], reason: "R" }), "words", /cannot be empty/],
  ["words with a control character", await publish(asSuper, DOC, "bell\u0007", 0), "words", /cannot be empty/],
  ["no title", await publish(asSuper, DOC, W1, 0, "Fictional", ""), "title", /The title/],
];
for (const [what, res, at, re] of bad) check(`refused, naming ${at}: ${what}`, res.ok === false && res.at === at && re.test(res.error), res._text);
const badId = await publish(asSuper, "Privacy Policy", W1, 0);
check("refused: a document id with capitals and a space", badId.ok === false && /document id/.test(badId.error), badId._text);
check("…and none of them stored anything", (await kvGet("legal_doc:" + DOC, null)) === null && (await versionsKv(DOC)).length === 0);

/* ---------------------------------------------------------------- 4 · the first publish and the signed read */
head("4 · The first publish, and what the website reads");
const p1 = await publish(asSuper, DOC, W1, 0, "  First fictional version  ");
check("a super admin's first publish is version 1, fingerprinted with the SHA-256 of the exact words", p1.ok === true && p1.version === 1 && p1.record.version === 1 &&
  p1.record.words === W1 && p1.record.sha256 === sha(W1) && p1.record.reason === undefined && p1.record.publishedBy === SUPER && p1.versions.length === 1, p1._text);
const pub1 = await signed("publicLegalDocuments");
check("the next signed read has that document's current version, keys exactly id, title, version, sha256, words, publishedAt",
  pub1.ok === true && pub1.documents.length === 1 && JSON.stringify(Object.keys(pub1.documents[0]).sort()) === JSON.stringify(["id", "publishedAt", "sha256", "title", "version", "words"]) &&
  pub1.documents[0].id === DOC && pub1.documents[0].version === 1 && pub1.documents[0].words === W1 && pub1.documents[0].sha256 === sha(W1), JSON.stringify(pub1).slice(0, 300));
check("nothing about who published it or why crosses", !JSON.stringify(pub1).includes(SUPER) && !JSON.stringify(pub1).includes("First fictional version"));
const log1 = await sql`SELECT actor, label, summary FROM edits WHERE action = 'adminPublishLegalDocument'`;
check("the publish is in the edit log under its label", log1.length === 1 && log1[0].actor === SUPER && log1[0].label === "Legal document on the public website" &&
  log1[0].summary === "Website document privacy-policy published as version 1", JSON.stringify(log1));
const same = await publish(asSuper, DOC, W1, 1, "Again");
check("publishing the same title and words again is refused as nothing changed", same.ok === false && /Nothing changed/.test(same.error) && same.version === 1, same._text);

/* ---------------------------------------------------------------- 5 · stale publishes */
head("5 · A publish against an older version");
const v1Kv = (await versionsKv(DOC))[0];
const p2 = await publish(asSuper2, DOC, W2, 1, "Second fictional version");
check("another super admin publishes version 2 against version 1", p2.ok === true && p2.version === 2 && p2.record.sha256 === sha(W2), p2._text);
const stale = await publish(asSuper, DOC, W3, 1, "Stale fictional version");
check("the first super admin's publish against version 1 is refused with the current version", stale.ok === false && /Somebody else published/.test(stale.error) &&
  stale.version === 2 && stale.record && stale.record.words === W2, stale._text.slice(0, 300));
const missing = await asSuper("adminPublishLegalDocument", { doc: DOC, title: "T", words: W3, reason: "R" });
check("a publish that names no version is refused the same way", missing.ok === false && missing.version === 2 && /Somebody else/.test(missing.error));
check("…and neither changed the document or kept a version", (await kvGet("legal_doc:" + DOC)).version === 2 && (await versionsKv(DOC)).length === 2);
const raced = await Promise.all([publish(asSuper, DOC, W3, 2, "Race one"), publish(asSuper2, DOC, W3 + " Other.", 2, "Race two")]);
check("two publishes at once against one version: exactly one is kept, the other refused with the current version",
  raced.filter((x) => x.ok).length === 1 && raced.filter((x) => !x.ok && /Somebody else/.test(x.error)).length === 1 && (await versionsKv(DOC)).length === 3, raced.map((x) => x._text.slice(0, 120)).join(" | "));

/* ---------------------------------------------------------------- 6 · history */
head("6 · Every version kept, none rewritten");
const kv3 = await versionsKv(DOC);
check("versions 1, 2 and 3 are kept whole under ver:, and version 1 is unchanged byte for byte", kv3.map((x) => x.value.version).join() === "1,2,3" &&
  eq(kv3[0].value, v1Kv.value) && String(kv3[0].updated_at) === String(v1Kv.updated_at) && kv3.every((x) => x.key.startsWith("ver:legal-doc:privacy-policy:")));
const read3 = await asSuper("adminLegalDocuments", { doc: DOC });
check("the editor's read lists them newest first, each with who published it and its fingerprint", read3.versions.map((v) => v.version).join() === "3,2,1" &&
  read3.versions[2].publishedBy === SUPER && read3.versions[1].publishedBy === SUPER2 && read3.versions[2].reason === undefined && read3.versions[2].sha256 === sha(W1));
const earlier = await asSuper("adminLegalDocuments", { doc: DOC, version: 1 });
check("an earlier version can be opened whole, its words exactly as published", earlier.ok === true && earlier.earlier.words === W1 && earlier.earlier.sha256 === sha(W1));
const nope = await asSuper("adminLegalDocuments", { doc: DOC, version: 99 });
check("a version that does not exist is refused", nope.ok === false && /not in this document's history/.test(nope.error));
/* A restore puts back an older current version and leaves `ver:` alone; the next number must still be new. */
await kvSet("legal_doc:" + DOC, p1.record);
const afterRestore = await publish(asSuper, DOC, W2 + " Restored.", 1, "After a restore");
const kv4 = await versionsKv(DOC);
check("after a restore to version 1, the next publish is version 4 and versions 1 to 3 are untouched", afterRestore.ok === true && afterRestore.version === 4 &&
  kv4.length === 4 && eq(kv4.slice(0, 3).map((x) => x.value), kv3.map((x) => x.value)), afterRestore._text.slice(0, 200));
const c1 = await publish(asSuper, CONSENT, "I agree that this fictional workshop may contact me.", 0, "First consent words", "Fictional Workshop Consent");
const list2 = await asSuper("adminLegalDocuments", {});
const pub2 = await signed("publicLegalDocuments");
check("a second document has its own numbering, and both reads list both documents by id", c1.ok === true && c1.version === 1 &&
  list2.documents.map((d) => `${d.doc}:${d.version}`).join() === "privacy-policy:4,workshop-consent:1" &&
  pub2.documents.map((d) => `${d.id}:${d.version}`).join() === "privacy-policy:4,workshop-consent:1" && !("words" in list2.documents[0]), JSON.stringify(list2).slice(0, 300));

/* ---------------------------------------------------------------- 7 · unsigned */
head("7 · The website's read unsigned answers like an unknown action");
const unknown = await post("noSuchActionAnywhere", {});
const unsigned = await post("publicLegalDocuments", {});
const asMember = await asMem("publicLegalDocuments", {});
check("unsigned publicLegalDocuments answers exactly as an action that does not exist", unsigned._status === unknown._status && unsigned._text === unknown._text, unsigned._text);
check("…and so it does for a signed-in member's browser", asMember._status === unknown._status && asMember._text === unknown._text);
const direct = await ROUTES.publicLegalDocuments.run({ body: {}, rawBody: '{"action":"publicLegalDocuments"}',
  req: new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json" }, body: '{"action":"publicLegalDocuments"}' }) });
check("the handler itself, called with no signature, answers \"Unknown action.\" and no document", JSON.stringify(direct) === JSON.stringify({ ok: false, error: "Unknown action." }), JSON.stringify(direct).slice(0, 200));

/* ---------------------------------------------------------------- 8 · agreements on a form delivery
   jsonb keeps an object's keys in its own order, so stored agreements are compared key-sorted. */
head("8 · Agreements carried by a form delivery");
const CUR_DOC = await kvGet("legal_doc:" + DOC), CUR_CON = await kvGet("legal_doc:" + CONSENT);
const answer = (ref, extra = {}) => ({ ref, form: "workshop-request", formTitle: "Workshop request", version: 1,
  columns: [{ id: "name", label: "Name" }, { id: "details", label: "Details" }],
  answers: { name: "Quinn Fictional", details: "A fictional workshop." }, receivedAt: "2026-10-24T10:15:00.000Z", ...extra });
const row = async (ref) => (await sql`SELECT ref, form, answers, columns, context FROM public_form_submissions WHERE ref = ${ref}`)[0] || null;
const plainRes = await signed("publicFormIngest", answer("lgl-none-0001"));
const plainRow = await row("lgl-none-0001");
check("without agreements: stored as before, the answer { ok, ref, stored: new, files: [] } and context {}", JSON.stringify(plainRes) === JSON.stringify({ ok: true, ref: "lgl-none-0001", stored: "new", files: [] }) &&
  plainRow && eq(plainRow.context, {}), JSON.stringify([plainRes, plainRow]));
const emptyRes = await signed("publicFormIngest", answer("lgl-empty-0001", { agreements: [] }));
check("with agreements: [] it is the same as none", emptyRes.ok === true && emptyRes.stored === "new" && eq((await row("lgl-empty-0001")).context, {}), JSON.stringify(emptyRes));
const AG = [{ doc: DOC, version: CUR_DOC.version, sha256: CUR_DOC.sha256 }, { doc: CONSENT, version: CUR_CON.version, sha256: CUR_CON.sha256 }];
const good = await signed("publicFormIngest", answer("lgl-good-0001", { agreements: AG }));
const goodRow = await row("lgl-good-0001");
check("with the current version and fingerprint of each: stored, the agreements kept with the answer exactly as sent", good.ok === true && good.stored === "new" &&
  goodRow && eq(goodRow.context.agreements, AG), JSON.stringify([good, goodRow && goodRow.context]));
const refusals = [
  ["an older version with its own fingerprint", [{ doc: DOC, version: 1, sha256: sha(W1) }]],
  ["the current version with an unknown fingerprint", [{ doc: DOC, version: CUR_DOC.version, sha256: "0".repeat(64) }]],
  ["the current fingerprint with another version number", [{ doc: DOC, version: 2, sha256: CUR_DOC.sha256 }]],
  ["a document Connect never published", [{ doc: "fictional-terms", version: 1, sha256: sha("x") }]],
  ["one current and one stale", [AG[0], { doc: CONSENT, version: 1, sha256: "f".repeat(64) }]],
];
let k = 0;
for (const [what, agreements] of refusals) {
  const ref = `lgl-stale-000${++k}`, res = await signed("publicFormIngest", answer(ref, { agreements }));
  check(`refused as out of date, nothing stored: ${what}`, res.ok === false && res.outOfDate === true && /out of date/.test(res.error) &&
    Array.isArray(res.current) && res.current.length === agreements.length && (await row(ref)) === null, JSON.stringify(res).slice(0, 300));
}
const told = await signed("publicFormIngest", answer("lgl-stale-0009", { agreements: [{ doc: DOC, version: 1, sha256: sha(W1) }] }));
check("…and the refusal names the current version and fingerprint", told.current && told.current[0].version === CUR_DOC.version && told.current[0].sha256 === CUR_DOC.sha256, JSON.stringify(told));
const shapes = [
  ["agreements that are not a list", { doc: DOC }],
  ["an entry with an extra key", [{ ...AG[0], name: "Quinn" }]],
  ["a version as text", [{ doc: DOC, version: String(CUR_DOC.version), sha256: CUR_DOC.sha256 }]],
  ["a fingerprint in capitals", [{ doc: DOC, version: CUR_DOC.version, sha256: CUR_DOC.sha256.toUpperCase() }]],
  ["one document twice", [AG[0], AG[0]]],
];
k = 0;
for (const [what, agreements] of shapes) {
  const ref = `lgl-shape-000${++k}`, res = await signed("publicFormIngest", answer(ref, { agreements }));
  check(`refused as out of shape, nothing stored: ${what}`, res.ok === false && /not in the expected shape/.test(res.error) && (await row(ref)) === null, JSON.stringify(res));
}
const p5 = await publish(asSuper, DOC, W3 + " Fifth.", CUR_DOC.version, "Fifth fictional version");
const retry = await signed("publicFormIngest", answer("lgl-good-0001", { agreements: AG }));
check("after a new version, a retry of the stored delivery is answered as already stored, not refused", p5.ok === true && retry.ok === true && retry.stored === "already", JSON.stringify(retry));
const fresh = await signed("publicFormIngest", answer("lgl-late-0001", { agreements: AG }));
check("…while a new delivery naming the replaced version is refused", fresh.ok === false && fresh.outOfDate === true && (await row("lgl-late-0001")) === null, JSON.stringify(fresh));
const unsignedIngest = await post("publicFormIngest", answer("lgl-unsigned-0001", { agreements: AG }));
check("unsigned, a delivery with agreements answers like an unknown action", unsignedIngest._text === unknown._text && (await row("lgl-unsigned-0001")) === null);

/* ---------------------------------------------------------------- 9 · the Mock */
head("9 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const GATE = '      if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors", "This page is for directors.") });';
const A = appSrc.indexOf("      /* ------------------------------------------------- WEBSITE LEGAL DOCUMENTS (Mock half)");
const B = appSrc.indexOf("      /* ------------------------------------------------- SIGN-IN SETTINGS (Mock half)", A);
const gateAt = appSrc.indexOf(GATE);
check("the Mock's legal documents block is found, below the director line", A !== -1 && B > A && gateAt !== -1 && gateAt < A);
const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k2) => (vars && vars[k2] != null ? String(vars[k2]) : m));
const copy = (v) => JSON.parse(JSON.stringify(v));
const dispatch = new Function("fmt", "store", "put", "action", "p", "s", "rec", "u", "done", GATE + "\n" + appSrc.slice(A, B) + "\nreturn done({ ok: false, error: 'not cut' });");
let mockState = { users: { [SUPER]: { tier: "super", admin: true }, [SUPER2]: { tier: "super", admin: true }, [DIR]: { tier: "director", admin: true }, [MEM]: { tier: "member" } } };
const mock = (u) => (action, p) => new Promise((resolve) => {
  const s = copy(mockState);
  dispatch(fmt, () => copy(mockState), (next) => { mockState = copy(next); }, action, copy(p), s, s.users[u], u, resolve);
});
const mpub = (u, doc, words, expectedVersion, reason = "Fictional reason", title = "Fictional Privacy Policy") =>
  mock(u)("adminPublishLegalDocument", { doc, expectedVersion, title, words, reason });
const strip = (o) => { const c = { ...o }; delete c._log; delete c._status; delete c._text; return c; };
const keys = (o) => JSON.stringify(Object.keys(strip(o)).sort());
const m0 = await mock(SUPER)("adminLegalDocuments", {}), m0d = await mock(SUPER)("adminLegalDocuments", { doc: DOC });
check("Mock: the empty reads have the server's keys and values", JSON.stringify(m0) === JSON.stringify({ ok: true, documents: [] }) &&
  JSON.stringify(m0d) === JSON.stringify({ ok: true, doc: DOC, record: null, version: 0, versions: [] }), JSON.stringify([m0, m0d]));
const mr = [await mock(MEM)("adminLegalDocuments", {}), await mock(DIR)("adminLegalDocuments", {}), await mpub(MEM, DOC, W1, 0), await mpub(DIR, DOC, W1, 0)];
check("Mock: a member is refused as directors-only and a director as super-only, reading and publishing, with nothing stored",
  mr[0].error === DIRECTORS && mr[1].error === SUPER_ONLY && mr[2].error === DIRECTORS && mr[3].error === SUPER_ONLY && !mockState.legalDocs, JSON.stringify(mr));
const mbad = [await mpub(SUPER, DOC, "  ", 0), await mpub(SUPER, DOC, W1, 0, "R", ""), await mpub(SUPER, "Privacy Policy", W1, 0)];
const sbad = [bad[0][1], bad[3][1], badId];
check("Mock: blank words, no title and a bad id are refused in the server's words, naming the same field",
  mbad.every((m, i) => m.ok === false && m.error === sbad[i].error && m.at === sbad[i].at) && !mockState.legalDocs, JSON.stringify(mbad));
const m1 = await mpub(SUPER, DOC, W1, 0, "");
check("Mock: the first publish, with no reason given, is version 1 with the server's fingerprint and the server's answer, record and summary shapes", m1.ok === true && m1.version === 1 &&
  m1.record.sha256 === sha(W1) && keys(m1) === keys(p1) && keys(m1.record) === keys(p1.record) && keys(m1.versions[0]) === keys(p1.versions[0]) && m1.record.reason === p1.record.reason,
  [keys(m1), keys(p1), keys(m1.record), keys(p1.record)].join(" "));
check("Mock: its edit-log entry reads as the server's", m1._log && m1._log.summary === log1[0].summary && m1._log.target === "legal_doc:privacy-policy");
const msame = await mpub(SUPER, DOC, W1, 1, "Again");
check("Mock: the same words again are refused as nothing changed", msame.ok === false && msame.error === same.error && msame.version === 1);
const m2 = await mpub(SUPER2, DOC, W2, 1, "Second fictional version");
const mstale = await mpub(SUPER, DOC, W3, 1, "Stale");
check("Mock: a publish against an older version is refused in the server's words with the current version", m2.ok === true && mstale.ok === false && mstale.error === stale.error &&
  mstale.version === 2 && mstale.record.words === W2 && keys(mstale) === keys(stale), JSON.stringify(mstale).slice(0, 300));
const m3 = await mpub(SUPER, DOC, W3, 2, "Third");
check("Mock: versions 1, 2, 3 kept and version 1 unchanged", m3.ok === true && mockState.legalVersions.map((v) => v.version).join() === "1,2,3" &&
  JSON.stringify(mockState.legalVersions[0]) === JSON.stringify(m1.record) && m3.versions.map((v) => v.version).join() === "3,2,1");
const mEarlier = await mock(SUPER)("adminLegalDocuments", { doc: DOC, version: 1 }), mNope = await mock(SUPER)("adminLegalDocuments", { doc: DOC, version: 99 });
check("Mock: an earlier version opens whole, and a missing one is refused in the server's words", mEarlier.ok === true && mEarlier.earlier.words === W1 &&
  mNope.ok === false && mNope.error === nope.error);
const mList = await mock(SUPER)("adminLegalDocuments", {});
check("Mock: the list has the server's document keys", mList.documents.length === 1 && keys(mList.documents[0]) === keys(list2.documents[0]), JSON.stringify(mList));
mockState.legalDocs[DOC] = copy(m1.record);
const mRestore = await mpub(SUPER, DOC, W2 + " Restored.", 1, "After a restore");
check("Mock: after the current version goes back to version 1, the next publish is version 4", mRestore.ok === true && mRestore.version === 4);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
