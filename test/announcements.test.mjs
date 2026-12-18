/* Announcements (site/shared/announcements.mjs; the owner, 16 October 2026: "like Connect, to be able to deploy
 * announcements, either as a banner at the top, or as a pop up … customize these in settings"). Three to start: the
 * site is in development (always), how Badger SPILL works (not on a break), and on a break with resources. Each place
 * gets only what shows there; only Settings › intake can change the list; the general settings screen can't touch it. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { annRefusals, DEFAULT_ANNOUNCEMENTS, showing, annStamp } from "../site/shared/announcements.mjs";

let db, tech, supporter, member;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  tech = await sessionFor("casey.kim@example.org");
  supporter = await sessionFor("alex.moreno@example.org");
  member = await sessionFor("morgan.lee@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const bundle = async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  return (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
};
const ids = (list) => list.map((a) => a.id);
const one = (over = {}) => ({ id: "fictional-note", on: true, style: "banner", where: "portal", when: "always", look: "plain",
  title: "A Fictional Note", body: "Fictional words for staff.", link: null, ...over });

test("the rules: the three defaults pass; anything odd is refused in plain words", () => {
  assert.deepEqual(annRefusals(DEFAULT_ANNOUNCEMENTS), []);
  assert.deepEqual(annRefusals([one()]), []);
  assert.deepEqual(annRefusals("no"), ["not a list"]);
  assert.match(annRefusals([one(), one()]).join(), /the same id twice/);
  assert.match(annRefusals([one({ style: "modal" })]).join(), /style/);
  assert.match(annRefusals([one({ title: "", body: " " })]).join(), /a title or some text/);
  assert.match(annRefusals([one({ link: { label: "Go", href: "javascript:alert(1)" } })]).join(), /https:\/\/ or \//);
  assert.match(annRefusals([one({ link: { label: "", href: "/resources/" } })]).join(), /link words/);
  assert.match(annRefusals([one({ extra: 1 })]).join(), /unknown extra/);
  assert.match(annRefusals([one({ title: "x".repeat(81) })]).join(), /title/);
  // The fingerprint changes with the words, so a changed pop-up shows again.
  assert.notEqual(annStamp(one()), annStamp(one({ body: "Changed." })));
  assert.equal(annStamp(one()), annStamp(one({ on: false, where: "both" })));
});

test("the website gets its own, by break: in development and how it works normally; on a break, in development — the break one is off in the defaults, as production has it stored", async () => {
  await setSettingRaw("intake.break", false);
  let b = await bundle();
  assert.deepEqual(ids(b.announcements), ["in-development", "how-it-works"]);
  const dev = b.announcements[0];
  assert.deepEqual(Object.keys(dev).sort(), ["body", "id", "link", "look", "style", "title"], "only what drawing needs");
  assert.equal(dev.link.href, "https://thebadgerspill.com/spill/");
  await setSettingRaw("intake.break", true);
  b = await bundle();
  assert.deepEqual(ids(b.announcements), ["in-development"]);
  assert.equal(DEFAULT_ANNOUNCEMENTS.find((a) => a.id === "on-break").link.href, "/resources/");
  await setSettingRaw("intake.break", false);
  // The defaults are all for the website: the portal shows none.
  assert.deepEqual((await api("me", {}, { cookie: tech })).announcements, []);
});

test("Settings › intake changes the list, against its version; staff see theirs and the public never does", async () => {
  assert.equal((await api("ops.announcements", {}, { cookie: supporter })).status, 403);
  // The Membership Coordinator opens it since the sunset fold of 6 December 2026 gave that role
  // the intake settings area; the screen still follows its own surface's capability.
  assert.equal((await api("ops.announcements", {}, { cookie: member })).ok, true);
  assert.equal((await api("ops.announcements.save", { list: [], version: 0 }, { cookie: supporter })).status, 403);

  const r = await api("ops.announcements", {}, { cookie: tech });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.version, r.saved, r.onBreak, ids(r.list)], [0, false, false, ["in-development", "how-it-works", "on-break"]]);

  const bad = await api("ops.announcements.save", { list: [one({ style: "modal" })], version: 0 }, { cookie: tech });
  assert.deepEqual([bad.ok, bad.code], [false, "request.invalid"]);
  assert.equal((await sql(`SELECT 1 FROM settings WHERE key = 'announcements'`)).length, 0, "nothing saved");

  const list = [...r.list.map((a) => (a.id === "how-it-works" ? { ...a, on: false } : a)), one()];
  const saved = await api("ops.announcements.save", { list, version: 0 }, { cookie: tech });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(saved.version, 1);
  assert.deepEqual(ids((await bundle()).announcements), ["in-development"], "turned off: gone from the website");
  const me = await api("me", {}, { cookie: supporter });
  assert.deepEqual(ids(me.announcements), ["fictional-note"], "staff see the portal's");
  assert.ok(!JSON.stringify(await bundle()).includes("Fictional words for staff"), "never public");

  // Someone else saved since: refused, not overwritten.
  const stale = await api("ops.announcements.save", { list: [], version: 0 }, { cookie: tech });
  assert.equal(stale.code, "version.conflict");
  assert.equal((await api("ops.announcements", {}, { cookie: tech })).list.length, 4);

  // Its own screen only: the general settings tools can't write it.
  const viaSetting = await api("ops.setting.save", { key: "announcements", value: [], version: 1 }, { cookie: tech });
  assert.notEqual(viaSetting.ok, true, JSON.stringify(viaSetting));
  const viaWizard = await api("ops.settings.apply", { changes: [{ key: "announcements", value: [], version: 1 }], reason: "fictional" }, { cookie: tech });
  assert.notEqual(viaWizard.ok, true, JSON.stringify(viaWizard));
  assert.ok(!(await api("ops.settings", {}, { cookie: tech })).settings.some((s) => s.key === "announcements"));

  // Versioned and audited.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM settings_history WHERE key = 'announcements'`))[0].n, 1);
  assert.ok((await sql(`SELECT 1 FROM audit_log WHERE action = 'settings.change' AND target_id = 'announcements'`)).length);
});

test("showing(): where and when, and nothing an editor alone needs", () => {
  const list = [one({ id: "a", where: "both" }), one({ id: "b", where: "site", when: "break" }), one({ id: "c", on: false, where: "both" }),
    one({ id: "d", where: "site", when: "not_break", link: { label: "", href: "" } })];
  assert.deepEqual(ids(showing(list, { surface: "site", onBreak: false })), ["a", "d"]);
  assert.deepEqual(ids(showing(list, { surface: "site", onBreak: true })), ["a", "b"]);
  assert.deepEqual(ids(showing(list, { surface: "portal", onBreak: true })), ["a"]);
  assert.equal(showing(list, { surface: "site", onBreak: false })[1].link, null, "an empty link is no link");
});

/* The owner, 19 October 2026: "a banner announcement or a pop up when Student supporters login in case there is
 * important information to distribute, they should also be able to view past announcements". */
