/* The error reference (the error-reference scheme, adopted by the owner 4 December 2026):
 * every error a person meets carries "Reference: E### · XXXX-XXXX" — the type's number from
 * the registry (site/shared/error-registry.mjs) and the request's incident code, a checked
 * Crockford code (netlify/lib/refcode.mjs) that is also the request's rid. Pinned here:
 * a deliberate error and an unhandled error both carry one; the check character catches a
 * mistyped code; one structured log line per error carries both halves; the audit log keeps
 * the reference; and the registry covers every error in the product. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";
import { RC } from "./flow.mjs";
import { newIncidentCode, isValidIncidentCode, normalizeIncidentCode, referenceFor } from "../netlify/lib/refcode.mjs";
import { ERROR_TYPES, ERROR_NUMBER_BY_CODE, errorNumberFor, fallbackErrorNumber } from "../site/shared/error-registry.mjs";
import { FIELDS } from "../site/shared/registry.mjs";

const ALEX = "alex.moreno@example.org";   // Student Supporter — holds advancement.apply only
const REF_SHAPE = /^E(\d{3}) · ([0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4})$/;

let db, alex, rc;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); alex = await sessionFor(ALEX); rc = await sessionFor(RC); });
after(async () => { await db.close(); await closeAdmin(); });

/* Run fn while capturing console.error lines (the router's error records land there). */
async function capturing(fn) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => { lines.push(args.map((a) => String(a)).join(" ")); };
  try { return { out: await fn(), lines }; }
  finally { console.error = original; }
}
const errorLines = (lines) => lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((o) => o && o.event === "error");

test("incident codes: shape, uniqueness, and a check character that catches a mistype", () => {
  const seen = new Set();
  for (let i = 0; i < 5000; i++) {
    const c = newIncidentCode();
    assert.match(c, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, c);
    assert.ok(isValidIncidentCode(c), c);
    seen.add(c);
  }
  assert.equal(seen.size, 5000, "no repeats in 5000 codes");
  const c = newIncidentCode();
  const raw = normalizeIncidentCode(c);
  // One wrong character, anywhere, fails the check (the mod-37 construction guarantees it).
  for (const at of [0, 3, 6, 7]) {
    const bad = raw.slice(0, at) + (raw[at] === "0" ? "1" : "0") + raw.slice(at + 1);
    assert.equal(isValidIncidentCode(bad), false, `mistype at ${at}: ${bad}`);
  }
  // Two swapped neighbours fail it too.
  const swapped = raw[1] + raw[0] + raw.slice(2);
  if (swapped !== raw) assert.equal(isValidIncidentCode(swapped), false, `swap: ${swapped}`);
  // The confusable letters and loose formatting still read as the same code.
  assert.ok(isValidIncidentCode(c.toLowerCase().replace(/0/g, "o").replace(/1/g, "l").replace("-", " ")), "look-alikes and spacing forgiven");
  assert.equal(isValidIncidentCode("M3T8-2QZ"), false, "too short");
  assert.equal(isValidIncidentCode("M3T8-2QZ!"), false, "outside the alphabet");
});

