/* PORTAL SIGN-INS AND BANNED ADDRESSES — the owner, 11 October 2026: "I also need to have a sign in log, and
 * a last signed in to the portal, and I need to be able to ban IP addresses".
 *
 *   the log      every portal sign-in attempt (Connect, the Admin password, an Admin's linked Connect account),
 *                who it was when SPILL knows, whether it worked and why not, and the network address and
 *                browser it came from. Portal sign-ins only: nothing here is ever about a SPILLer, and nothing
 *                typed into a failed Admin sign-in is kept. Kept SIGNIN_LOG_DAYS, then swept.
 *   last in      people.last_signin_at, set by every successful sign-in.
 *   bans         an address, or a range in CIDR form ("192.0.2.0/24", "2001:db8::/48"). A banned address can't
 *                sign in, use the portal, or open an applicant's onboarding page (router.mjs). The public SPILL
 *                form, the application and a SPILLer's private response page stay open (the owner's ruling:
 *                campus networks put many students behind one address). Nobody can ban the address they are
 *                using, and a range wider than /16 (IPv4) or /32 (IPv6) is refused, so a slip can't lock
 *                SPILL's own staff out. Lifting a ban keeps its row.
 * The router asks banFor() on the requests it guards; the list is read at most every BAN_CACHE_MS per
 * server instance, so a new ban reaches every instance within that time (the one that made it at once). */

import { masterAccounts } from "./master.mjs";
import { SpillError, errTag } from "./errors.mjs";
import { audit } from "./audit.mjs";
import { rolesFromLabels, holdsAdminLabel, holdsAdminTitle, ADMIN_ROLE } from "./roles.mjs";

export const SIGNIN_LOG_DAYS = 180;
const BAN_CACHE_MS = 30 * 1000;

/* ---------- addresses ---------- */

function v4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return null;
  return parts.reduce((acc, n) => (acc << 8n) | BigInt(n), 0n);
}

function v6(s) {
  if (!/^[0-9a-f:.]+$/.test(s) || !s.includes(":")) return null;
  let body = s;
  let tail = [];
  // An IPv4 tail ("::ffff:192.0.2.1") is the last two groups.
  const cut = s.lastIndexOf(":");
  if (s.slice(cut + 1).includes(".")) {
    const n = v4(s.slice(cut + 1));
    if (n === null) return null;
    tail = [Number(n >> 16n), Number(n & 0xffffn)];
    body = s.slice(0, cut + 1);
    if (!body.endsWith("::")) body = body.slice(0, -1);
  }
  const halves = body.split("::");
  if (halves.length > 2) return null;
  const groups = (x) => (x === "" ? [] : x.split(":"));
  const head = groups(halves[0]);
  const rest = halves.length === 2 ? groups(halves[1]) : null;
  if ([...head, ...(rest || [])].some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const known = head.length + (rest ? rest.length : 0) + tail.length;
  if (rest === null ? known !== 8 : known > 7) return null;
  const all = [...head.map((g) => parseInt(g, 16)), ...Array(rest === null ? 0 : 8 - known).fill(0), ...(rest || []).map((g) => parseInt(g, 16)), ...tail];
  return all.reduce((acc, n) => (acc << 16n) | BigInt(n), 0n);
}

/* "192.0.2.7" → { family: 4, n }, "2001:db8::1" → { family: 6, n }. An IPv4 address written as IPv6
 * ("::ffff:192.0.2.7") is the IPv4 address. Null for anything else. */
export function parseAddress(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!s || s.length > 45) return null;
  const four = v4(s);
  if (four !== null) return { family: 4, n: four };
  const six = v6(s);
  if (six === null) return null;
  if (six >> 32n === 0xffffn) return { family: 4, n: six & 0xffffffffn };
  return { family: 6, n: six };
}

const BITS = { 4: 32, 6: 128 };
const WIDEST = { 4: 16, 6: 32 };

/* An address or range as a ban stores it: { pattern, family, net, prefix } or a reason it can't be one. */
export function parsePattern(raw) {
  const s = String(raw || "").trim().toLowerCase();
  const [addr, len, extra] = s.split("/");
  if (extra !== undefined) return { error: "invalid" };
  const a = parseAddress(addr);
  if (!a) return { error: "invalid" };
  const bits = BITS[a.family];
  let prefix = bits;
  if (len !== undefined) {
    if (!/^\d{1,3}$/.test(len)) return { error: "invalid" };
    prefix = Number(len);
    if (prefix > bits) return { error: "invalid" };
  }
  if (prefix < WIDEST[a.family]) return { error: "too_wide" };
  const shift = BigInt(bits - prefix);
  const net = (a.n >> shift) << shift;
  return { pattern: prefix === bits ? formatAddress(a.family, net) : `${formatAddress(a.family, net)}/${prefix}`, family: a.family, net, prefix };
}

