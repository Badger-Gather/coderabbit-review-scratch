/* spill.mjs — BADGER SPILL'S DOOR INTO THE INTRANET. 7 October 2026.
 *
 * Badger SPILL (badgerspill.org, its own site and its own server) signs its Student Supporters in
 * THROUGH this intranet and reads a narrow slice of it. The wire contract is
 * docs/contracts/INTRANET-API.md in the badger-spill repository; the lock is
 * netlify/lib/spill-service.mjs. Twelve actions:
 *
 *   spillSsoAuthorize         tier user    the member's own session mints a one-time code for SPILL
 *   spillSsoToken             server only  SPILL trades the code (with its PKCE verifier) for a signed assertion
 *   spillAccountStatus        server only  is this account still active, and which SPILL roles does it hold?
 *   spillAccountFeed          server only  everyone in SPILL who changed since a cursor
 *   spillReadinessUpdate      server only  SPILL writes back ONE display field, profile.spillStatus
 *   spillResourceExport       server only  the resources Wellness & Support approved for SPILL
 *   spillTrainingEvents       server only  upcoming Student Supporter Training sessions (events marked SPILL)
 *   spillApplicantAccount     server only  make the account for an applicant who finished onboarding (8 Oct 2026)
 *   spillAccountSetupLink     server only  a one-time link for that person to choose their first password
 *   spillAccountSetup         public       the link's page (repo/spill-welcome.html) sets that password
 *   adminSpillPublication     tier admin   read that approval list beside the catalog
 *   adminSaveSpillPublication tier admin   change it (logged like every admin save)
 *
 * "Server only" means tier `public` with its own lock — the shape `ingestNewsletter` and
 * `bootstrap` already use. Without SPILL_SERVICE_KEYS set, or with any signature failure, they
 * answer exactly like an unknown action, so the door does not announce itself.
 *
 * WHAT CROSSES, AND ONLY THIS: an opaque subject, the current address and aliases, the shown name,
 * a preferred first name, pronouns, whether the account is active, and the SPILL role labels.
 * Never the tier, the area, payroll, phone, graduation, T-shirt, photo, grants or any other roster
 * column — and nothing about Badger SPILL's cases ever comes the other way.
 *
 * WHO IS IN THE FEED: everyone who holds a SPILL role now, and anyone SPILL has been told about who
 * no longer does (`removedFromSpill`) or whose row is gone (`gone`), so SPILL can switch their
 * access off. `spill_exported_at` (migration 027) is how this site remembers who SPILL knows.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, nickParts, spillRolesOf, SPILL_SUPPORTER } from "../lib/store.mjs";
import { verifySpillCall, ssoSecret, ssoClients, serviceKeys, signAssertion, canonicalJson,
         sha256B64u, codeHash, newCode } from "../lib/spill-service.mjs";
import { BUILTIN_RESOURCES } from "../lib/builtin-resources.mjs";
import { readEvents } from "../lib/evstore.mjs";
import { memberSeesEvent } from "../lib/evvalid.mjs";
import { evInstant, TZ } from "../lib/evtime.mjs";
import { resolveUsername, setOwnPassword } from "../lib/auth.mjs";
import crypto from "node:crypto";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
function fmt(key, tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}
/* THE SAME WORDS AS MSG.unknown IN netlify/functions/api.mjs, ON PURPOSE: a failed lock must be
   indistinguishable from an action that does not exist. api.mjs cannot be imported from here (it
   imports this file), so the sentence is repeated once and test/intranet/patched-intranet.test.mjs
   in the badger-spill repository compares the two replies byte for byte. */
const UNKNOWN = () => ({ ok: false, error: "Unknown action." });

