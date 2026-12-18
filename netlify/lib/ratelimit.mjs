/* Fixed-window rate limits in Postgres. Buckets are keyed by an HMAC of the network address (never
 * the address itself) plus the action, and rows older than two days are swept by the worker. */

import { config } from "./config.mjs";
import { hmacHex } from "./crypto.mjs";
import { SpillError } from "./errors.mjs";
import { parseAddress } from "./signins.mjs";

export const LIMITS = {
  // Generous per network: campus wifi puts many students behind one address, and the CAPTCHA is
  // the per-person check. These stop scripted floods, not people.
  "intake.ip": { windowSec: 600, max: 30 },
  "intake.ip.day": { windowSec: 86400, max: 300 },
  "intake.global": { windowSec: 60, max: 60 },
  "recipient.exchange.ip": { windowSec: 600, max: 30 },
  "recipient.lost.ip": { windowSec: 3600, max: 5 },
  // Submitter rights requests (domain/rights.mjs): the link ask is rare and CAPTCHA-checked, like the lost-link ask.
  "rights.request.ip": { windowSec: 3600, max: 5 },
  "rights.exchange.ip": { windowSec: 600, max: 30 },
  "rights.file.ip": { windowSec: 600, max: 30 },
  "auth.login.ip": { windowSec: 600, max: 30 },
  "staff.write": { windowSec: 60, max: 120 },
  // Master admin sign-in (/portal/a, a password only): these keep a guesser to a handful of tries an
  // hour, per network, per account and across the whole site.
  "auth.master.ip": { windowSec: 900, max: 10 },
  "auth.master.account": { windowSec: 3600, max: 12 },
  "auth.master.global": { windowSec: 900, max: 40 },
  // Local account sign-in (standalone identity, Phase 2 W2): the master door's limits, its own buckets.
  "auth.local.ip": { windowSec: 900, max: 10 },
  "auth.local.account": { windowSec: 3600, max: 12 },
  "auth.local.global": { windowSec: 900, max: 40 },
  "auth.local.set.ip": { windowSec: 900, max: 30 },
  // Step-up passkey ceremonies (lib/stepup.mjs), per person: enrolment finishes and proofs.
  "auth.stepup": { windowSec: 900, max: 30 },
  "central.disable.ip": { windowSec: 900, max: 30 },    // signed disable instructions; the signature is the credential, the bucket slows probing
  "central.status.ip": { windowSec: 900, max: 30 },    // signed status reads (Phase 5): the same discipline, its own bucket
  "central.distribution.ip": { windowSec: 900, max: 30 },    // signed share distributions (Phase 5)
  "central.reinstate.ip": { windowSec: 900, max: 30 },    // signed reinstatements (Phase 5)
  "platform.request.ip": { windowSec: 900, max: 10 },    // platform sign-in links: few admins, few asks
  "platform.exchange.ip": { windowSec: 900, max: 30 },   // a link is one use and 30 minutes; guessing buys nothing
  "platform.me.ip": { windowSec: 900, max: 60 },         // the platform page asking who it is; a status poll, not a door
  // Feedback from the private response page (ratings and testimonials).
  "feedback.ip": { windowSec: 3600, max: 20 },
  "feedback.global": { windowSec: 3600, max: 300 },
  // Student Supporter applications (/apply/) and the applicant's own page (/join/).
  "apply.ip": { windowSec: 600, max: 20 },
  "apply.ip.day": { windowSec: 86400, max: 200 },
  "apply.global": { windowSec: 60, max: 60 },
  "join.exchange.ip": { windowSec: 600, max: 30 },
  "join.lost.ip": { windowSec: 3600, max: 5 },
  "join.write.ip": { windowSec: 600, max: 120 },
  "forms.upload": { windowSec: 3600, max: 40 },
  // Every POST to /api from one network, before anything else is looked at (10 October 2026): a ceiling far
  // above what a campus network's real use reaches, so a flood of requests with made-up sessions stops early.
  "api.ip": { windowSec: 600, max: 3000 },
  // Signed-in reads, per person: a portal page asks for a handful; this stops a script walking every record.
  "staff.read": { windowSec: 60, max: 600 },
  // A SPILLer's private response page and an applicant's own page, and leaving either.
  "recipient.read.ip": { windowSec: 600, max: 300 },
  "join.read.ip": { windowSec: 600, max: 300 },
  "session.close.ip": { windowSec: 600, max: 60 },
  // The sign-in round trip's return leg.
  "auth.callback.ip": { windowSec: 600, max: 60 },
  // Report a Bug on the website (lib/bugs.mjs): a few an hour from one network, behind the CAPTCHA.
  "bug.ip": { windowSec: 3600, max: 10 },
  "bug.ip.day": { windowSec: 86400, max: 40 },
  "bug.global": { windowSec: 3600, max: 200 },
  // The Alumni page's sign-up form.
  "alumni.ip": { windowSec: 3600, max: 10 },
  "alumni.ip.day": { windowSec: 86400, max: 30 },
  "alumni.global": { windowSec: 60, max: 30 },
  // An email's wave drawn at the site's address (public.mjs › WAVE_PATH), counted only when it isn't already kept: the
  // real ones are a handful of names, each drawn once an instance; a moving one costs about a tenth of a second.
  "public.wave": { windowSec: 600, max: 30 },
  // The public reads whose address an outsider can vary at will — a resource search, an asset id — so each made-up one
  // gets past the CDN's cache to the database, and the application form's read, which is never cached (abuse audit,
  // 25 October 2026). The plain addresses every page asks for are answered from the CDN and seldom reach here; this is
  // far above a campus network searching or opening the form.
  "public.read.ip": { windowSec: 600, max: 600 },
};

