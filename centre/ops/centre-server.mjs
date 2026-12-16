#!/usr/bin/env node
/* The centre console, run locally (Connect multi-organisation Phase 5).
 *
 *   node centre/ops/centre-server.mjs [--port <n>] [--home <dir>]
 *
 * Serves the console on loopback only: the console holds the centre's
 * registry and issues its instructions, so it is never exposed on a
 * network interface by this runner. The production shape is the console's
 * own Netlify site (centre/netlify.toml + centre/functions/api.mjs).
 *
 * The centre home (default ~/.connect-centre, or CENTRE_HOME) holds the
 * database directory and the admin credential files — all outside the
 * repository. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { openCentreDb } from "../lib/db.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";
import { centreHome } from "./centre-key.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const port = Number(opt("--port", process.env.CENTRE_PORT || 8921));
const home = centreHome(opt("--home", null));
fs.mkdirSync(home, { recursive: true });

const db = await openCentreDb({ ...process.env, CENTRE_DB_DIR: process.env.CENTRE_DB_DIR || path.join(home, "db") });
const app = buildCentreApp(db);

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const u = new URL(req.url, "http://localhost");
  const out = await app.handle({
    method: req.method, path: u.pathname,
    headers: req.headers, bodyText: Buffer.concat(chunks).toString("utf8"),
    ip: req.socket.remoteAddress || "",
  });
  res.writeHead(out.status, out.headers);
  res.end(out.bodyText);
});
server.listen(port, "127.0.0.1", () => {
  console.log(`centre console: http://localhost:${port} (home ${home}, database ${db.kind})`);
});
