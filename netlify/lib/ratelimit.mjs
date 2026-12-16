/* ratelimit.mjs — a daily ceiling on what this site can spend.
 *
 * Nicholas, 1 August 2026: "Rate limiter on live Websites to prevent excession credit use".
 *
 * WHAT THIS CAN AND CANNOT DO, said plainly, because a limiter people believe more than it
 * deserves is worse than none. Netlify bills for the INVOCATION, and this code runs inside the
 * invocation — so a request that gets refused here has already cost what it costs. What it
 * actually prevents is the failure that spends a month's allowance: a loop. A script left
 * running, a retry with no backoff, a probe pointed at production (this project has done that
 * one), a page that re-fetches on every keystroke. Those are the shapes that turn a normal day
 * into nineteen deploys' worth of spend, and every one of them is a single caller repeating
 * itself, which is exactly what a per-caller counter sees.
 *
 * THE CEILINGS ARE BELOW, and read the note above LIMITS before changing any of them — his
 * correction of 1 August 2026 changed what each one DOES, not only how big it is.
 *
 * WHO IS COUNTED, said once, in rateKey() below. A signed-in request is counted against its
 * USERNAME, never its address — the lesson the sign-in lockout paid for: campus wifi shares
 * addresses, and the first run of the IP-based lockout locked out the build machine. A
 * signed-out request's MINUTE is counted against its network (PT-1, 5 October 2026) at a lower
 * ceiling, and its day against one shared "anon" total. The six servers that call with no
 * session each have a bucket of their own, and only a call that has PROVED it is that server
 * is counted there (XSEC-3, 25 October 2026); an unproven one is refused as an unknown action
 * before anything is counted. The browser posting a content-policy report has its own bucket.
 *
 * Corrected 25 October 2026: this paragraph was headed "NOT PER IP" and said signed-out
 * requests share one bucket, and that "whether the rest of the signed-out traffic should be
 * keyed per network instead of sharing "anon" is a semantics change nobody has ruled on". PT-1
 * had made that change three weeks before; checkRate() said so and this did not.
 *
 * THE COUNTER IS ONE UPSERT, in the same table everything else uses, keyed by the day — so it
 * self-expires by simply never being read again, and a stale row costs one dead JSONB blob
 * rather than a cleanup job nobody runs.
 *
 * Corrected 3 December 2026 (NC-8, ruled 21 November 2026): that is now true of the MINUTE
 * counters only. The DAY counts ride the Blobs quiet store where it answers — one read and
 * one write of the day's note there carries the person, the site, the opens and the reports
 * together, seeded from the kv row the first time, so a deploy in the middle of a day loses
 * nothing already counted. A request's database writes fall from three upserts to the one
 * minute upsert. The minute counters keep the upsert because the burst ceiling is the one
 * hard per-person stop and must not lose a count to a race; the sign-in flood ceiling keeps
 * its upsert for the same reason (SEC-002 below). Without Blobs — the local rig, the suites,
 * Blobs failing — the day counts ride the upsert exactly as before, and a limiter that
 * cannot count still fails open, as it always has. Two writers landing on the day note in
 * the same moment can still lose one increment between them; the day figures are a backstop
 * and a meter, and the ceiling that must be exact is the minute's.
 */

import { sql, isLocal } from "./db.mjs";
import { fmtSrv } from "./srvtext.mjs";
import { quietStore } from "./quiet.mjs";

/* HIS CORRECTION, 1 August 2026: "The rate limiter is only important on things that might
   incur credit usage, be careful not to disrupt the user experience."
   That changes what each ceiling DOES, not just how big it is:

   · the per-minute burst is the only per-person HARD stop, because it is the only one that
     distinguishes a person from a loop. 240 in a minute is four a second sustained; nobody
     clicks that and every runaway does it in seconds.
   · the per-person DAY figure is now ADVISORY. It is counted and shown on the admin meter and
     written to the server log, and it never refuses anybody. A director on a long afternoon of
     roster work who got locked out at 3,000 would have no idea why, and the cost of their
     whole day is a rounding error against the thing this exists to stop.
   · the SITE day ceiling stays hard, because that is the actual credit protection — it is the
     only number that can be reached by something nobody is watching.
   A limiter that refuses a real person is a worse outcome than the bill it prevented. */
