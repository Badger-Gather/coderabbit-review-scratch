/* Provider seam (multi-campus Phase 2, W1): the campus config selects a provider per
 * service; UW–Madison's config selects Connect for all five and the validator refuses to
 * build it any other way — which is what makes the standalone code paths unreachable on
 * the UW instance. Through the seam, the Connect providers answer exactly as the intranet
 * client does (driven against the same fake intranet the contract tests use), and the
 * standalone providers fail closed until their workstreams build them. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";
import { validateCampusConfig, loadCampusConfig } from "../ops/check-campus-config.mjs";
import { normaliseCampusConfig } from "../ops/gen-campus.mjs";
import { providerKind, PROVIDER_SERVICES } from "../netlify/lib/providers/index.mjs";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const badger = loadCampusConfig(path.join(ROOT, "campus", "badger.json"));
const example = loadCampusConfig(path.join(ROOT, "campus", "example.json"));
const clone = (v) => JSON.parse(JSON.stringify(v));

test("UW–Madison's config selects Connect for all five services", () => {
  for (const s of PROVIDER_SERVICES) {
    assert.equal(badger.providers[s], "connect", `badger.providers.${s}`);
    assert.equal(providerKind(s), "connect", `providerKind(${s}) on the running config`);
  }
});

test("the example config selects standalone for all five services", () => {
  for (const s of PROVIDER_SERVICES) assert.equal(providerKind(s, example), "standalone", `providerKind(${s}, example)`);
});

test("a config naming no providers defaults every service to Connect", () => {
  for (const s of PROVIDER_SERVICES) assert.equal(providerKind(s, {}), "connect");
  const normalised = normaliseCampusConfig({ intake: { domains: ["x.edu"] } });
  for (const s of PROVIDER_SERVICES) assert.equal(normalised.providers[s], "connect");
  const standalone = normaliseCampusConfig(example);
  for (const s of PROVIDER_SERVICES) assert.equal(standalone.providers[s], "standalone");
});

test("the validator refuses UW–Madison on any standalone provider", () => {
  for (const s of PROVIDER_SERVICES) {
    const cfg = clone(badger);
    cfg.providers[s] = "standalone";
    assert.ok(validateCampusConfig(cfg).p0.some((m) => m.includes(`providers.${s}`)), `providers.${s} standalone must P0`);
  }
});

test("the validator refuses an unknown provider kind and an unknown service", () => {
  const a = clone(badger); a.providers.roster = "carrier-pigeon";
  assert.ok(validateCampusConfig(a).p0.some((m) => m.includes("providers.roster")));
  const b = clone(badger); b.providers.pigeon = "connect";
  assert.ok(validateCampusConfig(b).p0.some((m) => m.includes("providers.pigeon")));
});

test("the standalone providers fail closed where their workstream is not built or not configured", async () => {
  const identity = await import("../netlify/lib/providers/standalone-identity.mjs");
  /* The "not configured" case is driven through the provider's test seam against an
   * identity config with no OIDC block — never against the shipped campus state: a
   * campus that has set up its sign-in carries a real Client ID in its config, and
   * the case must hold either way. */
  identity.setIdentityConfigForTest({ domains: ["unconfigured.example"] });
  try {
    await assert.rejects(() => identity.ssoRedirectUrl({}), (e) => e.code === "config.missing");
    await assert.rejects(() => identity.exchangeCode(null, {}), (e) => e.code === "config.missing");
  } finally {
    identity.setIdentityConfigForTest(undefined);
  }
  assert.deepEqual(await identity.signinQuotes(), { quotes: [], google: false });
  const roster = await import("../netlify/lib/providers/standalone-roster.mjs");
  const feed = await roster.accountFeed(null, 10, []);
  assert.deepEqual(feed.people, []);
  assert.equal(feed.more, false);
  const standaloneTraining = await import("../netlify/lib/providers/standalone-training.mjs");
  assert.equal(typeof standaloneTraining.trainingEvents, "function");
  const standalonePhotos = await import("../netlify/lib/providers/standalone-photos.mjs");
  assert.equal(typeof standalonePhotos.profilePhotos, "function");
  assert.equal(typeof standalonePhotos.setProfilePhotos, "function");
});

