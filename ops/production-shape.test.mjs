/* PRODUCTION-SHAPE RIG — Connect's stored state, rebuilt from the fixture.
 *
 * Connect's tests seed from the shipped defaults in netlify/lib/builtin-*.mjs, but
 * production's kv store does not look like the defaults: the 28 November 2026 inventory
 * (ops/fixtures/production-shape.json) counted 1,308 kv rows, with the resources catalog
 * fully rewritten, the training plan, org chart and notices moved, 23 photo slots replaced
 * and dozens of smaller stores present that the code ships empty. A rig that only ever sees
 * the defaults cannot catch the faults that shape carries — the same lesson SPILL's rig
 * learned in November 2025.
 *
 * This test rebuilds a store of production's SHAPE from the fixture: the shipped defaults
 * with a marker on every part production moved, synthetic rows where production added rows,
 * production's counts throughout. The marker is the only wording anywhere; no production
 * value is copied (the fixture itself holds none). Seeding goes through the app's own write
 * paths (kvSet, saveNotice) and the assertions read through its own read paths (kvGet,
 * kvPrefix, currentNotice), so the shape is proven the way the portal serves it.
 *
 * Run: BSI_LOCAL_DB=1 node --test ops/production-shape.test.mjs */

process.env.BSI_LOCAL_DB = "1";

import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "production-shape.json"), "utf8"));
const MARK = " — stored shape";
const clone = (v) => JSON.parse(JSON.stringify(v));

let sql, kvGet, kvSet, kvPrefix;
let BUILTIN_RESOURCES, BUILT_IN_TRAINING, ORG_SHIPPED, SHIPPED_LISTS, NOTICE_DOCS;
let saveNotice, currentNotice;

before(async () => {
  ({ sql } = await import("../netlify/lib/db.mjs"));
  ({ kvGet, kvSet, kvPrefix } = await import("../netlify/lib/store.mjs"));
  ({ BUILTIN_RESOURCES } = await import("../netlify/lib/builtin-resources.mjs"));
  ({ BUILT_IN_TRAINING } = await import("../netlify/lib/builtin-training.mjs"));
  ({ ORG_SHIPPED } = await import("../netlify/lib/builtin-org.mjs"));
  ({ SHIPPED_LISTS } = await import("../netlify/lib/builtin-lists.mjs"));
  ({ NOTICE_DOCS } = await import("../netlify/lib/builtin-notice.mjs"));
  ({ saveNotice, currentNotice } = await import("../netlify/lib/notice.mjs"));
  await sql`SELECT 1`;
});

test("the overrides store assembles the way readOverrides serves it", async () => {
  const fx = fixture.stores.overrides;
  const textKeys = [...fx.text.byState.DIFFERS, ...fx.text.byState.same, ...fx.text.byState["no-default-found"]];
  assert.equal(textKeys.length, fx.text.storedEntries, "fixture text entries are all listed");
  const text = {};
  for (const k of textKeys) text[k] = "Stored shape wording.";
  await kvSet("overrides", {
    text, links: {}, icons: {}, styles: Object.fromEntries(fx.stylesEntries.map((k) => [k, {}])),
    theme: {}, blocks: { hidden: [...fx.blocksHidden], order: [], labels: {} },
  });
  for (const slot of fixture.stores.ovimg.slots) await kvSet(`ovimg:${slot}`, { src: "about:blank#shape", w: 1600 });

  /* readOverrides() in netlify/actions/content.mjs: the overrides row plus the ovimg: rows. */
  const base = (await kvGet("overrides", null)) || {};
  const images = {};
  for (const r of await kvPrefix("ovimg:")) images[r.key.slice(6)] = r.value;
  assert.equal(Object.keys(base.text).length, fx.text.storedEntries, "stored text count matches production's shape");
  assert.deepEqual(base.blocks.hidden, fx.blocksHidden, "the blocks production hides are hidden in the rig");
  assert.equal(Object.keys(images).length, fixture.stores.ovimg.slots.length, "every photo slot production replaced is present");
});