export const LIMITS = {
  personPerDayAdvisory: 8000,
  personPerMinute: 240,
  sitePerDay: 60000,
  anonPerMinute: 60,
};

/* ---------- THE LOCAL RIG GETS A HIGHER BURST CEILING, AND ONLY THE LOCAL RIG ----------
 *
 * 3 September 2026, found by batch 2. `ops/p2_smoke.mjs` (retired 20 October 2026; `ops/suite_matrix.mjs`
 * now counts its own requests and asserts the limiter refused none) called every action twice — about 230
 * requests, in seconds, as ONE signed-in account — against a per-minute ceiling of 240. It has
 * been passing on a margin of ten calls, and two extra cases were enough to tip a whole run into
 * "The site is receiving requests faster than a person can make them." It would have started
 * failing on its own the next time an action was added, and it would have failed as twelve
 * unrelated assertions rather than as a rate limit.
 *
 * THE CEILING IS RAISED, NOT THE SUITE SPLIT, and the reason is what the suite is for. Its whole
 * value is that it walks the ENTIRE action surface as one caller in one session — signed out,
 * as a member, as a director. Two runs would prove two halves separately and would double the
 * rig's time, because ops/check.mjs gives every suite a database of its own.
 *
 * THE FLAG IS `BSI_LOCAL_DB`, AND IT IS DELIBERATELY NOT A NEW ONE. A new `BSI_RATE_CEILING`
 * would be a variable somebody could set in production by mistake, and the mistake would be
 * silent. This one cannot be: it is the flag that points the backend at a Postgres compiled into
 * the process (netlify/lib/db.mjs), so a production deploy carrying it has no roster, no
 * accounts and no data at all. The switch that raises the ceiling is the switch that makes the
 * site obviously not production.
 *
 * TWENTY TIMES, AND ONLY THE PER-MINUTE BURST. 4,800 requests a minute is far above anything a
 * suite does and far below anything that would let a runaway loop go unnoticed on somebody's
 * laptop. The DAY and SITE ceilings are untouched: they are the credit protection, they are
 * never reached by a suite, and a rig that could not reach them would be a rig that cannot test
 * them.
 *
 * THE SIGN-IN FLOOD CEILING IS UNTOUCHED TOO, and that is not an oversight. It is a security
 * control with a suite that has to be able to REACH it (ops/suite_safety.mjs signs in sixty-one
 * times to prove the refusal), and no rig has a reason to sign in more than sixty times a
 * minute. Raising it would put that suite's proof out of reach. */
const RIG_BURST_MULTIPLIER = 20;
const burstCeiling = (n) => (isLocal() ? n * RIG_BURST_MULTIPLIER : n);

/* Actions that must never be refused, whatever the count says. A limiter that can lock
   somebody out of SIGNING IN has converted a spending guard into an outage, and the person who
   hits it has no way to tell the difference. `forget` is here for the same reason: being unable
   to end a session is a security problem, not a billing one.

   `logout` USED TO BE THE FOURTH NAME AND THERE IS NO SUCH ACTION. MAINT-001, 3 September 2026.
   Signing out is `forget`, which was on the list beside it, so nothing was ever unprotected —
   but the entry read as a promise about an action, and a name that matches nothing is a
   protection nobody can tell apart from one that works. assertRateExemptions() below is why
   the next one cannot survive: it stops the backend booting. */
export const ALWAYS = new Set(["login", "bootstrap", "forget"]);

/* THE NAMES ON THAT LIST ARE ACTIONS, AND THE BACKEND REFUSES TO START IF ONE IS NOT.
   Called from netlify/functions/api.mjs at module load, beside assertTiers() and
   assertGrants(), and it throws for the same reason they do: a check that prints can be
   skipped, unread or dead, and a check that refuses to let the program exist cannot be any of
   those. The failure this closes is silent in both directions — a misspelt name protects
   nothing and says nothing, and a renamed action leaves its exemption behind. */
export function assertRateExemptions(routes) {
  const dead = [...ALWAYS].filter((n) => !Object.prototype.hasOwnProperty.call(routes || {}, n));
  if (dead.length) {
    throw new Error(
      "The rate limiter refuses to load because " + dead.length + " name" + (dead.length === 1 ? "" : "s") +
      " on its never-refuse list " + (dead.length === 1 ? "is" : "are") + " not " +
      (dead.length === 1 ? "an action" : "actions") + ": " + dead.join(", ") +
      "\nAn exemption for an action that does not exist protects nothing and reads as though it " +
      "does. Correct the name in ALWAYS (netlify/lib/ratelimit.mjs) or remove it."
    );
  }
  return ALWAYS.size;
}

