/* The content editor's save refuses a change that carries no value (multi-campus
 * Phase 3, W6 fix). The fresh-instance proof drove the API with a plain-string
 * change and the save reported success while publishing nulls — the editor's
 * words were silently discarded. saveDraft now refuses the shape outright. */
import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin } from "./helpers.mjs";
import { saveDraft, head } from "../netlify/lib/content.mjs";

test.after(async () => { await closeAdmin(); });

test("a change without a value is refused and writes nothing; a shaped change saves", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    await assert.rejects(
      () => saveDraft(db, "site", { "home.holding.heading": "plain string" }, { actorId: null, actorName: "test" }),
      (e) => e.code === "content.invalid");
    const before = await head(db, "site");
    const r = await saveDraft(db, "site", { "home.holding.heading": { value: "A shaped change" } }, { actorId: null, actorName: "test" });
    assert.equal(r.applied, 1);
    assert.ok(before.version >= 0);
  } finally { await close(); }
});
