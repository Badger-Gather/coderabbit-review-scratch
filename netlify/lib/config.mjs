/* Environment configuration — the one file that reads process.env.
 *
 * FAIL CLOSED. An unset SPILL_ENV means production. Production refuses any protected operation
 * whose configuration is missing, and never falls back to a demo account, a mock store or a
 * permissive default. The development and test modes exist only when SPILL_ENV says so, and the
 * development sign-in additionally needs SPILL_DEV_LOGIN=1.
 *
 * Secrets never appear in an error message, a log line or the health screen: only the NAME of a
 * missing value is reported.
 */

const env = (k, d = "") => {
  const v = process.env[k];
  return v === undefined || v === null ? d : String(v);
};
const flag = (k) => /^(1|true|yes|on)$/i.test(env(k));
// A number that can't be read (e.g. "15m") or is out of range falls back to the default, never to NaN,
// which would silently switch a check off.
const num = (k, d, min, max) => {
  const n = Number(env(k, String(d)));
  return Number.isFinite(n) && n >= min && n <= max ? n : d;
};

function parseKeyring(name) {
  // "v1:base64key,v2:base64key" — the first listed is NOT special; SPILL_*_ACTIVE names the active one.
  const raw = env(name);
  const ring = {};
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const id = part.slice(0, i).trim();
    const key = Buffer.from(part.slice(i + 1).trim(), "base64");
    if (key.length === 32) ring[id] = key;
  }
  return ring;
}

function parseServiceKeys() {
  const raw = env("SPILL_SERVICE_KEYS");
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    const out = {};
    for (const [id, v] of Object.entries(parsed || {})) {
      if (!v || typeof v.secret !== "string" || v.secret.length < 32) continue;
      out[id] = { secret: v.secret, scopes: Array.isArray(v.scopes) ? v.scopes.map(String) : [] };
    }
    return out;
  } catch {
    return {};
  }
}

/* SPILL_MASTER_ADMINS — the master admin accounts that sign in at /portal/a without the intranet (see
 * netlify/lib/master.mjs): their account names, separated by commas, at most two. An email address
 * works as a name, e.g. `owner@example.org`. There is no starting password (retired 28 November
 * 2026): an account's first sign-in is an activation with a one-time code (lib/master-codes.mjs).
 * Anything malformed — a name that isn't 3–80 letters, digits or . _ + @ -, or more than two names —
 * switches master sign-in off entirely rather than admitting part of it. */
export const MASTER_LIMIT = 2;
const MASTER_NAME = /^[a-z0-9][a-z0-9._+@-]{2,79}$/;
function parseMasterAdmins() {
  const raw = env("SPILL_MASTER_ADMINS").trim();
  if (!raw) return { accounts: {}, problem: "" };
  let names;
  if (raw.startsWith("{")) {
    // The earlier JSON form ({"name": {…}, …}): only the account names are read now.
    try { names = Object.keys(JSON.parse(raw) || {}); } catch { return { accounts: {}, problem: "not a list of account names" }; }
  } else {
    names = raw.split(/[\s,;]+/).filter(Boolean);
  }
  names = [...new Set(names.map((n) => n.trim().toLowerCase()))];
  if (names.length > MASTER_LIMIT) return { accounts: {}, problem: `more than ${MASTER_LIMIT} accounts` };
  const accounts = {};
  for (const user of names) {
    if (!MASTER_NAME.test(user)) return { accounts: {}, problem: "an account name is not 3–80 letters, digits or . _ + @ -" };
    accounts[user] = { user, name: user };
  }
  return { accounts, problem: "" };
}

let cached = null;

