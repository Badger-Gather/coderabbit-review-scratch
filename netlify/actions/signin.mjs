/* signin.mjs — GOOGLE-FIRST SIGN-IN AND THE SHARED SIGN-IN QUOTES. 30 October 2026 (QUEUE.md GOOGLE-SIGNIN).
 *
 * Nicholas's owner revision of 30 October 2026, for Connect's own sign-in and the credential-entry state of both
 * Connect-hosted doors (repo/public-sso.html for the website, repo/spill-sso.html for Badger SPILL). The rules are
 * netlify/lib/google-auth.mjs; this file is the actions that carry them out. Eight actions and one address:
 *
 *   signinConfig          tier public   what a sign-in form shows: whether Google is the route, and the quotes
 *   googleStart           tier public   one press of Sign In with Google on: the attempt, the cookie, Google's address
 *   GET /api/google/callback            Google sends the browser back here (googleCallback, below; not an action)
 *   adminSigninSettings   tier admin    the Sign-In Settings pane: read by any director
 *   adminSetGoogleSignin  tier super    switch Google on or off, versioned; off ends every Google session
 *   adminSetSigninQuotes  tier super    the one shared quote list and its Show switch, versioned
 *   adminSetSigninLayout  tier super    the split sign-in page switch, versioned, no reason
 *   spillSigninQuotes     server only   Badger SPILL's sign-in page reads the quotes and Connect's availability
 *   publicSigninQuotes    server only   the website's staff page reads the quotes
 * signinFinish, the signed-in payload after the callback, is in netlify/functions/api.mjs beside sessionPayload.
 *
 * OFF BY DEFAULT. Until a super admin switches it on AND the Google client is configured, every form keeps the
 * ordinary password route and googleStart refuses. A form that cannot read signinConfig keeps passwords too.
 *
 * THE QUOTES ARE ONE LIST, OWNED HERE. Connect Settings holds it and its switch; Badger SPILL and the website read it
 * through their signed contracts and keep no writable copy. Plain text, one per line, never HTML. Off, empty or
 * unreadable means no quote and nothing in its place. No starter list is shipped: nothing has been approved.
 *
 * THE LAYOUT IS A SWITCH, OWNED HERE (15 November 2026). Connect's own sign-in page comes in two shapes — the current
 * page and the split page — and the signin_layout setting says which one the form draws. Off is the default and the
 * failure shape: absent or unreadable, the current page stands exactly as it is. The switch rides the signinConfig
 * answer, so the page is decided before the form paints, and the two SSO doors never read it.
 */

import crypto from "node:crypto";
import { sql } from "../lib/db.mjs";
import { kvGet, nickParts, isSuperTier } from "../lib/store.mjs";
import { createSession, sessionCookie, logSignin, isLockedOut, geoGate, geoFrom, readCookie, personFor, retireStartingPassword } from "../lib/auth.mjs";
import { checkLoginFlood } from "../lib/ratelimit.mjs";
import { ssoClients } from "../lib/spill-service.mjs";
import { verifySpillCall, spillSigned } from "../lib/spill-service.mjs";
import { verifyPublicCall, publicSigned } from "../lib/public-service.mjs";
import { cleanMark, markClean } from "../lib/quiet.mjs";
import { publicSsoClients } from "./publicsite.mjs";
import { UNKNOWN } from "./spill.mjs";
import {
  GOOGLE_DOMAINS, GOOGLE_SETTING_KEY, QUOTES_KEY, LAYOUT_KEY, CALLBACK_PATH, BINDER_COOKIE, ATTEMPT_SECONDS, QUOTE_MAX, QUOTES_MAX,
  googleConfig, googleOn, googleAvailableWith, readGoogleSetting, allowedGoogleEmail, authUrl, exchangeCode, verifyIdToken,
  matchPerson, bindIdentity, sha256Hex, cleanQuote, quotesFromText, quotesSettingOf, quotesForPage,
  layoutOn, readLayoutSetting,
} from "../lib/google-auth.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { turnstileSiteKey } from "../lib/captcha.mjs";
import { instanceLive, operatorAccount } from "../lib/setup.mjs";
import { centreDisabled } from "../lib/centre-service.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
export const SIGNIN_MSG = {
  googleOff: () => fmt("srv:signin:google-off", "Google sign-in is not available right now. Sign in with your Badger Supports password."),
  domain: () => fmt("srv:signin:domain", "Use your wisc.edu or badgersupports.org email address."),
  badRequest: () => fmt("srv:signin:bad-request", "That sign-in request is not complete. Go back and start again."),
  notConfigured: () => fmt("srv:signin:not-configured", "Unable to Save. Google sign-in is not configured on this site yet: set GOOGLE_SIGNIN_CLIENT_ID, GOOGLE_SIGNIN_CLIENT_SECRET and GOOGLE_SIGNIN_REDIRECT_URI in Netlify, then try again."),
  bad: () => fmt("srv:signin:bad", "Unable to Save. That setting was not in the expected shape."),
  stale: () => fmt("srv:signin:stale", "Unable to Save. Somebody else changed this setting since you opened it. Reload Sign-In Settings and make your change again."),
  quoteLong: () => fmt("srv:signin:quote-long", "Unable to Save. Line {n} is longer than {max} characters.", { max: QUOTE_MAX }),
  quotesMany: () => fmt("srv:signin:quotes-many", "Unable to Save. The list can hold at most {max} quotes.", { max: QUOTES_MAX }),
};
/* Where the callback sends somebody it could not sign in: a short word in the address, never a token or a claim.
   The forms turn each into a sentence (repo/assets/js/app.js and repo/assets/js/sso-door.js, GOOGLE_RETURN_WORDS). */
