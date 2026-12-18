/* Domains from the campus config (multi-campus Phase 1, W2): the address rule, the mail sender
 * fallback and the application domains all read the one generated campus module, and the campus
 * seed step writes a fresh database's starting values from it without overwriting anything.
 * Under the shipped badger config every value here is the value the site has always had. */

import test from "node:test";
import assert from "node:assert/strict";
import { ALLOWED_DOMAINS, REPLY_DOMAIN, normalizeAddress, isReplyAddress } from "../site/shared/address.mjs";
import { CAMPUS } from "../site/shared/campus.generated.mjs";
import { seedCampusSettings } from "../netlify/lib/campus-seed.mjs";

test("the address rule's domains are the campus config's", () => {
  assert.deepEqual([...ALLOWED_DOMAINS], [...CAMPUS.intake.domains]);
  assert.equal(REPLY_DOMAIN, CAMPUS.intake.replyDomain);
});

test("the rule itself is unchanged: exact domain, ASCII only, no subdomains", () => {
  assert.equal(normalizeAddress("person@wisc.edu").ok, true);
  assert.equal(normalizeAddress("person@cs.wisc.edu").ok, false);
  assert.equal(normalizeAddress("person@other.edu").ok, false);
  assert.equal(normalizeAddress("person@wisc.edu.example.com").ok, false);
  assert.equal(isReplyAddress("person@wisc.edu"), true);
  assert.equal(isReplyAddress("person@badgersupports.org"), false);
});

test("the campus seed writes the config's sender and application domains, conflict-safe", async () => {
  const calls = [];
  const db = { query: async (sql, params) => { calls.push({ sql, params }); return { rows: [], rowCount: 1 }; } };
  const out = await seedCampusSettings(db);
  assert.equal(out.campus, CAMPUS.campus.id);
  const sender = calls.find((c) => c.sql.includes("mail.sender"));
  assert.ok(sender.sql.includes("ON CONFLICT (key) DO NOTHING"));
  assert.deepEqual(JSON.parse(sender.params[0]), { address: CAMPUS.mail.defaultSenderAddress, name: CAMPUS.mail.defaultSenderName, plus_addressing: false });
  const domains = calls.find((c) => c.sql.includes("applications.email_domains"));
  assert.deepEqual(JSON.parse(domains.params[0]), [...CAMPUS.applications.domains]);
  const policy = calls.find((c) => c.sql.includes("deadline_policies"));
  assert.equal(policy.params[0], CAMPUS.timeZone);
  assert.ok(policy.sql.includes("note = $2"), "only the untouched seed policy row may be re-zoned");
});