/* ---------- THE SIX SERVERS, AND WHAT EACH MUST PROVE — XSEC-3, 25 October 2026 ----------
 *
 * Twenty-three signed-out actions are called by a server, not a person: Badger SPILL's, the public website's, and four
 * Apps Scripts (the newsletter feeder, the mail sender, the newsletter's sends, the volunteer backup). Each has a bucket
 * of its own so that it neither spends nor is spent by what signed-out members share. A list of buckets, not of
 * exemptions: none of these is ever let through uncounted.
 *
 * WHAT WAS WRONG. The bucket was chosen by the action's NAME, and the proof was checked later, by the handler, after
 * the count. So anybody who knew a name could post unsigned calls that were counted in the real server's bucket, and sixty of them a minute shut Badger SPILL out of its own sign-in. The same held for
 * the mail sender and the newsletter's two calls.
 *
 * WHAT IT IS NOW. The router asks the bucket's proof first (the PROOFS map in netlify/functions/api.mjs): the signature
 * over the bytes for SPILL and the public website, the key for the four scripts — each the very function its handler
 * uses, and none of them touches the database. A call that fails is answered "Unknown action.", exactly as the handler
 * would have answered it, and is counted NOWHERE, the way a name that is not an action is counted nowhere. Only a
 * proven call reaches checkRate(), and it is counted in its bucket at the per-person ceiling, 240 a minute — a server
 * that proved itself is one known caller, not a crowd behind one address. Until today these were held to the signed-out
 * sixty, and the public website's file pieces and the volunteer backup were counted per network like a visitor.
 *
 * WHAT GRANTS NOTHING. A User-Agent, a `From` header (RFC 9110 §10.1.2 calls it self-reported, and a crawler's own email
 * address there is a claim anybody can type), any forwarding header, and any marker in the body that is not a valid
 * signature or key. None of them is read here, and none of them is read by the proofs.
 *
 * `__`-PREFIXED, because each is a bucket and not an account (rateToday() hides those fields from the people list), and
 * still counted against `__site`, because every call is a billed invocation. A replay of a captured, genuine request
 * inside its five minutes passes the proof and is counted here, then refused by the handler on its spent nonce; that is
 * the residual, and it needs a request somebody has already captured. */
export const SERVICE_BUCKETS = Object.freeze({
  spillSsoToken: "__spill", spillAccountStatus: "__spill", spillAccountFeed: "__spill", spillReadinessUpdate: "__spill",
  spillPolicyAcceptance: "__spill", spillPolicyDocument: "__spill", spillSuspendAccount: "__spill", spillProfilePhoto: "__spill",
  spillSetProfilePhoto: "__spill", spillResourceExport: "__spill", spillTrainingEvents: "__spill",
  spillApplicantAccount: "__spill", spillAccountSetupLink: "__spill", spillAppointmentUpdate: "__spill",
  /* The onboarding sync (23 November 2026): the profile re-send and the Volunteer Agreement's
     acceptance, signed like every SPILL server door. */
  spillProfileUpdate: "__spill", spillAgreementAcceptance: "__spill",
  publicSsoToken: "__public", publicSsoStatus: "__public", publicFormIngest: "__public", publicFormFilePiece: "__public", publicReceipt: "__public", publicNotify: "__public",
  publicEvents: "__public", publicResourceExport: "__public", publicTeam: "__public", publicWallNotes: "__public", publicAlumniHistory: "__public",
  publicFormDefinitions: "__public", publicFormWording: "__public", publicSaveFormWording: "__public", publicDeliveryDetail: "__public", publicLegalDocuments: "__public",
  /* GOOGLE-SIGNIN, 30 October 2026 — the shared sign-in quotes, read by each site's server (netlify/actions/signin.mjs). */
  spillSigninQuotes: "__spill", publicSigninQuotes: "__public",
  ingestNewsletter: "__mail", mailTransport: "__send", registerEmailSend: "__sends", markEmailSent: "__sends",
  volBackup: "__backup",
});