export const GOOGLE_RETURN_CODES = Object.freeze(["cancelled", "expired", "off", "unavailable", "nomatch", "taken",
  "inactive", "geo", "locked", "failed"]);

export const SIGNIN_DOORS = Object.freeze(["main", "public", "spill"]);
const PUBLIC_CLIENT = "badgersupports-public";
const STATE_RE = /^[A-Za-z0-9_-]{16,200}$/, CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/, NONCE_RE = /^[A-Za-z0-9_-]{8,128}$/;
/* A Connect page to land on: a hash route of plain characters, never another site and never a script. */
const NEXT_RE = /^#\/[A-Za-z0-9/_\-.~%=&?]{0,300}$/;
const HISTORY_MAX = 10;
const rand = (n) => crypto.randomBytes(n).toString("base64url");
const b64sha = (s) => crypto.createHash("sha256").update(s).digest("base64url");

/* Connect controls provider availability. Generic SPILL requests and explicit Google requests may use Google;
   legacy missing/unknown requests and a deliberate password override retain passwords. */
export function doorWantsGoogle(door, provider) {
  if (door === "spill") return provider === "google" || provider === "connect";
  return door === "main" || door === "public";
}

/* The request a door is carrying, revalidated exactly as its authorize action will revalidate it, so a callback can
   never be steered to an address the door would refuse. null when anything is wrong. */
function doorResume(door, raw, provider) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  if (door === "main") {
    const next = String(r.next || "");
    return { next: NEXT_RE.test(next) && !next.startsWith("#/signin") ? next : "" };
  }
  const req = {
    client: String(r.client || ""), state: String(r.state || ""), challenge: String(r.challenge || ""),
    redirect: String(r.redirect || ""), nonce: String(r.nonce || ""),
  };
  if (!STATE_RE.test(req.state) || !CHALLENGE_RE.test(req.challenge) || (req.nonce && !NONCE_RE.test(req.nonce))) return null;
  if (door === "public") {
    const clients = publicSsoClients();
    if (req.client !== PUBLIC_CLIENT || !clients[req.client] || !clients[req.client].includes(req.redirect)) return null;
    return req;
  }
  if (door === "spill") {
    const clients = ssoClients();
    if (!clients[req.client] || !clients[req.client].includes(req.redirect)) return null;
    return { ...req, provider: provider === "connect" ? "connect" : "google" };
  }
  return null;
}

/* Where a door's page is, and the fragment that puts its request back. The fragment never reaches a server log. */
function doorAddress(door, resume, word) {
  const q = word ? `?google=${encodeURIComponent(word)}` : "";
  if (door === "main") return `/${q}${word && word !== "done" ? "#/signin" : (resume && resume.next) || "#/home"}`;
  const page = door === "public" ? "/public-sso.html" : "/spill-sso.html";
  const frag = new URLSearchParams();
  for (const k of ["client", "state", "challenge", "redirect", "nonce", "provider"]) if (resume && resume[k]) frag.set(k, resume[k]);
  return `${page}${q}#${frag.toString()}`;
}

