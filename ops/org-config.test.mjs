/* The organisation config: valid, generated, and the source the code reads.
 * Run:  node --test ops/org-config.test.mjs
 *
 * Multi-organisation Phase 1, 29 November 2026, in the same edit as the files it guards.
 * Phase 1 moved the frozen instance facts — the Google sign-in domains, the sign-in
 * countries, the operator account, the year boundary, the time zone, the taxonomy, the
 * programme name — out of code constants into org/badger-supports.json, generated into
 * netlify/lib/instance.generated.mjs. The failure this suite exists for is quiet: a
 * config edited without regenerating, a constant changed without the config, or the two
 * drifting apart — each of which changes who can sign in, or who holds the top tier, on
 * exactly one instance and no other. So it proves three things: every shipped config
 * validates; the committed generated module is the config, byte for byte; and the values
 * the code actually reads are the config's values. The deep-equal proof against the
 * pre-Phase-1 tree is in the phase handoff; this suite is what keeps it true.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));

const { validateOrgConfig, DOORS } = await import("./check-org-config.mjs");
const { renderOrgModule, normaliseOrgConfig, generateOrgModule } = await import("./gen-org-config.mjs");
const { INSTANCE } = await import("../netlify/lib/instance.generated.mjs");
const badger = readJson("org/badger-supports.json");
const example = readJson("org/example.json");
const lakeshore = readJson("org/lakeshore.json");

test("the shipped configs validate with no P0 findings", () => {
  assert.deepEqual(validateOrgConfig(badger).p0, []);
  assert.deepEqual(validateOrgConfig(example).p0, []);
  assert.deepEqual(validateOrgConfig(lakeshore).p0, []);
});

test("the validator refuses the configs that would break an instance", () => {
  const clone = () => JSON.parse(JSON.stringify(badger));
  const badProfile = clone(); badProfile.org.id = "someone-else";
  assert.ok(validateOrgConfig(badProfile).p0.some((m) => m.includes("content.profile")),
    "another instance may not select the home organisation's content profile");
  const noCountries = clone(); noCountries.identity.signinCountries = [];
  assert.ok(validateOrgConfig(noCountries).p0.some((m) => m.includes("signinCountries")),
    "an empty country list would refuse everybody, silently");
  const lostOperator = clone(); lostOperator.operator.account = "admin@nowhere.example";
  assert.ok(validateOrgConfig(lostOperator).p0.some((m) => m.includes("operator.account")),
    "an operator whose domain can never sign in is a lockout written down");
  const badZone = clone(); badZone.year.timezone = "Madison/Wisconsin";
  assert.ok(validateOrgConfig(badZone).p0.some((m) => m.includes("timezone")));
  const lostRole = clone(); lostRole.taxonomy.spill.supporterRole = "SPILL Janitor";
  assert.ok(validateOrgConfig(lostRole).p0.some((m) => m.includes("supporterRole")),
    "the named SPILL roles are read by name, so a name outside the list is a broken read");
  const badDoor = clone(); badDoor.doors.smokeSignals = { paired: true };
  assert.ok(validateOrgConfig(badDoor).p0.some((m) => m.includes("doors.smokeSignals")),
    "the config may not invent a door the code does not ship");
  /* Unknown fields are refused at every level — the finding of the phase's fresh-context
   * security verification (29 November 2026): the generator copies the config whole into
   * the generated module, so a credential pasted into a config is stopped here. */
  const extraTop = clone(); extraTop.clientSecret = "not-a-real-secret";
  assert.ok(validateOrgConfig(extraTop).p0.some((m) => m.includes("clientSecret")),
    "an unknown top-level field is refused");
  const extraSection = clone(); extraSection.identity.clientSecret = "not-a-real-secret";
  assert.ok(validateOrgConfig(extraSection).p0.some((m) => m.includes("identity.clientSecret")),
    "an unknown field inside a section is refused");
  const extraUnit = clone(); extraUnit.taxonomy.units[0].extra = "x";
  assert.ok(validateOrgConfig(extraUnit).p0.some((m) => m.includes("taxonomy.units.0.extra")),
    "an unknown field inside a taxonomy unit is refused");
});

test("the generator refuses a config with a P0 finding", () => {
  /* A real .json extension on the temp file: a temporary filename without a proper
   * extension crashes Node validators silently, a trap the SPILL programme paid for. */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "org-config-test-"));
  const file = path.join(dir, "bad.json");
  const bad = JSON.parse(JSON.stringify(badger));
  bad.identity.signinCountries = [];
  fs.writeFileSync(file, JSON.stringify(bad));
  assert.throws(() => generateOrgModule(file, path.join(dir, "out.mjs")), /P0 findings/);
  const secretFile = path.join(dir, "secret.json");
  const withSecret = JSON.parse(JSON.stringify(badger));
  withSecret.clientSecret = "not-a-real-secret";
  fs.writeFileSync(secretFile, JSON.stringify(withSecret));
  assert.throws(() => generateOrgModule(secretFile, path.join(dir, "out2.mjs")), /P0 findings/,
    "the generator refuses a config carrying an unknown field");
});