test("the registry: unique numbers, the pinned anchors, and a number for every error in the product", () => {
  const numbers = ERROR_TYPES.map(([n]) => n);
  assert.equal(new Set(numbers).size, numbers.length, "no number is used twice");
  assert.equal(new Set(ERROR_TYPES.map(([, code]) => code)).size, ERROR_TYPES.length, "no code is registered twice");
  assert.equal(errorNumberFor("rate.limited"), 501, "the scheme's worked example");
  assert.equal(errorNumberFor("server.error"), 900);
  assert.ok(errorNumberFor("advancement.not_interested"), "the advancement error has a number");
  for (const [n] of ERROR_TYPES) assert.ok([1, 2, 3, 4, 5, 6, 7, 9].includes(Math.floor(n / 100)), `E${n} sits in a named class block (6 and 7 are the can't-do continuation)`);
  // Fallbacks: an unregistered code still lands in the right class by its status.
  assert.equal(fallbackErrorNumber(401), 100);
  assert.equal(fallbackErrorNumber(403), 200);
  assert.equal(fallbackErrorNumber(404), 300);
  assert.equal(fallbackErrorNumber(429), 500);
  assert.equal(fallbackErrorNumber(503), 500);
  assert.equal(fallbackErrorNumber(500), 900);
  assert.equal(fallbackErrorNumber(400), 400);
  assert.match(referenceFor("advancement.not_interested", 200, "M3T8-2QZK"), REF_SHAPE);

  /* Coverage, part 1: every errors.<code> text in the copy registry is a registered type —
   * except the keys that are not error codes at all: the ineligible.* fragments one error's
   * rendering is built from, the pop-up's heading, and three notice texts filed under
   * errors. by the registry's screen. */
  const NOT_CODES = new Set(["popup.title", "saved", "published", "sent_to_queue"]);
  const copyCodes = FIELDS.map((f) => f.key).filter((k) => k.startsWith("errors.")).map((k) => k.slice(7))
    .filter((c) => !NOT_CODES.has(c) && !c.startsWith("ineligible."));
  for (const c of copyCodes) assert.ok(errorNumberFor(c), `copy error errors.${c} has a registry number`);

  /* Coverage, part 2: every error code the server throws by name is registered. Dynamic
   * codes (built from a variable) all resolve to copy-registry keys, covered by part 1. */
  const root = path.resolve(import.meta.dirname, "../netlify");
  const thrown = new Set();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".mjs")) {
        const src = fs.readFileSync(p, "utf8");
        for (const m of src.matchAll(/new SpillError\("([a-z0-9_.]+)"/g)) thrown.add(m[1]);
        for (const m of src.matchAll(/\bfail\("([a-z0-9_.]+)"/g)) thrown.add(m[1]);
        for (const m of src.matchAll(/\bassert\([^,]+,\s*"([a-z0-9_.]+)"/g)) thrown.add(m[1]);
      }
    }
  };
  walk(root);
  assert.ok(thrown.size > 200, `the scan found the thrown codes (${thrown.size})`);
  for (const c of thrown) assert.ok(errorNumberFor(c), `thrown error ${c} has a registry number`);
});

test("a deliberate error carries the reference, and the log line and audit log carry both halves", async () => {
  const { out: res, lines } = await capturing(() => api("advancement.start", { position: "coordinator" }, { cookie: alex }));
  assert.equal(res.ok, false, JSON.stringify(res));
  assert.equal(res.code, "advancement.not_interested", JSON.stringify(res));
  const m = REF_SHAPE.exec(res.reference || "");
  assert.ok(m, `the body carries a reference: ${res.reference}`);
  assert.equal(Number(m[1]), errorNumberFor("advancement.not_interested"));
  assert.ok(isValidIncidentCode(m[2]), "the incident half passes its own check");

  const logged = errorLines(lines).find((o) => o.code === "advancement.not_interested");
  assert.ok(logged, `one structured log line names the error: ${lines.join(" | ")}`);
  assert.equal(logged.number, `E${errorNumberFor("advancement.not_interested")}`, "the line carries the type half");
  assert.equal(logged.ref, m[2], "the line carries the incident half");
  assert.equal(logged.action, "advancement.start", "the line names the action");
  assert.ok(!JSON.stringify(logged).includes("record your interest"), "the line never carries the error's message");

  // The durable record: the audit log keeps the same reference (written after the answer;
  // give it a moment to land).
  let rows = [];
  for (let i = 0; i < 40 && !rows.length; i++) {
    rows = await sql(`SELECT target_id FROM audit_log WHERE action = 'error.reference' AND target_id = $1`, [res.reference]);
    if (!rows.length) await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(rows.length, 1, "the audit log keeps the reference");
});

test("an unhandled error carries the E900 reference, and its log line carries both halves", async () => {
  const marker = "SPILL-REF-MARKER-5b2c41";
  const { out: res, lines } = await capturing(() => api("coord.case", { caseId: marker }, { cookie: rc }));
  assert.equal(res.ok, false, JSON.stringify(res));
  assert.equal(res.code, "server.error", JSON.stringify(res));
  const m = REF_SHAPE.exec(res.reference || "");
  assert.ok(m, `the body carries a reference: ${res.reference}`);
  assert.equal(m[1], "900");
  assert.ok(isValidIncidentCode(m[2]));
  const logged = errorLines(lines).find((o) => o.code === "server.error");
  assert.ok(logged, "the structured line is there");
  assert.equal(logged.number, "E900");
  assert.equal(logged.ref, m[2]);
  assert.ok(lines.join("\n").includes("unhandled"), "the class-and-code log line still stands");
  assert.ok(!lines.join("\n").includes(marker), "the submitted value is in neither line");
});

test("an unknown path and a refused service call carry references too", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res404 = await handle(new Request("http://localhost:8888/api/no-such-path", { method: "GET" }));
  const body404 = await res404.json();
  assert.equal(res404.status, 404);
  assert.equal(body404.code, "not_found");
  assert.match(body404.reference || "", REF_SHAPE, `the 404 carries a reference: ${body404.reference}`);
  assert.equal(res404.headers.get("x-request-id"), REF_SHAPE.exec(body404.reference)[2], "the header names the same incident");

  const res401 = await handle(new Request("http://localhost:8888/api/service", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "hb.ping" }),
  }));
  const body401 = await res401.json();
  assert.equal(res401.status, 401);
  assert.equal(body401.code, "service.unauthorized");
  assert.match(body401.reference || "", REF_SHAPE, `the 401 carries a reference: ${body401.reference}`);
});

