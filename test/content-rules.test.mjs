/* What happens when an editor removes text: required text (labels, buttons, messages, sentences that
 * carry a value, approved service copy) can't be published empty; placeholders are optional in any
 * text (17 November 2026), so a rewrite may drop every one of them; optional
 * text can be emptied and then disappears; a page never shows a blank required text whatever the store
 * holds; server reasons are editable through their own keys. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";

const EDITOR = "casey.kim@example.org";
let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

test("every text is required or optional by its role, and every original wording passes its own rules", async () => {
  const { FIELDS, FIELD_BY_KEY, validateField } = await import("../site/shared/registry.mjs");
  assert.equal(FIELD_BY_KEY["home.form.submit"].required, true, "a button");
  assert.equal(FIELD_BY_KEY["errors.server.error"].required, true, "an error message");
  assert.equal(FIELD_BY_KEY["home.crisis.body"].required, true, "approved crisis guidance");
  assert.equal(FIELD_BY_KEY["home.form.closed"].required, true, "says the form is closed");
  assert.equal(FIELD_BY_KEY["home.form.email.help"].required, false, "a help line");
  assert.equal(FIELD_BY_KEY["panel.involved.body"].required, false, "an ordinary paragraph");
  assert.deepEqual(FIELD_BY_KEY["supporter.decision.before"].keepVars, [], "no placeholder has to stay in a text (17 November 2026)");
  assert.deepEqual(FIELDS.flatMap((f) => validateField(f, f.default)), []);
});

test("validation: required text can't be empty; any text may drop its placeholders; optional text can be emptied", async () => {
  const { FIELD_BY_KEY, validateField } = await import("../site/shared/registry.mjs");
  const codes = (k, v) => validateField(FIELD_BY_KEY[k], v).map((p) => p.code);
  assert.deepEqual(codes("home.form.submit", "   "), ["content.required"]);
  assert.deepEqual(codes("supporter.decision.before", "Please decide soon."), [], "a sentence may drop both of its placeholders");
  assert.deepEqual(codes("supporter.decision.before", "Decide by {{decision_due}}; you’ll have {{response_hours}} hours."), []);
  assert.deepEqual(codes("home.form.email.help", ""), []);
});

test("a page shows the original wording for an empty required text, and nothing for an emptied optional one", async () => {
  const { resolveContent, FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  const c = resolveContent({ "home.form.submit": "", "home.form.email.help": "", "home.title": "  " });
  assert.equal(c["home.form.submit"], FIELD_BY_KEY["home.form.submit"].default);
  assert.equal(c["home.title"], FIELD_BY_KEY["home.title"].default);
  assert.equal(c["home.form.email.help"], "");
});

test("a publishing Save refuses an empty required text and accepts an emptied optional one", async () => {
  const ck = await sessionFor(EDITOR);
  // Since 17 November 2026 there is no Publish step (the owner's ruling: Save publishes), and since
  // 21 November 2026 there are no drafts (changes go right to live), so the refusal and the
  // acceptance are both read off a permitted Save of the key itself.
  const refused = await api("editor.save", { scope: "site", changes: { "home.form.submit": { value: "" } } }, { cookie: ck });
  assert.equal(refused.ok, false);
  assert.ok(refused.problems.some((p) => p.key === "home.form.submit" && p.code === "content.required"), JSON.stringify(refused));
  const ok = await api("editor.save", { scope: "site", changes: { "home.form.email.help": { value: "" } } }, { cookie: ck });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.published, true, JSON.stringify(ok));
  const { handle } = await import("../netlify/lib/router.mjs");
  const bundle = await (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
  assert.equal(bundle.content["home.form.email.help"], "", "the emptied help line is published empty, so the page leaves it out");
});

test("a published website text loses the spaces at either end, in a list's items too", async () => {
  const ck = await sessionFor(EDITOR);
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  const LIST = "panel.confidential.points";
  const padded = FIELD_BY_KEY[LIST].default.map((o) => ({ ...o, title: ` ${o.title}  ` }));
  const r = await api("editor.save", { scope: "site", changes: { "home.form.heading": { value: "  Write It Here " }, [LIST]: { value: padded } } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.published, true, JSON.stringify(r));
  const st = await api("editor.state", { scope: "site" }, { cookie: ck });
  assert.equal(st.published.data["home.form.heading"], "Write It Here");
  assert.deepEqual(st.published.data[LIST], FIELD_BY_KEY[LIST].default);
});

test("a published text whose key a release retired blocks neither a publishing Save nor rolling back, and is dropped", async () => {
  const ck = await sessionFor(EDITOR);
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  const RETIRED = "panel.privacy.body";   // the Privacy page's single text until 9 October 2026
  assert.equal(FIELD_BY_KEY[RETIRED], undefined);
  // A version published before the release, holding an override of the retired key.
  const st0 = await api("editor.state", { scope: "site" }, { cookie: ck });
  const old = st0.published.version + 1;
  await sql(`INSERT INTO content_versions (scope, version, data, source, based_on, note) VALUES ('site', $1, $2, 'publish', $3, 'before the release')`,
    [old, JSON.stringify({ [RETIRED]: "Our old privacy text.", "home.form.email.help": "Use your wisc.edu address." }), st0.published.version]);
  await sql(`INSERT INTO content_heads (scope, version, updated_at) VALUES ('site', $1, NOW()) ON CONFLICT (scope) DO UPDATE SET version = $1, updated_at = NOW()`, [old]);
  // The key is published by a permitted Save of that key (17 November 2026: no Publish step).
  const publish = async () => api("editor.save", { scope: "site", changes: { "home.form.email.help": { value: "Your wisc.edu address, please." } } }, { cookie: ck });
  const checked = await api("editor.validate", { scope: "site" }, { cookie: ck });
  assert.deepEqual(checked.problems, [], "the retired key isn't a problem");
  const ok = await publish();
  assert.equal(ok.ok, true, JSON.stringify(ok));
  const head = (await sql(`SELECT v.data FROM content_heads h JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'site'`))[0].data;
  assert.equal(head[RETIRED], undefined, "the new version leaves it out");
  assert.equal(head["home.form.email.help"], "Your wisc.edu address, please.");
  // Rolling back to the version that held it works too, and leaves it out.
  const st = await api("editor.state", { scope: "site" }, { cookie: ck });
  const back = await api("editor.rollback", { scope: "site", toVersion: old, expectedVersion: st.published.version }, { cookie: ck });
  assert.equal(back.ok, true, JSON.stringify(back));
  const rolled = (await sql(`SELECT data FROM content_versions WHERE scope = 'site' AND version = $1`, [back.version]))[0].data;
  assert.deepEqual(rolled, { "home.form.email.help": "Use your wisc.edu address." });
});

test("reasons the server records have editable wording; unknown ones pass through", async () => {
  const { reasonKey } = await import("../site/shared/copy/system.mjs");
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  for (const r of ["decision already made", "sender is not the assigned supporter", "delivery notice could not be verified", "recipient account no longer active", "Identity mapping purged"]) {
    assert.ok(FIELD_BY_KEY[reasonKey(r)], r);
    assert.equal(FIELD_BY_KEY[reasonKey(r)].default, r);
  }
  assert.equal(FIELD_BY_KEY[reasonKey("550 5.1.1 mailbox unavailable")], undefined);
  // The owner's wording for a reason, under the key the server's words make.
  assert.equal(FIELD_BY_KEY[reasonKey("case missing")].default, "SPILL missing");
});