function binderCookie(value) {
  const age = value ? ATTEMPT_SECONDS : 0;
  return `${BINDER_COOKIE}=${value || ""}; Path=${CALLBACK_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
}

function clientIp(req) {
  return req.headers.get("x-nf-client-connection-ip")
      || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim()
      || "";
}

/* ---------------- the three settings ---------------- */

function versionOf(v) { return (v && Math.max(0, Math.floor(Number(v.version) || 0))) || 0; }
async function readQuotesSetting() {
  const v = await kvGet(QUOTES_KEY, null);
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}
/* Written only if the stored version is still the one the editor opened (the website-permissions shape). */
async function saveVersioned(key, next, curVersion) {
  const saved = await sql`
    INSERT INTO kv (key, value, updated_at) VALUES (${key}, ${JSON.stringify(next)}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     WHERE COALESCE((kv.value->>'version')::int, 0) = ${curVersion}::int
    RETURNING key`;
  return saved.length === 1;
}
async function byName(session) {
  const me = await sql`SELECT name FROM people WHERE username = ${session.u}`;
  return nickParts((me[0] && me[0].name) || String(session.u || "").split("@")[0]).shown;
}
function googleView(g) {
  const cfg = googleConfig();
  return {
    enabled: googleOn(g), configured: !!cfg, available: googleAvailableWith(g),
    redirect: cfg ? cfg.redirect : "", domains: GOOGLE_DOMAINS.slice(),
    version: versionOf(g), updatedAt: (g && g.updatedAt) || null, updatedBy: (g && g.updatedBy) || "",
    history: ((g && Array.isArray(g.history)) ? g.history : []).slice(0, HISTORY_MAX),
  };
}
function quotesView(q) {
  const clean = quotesSettingOf(q);
  return {
    show: clean.show, quotes: clean.quotes, max: QUOTE_MAX, maxCount: QUOTES_MAX,
    version: versionOf(q), updatedAt: (q && q.updatedAt) || null, updatedBy: (q && q.updatedBy) || "",
    history: ((q && Array.isArray(q.history)) ? q.history : []).slice(0, HISTORY_MAX),
  };
}
function layoutView(l) {
  return {
    enabled: !!(l && l.enabled === true),
    version: versionOf(l), updatedAt: (l && l.updatedAt) || null, updatedBy: (l && l.updatedBy) || "",
    history: ((l && Array.isArray(l.history)) ? l.history : []).slice(0, HISTORY_MAX),
  };
}

export const signinRoutes = {
  /* ---------------- what a sign-in form shows ----------------
     Public: there is no session yet. It names no person and reads nothing about anybody. `quotes` is the list to pick
     ONE from, once, on arrival; the form keeps that one while somebody types. */
  signinConfig: {
    tier: "public",
    /* Answered quietly (burn hunt round 2, 11 December 2026): every signed-out
       page load asked this and paid the wording prime, the ceiling upsert and
       three settings reads, waking the database for an answer that changes
       only by a save (which spoils the note) or a deploy (which no note
       survives — the note is bound to the deploy, so the outside
       configuration beside it is never stale). The answer names no person and
       is public by design, so no key is proved; a caller hammering it spends
       a function call and a note read, never a statement. One note per door
       and Google-wanted shape, the only ways the answer varies. */
    async quiet({ body, deploy, token }) {
      const door = SIGNIN_DOORS.includes(String(body.door || "")) ? String(body.door) : "main";
      const mark = await cleanMark("signin-config", door + "|" + (doorWantsGoogle(door, String(body.provider || "")) ? "g" : "p"), deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ body, quiet }) {
      const door = SIGNIN_DOORS.includes(String(body.door || "")) ? String(body.door) : "main";
      const g = await readGoogleSetting();
      const google = googleAvailableWith(g) && doorWantsGoogle(door, String(body.provider || ""));
      /* CAPTCHA-GATE, 13 November 2026 — the Turnstile SITE key rides this same answer, so
         a sign-in form learns everything it draws from one read. The site key is public by
         design (it names the widget in the page); the secret it pairs with never leaves
         netlify/lib/captcha.mjs. Empty until the owner's publish step sets it, and an empty
         key simply means no widget is drawn — the server still refuses challenged attempts
         without a verified token, which is the fail-closed side of the pair. */
      /* SIGN-IN LAYOUT, 15 November 2026 — the layout switch rides this same answer, so the main form learns which
         of the two pages to draw from the one read it already makes (the app asks at boot, before the router draws).
         Only Connect's own form reads it; the two doors keep their own pages whatever it says. Absent is off. */
      /* SETUP (multi-organisation Phase 3) — whether this instance is open rides the same
         answer, so the sign-in page can say the site is not open yet while still offering
         the operator their form. instanceLive() reads no database on an instance whose
         content profile is not "empty", so the home instance's answer costs nothing extra
         and gains only this field. */
      const reply = ok({ google, domains: GOOGLE_DOMAINS.slice(), quotes: quotesForPage(await readQuotesSetting()),
                  split: layoutOn(await readLayoutSetting()),
                  setup: { live: await instanceLive() },
                  captchaSiteKey: turnstileSiteKey() });
      if (quiet && quiet.token !== undefined) {
        await markClean("signin-config", door + "|" + (doorWantsGoogle(door, String(body.provider || "")) ? "g" : "p"), quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },

  /* ---------------- the lookup for one address (IDENTIFIER-FIRST, 12 November 2026) ----------------
     The owner's design, as corrected the same evening: the sign-in form starts with one email
     field and a Continue button; this action answers which way that address signs in, and the
     form then MOVES ON ITS OWN — it attempts the passkey ceremony for every address, and
     lands on the standard sign-in (Google, or the password) when the ceremony does not
     complete. The answer still names all three ways, which is what the form needs to land
     in the right place. It is the only account-shaped question a signed-out caller may ask,
     so it is built to teach nothing at all:

       · THE SHAPE NEVER CHANGES. Every answer is { passkey, google, password } with `password`
         always true. An address nobody holds is offered the password rung, where it fails with
         exactly the sentence a wrong password gets — the same generic refusal `login` gives an
         unknown user today. There is no "no such account" answer anywhere in this flow.
       · THE READS ARE THE SAME FOR EVERY ADDRESS. personFor, the people read and the
         credential read run in the same order, with the typed address standing in wherever no
         person resolved, so an unknown address takes the same path through the database as a
         known one. Neither read decides the answer any more; they run so the path — and its
         timing — is the same for every address.
       · IT PROVES NOTHING, SO IT COUNTS NOTHING. The lookup writes no sign-in log row and feeds
         no lockout: a lookup that counted would hand anybody a lockout button for any address
         they can type. What it does carry is the same two refusals `login` carries, in the
         same order — the network's per-minute ceiling first (checkLoginFlood, before any
         read), and then the lockout keyed on the address as typed. An address that does not
         exist locks out exactly like one that does, so that refusal teaches nothing either.
       · NO WAY IN IS A SHORTCUT. The answer only decides where the form LANDS. Each way
         then completes its own full verification — passkeyAuthOptions and passkeyAuthFinish,
         googleStart and the Google callback, or `login` — before any session exists, exactly
         as each did when it stood alone. */
  signinLookup: {
    tier: "public",
    shape(body) {
      const email = String(body.email || "").trim();
      return email && email.length <= 254 && email.includes("@")
        ? null : { ok: false, error: SIGNIN_MSG.badRequest() };
    },
    async run({ body, req }) {
      const ip = clientIp(req);
      const flood = await checkLoginFlood(ip);
      if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
      const email = String(body.email || "").trim().toLowerCase();
      if (await isLockedOut(email, ip)) {
        return no(fmt("srv:auth:too-many-sign-in-attempts", "Too many sign-in attempts. Wait 15 minutes and try again."));
      }
      const username = (await personFor(email)) || email;
      const rows = await sql`SELECT active FROM people WHERE username = ${username}`;
      /* SEC-20, 21 November 2026 — the people read and the credential read still run, in the
         same order, for every address; they no longer decide the answer. The offer is
         uniform: `passkey` is true for a holder, a person with no passkey, an inactive
         account and an address nobody holds alike, because the earlier differing bit was
         itself an enumeration channel (the 20-attack audit, item 20, ruled closed by
         Nicholas). The ceremony carries the refusal instead: passkeyAuthOptions answers an
         address that resolves to nobody, an inactive person or a person with no passkey
         with the one generic sentence it gives every failed attempt, so neither the lookup
         nor the attempt teaches whether an account exists. */
      const creds = await sql`SELECT credential_id FROM passkey_credentials WHERE username = ${username} LIMIT 1`;
      void rows; void creds;
      const passkey = true;
      const google = googleAvailableWith(await readGoogleSetting()) && !!allowedGoogleEmail(email);
      return ok({ passkey, google, password: true });
    },
  },

  /* ---------------- one press of Sign In, with Google on ---------------- */
  googleStart: {
    tier: "public",
    shape(body) {
      return SIGNIN_DOORS.includes(String(body.door || ""))
        ? null : { ok: false, error: SIGNIN_MSG.badRequest() };
    },
    async run({ body, req, context, setCookie }) {
      const ip = clientIp(req);
      const geo = geoFrom(context);
      /* The same network ceiling as `login`, first and before anything that reads or writes the database. */
      const flood = await checkLoginFlood(ip);
      if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
      const door = String(body.door || "");
      if (!SIGNIN_DOORS.includes(door)) return no(SIGNIN_MSG.badRequest());
      const cfg = googleConfig();
      if (!cfg || !googleAvailableWith(await readGoogleSetting()) || !doorWantsGoogle(door, String(body.provider || ""))) {
        return no(SIGNIN_MSG.googleOff(), { google: false });
      }
      const typed = String(body.email || "").trim().toLowerCase();
      const email = allowedGoogleEmail(typed);
      if (!email) return no(SIGNIN_MSG.domain(), { domain: true });
      const gate = geoGate(geo, body.geo);
      if (gate.refused) {
        await logSignin(email, false, gate.note, ip, geo,
          { kind: "authentication", method: "google", sessionUse: "new", stage: "authentication" });
        return no(fmt("srv:auth:sign-in-is-available-only", "Sign-in is available only from within the United States. If you're traveling, contact a director."));
      }
      /* Keyed on the address as typed, exactly as `login` keys it, so a Google attempt and a password attempt share one
         lockout and neither says whether the address exists. */
      if (await isLockedOut(email, ip)) {
        await logSignin(email, false, "locked", ip, geo,
          { kind: "authentication", method: "google", sessionUse: "new", stage: "authentication" });
        return no(fmt("srv:auth:too-many-sign-in-attempts", "Too many sign-in attempts. Wait 15 minutes and try again."));
      }
      const resume = doorResume(door, body.resume, body.provider);
      if (!resume) return no(SIGNIN_MSG.badRequest());

      const state = rand(32), binder = rand(32), nonce = rand(24), verifier = rand(48);
      await sql`DELETE FROM google_signin_attempts WHERE expires_at < NOW() - INTERVAL '1 day'`;
      await sql`
        INSERT INTO google_signin_attempts (state_hash, binder_hash, nonce_hash, verifier, entered_email, door, resume,
                                            remember, expires_at)
        VALUES (${sha256Hex(state)}, ${sha256Hex(binder)}, ${sha256Hex(nonce)}, ${verifier}, ${email}, ${door},
                ${JSON.stringify(resume)}::jsonb, ${door === "main" && body.remember === true},
                NOW() + (${ATTEMPT_SECONDS} * INTERVAL '1 second'))`;
      setCookie(binderCookie(binder));
      return ok({ url: authUrl(cfg, { state, nonce, challenge: b64sha(verifier), email }) });
    },
  },

  /* ---------------- Admin › Sign-In Settings ---------------- */
  adminSigninSettings: {
    tier: "admin",
    async run({ session }) {
      return ok({ google: googleView(await readGoogleSetting()), quotes: quotesView(await readQuotesSetting()),
                  layout: layoutView(await readLayoutSetting()),
                  canEdit: isSuperTier(session && session.t) });
    },
  },

  /* Switch Google on or off. Off takes effect at once: pending attempts are spent, every Google session ends, and every
     remembered device that was remembered through Google forgets. Passwords and password sessions are untouched, and
     the forms go back to the password route on their next load. On requires the client to be configured. */
  adminSetGoogleSignin: {
    tier: "super",
    async run({ body, session }) {
      if (typeof body.enabled !== "boolean") return no(SIGNIN_MSG.bad());
      if (body.enabled && !googleConfig()) return no(SIGNIN_MSG.notConfigured());
      const cur = await readGoogleSetting();
      const curVersion = versionOf(cur);
      if (Number(body.expectedVersion) !== curVersion) return no(SIGNIN_MSG.stale());
      const was = !!(cur && cur.enabled === true);
      const summary = was === body.enabled ? fmt("srv:signin:sum-same", "No change")
        : body.enabled ? fmt("srv:signin:sum-google-on", "Google sign-in switched on") : fmt("srv:signin:sum-google-off", "Google sign-in switched off");
      const by = await byName(session), at = new Date().toISOString();
      const next = {
        version: curVersion + 1, enabled: body.enabled, updatedAt: at, updatedBy: by,
        history: [{ version: curVersion + 1, at, by, summary },
                  ...((cur && Array.isArray(cur.history)) ? cur.history : [])].slice(0, HISTORY_MAX),
      };
      if (!(await saveVersioned(GOOGLE_SETTING_KEY, next, curVersion))) return no(SIGNIN_MSG.stale());
      let ended = 0;
      if (!body.enabled) {
        await sql`UPDATE google_signin_attempts SET used_at = NOW() WHERE used_at IS NULL`;
        ended = (await sql`DELETE FROM sessions WHERE method = 'google' RETURNING token_hash`).length;
        await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value->>'m' = 'google'`;
      }
      return ok({ google: googleView(next), ended,
        _log: { summary: fmt("srv:signin:log-google", "Google sign-in (version {v}): {what}", { v: next.version, what: summary }),
                target: GOOGLE_SETTING_KEY, prev: { version: curVersion, enabled: was },
                next: { version: next.version, enabled: next.enabled, sessionsEnded: ended } } });
    },
  },

  /* The one quote list and its Show switch. `quotes` (optional) is the whole list as the editor now has it; `add`
     (optional) is pasted text, one quote per line, appended after it. Blank lines are ignored and a line already in
     the list is not added twice. */
  adminSetSigninQuotes: {
    tier: "super",
    async run({ body, session }) {
      if (typeof body.show !== "boolean") return no(SIGNIN_MSG.bad());
      if (body.quotes != null && (!Array.isArray(body.quotes) || body.quotes.length > QUOTES_MAX * 2)) return no(SIGNIN_MSG.bad());
      if (body.add != null && (typeof body.add !== "string" || body.add.length > QUOTES_MAX * (QUOTE_MAX + 2))) return no(SIGNIN_MSG.bad());
      const cur = await readQuotesSetting();
      const curVersion = versionOf(cur);
      if (Number(body.expectedVersion) !== curVersion) return no(SIGNIN_MSG.stale());
      const before = quotesSettingOf(cur);
      const base = body.quotes == null ? before.quotes : body.quotes.map((q) => (typeof q === "string" ? cleanQuote(q) : "")).filter(Boolean);
      const added = body.add == null ? [] : quotesFromText(body.add);
      const out = [], seen = new Set();
      const lines = [...base, ...added];
      for (let i = 0; i < lines.length; i++) {
        const q = lines[i];
        if (q.length > QUOTE_MAX) {
          const n = i < base.length ? i + 1 : i - base.length + 1;
          return no(SIGNIN_MSG.quoteLong().replace("{n}", String(n)));
        }
        const k = q.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(q);
      }
      if (out.length > QUOTES_MAX) return no(SIGNIN_MSG.quotesMany());
      const plus = out.filter((q) => !before.quotes.includes(q)).length;
      const minus = before.quotes.filter((q) => !out.includes(q)).length;
      const bits = [];
      if (before.show !== body.show) bits.push(body.show ? fmt("srv:signin:sum-shown", "Quotes shown") : fmt("srv:signin:sum-hidden", "Quotes hidden"));
      if (plus || minus) {
        bits.push(out.length === 1 ? fmt("srv:signin:sum-count-one", "1 quote (+{plus}, −{minus})", { plus, minus })
          : fmt("srv:signin:sum-count", "{n} quotes (+{plus}, −{minus})", { n: out.length, plus, minus }));
      }
      const summary = bits.join(" · ") || fmt("srv:signin:sum-same", "No change");
      const by = await byName(session), at = new Date().toISOString();
      const next = {
        version: curVersion + 1, show: body.show, quotes: out, updatedAt: at, updatedBy: by,
        history: [{ version: curVersion + 1, at, by, summary },
                  ...((cur && Array.isArray(cur.history)) ? cur.history : [])].slice(0, HISTORY_MAX),
      };
      if (!(await saveVersioned(QUOTES_KEY, next, curVersion))) return no(SIGNIN_MSG.stale());
      return ok({ quotes: quotesView(next),
        _log: { summary: fmt("srv:signin:log-quotes", "Sign-in quotes (version {v}): {what}", { v: next.version, what: summary }),
                target: QUOTES_KEY, prev: { version: curVersion, show: before.show, count: before.quotes.length },
                next: { version: next.version, show: next.show, count: out.length } } });
    },
  },

  /* The split sign-in page switch (SIGN-IN LAYOUT, 15 November 2026). No reason — the Quotes save carries none, and
     no reason prompt gates this change; the history records who and when only. Off is the current page exactly as it
     stands; on is the split page (Round 7b). Nothing else moves: no session ends and no form changes shape — the page
     a signed-out visitor meets is drawn from this switch at its next load. */
  adminSetSigninLayout: {
    tier: "super",
    async run({ body, session }) {
      if (typeof body.enabled !== "boolean") return no(SIGNIN_MSG.bad());
      const cur = await readLayoutSetting();
      const curVersion = versionOf(cur);
      if (Number(body.expectedVersion) !== curVersion) return no(SIGNIN_MSG.stale());
      const was = !!(cur && cur.enabled === true);
      const summary = was === body.enabled ? fmt("srv:signin:sum-same", "No change")
        : body.enabled ? fmt("srv:signin:sum-layout-on", "Split sign-in page switched on") : fmt("srv:signin:sum-layout-off", "Split sign-in page switched off");
      const by = await byName(session), at = new Date().toISOString();
      const next = {
        version: curVersion + 1, enabled: body.enabled, updatedAt: at, updatedBy: by,
        history: [{ version: curVersion + 1, at, by, summary },
                  ...((cur && Array.isArray(cur.history)) ? cur.history : [])].slice(0, HISTORY_MAX),
      };
      if (!(await saveVersioned(LAYOUT_KEY, next, curVersion))) return no(SIGNIN_MSG.stale());
      return ok({ layout: layoutView(next),
        _log: { summary: fmt("srv:signin:log-layout", "Sign-in layout (version {v}): {what}", { v: next.version, what: summary }),
                target: LAYOUT_KEY, prev: { version: curVersion, enabled: was },
                next: { version: next.version, enabled: next.enabled } } });
    },
  },

  /* ---------------- the two other sites read the quotes ----------------
     Behind their own signatures; without them, or with any failure, these answer exactly like an unknown action. They
     carry the quotes and whether Connect's Google route is available, nothing about any person and nothing from SPILL. */
  /* Both quote reads are answered quietly (11 December 2026, the residual
     timer-door audit; public.mjs › drawQuiet): each site's sign-in page
     asks on its own short cache — the website's is five minutes, exactly
     this database's suspend window — and the list changes only by a save,
     which spoils the note. The Google switch beside SPILL's answer is a
     setting save the same way; its outside configuration changes only by
     a deploy, which no note survives. */
  spillSigninQuotes: {
    tier: "public",
    async quiet({ req, rawBody, deploy, token }) {
      if (!req || rawBody == null || !spillSigned(req, rawBody)) return null;
      const mark = await cleanMark("spill-quotes", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ req, rawBody, quiet }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const reply = ok({ quotes: quotesForPage(await readQuotesSetting()), google: googleAvailableWith(await readGoogleSetting()) });
      if (quiet && quiet.token !== undefined) {
        await markClean("spill-quotes", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },
  publicSigninQuotes: {
    tier: "public",
    async quiet({ req, rawBody, deploy, token }) {
      if (!req || rawBody == null || !publicSigned(req, rawBody)) return null;
      const mark = await cleanMark("pub-quotes", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const reply = ok({ quotes: quotesForPage(await readQuotesSetting()) });
      if (quiet && quiet.token !== undefined) {
        await markClean("pub-quotes", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },
};

/* ---------------- GET /api/google/callback ----------------
 * Google sends the browser here with ?code&state (or ?error when the person cancelled). Every answer is a 303 to one of
 * the three forms, with a short word for what happened and the binding cookie cleared; a success also carries the
 * session cookie. Nothing Google sent is ever put in an address, a log line or a reply. */
export async function googleCallback(req, context) {
  const url = new URL(req.url);
  const ip = clientIp(req);
  const geo = geoFrom(context);
  const cookies = [binderCookie("")];
  const go = (location) => {
    const h = new Headers({ location, "cache-control": "no-store", "referrer-policy": "no-referrer" });
    for (const c of cookies) h.append("set-cookie", c);
    return new Response(null, { status: 303, headers: h });
  };
  const state = String(url.searchParams.get("state") || "");
  const code = String(url.searchParams.get("code") || "");
  const gErr = String(url.searchParams.get("error") || "");
  const binder = readCookie(req.headers, BINDER_COOKIE);

  /* Spent in the statement that reads it: a replayed or raced callback finds nothing. */
  const spent = STATE_RE.test(state)
    ? await sql`UPDATE google_signin_attempts SET used_at = NOW()
                 WHERE state_hash = ${sha256Hex(state)} AND used_at IS NULL RETURNING *`
    : [];
  const a = spent[0];
  if (!a) return go(doorAddress("main", null, "expired"));
  const door = SIGNIN_DOORS.includes(a.door) ? a.door : "main";
  const resume = a.resume || {};
  const back = (word) => go(doorAddress(door, resume, word));
  const activity = { kind: "authentication", destination: door === "spill" ? "spill" : door === "public" ? "public" : "connect",
    method: "google", sessionUse: "new", stage: "authentication" };
  const refuse = async (word, note) => { await logSignin(a.entered_email, false, `google: ${note}`, ip, geo, activity); return back(word); };

  if (!binder || sha256Hex(binder) !== a.binder_hash) return refuse("expired", "began in another browser");
  if (new Date(a.expires_at) <= new Date()) return refuse("expired", "attempt expired");
  if (gErr) return back(gErr === "access_denied" ? "cancelled" : "failed");
  const cfg = googleConfig();
  if (!cfg || !googleAvailableWith(await readGoogleSetting())) return refuse("off", "switched off");
  if (!code || code.length > 2048) return refuse("failed", "no code");
  const gate = geoGate(geo, null);
  if (gate.refused) { await logSignin(a.entered_email, false, gate.note, ip, geo, activity); return back("geo"); }
  if (await isLockedOut(a.entered_email, ip)) { await logSignin(a.entered_email, false, "locked", ip, geo, activity); return back("locked"); }

  let claims;
  try {
    const idToken = await exchangeCode(cfg, { code, verifier: a.verifier });
    claims = await verifyIdToken(cfg, idToken, { nonceHash: a.nonce_hash });
  } catch (e) {
    const why = String((e && e.googleReason) || "failed");
    return refuse(why === "unavailable" ? "unavailable" : "failed", why);
  }
  const match = await matchPerson(a.entered_email, claims);
  if (!match.ok) return refuse(match.reason, match.reason === "taken" ? "google account linked to another person" : "no matching person");
  const rows = await sql`SELECT username, tier, active FROM people WHERE username = ${match.username}`;
  const person = rows[0];
  if (!person) return refuse("nomatch", "no matching person");
  if (!person.active) return refuse("inactive", "inactive");
  /* SETUP (Phase 3, defence in depth): while a fresh instance is closed, the callback
     completes a sign-in only for the operator. A state can only have been minted by
     googleStart, which the router refuses while closed, so this should never fire — it
     stands so the callback is not a door the closed gate never saw. */
  if (!(await instanceLive()) && person.username !== operatorAccount()) return refuse("off", "instance not open");
  /* CENTRE DISABLE (Phase 5 fix round): the same defence in depth for a
     centre disable — while one stands, the callback completes a sign-in
     only for the operator. A state minted before the disable is exactly
     the case this stands for: googleStart is refused by the router while
     disabled, so only an earlier state can reach here. */
  if ((await centreDisabled()) && person.username !== operatorAccount()) return refuse("off", "centre disabled");
  if (!(await bindIdentity(person.username, claims))) return refuse("taken", "google account linked to another person");

  /* GOOGLE-RETIRE, 15 November 2026 — if the starting password still stood when this
     person arrived, this sign-in retires it (netlify/lib/auth.mjs). Here, and only here:
     the person is matched, active and bound, and no session exists yet for the sweep
     inside to end, so the session made below is the one the retirement means to leave
     standing. The outcome rides the sign-in log's note — who, when and the method are
     that row's own fields, and no reason is recorded. */
  const retired = await retireStartingPassword(person.username);
  const heard = a.entered_email === person.username ? "google" : `google · via ${a.entered_email}`;
  await logSignin(a.entered_email, true, retired ? `${heard} · starting password retired` : heard, ip, geo, activity);
  const token = await createSession(person.username, person.tier, "google");
  cookies.push(sessionCookie(token));
  /* "Keep me signed in": the token is minted by signinFinish, which the page calls next with this session; the intent
     waits here for ten minutes, bound to this session and spent once. */
  if (a.remember) {
    const key = `gfin:${crypto.createHash("sha256").update(token).digest("hex")}`;
    await sql`DELETE FROM kv WHERE key LIKE 'gfin:%' AND updated_at < NOW() - INTERVAL '1 day'`;
    await sql`INSERT INTO kv (key, value, updated_at) VALUES (${key}, ${JSON.stringify({ remember: true, exp: Date.now() + ATTEMPT_SECONDS * 1000 })}::jsonb, NOW())
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  }
  return back("done");
}
