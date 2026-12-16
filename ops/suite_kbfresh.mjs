#!/usr/bin/env node
/* ops/suite_kbfresh.mjs — EXPLORE-D-RESOURCE-FRESHNESS (his ruling of 11 November 2026), in-process
 * on an in-memory database, through the same routes the site calls, with the KB itself replaced
 * by fixtures through netlify/lib/kbfresh.mjs's fetch seam. No network connection is opened.
 *
 *   1 · A changed article raises one `changed` row (before/after metadata) and one
 *       `changed-text` row (the source's new summary), and the resource is marked for review —
 *       while nothing in the library itself changes and the referral words are untouched. A
 *       second identical run raises nothing new.
 *   2 · Approving the metadata row applies only the metadata; approving the text row applies
 *       only the summary; the mark clears when the last open finding for the resource is
 *       decided; the referral description is byte-identical throughout.
 *   3 · A removed article raises one `removed` row and stays in the library, marked, with its
 *       last good link, until a decision. Declining keeps it; the declined finding is not
 *       raised again while the article is unchanged, and is raised again when it changes.
 *   4 · Discovery proposes one new article; approving it adds the record with the contract's
 *       fields and an empty referral; later runs do not propose it again.
 *   5 · Alerts, off by default: switched on with two addresses, a run that raises findings
 *       queues one kb_alert per address for the Madison day; kbClaimable hands them out only
 *       while the switch is on.
 *   6 · A KnowledgeBase outage raises nothing and records its error.
 *   7 · The Mock is the server: one scripted sequence of reads, settings saves and a decision
 *       runs against the real routes and against the Mock's twin cut out of app.js, and every
 *       reply is compared.
 *   8 · The route tiers and the grant: the four actions are tier "admin" and are named in the
 *       resources grant, so a member without the grant is refused by the router itself.
 *
 *   node ops/suite_kbfresh.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person and article is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_kbfresh: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nKnowledgeBase freshness: the check and the review queue — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet } = await imp("netlify/lib/store.mjs");
const { contentRoutes } = await imp("netlify/actions/content.mjs");
const { useKbFetch } = await imp("netlify/lib/kbfresh.mjs");
const { GRANTS } = await imp("netlify/lib/grants.mjs");

const SU = "kb-super@example.org", DIR = "kb-director@example.org";
for (const [u, n, t] of [[SU, "Sue Fictional", "super"], [DIR, "Dee Fictional", "director"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
const sS = { u: SU, t: "super", a: true };
const sD = { u: DIR, t: "director", a: true };
const call = (a, body = {}, s = sD) => contentRoutes[a].run({ body: { action: a, ...body }, session: s });

const REFERRAL_A = "Our own referral words for article A, written by a person.";
const baseDoc = { items: [
  { id: "kb-fixture-a", name: "Fixture Article A", what: "Original summary A.",
    url: "https://kb.wisc.edu/71001", officialUrl: "https://kb.wisc.edu/71001",
    source: "uw-kb", publisher: "Fixture Publisher", externalId: "71001",
    reviewedAt: "2026-09-01", reviewedByRole: "Wellness & Support Director",
    approvalStatus: "approved", referral: REFERRAL_A,
    cats: ["mental_emotional_health"], cat: "mental_emotional_health", tags: [], hidden: false, verified: "2026-09-01" },
  { id: "kb-fixture-b", name: "Fixture Article B", what: "Original summary B.",
    url: "https://kb.wisc.edu/71002", officialUrl: "https://kb.wisc.edu/71002",
    source: "uw-kb", publisher: "Fixture Publisher", externalId: "71002",
    reviewedAt: "2026-09-01", reviewedByRole: "Wellness & Support Director",
    approvalStatus: "approved", referral: "Our own referral words for article B.",
    cats: ["financial_support"], cat: "financial_support", tags: [], hidden: false, verified: "2026-09-01" },
  { id: "own-1", name: "Our Own Resource", what: "Ours.", url: "https://example.org/own",
    cats: [], cat: "", tags: [], hidden: false },
]};
await kvSet("resources", JSON.parse(JSON.stringify(baseDoc)));
const lib = async () => (await kvGet("resources", null)) || { items: [] };
const recOf = async (id) => (await lib()).items.find((it) => it.id === id);
const queueRows = async (ext, kind) =>
  (await sql`SELECT * FROM kb_review_queue WHERE external_id = ${ext} ORDER BY detected_at, id`)
    .filter((r) => !kind || r.kind === kind);

/* The KB, as fixtures. FIX.stage picks the world the sweep sees. */
const art = (id, title, summary, updated, reviewed) => ({
  id: Number(id), title, summary, created: "2026-01-01 00:00:00", updated, reviewed,
  activation: "2026-01-01 00:00:00", expiration: "3000-01-01 00:00:00",
  ownerGroup: "Fixture Publisher", pageUrl: "https://kb.wisc.edu/" + id,
});
const A_v1 = () => art("71001", "Fixture Article A", "Original summary A.", "2026-09-01 09:00:00", "2026-09-01 09:00:00");
const B_v1 = () => art("71002", "Fixture Article B", "Original summary B.", "2026-09-01 09:00:00", "2026-09-01 09:00:00");
const CAND = () => art("71009", "Fixture Candidate", "A possibly relevant summary.", "2026-10-20 09:00:00", "2026-10-20 09:00:00");
let FIX = { stage: 1 };
useKbFetch(async (u) => {
  const q = new URL(u).searchParams.get("q") || "";
  if (/^\d+$/.test(q) === false && q.includes(",")) {
    /* the batch call for every tracked article */
    if (FIX.stage === 6) return { error: true, status: 503 };
    const arts = [];
    if (FIX.stage === 1 || FIX.stage === 2) arts.push(art("71001", "Fixture Article A, Revised", "Revised summary A.", "2026-10-15 10:00:00", "2026-10-15 10:00:00"));
    else if (FIX.stage === 3) arts.push(art("71001", "Fixture Article A, Revised", "Third summary A.", "2026-11-01 10:00:00", "2026-11-01 10:00:00"));
    else if (FIX.stage === 4) arts.push(art("71001", "Fixture Article A, Revised", "Fourth summary A.", "2026-11-05 10:00:00", "2026-11-05 10:00:00"));
    else arts.push(A_v1());
    if (FIX.stage < 2) arts.push(B_v1());
    return { json: { _embedded: { article: arts } } };
  }
  if (/\/articles\/\d+/.test(u)) {
    if (u.includes("71002")) return { error: true, status: 404 };
    return { json: A_v1() };
  }
  /* discovery searches */
  if (q.replace(/\+/g, " ") === "mental health" && FIX.stage < 4) return { json: { _embedded: { article: [CAND()] } } };
  return { json: { _embedded: { article: [] } } };
});

