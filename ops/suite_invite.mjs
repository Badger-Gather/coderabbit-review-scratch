#!/usr/bin/env node
/* ops/suite_invite.mjs — account invitations (INVITE-21OCT and INVITE-EMAIL-SETTING, 21 and 23 October 2026), end to end
 * on an in-memory database, through the same routes the site calls and, for finishing and signing in, through the
 * function's own entry point.
 *
 * What it proves, each against the onboarding item's Accept line:
 *   1 · NOTHING IS MADE BEFORE THE PERSON FINISHES. An invitation leaves People, the credentials and the sessions empty
 *       for its address; the database holds a hash of the link's token, never the token; the person's page opens.
 *   2 · FINISHING. A short password and an over-long answer are refused with nothing made; then the account exists,
 *       signed in by a cookie, with their own password and nothing else, must_change FALSE, their acceptance of the
 *       privacy notice at its current version, and a welcome that carries no password. The same link then refuses.
 *   3 · WHO MAY INVITE WHOM. A director invites a member, never a director; a super admin invites a director; nobody
 *       invites a super admin. An invitation whose inviter lost the permission, or left, is HELD at finishing — nothing
 *       is made — until a super admin releases it.
 *   4 · DEAD LINKS. An expired, cancelled, replaced or made-up link is refused, both when opened and when finished.
 *   5 · THE EMAILS. Under "Super admin approves" Email the Invite queues three emails for review; under "Director's
 *       press" they are queued approved by the director; a director reads the rule in force, "Super admin approves"
 *       until somebody chooses; only a super admin may change the rule, or let an email go,
 *       and only one on the Email Senders list; finishing lets the welcome go and closes the invitation's emails; the
 *       sender takes only live invitations' emails.
 *   6 · THE GUARDS. One open invitation per address; Invite Again only on a closed one; an address with an account,
 *       a non-address and an unknown act are refused; a director cannot see a super admin's director invitation;
 *       a volunteer's page does not ask for a Workday ID, and one sent anyway is not kept.
 *   7 · ONE COPY. The block between INVITECORE markers in app.js is netlify/lib/invitecore.mjs's, byte for byte.
 *   8 · THE MOCK IS THE SERVER. One script through the five admin routes on both halves gives the same answers, and a
 *       Mock planted with one wrong word is caught.
 *
 *   node ops/suite_invite.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory Postgres
 * (BSI_LOCAL_DB); it opens no network connection and sends nothing. Every person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { createHash } from "node:crypto";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_invite: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nAccount invitations — in-process, no network\n${"=".repeat(70)}`);

const { sql, asMaintenance } = await imp("netlify/lib/db.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const { inviteRoutes: R, finishInvite, invClaimable, invSenderOk, INV_MSG } = await imp("netlify/actions/invites.mjs");
const { invRemindAt, INV_PASSWORD_MIN, INV_SEND_WORDS } = await imp("netlify/lib/invitecore.mjs");
const { currentNoticeVersion, latestAcceptance, recordAcceptance } = await imp("netlify/lib/notice.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { kvSet, shownName } = await imp("netlify/lib/store.mjs");
const { approveMail } = await imp("netlify/actions/mail.mjs");
const { VOL_SENDER } = await imp("netlify/lib/volcore.mjs");
const { FIELDS } = await imp("netlify/lib/fields.mjs");

const DEPLOY = "suite-invite-deploy-1";
async function door(action, body = {}, o = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(o.cookie ? { cookie: o.cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: DEPLOY } });
  return { r: JSON.parse(await res.text()), setCookie: res.headers.get("set-cookie") || "" };
}

const SU = "inv-super@example.org", D = "inv-director@example.org", D2 = "inv-director-two@example.org";
const D3 = "inv-director-three@example.org", D4 = "inv-director-four@example.org";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [D, "Dana Fictional", "director"], [D2, "Dee Fictional", "director"],
  [D3, "Del Fictional", "director"], [D4, "Dot Fictional", "director"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
const as = (u, t) => ({ u, t, a: t !== "member" });
const sS = as(SU, "super"), sD = as(D, "director"), sD2 = as(D2, "director"), sD3 = as(D3, "director"), sD4 = as(D4, "director");
const run = async (a, body, session) => R[a].run({ body: { action: a, ...body }, session });
const invite = (session, address, extra = {}) => run("adminInviteCreate", { username: address, tier: "member", how: "link", ...extra }, session);
const act = (session, id, what, extra = {}) => run("adminInviteAct", { id, act: what, ...extra }, session);
const tokenOf = (r) => String((r && r.link) || "").split("#t=")[1] || "";
const open = (token) => R.inviteOpen.run({ body: { token } });
const rowOf = async (id) => (await sql`SELECT * FROM account_invites WHERE id = ${id}`)[0];
const mailOf = (id) => sql`SELECT * FROM mail_outbox WHERE ref_invite = ${id} ORDER BY send_after, kind`;
const madeFor = async (address) => ({
  people: (await sql`SELECT 1 FROM people WHERE lower(username) = ${address}`).length,
  credentials: (await sql`SELECT 1 FROM credentials WHERE lower(username) = ${address}`).length,
  sessions: (await sql`SELECT 1 FROM sessions WHERE lower(username) = ${address}`).length,
});
const nothingFor = (m) => m.people === 0 && m.credentials === 0 && m.sessions === 0;
const PW = "fictional-pass-long";

/* ---------------------------------------------------------------- 1 · nothing before finishing */
head("1 · Nothing is made before the person finishes");
const A1 = "ivy-invitee@example.org";
const c1 = await invite(sD, A1, { fields: { name: "Ivy Fictional", memberType: "Staff" } });
const tok1 = tokenOf(c1);
check("a director invites a member by copied link", c1.ok === true && /^[A-Za-z0-9_-]{43}$/.test(tok1) && c1.mail === null, J(c1));
check("…and People, the credentials and the sessions hold nothing for that address", nothingFor(await madeFor(A1)), J(await madeFor(A1)));
const r1 = c1.ok ? await rowOf(c1.invite.id) : null;
check("…and the database holds the token's hash, never the token",
  !!r1 && r1.token_hash !== tok1 && !String(r1.token_hash).includes(tok1) &&
  r1.token_hash === createHash("sha256").update("invite:" + tok1).digest("hex"), J(r1 && r1.token_hash));
