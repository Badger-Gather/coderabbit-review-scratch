/* The portal search over conversation text and supporter addresses (QOL proposal 7, the owner,
 * 15 November 2026): a reply is conversation text, so a phrase only in a supporter's response finds
 * the SPILL for a case.read holder — the capability coord.case opens it with — and for nobody else;
 * a supporter's other address (an alias) finds them for a membership reader. Results carry the
 * reference, the name and the status only: never the words matched, never an address.
 * Fictional people only. Mail is live here so offers are sent and can be answered. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, setSettingRaw, sessionFor, wiscAlias } from "./helpers.mjs";
import { newCase, screenAndClear, offer, acceptAndRespond, RC } from "./flow.mjs";

const SUPPORTER = "alex.moreno@example.org";
const MEMBERSHIP = "morgan.lee@example.org";
let db;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

test("a phrase only in a supporter's reply finds the conversation for a case reader, and for nobody else", async () => {
  const c = await newCase({});
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 1);
  await acceptAndRespond(asg.find((a) => a.status === "offered"), "Fictional reply: the winter farmers market on the square helped me feel settled here.");
  const rc = await sessionFor(RC);
  let r = await api("portal.search", { q: "winter farmers market" }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.spills.some((x) => x.ref === c.spillId && x.href === `#/cases/${c.caseId}`), JSON.stringify(r));
  assert.ok(!JSON.stringify(r.spills).includes("farmers market"), "the result is the reference, never the reply");
  for (const who of [MEMBERSHIP, SUPPORTER]) {
    r = await api("portal.search", { q: "winter farmers market" }, { cookie: await sessionFor(who) });
    assert.deepEqual(r.spills, [], `${who} may not open the conversation, so search does not surface it`);
    assert.ok(!JSON.stringify(r).includes(c.spillId), "not even its reference leaks");
  }
});

test("a supporter's other address finds them for a membership reader; the address is never returned", async () => {
  const alias = await wiscAlias(SUPPORTER);
  const r = await api("portal.search", { q: alias }, { cookie: await sessionFor(MEMBERSHIP) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const alex = r.people.find((x) => x.ref === "#9001");
  assert.ok(alex, JSON.stringify(r));
  assert.equal(alex.href, `#/membership/${alex.id}`);
  assert.ok(!JSON.stringify(r.people).includes(alias), "the alias matches but is not carried back");
  const r2 = await api("portal.search", { q: alias }, { cookie: await sessionFor(SUPPORTER) });
  assert.deepEqual(r2.people, [], "without membership.read an address finds nobody");
});