test("who sees it: Student Supporters, coordinators or everyone signed in, and only in the portal", () => {
  assert.deepEqual(annRefusals([one({ who: "supporters" }), one({ id: "b", who: "staff" }), one({ id: "c", who: "everyone", where: "both" })]), []);
  assert.match(annRefusals([one({ who: "supporters", where: "both" })]).join(), /only the portal/);
  assert.match(annRefusals([one({ who: "trainees" })]).join(), /who/);
  const list = [one({ id: "all" }), one({ id: "sup", who: "supporters" }), one({ id: "co", who: "staff" })];
  assert.deepEqual(ids(showing(list, { surface: "portal", onBreak: false, audience: ["supporters"] })), ["all", "sup"]);
  assert.deepEqual(ids(showing(list, { surface: "portal", onBreak: false, audience: ["staff"] })), ["all", "co"]);
  assert.deepEqual(ids(showing(list, { surface: "portal", onBreak: false, audience: ["supporters", "staff"] })), ["all", "sup", "co"]);
  assert.equal(showing(list, { surface: "portal", onBreak: false, audience: ["supporters"] })[1].who, undefined, "the editor's field stays with the editor");
});

test("each person gets theirs at sign-in, and past announcements come from the saved versions", async () => {
  const save = async (list) => {
    const cur = await api("ops.announcements", {}, { cookie: tech });
    const r = await api("ops.announcements.save", { list, version: cur.version }, { cookie: tech });
    assert.equal(r.ok, true, JSON.stringify(r));
    return list;
  };
  const base = (await api("ops.announcements", {}, { cookie: tech })).list.filter((a) => !["for-supporters", "for-staff"].includes(a.id));
  const sup = one({ id: "for-supporters", who: "supporters", style: "popup", title: "Fictional Training Change", body: "First wording." });
  const co = one({ id: "for-staff", who: "staff", title: "Fictional Coordinator Note", body: "Only coordinators." });
  await save([...base, sup, co]);
  const both = await sessionFor("sam.okafor@example.org");   // a Response Coordinator and a Student Supporter
  assert.deepEqual(ids((await api("me", {}, { cookie: supporter })).announcements).filter((x) => x.startsWith("for-")), ["for-supporters"]);
  assert.deepEqual(ids((await api("me", {}, { cookie: member })).announcements).filter((x) => x.startsWith("for-")), ["for-staff"]);
  assert.deepEqual(ids((await api("me", {}, { cookie: both })).announcements).filter((x) => x.startsWith("for-")), ["for-supporters", "for-staff"]);

  await save([...base, { ...sup, body: "Second wording." }, co]);
  await save([...base, co]);   // taken out
  const mine = await api("announcements.mine", {}, { cookie: supporter });
  assert.equal(mine.ok, true, JSON.stringify(mine));
  assert.equal(mine.now.some((a) => a.id === "for-supporters"), false);
  const was = mine.past.find((a) => a.id === "for-supporters");
  assert.ok(was, JSON.stringify(mine.past));
  assert.equal(was.body, "Second wording.", "the words it last had");
  assert.ok(was.from && was.until && new Date(was.until) >= new Date(was.from));
  assert.equal(mine.past.some((a) => a.id === "for-staff") || mine.now.some((a) => a.id === "for-staff"), false, "never a coordinator's");
  const theirs = await api("announcements.mine", {}, { cookie: member });
  assert.equal(theirs.past.some((a) => a.id === "for-supporters"), false, "never a supporter's");
  assert.equal(theirs.now.some((a) => a.id === "for-staff"), true);
});