const o1 = await open(tok1);
check("the person's page opens with the address masked and what the director set",
  o1.ok === true && o1.address !== A1 && o1.address.includes("@") && o1.passwordMin === INV_PASSWORD_MIN &&
  (o1.director || []).some((f) => f.key === "memberType" && f.value === "Staff") &&
  (o1.person || []).some((f) => f.key === "funFact"), J(o1));
check("…and opening it makes nothing", nothingFor(await madeFor(A1)));

/* ---------------------------------------------------------------- 2 · finishing */
head("2 · Finishing");
await kvSet("mail_settings", { welcomeOn: "on" });
const short = await finishInvite({ token: tok1, password: "x".repeat(INV_PASSWORD_MIN - 1) });
check("a password under the floor is refused, and nothing is made",
  short.ok === false && short.error === INV_MSG.password(INV_PASSWORD_MIN) && nothingFor(await madeFor(A1)) &&
  (await rowOf(c1.invite.id)).state === "sent", J(short));
const long = await finishInvite({ token: tok1, password: PW, fields: { funFact: "x".repeat(401) } });
check("an answer over its length is refused, and nothing is made", long.ok === false && nothingFor(await madeFor(A1)), J(long));
const f1 = await door("inviteFinish", { token: tok1, password: PW, fields: { funFact: "Collects fictional maps" } });
check("finishing through the function's door signs them in with a session cookie",
  f1.r.ok === true && /bsi_sess=/.test(f1.setCookie) && f1.r.user && f1.r.user.username === A1, J(f1.r));
check("…and the session does not ask for a password change", !!f1.r.user && f1.r.user.mustChange === false, J(f1.r.user));
const [p1] = await sql`SELECT tier, must_change, profile FROM people WHERE username = ${A1}`;
check("the account exists as a member with must_change FALSE", !!p1 && p1.tier === "member" && p1.must_change === false, J(p1));
check("…holding what the director set and what they answered",
  !!p1 && (p1.profile || {}).memberType === "Staff" && (p1.profile || {}).funFact === "Collects fictional maps", J(p1 && p1.profile));
const kinds = (await sql`SELECT kind FROM credentials WHERE username = ${A1}`).map((r) => r.kind);
check("their one credential is the password they chose", J(kinds) === J(["own"]), J(kinds));
const acc = await asMaintenance(() => latestAcceptance(A1));
const ver = await asMaintenance(() => currentNoticeVersion());
check("their acceptance of the privacy notice is recorded at its current version", !!acc && acc.version === ver, J({ acc, ver }));
const [w1] = await sql`SELECT id, state FROM mail_outbox WHERE kind = 'welcome' AND username = ${A1}`;
check("a copied link's welcome waits for review", !!w1 && w1.state === "pending", J(w1));
if (w1) await approveMail([w1.id], SU);
const [w1b] = w1 ? await sql`SELECT state, html, body FROM mail_outbox WHERE id = ${w1.id}` : [null];
const wText = w1b ? `${w1b.html || ""}\n${w1b.body || ""}` : "";
check("…and once let go, the welcome carries no password and says it is the one they chose",
  !!w1b && w1b.state === "approved" && !wText.includes(PW) && wText.includes("The one you chose"), J(w1b && w1b.state));
const li = await door("login", { username: A1, password: PW });
check("they sign in with the password they chose", li.r.ok === true, J(li.r));
const again1 = await finishInvite({ token: tok1, password: PW });
const reopen1 = await open(tok1);
check("the same link, finished or opened again, is refused as used",
  again1.ok === false && again1.error === INV_MSG.completed() && reopen1.ok === false && reopen1.state === "completed", J([again1, reopen1]));
const r1b = await rowOf(c1.invite.id);
check("…and the invitation is closed as completed", r1b.state === "completed" && !!r1b.completed_at, J(r1b.state));