export function serviceBucket(action) {
  const a = String(action || "");
  return Object.prototype.hasOwnProperty.call(SERVICE_BUCKETS, a) ? SERVICE_BUCKETS[a] : "";
}

/* THE TABLE ABOVE AND THE ROUTER'S PROOFS MUST AGREE, AND THE BACKEND REFUSES TO START IF THEY DO NOT — the reason
   assertRateExemptions() throws. A name here that is not an action, or that a session can reach, or a bucket with no
   proof, would be a door this file believes is locked. Called from netlify/functions/api.mjs at module load. */
export function assertServiceBuckets(routes, proofs) {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  const bad = [];
  for (const [name, bucket] of Object.entries(SERVICE_BUCKETS)) {
    if (!has(routes, name)) bad.push(name + " is not an action");
    else if (routes[name].tier !== "public") bad.push(name + " is not signed-out (tier " + routes[name].tier + ")");
    if (!has(proofs, bucket) || typeof proofs[bucket] !== "function") bad.push(bucket + " has no proof");
  }
  if (bad.length) {
    throw new Error(
      "The rate limiter refuses to load because its server buckets do not match the actions: " +
      [...new Set(bad)].join("; ") +
      "\nCorrect SERVICE_BUCKETS (netlify/lib/ratelimit.mjs) or the PROOFS map in netlify/functions/api.mjs."
    );
  }
  return Object.keys(SERVICE_BUCKETS).length;
}

/* WHO A REQUEST IS COUNTED AGAINST — the one copy. `who` is the day's field, `minute` the minute's, `cap` the minute's
   ceiling before the rig's multiplier. `proven` is the router's word that the server bucket's proof passed; without it a
   service action is counted like any visitor, which is also what a direct caller of checkRate() gets by default. */
export function rateKey({ action, username, ip, proven = false }) {
  const a = String(action || "");
  if (username) return { who: username, minute: username, cap: LIMITS.personPerMinute, person: true };
  const bucket = proven ? serviceBucket(a) : "";
  if (bucket) return { who: bucket, minute: bucket, cap: LIMITS.personPerMinute, person: false };
  if (a === "cspReport") return { who: "__csp", minute: "__csp", cap: LIMITS.anonPerMinute, person: false };
  const net = String(ip || "").trim();
  return { who: "anon", minute: net ? "ip:" + net : "anon", cap: LIMITS.anonPerMinute, person: false };
}

/* ---------- THE SIGN-IN FLOOD CEILING ----------
 *
 * SEC-002, 3 September 2026. `login` is on ALWAYS above and stays there: a SPENDING guard that
 * can lock somebody out of signing in has turned a billing limit into an outage. This is not a
 * spending guard. It is the one thing the exemption left uncovered — a script pointed at the
 * sign-in form, which costs a database wake, a lockout read, an alias lookup, a person read, a
 * credential read and a log write PER ATTEMPT, none of which the exempted action was ever
 * counted for. The read-only audit of 28 August 2026 found the other half of it too: a known
 * address can be held locked on an attacker's schedule, because five wrong guesses lock it for
 * fifteen minutes and nothing limited how fast those guesses could arrive.
 *
 * PER NETWORK, PER MINUTE, AND SIXTY. The number is LIMITS.anonPerMinute — the figure this
 * limiter already declares for signed-out traffic — rather than a second number invented for
 * this door. It is generous for a shared campus network: sixty sign-ins a minute from one
 * address is one a second sustained, and the whole organisation is smaller than that. It is
 * eighteen times the rate the existing fifty-per-network lockout tolerates (fifty failures in
 * fifteen minutes is 3.3 a minute), so it can only ever bite something no group of students
 * produces. And it clears itself in under a minute, where the lockout holds for fifteen.
 *
 * IT REFUSES A CORRECT PASSWORD TOO, and that is deliberate rather than a corner missed.
 *   · It is checked before the account is looked up and before a single hash is computed. That
 *     is the whole reason it helps: a ceiling that had to verify the password first would have
 *     already paid the cost it exists to avoid.
 *   · A ceiling that let the right password through would be a free oracle. An attacker floods
 *     it and reads which attempts got past — the refusal itself would answer the question the
 *     lockout exists to stop anybody asking.
 * The cost, stated: somebody on a network that is being flooded waits up to a minute. The
 * per-address five-in-fifteen lock is untouched by this and still protects the person.
 *
 * WHEN NOBODY CAN SAY WHICH NETWORK, IT DOES NOT APPLY. Every local rig calls the function with
 * no forwarding headers, so the address is "" — and "" is not a network. Counting them all into
 * one bucket would make the eleven suites throttle each other. The same reading `lockoutCounts`
 * already takes for its own per-network half. */
