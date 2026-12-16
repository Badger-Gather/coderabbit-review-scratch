/* ops/suite_spill_policy_revisions.mjs — THE BADGER SPILL AI POLICY'S REVISION FEED (contract §12, policy-revisions-v1).
 *
 * Connect is the source of `spill-ai-use`. Badger SPILL reads its words through spillPolicyDocument, learns each
 * member's recorded agreement from the account feed, and delivers agreements made on SPILL through
 * spillPolicyAcceptance. What is proved, every person and word fictional, through the function's own entry point with
 * the SPILL signature:
 *   1 · the lock — unsigned, wrongly signed, signed with the public website's key, or replayed: an unknown action
 *   2 · the words — the body is the stored bytes, its SHA-256 is the hash, the revision id and the stored hash; the
 *       version, the order and `adoption: unknown` beside it
 *   3 · refusals — another document, a malformed revision, a revision never held; nothing written
 *   4 · a correction at the same version — the version's words are replaced in place: a new hash, the order advances,
 *       the replaced words are no longer held (by their hash they answer unknownRevision, as words never held do),
 *       and an earlier agreement keeps its own hash while still satisfying the current words
 *   5 · a new version — the order advances; the earlier agreement no longer satisfies it and still says what it was
 *   6 · a move back — saving the old words again, or a site restore rewriting the pointer, advances the order and keeps
 *       the epoch; it never puts the sequence back. The store holds one row per version there is, and a minted
 *       version's words are served whole by their hash
 *   7 · Connect's own button — a page that loaded older words is refused and writes nothing; the current words record
 *   8 · an agreement recorded on SPILL, delivered late — evidence naming a revision still held is recorded with its
 *       original version, hash and time; a repeat is `existing`; the same ref with other facts is refused. Evidence
 *       naming words a same-version correction replaced is refused `unknown-revision`: those words are no longer
 *       held to be checked against, the same answer a revision never held gets. A bad or future time, and no ref,
 *       are refused
 *   9 · a stored row without a hash reads as unknown, never as the current hash
 *  10 · the feed — the evidence crosses only to a reader that asks for policy-revisions-v1
 *  11 · the Mock — the button's stale refusal and its success, cut from app.js, answer as the server does
 *
 * Amended 28 November 2026 to Nicholas's legal-save ruling — "I only want members to have to accept a new version
 * when I explicitly say so": an ordinary save edits the current version in place (migration 075), so the words it
 * replaces are gone from this store. §§4, 6 and 8 state the contract as amended; as first written they promised
 * the replaced words stayed readable by hash, that every revision stayed held, and that late evidence naming the
 * replaced words was recorded. SPILL's matching change — it stops offering evidence Connect has answered
 * `unknown-revision` — is on SPILL's branch spill-feed-amendment-2026-11-28.
 *
 *   node ops/suite_spill_policy_revisions.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process, in-memory Postgres (BSI_LOCAL_DB), no network.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_spill_policy_revisions: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_spill_policy_revisions"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe Badger SPILL AI Policy's revision feed — in-process, no network\n${"=".repeat(70)}`);

const SPILL_ID = "suite-policy", SPILL_SECRET = "suite-policy-key-not-a-secret-anywhere-000001";
const PUB_ID = "suite-policy-public", PUB_SECRET = "suite-policy-public-key-not-a-secret-anywhere-1";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [PUB_ID]: { secret: PUB_SECRET } });

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const N = await imp("netlify/lib/notice.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
/* The account feed is off in the shipped code (netlify/lib/sync-off.mjs, his ruling
 * of 10 December 2026); this suite proves the feed's working path, so the switch is
 * lifted for it here. The off state is proved in ops/suite_quiet.mjs §11. */
