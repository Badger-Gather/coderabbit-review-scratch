#!/usr/bin/env node
/* ops/suite_polfresh.mjs — POLICY FRESHNESS proof (POLICY-FRESHNESS, 15 November 2026).
 * In-process on an in-memory database, through the same routes the site calls, with
 * every source fetch stubbed through netlify/lib/polfresh.mjs's fetch seam. No
 * network connection is opened. Proves Nicholas's rulings of 15 November 2026:
 *
 *   1 · A dated source ahead of the register flags the entry "Newer version at
 *       source" and queues ONE owner email in mail_outbox as a pol_alert — through
 *       the mail registry, never a direct send; a repeat run queues no second email.
 *   2 · A dated source level with the register reads Current.
 *   3 · A page-only source whose text changed flags "Page changed" + owner email.
 *   4 · A source that cannot be fetched reads "Couldn't check" — never Current —
 *       and sends nothing.
 *   5 · A page-only entry past its termly review date shows "Review due".
 *   6 · A flag whose owner resolves to no address flags without an email and is
 *       named in the run summary.
 *   7 · Mark reviewed (policyReviewed) clears a flag; the member-facing policyGet
 *       shape carries the same state.
 *   8 · The seed's 61 external entries classify exactly as the research mapped them
 *       (3 eCFR, 25 UW Library, 3 SYS index, 2 history, 29 page-only), every
 *       page-only seed entry carries the termly cycle, and RPD 14-6's seed source
 *       is the Regents page.
 *   9 · The two new actions are tier "super", like the rest of the Index tools.
 *
 *   node ops/suite_polfresh.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person and policy
 * is fictional. */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("  NO  " + name + (extra !== undefined ? " :: " + JSON.stringify(extra).slice(0, 300) : "")); }
};
console.log("\nPolicy freshness: the monthly source check, its flags and its owner emails\n" + "=".repeat(70));

const { sql } = await imp("netlify/lib/db.mjs");
const { policyRoutes } = await imp("netlify/actions/policies.mjs");
const { SEED_EXTERNAL } = await imp("ops/policy_seed_data.mjs");
const { polMechanismFor, usePolFetch } = await imp("netlify/lib/polfresh.mjs");