function formatAddress(family, n) {
  if (family === 4) return [24n, 16n, 8n, 0n].map((s) => String((n >> s) & 255n)).join(".");
  const groups = [];
  for (let i = 7; i >= 0; i--) groups.push(((n >> BigInt(i * 16)) & 0xffffn).toString(16));
  // The longest run of zero groups becomes "::".
  let best = [-1, 0], cur = [-1, 0];
  groups.forEach((g, i) => {
    if (g === "0") { if (cur[0] < 0) cur = [i, 0]; cur[1] += 1; if (cur[1] > best[1]) best = [...cur]; }
    else cur = [-1, 0];
  });
  if (best[1] < 2) return groups.join(":");
  return `${groups.slice(0, best[0]).join(":")}::${groups.slice(best[0] + best[1]).join(":")}`;
}

export function matches(ban, ip) {
  const a = parseAddress(ip);
  if (!a || a.family !== ban.family) return false;
  const shift = BigInt(BITS[a.family] - ban.prefix);
  return (a.n >> shift) === (ban.net >> shift);
}

/* ---------- the ban list ---------- */

let cache = { at: 0, list: null };
export function clearBanCache() { cache = { at: 0, list: null }; }

async function activeBans(db, now = Date.now()) {
  if (cache.list && now - cache.at < BAN_CACHE_MS) return cache.list;
  const rows = (await db.query(`SELECT id, pattern FROM ip_bans WHERE lifted_at IS NULL`)).rows;
  cache = { at: now, list: rows.map((r) => ({ id: r.id, ...parsePattern(r.pattern) })).filter((b) => !b.error) };
  return cache.list;
}

/* The ban an address falls under, or null. An unknown address (no header) is never banned. */
export async function banFor(db, ip) {
  if (!ip) return null;
  return (await activeBans(db)).find((b) => matches(b, ip)) || null;
}

export async function assertNotBanned(db, ip) {
  if (await banFor(db, ip)) throw new SpillError("auth.banned", "this network address is banned", { status: 403 });
}

export async function addBan(db, actor, { pattern, note = "", ownIp = "" }) {
  const p = parsePattern(pattern);
  if (p.error) throw new SpillError(p.error === "too_wide" ? "ban.too_wide" : "ban.invalid", "not an address SPILL can ban");
  if (ownIp && matches(p, ownIp)) throw new SpillError("ban.own_address", "that is the address you are signed in from");
  const r = await db.query(
    `INSERT INTO ip_bans (pattern, note, created_by) VALUES ($1, $2, $3) ON CONFLICT (pattern) WHERE lifted_at IS NULL DO NOTHING RETURNING id`,
    [p.pattern, String(note || "").trim().slice(0, 300), actor.personId]);
  if (!r.rows.length) throw new SpillError("ban.exists", "that address is already banned");
  await audit(db, { actorId: actor.personId, action: "ip.ban", targetType: "ip_ban", targetId: String(r.rows[0].id), details: { pattern: p.pattern } });
  clearBanCache();
  return { id: r.rows[0].id, pattern: p.pattern };
}

export async function liftBan(db, actor, id) {
  const r = await db.query(`UPDATE ip_bans SET lifted_at = NOW(), lifted_by = $2 WHERE id = $1 AND lifted_at IS NULL RETURNING pattern`, [Number(id) || 0, actor.personId]);
  if (!r.rows.length) throw new SpillError("not_found", "no such ban", { status: 404 });
  await audit(db, { actorId: actor.personId, action: "ip.unban", targetType: "ip_ban", targetId: String(id), details: { pattern: r.rows[0].pattern } });
  clearBanCache();
  return {};
}

export async function listBans(db) {
  return (await db.query(
    `SELECT b.id, b.pattern, b.note, b.created_at, b.lifted_at, c.name AS created_by, l.name AS lifted_by
       FROM ip_bans b LEFT JOIN people c ON c.id = b.created_by LEFT JOIN people l ON l.id = b.lifted_by
      ORDER BY (b.lifted_at IS NULL) DESC, b.created_at DESC LIMIT 200`)).rows;
}

/* ---------- the log ---------- */