export const LOGIN_FLOOD_MSG =
  "Too many sign-in attempts from this network. Wait a minute and try again.";

export async function checkLoginFlood(ip) {
  const net = String(ip || "").trim();
  if (!net) return null;
  const n = await bump(`m:${minuteKey()}`, `net:${net}`);
  if (n > LIMITS.anonPerMinute) {
    /* KEYED, 10 December 2026 (Connect audit set F3, gap G-B2): the sentence is read
       through fmtSrv at refusal time, so a saved wording wins; LOGIN_FLOOD_MSG above
       stays the built-in default, byte-identical. */
    return { error: fmtSrv("srv:auth:net-flood", LOGIN_FLOOD_MSG), retryAfter: 60, ceiling: "network", count: n };
  }
  return null;
}

/* A BARE SIGN-OUT'S COUNT, ON THE NOTE STORE WHERE IT ANSWERS (set-20 fix,
 * 12 December 2026). Burn hunt round 3 answered a sign-out that presented
 * nothing from the route's `shape`, before any counting, to keep this
 * ceiling's upsert off such a call — and so the call was never counted at
 * all and SWP-1's ceiling stopped applying to bare sign-outs. The count now
 * rides the minute note the CSP reports already ride (rate:csp:m: above):
 * a read and a write of the note, no database statement, so the call still
 * wakes nothing. Where the store does not answer — the local rig, a Blobs
 * failure — the shared upsert counts it, exactly as sign-in is counted.
 * The note is a minute's, keyed by its moment, and swept like the CSP
 * notes: a note a minute, for the minutes behind this one. */
let sweptForget = "";
async function sweepForgetNotes(s, minute) {
  if (sweptForget === minute) return;
  sweptForget = minute;
  const base = Date.parse(minute + ":00Z");
  for (let back = 2; back <= 8; back++) {
    try { await s.delete("rate:f:m:" + new Date(base - back * 60000).toISOString().slice(0, 16)); } catch { /* retried another minute */ }
  }
}
export async function checkForgetFlood(ip) {
  const net = String(ip || "").trim();
  if (!net) return null;
  const s = quietStore();
  if (s) {
    try {
      const minute = minuteKey();
      await sweepForgetNotes(s, minute);
      const key = "rate:f:m:" + minute;
      const held = await s.get(key, { type: "json" });
      const counts = held && typeof held === "object" ? held : {};
      const n = Number(counts[net] || 0) + 1;
      counts[net] = n;
      await s.setJSON(key, counts);
      if (n > LIMITS.anonPerMinute) {
        return { error: fmtSrv("srv:auth:net-flood", LOGIN_FLOOD_MSG), retryAfter: 60, ceiling: "network", count: n };
      }
      return null;
    } catch { /* fall through to the upsert */ }
  }
  return checkLoginFlood(ip);
}

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const minuteKey = (d = new Date()) => d.toISOString().slice(0, 16);

/* One statement, one round trip. `jsonb_set` with `create_missing` means a first request of the
   day creates the row and the counter in the same call rather than needing a read first — a
   read-then-write here would race two concurrent requests into losing one of them. */
async function bump(bucket, field) {
  const rows = await sql`
    INSERT INTO kv (key, value, updated_at)
    VALUES (${"rate:" + bucket}, ${JSON.stringify({ [field]: 1 })}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET
      value = jsonb_set(kv.value, ARRAY[${field}],
                        to_jsonb(COALESCE((kv.value ->> ${field})::bigint, 0) + 1), true),
      updated_at = NOW()
    RETURNING (value ->> ${field})::bigint AS n`;
  return Number((rows[0] || {}).n || 0);
}