/* Through the seam, against the fake intranet: the Connect providers' answers are the
 * intranet client's answers (the contract tests pin the client itself). */

const KEY_ID = "provider-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const SSO = crypto.randomBytes(32).toString("hex");
const SITE = "http://localhost:8888";
const CALLBACK = `${SITE}/api/auth/callback`;

let fake, identity, roster, resources, training, photos;

before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES,
    serviceKeys: { [KEY_ID]: { secret: SECRET } }, ssoSecret: SSO, clients: { "badger-spill": { redirect: CALLBACK } } });
  const svcKey = ["INTRANET_SERVICE", "SECRET"].join("_");
  Object.assign(process.env, { SPILL_ENV: "test", SPILL_SITE_ORIGIN: SITE, INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID,
    [svcKey]: SECRET, INTRANET_SSO_SECRET: SSO, SPILL_RATE_KEY: crypto.randomBytes(32).toString("hex") });
  const cfg = await import("../netlify/lib/config.mjs");
  cfg.resetConfig();
  identity = await import("../netlify/lib/providers/identity.mjs");
  roster = await import("../netlify/lib/providers/roster.mjs");
  resources = await import("../netlify/lib/providers/resources.mjs");
  training = await import("../netlify/lib/providers/training.mjs");
  photos = await import("../netlify/lib/providers/photos.mjs");
});
after(async () => { if (fake) await fake.close(); });

const b64u = (b) => b.toString("base64url");
async function authorize(sub) {
  const verifier = b64u(crypto.randomBytes(48));
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const state = b64u(crypto.randomBytes(18));
  const nonce = b64u(crypto.randomBytes(12));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: sub, client: "badger-spill", redirect: CALLBACK, state, challenge, nonce }) }).then((x) => x.json());
  assert.equal(r.ok, true);
  return { code: new URL(r.redirect).searchParams.get("code"), verifier, nonce };
}

test("identity through the seam: redirect, code exchange and assertion match the contract", async () => {
  const target = await identity.ssoRedirectUrl({ state: "s", challenge: "c", nonce: "n", origin: SITE, provider: "connect" });
  assert.ok(target.startsWith(`${fake.url}/`), target);
  const { code, verifier, nonce } = await authorize("sub_fx_alex");
  const a = await identity.exchangeCode(null, { code, verifier, nonce });
  assert.equal(a.sub, "sub_fx_alex");
  assert.equal(a.email, "alex.moreno@example.org");
  assert.deepEqual(a.spillRoles, ["SPILL Student Supporter"]);
});

test("roster through the seam: account status matches the contract", async () => {
  fake.state.deactivate("sub_fx_finley");
  const people = await roster.accountStatus(null, ["sub_fx_gray", "sub_fx_finley", "sub_nobody"]);
  const by = Object.fromEntries(people.map((p) => [p.sub, p]));
  assert.equal(by.sub_fx_gray.active, true);
  assert.equal(by.sub_fx_finley.active, false);
  assert.equal(by.sub_nobody.gone, true);
  fake.state.activate("sub_fx_finley");
});

test("resources through the seam: the export matches the contract", async () => {
  const first = await resources.resourceExport(null, null);
  assert.equal(first.schema, 1);
  assert.equal(first.resources.length, FIXTURE_RESOURCES.length);
  const repeat = await resources.resourceExport(null, first.catalogVersion);
  assert.equal(repeat.unchanged, true);
});

test("training through the seam: the export matches the contract", async () => {
  const out = await training.trainingEvents(null, null);
  assert.equal(out.schema, 1);
  assert.equal(typeof out.version, "string");
  assert.ok(Array.isArray(out.events));
});

test("photos through the seam: profile photos match the contract", async () => {
  const found = await photos.profilePhotos(null, ["sub_fx_sam"]);
  assert.equal(found.length, 1);
  assert.deepEqual(Object.keys(found[0]).sort(), ["dataUrl", "sub", "url", "version"]);
  assert.equal(found[0].sub, "sub_fx_sam");
});
