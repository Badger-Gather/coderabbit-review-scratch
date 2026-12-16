/* SEC1 scratch — does anything SHIPPED already carry `<` or `>` in a field the save rule is
   about to refuse? A refusal that the real library trips over would stop every import.
   Usage: node docs/audit/2026-08-28/sec1/census.mjs [root] */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] || ".");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

const hits = [];
const look = (what, where, v) => {
  if (typeof v === "string" && /[<>]/.test(v)) hits.push(`${what}  ${where}  ${JSON.stringify(v).slice(0, 120)}`);
};

const res = read("repo/modules/resources.json");
console.log(`resources.json — ${(res.items || []).length} records`);
for (const it of res.items || []) {
  for (const f of ["name", "what", "actLabel", "aka", "best", "where", "hours"]) look("resource", `${it.id}.${f}`, it[f]);
}
for (const n of res.needs || []) look("need", n.id, n.label || n.name);
for (const c of res.criteria || []) look("criterion", c.id, c.label || c.name);

const reg = read("repo/modules/link-registry.json");
console.log(`link-registry.json — ${(reg.entries || []).length} entries`);
for (const e of reg.entries || []) for (const f of ["label", "note", "team"]) look("link", `${e.id}.${f}`, e[f]);

const registry = read("repo/modules/registry.json");
console.log(`registry.json — ${(registry.modules || []).length} modules, ${(registry.areas || []).length} areas`);
for (const m of registry.modules || []) for (const f of ["title", "desc", "nav", "navLabel"]) look("module", `${m.id}.${f}`, m[f]);
for (const a of registry.areas || []) for (const f of ["title", "blurb", "navLabel"]) look("area", `${a.id}.${f}`, a[f]);

console.log(`\nfields carrying < or > : ${hits.length}`);
for (const h of hits) console.log("  " + h);
