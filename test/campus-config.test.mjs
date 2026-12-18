/* The campus config gate (multi-campus Phase 1, W1): both shipped configs validate with no P0,
 * the committed generated module is the badger config's rendering, and the validator refuses the
 * configs that must never build — above all, another campus selecting UW–Madison's own content
 * profile. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { validateCampusConfig, loadCampusConfig } from "../ops/check-campus-config.mjs";
import { renderCampusModule, normaliseCampusConfig } from "../ops/gen-campus.mjs";
import { CAMPUS } from "../site/shared/campus.generated.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const badger = loadCampusConfig(path.join(ROOT, "campus", "badger.json"));
const example = loadCampusConfig(path.join(ROOT, "campus", "example.json"));
const clone = (v) => JSON.parse(JSON.stringify(v));

test("both shipped campus configs validate with no P0", () => {
  assert.deepEqual(validateCampusConfig(badger).p0, []);
  assert.deepEqual(validateCampusConfig(example).p0, []);
});

test("the badger config is the site as it runs today", () => {
  assert.equal(badger.campus.id, "uw-madison");
  assert.deepEqual(badger.intake.domains, ["wisc.edu", "badgersupports.org"]);
  assert.equal(badger.intake.replyDomain, "wisc.edu");
  assert.deepEqual(badger.applications.domains, ["wisc.edu"]);
  assert.equal(badger.timeZone, "America/Chicago");
  assert.equal(badger.mail.defaultSenderAddress, "spill@badgersupports.org");
  assert.equal(badger.content.profile, "badger");
});

test("the committed generated module matches the badger config, normalised", () => {
  assert.deepEqual(clone(CAMPUS), normaliseCampusConfig(badger));
  const committed = fs.readFileSync(path.join(ROOT, "site", "shared", "campus.generated.mjs"), "utf8");
  assert.equal(committed, renderCampusModule(badger, "campus/badger.json"));
});

test("applications.domains falls back to the intake domains when a campus sets none", () => {
  assert.deepEqual(normaliseCampusConfig(example).applications.domains, ["example.edu"]);
});

test("the validator refuses another campus on the badger content profile", () => {
  const cfg = clone(example);
  cfg.content.profile = "badger";
  assert.ok(validateCampusConfig(cfg).p0.some((m) => m.includes("badger profile")));
});

test("the validator refuses a bad time zone, a non-ASCII domain and a missing brand file", () => {
  const a = clone(badger); a.timeZone = "Mars/Olympus";
  assert.ok(validateCampusConfig(a).p0.some((m) => m.startsWith("timeZone")));
  const b = clone(badger); b.intake.domains = ["wіsc.edu"];
  assert.ok(validateCampusConfig(b).p0.some((m) => m.includes("ASCII")));
  const c = clone(badger); c.brand.logoWide = "/assets/img/not-there.png";
  assert.ok(validateCampusConfig(c).p0.some((m) => m.includes("brand.logoWide")));
});

test("the validator refuses a program name that drops the licensed name", () => {
  const cfg = clone(example);
  cfg.campus.programName = "Example Peer Listening";
  assert.ok(validateCampusConfig(cfg).p0.some((m) => m.includes("SPILL")));
});

test("the validator rules the mail route: central names its service, campus does not", () => {
  const ok = clone(example); ok.mail.route = "central"; ok.mail.centralService = "central-mail";
  assert.deepEqual(validateCampusConfig(ok).p0, []);
  const noService = clone(example); noService.mail.route = "central";
  assert.ok(validateCampusConfig(noService).p0.some((m) => m.includes("mail.centralService")));
  const stray = clone(example); stray.mail.centralService = "central-mail";
  assert.ok(validateCampusConfig(stray).p0.some((m) => m.includes("mail.centralService")));
  const bad = clone(example); bad.mail.route = "pigeon";
  assert.ok(validateCampusConfig(bad).p0.some((m) => m.includes("mail.route")));
});

test("more than one intake domain is a note, never a P0", () => {
  const { p0, notes } = validateCampusConfig(badger);
  assert.deepEqual(p0, []);
  assert.ok(notes.some((m) => m.includes("policy choice")));
});