/* ---------------------------------------------------------------- 3 · who may invite whom */
head("3 · Who may invite whom");
const dd = await invite(sD, "rae-director@example.org", { tier: "director" });
check("a director cannot invite a director", dd.ok === false && dd.error === INV_MSG.director(), J(dd));
const sd = await invite(sS, "rae-director@example.org", { tier: "director" });
const fsd = sd.ok ? await finishInvite({ token: tokenOf(sd), password: PW }) : null;
const [prae] = await sql`SELECT tier FROM people WHERE username = 'rae-director@example.org'`;
check("a super admin can, and the person finishes as a director", sd.ok === true && !!fsd && fsd.ok === true && !!prae && prae.tier === "director", J([sd, fsd, prae]));
const ss = await invite(sS, "sue-super@example.org", { tier: "super" });
const ds = await invite(sD, "sue-super@example.org", { tier: "super" });
check("nobody can invite a super admin", ss.ok === false && ss.error === INV_MSG.tier() && ds.ok === false && ds.error === INV_MSG.tier(), J([ss, ds]));
const A3 = "lou-invitee@example.org";
const h1 = await invite(sD2, A3);
await sql`UPDATE people SET tier = 'member' WHERE username = ${D2}`;
const fh1 = await finishInvite({ token: tokenOf(h1), password: PW });
const rh1 = h1.ok ? await rowOf(h1.invite.id) : null;
check("an inviter who has lost the permission: finishing is held, and nothing is made",
  fh1.ok === false && fh1.error === INV_MSG.held() && !!rh1 && rh1.state === "held" && rh1.held_why === INV_MSG.heldLost() &&
  nothingFor(await madeFor(A3)), J([fh1, rh1 && rh1.state, rh1 && rh1.held_why]));
const oh1 = await open(tokenOf(h1));
check("…the page says it is waiting for a super admin", oh1.ok === false && oh1.state === "held", J(oh1));
const relD = await act(sD, h1.invite.id, "release");
const relS = await act(sS, h1.invite.id, "release");
check("…only a super admin releases it", relD.ok === false && relD.error === INV_MSG.superOnly() && relS.ok === true, J([relD, relS]));
const fh1b = await finishInvite({ token: tokenOf(h1), password: PW });
check("…and then the same link finishes", fh1b.ok === true && (await madeFor(A3)).people === 1, J(fh1b));
const A4 = "max-invitee@example.org";
const h2 = await invite(sD3, A4);
let gone3 = "";
try { await sql`DELETE FROM people WHERE username = ${D3}`; } catch (e) { gone3 = String(e && e.message || e); }
const fh2 = await finishInvite({ token: tokenOf(h2), password: PW });
const rh2 = h2.ok ? await rowOf(h2.invite.id) : null;
check("an inviter who has left the site: finishing is held, and nothing is made",
  !gone3 && fh2.ok === false && fh2.error === INV_MSG.held() && !!rh2 && rh2.state === "held" && rh2.held_why === INV_MSG.heldGone() &&
  nothingFor(await madeFor(A4)), gone3 || J([fh2, rh2 && rh2.held_why]));

/* ---------------------------------------------------------------- 4 · dead links */
head("4 · Dead links");
const A5 = "nia-invitee@example.org";
const e1 = await invite(sD, A5);
await sql`UPDATE account_invites SET expires_at = NOW() - INTERVAL '1 hour' WHERE id = ${e1.invite.id}`;
const oe1 = await open(tokenOf(e1)), fe1 = await finishInvite({ token: tokenOf(e1), password: PW });
check("an expired link is refused when opened and when finished",
  oe1.ok === false && oe1.state === "expired" && fe1.ok === false && fe1.error === INV_MSG.expired() && nothingFor(await madeFor(A5)), J([oe1, fe1]));
const e2 = await invite(sD, A5);
check("…and inviting the address again closes the old one as expired", e2.ok === true && (await rowOf(e1.invite.id)).state === "expired", J(e2));
const A6 = "oli-invitee@example.org";
const k1 = await invite(sD, A6);
const kc = await act(sD, k1.invite.id, "cancel");
const ok1 = await open(tokenOf(k1)), fk1 = await finishInvite({ token: tokenOf(k1), password: PW });
check("a cancelled link is refused when opened and when finished",
  kc.ok === true && ok1.ok === false && ok1.state === "cancelled" && fk1.ok === false && fk1.error === INV_MSG.cancelled() &&
  nothingFor(await madeFor(A6)), J([kc, ok1, fk1]));
const A7 = "pat-invitee@example.org";
const n1 = await invite(sD, A7);
const n2 = await act(sD, n1.invite.id, "link");
const on1 = await open(tokenOf(n1)), fn1 = await finishInvite({ token: tokenOf(n1), password: PW });
check("a replaced link is refused when opened and when finished",
  n2.ok === true && tokenOf(n2) !== tokenOf(n1) && on1.ok === false && on1.error === INV_MSG.badLink() && !("state" in on1) &&
  fn1.ok === false && fn1.error === INV_MSG.badLink() && nothingFor(await madeFor(A7)), J([n2.ok, on1, fn1]));
