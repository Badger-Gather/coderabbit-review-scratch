/* ops/suite_viewas.mjs — VIEW AS (23 November 2026).
 *
 * An admin sees Connect exactly as one member sees it, read-only, starting only behind a
 * fresh passkey proof (Nicholas's ruling — SPILL starts on the permission alone; Connect
 * does not). The port of SPILL's view-as: the record, the swap and the guard are
 * netlify/lib/viewas.mjs, netlify/functions/api.mjs and netlify/lib/db.mjs; the two doors
 * are netlify/actions/viewas.mjs.
 *
 * What it proves, in-process against the real handler (the suite_passkeys arrangement):
 *   · a member cannot start a view at all;
 *   · THE START GATE IS A PASSKEY PROOF (24 November 2026): a stale session and a fresh
 *     PASSWORD stamp are both refused with `reauthRequired` — the stale one before the
 *     target is even looked up — while a passkey stamp, or a session the passkey door
 *     itself opened, starts the view; the gate's own arithmetic refuses a fresh Google
 *     proof and a stale passkey proof by the same rule. The stamps are the seam the
 *     pop-up's proofs write to (stampSessionAuth, migration 068);
 *   · the target refusals, in words: yourself, another admin, a test account, a suspended
 *     account, an unknown address;
 *   · the swap: inside a view, `me` answers with the MEMBER's profile, and every reply
 *     carries the banner's word (`viewAs`);
 *   · THE GUARD: a member write attempted inside a view is refused with the read-only
 *     sentence and nothing is written — no photo, no Change History row; an admin write
 *     is refused too;
 *   · THE GUARD COVERS QUIET WRITES TOO (24 November 2026): the member acts whose writes
 *     live inside asMaintenance() — compassFamiliar, compassForget, compassSubmit,
 *     sendResourceSuggestion — are refused inside a view with the same sentence, and the
 *     member's familiarity record, answers, points and outbox are exactly as they were;
 *     a maintenance- or check-in-wrapped statement inside a guarded span is refused at
 *     the wrapper, before any handler is involved;
 *   · ending names both people in Change History, under the ADMIN as actor — the row the
 *     router writes from the kept admin session, not from the member the view was wearing;
 *   · the notice gate inside a view reads the member's standing (a member who has not
 *     agreed meets the agreement refusal), and the END is still allowed, because the gate
 *     reads the admin's acceptance for that one action;
 *   · the two-hour cap: a record aged past its expiry is gone at the next request, record
 *     and all;
 *   · a view dies with its session: a new sign-in for the same admin does not revive it,
 *     and ending the session ends the view's world with it.
 *
 *   node ops/suite_viewas.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_viewas: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nView as — in-process, the real handler, no network\n${"=".repeat(70)}`);

const { sql, trackWrites, asMaintenance, asCheckIn } = await imp("netlify/lib/db.mjs");
const { createSession, endSession, stampSessionAuth, sessionFreshPasskey } = await imp("netlify/lib/auth.mjs");
const { CP_BANK } = await imp("netlify/lib/builtin-compass.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

const ORIGIN = "https://home.badgersupports.org";
async function api(action, body = {}, cookie = "") {
  const res = await handler(new Request(ORIGIN + "/api", {
    method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), {});
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return json;
}
const hashOf = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
/* A signed-in session cookie for a fictional person, notice agreed. */
async function sessionCookie(u, tier, { agree = true } = {}) {
  const token = await createSession(u, tier);
  const ck = `bsi_sess=${token}`;
  if (agree) await api("acceptNotice", {}, ck);
  return { ck, token };
}

