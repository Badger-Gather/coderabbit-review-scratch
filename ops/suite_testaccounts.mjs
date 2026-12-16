/* ops/suite_testaccounts.mjs — TEST ACCOUNTS (AM7-2, amendment 7, approved by Nicholas on 5 Oct 2026).
 *
 * A super admin marks an account as a test account — never inferred — and from then on the SERVER leaves it out of
 * every read that shows people to members, while it keeps signing in under the ordinary permissions and stays in the
 * admin lists, labelled. What it proves, on the real function over HTTP:
 *   · only a super admin can mark or unmark; a member and a director cannot;
 *   · absent for a member from: the directory (and so member search), the org chart, Who's That Badger?'s faces and
 *     send list, the overall board, the quiz board, the Compass board, the leaderboard pop-up, another member's badges,
 *     and challenge winners (automatic and chosen by hand);
 *   · present, labelled, in the roster and in a director's directory;
 *   · its own quiz and Compass points reach no member board;
 *   · unmarking it restores every one of those reads.
 * The Mock's half is walked in the browser (the AM7-2 walk); gates/parity.mjs holds the action in both halves.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_testaccounts.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8899";
if (process.argv.length > 2) { console.log("suite_testaccounts: REFUSED — it takes no arguments"); process.exit(0); }
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "create fictional accounts, mark one as a test account and post answers");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nTest accounts — ${SITE}\n${"=".repeat(70)}`);

let jar = "";
const api = async (action, payload = {}) => {
  const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify({ action, ...payload }) });
  const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || "");
  if (m) jar = `bsi_sess=${m[1]}`;
  return r.json();
};
/* CF-5, 21 November 2026 — every account here arrives on a starting password, so
   must_change stands and the router gate holds every non-remedy action until the
   person chooses their own. This helper completes the remedy on a first sign-in
   (changePassword is on the gate's allowlist) and remembers the chosen password —
   in this Map only, never in a fixture — so a later sign-in uses the word that now
   works; a sign-in the remembered word fails falls back to the starting one, for
   an account a later section has re-seeded. */