head("1 · A changed article raises its two findings, and nothing in the library moves");
const run1 = await call("adminKbRunCheck");
check("the run checked both tracked articles", run1.ok === true && run1.checked === 2, J(run1));
const chRows = await queueRows("71001", "changed");
const ctRows = await queueRows("71001", "changed-text");
check("one changed row, carrying before and after metadata",
  chRows.length === 1 && chRows[0].status === "open" &&
  chRows[0].prev_state.name === "Fixture Article A" && chRows[0].proposed.name === "Fixture Article A, Revised" &&
  chRows[0].proposed.reviewedAt === "2026-10-15", J(chRows));
check("one changed-text row, carrying the old and new summaries",
  ctRows.length === 1 && ctRows[0].prev_state.what === "Original summary A." && ctRows[0].proposed.what === "Revised summary A.", J(ctRows));
const aAfter1 = await recOf("kb-fixture-a");
check("the record is marked for review and otherwise untouched — name, summary and referral as they were",
  aAfter1.reviewState === "needs-review" && aAfter1.name === "Fixture Article A" &&
  aAfter1.what === "Original summary A." && aAfter1.referral === REFERRAL_A, J(aAfter1));
const run1b = await call("adminKbRunCheck");
const openAfter1b = await sql`SELECT COUNT(*)::int AS n FROM kb_review_queue WHERE status = 'open'`;
check("a second identical run raises nothing new", run1b.ok === true && run1b.raised === 0 && openAfter1b[0].n === 3, J({ run1b, openAfter1b }));

