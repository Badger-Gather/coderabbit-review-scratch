/* Test harness: a fresh database per test file, fictional fixtures, signed service calls, a mail
 * sink, and an HTTP-level `api()` that goes through the real router (CSRF header, sessions, caps). */

import crypto from "node:crypto";
import pg from "pg";

const KEY = () => crypto.randomBytes(32).toString("base64");
export const SERVICE = {
  sync: { id: "sync-test", secret: crypto.randomBytes(32).toString("hex"), scopes: ["ops:sync", "ops:readiness", "practice:command", "membership:command"] },
  mail: { id: "mail-test", secret: crypto.randomBytes(32).toString("hex"), scopes: ["mail:transport"] },
  identity: { id: "identity-test", secret: crypto.randomBytes(32).toString("hex"), scopes: ["identity:sync"] },
  files: { id: "files-test", secret: crypto.randomBytes(32).toString("hex"), scopes: ["ops:files"] },
};

export function setTestEnv(extra = {}) {
  Object.assign(process.env, {
    SPILL_ENV: "test",
    SPILL_SITE_ORIGIN: "http://localhost:8888",
    SPILL_IDENTITY_ENC_KEYS: `k1:${KEY()}`, SPILL_IDENTITY_ENC_ACTIVE: "k1",
    SPILL_SUBMITTER_HMAC_KEYS: `h1:${KEY()}`, SPILL_SUBMITTER_HMAC_ACTIVE: "h1",
    SPILL_RATE_KEY: crypto.randomBytes(32).toString("hex"),
    TURNSTILE_SITE_KEY: "test-site-key", TURNSTILE_SECRET_KEY: "test-secret",
    SPILL_INTAKE_ENABLED: "1", SPILL_SENDING_ENABLED: "1",
    SPILL_SERVICE_KEYS: JSON.stringify(Object.fromEntries(Object.values(SERVICE).map((k) => [k.id, { secret: k.secret, scopes: k.scopes }]))),
    APPS_SCRIPT_OAUTH_CLIENT_IDS: "test-client.apps.googleusercontent.com",
    ...extra,
  });
}

// pg-pool removes idle clients before their sockets finish closing. Await their public end events before
// dropping a temporary database, so DROP ... FORCE cannot interrupt an otherwise successful cleanup.
export function poolCloser(pool) {
  const connections=new Set();
  pool.on("connect",client=>{
    const ended=new Promise(resolve=>client.once("end",resolve));
    connections.add(ended);ended.then(()=>connections.delete(ended));
  });
  return async()=>{await pool.end();await Promise.all([...connections]);};
}

let adminPool = null,endAdmin = null;
export async function freshDatabase() {
  setTestEnv();
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  resetConfig();
  const db = await import("../netlify/lib/db.mjs");
  if (process.env.SPILL_TEST_PG) {
    if(!adminPool) {
      adminPool=new pg.Pool({ connectionString: process.env.SPILL_TEST_PG, max: 2 });
      endAdmin=poolCloser(adminPool);
    }
    const name = `spill_${crypto.randomBytes(6).toString("hex")}`;
    // ops/test.mjs migrates one template database; a copy of it is already migrated. Without one, migrate this one.
    const template = process.env.SPILL_TEST_TEMPLATE;
    await adminPool.query(template ? `CREATE DATABASE ${name} TEMPLATE ${template}` : `CREATE DATABASE ${name}`);
    const pool = new pg.Pool({ connectionString: process.env.SPILL_TEST_PG.replace(/\/postgres$/, `/${name}`), max: 8 });
    const endPool=poolCloser(pool);
    const adapter = db.makePgAdapter(pool);
    if (!template) await db.migrate(adapter);
    db.useAdapter(adapter);
    return { adapter, pool, name, async close() { await endPool(); await adminPool.query(`DROP DATABASE ${name} WITH (FORCE)`); } };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const p = new PGlite({ extensions: { pg_trgm } });
  await p.waitReady;
  const adapter = db.makePgliteAdapter(p);
  await db.migrate(adapter);
  db.useAdapter(adapter);
  return { adapter, async close() { await p.close(); } };
}

export async function closeAdmin() {
  if (adminPool) { await endAdmin(); adminPool = null; endAdmin = null; }
}

/* Load every module that registers mail hooks, like the deployed function does. */
export async function loadApp() {
  await import("../netlify/lib/domain/assignments.mjs");
  await import("../netlify/lib/domain/packages.mjs");
  await import("../netlify/lib/domain/practice.mjs");
  await import("../netlify/lib/domain/applicants.mjs");
  const captcha = await import("../netlify/lib/captcha.mjs");
  captcha.setCaptchaFetch(async (url, opts) => ({ json: async () => ({ success: String(opts.body.get("response")) !== "fail" }) }));
  return import("../netlify/lib/router.mjs");
}

export async function seed() {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFixtures } = await import("../ops/fixtures.mjs");
  return tx((db) => seedFixtures(db));
}