export function config() {
  if (cached) return cached;
  const mode = ["development", "test", "production"].includes(env("SPILL_ENV")) ? env("SPILL_ENV") : "production";
  const c = {
    mode,
    isProduction: mode === "production",
    isDevelopment: mode === "development",
    isTest: mode === "test",
    // The site's own address. Production has NO default (multi-campus Phase 1, W5): a deployment that does not set
    // SPILL_SITE_ORIGIN gets an empty origin and the health screen names the missing value (NEEDS.site), rather than
    // silently pointing every link at another campus's site — the fallback named badgerspill.org until Phase 1.
    // UW–Madison's deployment sets the variable (docs/CONFIGURATION-CHECKLIST.md, row 1), so nothing changes there.
    siteOrigin: env("SPILL_SITE_ORIGIN", mode === "production" ? "" : "http://localhost:8888"),
    // Where testing happens: the site's own address, unless SPILL_TESTING_ORIGIN names another. While testing mode is
    // on, every link SPILL makes and the intranet sign-in use it (testing-flag.mjs › siteOrigin). badgerspill.netlify.app
    // was retired as the testing address on 16 Oct 2026 (the owner): testing happens on the site's own address.
    testingOrigin: env("SPILL_TESTING_ORIGIN", env("SPILL_SITE_ORIGIN", mode === "production" ? "" : "http://localhost:8888")),
    maintenance: flag("SPILL_MAINTENANCE"),

    // Environment-level hard gates. The portal's settings can only narrow these, never widen them.
    intakeEnabledEnv: flag("SPILL_INTAKE_ENABLED"),
    sendingEnabledEnv: flag("SPILL_SENDING_ENABLED"),
    schedulerEnabled: flag("SPILL_SCHEDULER_ENABLED"),
    // The half-hourly sync with the intranet (functions/sync.mjs, 09:00–21:00 program time) runs unless this says off (the name is older than the pace). It sends no mail,
    // and it does nothing until the intranet connection itself is configured.
    hourlySync: !/^(0|false|no|off)$/i.test(env("SPILL_HOURLY_SYNC")),

    db: {
      url: env("SPILL_DATABASE_URL") || env("DATABASE_URL"),
      netlify: !!env("NETLIFY_DB_URL") || !!env("NETLIFY_DATABASE_URL"),
      local: env("SPILL_LOCAL_DB"),            // 'pglite' for the dev server
      localPath: env("SPILL_LOCAL_DB_PATH"),
    },

    identityEncKeys: parseKeyring("SPILL_IDENTITY_ENC_KEYS"),
    identityEncActive: env("SPILL_IDENTITY_ENC_ACTIVE"),
    submitterHmacKeys: parseKeyring("SPILL_SUBMITTER_HMAC_KEYS"),
    submitterHmacActive: env("SPILL_SUBMITTER_HMAC_ACTIVE"),
    // The rights-suppression key (migration 095): a dedicated secret for the one-way
    // deletion guard, held apart from the table it hashes into and from the identity keys.
    suppressionKey: env("SPILL_SUPPRESSION_KEY"),
    rateKey: env("SPILL_RATE_KEY"),

    turnstile: {
      siteKey: env("TURNSTILE_SITE_KEY"),
      secret: env("TURNSTILE_SECRET_KEY"),
      verifyUrl: env("TURNSTILE_VERIFY_URL", "https://challenges.cloudflare.com/turnstile/v0/siteverify"),
    },

    intranet: {
      origin: env("INTRANET_ORIGIN", "https://home.badgersupports.org"),
      apiPath: env("INTRANET_API_PATH", "/api"),
      ssoPage: env("INTRANET_SSO_PAGE", "/spill-sso.html"),
      clientId: env("INTRANET_CLIENT_ID", "badger-spill"),
      serviceKeyId: env("INTRANET_SERVICE_KEY_ID"),
      serviceSecret: env("INTRANET_SERVICE_SECRET"),
      ssoSecret: env("INTRANET_SSO_SECRET"),
      // H-S3: the secret being rotated out, accepted alongside the current one until the overlap
      // ends. Optional; never required, and setup checks never ask for it.
      ssoSecretPrevious: env("INTRANET_SSO_SECRET_PREVIOUS"),
      revalidateMinutes: num("SPILL_SESSION_REVALIDATE_MIN", 15, 1, 60),
      outageGraceMinutes: num("SPILL_OUTAGE_GRACE_MIN", 30, 0, 240),
      accountSyncMinutes: num("SPILL_ACCOUNT_SYNC_MIN", 10, 1, 1440),
      timeoutMs: num("INTRANET_TIMEOUT_MS", 8000, 500, 30000),
    },

    /* The standalone identity provider's OIDC client (multi-campus Phase 2, W2): the campus's
     * IdP and client id are public facts in the campus config; the client secret is the one
     * identity secret, and it lives here. On a Connect campus the same client serves the
     * backup sign-in door (identity.backup in the campus config). */
    oidc: {
      clientSecret: env("SPILL_OIDC_CLIENT_SECRET"),
    },

    /* The backup sign-in door (the owner, 23 November 2026): a roster record Connect synced
     * in longer ago than this never signs anyone in through the backup door — the copy is
     * too old to trust. The cap is checked at sign-in; a live backup session is bounded by
     * its own 8-hour end and re-checked against the local row every revalidation. */
    backup: {
      rosterMaxAgeHours: num("SPILL_BACKUP_ROSTER_MAX_AGE_H", 24, 1, 720),
    },

    serviceKeys: parseServiceKeys(),
    appsScriptClientIds: env("APPS_SCRIPT_OAUTH_CLIENT_IDS").split(",").map((s) => s.trim()).filter(Boolean),
    googleCertsUrl: env("GOOGLE_OAUTH_CERTS_URL", "https://www.googleapis.com/oauth2/v3/certs"),

    mailTransport: env("SPILL_MAIL_TRANSPORT", mode === "production" ? "apps_script" : "sink"),
    // The Mail Transport's on-demand wake address (its Apps Script web app /exec URL; mail/wake.mjs).
    // The address lives only here; unset means no wake is sent and mail waits for a hand run.
    mailWakeUrl: env("SPILL_MAIL_WAKE_URL"),
    devLogin: mode === "development" && flag("SPILL_DEV_LOGIN"),
    staffSessionHours: num("SPILL_STAFF_SESSION_HOURS", 8, 1, 24),
    // H-S4: a staff session unused for this long ends, alongside the absolute limit above.
    staffSessionIdleMinutes: num("SPILL_STAFF_SESSION_IDLE_MIN", 30, 5, 720),
    master: parseMasterAdmins(),
    masterSessionHours: num("SPILL_MASTER_SESSION_HOURS", 8, 1, 12),
    // Testing mode can be switched on in the portal (by a master admin) only while this is set. Remove it
    // before launch and testing mode cannot be on, whatever the database says.
    testingAllowed: flag("SPILL_TESTING_ALLOWED"),
    cachePurgeToken: env("NETLIFY_PURGE_API_TOKEN"),
    siteId: env("SITE_ID"),
  };
  cached = c;
  return c;
}