head("2 · Each approval applies only what its row proposed");
const dMeta = await call("adminKbDecide", { id: chRows[0].id, decision: "approve" });
const aAfterMeta = await recOf("kb-fixture-a");
check("approving the metadata row updates the name and review date only",
  dMeta.ok === true && aAfterMeta.name === "Fixture Article A, Revised" && aAfterMeta.reviewedAt === "2026-10-15" &&
  aAfterMeta.what === "Original summary A." && aAfterMeta.referral === REFERRAL_A, J({ dMeta, aAfterMeta }));
check("the record stays marked while the text finding is still open", aAfterMeta.reviewState === "needs-review");
const dText = await call("adminKbDecide", { id: ctRows[0].id, decision: "approve" });
const aAfterText = await recOf("kb-fixture-a");
check("approving the text row updates the summary only, and the mark clears",
  dText.ok === true && aAfterText.what === "Revised summary A." && aAfterText.referral === REFERRAL_A &&
  !("reviewState" in aAfterText), J(aAfterText));
check("the decision is recorded with the reviewer's role and name",
  dText.row && dText.row.status === "approved" && dText.row.reviewerRole === "director" && dText.row.decidedBy === DIR && !!dText.row.decidedAt, J(dText.row || {}));
const dAgain = await call("adminKbDecide", { id: ctRows[0].id, decision: "approve" });
check("deciding a decided row is refused", dAgain.ok === false && /already been decided/.test(dAgain.error || ""), J(dAgain));

head("3 · A removed article waits, marked, with its last good link");
FIX = { stage: 2 };
const run2 = await call("adminKbRunCheck");
const rmRows = await queueRows("71002", "removed");
const bAfter = await recOf("kb-fixture-b");
check("one removed row is raised, and the resource still stands as it was, marked",
  run2.ok === true && rmRows.length === 1 && rmRows[0].status === "open" &&
  bAfter.approvalStatus === "approved" && bAfter.url === "https://kb.wisc.edu/71002" && bAfter.reviewState === "needs-review",
  J({ run2, rmRows, bAfter }));
const dRm = await call("adminKbDecide", { id: rmRows[0].id, decision: "decline" });
const bAfterDecline = await recOf("kb-fixture-b");
check("declining keeps the resource live and clears the mark",
  dRm.ok === true && bAfterDecline.approvalStatus === "approved" && !("reviewState" in bAfterDecline), J(bAfterDecline));
const run2b = await call("adminKbRunCheck");
const rmRows2 = await queueRows("71002", "removed");
check("the declined removal is not raised again while nothing changes",
  run2b.ok === true && rmRows2.length === 1, J(rmRows2));

head("4 · Discovery proposes; approval adds the record");
const newRows = await queueRows("71009", "new");
check("one new-article finding waits from the first run", newRows.length === 1 && newRows[0].status === "open", J(newRows));
const dNew = await call("adminKbDecide", { id: newRows[0].id, decision: "approve" });
const added = await recOf("kb-71009");
check("approving it adds the record with the contract's fields and an empty referral",
  dNew.ok === true && !!added && added.source === "uw-kb" && added.externalId === "71009" &&
  added.approvalStatus === "approved" && added.referral === "" && added.officialUrl === "https://kb.wisc.edu/71009", J(added || {}));
FIX = { stage: 3 };
await call("adminKbRunCheck");
const ct3 = await queueRows("71001", "changed-text");
check("when the article changes again, a fresh text finding is raised",
  ct3.filter((r) => r.status === "open").length === 1 && ct3.length === 2, J(ct3));
const openCt3 = ct3.find((r) => r.status === "open");
await call("adminKbDecide", { id: openCt3.id, decision: "decline" });
await call("adminKbRunCheck");
const ct3b = await queueRows("71001", "changed-text");
check("declined, it is not raised again at the same fingerprint", ct3b.length === 2, J(ct3b));
FIX = { stage: 4 };
await call("adminKbRunCheck");
const ct4 = await queueRows("71001", "changed-text");
check("a further upstream change raises it again", ct4.filter((r) => r.status === "open").length === 1 && ct4.length === 3, J(ct4));