test("a throttled sign-in lands on the sign-in page with the reference on the URL", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  // A fictional Connect, so the sign-in begins (without it, it refuses with config.missing
  // before counting anything) — the same device abuse.test.mjs uses.
  const SSO = { INTRANET_ORIGIN: "http://127.0.0.1:9", INTRANET_SERVICE_KEY_ID: "fictional", INTRANET_SERVICE_SECRET: "f".repeat(64), INTRANET_SSO_SECRET: "s".repeat(64), INTRANET_CLIENT_ID: "badger-spill" };
  Object.assign(process.env, SSO); resetConfig();
  try {
    const from = (p) => handle(new Request(`http://localhost:8888${p}`, { headers: { "x-nf-client-connection-ip": "192.0.2.99" } }));
    let last;
    for (let i = 0; i <= LIMITS["auth.login.ip"].max; i++) last = await from("/api/auth/login?next=/portal/");
    assert.equal(last.status, 303, "a redirect, as before");
    const loc = last.headers.get("location") || "";
    assert.ok(loc.startsWith("/portal/#/signin?error=rate.limited&ref="), `the reference rides the redirect: ${loc}`);
    const ref = decodeURIComponent(loc.split("&ref=")[1] || "");
    const m = REF_SHAPE.exec(ref);
    assert.ok(m && m[1] === "501" && isValidIncidentCode(m[2]), `the carried reference is E501 with a valid incident code: ${ref}`);
  } finally { for (const k of Object.keys(SSO)) delete process.env[k]; resetConfig(); }
});

test("a database failure inside the sign-in exchange names the exchange refusal, never the can't-be-done anchor", async () => {
  const { callbackErrorCode } = await import("../netlify/actions/auth.mjs");
  // A database failure throws a Postgres error whose code is its SQLSTATE — no registry row.
  const dbDown = Object.assign(new Error("the database is not accepting connections"), { code: "57P03" });
  assert.equal(callbackErrorCode(dbDown), "auth.intranet_unavailable");
  const ref = referenceFor(callbackErrorCode(dbDown), 200, newIncidentCode());
  assert.ok(ref.startsWith("E505 · "), `the reference names the exchange refusal (E505): ${ref}`);
  // A named refusal keeps its own code, and a failure with no code names the same refusal.
  assert.equal(callbackErrorCode(Object.assign(new Error("x"), { code: "auth.not_member" })), "auth.not_member");
  assert.equal(callbackErrorCode(new Error("boom")), "auth.intranet_unavailable");
  assert.equal(callbackErrorCode(null), "auth.intranet_unavailable");
});