/* ------------------------------------------------------------ the people */
const ADM = "va-admin@wisc.edu", SUP = "va-super@wisc.edu";
const MEM = "va-member@wisc.edu", MEM2 = "va-member2@wisc.edu";
const TST = "va-test@wisc.edu", OFF = "va-off@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES
  (${ADM}, 'Val Admin', 'director', TRUE, FALSE, '{"marker":"admin-one"}'::jsonb),
  (${SUP}, 'Val Super', 'super', TRUE, FALSE, '{}'::jsonb),
  (${MEM}, 'Val Member', 'member', TRUE, FALSE, '{"marker":"member-one"}'::jsonb),
  (${MEM2}, 'Val Member Two', 'member', TRUE, FALSE, '{"marker":"member-two"}'::jsonb),
  (${TST}, 'Val Test', 'member', TRUE, FALSE, '{"test":true}'::jsonb),
  (${OFF}, 'Val Off', 'member', FALSE, FALSE, '{}'::jsonb)`;

head("who may start a view");
{
  const m = await sessionCookie(MEM, "member");
  const r = await api("adminViewAsStart", { username: MEM2 }, m.ck);
  check("a member cannot start a view", r && r.ok !== true, J(r));
}
{
  const a = await sessionCookie(ADM, "director");
  /* Age the authentication past the step-up window: the session stands, the proof is stale. */
  await sql`UPDATE sessions SET auth_at = NOW() - INTERVAL '20 minutes' WHERE token_hash = ${hashOf(a.token)}`;
  const stale = await api("adminViewAsStart", { username: MEM }, a.ck);
  check("a stale session is refused with the fresh-proof flag", stale && stale.ok !== true && stale.reauthRequired === true, J(stale));
  const staleBad = await api("adminViewAsStart", { username: "va-nobody@wisc.edu" }, a.ck);
  check("…and the proof is asked before the target is looked up", staleBad && staleBad.reauthRequired === true, J(staleBad));
  await stampSessionAuth(a.token, "password");   /* the pop-up's password proof, verified */
  const pwFresh = await api("adminViewAsStart", { username: MEM }, a.ck);
  check("a fresh PASSWORD proof does not start a view — the gate asks for a passkey", pwFresh && pwFresh.ok !== true && pwFresh.reauthRequired === true, J(pwFresh));
  await stampSessionAuth(a.token, "passkey");   /* what the pop-up's passkey proof does */
  const refusals = [
    [ADM, "You cannot view as your own account.", "yourself"],
    [SUP, "You cannot view as another admin's account.", "another admin"],
    [TST, "You cannot view as a test account.", "a test account"],
    [OFF, "That account is not active, so there is nothing to view.", "a suspended account"],
    ["va-nobody@wisc.edu", "No matching account.", "an unknown address"],
  ];
  for (const [target, sentence, label] of refusals) {
    const r = await api("adminViewAsStart", { username: target }, a.ck);
    check(`starting a view of ${label} is refused in words`, r && r.ok !== true && r.error === sentence, J(r));
  }
  /* A Google proof is not exercised through the handler: readSession reads a Google
     session as no session at all while the Google door is switched off, as it is in this
     database, so the gate never sees one. Its arithmetic is checked where it lives. */
  const nowMs = Date.now();
  check("the gate's arithmetic: a fresh Google proof is not a passkey proof", sessionFreshPasskey({ authAt: nowMs, am: "google" }, nowMs) === false);
  check("…a fresh password proof is not one either", sessionFreshPasskey({ authAt: nowMs, am: "password" }, nowMs) === false);
  check("…a passkey proof outside the window is not fresh", sessionFreshPasskey({ authAt: nowMs - 16 * 60 * 1000, am: "passkey" }, nowMs) === false);
  check("…and a fresh passkey proof is the one that passes", sessionFreshPasskey({ authAt: nowMs, am: "passkey" }, nowMs) === true);
  const pkToken = await createSession(ADM, "director", "passkey");
  const pkStart = await api("adminViewAsStart", { username: MEM }, `bsi_sess=${pkToken}`);
  check("a session the passkey door opened starts a view with no further proof", pkStart && pkStart.ok === true, J(pkStart));
  const pkEnd = await api("viewAsEnd", {}, `bsi_sess=${pkToken}`);
  check("…and that view ends again, leaving nothing standing", pkEnd && pkEnd.ok === true, J(pkEnd));
}

head("the view itself");
const adm = await sessionCookie(ADM, "director");
await stampSessionAuth(adm.token, "passkey");   /* the start gate asks for a passkey proof (24 November 2026) */
{
  const started = await api("adminViewAsStart", { username: MEM }, adm.ck);
  check("a fresh admin starts a view", started && started.ok === true && started.viewAs && started.viewAs.username === MEM, J(started));
  check("…and the start reply hands the client the member's identity", !!(started.user && started.user.username === MEM && started.user.admin === false), J(started.user));
  const me = await api("me", {}, adm.ck);
  check("inside the view, `me` answers with the member's profile", me && me.ok === true && me.profile && me.profile.marker === "member-one", J(me && me.profile));
  check("…and the reply carries the banner's word", !!(me && me.viewAs && me.viewAs.username === MEM), J(me && me.viewAs));

  const photo = "https://lh3.googleusercontent.com/d/" + "a".repeat(28) + "=w400";
  const w = await api("setPhoto", { dataUrl: photo }, adm.ck);
  check("a member write inside a view is refused, in words", w && w.ok !== true && w.error === "You're viewing as Val Member. Viewing is read-only, so nothing was changed.", J(w));
  const photoRows = await sql`SELECT value FROM kv WHERE key LIKE 'photo:%' AND value::text LIKE ${"%" + "a".repeat(20) + "%"}`;
  check("…and nothing was written", photoRows.length === 0, J(photoRows));
  const editRows = await sql`SELECT id FROM edits WHERE action = 'setPhoto'`;
  check("…and the refusal left no Change History row", editRows.length === 0, J(editRows));
  const aw = await api("adminSetActive", { username: MEM2, active: false }, adm.ck);
  check("an admin write inside a view is refused too", aw && aw.ok !== true, J(aw));
  const mem2 = await sql`SELECT active FROM people WHERE username = ${MEM2}`;
  check("…the other member is untouched", mem2[0] && mem2[0].active === true, J(mem2));

  const ended = await api("viewAsEnd", {}, adm.ck);
  check("the view ends from inside itself", ended && ended.ok === true && ended.ended === true, J(ended));
  check("…and the end reply hands the client the admin's identity back", !!(ended.user && ended.user.username === ADM && ended.user.admin === true), J(ended.user));
  const meAfter = await api("me", {}, adm.ck);
  check("afterwards the admin sees their own Connect again", meAfter && meAfter.profile && meAfter.profile.marker === "admin-one" && !meAfter.viewAs, J(meAfter && meAfter.profile));
  const rows = await sql`SELECT actor, target, summary FROM edits WHERE action IN ('adminViewAsStart','viewAsEnd') ORDER BY id`;
  check("Change History holds the start, naming both people", rows.length >= 1 && rows[0].actor === ADM && rows[0].target === MEM && /Started viewing as/.test(rows[0].summary), J(rows));
  check("…and the stop, under the ADMIN as actor", rows.length >= 2 && rows[1].actor === ADM && rows[1].target === MEM && /Stopped viewing as/.test(rows[1].summary), J(rows));
  const again = await api("viewAsEnd", {}, adm.ck);
  check("ending when there is no view is refused in words", again && again.ok !== true && again.error === "You are not viewing as anyone.", J(again));
}

head("quiet writes are refused too");
{
  /* The wrapper-level proof, with no handler involved: inside a span the router has
     marked, a statement wrapped the way housekeeping is wrapped is refused before it
     runs — the guard reads the mark, not the wrapper. */
  let maintThrew = false, checkinThrew = false;
  await trackWrites(async () => {
    try { await asMaintenance(() => sql`INSERT INTO kv (key, value, updated_at) VALUES ('va-guard-probe', '1'::jsonb, NOW())`); }
    catch (e) { maintThrew = !!(e && e.viewAsRefusal); }
    try { await asCheckIn(() => sql`INSERT INTO kv (key, value, updated_at) VALUES ('va-guard-probe-2', '1'::jsonb, NOW())`); }
    catch (e) { checkinThrew = !!(e && e.viewAsRefusal); }
  }, { viewGuard: true });
  check("a maintenance-wrapped write in a guarded span is refused", maintThrew);
  check("a check-in-wrapped write in a guarded span is refused", checkinThrew);
  const probes = await sql`SELECT key FROM kv WHERE key LIKE 'va-guard-probe%'`;
  check("…and neither probe write landed", probes.length === 0, J(probes));

  /* The four member acts whose writes live inside asMaintenance(). First as the member
     themselves, so there is something of theirs to protect: a familiarity record, a
     Compass answer, and the points it paid. */
  const sup = await sessionCookie(SUP, "super");
  const sw = await api("adminSetRewardFeatures", { on: { resourceQuiz: true } }, sup.ck);
  check("Compass is switched on for the quiet-write checks", !!(sw && sw.ok), J(sw));
  const ds = await api("adminCompassSave", { settings: { drafts: "scored" } }, sup.ck);
  check("…and drafts are set to score, so a bank question can be answered and paid", !!(ds && ds.ok), J(ds));
  const mem = await sessionCookie(MEM, "member");
  const q = CP_BANK.questions.find((x) => x.id === "np-handshake") || CP_BANK.questions[0];
  const rid = CP_BANK.questions.flatMap((x) => x.rids || [])[0];
  const fam1 = await api("compassFamiliar", { rid, disc: true }, mem.ck);
  check("as themselves, the member states a familiarity", !!(fam1 && fam1.ok), J(fam1));
  const sub1 = await api("compassSubmit", { aid: "va-att-0001", rnd: "va-rnd-01", qid: q.id, picks: q.accept }, mem.ck);
  check("…and answers a Compass question, paid in their name", !!(sub1 && sub1.ok), J(sub1));
  const before = {
    self: await sql`SELECT rid, fam, disc_at FROM compass_self WHERE username = ${MEM}`,
    attempts: (await sql`SELECT COUNT(*)::int AS n FROM compass_attempts WHERE player = ${MEM}`)[0].n,
    rewards: (await sql`SELECT COUNT(*)::int AS n, COALESCE(SUM(points),0)::int AS p, COALESCE(SUM(coins),0)::int AS c FROM rewards WHERE username = ${MEM}`)[0],
    outbox: (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n,
  };

  const started = await api("adminViewAsStart", { username: MEM }, adm.ck);
  check("the view starts for the quiet-write checks", !!(started && started.ok), J(started));
  const READ_ONLY = "You're viewing as Val Member. Viewing is read-only, so nothing was changed.";
  const fam2 = await api("compassFamiliar", { rid, fam: "know" }, adm.ck);
  check("compassFamiliar inside a view is refused, in words", fam2 && fam2.ok !== true && fam2.error === READ_ONLY, J(fam2));
  const forget = await api("compassForget", { rid }, adm.ck);
  check("compassForget inside a view is refused, in words", forget && forget.ok !== true && forget.error === READ_ONLY, J(forget));
  const sub2 = await api("compassSubmit", { aid: "va-att-0002", rnd: "va-rnd-01", qid: q.id, picks: q.accept }, adm.ck);
  check("compassSubmit inside a view is refused, in words", sub2 && sub2.ok !== true && sub2.error === READ_ONLY, J(sub2));
  const sug = await api("sendResourceSuggestion", { res: rid, rname: "A resource", field: "other", words: "A suggestion written by a view." }, adm.ck);
  check("sendResourceSuggestion inside a view is refused, in words", sug && sug.ok !== true && sug.error === READ_ONLY, J(sug));
  const after = {
    self: await sql`SELECT rid, fam, disc_at FROM compass_self WHERE username = ${MEM}`,
    attempts: (await sql`SELECT COUNT(*)::int AS n FROM compass_attempts WHERE player = ${MEM}`)[0].n,
    rewards: (await sql`SELECT COUNT(*)::int AS n, COALESCE(SUM(points),0)::int AS p, COALESCE(SUM(coins),0)::int AS c FROM rewards WHERE username = ${MEM}`)[0],
    outbox: (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n,
    sugg: (await sql`SELECT COUNT(*)::int AS n FROM resource_suggestions WHERE username = ${MEM}`)[0].n,
  };
  check("…the member's familiarity record is exactly as it was", JSON.stringify(after.self) === JSON.stringify(before.self), J(after.self));
  check("…no Compass answer was added in their name", after.attempts === before.attempts, J(after));
  check("…no points or coins moved", after.rewards.n === before.rewards.n && after.rewards.p === before.rewards.p && after.rewards.c === before.rewards.c, J(after.rewards));
  check("…no suggestion was filed, and no alert was queued", after.sugg === 0 && after.outbox === before.outbox, J(after));
  const ended = await api("viewAsEnd", {}, adm.ck);
  check("the view ends after the quiet-write checks", !!(ended && ended.ok), J(ended));
}

head("a member who has not agreed");
{
  const started = await api("adminViewAsStart", { username: MEM2 }, adm.ck);
  check("a view of a member who never agreed still starts", started && started.ok === true, J(started));
  const me = await api("me", {}, adm.ck);
  check("inside it, the member's own standing answers — the agreement refusal", me && me.ok !== true && me.accept === true, J(me));
  const ended = await api("viewAsEnd", {}, adm.ck);
  check("…and the end is still allowed, on the admin's acceptance", ended && ended.ok === true, J(ended));
}

head("the two-hour cap, and the session's life");
{
  await api("adminViewAsStart", { username: MEM }, adm.ck);
  await sql`UPDATE kv SET value = jsonb_set(value, '{expiresAt}', ${JSON.stringify(new Date(Date.now() - 60000).toISOString())}::jsonb) WHERE key LIKE 'viewas:%'`;
  const me = await api("me", {}, adm.ck);
  check("a record past its expiry is no view at all", me && me.profile && me.profile.marker === "admin-one" && !me.viewAs, J(me && me.profile));
  const left = await sql`SELECT key FROM kv WHERE key LIKE 'viewas:%'`;
  check("…and the record is gone, not merely ignored", left.length === 0, J(left));

  await api("adminViewAsStart", { username: MEM }, adm.ck);
  const second = await sessionCookie(ADM, "director", { agree: false });
  const me2 = await api("me", {}, second.ck);
  check("a new sign-in for the same admin does not revive the view", me2 && me2.profile && me2.profile.marker === "admin-one" && !me2.viewAs, J(me2 && me2.profile));
  await endSession(adm.token);
  const dead = await api("me", {}, adm.ck);
  check("ending the session ends the view's world with it", dead && dead.ok !== true && dead.auth === true, J(dead));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