/* ---------- THE DAY'S COUNTS IN THE QUIET STORE — NC-8, 3 December 2026 ----------
 *
 * The day's row as one note, `rate:d:<day>`, in the same strong-consistency store the quiet
 * answers use. readDayRow is the one reader: the note when it exists, the kv row when it
 * does not (which is also the seed a first write carries over), the kv row again whenever
 * Blobs cannot be reached. bumpDay counts several fields in the one read and write; with no
 * store, or on any Blobs failure, it falls back to the upsert per field, so the counts are
 * never lost to the move — only, at worst, kept where they always were. */
async function readDayRow(day) {
  const s = quietStore();
  if (s) {
    try {
      const v = await s.get("rate:d:" + day, { type: "json" });
      if (v && typeof v === "object") return v;
    } catch { /* the kv row below is the same counts, one deploy older at worst */ }
  }
  const rows = await sql`SELECT value FROM kv WHERE key = ${"rate:d:" + day}`;
  return ((rows[0] || {}).value) || {};
}

/* The day notes and the policy report's minute notes are keyed by their moment
   and nothing ever deleted one (burn hunt round 2, 11 December 2026): a day
   note a day and a minute note a minute with reports, for ever, beside the kv
   rows auth.mjs already sweeps after two days. The sweep rides the counting
   itself, at most once per instance per day for the day notes (the note that
   just aged past two days, and the week behind it for an instance that was
   away) and once per instance per minute for the report notes. Best-effort:
   a failed delete is retried by the next instance, never an error here. */
let sweptDay = "";
/* Suites: forget the sweep has run, so a seeded aged note can be proved swept. */
export function useRateSweep() { sweptDay = ""; sweptMinute = ""; }
async function sweepDayNotes(s, day) {
  if (sweptDay === day) return;
  sweptDay = day;
  const base = Date.parse(day + "T12:00:00Z");
  for (let back = 2; back <= 8; back++) {
    try { await s.delete("rate:d:" + new Date(base - back * 86400000).toISOString().slice(0, 10)); } catch { /* retried another day */ }
  }
}
let sweptMinute = "";
async function sweepCspNotes(s) {
  const minute = minuteKey();
  if (sweptMinute === minute) return;
  sweptMinute = minute;
  const base = Date.parse(minute + ":00Z");
  for (let back = 2; back <= 8; back++) {
    try { await s.delete("rate:csp:m:" + new Date(base - back * 60000).toISOString().slice(0, 16)); } catch { /* retried another minute */ }
  }
}

async function bumpDay(day, fields) {
  const s = quietStore();
  if (s) {
    try {
      await sweepDayNotes(s, day);
      const v = await readDayRow(day);
      for (const f of fields) v[f] = Number(v[f] || 0) + 1;
      await s.setJSON("rate:d:" + day, v);
      return v;
    } catch { /* fall through to the upserts */ }
  }
  const out = {};
  for (const f of fields) out[f] = await bump(`d:${day}`, f);
  return out;
}

/* Returns null when the request may proceed, or a refusal object when it may not. The refusal
   names WHICH ceiling and says when it lifts, because "you are doing that too much" with no
   number is indistinguishable from the site being broken. */
