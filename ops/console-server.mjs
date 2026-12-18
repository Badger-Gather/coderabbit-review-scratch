#!/usr/bin/env node
/* The centre console, run locally (multi-campus Phase 5, W1).
 *
 *   node ops/console-server.mjs [--port <n>] [--home <dir>]
 *
 * Serves the console on loopback only — the same discipline the instance
 * server was held to in Phase 3's verification: the console holds the
 * centre's registry and issues its instructions, so it is never exposed on a
 * network interface by this runner. The production shape is the console's own
 * Netlify site (console/netlify.toml + console/functions/api.mjs) over TLS.
 *
 * The console home (default ~/.spill-centre, or CONSOLE_HOME) holds the
 * database directory and the admin credential files — all outside the
 * repository. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { openConsoleDb } from "../console/lib/db.mjs";
import { buildConsoleApp } from "../console/lib/server-app.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const port = Number(opt("--port", process.env.CONSOLE_PORT || 8920));
const home = path.resolve(opt("--home", process.env.CONSOLE_HOME || path.join(os.homedir(), ".spill-centre")));
fs.mkdirSync(home, { recursive: true });

const db = await openConsoleDb({ ...process.env, CONSOLE_DB_DIR: process.env.CONSOLE_DB_DIR || path.join(home, "db") });
const app = buildConsoleApp(db);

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
