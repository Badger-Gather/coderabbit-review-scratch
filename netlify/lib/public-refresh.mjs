/* public-refresh.mjs — TELLING THE PUBLIC WEBSITE A TEAM PHOTO CHANGED. 23 November 2026.
 *
 * The public website keeps its own copy of each Our Team photo (its PUBLIC-TEAM-IMAGE-SPEED
 * work). When a photo changes here, this sender posts one small signed note to the website's
 * refresh door — POST /api/team-photo-refresh — carrying either the person's new photo
 * version or the word that the photo is gone. The website answers by re-reading the photo
 * from Connect, or dropping its copy, so the note itself carries no picture and nothing
 * personal beyond the opaque team id the roster already publishes.
 *
 * THE SIGNING IS THE PUBLIC DOOR'S OWN. The note is signed exactly the way the public
 * website signs its calls INTO Connect (netlify/lib/public-service.mjs): an HMAC over
 * `${ts}\n${nonce}\nPOST\n/api/team-photo-refresh\n${sha256(body)}`, carried in the
 * x-public-* headers, keyed by a secret from the same PUBLIC_SITE_SERVICE_KEYS ring the
 * inbound door verifies against. The website holds the matching secret as its
 * PUBLIC_SITE_SERVICE_SECRET and accepts only its one configured key id, so when the ring
 * here holds more than one usable key, PUBLIC_SITE_SEND_KEY_ID names the one to sign with;
 * with exactly one usable key there is nothing to choose, and with none the sender is off.
 *
 * A FAILED NOTE IS NOT LOST, AND A LOST ONE IS NOT FATAL. The caller (noteTeamPhoto in
 * netlify/actions/public.mjs) leaves a marker in kv when a send fails, and the next roster
 * read the website makes retries from the state as it then stands. The website also
 * re-reads any kept copy older than its freshness window, so even a note that never lands
 * only delays the correction.
 *
 * THE LOCAL RIG NEVER SENDS. Under BSI_LOCAL_DB (the check suites' in-memory database) the
 * sender stays silent unless a suite has installed a stand-in transport with
 * useTeamPhotoFetch — the same seam shape as useKbFetch in kbfresh.mjs — so no check run
 * can reach the real website, and a suite that never installs one sees no marker, no call
 * and no extra database statement.
 */
import crypto from "node:crypto";
import { publicKeys } from "./public-service.mjs";
import { signatureBase } from "./spill-service.mjs";
import { kvSet, kvDel, kvPrefixKeys } from "./store.mjs";

export const TEAM_PHOTO_REFRESH_PATH = "/api/team-photo-refresh";
const PENDING_PREFIX = "teamphoto-pending:";
const SEND_TIMEOUT_MS = 3000;

let fetchImpl = null;
/* A suite (or the local end-to-end proof) installs the transport; null restores the real one. */
export function useTeamPhotoFetch(fn) { fetchImpl = typeof fn === "function" ? fn : null; }

/* The public website's own address. PUBLIC_SITE_URL may name another origin (the local
   proof points it at a receiver running on this machine); anything that is not a plain
   http(s) origin is ignored and the live address stands. */
export function publicSiteOrigin() {
  const raw = String(process.env.PUBLIC_SITE_URL || "").trim();
  if (raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch { /* not an address at all — the live one stands */ }
  }
  return "https://badgersupports.org";
}

/* Which key signs, and its secret: the id PUBLIC_SITE_SEND_KEY_ID names when it is set —
   and when it is set but names no usable key, the sender is off rather than silently
   signing with another key the website may already have retired. Unset, the ring's only
   usable key signs, when there is exactly one. No configuration is a normal state (the
   sender is off until the keys are set), never an error. */
export function teamPhotoSendConfig() {
  const ring = publicKeys();
  const named = String(process.env.PUBLIC_SITE_SEND_KEY_ID || "").trim();
  if (named) return ring[named] ? { keyId: named, secret: ring[named] } : null;
  const ids = Object.keys(ring);
  if (ids.length === 1) return { keyId: ids[0], secret: ring[ids[0]] };
  return null;
}

/* Armed = there is a key to sign with AND sending may leave this process: always in
   production; in the local rig only behind an installed transport. */
export function teamPhotoSenderArmed() {
  if (!teamPhotoSendConfig()) return false;
  if (fetchImpl) return true;
  return process.env.BSI_LOCAL_DB !== "1";
}

/* One signed note. Resolves true when the website answered 2xx; false for anything else —
   a refusal, a network failure, a timeout — and never throws: the photo save that caused
   the note has already succeeded and must not hear about this. */
export async function sendTeamPhotoNote(note) {
  const cfg = teamPhotoSendConfig();
  if (!cfg) return false;
  const body = JSON.stringify(note);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(18).toString("base64url");
  const signature = crypto.createHmac("sha256", cfg.secret)
    .update(signatureBase(ts, nonce, "POST", TEAM_PHOTO_REFRESH_PATH, body)).digest("base64url");
  const send = fetchImpl || globalThis.fetch;
  if (typeof send !== "function") return false;
  try {
    const res = await send(publicSiteOrigin() + TEAM_PHOTO_REFRESH_PATH, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-public-key-id": cfg.keyId,
        "x-public-timestamp": ts,
        "x-public-nonce": nonce,
        "x-public-signature": signature,
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return !!(res && res.status >= 200 && res.status < 300);
  } catch {
    return false;
  }
}

/* The retry markers. Only the username is stored — never the note — because the note is
   recomputed from the person's state as it stands when the retry runs, so a photo changed
   twice more since sends only the newest version. */
export async function markTeamPhotoPending(username) {
  await kvSet(PENDING_PREFIX + username, { at: Date.now() });
}
export async function clearTeamPhotoPending(username) {
  await kvDel(PENDING_PREFIX + username);
}
export async function pendingTeamPhotoUsernames(limit = 25) {
  const keys = await kvPrefixKeys(PENDING_PREFIX);
  return keys.slice(0, limit).map((key) => key.slice(PENDING_PREFIX.length));
}