export async function checkRate({ action, username, ip, proven = false }) {
  if (ALWAYS.has(String(action || ""))) return null;

  /* THE POLICY-REPORT BUCKET IS ITS OWN — SEC-6 / AUTHZ-10, 16 September 2026.
     netlify.toml sends `report-uri /api` on its content policy to every visitor on every
     page, and api.mjs answers those reports through this function with username null. Until
     today they bumped the field named "anon" — the SAME counter `resume` and `noticeDoc` are
     measured against — so forty members' browser extensions, or one page reporting in a loop,
     could spend the signed-out budget and stop remembered devices coming back for a minute
     each time. The ceiling on reports is deliberate and stays exactly where it was (it is what
     bounds how much a browser can write into this project's log), but it is now its OWN 60 a
     minute and cannot be spent by, or spend, anything a member does.
     `__`-PREFIXED LIKE `__site`, because it is a bucket and not an account: rateToday() below
     lists the fields of this row as people, and a field called "csp" would appear on the
     director's spending meter as somebody's name.
     STILL COUNTED AGAINST `__site`, deliberately. That ceiling is the credit protection and a
     report is a billed invocation like any other; splitting it out there would hide real
     spend. */
  /* THE MAIL FEEDER IS ITS OWN BUCKET TOO, 3 October 2026, for the same reason: it is a caller
     with no session, and a backfill posting a message a second must not spend the budget
     `resume` and `noticeDoc` share. Still counted against `__site`. */
  /* PT-1 (PENTEST-20260904, addendum 9 Batch 1, 5 Oct 2026) — A SIGNED-OUT CALLER IS COUNTED BY ITS NETWORK, so one
     person's sixty requests a minute no longer stop `resume` and `noticeDoc` for everybody signed out. A request with no
     address shares the single `anon` field rather than going uncounted (his ruling, 4 September); the ceiling stays 60.
     ONLY THE MINUTE IS KEYED BY ADDRESS. The day's row is what rateToday() lists on the director's spending meter, so it
     keeps one `anon` total and never names a network; the minute rows are swept after two days like every `rate:` row. */
  /* THE MAIL SENDER IS ITS OWN BUCKET, 8 October 2026 (WELCOME-EMAIL), for the feeder's reason: a caller with no
     session, whose run of ten sends and ten reports must not spend what `resume` and `noticeDoc` share. `__send`,
     because `__mail` is the newsletter feeder's. Still counted against `__site`. */
  /* THE NEWSLETTER SCRIPT'S TWO CALLS, 16 October 2026 (addendum 14): registerEmailSend and markEmailSent arrive with
     no session from Google's servers, behind EMAIL_SENDS_KEY. Their own bucket for the feeder's reason; still counted
     against `__site`. */
  /* BADGER SPILL'S SERVER — its signed calls arrive with no session from one egress address, and
     must neither spend nor be spent by the budget signed-out members share. Its own bucket, still
     counted against `__site`. `spillSsoAuthorize` is not here: it carries a member's session. */
  /* XSEC-3, 25 October 2026 — THOSE BUCKETS ARE NOW EARNED, not named: rateKey() puts a call in one only when the router
     says its proof passed, and the table of which action is whose is SERVICE_BUCKETS above. The rules in the notes
     above are unchanged; the chain of names that carried them is rateKey(). */
  const k = rateKey({ action, username, ip, proven });
  const day = dayKey(), minute = minuteKey();

  const perMin = await bump(`m:${minute}`, k.minute);
  const minCap = burstCeiling(k.cap);
  if (perMin > minCap) {
    return { error: `The site is receiving requests faster than a person can make them, so it has paused this account for a minute. If you were just clicking normally, try again in a moment and tell a director.`, retryAfter: 60, ceiling: "minute", count: perMin };
  }

  /* Counted and logged, NEVER refused. The day's two counts are one quiet-store note now
     (bumpDay above, NC-8); the minute's upsert above is the request's only database write. */
  const dayCounts = await bumpDay(day, [k.who, "__site"]);
  const perDay = Number(dayCounts[k.who] || 0);
  if (k.person && perDay === LIMITS.personPerDayAdvisory + 1) {
    console.warn("rate advisory: %s has passed %d requests today", k.who, LIMITS.personPerDayAdvisory);
  }

  const site = Number(dayCounts.__site || 0);
  if (site > LIMITS.sitePerDay) {
    return { error: `The site has reached its daily request ceiling. This is a safety limit on running costs, not a fault, and it resets at midnight UTC. Tell a director — if this is real use rather than something stuck, the ceiling can be raised.`, retryAfter: 3600, ceiling: "site", count: site };
  }
  return null;
}

/* ---------- THE POLICY REPORT'S CEILING, WITHOUT THE DATABASE — 11 December 2026 ----------
 * A content-policy report's whole product is one line in the function log, but counting it
 * through checkRate() paid the minute counter's database upsert on every report — a browser
 * extension violating the policy on every page a member opens woke the database for a log
 * line, the Q-1272 shape (the residual timer-door audit). The minute count now rides the
 * quiet store beside the day counts (NC-8's move, one bucket further): a note per minute,
 * read and rewritten, so a report runs no statement at all once the day's note stands.
 * Two reports landing in the same moment can lose one increment between them, as the day
 * counts already can; what this ceiling bounds is log volume, and an approximate bound
 * bounds it. The day counts still go through bumpDay, so the meter's __csp figure and the
 * site ceiling keep their meaning; bumpDay's one seed read is once a day, not a cadence.
 * Without the store — the local rig, Blobs failing — the report is counted exactly as
 * before, through checkRate and its upsert: a limiter that cannot count in the note store
 * still counts, it just wakes the database to do it. Returns a refusal object over either
 * ceiling, as checkRate does, or null. */
