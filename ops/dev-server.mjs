#!/usr/bin/env node
/* npm run dev — the whole site on one machine with fictional data.
 *
 *   http://localhost:8888/            homepage (intake with a stand-in CAPTCHA)
 *   http://localhost:8888/portal/     portal; sign in through the fake intranet or the dev picker
 *   http://localhost:8888/dev/mail    every email the system "sent" (a local sink — nothing leaves)
 *
 * Database: PGlite in .local/devdb (delete the folder or pass --fresh to start over). Secrets: random
 * development keys in .local/dev-keys.json. None of this can run with SPILL_ENV=production.
 *
 * --site=dist serves the built site (npm run build › ops/artifact.mjs) instead of site/, to run the checks against what
 * a deploy publishes; the server code is the same either way.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";
import { infoPageForPath } from "../site/shared/pages.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SITE = path.resolve(ROOT, (process.argv.find((a) => a.startsWith("--site=")) || "--site=site").slice(7));
if (!fs.existsSync(path.join(SITE, "index.html"))) { console.error(`no site to serve in ${SITE} (npm run build writes dist/)`); process.exit(1); }
const LOCAL = path.join(ROOT, ".local");
const PORT = Number(process.env.PORT || 8888);
const FAKE_INTRANET_PORT = Number(process.env.FAKE_INTRANET_PORT || 8899);
const fresh = process.argv.includes("--fresh");
const memory = process.argv.includes("--memory");

fs.mkdirSync(LOCAL, { recursive: true });
if (fresh) fs.rmSync(path.join(LOCAL, "devdb"), { recursive: true, force: true });
const keysFile = path.join(LOCAL, "dev-keys.json");
let keys;
try { keys = JSON.parse(fs.readFileSync(keysFile, "utf8")); } catch {
  const k = () => crypto.randomBytes(32).toString("base64");
  keys = { enc: k(), mac: k(), rate: crypto.randomBytes(32).toString("hex"), intranetService: crypto.randomBytes(32).toString("hex"),
    sso: crypto.randomBytes(32).toString("hex"), sync: crypto.randomBytes(32).toString("hex"), mail: crypto.randomBytes(32).toString("hex"), identity: crypto.randomBytes(32).toString("hex") };
  fs.writeFileSync(keysFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
}

if (process.env.SPILL_ENV === "production") { console.error("refusing to run the dev server with SPILL_ENV=production"); process.exit(1); }
Object.assign(process.env, {
  SPILL_ENV: "development", SPILL_DEV_LOGIN: "1", SPILL_LOCAL_DB: "pglite", SPILL_SITE_ORIGIN: `http://localhost:${PORT}`,
  SPILL_IDENTITY_ENC_KEYS: `dev1:${keys.enc}`, SPILL_IDENTITY_ENC_ACTIVE: "dev1", SPILL_SUBMITTER_HMAC_KEYS: `dev1:${keys.mac}`, SPILL_SUBMITTER_HMAC_ACTIVE: "dev1",
  SPILL_RATE_KEY: keys.rate, TURNSTILE_SITE_KEY: "1x00000000000000000000AA", TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  SPILL_INTAKE_ENABLED: "1", SPILL_SENDING_ENABLED: "1", SPILL_MAIL_TRANSPORT: "sink",
  SPILL_SERVICE_KEYS: JSON.stringify({ "dev-sync": { secret: keys.sync, scopes: ["ops:sync", "ops:readiness", "practice:command", "membership:command"] },
    "dev-mail": { secret: keys.mail, scopes: ["mail:transport"] }, "dev-identity": { secret: keys.identity, scopes: ["identity:sync"] } }),
  // A fictional master admin for /portal/a on this machine only (the dev server refuses production).
  SPILL_MASTER_ADMINS: process.env.SPILL_MASTER_ADMINS || "dev.master@example.org",
  SPILL_DEV_MASTER_PASSWORD: process.env.SPILL_DEV_MASTER_PASSWORD || "dev-master-password",
});
if (!memory) process.env.SPILL_LOCAL_DB_PATH = path.join(LOCAL, "devdb");

/* The fake intranet (ops/fake-intranet.mjs) lets the real sign-in round trip run locally. */
let fakeIntranet = null;
if (fs.existsSync(path.join(ROOT, "ops", "fake-intranet.mjs"))) {
  try {
    const { startFakeIntranet, fictionalPhoto } = await import("./fake-intranet.mjs");
    const { FIXTURE_PEOPLE, FIXTURE_RESOURCES, fixtureTrainingEvents } = await import("./fixtures.mjs");
    // Two in three fictional people have a Connect photo (a drawn silhouette), so both kinds of avatar show.
    const people = FIXTURE_PEOPLE.map((p, i) => (i % 3 === 2 ? p : { ...p, photo: fictionalPhoto(i) }));
    fakeIntranet = await startFakeIntranet({
      port: FAKE_INTRANET_PORT, people, resources: FIXTURE_RESOURCES, training: fixtureTrainingEvents,
      serviceKeys: { "dev-intranet": { secret: keys.intranetService } }, ssoSecret: keys.sso,
      clients: { "badger-spill": { redirect: `http://localhost:${PORT}/api/auth/callback` } },
    });
    Object.assign(process.env, { INTRANET_ORIGIN: fakeIntranet.url, INTRANET_SERVICE_KEY_ID: "dev-intranet", INTRANET_SERVICE_SECRET: keys.intranetService, INTRANET_SSO_SECRET: keys.sso });
  } catch (e) {
    console.warn("fake intranet not started:", e.message);
  }
}