const MSG = {
  notSetUp: () => fmt("srv:spill:not-set-up", "Badger SPILL sign-in isn't set up on the intranet yet. Tell a director."),
  badRequest: () => fmt("srv:spill:bad-request", "That sign-in link is incomplete. Go back to Badger SPILL and press Student Supporter Login again."),
  mustChange: () => fmt("srv:spill:must-change", "Set your own intranet password first, then come back to Badger SPILL."),
  noRole: () => fmt("srv:spill:no-role", "Your intranet account doesn't have a Badger SPILL role. Contact the SPILL Membership Coordinator."),
  refused: () => fmt("srv:spill:refused", "That sign-in could not be completed. Start again from Badger SPILL."),
  stale: () => fmt("srv:spill:stale", "Unable to Save. Somebody else changed the SPILL resource list since you opened it. Reload it and make your change again."),
  unknownIds: (ids) => fmt("srv:spill:unknown-ids", "Unable to Save. These are not resources in the library: {ids}.", { ids }),
  badAccount: () => fmt("srv:spill:bad-account", "That is not an address an account can be made for."),
  setupGone: () => fmt("srv:spill:setup-gone", "This set-up link has expired or was already used. Go back to your Badger SPILL onboarding page and press Set up my account again."),
  setupShort: () => fmt("srv:spill:setup-short", "Passwords must be at least {n} characters.", { n: MIN_PASSWORD_LEN }),
};

const CODE_SECONDS = 60;
const ASSERTION_SECONDS = 300;
const FEED_MAX = 500;
const STATUS_MAX = 200;
const READINESS_MAX = 500;
const PUBLICATION_KEY = "spill_resource_publication";
/* A set-up link is minted when the person presses "Set up my account" on their Badger SPILL
   onboarding page, so it only has to live long enough to be used: two hours, inside the twelve a
   reset code may live (RESET_CODE_TTL_HOURS in netlify/lib/auth.mjs), because it is the same kind of
   thing — the means to set a password on an account. */
const SETUP_LINK_MINUTES = 120;
/* The same floor as `changePassword` (MIN_PASSWORD_LEN in netlify/functions/api.mjs, which this file
   cannot import because that file imports this one). test/intranet/patched-intranet.test.mjs in the
   badger-spill repository checks that the two agree. */
export const MIN_PASSWORD_LEN = 8;

const iso = (d) => (d ? new Date(d).toISOString() : null);

/* ---------------------------------------------------------------- people, as SPILL sees them */

async function aliasesFor(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return new Map();
  const rows = await sql`SELECT alias, username FROM person_alias WHERE username = ANY(${list}) ORDER BY alias`;
  const out = new Map();
  for (const r of rows) {
    if (!out.has(r.username)) out.set(r.username, []);
    out.get(r.username).push(r.alias);
  }
  return out;
}

/* The ONLY shape a person leaves this site in. Add a field here and it crosses the boundary, so a
   field is added here only with the owner's approval and a matching line in the contract. */
function projectPerson(row, aliases) {
  const prof = row.profile || {};
  const parts = nickParts(row.name || String(row.username || "").split("@")[0]);
  const shown = parts.shown || "";
  const roles = spillRolesOf(prof);
  return {
    sub: row.subject,
    email: row.username,
    aliases: aliases || [],
    name: shown,
    preferredName: shown.split(" ")[0] || "",
    pronouns: String(prof.pronouns || ""),
    active: !!row.active,
    spillRoles: roles,
    removedFromSpill: roles.length === 0,
    updatedAt: iso(row.updated_at),
  };
}

/* Remember that SPILL now knows this person, so a later loss of role or deletion is reported. No
   `updated_at` change — that would put the person straight back into the feed. */
async function markExported(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return;
  await asMaintenance(() => sql`
    UPDATE people SET spill_exported_at = NOW() WHERE username = ANY(${list}) AND spill_exported_at IS NULL`);
}

/* ---------------------------------------------------------------- resources, as SPILL sees them */

const https = (u) => {
  const s = String(u || "").trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
};
const text = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s : null;
};
const list = (v) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

/* Source record (the 45-column library) -> the contract's PublicResource. Unknown or empty values
   are null: SPILL is told what is known, never a guess. */