const fn2 = await finishInvite({ token: tokenOf(n2), password: PW });
check("…and the newest link finishes", (await open(tokenOf(n2))).ok === false && fn2.ok === true, J(fn2));
const bad = [await open("short"), await open("A".repeat(43)), await open(""), await finishInvite({ token: "A".repeat(43), password: PW }),
  await finishInvite({ token: "../" + "a".repeat(40), password: PW })];
check("a made-up, short or empty link is refused the same way, naming no state",
  bad.every((r) => r.ok === false && r.error === INV_MSG.badLink() && !("state" in r)), J(bad));

/* ---------------------------------------------------------------- 5 · the emails */
head("5 · The emails");
await sql`DELETE FROM kv WHERE key IN ('invite_settings', 'email_owner_accounts')`;
const st0 = await run("adminInviteSettings", {}, sS);
check("until somebody chooses, a super admin approves invitation emails", st0.ok === true && st0.settings.send === "super" && st0.settings.chosen === false, J(st0));
const A8 = "quin-invitee@example.org";
const m1 = await invite(sS, A8, { how: "email", fields: { name: "Quin Fictional" } });
const rm1 = m1.ok ? await rowOf(m1.invite.id) : null;
const q1 = m1.ok ? await mailOf(m1.invite.id) : [];
const linkIso = rm1 ? new Date(rm1.link_at).toISOString() : "";
check("Email the Invite queues the invitation and its two reminders for review",
  q1.length === 3 && J(q1.map((r) => r.kind)) === J(["inv_invite", "inv_remind", "inv_remind"]) && q1.every((r) => r.state === "pending") &&
  q1.every((r) => r.username === SU && r.to_addr === A8), J(q1.map((r) => [r.kind, r.state, r.username, r.to_addr])));
check("…the reminders on the fourth and eleventh days",
  q1.length === 3 && new Date(q1[1].send_after).getTime() === new Date(invRemindAt(linkIso, 4)).getTime() &&
  new Date(q1[2].send_after).getTime() === new Date(invRemindAt(linkIso, 11)).getTime(), J(q1.map((r) => r.send_after)));
check("…and nothing is made for the address", nothingFor(await madeFor(A8)));
await asMaintenance(() => recordAcceptance({ username: D }));
const dCookie = "bsi_sess=" + (await createSession(D, "director"));
const viaD = [await door("adminInviteSettings", { settings: { send: "director" } }, { cookie: dCookie }),
  await door("adminInviteWords", { words: { button: "Go" } }, { cookie: dCookie }), await door("adminInvites", {}, { cookie: dCookie })];
check("through the router, a director is refused the sending rule and the words, and may read Pending Invites",
  viaD[0].r.ok === false && viaD[0].r.error === "This is a super admin job." && viaD[1].r.ok === false &&
  viaD[1].r.error === "This is a super admin job." && viaD[2].r.ok === true, J(viaD.map((x) => x.r.error || x.r.ok)));
check("…and the director's Pending Invites names the rule in force: a super admin approves, until somebody chooses",
  !!viaD[2].r.sendRule && viaD[2].r.sendRule.send === "super" && viaD[2].r.sendRule.words === INV_SEND_WORDS.super,
  J(viaD[2].r.sendRule));
const sn0 = await act(sS, m1.invite.id, "send");
check("a super admin not on the Email Senders list cannot let it go", sn0.ok === false && /Who Can Send/.test(String(sn0.error)), J(sn0));
await kvSet("email_owner_accounts", [SU]);
const snD = await act(sD, m1.invite.id, "send");
const sn1 = await act(sS, m1.invite.id, "send");
const q1b = m1.ok ? await mailOf(m1.invite.id) : [];
check("a director cannot let it go; a super admin on the list lets all three go",
  snD.ok === false && snD.error === INV_MSG.superOnly() && sn1.ok === true && sn1.approved === 3 &&
  q1b.every((r) => r.state === "approved" && r.approved_by === SU), J([snD, sn1, q1b.map((r) => r.state)]));
const sn2 = await act(sS, m1.invite.id, "send");
check("…and a second press finds nothing waiting", sn2.ok === false && sn2.error === INV_MSG.nothingToSend(), J(sn2));
const stBad = await run("adminInviteSettings", { settings: { send: "anyone" } }, sS);
const st1 = await run("adminInviteSettings", { settings: { send: "director" } }, sS);
const st2 = await run("adminInviteSettings", { settings: { send: "director" } }, sS);
check("a super admin chooses Director's press; the change is logged, an unchanged save is not, a made-up choice is refused",
  stBad.ok === false && stBad.error === INV_MSG.sendChoice() && st1.ok === true && st1.settings.send === "director" &&
  st1.settings.changedBy === SU && !!st1._log && st1._log.next.send === "director" && st1._log.prev.send === null &&
  st2.ok === true && !st2._log, J([stBad, st1._log, st2._log]));
const rd1 = await run("adminInvites", {}, sD);
check("…and from the next look, the director's Email the Invite step names Director's press",
  rd1.ok === true && !!rd1.sendRule && rd1.sendRule.send === "director" && rd1.sendRule.words === INV_SEND_WORDS.director,
  J(rd1.sendRule));
