/* The text fixes of 24 October 2026 made the shipped text (migration 032): a published value goes only when it is, word
 * for word, an old wording listed for its key or already the new default, so the page shows the corrected default; a
 * value published since, that differs, stays (a list with a point removed too); a new database and a second run do
 * nothing; the shared draft is untouched. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";

const SQL = fs.readFileSync(new URL("../netlify/database/migrations/032_text_fixes/migration.sql", import.meta.url), "utf8");
const DROP = JSON.parse(/\$drop\$(.*)\$drop\$/s.exec(SQL)[1]);

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

test("every key the migration clears shows its shipped default afterwards, and that default is one of its listed values", async () => {
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  assert.equal(Object.keys(DROP).length, 38);
  // Keys the owner has reworded since the fixes (each named): their shipped default has moved on
  // from the wording the migration leaves behind. The helper-text cuts (22 November 2026) emptied
  // four walkthrough bodies and shortened the submitted step's line. The owner's revised wording
  // (22 November 2026) reworded the Help page's opening line.
  const REWORDED = new Set(["coord.coach.intro.body", "coord.coach.glow.body", "coord.coach.flag.body",
    "help.tut.spill.end.body", "supporter.step.submittedBody", "help.intro",
    // The Consistency set (5ac59bca, 3 December 2026) renamed the supporter's Decline to Return:
    // "Decline this assignment?" became "Return this assignment?".
    "supporter.return.confirm"]);
  for (const [k, values] of Object.entries(DROP)) {
    assert.ok(FIELD_BY_KEY[k], `${k} is a registry key`);
    assert.ok(Array.isArray(values) && values.length >= 1 && values.length <= 2, k);
    if (!REWORDED.has(k)) assert.ok(isDeepStrictEqual(values.at(-1), FIELD_BY_KEY[k].default), `${k}: the last listed value is the default`);
  }
});

async function publishSite(data) {
  const v = ((await sql(`SELECT COALESCE(MAX(version), 0)::int AS v FROM content_versions WHERE scope = 'site'`))[0].v) + 1;
  await sql(`INSERT INTO content_versions (scope, version, data, source) VALUES ('site', $1, $2, 'publish')`, [v, JSON.stringify(data)]);
  await sql(`INSERT INTO content_heads (scope, version) VALUES ('site', $1) ON CONFLICT (scope) DO UPDATE SET version = $1`, [v]);
  return v;
}
const head = async () => (await sql(`SELECT h.version, v.data, v.based_on, v.note FROM content_heads h JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'site'`))[0];
const draft = async () => (await sql(`SELECT data, meta, revision FROM content_drafts WHERE scope = 'site'`))[0];

test("a new database: the seed's empty version 1 matches nothing, so nothing is published", async () => {
  const seeded = await head();
  assert.equal(seeded.version, 1); assert.deepEqual(seeded.data, {});
  await sql(SQL);
  assert.equal((await head()).version, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM content_versions WHERE scope = 'site'`))[0].n, 1);
});

test("the migration publishes the website text without the old wordings; other edits and the draft stay; once", async () => {
  const twoValued = Object.keys(DROP).filter((k) => DROP[k].length === 2 && typeof DROP[k][0] === "string");
  const [oldKey, newKey, editedKey] = twoValued;
  const list = Object.keys(DROP).find((k) => Array.isArray(DROP[k][0]));
  // The list as JSONB keeps it, whatever order its objects' keys come in.
  const reordered = DROP[list][0].map((o) => Object.fromEntries(Object.entries(o).reverse()));
  const EDIT = "A fictional edit published after the fixes were made.";
  await sql(`INSERT INTO content_drafts (scope, data, meta, revision) VALUES ('site', '{}'::jsonb, $1, 3)`,
    [JSON.stringify({ [oldKey]: { value: "A fictional unpublished change.", by: null, byName: "", at: "2026-10-24T12:00:00.000Z" } })]);
  const before = await draft();
  const v = await publishSite({ [oldKey]: DROP[oldKey][0], [newKey]: DROP[newKey][1], [editedKey]: EDIT, [list]: reordered, "home.form.heading": "Write It Here" });
  await sql(SQL);
  const now = await head();
  assert.equal(now.version, v + 1, "a new version, so Rollback keeps the old one");
  assert.equal(now.based_on, v);
  assert.match(now.note, /032_text_fixes/);
  assert.deepEqual(now.data, { [editedKey]: EDIT, "home.form.heading": "Write It Here" });
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM content_versions WHERE scope = 'site' AND version = $1`, [v]))[0].n, 1, "the old version is kept");
  assert.deepEqual(await draft(), before, "the shared draft is untouched");

  await sql(SQL);
  assert.equal((await head()).version, v + 1, "nothing matches the second time, so nothing is published");

  // A list that only contains an old wording's points is a different list: it stays.
  const fewer = await publishSite({ [list]: DROP[list][0].slice(1) });
  await sql(SQL);
  assert.equal((await head()).version, fewer, "a list with a point removed is kept");

  // The public bundle serves what is left of the public text; the page reads the shipped
  // default for the rest. An internal key's edit is no longer in it (the split,
  // 15 November 2026): internal text reaches the portal through portal.content instead.
  const { isPublicKey } = await import("../site/shared/registry.mjs");
  const pubKey = twoValued.find((k) => isPublicKey(k));
  await publishSite({ [oldKey]: DROP[oldKey][0], [editedKey]: EDIT, [pubKey]: EDIT });
  await sql(SQL);
  const { publishedBundle, portalContent } = await import("../netlify/lib/content.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const b = await tx((d) => publishedBundle(d));
  assert.ok(!(oldKey in b.content));
  assert.equal(b.content[pubKey], EDIT);
  assert.ok(!(editedKey in b.content));
  const p = await tx((d) => portalContent(d));
  assert.equal(p.content[editedKey], EDIT);
});
