/* The console on its own Netlify site (multi-campus Phase 5, W1). The site is
 * the centre's alone: static files from console/site, this function for /api,
 * and its own database at CENTRE_DATABASE_URL. Nothing here is part of a
 * campus instance's deploy — the console publishes separately, by the owner's
 * command, like everything else. */

import { openCentreDb } from "../lib/db.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";

let appPromise = null;
function app() {
  if (!appPromise) {
    appPromise = openCentreDb(process.env).then((db) => buildCentreApp(db));
  }
  return appPromise;
}

export default async (req) => {
  const u = new URL(req.url);
  const headers = {};
  req.headers.forEach((v, k) => { headers[k] = v; });
  const out = await (await app()).handle({
    method: req.method, path: u.pathname, headers,
    bodyText: req.method === "POST" ? await req.text() : "",
    ip: headers["x-nf-client-connection-ip"] || "",
  });
  return new Response(out.bodyText, { status: out.status, headers: out.headers });
};
