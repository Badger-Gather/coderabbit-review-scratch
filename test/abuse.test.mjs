/* Abuse resistance (X Queue 3, 25 October 2026). Each gap found by the audit, shown and closed:
 *   · a body sent without a length was read to its end before its size was checked, so a flood of endless bodies held
 *     memory and time; now reading stops at the limit;
 *   · the public reads an outsider can vary at will (a resource search, an asset address) each reached the database
 *     uncounted, so made-up queries got past the CDN's cache for free; now a generous per-network bucket counts them;
 *   · a throttled answer said when to try again only in its body; now it carries Retry-After too, and still names
 *     nothing about the record asked for;
 *   · in production the network address fell back to X-Forwarded-For, which the sender writes, so a script could buy a
 *     fresh allowance per request if Netlify's own header were ever absent; production now reads Netlify's only.
 * Legitimate use is tested beside each: many people behind one campus address, several tabs, the sign-in round trip. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql } from "./helpers.mjs";

const ORIGIN = "http://localhost:8888";
let db, handle;
before(async () => { db = await freshDatabase(); ({ handle } = await loadApp()); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const from = (path, ip) => handle(new Request(`${ORIGIN}${path}`, { headers: { "x-nf-client-connection-ip": ip } }));

test("a body with no length stops being read at the limit, and is refused as too large", async () => {
  const { UPLOAD_LIMIT } = await import("../netlify/lib/http.mjs");
  let pulled = 0;
  const chunk = new Uint8Array(64 * 1024).fill(0x20);
  const endless = new ReadableStream({ pull(c) { pulled += chunk.length; c.enqueue(chunk); if (pulled > 64 * 1024 * 1024) c.close(); } });
  const res = await handle(new Request(`${ORIGIN}/api`, {
    method: "POST", body: endless, duplex: "half",
    headers: { "content-type": "application/json", "x-spill-request": "1", origin: ORIGIN, "sec-fetch-site": "same-origin" },
  }));
  assert.equal(res.status, 413);
  assert.equal((await res.json()).code, "request.too_large");
  assert.ok(pulled <= UPLOAD_LIMIT + 4 * chunk.length, `read ${pulled} bytes of an endless body; the limit is ${UPLOAD_LIMIT}`);
});

test("made-up resource searches and asset addresses are counted per network; one campus address searching normally is not refused", async () => {
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  const rule = LIMITS["public.read.ip"];
  assert.ok(rule && rule.max >= 300, "a generous allowance: a whole campus behind one address");
  // Ordinary use: two hundred people behind one address each search once.
  for (let i = 0; i < 200; i++) assert.equal((await from(`/api/public/resources?q=word${i}`, "192.0.2.10")).status, 200, `search ${i}`);
  // A script walking made-up queries and asset ids from one address runs into the bucket.
  let refused = null;
  for (let i = 0; i < rule.max + 5 && !refused; i++) {
    const r = i % 2 ? await from(`/api/public/resources?q=junk${i}`, "198.51.100.7") : await from(`/api/public/asset/${String(i).padStart(64, "0")}`, "198.51.100.7");
    if (r.status === 429) refused = r;
  }
  assert.ok(refused, "the flood was refused");
  const body = await refused.json();
  assert.equal(body.code, "rate.limited");
  assert.ok(Number(refused.headers.get("retry-after")) > 0, "says when to try again");
  // Another network is untouched.
  assert.equal((await from(`/api/public/resources?q=fresh`, "203.0.113.9")).status, 200);
});

test("a throttled lost-link answer carries Retry-After and the same words whether or not the address has a SPILL", async () => {
  const post = (body, ip) => handle(new Request(`${ORIGIN}/api`, { method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-spill-request": "1", origin: ORIGIN, "sec-fetch-site": "same-origin", "x-nf-client-connection-ip": ip } }));
  const answers = [];
  for (const [email, ip] of [["fictional.nobody@wisc.edu", "192.0.2.50"], ["fictional.someone@wisc.edu", "192.0.2.51"]]) {
    let last;
    for (let i = 0; i < 8; i++) last = await post({ action: "recipient.lost", email, captchaToken: "ok" }, ip);
    answers.push({ status: last.status, retryAfter: last.headers.get("retry-after"), body: await last.json() });
  }
  for (const a of answers) { assert.equal(a.status, 429); assert.equal(a.body.code, "rate.limited"); assert.ok(Number(a.retryAfter) > 0, "Retry-After"); }
  assert.deepEqual(Object.keys(answers[0].body).sort(), Object.keys(answers[1].body).sort());
  assert.equal(answers[0].body.message, answers[1].body.message);
});

test("several tabs and a busy coordinator stay well inside the signed-in read allowance", async () => {
  const cookie = await sessionFor("jordan.rivera@example.org");
  for (let i = 0; i < 60; i++) assert.equal((await api("me", {}, { cookie })).ok, true, `read ${i}`);
});

test("in production the network address is Netlify's header alone: X-Forwarded-For, which the sender writes, is never read", async () => {
  const { clientIp } = await import("../netlify/lib/http.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  const req = (h) => new Request(`${ORIGIN}/api`, { headers: h });
  const was = process.env.SPILL_ENV;
  try {
    process.env.SPILL_ENV = "production"; resetConfig();
    assert.equal(clientIp(req({ "x-forwarded-for": "203.0.113.77, 10.0.0.1" })), "");
    assert.equal(clientIp(req({ "x-nf-client-connection-ip": "192.0.2.5", "x-forwarded-for": "203.0.113.77" })), "192.0.2.5");
  } finally { process.env.SPILL_ENV = was; resetConfig(); }
  // Off Netlify (the dev server, tests) the forwarded address still serves.
  assert.equal(clientIp(req({ "x-forwarded-for": "203.0.113.77, 10.0.0.1" })), "203.0.113.77");
});

test("a throttled sign-in leg lands on the sign-in page with a retry message, never a page of JSON", async () => {
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  // A fictional Connect, so the sign-in begins (without it, it refuses with config.missing before counting anything).
  const SSO = { INTRANET_ORIGIN: "http://127.0.0.1:9", INTRANET_SERVICE_KEY_ID: "fictional", INTRANET_SERVICE_SECRET: "f".repeat(64), INTRANET_SSO_SECRET: "s".repeat(64), INTRANET_CLIENT_ID: "badger-spill" };
  Object.assign(process.env, SSO); resetConfig();
  try {
    for (const [path, rule] of [["/api/auth/login?next=/portal/", "auth.login.ip"], ["/api/auth/callback?state=x&code=y", "auth.callback.ip"]]) {
      let last;
      for (let i = 0; i <= LIMITS[rule].max; i++) last = await from(path, "192.0.2.77");
      assert.equal(last.status, 303, `${path} answers with a redirect`);
      assert.match(last.headers.get("location"), /^\/portal\/#\/signin\?error=rate\.limited&ref=E501%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/,
        "the sign-in page's address names the error and carries its reference (the error-reference scheme, 4 December 2026)");
      assert.ok(Number(last.headers.get("retry-after")) > 0);
      assert.equal(last.headers.get("cache-control"), "no-store");
    }
  } finally { for (const k of Object.keys(SSO)) delete process.env[k]; resetConfig(); }
});

test("requests that never pass the CAPTCHA can't spend the site-wide intake, application, alumni or bug-report budget", async () => {
  const { setSettingRaw } = await import("./helpers.mjs");
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  await setSettingRaw("intake.enabled", true); await setSettingRaw("applications.open", true);
  const MSG = "A fictional message long enough to be a SPILL, about feeling far from home this term.";
  const cases = [
    ["intake.submit", "intake.global", { email: "fictional.flood@wisc.edu", message: MSG }],
    ["alumni.signup", "alumni.global", { name: "Fictional Alum", email: "fictional.alum@example.org", year: "2020" }],
    ["bug.report", "bug.global", { page: "/", words: "A fictional bug report." }],
    ["apply.submit", "apply.global", { answers: {} }],   // refused for its answers before the CAPTCHA, as a flood would be
  ];
  let net = 0;
  for (const [action, bucket, body] of cases) {
    // A botnet: many addresses, each under its own limit, none solving the CAPTCHA, more requests than the shared budget.
    const per = Math.max(1, Math.floor(LIMITS[action.replace(/\..*/, "") === "intake" ? "intake.ip" : `${action.split(".")[0]}.ip`].max / 2));
    let sent = 0;
    while (sent <= LIMITS[bucket].max) {
      net++;
      for (let i = 0; i < per && sent <= LIMITS[bucket].max; i++, sent++) {
        const r = await api(action, { ...body, captchaToken: "fail" }, { headers: { "x-nf-client-connection-ip": `10.${(net >> 8) & 255}.${net & 255}.9` } });
        assert.notEqual(r.status, 429, `${action}: an unsolved request ${sent} was throttled by the shared budget`);
      }
    }
    const spent = async () => Number((await sql(`SELECT COALESCE(SUM(count), 0) AS n FROM rate_buckets WHERE bucket = $1`, [`${bucket}:all`]))[0].n);
    assert.equal(await spent(), 0, `${action}: nothing unsolved spent the shared budget`);
    if (action === "apply.submit") continue;
    // A real person, from a fresh address, still gets through, and is what the shared budget counts.
    const real = await api(action, { ...body, captchaToken: "ok" }, { headers: { "x-nf-client-connection-ip": "203.0.113.200" } });
    assert.notEqual(real.code, "rate.limited", `${action}: a real request was refused because of the flood`);
    assert.equal(await spent(), 1, `${action}: the passed request is counted once`);
  }
});

test("the application form's read, never cached, is counted in the same per-network bucket", async () => {
  const n = async () => Number((await sql(`SELECT COALESCE(SUM(count), 0) AS n FROM rate_buckets WHERE bucket LIKE 'public.read.ip:%'`))[0].n);
  const before = await n();
  assert.equal((await from("/api/public/apply", "192.0.2.88")).status, 200);
  assert.equal(await n(), before + 1);
});