/* The secret behind bucket keys and the intake duplicate check. Production refuses to run without a
 * real one: a known key would let anyone with the table reverse an IPv4 bucket in minutes. */
export function rateSecret() {
  const c = config();
  if (c.rateKey.length >= 32) return c.rateKey;
  if (c.isProduction) throw new SpillError("config.missing", "SPILL_RATE_KEY missing", { status: 503 });
  return "development-rate-key-not-for-production";
}

/* One network, one bucket. An IPv6 address counts as its /64: one host can use every address in it, so stepping
 * through them would buy a fresh allowance each time (security audit run 1). IPv4 counts per address, as written
 * or as IPv6 ("::ffff:192.0.2.7"); anything that doesn't parse, as written. */
export function networkKey(ip) {
  const a = parseAddress(ip);
  const subject = !a ? String(ip || "unknown") : a.family === 4 ? `v4:${a.n}` : `v6:${(a.n >> 64n).toString(16)}/64`;
  return hmacHex(rateSecret(), subject).slice(0, 32);
}

export async function hit(db, name, subject, now = Date.now()) {
  const rule = LIMITS[name];
  if (!rule) throw new Error(`unknown rate limit ${name}`);
  const start = new Date(Math.floor(now / 1000 / rule.windowSec) * rule.windowSec * 1000);
  const bucket = `${name}:${subject}`;
  const r = await db.query(
    `INSERT INTO rate_buckets (bucket, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_buckets.count + 1 RETURNING count`,
    [bucket, start]);
  if (Number(r.rows[0].count) > rule.max) {
    const retryAfter = Math.ceil((start.getTime() + rule.windowSec * 1000 - now) / 1000);
    throw new SpillError("rate.limited", "rate limited", { status: 429, extra: { retryAfter } });
  }
}

/* Counting in the same table, without a limit and without refusing: a tally a caller reads, adds to
 * and clears itself. The master sign-in's CAPTCHA gate (netlify/actions/master.mjs) keeps its failed
 * attempts this way — counted per account, cleared by a success — where hit()'s buckets are the
 * allowances themselves and stay as they are. Rows are swept with the buckets (older than two days). */
function windowStart(windowSec, now) {
  return new Date(Math.floor(now / 1000 / windowSec) * windowSec * 1000);
}

export async function countHits(db, name, subject, windowSec, now = Date.now()) {
  const r = await db.query(
    `SELECT count FROM rate_buckets WHERE bucket = $1 AND window_start = $2`,
    [`${name}:${subject}`, windowStart(windowSec, now)]);
  return r.rows.length ? Number(r.rows[0].count) : 0;
}

export async function bumpHit(db, name, subject, windowSec, now = Date.now()) {
  const r = await db.query(
    `INSERT INTO rate_buckets (bucket, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_buckets.count + 1 RETURNING count`,
    [`${name}:${subject}`, windowStart(windowSec, now)]);
  return Number(r.rows[0].count);
}

export async function clearHits(db, name, subject) {
  await db.query(`DELETE FROM rate_buckets WHERE bucket = $1`, [`${name}:${subject}`]);
}
