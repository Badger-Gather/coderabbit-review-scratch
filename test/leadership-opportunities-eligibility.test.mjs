/* Leadership Opportunities eligibility (the owner's report, 4 December 2026): a sitting
 * Membership Coordinator's Associate Director card stood greyed out, and she was offered
 * interest in the Coordinator role she already holds. The cause: the Associate Director
 * condition read the role_confirmations ledger, which gates only a role's confidential
 * permissions — for a role with none (Membership, Operations and Technical Coordinators
 * under the standard sets) its row is never put to anyone and stands pending for as long
 * as the person serves. This suite pins the reading the rest of SPILL uses: holding the
 * role is the label on the person's intranet record, on an open account. A Coordinator
 * gets the Associate Director card live and no Coordinator-interest offer; a supporter
 * who is not a Coordinator sees the reverse; an Associate Director alone is not a
 * Coordinator; and a coordinator label on a closed account counts for nothing.
 * The 6 December 2026 display rule builds on the same facts: the view also carries
 * holdsAbove, so an Associate Director is offered no interest in the Coordinator role
 * below hers and is shown her standing on her own card instead of the "Only
 * Coordinators are eligible to apply" line her eligibility facts would produce.
 * The Associate Director view also names the people who currently hold that role
 * (the owner, 6 December 2026): usually one, sometimes more, nobody when the role
 * stands empty — and the Coordinator view names nobody. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const MORGAN = "morgan.lee@example.org";   // Membership Coordinator, confirmation row pending — the Fiona shape
const SAM = "sam.okafor@example.org";      // Response Coordinator and Student Supporter
const PRIYA = "priya.natarajan@example.org"; // Associate Director, no coordinator role
const ALEX = "alex.moreno@example.org";    // Student Supporter, no coordinator role

let db, tx, adv;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  // Both positions open on a rolling window, the lifecycle defaults otherwise.
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.associate_director.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

const viewFor = async (cookie, position) => {
  const got = await api("advancement.opportunities", {}, { cookie });
  assert.equal(got.ok, true);
  return got.positions.find((v) => v.position === position);
};

test("the Fiona shape: a Membership Coordinator whose confirmation stands pending", async () => {
  const morgan = await personId(MORGAN);
  const [person] = await sql(`SELECT intranet_roles FROM people WHERE id = $1`, [morgan]);
  assert.ok(person.intranet_roles.includes("SPILL Membership Coordinator"),
    "her record carries the role's label — the standing the rest of SPILL reads");
  const conf = await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'membership_coordinator'`, [morgan]);
  assert.notEqual(conf[0] && conf[0].status, "confirmed",
    "and the ledger row for her role was never decided: her role holds no confidential permission, so it is never put to anyone");

  await tx(async (d) => {
    const e = await adv.eligibilityFor(d, morgan, "associate_director");
    assert.equal(e.facts.confirmed_coordinator, true, "holding the role is what the condition reads");
    assert.equal(e.eligible, true, "the Associate Director card is live for a sitting Coordinator");
    const coord = await adv.positionView(d, morgan, "coordinator");
    assert.equal(coord.holdsRole, true, "the Coordinator card knows she already holds the role");
    const ad = await adv.positionView(d, morgan, "associate_director");
    assert.equal(ad.holdsRole, false);
    assert.equal(ad.open, true);
  });
});

test("a Coordinator is refused interest in the role already held, and nothing is recorded", async () => {
  const sam = await sessionFor(SAM);
  const r = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: sam });
  assert.equal(r.ok, false);
  assert.equal(r.code, "advancement.already_holds");
  const samId = await personId(SAM);
  const [{ n }] = await sql(`SELECT COUNT(*)::int AS n FROM leadership_interest
                              WHERE person_id = $1 AND position = 'coordinator' AND ended_at IS NULL`, [samId]);
  assert.equal(n, 0, "no live interest record was written");

  // The same Coordinator's Associate Director card is live, and its interest records.
  const ad = await viewFor(sam, "associate_director");
  assert.equal(ad.eligibility.eligible, true);
  assert.equal(ad.holdsRole, false);
  const on = await api("advancement.interest", { position: "associate_director", on: true }, { cookie: sam });
  assert.equal(on.ok, true);
  assert.ok(on.view.interest && on.view.interest.expressedAt, "the view carries the standing interest record");
  const off = await api("advancement.interest", { position: "associate_director", on: false }, { cookie: sam });
  assert.equal(off.ok, true);
});

test("a supporter who is not a Coordinator sees the reverse", async () => {
  const alex = await sessionFor(ALEX);
  const ad = await viewFor(alex, "associate_director");
  assert.equal(ad.eligibility.eligible, false, "the Associate Director card stays unavailable");
  assert.ok(ad.eligibility.missing.includes("a confirmed Coordinator"));
  assert.equal(ad.holdsRole, false);
  const coord = await viewFor(alex, "coordinator");
  assert.equal(coord.holdsRole, false, "the Coordinator interest offer stands for someone who does not hold the role");
  const r = await api("advancement.interest", { position: "associate_director", on: true }, { cookie: alex });
  assert.equal(r.ok, false);
  assert.equal(r.code, "advancement.not_eligible", "the refusal is eligibility, not role-holding");
});

test("an Associate Director alone is not a Coordinator", async () => {
  const priya = await personId(PRIYA);
  await tx(async (d) => {
    const e = await adv.eligibilityFor(d, priya, "associate_director");
    assert.equal(e.facts.confirmed_coordinator, false, "the Associate Director role does not itself satisfy the condition");
    assert.equal(e.facts.holds.associate_director, true);
    assert.equal(e.facts.holds.coordinator, false);
  });
});

test("an Associate Director's cards carry her standing, not an offer or an eligibility line", async () => {
  // Domain-level, like the Priya and Morgan reads above: neither seed record carries
  // the supporter role that holds advancement.apply, so the API is closed to them.
  const priya = await personId(PRIYA);
  await tx(async (d) => {
    const coord = await adv.positionView(d, priya, "coordinator");
    assert.equal(coord.holdsRole, false, "she does not hold a coordinator role");
    assert.equal(coord.holdsAbove, true,
      "she holds the role above it — the Coordinator card offers her no interest control");
    const ad = await adv.positionView(d, priya, "associate_director");
    assert.equal(ad.holdsRole, true, "the Associate Director card knows the role is hers");
    assert.equal(ad.holdsAbove, false, "no role stands above Associate Director");
    assert.equal(ad.eligibility.eligible, false,
      "eligibility itself is untouched: the position still asks for a confirmed Coordinator, " +
      "which she is not — the card simply no longer tells her she cannot apply for her own role");
  });
});

test("holdsAbove is false for everyone the cards are aimed at", async () => {
  const morgan = await personId(MORGAN);
  await tx(async (d) => {
    const coord = await adv.positionView(d, morgan, "coordinator");
    assert.equal(coord.holdsRole, true);
    assert.equal(coord.holdsAbove, false, "holding the role itself is not holding a role above it");
    const ad = await adv.positionView(d, morgan, "associate_director");
    assert.equal(ad.holdsRole, false);
    assert.equal(ad.holdsAbove, false, "the Associate Director card stays a live offer to a Coordinator");
  });
  const alex = await sessionFor(ALEX);
  for (const position of ["coordinator", "associate_director"]) {
    const v = await viewFor(alex, position);
    assert.equal(v.holdsRole, false);
    assert.equal(v.holdsAbove, false, "a Student Supporter's cards are exactly as they were");
  }
});

test("a coordinator label on a closed account counts for nothing", async () => {
  const morgan = await personId(MORGAN);
  await sql(`UPDATE people SET intranet_active = FALSE WHERE id = $1`, [morgan]);
  try {
    await tx(async (d) => {
      const e = await adv.eligibilityFor(d, morgan, "associate_director");
      assert.equal(e.facts.confirmed_coordinator, false);
      assert.equal(e.facts.holds.coordinator, false);
    });
  } finally {
    await sql(`UPDATE people SET intranet_active = TRUE WHERE id = $1`, [morgan]);
  }
});

test("the Associate Director view names the people who currently hold the role", async () => {
  const sam = await personId(SAM);
  const priya = await personId(PRIYA);
  const avery = await personId("avery.chen@example.org");
  const AD_LABEL = "Associate Director of Badger SPILL";
  const unlabel = (id) => sql(`UPDATE people SET intranet_roles = array_remove(intranet_roles, $2) WHERE id = $1`, [id, AD_LABEL]);
  const relabel = (id) => sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, $2) WHERE id = $1`, [id, AD_LABEL]);
  // Two holders — the seed's standing state: Avery and Priya both hold the role,
  // and the Coordinator view names nobody.
  await tx(async (d) => {
    const ad = await adv.positionView(d, sam, "associate_director");
    assert.deepEqual(ad.holders, ["Avery", "Priya"], "every current holder is named on the view");
    const coord = await adv.positionView(d, sam, "coordinator");
    assert.deepEqual(coord.holders, [], "the Coordinator view carries no names");
  });
  // One holder: Avery's label comes off, and Priya alone is named — the holder
  // reading her own card is named too, and her standing line is untouched.
  await unlabel(avery);
  try {
    await tx(async (d) => {
      const ad = await adv.positionView(d, priya, "associate_director");
      assert.deepEqual(ad.holders, ["Priya"], "the one current holder is named");
      assert.equal(ad.holdsRole, true, "her own standing line is untouched by the names list");
    });
  } finally { await relabel(avery); }
  // No holders: both labels come off, and the view names nobody.
  await unlabel(avery);
  await unlabel(priya);
  try {
    await tx(async (d) => {
      const ad = await adv.positionView(d, sam, "associate_director");
      assert.deepEqual(ad.holders, [], "with nobody holding the role, no names are carried");
    });
  } finally { await relabel(avery); await relabel(priya); }
});