await import("../netlify/lib/domain/assignments.mjs");
await import("../netlify/lib/domain/packages.mjs");
await import("../netlify/lib/domain/practice.mjs");
await import("../netlify/lib/domain/applicants.mjs");
const { handle } = await import("../netlify/lib/router.mjs");
const { tx, q } = await import("../netlify/lib/db.mjs");
const { drainSink, runAll } = await import("../netlify/lib/domain/worker.mjs");
const { seedFixtures } = await import("./fixtures.mjs");

const seeded = (await q(`SELECT COUNT(*)::int AS n FROM people`)).rows[0].n > 0;
if (!seeded) {
  await tx((db) => seedFixtures(db));
  await q(`UPDATE settings SET value = 'true' WHERE key = 'intake.enabled'`);
  await q(`UPDATE settings SET value = '"live"' WHERE key = 'mail.mode'`);
  await q(`INSERT INTO settings (key, value) VALUES ('applications.open', 'true') ON CONFLICT (key) DO UPDATE SET value = 'true'`);
  await q(`UPDATE settings SET value = '[{"key":"dev-tester","email":"fictional.tester@badgersupports.org","label":"Development test inbox (fictional; the sink delivers nowhere)"}]' WHERE key = 'mail.test_recipients'`);
  console.log("seeded fictional fixtures");
}

/* The dev master account's row, seeded the way the product makes one — a row holding the hash
 * of the password the tutorial scripts type (SPILL_DEV_MASTER_PASSWORD above). There is no
 * starting password any more (28 November 2026): a real first sign-in is an activation with an
 * operator's one-time code (ops/master-code.mjs), and the dev server seeds the row directly so
 * the tutorials sign in through the product's own door. */
{
  const { hashPassword } = await import("../netlify/lib/master.mjs");
  const devHash = hashPassword(process.env.SPILL_DEV_MASTER_PASSWORD || "dev-master-password");
  for (const name of String(process.env.SPILL_MASTER_ADMINS || "").split(",").map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean)) {
    await q(`INSERT INTO master_accounts (account, password_hash) VALUES ($1, $2) ON CONFLICT (account) DO NOTHING`, [name.toLowerCase(), devHash]);
  }
}

// The training sessions the apply form offers, from the fake intranet, without waiting a minute for the worker.
await runAll({ only: ["training"] }).catch((e) => console.error("training:", e.message));
// Connect profile photos straight away too, rather than at the first worker minute.
await runAll({ only: ["accounts", "photos"] }).catch((e) => console.error("photos:", e.message));

/* ---- the mail sink ---- */
const mailDir = path.join(LOCAL, "mailbox");
fs.mkdirSync(mailDir, { recursive: true });
const sink = { deliver: async (m) => fs.writeFileSync(path.join(mailDir, `${Date.now()}-${m.id}.json`), JSON.stringify({ ...m, deliveredAt: new Date().toISOString() }, null, 2)) };
setInterval(() => { drainSink(sink).catch((e) => console.error("sink:", e.message)); }, 2000);
setInterval(() => { runAll({ only: ["expireLeases", "reminders", "expiry", "notices", "housekeeping", "tombstones", "accounts", "photos", "resources", "readiness", "training"] }).catch((e) => console.error("worker:", e.message)); }, 60000);

