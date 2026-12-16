/* Doc-master policy sync proof (POLICY-SYNC-DOC-MASTER, 15 November 2026),
 * against the rig.
 *
 * Nicholas ruled on 15 November 2026 (11:45 CST) that the governing Google Doc
 * is the master: the sync runs Doc → Connect only, and nothing in Connect or
 * its Apps Script may write into the Doc ever again. This proof covers the
 * Connect half of that ruling, on Board Policy XVII:
 *   1. a Doc-side change lands in Connect, with a policy_revisions row and an
 *      edits row in the Google Doc's name, and the same arrival repeated is a
 *      no-op;
 *   2. a Connect-side attempt to change a mapped entry's text is refused at
 *      BOTH doors — the single-record save and the bulk spreadsheet apply
 *      (refused whole: nothing in the file is applied) — while a metadata-only
 *      save on the same entry still goes through;
 *   3. an own entry with no Doc section yet keeps its text editable here;
 *   4. the retired Connect → Doc actions (policySyncRun, policySyncResolve)
 *      no longer exist — the router answers them "Unknown action.";
 *   5. no code path posts policy text to the Apps Script for writing: a
 *      grep-level assertion over the policy actions, the shared policy lib
 *      and the client — the write path's names (the queue table, the payload
 *      builder, the two retired actions) appear nowhere in them.
 *
 * Run after ops/policy_seed.mjs, against the same rig:
 *   SITE=http://127.0.0.1:8917 node ops/policy_sync_docmaster_proof.mjs
 */
import fs from "node:fs";
import url from "node:url";
import path from "node:path";

const SITE = (process.env.SITE || "http://127.0.0.1:8888").replace(/\/$/, "");
const KEY = "proof-key";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));

let cookie = "";
async function call(action, body = {}, withSession = true) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(withSession && cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const sc = res.headers.get("set-cookie");
  if (sc && withSession) cookie = sc.split(";")[0];
  return res.json();
}
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  ", name); }
  else { fail++; console.log("  FAIL", name, extra); }
}

await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
await call("acceptNotice", {});

/* The settings save now carries the key alone (the Index tools form sends
   nothing else) — it must still save. */
const ss = await call("policySyncSettings", { key: KEY });
check("sync settings save with the key alone", ss.ok && ss.hasKey === true, JSON.stringify(ss).slice(0, 120));

const admin = await call("policyAdminList", {});
const xvii = admin.entries.find((e) => e.citation === "Board Policy XVII");
check("Board Policy XVII is in the register", !!xvii);
check("the admin list carries no queue or conflict counts",
  admin.syncPending === undefined && admin.syncConflicts === undefined, JSON.stringify(Object.keys(admin)));
const got = await call("policyGet", { id: xvii.id });
const tab = got.entry.doc_tab, anchor = got.entry.doc_anchor;
check("XVII maps to a Doc section", !!tab, `tab=${tab}`);
const textItems = async () => (await call("policyHistory", { id: xvii.id })).items.filter((i) => i.kind === "text");

/* ---------- 1 · a Doc-side change lands in Connect ---------- */
const docText1 = got.entry.body + "\nA sentence added in the Google Doc.";
const fromDoc = await call("policySyncFromDoc", { key: KEY, tab, anchor, text: docText1 }, false);
check("Doc arrival applies", fromDoc.ok && fromDoc.applied === true, JSON.stringify(fromDoc).slice(0, 160));
const after1 = await call("policyGet", { id: xvii.id });
check("Connect now carries the Doc's text", after1.entry.body === docText1);
const hist1 = await call("policyHistory", { id: xvii.id });
check("a revision records it, in the Google Doc's name",
  hist1.items.some((i) => i.kind === "text" && i.who === "Google Doc" && i.after.includes("added in the Google Doc")),
  JSON.stringify(hist1.items).slice(0, 200));
check("the edits log carries a row in the Google Doc's name",
  hist1.items.some((i) => i.kind === "change" && i.who === "Google Doc"),
  JSON.stringify(hist1.items).slice(0, 200));
const admin1 = await call("policyAdminList", {});
check("the entry reads synced", admin1.entries.find((e) => e.id === xvii.id).sync_state === "synced");
const revsBefore = (await textItems()).length;
const again = await call("policySyncFromDoc", { key: KEY, tab, anchor, text: docText1 }, false);
check("the same arrival again is a no-op", again.ok && again.noop === true && again.applied === false, JSON.stringify(again).slice(0, 160));
check("the no-op left no new revision", (await textItems()).length === revsBefore);

/* ---------- 2 · Connect cannot change a mapped entry's text ---------- */
const refused = await call("policySave", { entry: { ...after1.entry, body: after1.entry.body + "\nA sentence added in Connect." } });
check("a body change on a mapped entry is refused", refused.ok === false && /Google Doc/.test(refused.error || ""), JSON.stringify(refused).slice(0, 160));
const after2 = await call("policyGet", { id: xvii.id });
check("the refused save changed nothing", after2.entry.body === docText1);
const meta = await call("policySave", { entry: { ...after1.entry, owner: "Proof Owner" } });
check("a metadata-only save on the same entry goes through", meta.ok === true && meta.entry.owner === "Proof Owner", JSON.stringify(meta).slice(0, 160));