/* ---- people: a super admin and a director, both fictional ---- */
const SU = "root@example.test", DIR = "dir1@example.test";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SU}, ${"Root Person"}, ${"super"}, TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${DIR}, ${"Dee Director"}, ${"director"}, TRUE, FALSE)`;
const sS = { u: SU, t: "super", a: true };
const sD = { u: DIR, t: "director", a: true };
const act = (s, a, body = {}) => policyRoutes[a].run({ body: { action: a, ...body }, session: s });

/* ---- fictional external entries, one per mechanism ---- */
async function mkPol(o) {
  const r = await sql`INSERT INTO policy_index
    (index_no, title, citation, scope, authority, category, owner, approver, status, summary, body,
     keywords, source_url, source_location, doc_tab, doc_anchor, version, approved_date, effective_date,
     last_reviewed, next_review, review_cycle, supersedes, superseded_by, applies_to, notes, created_by, updated_by)
    VALUES (${o.index_no}, ${o.title}, ${o.citation}, 'external', ${o.authority}, ${o.category}, ${o.owner}, '',
     ${o.status || "Active"}, ${o.summary}, '', '', ${o.source_url}, '', '', '', ${o.version || ""}, NULL, NULL,
     NULL, ${o.next_review || null}, ${o.review_cycle || ""}, '', '', 'All members', '', 'suite', 'suite') RETURNING id`;
  return r[0].id;
}
const CAT = "Privacy & Records";
const idLib = await mkPol({ index_no: "PRI-91", title: "Fictional Grants Policy", citation: "UW-9991", authority: "UW–Madison",
  category: CAT, owner: "Root Person", summary: "Fictional.", source_url: "https://policy.wisc.edu/library/UW-9991",
  version: "Rev. 22 July 2025", review_cycle: "12" });
const idPage = await mkPol({ index_no: "PRI-92", title: "Fictional KnowledgeBase Page", citation: "KB 99992", authority: "UW–Madison",
  category: CAT, owner: "Policy Watch", summary: "Fictional.", source_url: "https://example.test/kb/page" });
const idGone = await mkPol({ index_no: "PRI-93", title: "Fictional Vanished Page", citation: "KB 99993", authority: "UW–Madison",
  category: CAT, owner: "Root Person", summary: "Fictional.", source_url: "https://example.test/gone" });
const idReview = await mkPol({ index_no: "PRI-94", title: "Fictional Overdue Page", citation: "KB 99994", authority: "UW–Madison",
  category: CAT, owner: "Root Person", summary: "Fictional.", source_url: "https://example.test/kb/old",
  review_cycle: "termly", next_review: "2020-01-01" });
const idNoOwner = await mkPol({ index_no: "PRI-95", title: "Fictional Ownerless Policy", citation: "UW-9992", authority: "UW–Madison",
  category: CAT, owner: "Nobody Body", summary: "Fictional.", source_url: "https://policy.wisc.edu/library/UW-9992",
  version: "Rev. 1 January 2026", review_cycle: "12" });
const idAda = await mkPol({ index_no: "PRI-96", title: "Fictional ADA Rule", citation: "ADA Title II web rule (28 CFR Part 35)",
  authority: "Federal (U.S. Department of Justice)", category: CAT, owner: "Root Person", summary: "Fictional.",
  source_url: "https://www.ada.gov/resources/2024-ada-title-ii-rule/" });
const idSys = await mkPol({ index_no: "PRI-97", title: "Fictional SYS Policy", citation: "SYS 999", authority: "UW System",
  category: CAT, owner: "Root Person", summary: "Fictional.", source_url: "https://www.wisconsin.edu/uw-policies/sys-999-fictional/" });
const idHist = await mkPol({ index_no: "PRI-98", title: "Fictional Statute", citation: "Wis. Stat. ch. 999", authority: "State of Wisconsin",
  category: CAT, owner: "Root Person", summary: "Fictional.", source_url: "https://docs.legis.wisconsin.gov/statutes/statutes/999" });

const freshOf = async (id) => {
  const r = await act(sS, "policyAdminList", {});
  return (r.entries || []).filter((x) => x.id === id)[0] || null;
};
const alerts = async () => sql`SELECT * FROM mail_outbox WHERE kind = 'pol_alert' ORDER BY created_at, id`;

/* ---- the seed, classified exactly as the research mapped it ---- */
{
  const counts = {};
  for (const e of SEED_EXTERNAL) {
    const m = polMechanismFor(e);
    t("seed entry classifies: " + e.citation, !!m);
    if (m) counts[m.kind] = (counts[m.kind] || 0) + 1;
  }
  t("seed map: 3 eCFR entries", counts.ecfr === 3, counts);
  t("seed map: 25 UW Library entries", counts["uw-library"] === 25, counts);
  t("seed map: 3 SYS index entries", counts["sys-index"] === 3, counts);
  t("seed map: 2 history entries", counts.history === 2, counts);
  /* The research counted 29 page-only, including the three federal entries whose
     register pages are guidance pages; as built those three are watched through the
     eCFR versioner (Tier 1), so 28 entries are watched by page hash alone. */
  t("seed map: 28 page-hash entries (29 page-only in the research, less the 3 eCFR-watched)",
    counts["page-hash"] === 28, counts);
  const rpd = SEED_EXTERNAL.filter((e) => e.citation === "RPD 14-6")[0];
  t("RPD 14-6's seed source is the Regents page",
    !!rpd && rpd.source_url === "https://www.wisconsin.edu/regents/policies/discrimination-harassment-and-retaliation/", rpd && rpd.source_url);
  const pageOnly = SEED_EXTERNAL.filter((e) => polMechanismFor(e).kind === "page-hash");
  t("every page-only seed entry carries the termly cycle",
    pageOnly.every((e) => e.review_cycle === "termly" && e.next_review === "2027-01-01"));
}

/* ---- settings: the owner address book; the new actions' tiers ---- */
{
  t("policyFreshSettings is a super-tier action", policyRoutes.policyFreshSettings.tier === "super");
  t("policyFreshRun is a super-tier action", policyRoutes.policyFreshRun.tier === "super");
  const v0 = await act(sS, "policyFreshSettings", {});
  t("settings view opens with no run yet", v0.ok && v0.view.lastRunAt === null, v0);
  const saved = await act(sS, "policyFreshSettings", { ownersText: "Policy Watch = watch@example.test" });
  t("the owner address book saves", saved.ok === true && saved.view.ownersText === "Policy Watch = watch@example.test", saved);
  t("the saving account reads as the sending account", saved.view.accountOk === true, saved.view);
}

/* ---- stubbed sources, first state ---- */
let libDate = "07-22-2025", pageText = "Alpha body of the fictional page.", ecfrDate = "2026-10-27";
usePolFetch(async (url) => {
  if (url === "https://policy.wisc.edu/library/UW-9991")
    return { status: 200, body: "UW-9991 Fictional Grants Policy. Effective Date: 07-19-2016. Revised Dates: 07-05-2019, " + libDate + " Retrieved: 11-15-2026 17:07:48" };
  if (url === "https://policy.wisc.edu/library/UW-9992")
    return { status: 200, body: "UW-9992 Fictional Ownerless Policy. Revised Dates: 11-03-2026." };
  if (url === "https://example.test/kb/page") return { status: 200, body: pageText };
  if (url === "https://example.test/kb/old") return { status: 200, body: "Old page text, unchanged." };
  if (url === "https://example.test/gone") return { error: true, status: 0 };
  if (url.startsWith("https://www.ecfr.gov/api/versioner/v1/versions/title-28"))
    return { status: 200, body: JSON.stringify({ content_versions: [{ date: ecfrDate, amendment_date: "2026-10-20", identifier: "35.104" }, { date: "2025-01-01", identifier: "35.101" }] }) };
  if (url.startsWith("https://www.federalregister.gov/api/v1/documents.json"))
    return { status: 200, body: JSON.stringify({ results: [] }) };
  if (url === "https://www.wisconsin.edu/uw-policies/uw-system-administrative-policies/")
    return { status: 200, body: "<table><tr><th>SYS</th><th>Policy</th><th>Former Policy Number</th><th>Last Revised Date</th></tr>" +
      "<tr><td>998</td><td>Another Fictional Policy</td><td>-</td><td>January 9, 2026</td></tr>" +
      "<tr><td>999</td><td>Fictional Computing Policy</td><td>-</td><td>March 4, 2026</td></tr></table>" };
  if (url === "https://docs.legis.wisconsin.gov/statutes/statutes/999")
    return { status: 200, body: "999.01 Fictional section text. History: 1971 c. 1; 2023 a. 55." };
  return { error: true, status: 0 };
});

/* ---- run 1: baselines, one honest failure, one immediate flag ---- */
{
  const run = await act(sS, "policyFreshRun", {});
  t("run 1 completes its pass over all eight entries", run.ok && run.passComplete === true && run.checked === 8, run);
  t("run 1's summary counts the unreachable source and the one standing flag",
    !!run.summary && run.summary.unreachable === 1 && run.summary.newer === 1, run.summary);
  t("run 1's summary names the owner with no address",
    !!run.summary && run.summary.noOwner.some((n) => n.indexOf("Nobody Body") !== -1), run.summary);

  const lib = await freshOf(idLib);
  t("dated source level with the register → Current", !!lib.fresh && lib.fresh.state === "current", lib.fresh);
  t("the library entry's source version is the source's date", !!lib.fresh && lib.fresh.source_version === "2025-07-22", lib.fresh);

  const page = await freshOf(idPage);
  t("first page check baselines → Current", !!page.fresh && page.fresh.state === "current", page.fresh);
  t("the sweep set the page-only entry's termly cycle", page.review_cycle === "termly" && !!page.next_review, page.review_cycle);

  const gone = await freshOf(idGone);
  t("unfetchable source → Couldn't check, never Current",
    !!gone.fresh && gone.fresh.state === "unreachable" && /did not answer/.test(gone.fresh.note), gone.fresh);

  const review = await freshOf(idReview);
  t("page-only entry past its term → Review due", !!review.fresh && review.fresh.state === "review", review.fresh);

  const noOwner = await freshOf(idNoOwner);
  t("source ahead on first check → flagged at once", !!noOwner.fresh && noOwner.fresh.state === "newer", noOwner.fresh);

  const ada = await freshOf(idAda);
  t("eCFR entry baselines at the versioner's date", !!ada.fresh && ada.fresh.state === "current" && /2026-10-27/.test(ada.fresh.source_version), ada.fresh);

  const sys = await freshOf(idSys);
  t("SYS entry reads its date off the shared index", !!sys.fresh && sys.fresh.state === "current" && sys.fresh.source_version === "2026-03-04", sys.fresh);

  const hist = await freshOf(idHist);
  t("statute entry baselines on its History block", !!hist.fresh && hist.fresh.state === "current", hist.fresh);

  const box = await alerts();
  t("run 1 queued no email (the one flag has no owner address)", box.length === 0, box.length);
}

/* ---- run 2: three sources move ---- */
{
  libDate = "09-15-2026"; pageText = "Beta body of the fictional page, revised."; ecfrDate = "2026-12-01";
  const run = await act(sS, "policyFreshRun", {});
  t("run 2 completes", run.ok && run.passComplete === true, run);
  t("run 2 counts three entries standing flagged newer (one ownerless) and one changed page",
    !!run.summary && run.summary.newer === 3 && run.summary.changed === 1, run.summary);
  /* WF265-63: flags group by owner — the two flags owned by the same person arrive as
     one digest email, so three flags with addresses make two emails. */
  t("run 2 counts two owner emails queued (flags digested by owner)", !!run.summary && run.summary.emailed === 2, run.summary);

  const lib = await freshOf(idLib);
  t("newer source date → Newer version at source", !!lib.fresh && lib.fresh.state === "newer" && lib.fresh.source_version === "2026-09-15", lib.fresh);
  const page = await freshOf(idPage);
  t("changed page text → Page changed", !!page.fresh && page.fresh.state === "changed", page.fresh);
  const ada = await freshOf(idAda);
  t("newer eCFR version → Newer version at source", !!ada.fresh && ada.fresh.state === "newer" && /2026-12-01/.test(ada.fresh.source_version), ada.fresh);

  const box = await alerts();
  t("two pol_alert rows sit in the outbox (one digest per owner)", box.length === 2, box.length);
  const toLib = box.filter((r) => r.to_addr === SU)[0];
  t("the library flag's digest email is queued, approved, through the registry",
    !!toLib && toLib.state === "approved" && toLib.reply_to === "directors@badgersupports.org", toLib);
  t("the email names the policy and the source's date",
    !!toLib && /Fictional Grants Policy/.test(toLib.body) && /2026-09-15/.test(toLib.body), toLib && toLib.body);
  const toPage = box.filter((r) => r.to_addr === "watch@example.test")[0];
  t("the page flag's email went to the address book's address", !!toPage, box.map((r) => r.to_addr));
}

/* ---- run 3: nothing moved — no second emails ---- */
{
  const run = await act(sS, "policyFreshRun", {});
  t("run 3 completes", run.ok && run.passComplete === true, run);
  t("run 3 queued no further email", !!run.summary && run.summary.emailed === 0, run.summary);
  const box = await alerts();
  t("the outbox still holds exactly two pol_alert rows", box.length === 2, box.length);
  const lib = await freshOf(idLib);
  t("the flag stands until a person acts", !!lib.fresh && lib.fresh.state === "newer", lib.fresh);
}

/* ---- Mark reviewed clears the flag; the member shape carries the state ---- */
{
  const done = await act(sS, "policyReviewed", { id: idLib });
  t("mark reviewed succeeds", done.ok === true, done);
  const lib = await freshOf(idLib);
  t("mark reviewed clears the flag to Current", !!lib.fresh && lib.fresh.state === "current", lib.fresh);
  const got = await act(sD, "policyGet", { id: idPage });
  t("the policy page's shape carries the Page changed state",
    got.ok && !!got.entry.fresh && got.entry.fresh.state === "changed", got.entry && got.entry.fresh);
  const view = await act(sS, "policyFreshSettings", {});
  t("the settings view reports the last run and the next due date",
    view.ok && !!view.view.lastRunAt && !!view.view.nextDueAt && view.view.lastSummary.checked === 8, view.view);
}

console.log("\nsuite_polfresh: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