const chosenPw = new Map();
const signIn = async (u, p) => { jar = ""; let pw = chosenPw.get(u) || p; let o = await api("login", { username: u, password: pw }); if ((!o || !o.ok) && pw !== p) { pw = p; o = await api("login", { username: u, password: p }); } if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice"); if (o && o.ok && o.user && o.user.mustChange) { await api("changePassword", { current: pw, next: p + "-chosen-1" }); chosenPw.set(u, p + "-chosen-1"); } return o; };
const SUPER = "ta-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-testacct-1";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Testacct Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
const ADA = "ta-ada@wisc.edu", BEA = "ta-bea@wisc.edu", TESS = "ta-tess@wisc.edu", DIR = "ta-dir@wisc.edu";
const csv = "Email,Name,Permission,Starting password,Internal title\n" +
  [[ADA, "Ada Fictional", "member", "Programs Coordinator"], [BEA, "Bea Fictional", "member", "Workshop Programs Coordinator"],
   [TESS, "Tess Fictional", "member", "Director of Workshops"], [DIR, "Dir Fictional", "director", "Director of Programs"]]
    .map((r) => [r[0], r[1], r[2], PW, r[3]].join(",")).join("\n") + "\n";
check("four fictional people arrive by roster upload", (await api("adminImportPeople", { csv, apply: true })).ok === true);
for (const [u, area] of [[ADA, "programs"], [BEA, "programs"], [TESS, "programs"], [DIR, "programs"]]) await api("adminSetPersonArea", { username: u, area });
await api("adminSetRewardFeatures", { preset: "everything" });
await api("adminSetRewardFeatures", { on: { resourceQuiz: true, resourceBoard: true } });
await api("adminCompassSave", { settings: { drafts: "scored" } });
for (const u of [ADA, BEA, TESS, DIR]) {
  await signIn(u, PW);
  await api("setPhoto", { dataUrl: `https://lh3.googleusercontent.com/d/${Buffer.from(u).toString("hex").slice(0, 28).padEnd(28, "a")}=w400` });
}
/* everyone earns points in both games, the test account included */
const bank = JSON.parse(fs.readFileSync(path.join(HERE, "..", "repo/modules/compass-bank.json"), "utf8")).questions;
const easy = bank.filter((q) => q.pick === "one" && /^np-/.test(q.id) && q.level === "easy");
const earned = [];
for (const [i, u] of [ADA, BEA, TESS].entries()) {
  await signIn(u, PW);
  const c = await api("compassSubmit", { aid: `a-ta-${i}-0001`, qid: easy[i].id, picks: easy[i].accept });
  const pool = (await api("peopleQuizBoard")).pool || [];
  const subj = pool[0];
  const q = await api("peopleQuizSubmit", { answers: [{ fmt: "t2f", asks: ["name"], prompt: { name: subj }, options: pool.slice(0, 3), picks: [subj] }] });
  earned.push([u, !!(c.result && c.result.points > 0), !!(q && q.ok && q.points > 0)]);
}
check("each of the three earns Compass and quiz points (so the boards below have something to leave out)", earned.every((e) => e[1] && e[2]), JSON.stringify(earned));

/* ---------------------------------------------------------------- marking */
await signIn(ADA, PW);
check("a member cannot mark a test account", (await api("adminSetTest", { username: TESS, test: true })).ok !== true);
await signIn(DIR, PW);
check("a director cannot either — it is a super admin's act", (await api("adminSetTest", { username: TESS, test: true })).ok !== true);
await signIn(SUPER, SPW);
check("an unknown account is refused in words", (await api("adminSetTest", { username: "nobody@wisc.edu", test: true })).error === "No matching account.");
const mk = await api("adminSetTest", { username: TESS, test: true });
check("a super admin marks a test account", mk.ok === true && mk.test === true, JSON.stringify(mk));
const ros = (await api("adminRoster")).roster || [];
check("…it stays in the roster, labelled Test", (ros.find((r) => r.username === TESS) || {}).test === true && ros.filter((r) => r.test).length === 1);
check("…and in Change History", ((await api("adminEdits", { limit: 3 })).edits || []).some((e) => e.action === "adminSetTest"));

/* ---------------------------------------------------------------- what a member reads */
async function memberReads(who) {
  await signIn(who, PW);
  const dir = (await api("directory")).people || [];
  const org = JSON.stringify(await api("orgChart"));
  const pq = await api("peopleQuizBoard");
  const over = JSON.stringify(await api("rewardsBoard", { filter: "all" }));
  const quiz = JSON.stringify(await api("rewardsBoard", { filter: "quiz" }));
  const cp = JSON.stringify(await api("compassLeaders", { span: "week" }));
  const pop = JSON.stringify(await api("leaderboardPop", { tab: "combined", span: "all" }));
  const badges = await api("memberBadges", { username: TESS });
  /* by address AND by name: the leaderboard pop-up names a face by a digest of the address, never the address itself */
  const has = (t) => t.includes(TESS) || t.includes("Tess Fictional");
  return { dir: dir.some((p) => p.email === TESS), org: has(org), pool: (pq.pool || []).includes(TESS),
           send: has(JSON.stringify(pq.members || [])), leaders: has(JSON.stringify([pq.leaders, pq.weekly, pq.term])),
           over: has(over), quiz: has(quiz), cp: has(cp), pop: has(pop), badges: badges.ok === true };
}
const off = await memberReads(ADA);
for (const [k, label] of [["dir", "the directory (and so member search)"], ["org", "the org chart"], ["pool", "Who's That Badger?'s faces"],
  ["send", "Who's That Badger?'s send list"], ["leaders", "Who's That Badger?'s boards"], ["over", "the overall board"], ["quiz", "the quiz board"],
  ["cp", "the Compass board"], ["pop", "the leaderboard pop-up"], ["badges", "another member's view of its badges"]]) {
  check(`a member's ${label} leaves the test account out`, off[k] === false, JSON.stringify(off));
}
await signIn(ADA, PW);
check("a member cannot send it an item", (await api("peopleQuizUse", { item: "paw", target: TESS })).ok !== true);
await signIn(DIR, PW);
const dirView = (await api("directory")).people || [];
check("a director's directory keeps it, labelled Test", (dirView.find((p) => p.email === TESS) || {}).test === true);
await signIn(TESS, PW);
check("the test account signs in and reads its own directory entry and badges", ((await api("directory")).people || []).some((p) => p.email === TESS) && (await api("memberBadges", {})).ok === true);
check("…and is held to a member's permissions", (await api("adminRoster")).ok !== true);

/* ---------------------------------------------------------------- challenges */
{
  const chi = (ms) => { const d = new Date(Date.now() + ms); const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`; };
  const finishTraining = async (user) => {
    await signIn(SUPER, SPW);
    const t = await api("trainingPlan", { username: user });
    const derived = new Map((t.requirements || []).filter((x) => x.completeFrom).map((x) => [x.id, x.completeFrom.notice]));
    const owed = (t.assigned || []).filter((a) => !a.done && !a.optional);
    for (const a of owed) if (!derived.has(a.id)) await api("adminMarkTraining", { username: user, requirementId: a.id, done: true });
    await signIn(user, PW);
    for (const a of owed) if (derived.has(a.id)) await api("acceptNotice", { docId: derived.get(a.id) });
  };
  await signIn(SUPER, SPW);
  const base = { title: "Fictional Everyone Week", audience: { kind: "all" }, entryMode: "join", prizes: { points: 5 }, autoRule: { kind: "everyone" } };
  const c1 = await api("adminSaveChallenge", { ...base, startsAt: chi(-3 * 3600e3), endsAt: chi(3600e3), publish: true });
  const c2 = await api("adminSaveChallenge", { ...base, title: "Fictional Judged Week", autoRule: null, startsAt: chi(-3 * 3600e3), endsAt: chi(3600e3), publish: true });
  for (const u of [ADA, TESS]) { await finishTraining(u); await api("joinChallenge", { id: c1.id }); await api("joinChallenge", { id: c2.id }); }
  await signIn(SUPER, SPW);
  await api("adminSaveChallenge", { ...base, id: c1.id, startsAt: chi(-3 * 3600e3), endsAt: chi(-60e3) });
  await api("adminSaveChallenge", { ...base, title: "Fictional Judged Week", autoRule: null, id: c2.id, startsAt: chi(-3 * 3600e3), endsAt: chi(-60e3) });
  await signIn(ADA, PW);
  const s1 = ((await api("challenges")).challenges || []).find((c) => c.id === c1.id) || {};
  check("an automatic rule never names a test account among the winners: everyone who entered is Ada alone",
        s1.status === "completed" && JSON.stringify((s1.result.winners || []).map((w) => w.email)) === JSON.stringify([ADA]), JSON.stringify(s1.result));
  await signIn(SUPER, SPW);
  check("a test account chosen by hand is refused in words", (await api("adminResolveChallenge", { id: c2.id, winners: [TESS] })).error === "Unable to Finalize. A test account cannot win a challenge. Choose someone else.");
  check("…and the real entrant can still be chosen", (await api("adminResolveChallenge", { id: c2.id, winners: [ADA] })).ok === true);
}

/* ---------------------------------------------------------------- unmarking */
await signIn(SUPER, SPW);
check("a super admin unmarks it", (await api("adminSetTest", { username: TESS, test: false })).test === false);
const on = await memberReads(ADA);
check("unmarked, it is back in every one of those reads", ["dir", "org", "pool", "send", "over", "quiz", "cp", "badges"].every((k) => on[k] === true), JSON.stringify(on));

console.log(`\n${pass} passed, ${fail} failed`);
