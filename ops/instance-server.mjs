#!/usr/bin/env node
/* The local runtime for a provisioned instance (multi-campus Phase 3, W1).
 *
 *   node ops/instance-server.mjs --env <instance.env> [--port <n>] [--site=site|dist]
 *
 * ops/provision-campus.mjs --target local writes the env file; this server runs the
 * instance from it: the real router, the instance's own database (PGlite at the path
 * the env names), the mail sink, and the worker's cadence — and nothing else. Unlike
 * ops/dev-server.mjs it seeds no fixtures, starts no fake intranet and offers no
 * development sign-in: a provisioned instance starts empty, exactly as a campus's
 * does, so a setup walkthrough here proves the real first run. It refuses to start
 * with SPILL_ENV=production (a local instance is a proof instance; production runs
 * on Netlify). Env values are read from the file and never printed.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { infoPageForPath } from "../site/shared/pages.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const argOf = (name) => {
  const eq = process.argv.find((x) => x.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : null;
};
const ENV_FILE = argOf("env") || process.env.INSTANCE_ENV || "";
if (!ENV_FILE || !fs.existsSync(ENV_FILE)) { console.error("instance-server: --env <file> is required and must exist"); process.exit(1); }

/* The env file is the instance's own: KEY=VALUE lines written by provisioning
 * (mode 0600). It is authoritative for this process — set every key it names. */
for (const line of fs.readFileSync(ENV_FILE, "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 1) continue;
  process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
}
if (process.env.SPILL_ENV === "production") { console.error("instance-server: refusing SPILL_ENV=production — a local instance is a proof instance"); process.exit(1); }

const PORT = Number(argOf("port") || process.env.PORT || 8910);
const SITE = path.resolve(ROOT, (process.argv.find((a) => a.startsWith("--site=")) || "--site=site").slice(7));
if (!fs.existsSync(path.join(SITE, "index.html"))) { console.error(`instance-server: no site to serve in ${SITE}`); process.exit(1); }
const INSTANCE_DIR = path.dirname(path.resolve(ENV_FILE));

await import("../netlify/lib/domain/assignments.mjs");
await import("../netlify/lib/domain/packages.mjs");
await import("../netlify/lib/domain/practice.mjs");
await import("../netlify/lib/domain/applicants.mjs");
const { handle } = await import("../netlify/lib/router.mjs");
const { drainSink, runAll } = await import("../netlify/lib/domain/worker.mjs");

/* ---- the mail sink: everything the instance "sends" lands here as a file ---- */
const mailDir = path.join(INSTANCE_DIR, "mailbox");
fs.mkdirSync(mailDir, { recursive: true });
const sink = { deliver: async (m) => fs.writeFileSync(path.join(mailDir, `${Date.now()}-${m.id}.json`), JSON.stringify({ ...m, deliveredAt: new Date().toISOString() }, null, 2)) };
setInterval(() => { drainSink(sink).catch((e) => console.error("sink:", e.message)); }, 2000);
setInterval(() => { runAll({ only: ["expireLeases", "reminders", "notices", "housekeeping", "tombstones", "accounts", "photos", "resources", "readiness", "training", "centralDisable"] }).catch((e) => console.error("worker:", e.message)); }, 60000);

/* ---- static files (the dev server's table and rewrites, unchanged) ---- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
const PORTAL_CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";

function serveFile(res, file, extraHeaders = {}) {
  const type = TYPES[path.extname(file)] || "application/octet-stream";
  res.writeHead(200, { "content-type": type, "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "cache-control": "no-cache", ...extraHeaders });
  fs.createReadStream(file).pipe(res);
}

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
    let rel = decodeURIComponent(u.pathname);
    if (rel === "/how" || rel.startsWith("/how/")) { res.writeHead(301, { location: "/how-it-works/" }); return res.end(); }
    if (rel.startsWith("/portal")) rel = rel === "/portal" || rel === "/portal/" || !path.extname(rel) ? "/portal/index.html" : rel;
    if (rel.startsWith("/response")) rel = rel === "/response" || rel === "/response/" || !path.extname(rel) ? "/response/index.html" : rel;
    if (rel === "/apply" || rel === "/apply/") rel = "/apply/index.html";
    if (rel === "/join" || rel === "/join/") rel = "/join/index.html";
    if (rel === "/status" || rel === "/status/") rel = "/status/index.html";
    if (rel === "/platform" || rel === "/platform/") rel = "/platform/index.html";
    if (rel === "/") rel = "/index.html";
    if (infoPageForPath(rel)) rel = "/info/index.html";
    const file = path.normalize(path.join(SITE, rel));
    if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("not found"); }
    const extra = rel.startsWith("/response/") || rel.startsWith("/portal/") || rel.startsWith("/join/") || rel.startsWith("/platform/") ? { "referrer-policy": "no-referrer", "x-robots-tag": "noindex" } : {};
    if (rel.startsWith("/portal/")) extra["content-security-policy"] = PORTAL_CSP;
    serveFile(res, file, extra);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "content-type": "text/plain" });
    res.end("instance server error");
  }
});

/* Loopback only (Phase 3 security verification, S1): a proof instance holds a
 * real master account and real keys; it is never served to the network. */
server.listen(PORT, "127.0.0.1", () => {
  console.log(`SPILL instance (local proof) → http://localhost:${PORT}/`);
  console.log(`  portal: http://localhost:${PORT}/portal/   admin sign-in: http://localhost:${PORT}/portal/a   mail sink: ${mailDir}`);
});