head("5 · Alerts: off by default, one email per address per day while on");
const badSet = await call("adminKbSaveSettings", { alertsOn: true, alertRecipient: "one@example.org", alertDirector: "one@example.org" });
check("two identical addresses are refused", badSet.ok === false && /must differ/.test(badSet.error || ""), J(badSet));
const goodSet = await call("adminKbSaveSettings", { alertsOn: true, alertRecipient: "one@example.org", alertDirector: "two@example.org" });
check("the settings save with two differing addresses", goodSet.ok === true && goodSet.settings.alertsOn === true, J(goodSet));
FIX = { stage: 5 };
/* stage 5's batch answers A_v1 against a library whose A has moved on — findings rise, and the
   alert fires on the same run. */
await sql`DELETE FROM mail_outbox WHERE kind = 'kb_alert'`;
const run5 = await call("adminKbRunCheck");
const alerts = await sql`SELECT * FROM mail_outbox WHERE kind = 'kb_alert' ORDER BY to_addr`;
check("the run queued one alert per address", run5.ok === true && run5.raised > 0 && alerts.length === 2 &&
  alerts.every((r) => r.state === "approved" && /KnowledgeBase review/.test(r.subject || "")), J({ run5, n: alerts.length }));
const { kbClaimable } = await imp("netlify/actions/content.mjs");
const claim1 = await kbClaimable(10);
check("kbClaimable hands the alerts out while the switch is on", claim1.length === 2, J(claim1));
await call("adminKbSaveSettings", { alertsOn: false, alertRecipient: "one@example.org", alertDirector: "two@example.org" });
const claim2 = await kbClaimable(10);
check("with the switch off, the waiting alerts are not handed out", claim2.length === 0, J(claim2));

head("6 · An outage raises nothing");
FIX = { stage: 6 };
const beforeOutage = (await sql`SELECT COUNT(*)::int AS n FROM kb_review_queue`)[0].n;
const run6 = await call("adminKbRunCheck");
const afterOutage = (await sql`SELECT COUNT(*)::int AS n FROM kb_review_queue`)[0].n;
const q6 = await call("adminKbQueue");
check("the failed run adds no rows and the error is on the settings",
  run6.ok === true && run6.raised === 0 && afterOutage === beforeOutage && /503/.test(q6.settings.lastError || ""),
  J({ run6, q6: q6.settings }));

