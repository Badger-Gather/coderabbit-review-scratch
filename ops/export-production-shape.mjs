#!/usr/bin/env node
/* Export the SHAPE of production's stored state, for the test rigs.
 *
 *   CONNECT_SHAPE_DB_URL=<postgres url> node ops/export-production-shape.mjs [out.json]
 *
 * Connect's rigs seed from the shipped defaults in netlify/lib/builtin-*.mjs; production's
 * kv store does not look like the defaults (the 28 November 2026 inventory counted 1,308 kv
 * rows, with the resources catalog, training plan, org chart, notices and hundreds of smaller
 * stores moved away from what the code ships). This export lets a rig hold a store shaped
 * like production's — which keys exist, each value's JSON shape, item counts, and, for the
 * stores with an importable shipped default (resources, training plan, org chart), which
 * parts differ — WITHOUT carrying any of production's content: no wording, no member data,
 * no addresses. Values are compared in memory and discarded; only key names, field names,
 * counts and differ flags are written.
 *
 * The database URL comes from the environment and is never printed. Point it at an
 * authorised read of the production database (or a restored copy of it). SELECTs only.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import pg from "pg";
import { BUILTIN_RESOURCES } from "../netlify/lib/builtin-resources.mjs";
import { BUILT_IN_TRAINING } from "../netlify/lib/builtin-training.mjs";
import { ORG_SHIPPED } from "../netlify/lib/builtin-org.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = process.argv[2] || path.join(HERE, "fixtures", "production-shape.json");
const DB_URL = process.env.CONNECT_SHAPE_DB_URL;
if (!DB_URL) {
  console.error("CONNECT_SHAPE_DB_URL is not set. Point it at an authorised read of the production database.");
  process.exit(2);
}

const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function shapeOf(v) {
  if (Array.isArray(v)) {
    return { type: "array", length: v.length,
      itemFields: v[0] && typeof v[0] === "object" ? Object.keys(v[0]).sort() : [] };
  }
  if (v && typeof v === "object") return { type: "object", fields: Object.keys(v).sort() };
  return { type: typeof v };
}

const db = new pg.Client({ connectionString: DB_URL });
await db.connect();
try {
  await db.query("SET TRANSACTION READ ONLY");
  const kv = (await db.query(`SELECT key, value FROM kv ORDER BY key`)).rows;
  const stores = {};
  for (const row of kv) stores[row.key] = shapeOf(row.value);
  const get = (k) => kv.find((r) => r.key === k)?.value ?? null;

  const differs = {};
  const res = get("resources");
  if (res?.items && BUILTIN_RESOURCES?.items) {
    const shippedById = new Map(BUILTIN_RESOURCES.items.map((i) => [i.id, i]));
    let changed = 0, added = 0;
    for (const item of res.items) {
      if (!shippedById.has(item.id)) added += 1;
      else if (!eq(item, shippedById.get(item.id))) changed += 1;
    }
    differs.resources = { shippedItems: BUILTIN_RESOURCES.items.length,
      changedItems: changed, addedItems: added,
      removedItems: BUILTIN_RESOURCES.items.filter((i) => !res.items.some((p) => p.id === i.id)).length };
  }
  const plan = get("training_plan");
  if (Array.isArray(plan)) {
    const shippedById = new Map(BUILT_IN_TRAINING.map((m) => [m.id, m]));
    differs.training_plan = { modules: plan.map((m) => ({
      id: m.id, differs: shippedById.has(m.id) ? !eq(m, shippedById.get(m.id)) : true })) };
  }
  const org = get("org_config");
  if (org) {
    differs.org_config = { parts: Object.keys(ORG_SHIPPED).filter((k) => k !== "_comment")
      .map((part) => ({ part, differs: !eq(org[part], ORG_SHIPPED[part]) })) };
  }
  const notices = (await db.query(
    `SELECT doc_id, version, COUNT(*)::int AS rows FROM notice_versions GROUP BY doc_id, version ORDER BY doc_id, version`)).rows;

  const shape = {
    kind: "production-shape",
    site: "connect",
    generated: new Date().toISOString().slice(0, 10),
    source: "ops/export-production-shape.mjs against an authorised production read. "
      + "SHAPE ONLY: which kv keys exist, each value's JSON shape, counts, and differ flags "
      + "for the stores with an importable shipped default. No stored value appears in this file.",
    kvRowCount: kv.length,
    stores,
    differs,
    notices: notices.map((n) => ({ doc: n.doc_id, version: n.version, rows: n.rows })),
  };
  fs.writeFileSync(OUT, JSON.stringify(shape, null, 1) + "\n");
  console.log(`Wrote ${OUT}: ${kv.length} kv keys, ${notices.length} notice version groups.`);
} finally {
  await db.end();
}