/* ---------- 3 · an unmapped own entry's text is still editable here ---------- */
const created = await call("policySave", { entry: {
  title: "Proof Policy", citation: "Board Policy Proof", scope: "own", authority: "Badger Supports",
  category: got.entry.category, owner: "Proof Owner", approver: "", status: "Draft",
  summary: "A proof entry with no Doc section.", body: "First text, written in Connect.",
  keywords: "", source_url: "https://example.org/proof", source_location: "", doc_tab: "", doc_anchor: "",
  version: "", approved_date: "", effective_date: "", last_reviewed: "", next_review: "",
  review_cycle: "", supersedes: "", superseded_by: "", applies_to: "", notes: "",
} });
check("an unmapped own entry can be created with text", created.ok === true && !!created.entry, JSON.stringify(created).slice(0, 160));
const editedNew = await call("policySave", { entry: { ...created.entry, body: "Second text, still written in Connect." } });
check("its text can be edited in Connect", editedNew.ok === true && editedNew.entry.body.includes("Second text"), JSON.stringify(editedNew).slice(0, 160));

/* ---------- 4 · the bulk apply refuses a mapped body change, whole ---------- */
const exp = await call("policyExport", {});
const H = exp.cols, ix = (n) => H.indexOf(n);
const rows = exp.rows.map((r) => r.slice());
const xRow = rows.find((r) => String(r[ix("id")]) === String(xvii.id));
xRow[ix("body")] = xRow[ix("body")] + "\nA sentence added by spreadsheet.";
const other = rows.find((r) => String(r[ix("id")]) !== String(xvii.id) && String(r[ix("id")]) !== String(created.entry.id));
const otherBefore = other[ix("owner")];
other[ix("owner")] = "Spreadsheet Owner";
const preview = await call("policyBulkPreview", { header: H, rows, downloadedAt: exp.downloadedAt });
check("the preview plans both changes", preview.ok && preview.plan.updates.length >= 2, JSON.stringify(preview.plan && preview.plan.updates && preview.plan.updates.length));
const applied = await call("policyBulkApply", { plan: preview.plan });
check("the apply is refused for the mapped text change", applied.ok === false && /Google Doc/.test(applied.error || ""), JSON.stringify(applied).slice(0, 200));
const xAfter = await call("policyGet", { id: xvii.id });
check("XVII's text is unchanged after the refused apply", xAfter.entry.body === docText1);
const oAfter = await call("policyGet", { id: Number(other[ix("id")]) });
check("the file's other change was not applied either", oAfter.entry.owner === otherBefore,
  `owner=${oAfter.entry.owner} expected=${otherBefore}`);

/* ---------- 5 · the retired actions are gone ---------- */
const run = await call("policySyncRun", {});
check("policySyncRun no longer exists", run.ok === false && run.error === "Unknown action.", JSON.stringify(run).slice(0, 120));
const resolve = await call("policySyncResolve", { id: xvii.id, take: "doc" });
check("policySyncResolve no longer exists", resolve.ok === false && resolve.error === "Unknown action.", JSON.stringify(resolve).slice(0, 120));

/* ---------- 6 · the key still guards the machine door ---------- */
const wrong = await call("policySyncFromDoc", { key: "not-the-key", tab, anchor, text: "intruder text" }, false);
check("a wrong key is refused", wrong.ok === false);
const maps = await call("policySyncMappings", { key: KEY }, false);
check("the mappings answer with the key", maps.ok && maps.mappings.some((m) => m.tab === tab && m.anchor === anchor),
  JSON.stringify(maps).slice(0, 160));
const mapsWrong = await call("policySyncMappings", { key: "not-the-key" }, false);
check("the mappings refuse a wrong key", mapsWrong.ok === false);
const afterAll = await call("policyGet", { id: xvii.id });
check("the refused arrival changed nothing", afterAll.entry.body === docText1);

/* ---------- 7 · no write path remains (grep-level, over the sources) ---------- */
const read = (rel) => fs.readFileSync(path.join(HERE, "..", rel), "utf8");
const actions = read("netlify/actions/policies.mjs");
const lib = read("netlify/lib/policies.mjs");
const app = read("repo/assets/js/app.js");
check("the policy actions name no sync queue", !actions.includes("policy_sync_queue"));
check("the policy actions build no Doc payload", !actions.includes("syncPayloadFor") && !lib.includes("syncPayloadFor"));
check("the policy actions define neither retired action",
  !actions.includes("policySyncRun") && !actions.includes("policySyncResolve"));
check("the policy actions post nothing anywhere", !actions.includes("fetch("));
check("the client calls neither retired action",
  !app.includes("policySyncRun") && !app.includes("policySyncResolve"));
check("the client keeps no conflict machinery",
  !app.includes("policySyncConflicts") && !app.includes("pol-resolve") && !app.includes("pol-conflict"));
check("the two inbound actions remain", actions.includes("policySyncFromDoc") && actions.includes("policySyncMappings"));

console.log(`\nDOC-MASTER PROOF: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