/* Seed a master admin account's row the way the product makes one — a row holding the hash of
 * the given password — so a test signs in through auth.master itself, the product's own door.
 * There is no starting password to set any more (28 November 2026): a real first sign-in is an
 * activation with an operator's code (test/master-codes.test.mjs covers it end to end), and the
 * account name must also be listed in SPILL_MASTER_ADMINS, as in production. */
export async function seedMasterAccount(account, password) {
  const { hashPassword } = await import("../netlify/lib/master.mjs");
  await sql(`INSERT INTO master_accounts (account, password_hash) VALUES ($1, $2)
             ON CONFLICT (account) DO UPDATE SET password_hash = EXCLUDED.password_hash`, [account, hashPassword(password)]);
}

export async function sql(text, params = []) {
  const { q } = await import("../netlify/lib/db.mjs");
  return (await q(text, params)).rows;
}

export async function setSettingRaw(key, value) {
  await sql(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
}

const ORIGIN = "http://localhost:8888";

export async function api(action, body = {}, { cookie = "", headers = {} } = {}) {
  const { handle } = await import("../netlify/lib/router.mjs");
  const req = new Request(`${ORIGIN}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-spill-request": "1", origin: ORIGIN, "sec-fetch-site": "same-origin", cookie, ...headers },
    body: JSON.stringify({ action, ...body }),
  });
  const res = await handle(req);
  const json = await res.json();
  return { status: res.status, ...json, setCookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
}

export async function get(path, { cookie = "" } = {}) {
  const { handle } = await import("../netlify/lib/router.mjs");
  return handle(new Request(`${ORIGIN}${path}`, { headers: { cookie } }));
}

export async function sessionFor(email) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { createStaffSession } = await import("../netlify/lib/sessions.mjs");
  const p = (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email.toLowerCase()]))[0];
  if (!p) throw new Error(`no fixture ${email}`);
  const s = await tx((db) => createStaffSession(db, p.id));
  return `__Host-spill_staff=${encodeURIComponent(s.token)}`;
}

export async function service(op, body = {}, key = SERVICE.sync, { tamper = false, nonce } = {}) {
  const { handle } = await import("../netlify/lib/router.mjs");
  const { signHeaders } = await import("../netlify/lib/service-auth.mjs");
  const raw = JSON.stringify({ op, ...body });
  const h = signHeaders({ keyId: key.id, secret: key.secret, path: "/api/service", body: raw });
  if (nonce) h["x-spill-nonce"] = nonce;
  if (tamper) h["x-spill-signature"] = h["x-spill-signature"].slice(0, -2) + "AA";
  const res = await handle(new Request(`${ORIGIN}/api/service`, { method: "POST", headers: { "content-type": "application/json", ...h }, body: raw }));
  return { status: res.status, ...(await res.json()) };
}

/* The in-memory mail sink: every "sent" message lands here. */
export const outbox = [];
export async function drain() {
  const { drainSink } = await import("../netlify/lib/domain/worker.mjs");
  let total = 0;
  for (let i = 0; i < 10; i++) {
    const n = await drainSink({ deliver: async (m) => { outbox.push(m); } });
    total += n;
    if (!n) break;
  }
  return total;
}
export function mailTo(address) { return outbox.filter((m) => m.to === address); }

/* Replies & Exceptions shows only mail from wisc.edu, and fixture staff use example.org: a fictional wisc.edu alias
 * for a fixture person, to send their replies from. */
export async function wiscAlias(email) {
  const alias = `fictional.${email.split("@")[0].replace(/[^a-z0-9.]/gi, "")}@wisc.edu`;
  await sql(`UPDATE people SET aliases = array_append(aliases, $2) WHERE lower(email) = $1 AND NOT ($2 = ANY(aliases))`, [email.toLowerCase(), alias]);
  return alias;
}

export async function personId(email) {
  return (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email.toLowerCase()]))[0].id;
}

export function cookieValue(setCookies, name) {
  for (const c of setCookies || []) { const m = new RegExp(`^${name}=([^;]*)`).exec(c); if (m) return `${name}=${m[1]}`; }
  return "";
}