const A9 = "ray-invitee@example.org";
const m2 = await invite(sD, A9, { how: "email" });
const q2 = m2.ok ? await mailOf(m2.invite.id) : [];
check("under Director's press, the director's Email the Invite is queued approved by them",
  q2.length === 3 && q2.every((r) => r.state === "approved" && r.approved_by === D), J(q2.map((r) => [r.kind, r.state, r.approved_by])));
const fm2 = await finishInvite({ token: tokenOf(m2), password: PW });
const [w2] = await sql`SELECT state FROM mail_outbox WHERE kind = 'welcome' AND username = ${A9}`;
const q2b = m2.ok ? await mailOf(m2.invite.id) : [];
check("finishing after the email went lets the welcome go and closes the invitation's emails",
  fm2.ok === true && !!w2 && w2.state === "approved" && q2b.length === 3 && q2b.every((r) => r.state === "removed"), J([fm2.ok, w2, q2b.map((r) => r.state)]));
check("the sender is directors@badgersupports.org on a version-2 sender, and nothing else",
  invSenderOk({ version: 2, account: VOL_SENDER }) === true && invSenderOk({ version: 2, account: " " + VOL_SENDER.toUpperCase() }) === true &&
  invSenderOk({ version: 1, account: VOL_SENDER }) === false && invSenderOk({ version: 2, account: "someone@example.org" }) === false &&
  invSenderOk(null) === false);