export function projectResource(it) {
  return {
    id: String(it.id),
    name: text(it.name),
    aka: text(it.aka),
    summary: text(it.what),
    bestFor: text(it.best),
    nextStep: text(it.step),
    limitations: text(it.limits),
    action: { label: text(it.actLabel), channel: text(it.actChan), url: https(it.actUrl) },
    url: https(it.url),
    contact: { phone: text(it.phone), email: text(it.email), text: text(it.text), booking: https(it.book) },
    location: { where: text(it.where), campus: text(it.campus) },
    hours: text(it.hours),
    afterHours: text(it.afterHours),
    cost: { code: text(it.cost), note: text(it.costNote) },
    eligibility: text(it.eligibility),
    languages: text(it.languages),
    accessibility: text(it.accessibility),
    categories: list(it.cats),
    primaryCategory: text(it.cat),
    modality: list(it.modality),
    audience: list(it.audience),
    verifiedAt: text(it.verified),
  };
}

/* THE EFFECTIVE CATALOG — the same answer the site's own Resources page gives: the runtime
   replacement a director saved, otherwise the library the site ships. */
async function effectiveCatalog() {
  const rows = await sql`SELECT value, updated_at FROM kv WHERE key = 'resources'`;
  const runtime = rows[0] && rows[0].value;
  if (runtime && Array.isArray(runtime.items)) {
    return { items: runtime.items, sourceUpdatedAt: iso(rows[0].updated_at), source: "runtime" };
  }
  return { items: BUILTIN_RESOURCES.items, sourceUpdatedAt: BUILTIN_RESOURCES.sourceDate ? iso(`${BUILTIN_RESOURCES.sourceDate}T00:00:00Z`) : null, source: "shipped" };
}

async function publication() {
  const v = (await kvGet(PUBLICATION_KEY, null)) || {};
  return {
    approvedIds: Array.isArray(v.approvedIds) ? v.approvedIds.map(String) : [],
    version: Number(v.version) || 0,
    updatedAt: v.updatedAt || null,
    updatedBy: v.updatedBy || "",
  };
}

const sha256Hex = (s) => crypto.createHash("sha256").update(s).digest("hex");

/* ---------------------------------------------------------------- the feed cursor
   `<microsecond UTC timestamp>|<p:username or t:subject>` — a total order over both people rows
   and deletion tombstones, at the database's own precision, so a page boundary can never skip a
   row that shares a millisecond with the one before it. */
const TS = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;
function parseCursor(raw) {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)\|([pt]:.{1,320})$/.exec(String(raw || ""));
  return m ? { ts: m[1], key: m[2] } : { ts: "1970-01-01T00:00:00.000000Z", key: "" };
}

/* ---------------- Student Supporter Training sessions ----------------
 *
 * Badger SPILL's "Get involved" panel lists the same training sign-ups members see here, with the same
 * sign-up form. WHICH EVENTS: marked SPILL (`spill`, set by evmark.mjs's normaliseSpill — a Student
 * Supporter Training category or an explicit tick), visible to members today (memberSeesEvent: published,
 * and its publish date has come), and not yet over. WHAT CROSSES: the name, the days and times, the
 * place, who it is for, the description as plain text, the sign-up link and whether it is marked full.
 * Never the contact, the author, the editors, the team, the image or anything about who is interested. */