const agentOf = (req) => String((req && req.headers && req.headers.get("user-agent")) || "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 160);

/* One attempt. `person` is the people row when SPILL knows who it was. Never throws: a sign-in must not fail
 * because its log row couldn't be written. */
export async function recordSignin(db, { personId = null, method, outcome = "ok", reason = "", ip = "", req = null }) {
  try {
    await db.query(`INSERT INTO signin_log (person_id, method, outcome, reason, ip, agent) VALUES ($1, $2, $3, $4, $5, $6)`,
      [personId, method, outcome, String(reason || "").slice(0, 80), String(ip || "").slice(0, 64), agentOf(req)]);
    if (personId && outcome === "ok") {
      await db.query(`UPDATE people SET last_signin_at = NOW() WHERE id = $1`, [personId]);
      // Retention runs here too, so it doesn't wait for the scheduler (worker.mjs › housekeeping also sweeps).
      await sweepSignins(db);
    }
  } catch (e) {
    console.error("sign-in not logged:", errTag(e));
  }
}

/* A banned address trying to sign in again and again writes one row a minute, not one per try. */
const lastBanned = new Map();
export async function recordBanned(db, { method, ip, req }) {
  const now = Date.now();
  if (now - (lastBanned.get(ip) || 0) < 60 * 1000) return;
  lastBanned.set(ip, now);
  if (lastBanned.size > 5000) lastBanned.clear();
  await recordSignin(db, { method, outcome: "banned", reason: "banned address", ip, req });
}

/* The log, newest first, filtered by a person, an address, or an outcome. */
export async function signinLog(db, { personId = null, ip = "", outcome = "", limit = 200, before = null } = {}) {
  const rows = (await db.query(
    `SELECT s.id, s.at, s.person_id, s.method, s.outcome, s.reason, s.ip, s.agent,
            COALESCE(NULLIF(p.preferred_name, ''), NULLIF(p.name, ''), p.master_user, '') AS name, p.account_kind
       FROM signin_log s LEFT JOIN people p ON p.id = s.person_id
      WHERE ($1::uuid IS NULL OR s.person_id = $1) AND ($2 = '' OR s.ip = $2) AND ($3 = '' OR s.outcome = $3)
        AND ($4::bigint IS NULL OR s.id < $4)
      ORDER BY s.id DESC LIMIT $5`,
    [personId, String(ip || "").slice(0, 64), ["ok", "refused", "banned"].includes(outcome) ? outcome : "", before ? Number(before) : null, Math.min(500, Math.max(1, limit))])).rows;
  return rows;
}

/* Everyone who can sign in to the portal, with when they last did (never: null), most recent first, and the SPILL roles
 * their intranet labels name (the portal shows the highest). */
export async function lastSignins(db, { includeFixtures = false } = {}) {
  const admins = Object.keys(masterAccounts());
  const rows = (await db.query(
    `SELECT p.id, COALESCE(NULLIF(p.preferred_name, ''), NULLIF(p.name, ''), p.master_user, p.email) AS name, p.email, p.account_kind,
            p.intranet_roles, p.intranet_title, p.intranet_admin_designee, p.last_signin_at,
            EXISTS (SELECT 1 FROM role_confirmations rc WHERE rc.person_id = p.id AND rc.role = 'spill_admin_title' AND rc.status = 'confirmed') AS title_admin_confirmed,
            (SELECT s.ip FROM signin_log s WHERE s.person_id = p.id AND s.outcome = 'ok' ORDER BY s.id DESC LIMIT 1) AS last_ip
       FROM people p
      WHERE (p.account_kind IN ('master', 'test') OR (p.account_kind = 'intranet' AND p.intranet_active AND NOT p.removed_from_spill AND cardinality(p.intranet_roles) > 0)
             OR ($1 AND p.account_kind = 'fixture'))
      AND (p.account_kind != 'master' OR p.master_user = ANY($2::text[]))
        AND NOT (p.account_kind = 'intranet' AND EXISTS (SELECT 1 FROM master_accounts m WHERE m.connect_subject = p.intranet_subject AND m.account = ANY($2::text[])))
      ORDER BY p.last_signin_at DESC NULLS LAST, lower(p.name) LIMIT 1000`, [!!includeFixtures, admins])).rows;
  // The Admin name shows for the label the intranet names, as it always has. For the title it
  // shows only once SPILL has confirmed the designee's grant (roles.mjs › ADMIN_TITLE): since
  // 2 December 2026 the title alone is not the standing, and this list must not read as though
  // a waiting or declined grant had taken effect.
  return rows.map((r) => ({ ...r, roles: [...((holdsAdminLabel(r.intranet_roles) || (holdsAdminTitle(r.intranet_title) && !!r.intranet_admin_designee && !!r.title_admin_confirmed)) ? [ADMIN_ROLE] : []), ...rolesFromLabels(r.intranet_roles)] }));
}

export async function sweepSignins(db) {
  await db.query(`DELETE FROM signin_log WHERE at < NOW() - ($1 * INTERVAL '1 day')`, [SIGNIN_LOG_DAYS]);
}
