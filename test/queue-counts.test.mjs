/* QUEUE COUNTS (4 December 2026): the numbers in the blobs and circles Nicholas asked
 * for — a count on every SPILL Queue stage tab, and a count beside SPILL Queue,
 * Replies & Exceptions and Leadership Review in the section bar. These tests pin the
 * one promise both make: a number is its list's own size, read from the same source.
 * The stage counts ride the queue's own reply (coord.queue carries every tab's count
 * from the same canonical read as its rows), so each tab's badge must equal the
 * length of the list that tab opens, whichever tab was asked for. The section counts
 * ride the notification summary (notify.summary's nav), tallied from the same items
 * the summary counts, so they must equal the lists they stand beside: the open cases
 * on the canonical list, the triage page's two lists for the same person, and the
 * leadership list's open reviews. Fictional people and SPILLs only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, claim, RC } from "./flow.mjs";
import { listCases, queueRows, QUEUE_TABS, OPEN_CASE_STATUSES } from "../netlify/lib/domain/case-list.mjs";
import { getAdapter } from "../netlify/lib/db.mjs";

let db;
let rc;
let pr;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  rc = await sessionFor(RC);
  pr = await sessionFor("priya.natarajan@example.org");
  // One SPILL standing in each of four stages: Screening, In Progress, Leadership
  // Review (flagged from Screening, as a coordinator flags), and Junk.
  await newCase({ email: "fictional.counts-screening@wisc.edu" });
  const active = await newCase({ email: "fictional.counts-active@wisc.edu" });
  await screenAndClear(active.caseId);
  const flagged = await newCase({ email: "fictional.counts-flagged@wisc.edu" });
  await claim(flagged.caseId, rc);
  const fd = await caseDetail(flagged.caseId, rc);
  const f = await api("coord.flag", { caseId: flagged.caseId, version: fd.case.version, reason: "Fictional concern for the counts test", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  const junked = await newCase({ email: "fictional.counts-junk@wisc.edu" });
  await claim(junked.caseId, rc);
  const jd = await caseDetail(junked.caseId, rc);
  const j = await api("coord.junk", { caseId: junked.caseId, version: jd.case.version, reason: "test", note: "A fictional SPILL sent by mistake", override: true }, { cookie: rc });
  assert.equal(j.ok, true, JSON.stringify(j));
});
after(async () => { await db.close(); await closeAdmin(); });

test("every stage tab's count equals the list that tab opens", async () => {
  for (const tab of QUEUE_TABS) {
    const r = await api("coord.queue", { tab }, { cookie: rc });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.counts[tab], r.cases.length, `${tab}: the badge count is the list's length`);
  }
});

test("the counts are the same whichever tab was asked, and match the canonical projection", async () => {
  const a = await api("coord.queue", { tab: "screening" }, { cookie: rc });
  const b = await api("coord.queue", { tab: "junk" }, { cookie: rc });
  assert.deepEqual(a.counts, b.counts, "one read, one set of counts");
  const all = await listCases(await getAdapter());
  for (const tab of QUEUE_TABS) {
    assert.equal(a.counts[tab], queueRows(all, tab).length, `${tab}: the count is queueRows' own length`);
  }
  assert.ok(a.counts.screening >= 1, "the seeded Screening SPILL is counted");
  assert.ok(a.counts.active >= 1, "the seeded In Progress SPILL is counted");
  assert.ok(a.counts.flagged >= 1, "the seeded flagged SPILL is counted");
  assert.ok(a.counts.junk >= 1, "the seeded junk SPILL is counted");
});

test("the section bar's counts equal the lists they stand beside", async () => {
  const s = await api("notify.summary", {}, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const all = await listCases(await getAdapter());
  assert.equal(s.nav.queue, all.filter((c) => OPEN_CASE_STATUSES.includes(c.status)).length,
    "SPILL Queue: the open cases on the canonical list");
  const triage = await api("coord.triage", {}, { cookie: rc });
  assert.equal(triage.ok, true, JSON.stringify(triage));
  assert.equal(s.nav.triage, (triage.triage || []).length + (triage.exceptions || []).length,
    "Replies & Exceptions: the triage page's two lists, for the same person");
  const lead = await api("lead.list", {}, { cookie: pr });
  assert.equal(lead.ok, true, JSON.stringify(lead));
  const sp = await api("notify.summary", {}, { cookie: pr });
  assert.equal(sp.nav.flagged, (lead.reviews || []).filter((r) => !r.closed_at).length,
    "Leadership Review: the open reviews on the leadership list");
  assert.ok(sp.nav.flagged >= 1, "the seeded flagged SPILL is an open review");
});