const plainText = (html, max) => String(html || "")
  .replace(/<\s*(br|\/p|\/li|\/div|\/h[1-6])[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max);
const EVENTS_MAX = 40;
const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export function projectTrainingEvent(e) {
  const date = String(e.date || "");
  const endDate = String(e.endDate || "") || date;
  return {
    id: String(e.id || ""), name: (text(e.name) || "").slice(0, 160), date, endDate,
    start: String(e.start || ""), end: String(e.end || ""),
    startUtc: evInstant(date, e.start) || null, endUtc: e.end ? (evInstant(endDate, e.end) || null) : null,
    location: (text(e.location) || "").slice(0, 200), whoFor: (text(e.whoFor) || "").slice(0, 160),
    description: plainText(e.description, 600), signupUrl: https(e.signupUrl) || "",
    full: !!(e.fullat || e.fullAt),
  };
}

/* ---------------- accounts Badger SPILL makes for its applicants ----------------
 *
 * Owner's request, 8 October 2026: make the Connect account automatically once an applicant has
 * filled in their onboarding forms. SPILL asks; this site decides. WHAT IT MAKES: a `member`, active,
 * with the SPILL role SPILL Student Supporter and their pronouns, NO password of any kind, and `must_change` set — so
 * the account cannot be signed in to until the person chooses a password through a set-up link, and
 * the first thing a director sees is an ordinary new member in the roster. WHAT IT NEVER DOES: make a
 * director or super, switch a deactivated account back on (that answers `inactive` and a director
 * decides), touch an existing account's password, or change any role an existing account already
 * holds — it adds SPILL Student Supporter only to an active account that holds no SPILL role at all.
 * SPILL Student Supporter and never Trainee: his ruling of 9 October 2026 that the six SPILL roles are the
 * only labels this site holds. In Badger SPILL's terms a trainee is a Student Supporter not yet activated.
 * `spill_accounts_made` (migration 027) records which accounts SPILL made and for which application;
 * only those can be given a set-up link. */
const clean = (v, max) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
async function personRow(username) {
  return (await sql`SELECT username, subject, name, active, must_change, profile, updated_at FROM people WHERE username = ${username}`)[0] || null;
}

/* Where the set-up page sends someone afterwards: the portal of a Badger SPILL site this intranet
   already trusts (an origin from SPILL_SSO_CLIENTS), never anywhere else. */
function spillPortal(returnTo) {
  let want;
  try { want = new URL(String(returnTo || "")); } catch { return ""; }
  for (const list of Object.values(ssoClients())) {
    for (const r of list) {
      try { if (new URL(r).origin === want.origin) return `${want.origin}/portal/`; } catch { /* skip */ }
    }
  }
  return "";
}

const setupHash = (token) => sha256Hex(`spill-setup:${String(token || "")}`);

export const spillRoutes = {
  /* ---------------- sign-in, step 2: the member's own session mints a one-time code ---------------- */
  spillSsoAuthorize: {
    tier: "user",
    async run({ body, session }) {
      const clients = ssoClients();
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!ssoSecret() || !Object.keys(serviceKeys()).length || !clients[client]) return no(MSG.notSetUp());
      if (!clients[client].includes(redirect)) return no(MSG.badRequest());
      const state = String(body.state || "");
      const challenge = String(body.challenge || "");
      const nonce = String(body.nonce || "");
      if (!/^[A-Za-z0-9_-]{16,200}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
          (nonce && !/^[A-Za-z0-9_-]{8,128}$/.test(nonce))) return no(MSG.badRequest());

      const rows = await sql`SELECT username, subject, active, must_change, profile FROM people WHERE username = ${session.u}`;
      const p = rows[0];
      if (!p || !p.active) return no(MSG.refused());
      /* A starting or reset password was typed by somebody else; it does not open Badger SPILL. */
      if (p.must_change) return no(MSG.mustChange(), { mustChange: true });
      if (!spillRolesOf(p.profile).length) return no(MSG.noRole(), { noSpillRole: true });

      const code = newCode();
      /* HOUSEKEEPING, NOT AN EDIT. A sign-in is not a change a director made, and the edit log
         must not become a record of who opened Badger SPILL (iron rule 5). */
      await asMaintenance(async () => {
        await sql`DELETE FROM spill_sso_codes WHERE expires_at < NOW() - INTERVAL '1 day'`;
        await sql`
          INSERT INTO spill_sso_codes (code_hash, username, subject, client, redirect, challenge, nonce, expires_at)
          VALUES (${codeHash(code)}, ${p.username}, ${p.subject}, ${client}, ${redirect}, ${challenge}, ${nonce},
                  NOW() + (${CODE_SECONDS} * INTERVAL '1 second'))`;
      });
      const sep = redirect.includes("?") ? "&" : "?";
      return ok({ redirect: `${redirect}${sep}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}` });
    },
  },

  /* ---------------- sign-in, step 3: SPILL's server trades the code for a signed assertion ---------------- */
  spillSsoToken: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody)) || !ssoSecret()) return UNKNOWN();
      const code = String(body.code || "");
      const verifier = String(body.verifier || "");
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!code || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return no(MSG.refused());
      /* Spent in the same statement that reads it: two racing exchanges cannot both win. */
      const spent = await asMaintenance(() => sql`
        UPDATE spill_sso_codes SET used_at = NOW() WHERE code_hash = ${codeHash(code)} AND used_at IS NULL RETURNING *`);
      const c = spent[0];
      if (!c) {
        const seen = await sql`SELECT 1 FROM spill_sso_codes WHERE code_hash = ${codeHash(code)}`;
        if (seen.length) console.warn("spill sso: a sign-in code was presented a second time and refused");
        return no(MSG.refused());
      }
      if (new Date(c.expires_at) <= new Date() || c.client !== client || c.redirect !== redirect ||
          sha256B64u(verifier) !== c.challenge) return no(MSG.refused());
      const rows = await sql`SELECT username, subject, name, active, profile, updated_at FROM people WHERE username = ${c.username}`;
      const p = rows[0];
      if (!p || p.subject !== c.subject) return no(MSG.refused());
      const person = projectPerson(p, (await aliasesFor([p.username])).get(p.username));
      const iat = Math.floor(Date.now() / 1000);
      let issuer = String(process.env.SPILL_SSO_ISSUER || "");
      if (!issuer) { try { issuer = new URL(req.url).origin; } catch { issuer = ""; } }
      const assertion = {
        v: 1, iss: issuer, aud: client, iat, exp: iat + ASSERTION_SECONDS, nonce: c.nonce || "",
        sub: person.sub, email: person.email, aliases: person.aliases, name: person.name,
        preferredName: person.preferredName, pronouns: person.pronouns, active: person.active,
        spillRoles: person.spillRoles, profileVersion: person.updatedAt,
      };
      if (person.spillRoles.length) await markExported([p.username]);
      return ok({ assertion, sig: signAssertion(assertion) });
    },
  },

  /* ---------------- revalidation: is this account still active? ---------------- */
  spillAccountStatus: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const subjects = [...new Set((Array.isArray(body.subjects) ? body.subjects : []).map(String))].slice(0, STATUS_MAX);
      const rows = subjects.length
        ? await sql`SELECT username, subject, name, active, profile, updated_at FROM people WHERE subject = ANY(${subjects})`
        : [];
      const aliases = await aliasesFor(rows.map((r) => r.username));
      const bySub = new Map(rows.map((r) => [r.subject, projectPerson(r, aliases.get(r.username))]));
      const people = subjects.map((s) => {
        const p = bySub.get(s);
        if (!p) return { sub: s, active: false, gone: true, removedFromSpill: true, spillRoles: [] };
        return { sub: p.sub, active: p.active, email: p.email, aliases: p.aliases, name: p.name,
                 preferredName: p.preferredName, pronouns: p.pronouns, spillRoles: p.spillRoles,
                 removedFromSpill: p.removedFromSpill, profileVersion: p.updatedAt };
      });
      return ok({ asOf: new Date().toISOString(), people });
    },
  },

  /* ---------------- the account feed: one roster, read by SPILL, never uploaded twice ---------------- */
  spillAccountFeed: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const limit = Math.min(FEED_MAX, Math.max(1, Number(body.limit) || FEED_MAX));
      const cur = parseCursor(body.since);
      const live = await sql`
        SELECT username, subject, name, active, profile, updated_at, spill_exported_at,
               to_char(updated_at AT TIME ZONE 'UTC', ${TS.slice(1, -1)}) AS ts
          FROM people
         WHERE ((COALESCE(profile ->> 'spillRole', '') <> '') OR spill_exported_at IS NOT NULL)
           AND (updated_at, 'p:' || username) > (${cur.ts}::timestamptz, ${cur.key})
         ORDER BY updated_at, username
         LIMIT ${limit + 1}`;
      const gone = await sql`
        SELECT subject, username, deleted_at, to_char(deleted_at AT TIME ZONE 'UTC', ${TS.slice(1, -1)}) AS ts
          FROM spill_subject_tombstones
         WHERE (deleted_at, 't:' || subject) > (${cur.ts}::timestamptz, ${cur.key})
         ORDER BY deleted_at, subject
         LIMIT ${limit + 1}`;
      const aliases = await aliasesFor(live.map((r) => r.username));
      const merged = [
        ...live.map((r) => ({ ts: r.ts, key: `p:${r.username}`, row: r })),
        ...gone.map((g) => ({ ts: g.ts, key: `t:${g.subject}`, gone: g })),
      ].sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      const page = merged.slice(0, limit);
      const people = [];
      const exported = [];
      for (const e of page) {
        if (e.gone) {
          people.push({ sub: e.gone.subject, email: e.gone.username, aliases: [], name: "", preferredName: "", pronouns: "",
                        active: false, gone: true, spillRoles: [], updatedAt: iso(e.gone.deleted_at), removedFromSpill: true });
          continue;
        }
        const p = projectPerson(e.row, aliases.get(e.row.username));
        /* A cell that names no role SPILL recognises, on somebody SPILL has never been told about,
           is not SPILL's business. */
        if (!p.spillRoles.length && !e.row.spill_exported_at) continue;
        if (p.spillRoles.length) exported.push(e.row.username);
        people.push(p);
      }
      await markExported(exported);
      const last = page[page.length - 1];
      return ok({ schema: 1, cursor: last ? `${last.ts}|${last.key}` : String(body.since || ""), more: merged.length > limit, people });
    },
  },

  /* ---------------- readiness write-back: one display field, nothing else ---------------- */
  spillReadinessUpdate: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const updates = (Array.isArray(body.updates) ? body.updates : []).slice(0, READINESS_MAX);
      let applied = 0;
      const unknown = [];
      for (const u of updates) {
        const sub = String((u && u.sub) || "");
        const status = String((u && u.status) || "");
        if (!sub || !/^[a-z_]{1,40}$/.test(status)) { if (sub) unknown.push(sub); continue; }
        const value = {
          status,
          label: String(u.label || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 120),
          programYear: /^\d{4}-\d{2}$/.test(String(u.programYear || "")) ? String(u.programYear) : "",
          updatedAt: Number.isFinite(Date.parse(u.updatedAt)) ? new Date(u.updatedAt).toISOString() : new Date().toISOString(),
        };
        /* No `updated_at` bump: this field is display only, and bumping it would feed the person
           straight back to SPILL. It never creates a row and touches no other key. */
        const r = await asMaintenance(() => sql`
          UPDATE people SET profile = jsonb_set(COALESCE(profile, '{}'::jsonb), '{spillStatus}', ${JSON.stringify(value)}::jsonb, true)
           WHERE subject = ${sub} RETURNING username`);
        if (r.length) applied++; else unknown.push(sub);
      }
      return ok({ applied, unknown });
    },
  },

  /* ---------------- the approved resource catalog ---------------- */
  spillResourceExport: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      /* `hidden` is a DISPLAY flag on this site, not an approval: a hidden record is never exported,
         and an unlisted one is never exported either. Both are dropped BEFORE anything is counted. */
      const resources = [];
      for (const it of cat.items || []) {
        if (!it || !approved.has(String(it.id)) || it.hidden) continue;
        const r = projectResource(it);
        if (!r.name) continue;
        r.revision = sha256Hex(canonicalJson(r));
        resources.push(r);
      }
      resources.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const catalogVersion = sha256Hex(canonicalJson(resources));
      const unchanged = !!body.since && String(body.since) === catalogVersion;
      return ok({
        schema: 1, catalogVersion, sourceUpdatedAt: cat.sourceUpdatedAt,
        publication: { version: pub.version, updatedAt: pub.updatedAt, updatedBy: pub.updatedBy, count: resources.length, approved: pub.approvedIds.length },
        unchanged,
        ...(unchanged ? {} : { resources }),
      });
    },
  },

  spillTrainingEvents: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const today = DAY_FMT.format(new Date());
      const events = [];
      for (const e of await readEvents()) {
        if (!e || e.spill !== true || !memberSeesEvent(e, today)) continue;
        if (String(e.endDate || e.date || "") < today) continue;
        const p = projectTrainingEvent(e);
        if (p.id && p.name && p.date) events.push(p);
      }
      const at = (x) => `${x.date} ${x.start || "00:00"}`;
      events.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : a.id < b.id ? -1 : 1));
      const list = events.slice(0, EVENTS_MAX);
      const version = sha256Hex(canonicalJson(list));
      const unchanged = !!body.since && String(body.since) === version;
      return ok({ schema: 1, version, tz: TZ, today, unchanged, ...(unchanged ? {} : { events: list }) });
    },
  },

  /* ---------------- an account for an applicant who finished onboarding ---------------- */
  spillApplicantAccount: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const email = String(body.email || "").trim().toLowerCase();
      if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return no(MSG.badAccount());
      const name = clean(body.name, 120);
      const pronouns = clean(body.pronouns, 40);
      const applicant = /^AP-[A-Z0-9]{4,16}$/.test(String(body.applicant || "")) ? String(body.applicant) : "";

      /* An alias is the same account (resolveUsername, netlify/lib/auth.mjs): one person, one record. */
      let p = await personRow(await resolveUsername(email));
      if (p && !p.active) return ok({ outcome: "inactive" });
      if (p) {
        if (!spillRolesOf(p.profile).length) {
          await sql`UPDATE people SET profile = jsonb_set(COALESCE(profile, '{}'::jsonb), '{spillRole}', to_jsonb(${SPILL_SUPPORTER}::text), true),
                           updated_at = NOW() WHERE username = ${p.username}`;
          p = await personRow(p.username);
        }
        await markExported([p.username]);
        return ok({ outcome: "existing", person: projectPerson(p, (await aliasesFor([p.username])).get(p.username)) });
      }
      const profile = { spillRole: SPILL_SUPPORTER, ...(pronouns ? { pronouns } : {}) };
      const made = await sql`
        INSERT INTO people (username, name, tier, active, must_change, profile, updated_at)
        VALUES (${email}, ${name}, 'member', TRUE, TRUE, ${JSON.stringify(profile)}::jsonb, NOW())
        ON CONFLICT (username) DO NOTHING RETURNING username`;
      if (!made.length) {
        /* Made a moment ago by a second request for the same person: answer as for an existing one. */
        p = await personRow(email);
        if (!p || !p.active) return ok({ outcome: "inactive" });
        return ok({ outcome: "existing", person: projectPerson(p, []) });
      }
      await sql`INSERT INTO spill_accounts_made (username, applicant) VALUES (${email}, ${applicant}) ON CONFLICT (username) DO NOTHING`;
      await markExported([email]);
      return ok({ outcome: "created", person: projectPerson(await personRow(email), []) });
    },
  },

  /* ---------------- a one-time link to choose the first password ---------------- */
  spillAccountSetupLink: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const sub = String(body.sub || "");
      const rows = sub ? await sql`
        SELECT p.username, p.active, m.username AS made
          FROM people p LEFT JOIN spill_accounts_made m ON m.username = p.username
         WHERE p.subject = ${sub}` : [];
      const p = rows[0];
      if (!p || !p.active || !p.made) return ok({ notOurs: true });
      const own = await sql`SELECT 1 FROM credentials WHERE username = ${p.username} AND kind = 'own' LIMIT 1`;
      if (own.length) return ok({ ready: true });
      const portal = spillPortal(body.returnTo);
      const token = newCode();
      await asMaintenance(async () => {
        await sql`DELETE FROM spill_setup_links WHERE expires_at < NOW() - INTERVAL '1 day'`;
        await sql`
          INSERT INTO spill_setup_links (token_hash, username, return_to, expires_at)
          VALUES (${setupHash(token)}, ${p.username}, ${portal}, NOW() + (${SETUP_LINK_MINUTES} * INTERVAL '1 minute'))`;
      });
      let origin = String(process.env.SPILL_SSO_ISSUER || "");
      if (!origin) { try { origin = new URL(req.url).origin; } catch { origin = ""; } }
      /* The token rides in the FRAGMENT, which never reaches a server log or a Referer header. */
      return ok({ url: `${origin}/spill-welcome.html#t=${token}`, expiresAt: new Date(Date.now() + SETUP_LINK_MINUTES * 60000).toISOString() });
    },
  },

  /* ---------------- the set-up page: who is this for, then the password ----------------
     Called by repo/spill-welcome.html with no session (the person has never signed in). The token is
     the whole credential: 256 random bits, stored only as a hash, two hours to live, spent in the
     statement that sets the password. Every failure is the same sentence. */
  spillAccountSetup: {
    tier: "public",
    async run({ body }) {
      const token = String(body.token || "");
      if (!/^[A-Za-z0-9_-]{43,64}$/.test(token)) return no(MSG.setupGone());
      const rows = await sql`
        SELECT l.username, l.return_to, p.name, p.active
          FROM spill_setup_links l JOIN people p ON p.username = l.username
         WHERE l.token_hash = ${setupHash(token)} AND l.used_at IS NULL AND l.expires_at > NOW()`;
      const link = rows[0];
      if (!link || !link.active) return no(MSG.setupGone());
      const own = await sql`SELECT 1 FROM credentials WHERE username = ${link.username} AND kind = 'own' LIMIT 1`;
      if (own.length) return no(MSG.setupGone());
      if (body.password === undefined) {
        return ok({ email: link.username, name: nickParts(link.name || link.username.split("@")[0]).shown, next: link.return_to });
      }
      const password = String(body.password || "");
      if (password.length < MIN_PASSWORD_LEN) return no(MSG.setupShort());
      const spent = await asMaintenance(() => sql`
        UPDATE spill_setup_links SET used_at = NOW() WHERE token_hash = ${setupHash(token)} AND used_at IS NULL RETURNING username`);
      if (!spent.length) return no(MSG.setupGone());
      /* The person's OWN password: it retires any starter or reset code, clears must_change and ends
         every session (setOwnPassword, netlify/lib/auth.mjs). Every other link for them goes too. */
      await setOwnPassword(link.username, password);
      await asMaintenance(() => sql`UPDATE spill_setup_links SET used_at = NOW() WHERE username = ${link.username} AND used_at IS NULL`);
      return ok({ next: link.return_to });
    },
  },

  /* ---------------- the approval list, for directors ---------------- */
  adminSpillPublication: {
    tier: "admin",
    async run() {
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      return ok({
        publication: pub, source: cat.source,
        catalog: (cat.items || []).map((it) => ({ id: String(it.id), name: String(it.name || ""), hidden: !!it.hidden, approved: approved.has(String(it.id)) })),
      });
    },
  },

  adminSaveSpillPublication: {
    tier: "admin",
    async run({ body, session }) {
      const cur = await publication();
      if (Number(body.expectedVersion) !== cur.version) return no(MSG.stale());
      const ids = [...new Set((Array.isArray(body.approvedIds) ? body.approvedIds : []).map((x) => String(x).trim()).filter(Boolean))].slice(0, 400);
      const cat = await effectiveCatalog();
      const known = new Set((cat.items || []).map((it) => String(it.id)));
      const missing = ids.filter((id) => !known.has(id));
      if (missing.length) return no(MSG.unknownIds(missing.slice(0, 10).join(", ")));
      const me = await sql`SELECT name FROM people WHERE username = ${session.u}`;
      const next = { approvedIds: ids, version: cur.version + 1, updatedAt: new Date().toISOString(),
                     updatedBy: nickParts((me[0] && me[0].name) || session.u.split("@")[0]).shown };
      await kvSet("spill_resource_publication", next);
      const hidden = (cat.items || []).filter((it) => it.hidden && ids.includes(String(it.id))).map((it) => String(it.id));
      return ok({ publication: next, hiddenButApproved: hidden,
                  _log: { summary: fmt("srv:spill:log-save", "Badger SPILL resource list: {n} approved (version {v})", { n: ids.length, v: next.version }),
                          target: "spill_resource_publication",
                          prev: { count: cur.approvedIds.length, version: cur.version },
                          next: { count: ids.length, version: next.version } } });
    },
  },
};