/* ---- static files ---- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
// The portal's own, as netlify.toml has it: a Connect photo given as a link shows from its https address.
const PORTAL_CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
// The embed page's, as netlify.toml has it: the one page another site may frame, so its CSP trades
// frame-ancestors 'none' for *, and the page is never cached.
const EMBED_CSP = CSP.replace("frame-ancestors 'none'", "frame-ancestors *");

function serveFile(res, file, extraHeaders = {}) {
  const type = TYPES[path.extname(file)] || "application/octet-stream";
  res.writeHead(200, { "content-type": type, "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "cache-control": "no-cache", ...extraHeaders });
  fs.createReadStream(file).pipe(res);
}

function mailIndex(res) {
  const files = fs.readdirSync(mailDir).filter((f) => f.endsWith(".json")).sort().reverse().slice(0, 200);
  const rows = files.map((f) => { const m = JSON.parse(fs.readFileSync(path.join(mailDir, f), "utf8")); return `<tr><td>${m.deliveredAt}</td><td>${esc(m.to)}</td><td><a href="/dev/mail/${encodeURIComponent(f)}">${esc(m.subject)}</a></td><td>${m.isTest ? "test" : ""}</td></tr>`; }).join("");
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset=utf-8><title>Dev mailbox</title><style>body{font-family:system-ui;margin:24px}td,th{padding:6px 10px;border-bottom:1px solid #ddd;text-align:left}</style><h1>Development mail sink</h1><p>Nothing here left this machine. Newest first.</p><table><tr><th>Delivered</th><th>To</th><th>Subject</th><th></th></tr>${rows}</table>`);
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const r = await handle(new Request(u.toString(), { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }));
      const out = {};
      r.headers.forEach((v, k) => { if (k !== "set-cookie") out[k] = v; });
      const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
      if (cookies.length) out["set-cookie"] = cookies;
      res.writeHead(r.status, out);
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    if (u.pathname === "/dev/mail") return mailIndex(res);
    if (u.pathname.startsWith("/dev/mail/")) {
      const f = path.join(mailDir, path.basename(decodeURIComponent(u.pathname.slice(10))));
      const m = JSON.parse(fs.readFileSync(f, "utf8"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(`<!doctype html><meta charset=utf-8><title>${esc(m.subject)}</title><body style="margin:0;font-family:system-ui"><div style="padding:12px 18px;background:#2a374b;color:#fff"><b>To:</b> ${esc(m.to)} · <b>Subject:</b> ${esc(m.subject)} · <a style="color:#fff" href="/dev/mail">back</a></div><iframe title="HTML version" sandbox srcdoc="${esc(m.html)}" style="width:100%;height:70vh;border:0"></iframe><h3 style="padding:0 18px">Plain-text version</h3><pre style="white-space:pre-wrap;padding:0 18px">${esc(m.text)}</pre></body>`);
    }
    let rel = decodeURIComponent(u.pathname);
    if (rel === "/how" || rel.startsWith("/how/")) { res.writeHead(301, { location: "/how-it-works/" }); return res.end(); }   // netlify.toml does the same
    if (rel.startsWith("/portal")) rel = rel === "/portal" || rel === "/portal/" || !path.extname(rel) ? "/portal/index.html" : rel;
    if (rel.startsWith("/response")) rel = rel === "/response" || rel === "/response/" || !path.extname(rel) ? "/response/index.html" : rel;
    if (rel === "/apply" || rel === "/apply/") rel = "/apply/index.html";
    if (rel === "/join" || rel === "/join/") rel = "/join/index.html";
    if (rel === "/status" || rel === "/status/") rel = "/status/index.html";
    if (rel === "/platform" || rel === "/platform/") rel = "/platform/index.html";
    if (rel === "/embed" || rel === "/embed/") rel = "/embed/index.html";
    if (rel === "/") rel = "/index.html";
    if (infoPageForPath(rel)) rel = "/info/index.html";   // the information pages share one template (netlify.toml does the same)
    const file = path.normalize(path.join(SITE, rel));
    if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("not found"); }
    const extra = rel.startsWith("/response/") || rel.startsWith("/portal/") || rel.startsWith("/join/") || rel.startsWith("/platform/") ? { "referrer-policy": "no-referrer", "x-robots-tag": "noindex" } : {};
    if (rel.startsWith("/portal/")) extra["content-security-policy"] = PORTAL_CSP;
    if (rel.startsWith("/embed/")) { extra["content-security-policy"] = EMBED_CSP; extra["cache-control"] = "no-store"; }
    serveFile(res, file, extra);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "content-type": "text/plain" });
    res.end("dev server error");
  }
});

server.listen(PORT, () => {
  console.log(`Badger SPILL (development, fictional data) → http://localhost:${PORT}/${SITE === path.join(ROOT, "site") ? "" : `   serving ${path.relative(ROOT, SITE)}/`}`);
  console.log(`  portal: http://localhost:${PORT}/portal/   mail sink: http://localhost:${PORT}/dev/mail`);
  console.log(`  admin sign-in: http://localhost:${PORT}/portal/a   (fictional account dev.master@example.org, password dev-master-password, unless set in your environment)`);
  console.log(fakeIntranet ? `  fake intranet sign-in: ${fakeIntranet.url}/spill-sso.html` : "  fake intranet not available — use the development sign-in picker");
});