/* For tests: forget the cached object so a changed process.env is read again. */
export function resetConfig() {
  cached = null;
}

/* The values each capability needs, by name only. The health screen prints this list, and every
 * protected path calls require(...) so a missing value refuses the operation instead of degrading. */
const NEEDS = {
  site: ["SPILL_SITE_ORIGIN"],
  intake: ["SPILL_IDENTITY_ENC_KEYS", "SPILL_IDENTITY_ENC_ACTIVE", "SPILL_SUBMITTER_HMAC_KEYS",
           "SPILL_SUBMITTER_HMAC_ACTIVE", "SPILL_RATE_KEY", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"],
  identity: ["SPILL_IDENTITY_ENC_KEYS", "SPILL_IDENTITY_ENC_ACTIVE", "SPILL_SUBMITTER_HMAC_KEYS", "SPILL_SUBMITTER_HMAC_ACTIVE"],
  sso: ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "SPILL_RATE_KEY"],
  intranetSync: ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET"],
  oidc: ["SPILL_OIDC_CLIENT_SECRET"],
  service: ["SPILL_SERVICE_KEYS"],
  workbookIdentity: ["APPS_SCRIPT_OAUTH_CLIENT_IDS"],
  database: ["NETLIFY_DB_URL or SPILL_DATABASE_URL"],
  master: ["SPILL_MASTER_ADMINS", "SPILL_RATE_KEY"],
  applications: ["SPILL_RATE_KEY", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"],
  rights: ["SPILL_SUPPRESSION_KEY"],
};

export function missingFor(capability) {
  const c = config();
  const has = {
    SPILL_SITE_ORIGIN: !!c.siteOrigin,
    SPILL_IDENTITY_ENC_KEYS: Object.keys(c.identityEncKeys).length > 0,
    SPILL_IDENTITY_ENC_ACTIVE: !!c.identityEncKeys[c.identityEncActive],
    SPILL_SUBMITTER_HMAC_KEYS: Object.keys(c.submitterHmacKeys).length > 0,
    SPILL_SUBMITTER_HMAC_ACTIVE: !!c.submitterHmacKeys[c.submitterHmacActive],
    SPILL_RATE_KEY: c.rateKey.length >= 32,
    TURNSTILE_SITE_KEY: !!c.turnstile.siteKey,
    TURNSTILE_SECRET_KEY: !!c.turnstile.secret,
    INTRANET_ORIGIN: /^https?:\/\//.test(c.intranet.origin),
    INTRANET_SERVICE_KEY_ID: !!c.intranet.serviceKeyId,
    INTRANET_SERVICE_SECRET: c.intranet.serviceSecret.length >= 32,
    INTRANET_SSO_SECRET: c.intranet.ssoSecret.length >= 32,
    SPILL_OIDC_CLIENT_SECRET: !!c.oidc.clientSecret,
    SPILL_SERVICE_KEYS: Object.keys(c.serviceKeys).length > 0,
    APPS_SCRIPT_OAUTH_CLIENT_IDS: c.appsScriptClientIds.length > 0,
    "NETLIFY_DB_URL or SPILL_DATABASE_URL": !!c.db.url || c.db.netlify || !!c.db.local,
    SPILL_MASTER_ADMINS: Object.keys(c.master.accounts).length > 0,
    SPILL_SUPPRESSION_KEY: !!c.suppressionKey,
  };
  return (NEEDS[capability] || []).filter((name) => !has[name]);
}

export function allMissing() {
  const out = {};
  for (const cap of Object.keys(NEEDS)) {
    const m = missingFor(cap);
    if (m.length) out[cap] = m;
  }
  return out;
}

export { NEEDS as CONFIG_NEEDS };
