/* The practice emails in the editor: the practice-approved email links to the portal, where a trainee's remaining
 * steps are listed, and the practice SPILL email's preview shows the scenario being written beside it. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

test("the practice-approved email has a button to the portal, where what's left is listed", async () => {
  const r = await api("editor.previewEmail", { templateKey: "practice_approved" }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.email.html.includes('href="http://localhost:8888/portal/"'), "the button opens the portal");
  assert.match(r.email.text, /View your remaining steps/);
});

test("the practice SPILL email's preview shows the scenario typed in the editor, and only that template takes one", async () => {
  const ck = await sessionFor("casey.kim@example.org");
  const scenario = { intro: "A fictional introduction typed in the editor.", body: "A fictional scenario typed beside the email." };
  const r = await api("editor.previewEmail", { templateKey: "practice_assignment", scenario }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.email.text.includes(scenario.intro) && r.email.text.includes(scenario.body));
  const other = await api("editor.previewEmail", { templateKey: "practice_approved", scenario }, { cookie: ck });
  assert.equal(other.email.text.includes(scenario.body), false);
});