export async function checkCspReport() {
  const s = quietStore();
  if (s) {
    try {
      await sweepCspNotes(s);
      const key = "rate:csp:m:" + minuteKey();
      const held = await s.get(key, { type: "json" });
      const n = Number((held && held.n) || 0) + 1;
      await s.setJSON(key, { n });
      const dayCounts = await bumpDay(dayKey(), ["__csp", "__site"]);
      if (n > burstCeiling(LIMITS.anonPerMinute)) {
        return { error: "", retryAfter: 60, ceiling: "minute", count: n };
      }
      const site = Number(dayCounts.__site || 0);
      if (site > LIMITS.sitePerDay) {
        return { error: "", retryAfter: 3600, ceiling: "site", count: site };
      }
      return null;
    } catch { /* fall through to the counted path below */ }
  }
  return checkRate({ action: "cspReport", username: null, ip: "" });
}

/* ---------- THE OPEN-COUNT PICTURE'S CEILING — addendum 14, 16 October 2026 ----------
 *
 * A picture fetch is a GET that never reaches checkRate(): it is answered by the /o/ branch in netlify/functions/api.mjs,
 * with the same 43 bytes whatever happens, because a broken picture in somebody's inbox is worse than a missed count. So
 * it cannot be REFUSED; what this decides is whether it is RECORDED. Every fetch is a billed invocation and counts against
 * `__site` like any other; the fetches themselves also count in `__open`, and past either ceiling the picture is still
 * sent and nothing is written. A run of made-up addresses can spend the day's invocations — exactly as a run of POSTs to
 * /api can — but it cannot fill a table.
 *
 * NOT PER NETWORK AND NOT PER PERSON: the fetch is read for its path and nothing else (the boundary at the top of
 * netlify/actions/opens.mjs), so there is no address to key a minute on. One mailbox inflating one send is stopped where
 * the send is known, per code, in opens.mjs. */
export const OPEN_DAY_MAX = 20000;
export async function openFetchRecordable() {
  const day = dayKey();
  const counts = await bumpDay(day, ["__open", "__site"]);
  return Number(counts.__open || 0) <= OPEN_DAY_MAX && Number(counts.__site || 0) <= LIMITS.sitePerDay;
}

/* What the admin panel shows. Read-only, and it does NOT record who did what — it reports
   totals per account for the current day only, which is a spending figure, not a record of
   behaviour. Iron rule 9 is about observing what somebody LOOKED AT; a request count for
   billing is neither stored beyond the day nor tied to any page. */
export async function rateToday() {
  const v = await readDayRow(dayKey());
  const site = Number(v.__site || 0);
  /* THE POLICY-REPORT BUCKET, BESIDE THE SITE TOTAL AND NOT AMONG THE PEOPLE. R5, 16 September
     2026: SEC-6 gave reports their own `__csp` field and the filter below hides every `__` field,
     so report volume was visible NOWHERE while `__site` still counted it — seven on the meter,
     two in the list, five unattributable. Before SEC-6 the reports were (wrongly) inside `anon`,
     so at least the arithmetic reconciled. netlify.toml asks for a week of reports to be READ
     before the policy is made enforcing, and an operator watching the site ceiling climb could
     not tell members from a page reporting in a loop.
     It is its own number rather than a row in `people` for the reason the filter exists: a field
     called "csp" on that list would read as somebody's name. */
  const csp = Number(v.__csp || 0);
  /* The open-count picture's fetches today (addendum 14), beside the reports for the same reason: `__site` counts them,
     and a meter that could not say so would leave the difference unattributable. */
  const opens = Number(v.__open || 0);
  const people = Object.entries(v)
    /* `__`-PREFIXED FIELDS ARE BUCKETS, NOT ACCOUNTS — `__site` and, since SEC-6, `__csp`.
       Filtering the prefix rather than the one name means the next bucket cannot arrive on
       this screen looking like a member nobody can find in the roster. */
    .filter(([k]) => !k.startsWith("__"))
    .map(([k, n]) => ({ who: k, n: Number(n) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 10);
  return { day: dayKey(), site, csp, opens, ceiling: LIMITS.sitePerDay, people, limits: LIMITS };
}