const { useSyncOff } = await imp("netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });
const DOC = "spill-ai-use";
const sha = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest("hex");

async function raw(action, body, headers = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  return res.json();
}
function sign(action, body, { id = SPILL_ID, secret = SPILL_SECRET, prefix = "x-spill-", nonce } = {}) {
  const text = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = nonce || crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", text)).digest("base64url");
  return { [prefix + "key-id"]: id, [prefix + "timestamp"]: ts, [prefix + "nonce"]: n, [prefix + "signature"]: sig };
}
const spill = (action, body = {}, o = {}) => raw(action, body, sign(action, body, o));

/* ---------------------------------------------------------------- people */
const SUP = "policy-super@example.org", MEM = "policy-member@example.org", LATE = "policy-late@example.org";
for (const [u, n, t] of [[SUP, "Pat Fictional", "super"], [MEM, "Rue Fictional", "member"], [LATE, "Lee Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify(t === "member" ? { spillRole: "Student Supporter" } : {})}::jsonb)`;
}
const subOf = async (u) => (await sql`SELECT subject FROM people WHERE username = ${u}`)[0].subject;
const cookie = {};
for (const [u, t] of [[SUP, "super"], [MEM, "member"], [LATE, "member"]]) {
  cookie[u] = `bsi_sess=${await createSession(u, t)}`;
  await raw("acceptNotice", {}, {}, cookie[u]);
}
const rowsFor = async (u) => sql`SELECT version, text_sha256, accepted_at, assent_method, origin_ref FROM acceptances WHERE username = ${u} AND doc_id = ${DOC} ORDER BY id`;

/* ---------------------------------------------------------------- 1 · the lock */
head("1 · The lock");
const UNKNOWN = await raw("noSuchActionAnywhere", {});
const same = (r) => JSON.stringify(r) === JSON.stringify(UNKNOWN);
check("unsigned, spillPolicyDocument answers exactly like an unknown action", same(await raw("spillPolicyDocument", {})));
check("signed with a wrong secret, the same", same(await spill("spillPolicyDocument", {}, { secret: "w".repeat(48) })));
check("signed with the public website's key in the public headers, the same",
  same(await spill("spillPolicyDocument", {}, { id: PUB_ID, secret: PUB_SECRET, prefix: "x-public-" })));
const n1 = crypto.randomBytes(16).toString("base64url");
const firstUse = await spill("spillPolicyDocument", {}, { nonce: n1 });
check("a correctly signed call opens", firstUse.ok === true, JSON.stringify(firstUse).slice(0, 160));
check("…and the same nonce sent again is refused like an unknown action", same(await spill("spillPolicyDocument", {}, { nonce: n1 })));

/* ---------------------------------------------------------------- 2 · the words */
head("2 · The current words, exactly");
const d1 = firstUse;
check("the envelope names its schema, capability, format and document", d1.schema === 1 && d1.capability === "policy-revisions-v1" &&
  d1.bodyFormat === "connect-notice-json-v1" && d1.docId === DOC);
check("the SHA-256 of the body's UTF-8 bytes is `sha256`, `revisionId` and the current hash",
  sha(d1.body) === d1.sha256 && d1.revisionId === d1.sha256 && d1.current.sha256 === d1.sha256, `${sha(d1.body)} ${d1.sha256}`);
const stored = (await sql`SELECT body, version FROM notice_versions WHERE doc_id = ${DOC} AND text_sha256 = ${d1.sha256}`)[0];
check("the body is the stored row's bytes, at the stored version", !!stored && stored.body === d1.body && stored.version === d1.version);
check("the body is within 262144 bytes", Buffer.byteLength(d1.body, "utf8") <= 262144, String(Buffer.byteLength(d1.body, "utf8")));
check("the order has a 32-hex epoch and starts at sequence 0", /^[0-9a-f]{32}$/.test(d1.current.sourceOrder.epoch) && d1.current.sourceOrder.sequence === 0,
  JSON.stringify(d1.current.sourceOrder));
check("adoption is unknown, because nothing here records one", d1.adoption && d1.adoption.status === "unknown");
const again = await spill("spillPolicyDocument", { revision: d1.sha256 });
check("asking again, by hash, changes nothing: same bytes, same order", again.body === d1.body &&
  JSON.stringify(again.current.sourceOrder) === JSON.stringify(d1.current.sourceOrder));

/* ---------------------------------------------------------------- 3 · refusals */
head("3 · Refusals write nothing");
const orderBefore = JSON.stringify(await kvGet(`ver:notice-order:${DOC}`, null));
const other = await spill("spillPolicyDocument", { docId: "legal" });
check("naming another document is refused", other.ok === false && /Only the Badger SPILL AI Policy/.test(other.error || ""), JSON.stringify(other));
const bad = await spill("spillPolicyDocument", { revision: "not-a-hash" });
check("a malformed revision is refused", bad.ok === false && /64-character/.test(bad.error || ""), JSON.stringify(bad));
const none = await spill("spillPolicyDocument", { revision: "0".repeat(64) });
check("a revision never held answers unknownRevision", none.ok === false && none.unknownRevision === true && none.revision === "0".repeat(64), JSON.stringify(none));
check("…and none of them moved the order", JSON.stringify(await kvGet(`ver:notice-order:${DOC}`, null)) === orderBefore);

/* ---------------------------------------------------------------- 4 · a correction at the same version */
head("4 · A correction at the same version");
const AT1 = new Date(Math.floor(Date.now() / 1000) * 1000 - 7200 * 1000).toISOString();
const memSub = await subOf(MEM);
const firstAgree = await spill("spillPolicyAcceptance", { acceptances: [{ ref: "a1", sub: memSub, docId: DOC, version: d1.version, sha256: d1.sha256, acceptedAt: AT1 }] });
check("setup: the member's agreement on SPILL to the current words is recorded", JSON.stringify(firstAgree.results) === JSON.stringify([{ ref: "a1", outcome: "recorded" }]), JSON.stringify(firstAgree));
const corrected = d1.body.replace(/}\s*$/, ', "suiteNote": "A fictional correction."}');
const s1 = await N.saveNotice({ body: corrected, by: SUP, docId: DOC });
const d2 = await spill("spillPolicyDocument", {});
check("the corrected words keep the version and get a new hash", s1.version === d1.version && d2.sha256 === sha(corrected) && d2.sha256 !== d1.sha256);
check("the answer carries the corrected bytes exactly as saved, spacing and all, never re-serialised",
  d2.body === corrected && sha(d2.body) === d2.sha256 && d2.body !== JSON.stringify(JSON.parse(d2.body)));
check("the order advanced by one, same epoch", d2.current.sourceOrder.epoch === d1.current.sourceOrder.epoch && d2.current.sourceOrder.sequence === 1,
  JSON.stringify(d2.current.sourceOrder));
const old = await spill("spillPolicyDocument", { revision: d1.sha256 });
check("under the 28 November ruling the replaced words are no longer held: by their hash they answer unknownRevision, the answer a revision never held gets",
  old.ok === false && old.unknownRevision === true && old.revision === d1.sha256, JSON.stringify(old));
const byHash = await spill("spillPolicyDocument", { revision: d2.sha256 });
check("the corrected words are served by their own hash, whole, beside the same current", byHash.ok === true && byHash.body === corrected &&
  byHash.sha256 === d2.sha256 && byHash.current.sha256 === d2.sha256);
const feed = async (caps) => {
  const r = await spill("spillAccountFeed", { limit: 500, ...(caps ? { capabilities: caps } : {}) });
  return (r.people || []).find((p) => p.sub === memSub) || null;
};
const f1 = await feed(["policy-revisions-v1"]);
check("the legacy three fields still say what they always said: the current hash, because the same version counts",
  !!f1 && f1.spillAiPolicy && f1.spillAiPolicy.sha256 === d2.sha256 && f1.spillAiPolicy.version === d1.version, JSON.stringify(f1 && f1.spillAiPolicy));
const ev1 = f1 && f1.spillAiPolicyRevision;
check("the evidence keeps the hash the member actually agreed to, with the original time and where", !!ev1 &&
  ev1.evidence.acceptedSha256 === d1.sha256 && ev1.evidence.acceptedVersion === d1.version && ev1.evidence.acceptedAt === AT1 &&
  ev1.evidence.provenance === "badger-spill", JSON.stringify(ev1));
check("…and, separately, that it satisfies the current words under the same-version rule", !!ev1 && ev1.current.satisfiesCurrent === true &&
  ev1.current.evaluatedSha256 === d2.sha256 && ev1.current.rule === "same-version" && ev1.current.sourceOrder.sequence === 1);

/* ---------------------------------------------------------------- 5 · a new version */
head("5 · A new version");
const v2body = corrected.replace("A fictional correction.", "A fictional material change.");
const s2 = await N.publishNoticeVersion({ body: v2body, by: SUP, docId: DOC });
const d3 = await spill("spillPolicyDocument", {});
check("a material change mints a new version and advances the order", s2.version !== d1.version && d3.version === s2.version &&
  d3.current.sourceOrder.sequence === 2 && d3.material === true, JSON.stringify({ v: d3.version, o: d3.current.sourceOrder, m: d3.material }));
const f2 = await feed(["policy-revisions-v1"]);
check("the earlier agreement no longer satisfies the current words, and still says exactly what it was", !!f2 &&
  f2.spillAiPolicy === null && f2.spillAiPolicyRevision.current.satisfiesCurrent === false &&
  f2.spillAiPolicyRevision.evidence.acceptedSha256 === d1.sha256, JSON.stringify(f2 && f2.spillAiPolicyRevision));

/* ---------------------------------------------------------------- 6 · a move back */
head("6 · A move back advances the order");
await N.saveNotice({ body: corrected, by: SUP, docId: DOC });
const d4 = await spill("spillPolicyDocument", {});
check("saving the earlier words again makes them current and advances the order, same epoch", d4.sha256 === d2.sha256 &&
  d4.version === d1.version && d4.current.sourceOrder.sequence === 3 && d4.current.sourceOrder.epoch === d1.current.sourceOrder.epoch,
  JSON.stringify({ v: d4.version, o: d4.current.sourceOrder }));
await kvSet(`notice:current:${DOC}`, { version: s2.version, sha256: d3.sha256 });
const d5 = await spill("spillPolicyDocument", {});
check("a site restore that rewrites the current pointer is seen on the next read: the order advances, never back",
  d5.sha256 === d3.sha256 && d5.current.sourceOrder.sequence === 4 && d5.current.sourceOrder.epoch === d1.current.sourceOrder.epoch,
  JSON.stringify(d5.current.sourceOrder));
check("the order lives under ver:, which a site backup does not copy and a restore does not touch",
  !!(await kvGet(`ver:notice-order:${DOC}`, null)));
const minted = await spill("spillPolicyDocument", { revision: d3.sha256 });
check("a minted version's words are served whole by their hash, beside the current order", minted.ok === true && minted.body === v2body &&
  minted.version === s2.version && minted.current.sourceOrder.sequence === 4, JSON.stringify(minted.current || {}));
const versions = Number((await sql`SELECT count(*)::int AS n FROM notice_versions WHERE doc_id = ${DOC}`)[0].n);
check("under the 28 November ruling the store holds one row per version there is — the first version's, carrying the corrected words, and the new version's; the correction holds no row of its own",
  versions === 2, String(versions));

/* ---------------------------------------------------------------- 7 · Connect's own button */
head("7 · Connect's own button refuses a page that loaded older words");
const stBefore = await raw("noticeState", { docId: DOC }, {}, cookie[LATE]);
check("noticeState gives the page the current version and hash", stBefore.version === d5.version && stBefore.sha256 === d5.sha256, JSON.stringify(stBefore));
const staleClick = await raw("acceptNotice", { docId: DOC, shown: { version: d1.version, sha256: d2.sha256 } }, {}, cookie[LATE]);
check("an agreement sent with the older version and hash is refused in words, with the current pair",
  staleClick.ok === false && staleClick.stale === true && staleClick.sha256 === d5.sha256 && /changed while the page was open/.test(staleClick.error || ""),
  JSON.stringify(staleClick));
check("…and nothing was written", (await rowsFor(LATE)).length === 0);
const goodClick = await raw("acceptNotice", { docId: DOC, shown: { version: d5.version, sha256: d5.sha256 } }, {}, cookie[LATE]);
const lateRows = await rowsFor(LATE);
check("with the current pair it records one row naming exactly those words", goodClick.ok === true && lateRows.length === 1 &&
  lateRows[0].text_sha256 === d5.sha256 && lateRows[0].version === d5.version && lateRows[0].assent_method === "tickbox-and-button",
  JSON.stringify({ goodClick, lateRows }).slice(0, 300));

/* ---------------------------------------------------------------- 8 · late delivery of a recorded agreement */
head("8 · An agreement recorded on SPILL, delivered after the words moved");
const lateSub = await subOf(LATE);
const AT2 = new Date(Math.floor(Date.now() / 1000) * 1000 - 3600 * 1000).toISOString();
const evidence = (over = {}) => ({ kind: "recorded-evidence", ref: "spill-ev-1", sub: lateSub, docId: DOC, version: d1.version, sha256: d1.sha256, acceptedAt: AT2, ...over });
const outs = (r) => JSON.stringify((r.results || []).map((x) => [x.ref, x.outcome, x.reason || ""]));
const legacyLate = await spill("spillPolicyAcceptance", { acceptances: [{ ref: "legacy", sub: lateSub, docId: DOC, version: d1.version, sha256: d1.sha256, acceptedAt: AT2 }] });
check("the legacy shape still refuses words that are not current, as `stale`", outs(legacyLate) === JSON.stringify([["legacy", "stale", ""]]), outs(legacyLate));
const e1 = await spill("spillPolicyAcceptance", { acceptances: [evidence()] });
check("under the 28 November ruling, evidence naming the words a same-version correction replaced is refused `unknown-revision`: those words are no longer held to be checked against",
  outs(e1) === JSON.stringify([["spill-ev-1", "unknown-revision", ""]]), outs(e1));
check("…and it wrote no row", (await rowsFor(LATE)).filter((r) => r.origin_ref).length === 0);
const e2 = await spill("spillPolicyAcceptance", { acceptances: [evidence()] });
check("the same delivery again is refused the same way — a refused delivery never becomes `existing`",
  outs(e2) === JSON.stringify([["spill-ev-1", "unknown-revision", ""]]) &&
  (await rowsFor(LATE)).filter((r) => r.origin_ref).length === 0, outs(e2));
const heldEvidence = (over = {}) => ({ kind: "recorded-evidence", ref: "spill-ev-held", sub: lateSub, docId: DOC, version: d1.version, sha256: d2.sha256, acceptedAt: AT2, ...over });
const h1 = await spill("spillPolicyAcceptance", { acceptances: [heldEvidence()] });
const evRows = (await rowsFor(LATE)).filter((r) => r.origin_ref);
check("evidence naming a revision still held — the first version's words as they now stand — is recorded with its original version, hash, time and ref",
  outs(h1) === JSON.stringify([["spill-ev-held", "recorded", ""]]) &&
  evRows.length === 1 && evRows[0].version === d1.version && evRows[0].text_sha256 === d2.sha256 &&
  new Date(evRows[0].accepted_at).toISOString() === AT2 && evRows[0].assent_method === "badger-spill:tickbox-and-button" && evRows[0].origin_ref === "spill-ev-held",
  JSON.stringify(evRows));
const h2 = await spill("spillPolicyAcceptance", { acceptances: [heldEvidence()] });
check("the same delivery again is `existing` and writes nothing", outs(h2) === JSON.stringify([["spill-ev-held", "existing", ""]]) &&
  (await rowsFor(LATE)).filter((r) => r.origin_ref).length === 1);
const AT3 = new Date(Date.parse(AT2) + 60000).toISOString();
const e3 = await spill("spillPolicyAcceptance", { acceptances: [
  heldEvidence({ acceptedAt: AT3 }),
  heldEvidence({ ref: "spill-ev-2", sha256: "a".repeat(64) }),
  heldEvidence({ ref: "spill-ev-3", acceptedAt: new Date(Date.now() + 600000).toISOString() }),
  heldEvidence({ ref: "spill-ev-4", acceptedAt: "yesterday" }),
  heldEvidence({ ref: "" }),
  heldEvidence({ ref: "spill-ev-5", sha256: d3.sha256 }),
] });
check("the same ref with another time, a revision never held, a time ten minutes ahead, a time that is not ISO UTC, no ref, and a version paired with another version's hash are each refused by name",
  outs(e3) === JSON.stringify([["spill-ev-held", "refused", "ref-reused"], ["spill-ev-2", "unknown-revision", ""], ["spill-ev-3", "refused", "accepted-at-future"],
    ["spill-ev-4", "refused", "accepted-at-invalid"], ["", "refused", "ref-missing"], ["spill-ev-5", "unknown-revision", ""]]), outs(e3));
check("…and none of them wrote a row", (await rowsFor(LATE)).filter((r) => r.origin_ref).length === 1);
const lateFeed = (await spill("spillAccountFeed", { limit: 500, capabilities: ["policy-revisions-v1"] })).people.find((p) => p.sub === lateSub);
check("the feed's evidence is the newest row — the button press, which counts for the current version; the recorded late evidence names an older version and does not",
  !!lateFeed && lateFeed.spillAiPolicyRevision.evidence.acceptedSha256 === d5.sha256 && lateFeed.spillAiPolicy && lateFeed.spillAiPolicy.sha256 === d5.sha256,
  JSON.stringify(lateFeed && lateFeed.spillAiPolicyRevision));

/* ---------------------------------------------------------------- 9 · unknown legacy provenance */
head("9 · A stored row without a hash stays unknown");
const LEG = "policy-legacy@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${LEG}, 'Gus Fictional', 'member', TRUE, FALSE, ${JSON.stringify({ spillRole: "Student Supporter" })}::jsonb)`;
await sql`INSERT INTO acceptances (username, doc_id, version, text_sha256, ip, user_agent, assent_method) VALUES (${LEG}, ${DOC}, ${d5.version}, '', '', '', 'imported')`;
const legSub = await subOf(LEG);
const legFeed = (await spill("spillAccountFeed", { limit: 500, capabilities: ["policy-revisions-v1"] })).people.find((p) => p.sub === legSub);
check("its hash reads null and its provenance unknown — never the current hash", !!legFeed && legFeed.spillAiPolicyRevision.evidence.acceptedSha256 === null &&
  legFeed.spillAiPolicyRevision.evidence.provenance === "unknown", JSON.stringify(legFeed && legFeed.spillAiPolicyRevision));

/* ---------------------------------------------------------------- 10 · the feed's capability */
head("10 · The evidence crosses only when asked for");
const plain = await feed(null);
check("a feed read without policy-revisions-v1 has no spillAiPolicyRevision field", !!plain && !("spillAiPolicyRevision" in plain), JSON.stringify(Object.keys(plain || {})));

/* ---------------------------------------------------------------- 11 · the Mock */
head("11 · The Mock's button answers as the server does");
{
  const app = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  const start = app.indexOf('if (action === "acceptNotice") return (function () {');
  const end = start < 0 ? -1 : app.indexOf("})();", start);
  check("the Mock's acceptNotice is found in app.js", start >= 0 && end > start);
  const block = app.slice(start, end + 5);
  const run = (src, p, cur) => {
    const rows = [];
    const fn = new Function("action", "p", "s", "u", "done", "edt", "put", "NOTICE_DOC_ID", "NOTICE_DOC_IDS", "mockNoticeDocRefusal",
      "noticeCurrent", "acceptRows", "nextAcceptId", "mockTrainingSync", "acceptedRow", src + "\nreturn null;");
    const reply = fn("acceptNotice", p, { users: {} }, "mock@example.org", (o) => o, (k, t) => t, () => {}, "legal", ["legal", DOC], () => "",
      () => cur, () => rows, () => rows.length + 1, () => [], () => rows[rows.length - 1]);
    return { reply, rows };
  };
  const cur = { version: d5.version, sha256: d5.sha256 };
  const mockStale = run(block, { docId: DOC, shown: { version: d1.version, sha256: d2.sha256 } }, cur);
  check("a stale page: same refusal, same fields, nothing written", mockStale.rows.length === 0 &&
    JSON.stringify(Object.keys(mockStale.reply).sort()) === JSON.stringify(Object.keys(staleClick).sort()) &&
    mockStale.reply.error === staleClick.error && mockStale.reply.sha256 === staleClick.sha256 && mockStale.reply.stale === true,
    JSON.stringify({ mock: mockStale.reply, server: staleClick }).slice(0, 400));
  const mockGood = run(block, { docId: DOC, shown: cur }, cur);
  check("the current page: one row, recorded at the current words", mockGood.rows.length === 1 && mockGood.reply.ok === true &&
    mockGood.rows[0].sha256 === d5.sha256 && mockGood.reply.version === goodClick.version);
  const broken = block.replace("if (anShown && (", "if (false && (");
  const mockBroken = run(broken, { docId: DOC, shown: { version: d1.version, sha256: d2.sha256 } }, cur);
  check("a Mock with the check removed is caught", broken !== block && mockBroken.rows.length === 1);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