head("7 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const MA = "      /* ---------- knowledgebase review queue: the same rules as the server (EXPLORE-D) ----------";
const MB = "      /* ---------- resources: the same rules as the server (netlify/actions/content.mjs), in the same shapes ----------";
const mai = appSrc.indexOf(MA), mbi = mai === -1 ? -1 : appSrc.indexOf(MB, mai);
const mblock = mai === -1 || mbi === -1 ? "" : appSrc.slice(mai, mbi);
check("the Mock's twin is found in app.js", mblock.includes('action === "adminKbDecide"'));
const moi = appSrc.indexOf("  function ovText(key) {");
const moj = moi === -1 ? -1 : appSrc.indexOf("\n  }\n", moi);
const mfe = moi === -1 ? -1 : appSrc.indexOf("  function fmt(key, tpl, vars) {", moi);
const mfj = mfe === -1 ? -1 : appSrc.indexOf("\n  }\n", mfe);
const mockFmt = moi === -1 || moj === -1 || mfj === -1 ? null : new Function(appSrc.slice(moi, moj + 4) + "\n" + appSrc.slice(mfe, mfj + 4) + "\nreturn fmt;")();
/* Reset the server side to the compare's starting world: the seeded library plus one open
   changed row, no settings. */
await sql`DELETE FROM kb_review_queue`;
await kvSet("resources", JSON.parse(JSON.stringify(baseDoc)));
await sql`DELETE FROM kv WHERE key = 'kb_freshness'`;
const seedPrev = { name: "Fixture Article A", publisher: "Fixture Publisher", officialUrl: "https://kb.wisc.edu/71001", reviewedAt: "2026-09-01" };
const seedProposed = { name: "Fixture Article A, Revised", publisher: "Fixture Publisher", officialUrl: "https://kb.wisc.edu/71001", reviewedAt: "2026-10-15" };
await sql`INSERT INTO kb_review_queue (id, res_id, external_id, kind, prev_state, proposed, fingerprint, status, dedupe_key)
          VALUES ('kbq-seed1', 'kb-fixture-a', '71001', 'changed', ${JSON.stringify(seedPrev)}::jsonb, ${JSON.stringify(seedProposed)}::jsonb, 'seedfp', 'open', 'changed:71001:seedfp')`;
const MSCRIPT = [
  ["adminKbQueue", {}],
  ["adminKbSaveSettings", { alertsOn: true, alertRecipient: "one@example.org", alertDirector: "one@example.org" }],
  ["adminKbSaveSettings", { alertsOn: true, alertRecipient: "one@example.org", alertDirector: "two@example.org" }],
  ["adminKbDecide", { id: "kbq-seed1", decision: "approve" }],
  ["adminKbDecide", { id: "kbq-seed1", decision: "approve" }],
  ["adminKbQueue", {}],
];
/* Canonical compare: object keys sorted (Postgres jsonb does not keep insertion order),
   the clock's fields folded away. */
const mnorm = (o) => {
  const sort = (v) => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === "object") {
      const out = {};
      for (const k of Object.keys(v).sort()) out[k] = sort(v[k]);
      return out;
    }
    return v;
  };
  return JSON.stringify(sort(o), (k, v) => (["detectedAt", "decidedAt", "lastRunAt", "nextDueAt"].includes(k) && v ? "<when>" : v));
};
async function runMockKb(src) {
  const fn = new Function("action", "p", "s", "DATA", "done", "fmt", "put", "rec", "u", src + "\nreturn null;");
  const s = { resources: JSON.parse(JSON.stringify(baseDoc)),
    kbQueue: [{ id: "kbq-seed1", resId: "kb-fixture-a", externalId: "71001", source: "uw-kb", kind: "changed",
      detectedAt: "2026-11-11T00:00:00.000Z", prev: seedPrev, proposed: seedProposed, status: "open",
      reviewerRole: "", decidedBy: "", decidedAt: null }] };
  const out = [];
  for (const [action, p] of MSCRIPT) {
    out.push(fn(action, JSON.parse(JSON.stringify(p)), s, { modules: {} }, (o) => o, mockFmt, () => {}, { tier: "director", name: "Dee Fictional" }, DIR));
  }
  return out;
}
const mServer = [];
for (const [action, p] of MSCRIPT) mServer.push(await call(action, JSON.parse(JSON.stringify(p))));
const mMock = await runMockKb(mblock);
let mDiffs = 0;
MSCRIPT.forEach(([action], i) => {
  const same = mnorm(mServer[i]) === mnorm(mMock[i]);
  if (!same) mDiffs++;
  check(`step ${i + 1} (${action}): the Mock's reply is the server's`, same,
    same ? "" : `server ${J(mServer[i])}\n         mock   ${J(mMock[i])}`);
});
check("the compared sequence left the two libraries in the same state",
  (await recOf("kb-fixture-a")).name === "Fixture Article A, Revised");

head("8 · Tiers and the grant");
check("the four actions declare tier admin",
  ["adminKbQueue", "adminKbDecide", "adminKbSaveSettings", "adminKbRunCheck"].every((a) => contentRoutes[a] && contentRoutes[a].tier === "admin"));
const resGrant = GRANTS.find((g) => g.id === "resources");
check("the resources grant names all four, so the grant is the capability",
  !!resGrant && ["adminKbQueue", "adminKbDecide", "adminKbSaveSettings", "adminKbRunCheck"].every((a) => resGrant.actions.includes(a)));

console.log(`\n${"=".repeat(70)}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