test("the committed generated module is the config, byte for byte", () => {
  const committed = fs.readFileSync(path.join(ROOT, "netlify/lib/instance.generated.mjs"), "utf8");
  assert.equal(committed, renderOrgModule(badger, "org/badger-supports.json"));
  assert.deepEqual(INSTANCE, normaliseOrgConfig(badger));
});

test("the code reads the config's sign-in facts", async () => {
  const ga = await import("../netlify/lib/google-auth.mjs");
  assert.deepEqual([...ga.GOOGLE_DOMAINS], badger.identity.googleDomains);
  /* The probe addresses are built from the config, not written out: the commit guard
   * refuses a bare address at a real domain in a test file, and it is right to. */
  for (const d of badger.identity.googleDomains) {
    assert.equal(ga.allowedGoogleEmail(`probe@${d}`), `probe@${d}`, `${d} is accepted`);
    assert.equal(ga.allowedGoogleEmail(`probe@x.${d}`), "", "a subdomain is not the domain");
    assert.equal(ga.allowedGoogleEmail(`probe@${d}.evil.com`), "", "a domain that starts with one is not it");
  }
  assert.equal(ga.allowedGoogleEmail("probe@other.org"), "");

  const auth = await import("../netlify/lib/auth.mjs");
  assert.deepEqual([...auth.SIGNIN_COUNTRIES], badger.identity.signinCountries);
  assert.equal(auth.SIGNIN_COUNTRY, badger.identity.signinCountries[0]);
  assert.equal(auth.geoGate({ country: "US" }, null).refused, false);
  assert.equal(auth.geoGate({ country: "CA" }, null).refused, true);
  assert.equal(auth.geoGate({ country: "" }, null).refused, false, "a connection nobody can place is allowed");
});

test("the code reads the config's operator, year, zone and taxonomy", async () => {
  const store = await import("../netlify/lib/store.mjs");
  assert.equal(store.WEB_ADMIN_ACCOUNT, badger.operator.account);
  assert.deepEqual(store.YEAR_BOUNDARY, { month: badger.year.boundaryMonth, day: badger.year.boundaryDay });
  assert.deepEqual(store.AREAS, badger.taxonomy.units.map((u) => ({ id: u.id, title: u.title })));
  assert.deepEqual(store.SPILL_ROLES, badger.taxonomy.spill.roles);
  assert.equal(store.SPILL_SUPPORTER, badger.taxonomy.spill.supporterRole);
  assert.equal(store.SPILL_RESPONSE, badger.taxonomy.spill.responseRole);
  /* The year flips at Chicago midnight on the boundary, not at the host's midnight:
   * 04:00 UTC is 23:00 the day before in Chicago; 06:00 UTC is 01:00 on the day. */
  const before = store.acadYear(new Date("2026-07-01T04:00:00Z"));
  const after = store.acadYear(new Date("2026-07-01T06:00:00Z"));
  assert.equal(after - before, 1, "the academic year turns over between those two instants");

  const evtime = await import("../netlify/lib/evtime.mjs");
  assert.equal(evtime.TZ, badger.year.timezone);
  const rewards = await import("../netlify/lib/rewards.mjs");
  assert.equal(rewards.TZ, badger.year.timezone);
  const projcore = await import("../netlify/lib/projcore.mjs");
  assert.equal(projcore.PROJ_TZ, badger.year.timezone,
    "the project board's zone is a literal twin today; if it ever differs from the config, this says so");
});

test("the doors the config names are the doors the code ships", () => {
  assert.deepEqual([...DOORS].sort(), ["formSync", "public", "spill"]);
  for (const f of ["spill-service.mjs", "public-service.mjs", "form-sync-service.mjs"])
    assert.ok(fs.existsSync(path.join(ROOT, "netlify/lib", f)), `${f} exists`);
  for (const k of DOORS) assert.equal(INSTANCE.doors[k].paired, true,
    `instance #1 declares the ${k} door paired, as it behaves today`);
  const ex = normaliseOrgConfig(example);
  for (const k of DOORS) assert.equal(ex.doors[k].paired, false,
    "the fictional second organisation runs with every door closed");
  assert.deepEqual(ex.taxonomy.spill.roles, [], "and holds no SPILL roles");
});

test("a non-home instance's generated module carries no home-organisation facts", () => {
  /* The one Badger name that legitimately survives is the licensor's: Badger Gather LLC
   * licenses the software to every instance, so it is named in every config. Strip it,
   * and no other trace of the home organisation may remain. */
  const text = renderOrgModule(example, "org/example.json").split("Badger Gather LLC").join("");
  for (const term of ["Badger", "wisc.edu", "Madison", "badgersupports"])
    assert.ok(!text.includes(term), `the example module must not contain ${term}`);
});