test("the resources catalog carries production's count and every item moved", async () => {
  const fx = fixture.stores.resources;
  const shippedFields = new Set(BUILTIN_RESOURCES.items.flatMap((i) => Object.keys(i)));
  const productionOnlyFields = fx.itemFields.filter((f) => !shippedFields.has(f));
  const items = clone(BUILTIN_RESOURCES.items).map((item) => {
    const next = { ...item, name: `${item.name}${MARK}` };
    for (const f of productionOnlyFields) next[f] = "stored shape";
    return next;
  });
  for (let i = 0; i < fx.addedItems; i += 1) {
    items.push({ ...clone(BUILTIN_RESOURCES.items[0]), id: `shape-added-${i + 1}`, name: `Shape-added resource ${i + 1}` });
  }
  await kvSet("resources", { ...clone(BUILTIN_RESOURCES), items });
  const stored = await kvGet("resources", null);
  assert.equal(stored.items.length, fx.changedItems + fx.addedItems, "catalog size matches production's shape");
  assert.ok(stored.items.every((i) => String(i.name).includes("stored shape") || String(i.id).startsWith("shape-added-")),
    "every catalog item carries the stored marker — the stored catalog, not the shipped one, is what the rig holds");
  for (const field of fx.itemFields) assert.ok(stored.items.some((i) => field in i),
    `catalog field ${field} is part of the shape`);
});

test("the training plan and org chart hold production's shape", async () => {
  const plan = clone(BUILT_IN_TRAINING).map((m) => ({ ...m, title: `${m.title}${MARK}` }));
  await kvSet("training_plan", plan);
  const org = clone(ORG_SHIPPED);
  org.design = { ...(org.design || {}), note: `Stored shape${MARK}` };
  await kvSet("org_config", org);
  const gotPlan = await kvGet("training_plan", null);
  assert.equal(gotPlan.length, BUILT_IN_TRAINING.length, "module count matches");
  assert.ok(gotPlan.every((m, i) => m.title !== BUILT_IN_TRAINING[i].title), "every module differs from shipped, as production's do");
  const gotOrg = await kvGet("org_config", null);
  assert.notDeepEqual(gotOrg.design, ORG_SHIPPED.design, "the org design map differs from shipped, as production's does");
});

test("the notices carry production's shape: same version labels, different text", async () => {
  for (const [docId, fx] of Object.entries(fixture.stores.notices)) {
    if (!fx.differs) continue;
    const shipped = NOTICE_DOCS[docId];
    assert.equal(shipped.version, fx.shippedVersion, `${docId} shipped label is the fixture's`);
    const saved = await saveNotice({
      body: `# ${shipped.title || docId}\n\nStored shape wording. This text stands in for production's revision; it is not production's text.`,
      material: false, note: "production-shape rig", by: "production-shape-rig", docId,
    });
    assert.ok(saved && saved.ok !== false, `${docId} saved`);
  }
  for (const [docId, fx] of Object.entries(fixture.stores.notices)) {
    const cur = await currentNotice(docId);
    assert.ok(cur, `${docId} has a current notice`);
    assert.equal(cur.version, fx.productionVersion, `${docId} serves production's version label`);
    if (fx.differs) assert.ok(String(cur.body).includes("Stored shape wording"), `${docId} serves the stored revision, not the shipped text`);
    else assert.equal(cur.body, NOTICE_DOCS[docId].body, `${docId} is identical to shipped, as production's is`);
  }
});

test("mail settings and the switch stores round-trip at production's shape", async () => {
  const mail = {};
  for (const f of fixture.stores.mail_settings.differingFields) mail[f] = f.endsWith("On") || f === "welcomeOn" ? true : `Stored shape${MARK}`;
  await kvSet("mail_settings", mail);
  const gotMail = await kvGet("mail_settings", null);
  assert.deepEqual(Object.keys(gotMail).sort(), [...fixture.stores.mail_settings.differingFields].sort(),
    "mail_settings holds exactly the fields production moved");

  const bags = {
    goals_settings: { visible: true },
    report_alerts: { on: true },
    google_signin: { present: true },
    homeAnns: { count: 2 },
    event_settings: { watermarkSize: "shape" },
  };
  for (const [key, value] of Object.entries(bags)) await kvSet(key, value);
  for (const [key, value] of Object.entries(bags)) {
    assert.deepEqual(await kvGet(key, null), value, `${key} round-trips`);
    assert.ok(fixture.stores.switches[key]?.present, `${key} is a store production holds`);
  }
});