const live = await invite(sD, "sol-invitee@example.org", { how: "email" });
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${D4}, 'Dot Fictional', 'director', TRUE, FALSE) ON CONFLICT (username) DO NOTHING`;
const idle = await invite(sD4, "tam-invitee@example.org", { how: "email" });
await sql`UPDATE people SET active = FALSE WHERE username = ${D4}`;
const dead = await invite(sD, "uma-invitee@example.org", { how: "email" });
await sql`UPDATE account_invites SET state = 'cancelled' WHERE id = ${dead.invite.id}`;
const stale = await invite(sD, "vee-invitee@example.org", { how: "email" });
await sql`UPDATE account_invites SET links = links + 1 WHERE id = ${stale.invite.id}`;
const firstOf = async (inv) => (await mailOf(inv.invite.id)).find((r) => r.kind === "inv_invite") || {};
const ids = (await invClaimable(100)).map((x) => (typeof x === "string" ? x : x && x.id));
const [mLive, mIdle, mDead, mStale] = [await firstOf(live), await firstOf(idle), await firstOf(dead), await firstOf(stale)];
check("the sender takes a live invitation's email", ids.includes(mLive.id), J(ids));
check("…holds back one whose inviter is no longer active, and keeps it", !ids.includes(mIdle.id) && mIdle.state === "approved", J(mIdle.state));
check("…and removes one whose invitation closed, or whose link was replaced",
  !ids.includes(mDead.id) && mDead.state === "removed" && mDead.error === "invitation closed" &&
  !ids.includes(mStale.id) && mStale.state === "removed" && mStale.error === "invitation closed", J([mDead.state, mDead.error, mStale.state]));
await sql`UPDATE people SET active = TRUE WHERE username = ${D4}`;

/* ---------------------------------------------------------------- 6 · the guards */
head("6 · The guards");
const A10 = "vic-invitee@example.org";
const g1 = await invite(sD, A10);
const g2 = await invite(sS, A10);
check("one open invitation per address", g2.ok === false && g2.error === INV_MSG.open(A10), J(g2));
const ga = await act(sD, g1.invite.id, "again");
check("Invite Again is refused while the invitation is still open", ga.ok === false && ga.error === INV_MSG.gone(), J(ga));
await act(sD, g1.invite.id, "cancel");
const gb = await act(sD, g1.invite.id, "again");
check("…and after a cancel it makes a new one that names the old",
  gb.ok === true && gb.invite.prev === g1.invite.id && gb.invite.state === "sent" && gb._log.summary === "invited again", J(gb));
const gc = await act(sD, g1.invite.id, "cancel");
check("a closed invitation cannot be cancelled twice", gc.ok === false && gc.error === INV_MSG.gone(), J(gc));
const gh = await invite(sD, SU.toUpperCase());
check("an address with an account is refused", gh.ok === false && gh.error === INV_MSG.hasAccount(SU), J(gh));
const gx = await invite(sD, "not-an-address");
const gw = await invite(sD, "wyn-invitee@example.org", { how: "fax" });
check("a non-address and a made-up way in are refused", gx.ok === false && gx.error === INV_MSG.address() &&
  gw.ok === false && gw.error === INV_MSG.how(), J([gx, gw]));
const gu = await act(sD, gb.invite.id, "frob");
const gn = await act(sD, "inv-000000000000", "cancel");
check("an unknown act and an unknown invitation are refused", gu.ok === false && gu.error === INV_MSG.act() &&
  gn.ok === false && gn.error === INV_MSG.none(), J([gu, gn]));
const sdir = await invite(sS, "xan-director@example.org", { tier: "director" });
const seeD = await run("adminInvites", { id: sdir.invite.id }, sD);
const actD = await act(sD, sdir.invite.id, "cancel");
check("a director cannot see or act on a super admin's director invitation",
  seeD.ok === false && seeD.error === INV_MSG.none() && actD.ok === false && actD.error === INV_MSG.none(), J([seeD, actD]));
const listD = await run("adminInvites", {}, sD), listS = await run("adminInvites", {}, sS);
check("…and Pending Invites shows them their own and members' only, with no emails",
  listD.ok === true && listD.invites.length > 0 && listD.invites.every((r) => (r.createdBy === D || r.tier === "member") && !r.mail) &&
  !listD.invites.some((r) => r.id === sdir.invite.id), J((listD.invites || []).map((r) => [r.tier, r.createdBy])));
check("a super admin sees every invitation, with its emails", listS.ok === true && listS.invites.some((r) => r.id === sdir.invite.id) &&
  listS.invites.every((r) => Array.isArray(r.mail)), J((listS.invites || []).length));
const A11 = "val-volunteer@example.org";
const gv = await invite(sD, A11, { fields: { name: "Val Fictional", memberType: "Volunteer" } });
const ov = await open(tokenOf(gv));
check("a volunteer's page does not ask for a Workday ID, and a staff member's does",
  ov.ok === true && !(ov.person || []).some((f) => f.key === "workdayId") && (o1.person || []).some((f) => f.key === "workdayId"),
  J((ov.person || []).map((f) => f.key)));
const fv = await finishInvite({ token: tokenOf(gv), password: PW, fields: { workdayId: "W-FICTIONAL-1", phone: "555-0100" } });
const [pv] = await sql`SELECT profile FROM people WHERE username = ${A11}`;
check("…and a Workday ID sent for a volunteer anyway is not kept, while their other answers are",
  fv.ok === true && !!pv && !(pv.profile || {}).workdayId && (pv.profile || {}).phone === "555-0100", J([fv.ok, pv && pv.profile]));

/* ---------------------------------------------------------------- 7 · one copy */
head("7 · One copy, two places");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const coreSrc = fs.readFileSync(path.join(ROOT, "netlify/lib/invitecore.mjs"), "utf8");
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? null : src.slice(i, j + b.length);
};
const dedent = (block) => {
  const odd = [];
  const out = String(block || "").split("\n").map((l, i) => {
    if (l === "") return l;
    if (!l.startsWith("  ")) odd.push(i + 1);
    return l.slice(2);
  }).join("\n");
  return { out, odd };
};
const lineDiff = (a, b) => {
  const x = String(a).split("\n"), y = String(b).split("\n");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) return `line ${i + 1}: invitecore.mjs ${JSON.stringify((x[i] || "").slice(0, 90))} · app.js ${JSON.stringify((y[i] || "").slice(0, 90))}`;
  }
  return "";
};
const coreBlock = cut(coreSrc, "/* INVITECORE:START */", "/* INVITECORE:END */");
const twinRaw = cut(appSrc, "  /* INVITECORE:START */", "  /* INVITECORE:END */");
const twin = dedent(twinRaw);
check("both halves carry the INVITECORE block", !!coreBlock && !!twinRaw && coreBlock.length > 2000);
check("…and app.js's is invitecore.mjs's, byte for byte, two spaces in", !!coreBlock && twin.odd.length === 0 && twin.out === coreBlock,
  twin.odd.length ? `lines without the two spaces: ${twin.odd.slice(0, 5).join(", ")}` : lineDiff(coreBlock, twin.out));
const planted = twin.out.replace("var INV_DAYS = 14;", "var INV_DAYS = 15;");
check("…and a copy with one character changed is told apart", planted !== twin.out && planted !== coreBlock);

/* ---------------------------------------------------------------- 8 · the Mock is the server */
head("8 · The Mock is the server");
function mockParts(src) {
  const c = (a, b) => { const i = src.indexOf(a), j = i === -1 ? -1 : src.indexOf(b, i); return i === -1 || j === -1 ? null : src.slice(i, j); };
  const p = {
    twin: [cut(src, "  /* MAILTPL:START */", "  /* MAILTPL:END */"), cut(src, "  /* VOLCORE:START */", "  /* VOLCORE:END */"),
      cut(src, "  /* INVITECORE:START */", "  /* INVITECORE:END */")],
    helpers: [c("  var CHOICE_MAX = 80, CHOICE_LIMIT = 200;", "  /* ONE CHECKBOX PER ROLE"), c("    function mockMailBox(s)", "    /* twin of cleanIds"),
      c("    var MOCK_OPEN_FLOOR = 5", "    /* twin of ownersView */")],
    section: c("    /* ---------- ACCOUNT INVITATIONS — the Mock's half of netlify/actions/invites.mjs",
      "    /* ---------- EMAIL OPEN COUNTS — the Mock's half of netlify/actions/opens.mjs"),
    handlers: c("      /* ACCOUNT INVITATIONS — twins of netlify/actions/invites.mjs (INVITE-21OCT).",
      "      /* THE INTRANET'S EMAIL — twin of netlify/actions/mail.mjs (WELCOME-EMAIL, 8 October 2026)."),
  };
  if (p.twin.some((x) => !x) || p.helpers.some((x) => !x) || !p.section || !p.handlers) return null;
  return { twin: p.twin.join("\n"), helpers: p.helpers.join("\n"), section: p.section, handlers: p.handlers };
}
function buildMock(parts) {
  const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  const body = parts.twin + "\n" + parts.helpers + "\n" + parts.section +
    "\nreturn { handle: function (action, p, s, rec, u) {\n" + parts.handlers + "\nreturn undefined; } };";
  return new Function("fmt", "shownName", "put", "quietPut", "done", "FIELD_REG", "crypto", "btoa", body)(
    fmt, shownName, () => {}, () => {}, (o) => o, { fields: FIELDS }, globalThis.crypto, globalThis.btoa);
}
const parts = mockParts(appSrc);
const ACTIONS = ["adminInviteSettings", "adminInviteWords", "adminInviteCreate", "adminInvites", "adminInviteAct"];
check("the Mock's invitation section and its five handlers are found in app.js",
  !!parts && ACTIONS.every((a) => parts.handlers.includes(`action === "${a}"`)));
const P8 = { S: "eight-super@example.org", D: "eight-director@example.org" };
const NAMES = { [P8.S]: "Ela Fictional", [P8.D]: "Eli Fictional" };
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
async function serverSide8() {
  await sql`DELETE FROM mail_outbox`;
  await sql`DELETE FROM account_invites`;
  await sql`DELETE FROM kv WHERE key IN ('invite_settings', 'invite_mail_words', 'email_owner_accounts')`;
  for (const [u, t] of [[P8.S, "super"], [P8.D, "director"]]) {
    await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${NAMES[u]}, ${t}, TRUE, FALSE) ON CONFLICT (username) DO NOTHING`;
  }
  const sess = { S: as(P8.S, "super"), D: as(P8.D, "director") };
  return {
    owners: async (list) => kvSet("email_owner_accounts", list),
    call: async (a, b, who = "S") => clone(await R[a].run({ body: { action: a, ...clone(b) }, session: sess[who] })),
  };
}
function mockSide8(p) {
  const M = buildMock(p);
  const s = { users: {}, mailOutbox: [], invites: [], fieldChoices: {}, emailOwners: [] };
  s.users[P8.S] = { name: NAMES[P8.S], active: true, profile: {}, tier: "super", admin: true };
  s.users[P8.D] = { name: NAMES[P8.D], active: true, profile: {}, tier: "director", admin: true };
  const recs = { S: [{ tier: "super", admin: true }, P8.S], D: [{ tier: "director", admin: true }, P8.D] };
  return {
    M, s,
    owners: async (list) => { s.emailOwners = list.slice(); },
    call: async (a, b, who = "S") => {
      const r = M.handle(a, clone(b), s, recs[who][0], recs[who][1]);
      if (r === undefined) throw new Error(`the Mock did not answer ${a}`);
      return clone(r);
    },
  };
}
const E = (n) => `eight-${n}@example.org`;
async function script8(side) {
  const steps = [], ids = {};
  let k = 0;
  const rec = (name, r) => { steps.push([name, r]); if (r && r.invite && r.invite.id && !ids[r.invite.id]) ids[r.invite.id] = `INV-${++k}`; return r; };
  rec("the sending rule, before anybody chose", await side.call("adminInviteSettings", {}));
  rec("a made-up sending rule", await side.call("adminInviteSettings", { settings: { send: "anyone" } }));
  rec("the two emails' words, untouched", await side.call("adminInviteWords", {}));
  rec("a word that is not one of theirs", await side.call("adminInviteWords", { words: { nonsense: "x" } }));
  rec("the button's words changed", await side.call("adminInviteWords", { words: { button: "Set Up My Connect Account" } }));
  const a = rec("a director invites a member by link", await side.call("adminInviteCreate",
    { username: E("ada"), tier: "member", how: "link", fields: { name: "Ada Fictional", memberType: "Staff" } }, "D"));
  rec("a director invites a director", await side.call("adminInviteCreate", { username: E("bea"), tier: "director" }, "D"));
  rec("a super admin invites a super admin", await side.call("adminInviteCreate", { username: E("bea"), tier: "super" }));
  rec("no address", await side.call("adminInviteCreate", { username: "  " }));
  rec("a made-up way in", await side.call("adminInviteCreate", { username: E("bea"), how: "fax" }));
  rec("the same address again", await side.call("adminInviteCreate", { username: E("ada").toUpperCase() }));
  rec("an address with an account", await side.call("adminInviteCreate", { username: P8.D }));
  rec("a member type that is not on the list", await side.call("adminInviteCreate", { username: E("cal"), fields: { memberType: "Wizard" } }));
  const b = rec("a super admin emails a director's invitation", await side.call("adminInviteCreate",
    { username: E("bea"), tier: "director", how: "email", fields: { name: "Bea Fictional" } }));
  rec("Pending Invites, a super admin's", await side.call("adminInvites", {}));
  rec("Pending Invites, the director's", await side.call("adminInvites", {}, "D"));
  rec("one invitation and its emails", await side.call("adminInvites", { id: b.invite && b.invite.id }));
  rec("the director opens the super admin's", await side.call("adminInvites", { id: b.invite && b.invite.id }, "D"));
  rec("let it go, before the Email Senders list", await side.call("adminInviteAct", { id: b.invite && b.invite.id, act: "send" }));
  await side.owners([P8.S]);
  rec("the director lets it go", await side.call("adminInviteAct", { id: b.invite && b.invite.id, act: "send" }, "D"));
  rec("let it go", await side.call("adminInviteAct", { id: b.invite && b.invite.id, act: "send" }));
  rec("let it go again", await side.call("adminInviteAct", { id: b.invite && b.invite.id, act: "send" }));
  rec("resend it", await side.call("adminInviteAct", { id: b.invite && b.invite.id, act: "resend" }));
  rec("the director copies a new link", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "link" }, "D"));
  rec("the director emails instead", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "email" }, "D"));
  rec("Invite Again while it is open", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "again" }, "D"));
  rec("release one that is not held", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "release" }));
  rec("the director cancels", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "cancel" }, "D"));
  rec("…and cancels again", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "cancel" }, "D"));
  rec("the director invites again", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "again" }, "D"));
  rec("an act that is not one", await side.call("adminInviteAct", { id: a.invite && a.invite.id, act: "frob" }));
  rec("an invitation that is not on the site", await side.call("adminInviteAct", { id: "inv-000000000000", act: "cancel" }));
  rec("Director's press chosen", await side.call("adminInviteSettings", { settings: { send: "director" } }));
  rec("…and chosen again", await side.call("adminInviteSettings", { settings: { send: "director" } }));
  rec("the director emails a member under Director's press", await side.call("adminInviteCreate",
    { username: E("cal"), how: "email", fields: { name: "Cal Fictional" } }, "D"));
  rec("Pending Invites at the end, a super admin's", await side.call("adminInvites", {}));
  rec("Pending Invites at the end, the director's", await side.call("adminInvites", {}, "D"));
  return { steps, ids };
}
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function norm8(v, ids, key = "") {
  if (Array.isArray(v)) {
    const a = v.map((x) => norm8(x, ids));
    return key === "invites" ? a.slice().sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y))) : a;
  }
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) o[k] = k === "until" ? "UNTIL" : norm8(v[k], ids, k);
    if (typeof o.id === "string" && !/^INV-\d+$/.test(o.id) && o.id !== "inv-000000000000") o.id = "MAILID";
    return o;
  }
  if (typeof v === "string") {
    let s = v;
    for (const [id, name] of Object.entries(ids)) s = s.split(id).join(name);
    s = s.replace(/#t=[A-Za-z0-9_-]{43}/g, "#t=TOKEN").replace(/\/o\/(\w+)\/([\w-]+)\/[A-Za-z0-9_-]{22,64}\.gif/g, "/o/$1/$2/CODE.gif");
    return ISO.test(s) ? "T" : s;
  }
  return v;
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) { const d = firstDiff(a[k], b[k], `${p}.${k}`); if (d) return d; }
  }
  return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
}
const compare8 = (srv, mock) => srv.steps.map(([name, r], i) => [name, firstDiff(norm8(r, srv.ids), norm8(mock.steps[i] ? mock.steps[i][1] : null, mock.ids))]);
if (parts) {
  let srv = null, mock = null, why = "";
  try { srv = await script8(await serverSide8()); } catch (e) { why = "the server: " + (e && e.stack || e); }
  try { mock = await script8(mockSide8(parts)); } catch (e) { why = why || "the Mock: " + (e && e.stack || e); }
  check("the same script ran to its end on the server and in the Mock", !!srv && !!mock && srv.steps.length === mock.steps.length, why);
  if (srv && mock) {
    for (const [name, diff] of compare8(srv, mock)) check(`same answer: ${name}`, !diff, diff || "");
    const st = Object.fromEntries(srv.steps);
    check("…and the facts under it: a director's director refused, the email let go as three, the director's press approved",
      st["a director invites a director"].ok === false && st["let it go"].approved === 3 &&
      st["the director emails a member under Director's press"].ok === true &&
      (st["Pending Invites, the director's"].invites || []).every((r) => !r.mail), J(st["let it go"]));
    const broken = { ...parts, section: parts.section.split('"invited by link"').join('"invited by lnk"') };
    let caught = false;
    try { caught = broken.section !== parts.section && compare8(srv, await script8(mockSide8(broken))).some(([, d]) => d); } catch { caught = true; }
    check("…and a Mock planted with one wrong word in its Change History line is caught", caught);
  }
  const dm = mockSide8(parts);
  const asDirector = ["adminInviteSettings", "adminInviteWords"].map((a) => dm.M.handle(a, {}, dm.s, { tier: "director", admin: true }, P8.D));
  check("the Mock refuses a director the sending rule and the words, as the router does",
    asDirector.every((r) => r && r.ok === false && r.error === "This is a super admin job."), J(asDirector));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
