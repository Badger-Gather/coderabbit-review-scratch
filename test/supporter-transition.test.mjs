/* The transition email to this year's active Student Supporters: shown first, sent once each through the queue,
 * Membership only, never to someone suspended or no longer active, and holdable like the applicants' one. Fictional only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const SUSPENDED = "hollis.park@example.org";
const LAPSED = "gray.lindqvist@example.org";
let db, ck, active;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  ck = await sessionFor(MEMBERSHIP);
  active = (await sql(
    `SELECT COUNT(*)::int AS n FROM people p JOIN supporter_years y ON y.person_id = p.id AND y.annual_status = 'Active'
      JOIN program_years py ON py.label = y.program_year AND py.is_current
     WHERE p.account_kind = 'intranet' AND p.intranet_active AND NOT p.removed_from_spill AND p.suspended_at IS NULL`))[0].n;
});
after(async () => { await db.close(); await closeAdmin(); });

test("the transition email is shown first, then goes once to each active Student Supporter", async () => {
  assert.ok(active >= 3, `the fixtures have active supporters (${active})`);
  await sql(`UPDATE people SET suspended_at = NOW() WHERE lower(email) = $1`, [SUSPENDED]);
  const s0 = await api("member.transition", {}, { cookie: ck });
  assert.equal(s0.ok, true, JSON.stringify(s0));
  assert.deepEqual([s0.open, s0.told], [active - 1, 0], "nobody suspended");

  const pv = await api("member.emailTransition", { preview: true }, { cookie: ck });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(Number(pv.total), active - 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'supporter_transition'`))[0].n, 0, "the preview sent nothing");

  const r = await api("member.emailTransition", {}, { cookie: ck });
  assert.equal(r.queued, active - 1, JSON.stringify(r));
  assert.equal((await api("member.emailTransition", {}, { cookie: ck })).queued, 0, "once each");
  const s1 = await api("member.transition", {}, { cookie: ck });
  assert.deepEqual([s1.open, s1.told], [active - 1, active - 1]);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'supporter_transition' AND lower(p.email) = $1`, [SUSPENDED]))[0].n, 0);

  // Someone no longer active by the time it goes is passed over at send time.
  await sql(`UPDATE supporter_years SET annual_status = 'Inactive' WHERE person_id = (SELECT id FROM people WHERE lower(email) = $1)`, [LAPSED]);
  await drain();
  assert.equal(mailTo(LAPSED).length, 0, "no longer active");
  const sent = mailTo(SUPPORTER).filter((m) => /new home/.test(m.subject));
  assert.equal(sent.length, 1, "the email arrives");
  assert.match(sent[0].html || sent[0].text || "", /\/portal\//, "with the portal link");
});

test("only Membership can send it, and a held one waits in Held Mail for Membership", async () => {
  const supporter = await sessionFor(SUPPORTER);
  assert.equal((await api("member.emailTransition", {}, { cookie: supporter })).code, "perm.denied");
  assert.equal((await api("member.transition", {}, { cookie: supporter })).status, 403);

  // A newly active supporter, sent and held.
  await sql(`UPDATE people SET suspended_at = NULL WHERE lower(email) = $1`, [SUSPENDED]);
  const r = await api("member.emailTransition", { hold: true }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const held = await api("held.list", {}, { cookie: ck });
  assert.ok(held.messages.some((m) => m.kind === "supporter_transition"), JSON.stringify(held.messages.map((m) => m.kind)));
  await drain();
  assert.equal(mailTo(SUSPENDED).length, 0, "held mail is never taken by the sender");
});
