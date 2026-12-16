/* policy_seed.mjs — LOAD THE POLICY INDEX SEED, THROUGH THE IMPORTER (POLICY-INDEX,
 * 14 November 2026).
 *
 * The design's §6 rule: the seed is a spreadsheet, loaded through the bulk path itself,
 * so the importer is exercised on real data before any admin depends on it and this
 * file's output remains as the register's first backup.
 *
 * What it does, in order:
 *   1. Takes the seed rows (ops/policy_seed_data.mjs) in browse order.
 *   2. Builds the seed workbook with the SHIPPED workbook writer — the self-contained
 *      block lifted out of repo/assets/js/app.js between its own markers, run as-is —
 *      and writes it to ops/policy-index-seed.xlsx.
 *   3. Reads that file back with the shipped reader, so what is previewed is what the
 *      file actually carries, not what the data module hoped it carried.
 *   4. Signs in to a running rig (SITE, default http://127.0.0.1:8888) as the demo
 *      super admin and runs policyBulkPreview, then policyBulkApply with the
 *      preview's hash — the same two calls the page makes.
 *   5. Reports the plan and the applied counts, and reads the register back.
 *
 * It refuses to apply when the preview reports errors or conflicts, and it is safe to
 * re-run against an EMPTY register only: a second run would plan the same rows as new
 * entries (a blank id is a new entry — the register has no delete and no dedupe, by
 * design), so it stops if the register already holds entries.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import vm from "node:vm";
import { SEED_OWN, SEED_EXTERNAL } from "./policy_seed_data.mjs";
import { SEED_BODIES } from "./policy_seed_bodies.mjs";
import { POLICY_FIELDS, POLICY_CATEGORY_NAMES, POLICY_SCOPES, POLICY_STATUSES, sortForBrowse } from "../netlify/lib/policies.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = (process.env.SITE || "http://127.0.0.1:8888").replace(/\/$/, "");

/* 0 — attach the verbatim texts (from the governing Doc) to the own entries. */
for (const e of SEED_OWN) {
  const b = SEED_BODIES[e.citation];
  if (b) { e.body = b.body; e.doc_tab = b.tab; e.doc_anchor = b.anchor; }
}

/* 1 — browse order, so index numbers land in the order a member browses. */
const ordered = sortForBrowse([...SEED_EXTERNAL, ...SEED_OWN].map((r) => ({ ...r, id: 0, index_no: "" })));
const sheetRows = ordered.map((r) => POLICY_FIELDS.map((f) => (f === "id" ? "" : String(r[f] == null ? "" : r[f]))));

/* 2 — the shipped workbook writer, lifted between its markers and run unchanged. */
const appSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf8");
const START = "/* ===== events workbook — start ===== */";
const END = "/* ===== events workbook — end ===== */";
const block = appSrc.slice(appSrc.indexOf(START), appSrc.indexOf(END));
if (!block || !block.includes("evWorkbookBuild")) { console.error("workbook block not found in app.js"); process.exit(1); }
const wb = new vm.Script(`(function () {\n${block}\nreturn { build: evWorkbookBuild, read: evWorkbookRead }; })`).runInThisContext()();

const helpRows = POLICY_FIELDS.map((f) => [f, "", "", ""]);
const bytes = wb.build(POLICY_FIELDS, sheetRows, {
  scope: POLICY_SCOPES, status: POLICY_STATUSES, category: POLICY_CATEGORY_NAMES,
}, {
  textCols: POLICY_FIELDS, dataTab: "Policies", helpTab: "How to Fill This In",
  header: POLICY_FIELDS.slice(0, 1), rows: helpRows,
});
const outPath = path.join(HERE, "policy-index-seed.xlsx");
fs.writeFileSync(outPath, Buffer.from(bytes));
console.log(`seed workbook: ${outPath} (${bytes.length} bytes, ${sheetRows.length} entries)`);

/* 3 — read it back with the shipped reader. */
const back = await wb.read(new Uint8Array(fs.readFileSync(outPath)));
const header = back[0];
const rows = back.slice(1).filter((r) => r.some((c) => String(c || "").trim()));
console.log(`read back: header ok=${JSON.stringify(header) === JSON.stringify(POLICY_FIELDS)}, rows=${rows.length}`);
if (JSON.stringify(header) !== JSON.stringify(POLICY_FIELDS)) { console.error("header mismatch — not applying"); process.exit(1); }

/* 4 — the rig, through the same two calls the page makes. */
let cookie = "";
async function call(action, payload) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  return res.json();
}
const login = await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
if (!login.ok) { console.error("rig sign-in failed:", JSON.stringify(login).slice(0, 200)); process.exit(1); }

await call("acceptNotice", {});   /* the demo super must agree to the site notice before any other action answers */
const before = await call("policyAdminList", {});
if (!before.ok) { console.error("policyAdminList failed:", JSON.stringify(before).slice(0, 200)); process.exit(1); }
if (before.entries.length) { console.error(`register already holds ${before.entries.length} entries — refusing to seed twice`); process.exit(1); }

const preview = await call("policyBulkPreview", { header, rows, downloadedAt: "" });
if (!preview.ok) { console.error("preview failed:", JSON.stringify(preview).slice(0, 300)); process.exit(1); }
const plan = preview.plan;
console.log(`preview: ${plan.creates.length} new · ${plan.updates.length} changed · ${plan.unchanged} unchanged · ${plan.errors.length} errors · ${plan.conflicts.length} conflicts`);
if (plan.errors.length) { console.error(JSON.stringify(plan.errors, null, 1).slice(0, 2000)); process.exit(1); }
if (plan.conflicts.length) { console.error("conflicts present — not applying"); process.exit(1); }

const applied = await call("policyBulkApply", { plan });
if (!applied.ok) { console.error("apply failed:", JSON.stringify(applied).slice(0, 300)); process.exit(1); }
console.log(`applied: ${applied.applied.created} created · ${applied.applied.updated} updated`);

const after = await call("policyAdminList", {});
const byScope = {}, byStatus = {};
for (const e of after.entries) { byScope[e.scope] = (byScope[e.scope] || 0) + 1; byStatus[e.status] = (byStatus[e.status] || 0) + 1; }
console.log(`register now holds ${after.entries.length} entries — by scope ${JSON.stringify(byScope)}, by status ${JSON.stringify(byStatus)}`);
const search = await call("policyList", { q: "food" });
console.log(`search "food" returns: ${search.entries.map((e) => e.citation).join(", ")}`);
