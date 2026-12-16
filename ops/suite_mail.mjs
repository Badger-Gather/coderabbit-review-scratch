/* ops/suite_mail.mjs — THE INTRANET'S EMAIL TO ITS ACCOUNT HOLDERS (WELCOME-EMAIL, his request of 8 October 2026).
 *
 * His three acceptance lines in QUEUE.md, each proved below:
 *   "No email is sent without his press after the review pop-up, and automation is off until he turns it on."
 *   "No template, default text or GIF names a game, points, coins, the shop or challenges."
 *   "Nothing records an open or a click; a test send goes to his own address only."
 * His ruling of 16 October 2026 (EMAIL-OPENS) reverses the first half of that third line: an email Connect sends now
 * carries one picture that counts an open, added by the sender's claim and never stored with the email. Its boundary
 * is proved by ops/suite_opens.mjs; what stays proved here is that the email as drawn and as stored names nobody,
 * that the claim adds exactly one picture of the right kind, and that only an account on the Email Senders list sends.
 *
 *   1 · ONE COPY, TWO PLACES. The MAILTPL block of netlify/lib/mailtpl.mjs and its copy in repo/assets/js/app.js are
 *       the same to the byte once the copy's two-space indent is taken off, and the copy runs on its own. A
 *       one-character change is caught.
 *   2 · NO GAMES. Every default, every fixed word, every picture's file name and words, and every email both kinds
 *       draw — test or not, named or not — is read for the game words. A planted sentence is caught.
 *   3 · NOTHING IN AN EMAIL AS DRAWN NAMES ITS READER. Two people's emails carry the same pictures and the same links, every picture is a
 *       file in repo/assets/email/ drawn at no more than its own size, no address carries a query, and a setting
 *       cannot add a link. A planted per-person link is caught.
 *   4 · THE SETTINGS' RULES. Welcome off by default; an emptied subject goes back to its default and an emptied
 *       introduction leaves the email; each refusal by name; the greeting; and the morning across a weekend and
 *       both clock changes.
 *   5 · THE MOCK IS THE SERVER. The Mock's handlers, cut out of app.js and run here, answer one scripted sequence as
 *       the real function does on the rig — the email as drawn included. A deliberately broken copy is caught.
 *   6 · THE REAL FUNCTION. The sender's door, the welcome switch, the press, never twice, a failure and Try Again, an
 *       uncertain send, a reported problem and the send that clears it, pause and resume, a suspended account, the
 *       morning, the test that goes to the presser only, the tiers, and two merges.
 *   7 · WHAT A RIG CANNOT WAIT FOR, in a Postgres of its own: a claim nobody reported for a day, a lease that ran out
 *       and was settled from the Sent folder, a send that lands on a claim already marked failed, and retention.
 *   8 · WHO CAN SIGN IN, with Google sign-in on and off (MAIL-GOOGLE-READY): an account with no password whose address
 *       or alias Google sign-in accepts can sign in while Google is available and not otherwise; one at any other
 *       domain never can; one with a password always can. The server in its own Postgres and the Mock agree by hand.
 *   9 · HOW AN EMAIL SAYS TO SIGN IN (MAIL-NETID): no default names a Wiscard, a starting password or choosing a
 *       password; an emptied Password setting leaves its row out of the box and the plain text; the sign-in picture.
 *  10 · WHICH PICTURES EACH EMAIL DRAWS (MAIL-ADMIN-REDESIGN): the announcement's Connect banner, the welcome's own banner,
 *       the sign-in picture, and no alt text about a password box.
 *  11 · THE HOLD (MAIL-FLATTEN): the sending hold (adminMailHold) — read, set with its version, a stale screen
 *       refused — holds the sender's door for every kind while it stands; holding one email (adminMailHoldSet)
 *       keeps it from every claim until it is released, a sent email cannot be held, and Activity's Held filter
 *       names the holder.
 *
 *   SITE=http://127.0.0.1:8888 node ops/suite_mail.mjs        (or --no-http for 1–4 and 7–11)
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional and at example.org, a
 * domain that cannot receive email. Sections 5 and 6 press Send, so they never run against a site that is not this
 * machine — not even with I_KNOW_THIS_IS_LIVE=1 — and say so when skipped.
 *
 * Added with netlify/actions/mail.mjs in the same edit. QUEUE.md's Files line named ops/suite_peoplequiz.mjs; this
 * is its own file instead, because nothing here is about the quiz and the parity harness needs a file of its own.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const NO_HTTP = process.argv.includes("--no-http");
if (process.argv.slice(2).some((a) => a !== "--no-http")) { console.log("suite_mail: REFUSED — the only argument is --no-http"); process.exit(0); }
const { isLoopback, hostOf } = await import("./target.mjs");
const HTTP = !NO_HTTP && isLoopback(SITE);
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe intranet's email — ${HTTP ? SITE : "no server"}\n${"=".repeat(70)}`);
if (!NO_HTTP && !HTTP) {
  console.log(`  SKIPPED 5 and 6 — ${hostOf(SITE)} is not this machine, and those sections press Send. They run against a local rig only.`);
}

const T = await imp("netlify/lib/mailtpl.mjs");
const { shownName } = await imp("netlify/lib/store.mjs");
const { levelOf } = await imp("netlify/actions/training.mjs");
const tplSrc = fs.readFileSync(path.join(ROOT, "netlify/lib/mailtpl.mjs"), "utf8");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const count = (s, needle) => s.split(needle).length - 1;
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? null : src.slice(i, j + b.length);
};

/* ---------------------------------------------------------------- 1 · one copy, two places */
head("1 · One copy, two places");
const serverBlock = cut(tplSrc, "/* MAILTPL:START */", "/* MAILTPL:END */");
const twinBlock = cut(appSrc, "  /* MAILTPL:START */", "  /* MAILTPL:END */");
check("the block is marked once in netlify/lib/mailtpl.mjs and once in app.js",
      count(tplSrc, "/* MAILTPL:START */") === 1 && count(tplSrc, "/* MAILTPL:END */") === 1 &&
      count(appSrc, "/* MAILTPL:START */") === 1 && count(appSrc, "/* MAILTPL:END */") === 1 && !!serverBlock && !!twinBlock);
/* The copy, its indent taken off. A line that is not blank and not indented by two is itself a difference. */
const dedent = (block) => {
  const odd = [];
  const out = String(block || "").split("\n").map((l, i) => {
    if (l === "") return l;
    if (!l.startsWith("  ")) { odd.push(i + 1); return l; }
    return l.slice(2);
  }).join("\n");
  return { out, odd };
};
const firstLineDiff = (a, b) => {
  const x = a.split("\n"), y = b.split("\n");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) return `line ${i + 1} of the block: mailtpl.mjs ${JSON.stringify((x[i] || "").slice(0, 100))} · app.js ${JSON.stringify((y[i] || "").slice(0, 100))}`;
  }
  return "";
};
const twin = dedent(twinBlock);
check(`the copy in app.js is the server's block character for character (${String(serverBlock || "").split("\n").length} lines)`,
      !!serverBlock && twin.odd.length === 0 && twin.out === serverBlock,
      twin.odd.length ? `lines not indented by two: ${twin.odd.slice(0, 5).join(", ")}` : firstLineDiff(String(serverBlock), twin.out));
const planted = dedent(String(twinBlock).replace("Hi {first},", "Hi {first}!")).out;
check("…and a copy one character different is caught", planted !== serverBlock && /^line \d+/.test(firstLineDiff(String(serverBlock), planted)));
const TWIN_NAMES = ["MAIL_DEFAULTS", "MAIL_FIXED", "mailRender", "mailEffective", "mailMergeSettings", "mailSendAfter"];
let W = null;
try { W = new Function(twin.out + "\nreturn {" + TWIN_NAMES.join(",") + "};")(); } catch (e) { W = { error: String(e && e.message || e) }; }
const twinDraws = (() => {
  try {
    const eff = T.mailEffective({});
    const a = T.mailRender("welcome", eff, { address: "fict@example.org", name: "Ava Fictional" }, {});
    const b = W.mailRender("welcome", W.mailEffective({}), { address: "fict@example.org", name: "Ava Fictional" }, {});
    return a.html === b.html && a.text === b.text && a.subject === b.subject;
  } catch (e) { return false; }
})();
check("the copy runs on its own — nothing outside the block — and draws the server's email", !!W && !W.error && twinDraws, W && W.error);

/* ---------------------------------------------------------------- 2 · no games */
head("2 · No games, no points, no coins, no shop, no challenges");
/* His instruction of 8 October 2026: "Do not announce or promote the games. Only begin including games in emails or
   updates after I personally request an email announcing them." The words are his list and the games' own names. */
const GAME = /\b(games?|gaming|gamif\w*|play(?:s|ing)?|points?|coins?|shops?|challenges?|compass|quests?|expeditions?|quiz(?:zes)?|leaderboards?|trophy|trophies|rewards?|prizes?|streaks?|arcade|who'?s that badger)\b/i;
const strings = (v, out = []) => {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.keys(v).forEach((k) => strings(v[k], out));
  return out;
};
const gameHits = (list) => list.filter((s) => GAME.test(s)).map((s) => s.match(GAME)[0] + " in " + JSON.stringify(s.slice(0, 80)));
const drawn = [];
for (const kind of T.MAIL_KINDS) {
  for (const test of [false, true]) {
    for (const name of ["Ava Fictional", ""]) {
      const r = T.mailRender(kind, T.mailEffective({}), { address: "fict@example.org", name }, { test });
      drawn.push(r.subject, r.html, r.text);
    }
  }
}
const picWords = Object.values(T.MAIL_PICTURES).flatMap((p) => [p.file, p.alt]);
const caught = gameHits([...strings(T.MAIL_DEFAULTS), ...strings(T.MAIL_FIXED), ...picWords, ...drawn]);
check(`no default, fixed word, picture or drawn email names a game (${T.MAIL_KINDS.length} kinds × test or not × named or not)`,
      caught.length === 0, caught.slice(0, 4).join(" | "));
const emailDir = path.join(ROOT, "repo/assets/email");
const files = fs.existsSync(emailDir) ? fs.readdirSync(emailDir) : [];
check("no picture file in repo/assets/email/ is named for a game", files.length > 0 && !files.some((f) => GAME.test(f.replace(/[-_.]/g, " "))), files.join(", "));
const plantedDefaults = { ...T.MAIL_DEFAULTS, welcomeIntro: T.MAIL_DEFAULTS.welcomeIntro + " Earn points in the games." };
check("…and a planted sentence about points and games is caught", gameHits(strings(plantedDefaults)).length > 0);

/* ---------------------------------------------------------------- 3 · nothing tracks a reader */
head("3 · Nothing in an email as drawn names its reader");
const attrs = (html, a) => [...String(html).matchAll(new RegExp(`\\s${a}="([^"]*)"`, "g"))].map((m) => m[1]);
const linkSet = (html) => JSON.stringify([...new Set(attrs(html, "src").concat(attrs(html, "href")))].sort());
const effD = T.mailEffective({});
const ADDR_1 = "fict.one@example.org", ADDR_2 = "fict.two@example.org";
for (const kind of T.MAIL_KINDS) {
  const one = T.mailRender(kind, effD, { address: ADDR_1, name: "Ava Fictional" }, {});
  const two = T.mailRender(kind, effD, { address: ADDR_2, name: "Katherine (Katie) Fictional" }, {});
  check(`${kind}: two people's emails carry the same pictures and the same links`, linkSet(one.html) === linkSet(two.html) && attrs(one.html, "src").length > 0,
        linkSet(one.html) + " · " + linkSet(two.html));
  const urls = attrs(one.html, "src").concat(attrs(one.html, "href"));
  check(`${kind}: no picture or link names the reader, and none carries a query or a fragment`,
        !urls.some((u) => u.toLowerCase().includes(ADDR_1) || /ava/i.test(u) || /[?#]/.test(u)), urls.filter((u) => /[?#]/.test(u) || u.includes(ADDR_1)).join(" "));
  const off = urls.filter((u) => !(u.startsWith("mailto:") || /^https:\/\/(home\.badgersupports\.org|badgersupports\.org|www\.uhs\.wisc\.edu|988lifeline\.org)(\/[^?#]*)?$/.test(u)));
  check(`${kind}: every link is the site, the org, an email address or one of the three resources`, off.length === 0, off.join(" "));
  check(`${kind}: no script, form, frame or inline handler`, !/<script|<form|<iframe|<object|<embed|\son[a-z]+=/i.test(one.html));
}
const plantedLink = T.mailRender("welcome", effD, { address: ADDR_2, name: "Katherine (Katie) Fictional" }, {}).html
  .replace(`href="${T.MAIL_SITE}"`, `href="${T.MAIL_SITE}/?r=fict-two"`);
check("…and a planted per-person link is caught",
      linkSet(T.mailRender("welcome", effD, { address: ADDR_1, name: "Ava Fictional" }, {}).html) !== linkSet(plantedLink));
/* The pictures: each one a file in the folder, served from the site, at least as big as it is drawn. */
const dims = (file) => {
  const b = fs.readFileSync(file);
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
  const sig = b.slice(0, 6).toString("latin1");
  if (sig === "GIF89a" || sig === "GIF87a") return { w: b.readUInt16LE(6), h: b.readUInt16LE(8), bytes: b.length };
  return null;
};
for (const [key, p] of Object.entries(T.MAIL_PICTURES)) {
  const f = path.join(emailDir, p.file);
  const d = fs.existsSync(f) ? dims(f) : null;
  const rw = d ? d.w / p.w : 0, rh = d ? d.h / p.h : 0;
  check(`the ${key} picture is ${p.file}, drawn at ${p.w}×${p.h} from a file at least that size in the same shape, under 1 MB`,
        !!d && rw >= 1 && rh >= 1 && Math.abs(rw - rh) / rw < 0.01 && d.bytes < 1024 * 1024,
        d ? `${d.w}×${d.h}, ${d.bytes} bytes` : "missing or not a PNG or GIF");
}
const srcs = [...new Set(T.MAIL_KINDS.flatMap((k) => attrs(T.mailRender(k, effD, { address: ADDR_1, name: "" }, {}).html, "src")))];
check("every picture an email draws is one of those files, from the live site", srcs.length > 0 &&
      srcs.every((s) => Object.values(T.MAIL_PICTURES).some((p) => s === `${T.MAIL_SITE}/assets/email/${p.file}`)), srcs.join(" "));
const sneaky = T.mailMergeSettings({}, { welcomeIntro: "Visit https://evil.example/x?u=1 or <a href=\"https://evil.example\">this</a>." });
const sneakyHtml = sneaky.settings ? T.mailRender("welcome", T.mailEffective(sneaky.settings), { address: ADDR_1, name: "" }, {}).html : "";
check("a setting cannot add a link: an address typed into the words stays words, and markup is shown, not run",
      !!sneakyHtml && !attrs(sneakyHtml, "href").some((h) => h.includes("evil.example")) && sneakyHtml.includes("&lt;a href=&quot;https://evil.example&quot;&gt;"));

/* ---------------------------------------------------------------- 4 · the settings' rules */
head("4 · The settings' rules");
check("the welcome is ON unless a super admin turns it off", T.MAIL_DEFAULTS.welcomeOn === "on" && T.mailEffective({}).welcomeOn === "on" &&
      T.mailEffective({ welcomeOn: "maybe" }).welcomeOn === "on");
const m1 = T.mailMergeSettings({ welcomeSubject: "A fictional subject" }, { welcomeSubject: "" });
check("an emptied subject goes back to its default", !!m1.settings && !("welcomeSubject" in m1.settings) &&
      T.mailEffective(m1.settings).welcomeSubject === T.MAIL_DEFAULTS.welcomeSubject, JSON.stringify(m1));
const m2 = T.mailMergeSettings({}, { welcomeIntro: "" });
const noIntro = m2.settings ? T.mailRender("welcome", T.mailEffective(m2.settings), { address: ADDR_1, name: "Ava Fictional" }, {}) : null;
const introStart = T.MAIL_DEFAULTS.welcomeIntro.slice(0, 40);
check("an emptied introduction is kept empty, and the email leaves it out",
      !!noIntro && m2.settings.welcomeIntro === "" && !noIntro.html.includes(introStart) && !noIntro.text.includes(introStart), JSON.stringify(m2));
const refusals = [
  ["seven first steps", { welcomeSteps: "One\nTwo\nThree\nFour\nFive\nSix\nSeven" }, "lines"],
  ["a setting this build does not have", { welcomeGames: "on" }, "key"],
  ["no roles", { welcomeRoles: [] }, "roles"],
  ["a role that does not exist", { welcomeRoles: ["Staff", "Players"] }, "roles"],
  ["a reply-to that is not an address", { replyTo: "admin at badger supports" }, "address"],
  ["a choice that is not one", { welcomeTiming: "midnight" }, "choice"],
  ["a number where words go", { welcomeSubject: 7 }, "type"],
  ["a subject longer than allowed", { welcomeSubject: "x".repeat(151) }, "long"],
  ["nothing at all", {}, "empty"],
];
for (const [what, change, want] of refusals) {
  const r = T.mailMergeSettings({ welcomeOn: "on" }, change);
  check(`refused by name: ${what}`, r.problem === want && !r.settings, JSON.stringify(r));
}
const greet = (name) => T.mailRender("welcome", effD, { address: ADDR_1, name }, {}).text.split("\n")[0];
check("the greeting uses the first name the roster shows", greet(shownName("Katherine (Katie) Fictional")) === "Hi Katie," && greet("Ava Fictional") === "Hi Ava,",
      JSON.stringify([greet(shownName("Katherine (Katie) Fictional")), greet("Ava Fictional")]));
check("…and says Hello to a name that is not a word, or to nobody", greet("") === "Hello," && greet("<b>Ava</b> Fictional") === "Hello," && greet("12 Fictional") === "Hello,");
const marked = T.mailMergeSettings({}, { welcomeHeading: "<script>alert(1)</script> Welcome" });
check("words a super admin types are shown as words: markup in a heading is escaped",
      !!marked.settings && T.mailRender("welcome", T.mailEffective(marked.settings), { address: ADDR_1, name: "" }, {}).html.includes("&lt;script&gt;alert(1)&lt;/script&gt; Welcome"));
const at = (s) => Date.parse(s);
const MORNINGS = [
  ["a Friday evening waits for Monday at 9:00", "2026-10-10T00:00:00Z", "2026-10-12T14:00:00Z"],
  ["a Saturday waits for Monday", "2026-10-10T15:00:00Z", "2026-10-12T14:00:00Z"],
  ["a weekday before 9:00 goes at 9:00 that day", "2026-10-13T12:00:00Z", "2026-10-13T14:00:00Z"],
  ["a weekday after 9:00 waits for the next morning", "2026-10-13T20:00:00Z", "2026-10-14T14:00:00Z"],
  ["across the November clock change, Monday 9:00 is 15:00 UTC", "2026-10-30T23:00:00Z", "2026-11-02T15:00:00Z"],
  ["across the March clock change, Monday 9:00 is 14:00 UTC", "2027-03-13T00:00:00Z", "2027-03-15T14:00:00Z"],
];
for (const [what, now, want] of MORNINGS) {
  const got = T.mailSendAfter("morning", at(now));
  check(`morning: ${what}`, got === at(want), new Date(got).toISOString());
}
check("now: an approved email may go at once", T.mailSendAfter("now", at("2026-10-10T00:00:00Z")) === at("2026-10-10T00:00:00Z"));

/* ---------------------------------------------------------------- the rig, for 5 and 6 */
const RUN = crypto.randomBytes(3).toString("hex");
const who = (k) => `mail-${k}-${RUN}@example.org`;
const SUPER = who("super"), SUPER_NAME = "Mail Super";
const SPW = process.env.DEMO_PASSWORD || fx.DEMO_PASSWORD;
const SECRET = process.env.BOOTSTRAP_SECRET || fx.BOOTSTRAP_SECRET;
const KEY = process.env.MAIL_TRANSPORT_KEY || fx.MAIL_TRANSPORT_KEY;
const PW = "local-mail-1";
let jar = "";
const post = async (payload, withJar = true) => {
  const r = await fetch(`${SITE}/api`, { method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(withJar && jar ? { cookie: jar } : {}) }, body: JSON.stringify(payload) });
  if (withJar) { const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || ""); if (m) jar = `bsi_sess=${m[1]}`; }
  return r.json();
};
const api = (action, payload = {}) => post({ action, ...payload });
/* The sender's door as the Apps Script calls it: no session, the key in the body. */
const door = (op, extra = {}, key = KEY) => post({ action: "mailTransport", key, op, ...extra }, false);
/* CF-5, 21 November 2026 — every account here arrives on a starting password, so
   must_change stands and the router gate holds every non-remedy action until the
   person chooses their own. This helper completes the remedy on a first sign-in
   (changePassword is on the gate's allowlist) and remembers the chosen password —
   in this Map only, never in a fixture — so a later sign-in uses the word that now
   works; a sign-in the remembered word fails falls back to the starting one, for
   an account a later section has re-seeded. */
const chosenPw = new Map();
const signIn = async (u, p) => {
  jar = "";
  let pw = chosenPw.get(u) || p;
  let o = await api("login", { username: u, password: pw });
  if ((!o || !o.ok) && pw !== p) { pw = p; o = await api("login", { username: u, password: p }); }
  if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice");
  if (o && o.ok && o.user && o.user.mustChange) { await api("changePassword", { current: pw, next: p + "-chosen-1" }); chosenPw.set(u, p + "-chosen-1"); }
  return o;
};
const csvOf = (rows) => "Email,Name,Permission,Starting password,Member type\n" + rows.map((r) => r.join(",")).join("\n") + "\n";
const ALL_DEFAULT = Object.fromEntries(Object.keys(T.MAIL_FIELDS).map((k) => [k, null]));

if (HTTP) {
  await api("bootstrap", { secret: SECRET, username: SUPER, password: SPW, name: SUPER_NAME, tier: "super", replace: true });
  check("the fictional super admin signs in on the rig", (await signIn(SUPER, SPW)).ok === true);
  /* EMAIL-OPENS: only an account on the Email Senders list sends, and the rig's list starts empty, as a fresh database's does */
  const own = await api("adminEmailOwners", { owners: [SUPER] });
  check("…and is put on the Email Senders list", own.ok === true && (own.owners || []).some((x) => x.username === SUPER), JSON.stringify(own));
}

/* ---------------------------------------------------------------- 5 · the Mock is the server */
/* THE MOCK, CUT OUT OF app.js AND RUN HERE: the shared blocks (MAILTPL, and the MAILKINDS registry the
   Mail Center's half reads), the Mock's helpers (from their heading to the end of
   mockQueueWelcomes), its seven handlers (from their heading to the end of `if (action === "adminMailTest")`) and
   googleEmailOk, which the helpers call while the demo's Google setting is on, found by parsing app.js, never by line number. The demo's own fmt, shownName, levelIdOf, put and done are stood in
   for by the server's: fmt fills a template, shownName is the server's, levelIdOf is the server's levelOf (the two
   are held equal by ops/p22_levelparity.mjs), put and quietPut keep nothing, and done hands back what it is given. */
function mockParts(src) {
  const acorn = mockParts.acorn, walk = mockParts.walk;
  const ast = acorn.parse(src, { ecmaVersion: 2022 });
  let fnEnd = -1, ifEnd = -1, gOk = null;
  walk.full(ast, (n) => {
    if (n.type === "FunctionDeclaration" && n.id && n.id.name === "mockQueueWelcomes") fnEnd = n.end;
    if (n.type === "FunctionDeclaration" && n.id && n.id.name === "googleEmailOk") gOk = src.slice(n.start, n.end);
    if (n.type === "IfStatement" && n.test && n.test.type === "BinaryExpression" && n.test.operator === "===" &&
        n.test.left.type === "Identifier" && n.test.left.name === "action" && n.test.right.type === "Literal" &&
        n.test.right.value === "adminMailTest") ifEnd = n.end;
  });
  const hStart = src.indexOf("/* ---------- WELCOME-EMAIL — the Mock's half of netlify/actions/mail.mjs");
  const rStart = src.indexOf("/* THE INTRANET'S EMAIL — twin of netlify/actions/mail.mjs");
  if (hStart === -1 || rStart === -1 || fnEnd < hStart || ifEnd < rStart || !gOk) return null;
  const kinds = cut(src, "  /* MAILKINDS:START */", "  /* MAILKINDS:END */");
  if (!kinds) return null;
  return { twin: cut(src, "  /* MAILTPL:START */", "  /* MAILTPL:END */"), kinds, helpers: src.slice(hStart, fnEnd), handlers: src.slice(rStart, ifEnd), google: gOk };
}
function buildMock(parts) {
  const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  const body = parts.twin + "\n" + parts.kinds + "\n" + parts.google + "\n" + parts.helpers +
    "\nreturn { mockQueueWelcomes: mockQueueWelcomes, handle: function (action, p, s, rec, u) {\n" + parts.handlers + "\nreturn undefined; } };";
  return new Function("fmt", "edt", "shownName", "levelIdOf", "put", "quietPut", "done", body)(fmt, (_key, text) => text, shownName, levelOf, () => {}, () => {}, (o) => o);
}
/* One side of the comparison: the same three things done to the Mock's state as the rig does to its database. */
function mockSide(parts) {
  const M = buildMock(parts);
  const s = { users: {}, mailSettings: {}, mailOutbox: [], emailOwners: [SUPER] };
  s.users[SUPER] = { name: SUPER_NAME, password: "fictional", active: true, profile: {}, tier: "super", admin: true };
  const rec = { tier: "super", admin: true };
  const clone = (v) => JSON.parse(JSON.stringify(v));
  return {
    M, s,
    call: async (action, p) => {
      const r = M.handle(action, clone(p), s, rec, SUPER);
      if (r === undefined) throw new Error(`the Mock did not answer ${action}`);
      return clone(r);
    },
    importPeople: async (rows) => {
      const created = [];
      for (const [email, name, perm, pw, type] of rows) {
        const un = email.toLowerCase();
        if (s.users[un]) continue;
        const profile = type ? { memberType: type } : {};
        s.users[un] = { name, password: pw || "", active: true, profile, tier: perm };
        created.push({ username: un, name, tier: perm, active: true, profile, state: "create" });
      }
      return clone({ ok: true, welcomes: M.mockQueueWelcomes(s, created, SUPER) });
    },
    setActive: async (un, active) => { s.users[un].active = active; return { ok: true }; },
  };
}
const serverSide = {
  call: (action, p) => api(action, p),
  importPeople: (rows) => api("adminImportPeople", { apply: true, csv: csvOf(rows) }),
  setActive: (un, active) => api("adminSetActive", { username: un, active }),
};
const P = {
  A: who("a"), B: who("b"), C: who("c"), D: who("d"), E: who("e"), NOBODY: who("nobody"),
};
P.rows = [
  [P.A, "Ava Fictional", "member", PW, "Staff"],
  [P.B, "Katherine (Katie) Fictional", "member", PW, "Volunteer"],
  [P.C, "Cal Fictional", "member", "", "Staff"],          // no starting password: cannot sign in yet
  [P.D, "Dee Fictional", "member", PW, "Staff"],          // suspended before the press
  [P.E, "Eli Fictional", "member", PW, "Advisor"],        // a role the settings below leave out
];
const MINE = new Set([SUPER, P.A, P.B, P.C, P.D, P.E]);
/* THE SCRIPT, the same on both sides: every id it uses it read from that side's own earlier replies. */
async function script(side) {
  const steps = [];
  const rec = (name, r) => { steps.push([name, r]); return r; };
  rec("the settings put back to their defaults", await side.call("adminMailSettings", { settings: ALL_DEFAULT }));
  /* EMAIL-LOG: its total is left out, as the rig's database is shared and its count is everybody's */
  const logNoTotal = (r) => { const o = { ...r }; delete o.total; return o; };
  rec("the Email Log before this script sends anything", logNoTotal(await side.call("adminMailLog", {})));
  rec("the Email Log asked to find nothing", await side.call("adminMailLog", { find: "  " }));
  rec("the Email Log asked to find what is not an Email ID", await side.call("adminMailLog", { find: "<b>CM-ZZZ</b>" }));
  rec("the Admin tab's count", await side.call("adminMail", { brief: true }));
  rec("the welcome turned on, Advisors left out", await side.call("adminMailSettings",
      { settings: { welcomeOn: "on", welcomeRoles: ["Director", "Staff", "Volunteer", "none"] } }));
  const up = await side.importPeople(P.rows);
  const wel = rec("an upload of five, one an Advisor", { welcomes: up && up.welcomes });
  rec("the review the upload opens", await side.call("adminMail", { batch: (wel.welcomes || {}).batch }));
  await side.setActive(P.D, false);
  const q = rec("an announcement for A, the suspended D, nobody, A again in capitals, and two blanks",
      await side.call("adminMailQueue", { usernames: [P.A, P.D, P.NOBODY, P.A.toUpperCase(), "", null] }));
  rec("the review the announcement opens", await side.call("adminMail", { batch: q.batch }));
  const L1 = await side.call("adminMail", {});
  const idOf = (kind, un) => ((L1.emails || []).find((e) => e.kind === kind && e.username === un) || {}).id || "";
  rec("Send, pressed on four welcomes and the announcement", await side.call("adminMailSend",
      { ids: [P.A, P.B, P.C, P.D].map((un) => idOf("welcome", un)).concat(q.ids || []) }));
  rec("A's welcome as it will go", await side.call("adminMail", { id: idOf("welcome", P.A) }));
  rec("A's welcome found in the Email Log by the ID it will carry", await side.call("adminMailLog", { find: "Email ID: " + T.mailIdOf(idOf("welcome", P.A)) }));
  rec("B's welcome removed", await side.call("adminMailSet", { to: "removed", ids: [idOf("welcome", P.B)] }));
  rec("B's welcome restored", await side.call("adminMailSet", { to: "pending", ids: [idOf("welcome", P.B)] }));
  rec("A's welcome held", await side.call("adminMailSet", { to: "pending", ids: [idOf("welcome", P.A)] }));
  rec("a change that is neither", await side.call("adminMailSet", { to: "sent", ids: [idOf("welcome", P.A)] }));
  rec("ids this site never minted", await side.call("adminMailSet", { to: "removed", ids: ["m-zzzzzzzzzzzz", "x", 7] }));
  rec("Send again on the announcement already approved", await side.call("adminMailSend", { ids: q.ids || [] }));
  rec("a test with somebody else's address in it", await side.call("adminMailTest", { kind: "welcome", to: P.A, username: P.A }));
  rec("a test of a kind that does not exist", await side.call("adminMailTest", { kind: "games" }));
  rec("a test with an unsaved change over the settings", await side.call("adminMailTest",
      { kind: "announce", settings: { announceSubject: "A fictional subject for a test" } }));
  rec("a test with an unsaved change that is refused", await side.call("adminMailTest",
      { kind: "announce", settings: { announceSteps: "1\n2\n3\n4\n5\n6\n7" } }));
  rec("a setting this build does not have", await side.call("adminMailSettings", { settings: { gamesOn: "on" } }));
  rec("a reply-to that is not an address", await side.call("adminMailSettings", { settings: { replyTo: "not an address" } }));
  rec("no roles at all", await side.call("adminMailSettings", { settings: { welcomeRoles: [] } }));
  rec("a new reply-to and sender name", await side.call("adminMailSettings",
      { settings: { replyTo: "Fictional.Desk@Example.org", fromName: "Fictional Desk" } }));
  rec("C's welcome, drawn again under them", await side.call("adminMail", { id: idOf("welcome", P.C) }));
  rec("the Admin tab's count at the end", await side.call("adminMail", { brief: true }));
  const end = rec("the whole list at the end", await side.call("adminMail", {}));
  return { steps, end, batches: { [(wel.welcomes || {}).batch]: "batch:upload", [q.batch]: "batch:announce" } };
}
/* What two replies must agree on: everything but the random ids and batches (named by what they are), the clock
   (any time is "T"), keySet (the demo has no sender), the sender's heartbeat (its keys only) and the log note. A
   server list is cut to this run's people, and its counts are taken from where they stood when the run began. */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function labelsOf(end, batches) {
  const m = new Map(Object.entries(batches).filter(([k]) => k && k !== "undefined"));
  const seen = new Map();
  for (const e of (end.emails || []).filter((x) => MINE.has(x.username))) {
    let l = e.kind === "test" ? `test:${e.username}:${e.batch}` : `${e.kind}:${e.username}`;
    const n = (seen.get(l) || 0) + 1; seen.set(l, n); if (n > 1) l += "#" + n;
    m.set(e.id, l);
  }
  return m;
}
function normalise(v, labels, base, key = "") {
  if (Array.isArray(v)) {
    let a = v;
    if (key === "emails") a = a.filter((e) => !e || !e.username || MINE.has(e.username));
    a = a.map((x) => normalise(x, labels, base));
    if (key === "ids") a = a.slice().sort();
    if (key === "emails") a = a.slice().sort((x, y) => String(x.id).localeCompare(String(y.id)));
    return a;
  }
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) {
      /* `senders` names every super admin on the rig's database, which other suites share; canSend is compared */
      if (k === "_log" || k === "keySet" || k === "senders") continue;
      if (k === "transport") { o[k] = Object.keys(v[k] || {}).sort(); continue; }
      if (k === "counts" && base) { o[k] = Object.fromEntries(Object.keys(v[k]).sort().map((s) => [s, v[k][s] - (base.counts[s] || 0)])); continue; }
      if (k === "waiting" && base && typeof v[k] === "number") { o[k] = v[k] - base.waiting; continue; }
      o[k] = normalise(v[k], labels, base, k);
    }
    return o;
  }
  if (typeof v === "string") {
    if (labels.has(v)) return labels.get(v);
    if (/^m-[0-9a-f]{12}$/.test(v)) return "an id nobody named";
    if (/^b-[0-9a-f]{10}$/.test(v)) return "a batch nobody named";
    if (ISO.test(v)) return "T";
  }
  return v;
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) { const d = firstDiff(a[k], b[k], `${p}.${k}`); if (d) return d; }
  }
  return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 150)} · Mock ${String(JSON.stringify(b)).slice(0, 150)}`;
}
const compareRuns = (srv, mock, base) => {
  const ls = labelsOf(srv.end, srv.batches), lm = labelsOf(mock.end, mock.batches);
  const zero = { counts: {}, waiting: 0 };
  return srv.steps.map(([name, r], i) => {
    const a = normalise(r, ls, base), b = normalise(mock.steps[i] ? mock.steps[i][1] : null, lm, zero);
    return [name, firstDiff(a, b), a];
  });
};

if (HTTP) {
  head("5 · The Mock is the server");
  const acornMod = await import("acorn"), walkMod = await import("acorn-walk");
  mockParts.acorn = acornMod; mockParts.walk = walkMod;
  const parts = mockParts(appSrc);
  check("the Mock's helpers and its seven handlers are found in app.js", !!parts && !!parts.twin && /function mockQueueWelcomes/.test(parts.helpers) &&
        ["adminMail", "adminMailLog", "adminMailSettings", "adminMailQueue", "adminMailSend", "adminMailSet", "adminMailTest"].every((a) => parts.handlers.includes(`action === "${a}"`)));
  if (parts) {
    const base = await api("adminMail", { brief: true });
    let srv = null, mock = null, why = "";
    try { srv = await script(serverSide); } catch (e) { why = "the rig: " + (e && e.message || e); }
    try { mock = await script(mockSide(parts)); } catch (e) { why = why || "the Mock: " + (e && e.message || e); }
    check("the same script ran to its end on the rig and in the Mock", !!srv && !!mock && srv.steps.length === mock.steps.length, why);
    if (srv && mock) {
      for (const [name, diff] of compareRuns(srv, mock, base)) check(`same answer: ${name}`, !diff, diff || "");
      /* Agreeing is not enough — both halves could be wrong the same way. The facts the script is built on, read off
         the server's own replies. */
      const st = Object.fromEntries(srv.steps);
      const w = (st["an upload of five, one an Advisor"] || {}).welcomes || {};
      check("…the upload queued four welcomes in one batch and left the Advisor out", w.on === true && w.queued === 4 && (w.ids || []).length === 4 && w.skipped === 1 && /^b-/.test(w.batch), JSON.stringify(w));
      const qa = st["an announcement for A, the suspended D, nobody, A again in capitals, and two blanks"] || {};
      check("…the announcement queued one, naming the missing, the suspended and nobody twice",
            qa.queued === 1 && JSON.stringify(qa.skipped) === JSON.stringify({ missing: 1, inactive: 1, open: 0 }), JSON.stringify(qa));
      const sd = st["Send, pressed on four welcomes and the announcement"] || {};
      check("…Send approved four and passed over the suspended account", sd.approved === 4 && JSON.stringify(sd.skipped) === JSON.stringify({ gone: 0, state: 0, inactive: 1 }), JSON.stringify(sd));
      const one = ((st["A's welcome as it will go"] || {}).email) || {};
      const want = T.mailRender("welcome", T.mailEffective({ welcomeOn: "on", welcomeRoles: ["Director", "Staff", "Volunteer", "none"] }),
        { address: P.A, name: "Ava Fictional" }, {});
      check("…the approved email is the one the review pop-up draws, to the person's own address", one.state === "approved" && one.to === P.A &&
            one.html === want.html && one.body === want.text && one.subject === want.subject && one.replyTo === "admin@badgersupports.org" && one.fromName === "Badger Supports");
      const c2 = ((st["C's welcome, drawn again under them"] || {}).email) || {};
      check("…an email already approved keeps what was approved when the settings change", c2.state === "approved" && c2.replyTo === "admin@badgersupports.org" &&
            c2.fromName === "Badger Supports" && !c2.html.includes("fictional.desk@example.org"), JSON.stringify([c2.state, c2.replyTo, c2.fromName]));
      const t1 = st["a test with somebody else's address in it"] || {};
      check("…the test went to the super admin who pressed, whatever the request said", t1.ok === true && t1.to === SUPER, JSON.stringify(t1));
      const brief = st["the Admin tab's count at the end"] || {};
      const dc = Object.fromEntries(Object.keys(brief.counts || {}).map((k) => [k, brief.counts[k] - (base.counts[k] || 0)]));
      check("…three wait for review, two are approved, and a test is never counted", dc.pending === 3 && dc.approved === 2 && dc.sent === 0 && brief.waiting - base.waiting === 5, JSON.stringify(dc));
      /* THE CALIBRATION: the same script against a Mock with one deliberate slip, which must not pass. */
      const broken = { ...parts, handlers: parts.handlers.replace("{ skipped.inactive++; return; }", "{ skipped.state++; return; }") };
      let caughtSlip = false;
      try {
        const bad = await script(mockSide(broken));
        caughtSlip = broken.handlers !== parts.handlers && compareRuns(srv, bad, base).some(([, d]) => d);
      } catch { caughtSlip = false; }
      check("…and a Mock that counts a suspended account as already sent is caught", caughtSlip);
    }
    /* The Mock's tier: a director is refused by every handler, as the router refuses one. */
    const dm = mockSide(parts);
    const asDirector = ["adminMail", "adminMailLog", "adminMailSettings", "adminMailQueue", "adminMailSend", "adminMailSet", "adminMailTest"]
      .map((a) => dm.M.handle(a, { brief: true }, dm.s, { tier: "director", admin: true }, SUPER));
    check("the Mock refuses a director at every one of the seven, as the server does", asDirector.every((r) => r && r.ok === false && r.error === "This is a super admin job."),
          JSON.stringify(asDirector.map((r) => r && r.error)));
    /* EMAIL-LOG, the Mock's half of section 7's invitation: listed when it went, its words never handed back */
    const im = mockSide(parts);
    im.s.mailOutbox.push({ id: "m-0000000000f1", kind: "inv_invite", username: SUPER, to_addr: P.NOBODY, state: "sent", subject: "A fictional invitation",
                           html: "<p>a fictional link</p>", body: "a fictional link", sent_at: "2026-10-01T00:00:00.000Z", error: "" },
                         { id: "m-0000000000f2", kind: "welcome", username: SUPER, to_addr: SUPER, state: "sent", subject: "A fictional welcome",
                           html: "<p>Hello</p>", body: "Hello", sent_at: null, error: "" });
    const iL = await im.call("adminMailLog", {}), iF = await im.call("adminMailLog", { find: T.mailIdOf("m-0000000000f1") });
    check("the Mock's Email Log lists a sent invitation, puts one with no time last, and never hands back an invitation's words",
          iL.ok === true && iL.total === 2 && JSON.stringify((iL.emails || []).map((e) => e.id)) === JSON.stringify(["m-0000000000f1", "m-0000000000f2"]) &&
          iL.emails[0].name === "" && iL.emails[0].to === P.NOBODY && iL.emails[1].name === SUPER_NAME &&
          iF.ok === true && iF.email.kind === "inv_invite" && iF.email.html === "" && iF.email.body === "", JSON.stringify([iL.emails, iF.email]));
  }
}

/* ---------------------------------------------------------------- 6 · the real function */
if (HTTP) {
  head("6 · The real function");
  await signIn(SUPER, SPW);
  /* What section 5 left open is taken out first, so every count below is this section's own. Like every suite in
     ops/check.mjs, this one is run on a fresh database: the first-account door it signs in through shuts for good
     once a database holds more than two accounts. */
  const listAll = async () => (await api("adminMail", {})).emails || [];
  const open = (await listAll()).filter((e) => ["pending", "approved", "failed"].includes(e.state)).map((e) => e.id);
  if (open.length) await api("adminMailSet", { to: "removed", ids: open });
  const rows = async (un) => (await listAll()).filter((e) => e.username === un);
  const settings = (s) => api("adminMailSettings", { settings: s });
  const upload = (list) => api("adminImportPeople", { apply: true, csv: csvOf(list) });
  const press = (ids) => api("adminMailSend", { ids });
  const claim = (max = 10) => door("claim", { max });

  /* the door */
  const unknown = await api("noSuchActionAtAll");
  const wrong = await door("check", {}, "not-the-key"), none = await door("check", {}, "");
  check("the sender's door, with a wrong key or none, answers as if it did not exist",
        wrong.ok === false && none.ok === false && wrong.error === "Unknown action." && none.error === unknown.error && Object.keys(wrong).sort().join() === "error,ok",
        JSON.stringify([wrong, none, unknown]));
  check("…and an operation it does not have is refused the same way", (await door("dance")).error === "Unknown action.");
  const c0 = await door("check");
  check("with the key, it says which kinds are paused, how many are due and how many are unsettled",
        c0.ok === true && JSON.stringify(c0.paused) === JSON.stringify({ welcome: false, announce: false }) && c0.due === 0 && c0.unsettled === 0, JSON.stringify(c0));

  /* the welcome switch as it ships: on */
  await settings(ALL_DEFAULT);
  const F = who("f"), G = who("g"), H = who("h");
  const upF = await upload([[F, "Fay Fictional", "member", PW, "Staff"]]);
  check("with the welcome switch as it ships, making an account queues its welcome",
        upF.ok === true && upF.welcomes && upF.welcomes.on === true && upF.welcomes.queued === 1 && (await rows(F)).length === 1, JSON.stringify(upF.welcomes));
  await settings({ welcomeOn: "on" });
  const upGH = await upload([[G, "Gia Fictional", "member", PW, "Staff"], [H, "Hal Fictional", "member", PW, "Staff"]]);
  const wb = upGH.welcomes || {};
  const review = (await api("adminMail", { batch: wb.batch })).emails || [];
  check("turned on, an upload queues a welcome each, pending, and the review shows exactly those",
        wb.on === true && wb.queued === 2 && review.length === 2 && review.every((e) => e.state === "pending" && e.kind === "welcome") &&
        JSON.stringify(review.map((e) => e.username).sort()) === JSON.stringify([G, H].sort()) &&
        JSON.stringify(review.map((e) => e.id).sort()) === JSON.stringify((wb.ids || []).slice().sort()), JSON.stringify(wb));
  const again = await upload([[G, "Gia Fictional", "member", "", "Staff"], [H, "Hal Fictional", "member", "", "Staff"]]);
  check("the same upload again makes nobody and queues nothing more", again.welcomes && again.welcomes.queued === 0 && (await rows(G)).length === 1, JSON.stringify(again.welcomes));

  /* nothing leaves without the press */
  const c1 = await door("check"), k0 = await claim();
  check("pending emails are never handed to the sender", c1.due === 0 && k0.ok === true && k0.emails.length === 0, JSON.stringify([c1.due, k0.emails && k0.emails.length]));
  const pr = await press(wb.ids || []);
  check("Send approves them", pr.ok === true && pr.approved === 2, JSON.stringify(pr));
  /* SEND NOW (13 December 2026): the pane's press fires the wake at once. A suite sets no wake
     address, so the press answers with nothing woken — and the approved rows stand either way. */
  const sn = await api("adminMailSendNow", {});
  check("Send Now answers at once, and with no wake address set it wakes nothing",
        sn.ok === true && sn.woke === false, JSON.stringify(sn));
  const c2 = await door("check"), k1 = await claim();
  const kG = (k1.emails || []).find((e) => e.to === G), kH = (k1.emails || []).find((e) => e.to === H);
  const drawnG = T.mailRender("welcome", T.mailEffective({ welcomeOn: "on" }), { address: G, name: "Gia Fictional" }, {});
  /* EMAIL-OPENS: the claim hands the sender the email as approved with ONE picture after it — type internal, this
     send, a fresh code per email — and the email as stored carries none */
  const PIC = /^<img src="https:\/\/home\.badgersupports\.org\/o\/internal\/(s-[0-9a-f]{12})\/([A-Za-z0-9_-]{22,64})\.gif" width="1" height="1" alt="" style="[^"]*">$/;
  /* EMAIL-ID: the email as approved with its Email ID under the card (mailWithId), then the picture */
  const tailOf = (k, drawn) => {
    const w = k ? T.mailWithId(drawn.html, drawn.text, k.id).html : "";
    return w && String(k.html).startsWith(w) ? String(k.html).slice(w.length) : "";
  };
  const mG = PIC.exec(tailOf(kG, drawnG));
  const mH = PIC.exec(tailOf(kH, T.mailRender("welcome", T.mailEffective({ welcomeOn: "on" }), { address: H, name: "Hal Fictional" }, {})));
  check("…each claimed email is the approved one with exactly one picture after it: internal, one send, its own code",
        !!mG && !!mH && mG[1] === mH[1] && mG[2] !== mH[2], JSON.stringify([tailOf(kG, drawnG).slice(0, 160)]));
  const storedG = ((await api("adminMail", { id: kG && kG.id })).email) || {};
  check("…and the email as stored holds no picture and no code", !!storedG.html && !storedG.html.includes("/o/") && !!mG && !storedG.html.includes(mG[2]));
  /* EMAIL-ID: the claimed copy says its Email ID at the foot of both halves; the stored row does not */
  const idG = T.mailIdOf(kG && kG.id);
  check("…each claimed email says its own Email ID under the card and as the last line of its words, and the stored one does not",
        /^CM-[0-9A-F]{12}$/.test(idG) && String(kG.html).includes(`>Email ID: ${idG}</p>`) && String(kG.body).endsWith(`\n\nEmail ID: ${idG}`) &&
        !String(storedG.html).includes("Email ID") && !String(storedG.body || "").includes("Email ID") && T.mailIdOf(kH && kH.id) !== idG,
        JSON.stringify([idG, String(kG && kG.body).slice(-40)]));
  check("approved, they are due, and the sender gets each one as it was approved",
        c2.due === 2 && k1.emails.length === 2 && !!kG && !!kH && kG.subject === T.MAIL_DEFAULTS.welcomeSubject && !!mG &&
        kG.body === T.mailWithId(drawnG.html, drawnG.text, kG.id).body && kG.replyTo === "admin@badgersupports.org" && kG.fromName === "Badger Supports" && !!kG.lease && ISO.test(kG.claimedAt),
        JSON.stringify([c2.due, (k1.emails || []).map((e) => e.to)]));
  check("a claimed email is never handed out twice", (await claim()).emails.length === 0);
  const gRow = (await rows(G))[0] || {};
  check("…and the list shows it on its way, tried once", gRow.state === "sending" && gRow.tries === 1, JSON.stringify([gRow.state, gRow.tries]));

  /* results */
  const r1 = await door("result", { id: kG.id, lease: kG.lease, outcome: "sent" });
  const r2 = await door("result", { id: kG.id, lease: kG.lease, outcome: "sent" });
  const gSent = (await rows(G))[0] || {};
  check("a send is recorded once, with the time Gmail took it", r1.recorded === true && r2.recorded === false && gSent.state === "sent" && ISO.test(gSent.sentAt || ""),
        JSON.stringify([r1, r2, gSent.state]));
  const r3 = await door("result", { id: kH.id, lease: kH.lease, outcome: "failed", error: "Invalid email: fictional" });
  const hFail = (await rows(H))[0] || {};
  check("Gmail's refusal is recorded as failed, with its reason", r3.recorded === true && hFail.state === "failed" && hFail.error === "Invalid email: fictional", JSON.stringify(hFail));
  /* EMAIL-LOG: what went, newest first, never what failed, and never an email's words in the list */
  const log1 = await api("adminMailLog", {});
  const lG = (log1.emails || []).find((e) => e.id === kG.id);
  check("the Email Log lists the email that went, to whom and when, and not the one Gmail refused",
        log1.ok === true && log1.page === T.MAIL_PAGE && log1.total >= 1 && !!lG && lG.state === "sent" && lG.to === G && lG.username === G &&
        lG.name === "Gia Fictional" && lG.kind === "welcome" && lG.subject === T.MAIL_DEFAULTS.welcomeSubject && lG.sentAt === gSent.sentAt &&
        !(log1.emails || []).some((e) => e.id === kH.id || e.state !== "sent"), JSON.stringify([log1.ok, log1.total, lG]));
  check("…holds no email's words, only what it was",
        (log1.emails || []).every((e) => JSON.stringify(Object.keys(e).sort()) === JSON.stringify(["error", "id", "kind", "name", "sentAt", "state", "subject", "to", "username"])),
        JSON.stringify((log1.emails || [])[0]));
  check("…newest first", (log1.emails || []).every((e, i, a) => i === 0 || String(a[i - 1].sentAt || "") >= String(e.sentAt || "")));
  const typedG = (/Email ID: (CM-[0-9A-F]{12})$/.exec(String(kG.body)) || [])[1] || "";
  const fG = await api("adminMailLog", { find: `Email ID: ${typedG}` });
  const fGlow = await api("adminMailLog", { find: typedG.toLowerCase().replace("-", " ") });
  check("…and the Email ID read off the email finds it, with what it said as it was approved",
        !!typedG && fG.ok === true && fG.email.id === kG.id && fG.email.html === storedG.html && fG.email.body === storedG.body && fGlow.ok === true && fGlow.email.id === kG.id,
        JSON.stringify([typedG, fG.ok, fG.error, fGlow.error]));
  const fH = await api("adminMailLog", { find: T.mailIdOf(kH.id) });
  check("…an email that failed is found by its ID too, saying what went wrong", fH.ok === true && fH.email.state === "failed" && fH.email.error === "Invalid email: fictional", JSON.stringify(fH.email && fH.email.state));
  const fNo = await api("adminMailLog", { find: "CM-000000000000" }), fBlank = await api("adminMailLog", { find: "  " });
  check("…and an ID nobody was sent, or none, is refused saying so",
        fNo.ok === false && fNo.error === "Unable to Find. No email has the ID CM-000000000000. Emails are kept for twelve months, tests for thirty days." &&
        fBlank.ok === false && fBlank.error === "Unable to Find. Enter the Email ID from the bottom of the email.", JSON.stringify([fNo.error, fBlank.error]));
  check("…and a failed email is never tried again by itself", (await claim()).emails.length === 0 && (await door("check")).due === 0);
  const retry = await press([kH.id]);
  const k2 = await claim();
  const kH2 = (k2.emails || [])[0] || {};
  check("Try Again approves it, and it is claimed under a new lease", retry.approved === 1 && kH2.id === kH.id && kH2.lease && kH2.lease !== kH.lease, JSON.stringify([retry, kH2.id]));
  check("a report under the old lease changes nothing", (await door("result", { id: kH.id, lease: kH.lease, outcome: "sent" })).recorded === false &&
        ((await rows(H))[0] || {}).state === "sending");
  const r4 = await door("result", { id: kH2.id, lease: kH2.lease, outcome: "uncertain", error: "Service unavailable: fictional" });
  const hUnsure = (await rows(H))[0] || {};
  check("a send Gmail may or may not have made stays on its way, with the reason, until the Sent folder is checked",
        r4.recorded === true && hUnsure.state === "sending" && hUnsure.error === "Service unavailable: fictional" && (await claim()).emails.length === 0,
        JSON.stringify([r4, hUnsure.state, hUnsure.error]));

  /* a problem, and the send that clears it */
  await door("report", { error: "A fictional trouble" });
  const t1 = (await api("adminMail", {})).transport || {};
  check("a problem the sender reports is shown on the Email pane", t1.lastError === "A fictional trouble" && ISO.test(t1.lastErrorAt || "") && ISO.test(t1.lastCheckAt || ""), JSON.stringify(t1));

  /* pause and resume */
  const I = who("i");
  await settings({ welcomeSending: "paused" });
  const upI = await upload([[I, "Ivy Fictional", "member", PW, "Staff"]]);
  await press((upI.welcomes || {}).ids || []);
  const c3 = await door("check"), k3 = await claim();
  check("paused, an approved welcome waits: not due, not handed out", c3.paused.welcome === true && c3.paused.announce === false && c3.due === 0 && k3.emails.length === 0,
        JSON.stringify([c3, k3.emails.length]));
  const tst = await api("adminMailTest", { kind: "welcome" });
  const k4 = await claim();
  const kT = (k4.emails || [])[0] || {};
  check("…while a test still goes, to the super admin who pressed and nobody else",
        tst.ok === true && tst.to === SUPER && k4.emails.length === 1 && kT.to === SUPER && kT.subject === "[Test] " + T.MAIL_DEFAULTS.welcomeSubject, JSON.stringify([tst, kT.to]));
  await door("result", { id: kT.id, lease: kT.lease, outcome: "sent" });
  const t2 = (await api("adminMail", {})).transport || {};
  check("…and once it has gone, the reported problem is history", t2.lastError === "A fictional trouble" && t2.lastErrorAt === t1.lastErrorAt && Date.parse(t2.lastSendAt) >= Date.parse(t2.lastErrorAt), JSON.stringify(t2));
  await settings({ welcomeSending: "running" });
  const k5 = await claim();
  const kI = (k5.emails || [])[0] || {};
  check("resumed, the welcome that waited goes", k5.emails.length === 1 && kI.to === I, JSON.stringify((k5.emails || []).map((e) => e.to)));
  await door("result", { id: kI.id, lease: kI.lease, outcome: "sent" });

  /* a suspended account */
  const J = who("j");
  const upJ = await upload([[J, "Jon Fictional", "member", PW, "Staff"]]);
  await press((upJ.welcomes || {}).ids || []);
  await api("adminSetActive", { username: J, active: false });
  const c4 = await door("check"), k6 = await claim();
  check("an approved email to an account suspended since waits", c4.due === 0 && k6.emails.length === 0, JSON.stringify([c4.due, k6.emails.length]));
  await api("adminSetActive", { username: J, active: true });
  const k7 = await claim();
  const kJ = (k7.emails || [])[0] || {};
  check("…and goes when the account is restored", k7.emails.length === 1 && kJ.to === J);
  await door("result", { id: kJ.id, lease: kJ.lease, outcome: "sent" });

  /* the morning */
  const K = who("k");
  await settings({ welcomeTiming: "morning" });
  const upK = await upload([[K, "Kim Fictional", "member", PW, "Staff"]]);
  await press((upK.welcomes || {}).ids || []);
  const kRow = (await rows(K))[0] || {};
  const when = kRow.sendAfter ? T.mailChicago(Date.parse(kRow.sendAfter)) : null;
  check("timed for the morning, an approved welcome waits for 9:00 on a weekday, Madison time",
        kRow.state === "approved" && !!when && when.h === 9 && when.mi === 0 && when.wd >= 1 && when.wd <= 5 && Date.parse(kRow.sendAfter) > Date.now(),
        JSON.stringify([kRow.state, kRow.sendAfter, when]));
  check("…and is neither due nor handed out before then", (await door("check")).due === 0 && (await claim()).emails.length === 0);
  check("Hold puts it back to pending, to be reviewed again", (await api("adminMailSet", { to: "pending", ids: [kRow.id] })).changed === 1 &&
        ((await rows(K))[0] || {}).state === "pending");
  await settings({ welcomeTiming: null });

  /* the test goes to the presser only */
  const t3 = await api("adminMailTest", { kind: "announce", to: G, username: G, address: G, email: G });
  const t3row = t3.id ? ((await api("adminMail", { id: t3.id })).email || {}) : {};
  check("a test names nobody but the super admin who pressed, whatever the request carried",
        t3.to === SUPER && t3row.to === SUPER && t3row.username === SUPER && t3row.subject === "[Test] " + T.MAIL_DEFAULTS.announceSubject &&
        t3row.html.includes(SUPER) && !t3row.html.includes(G), JSON.stringify([t3.to, t3row.to, t3row.subject]));
  const k8 = await claim();
  check("…and that is where the sender sends it", k8.emails.length === 1 && k8.emails[0].to === SUPER);
  await door("result", { id: k8.emails[0].id, lease: k8.emails[0].lease, outcome: "sent" });

  /* the tiers */
  const DIR = who("dir"), MEM = who("mem");
  await upload([[DIR, "Dir Fictional", "director", PW, "Staff"], [MEM, "Mem Fictional", "member", PW, "Staff"]]);
  const SEVEN = [["adminMail", {}], ["adminMailLog", { find: T.mailIdOf(kG.id) }], ["adminMailSettings", { settings: { welcomeOn: "off" } }],
                 ["adminMailQueue", { usernames: [G] }], ["adminMailSend", { ids: [kG.id] }], ["adminMailSet", { to: "removed", ids: [kG.id] }],
                 ["adminMailTest", { kind: "welcome" }]];
  const asEach = async () => { const out = []; for (const [a, p] of SEVEN) out.push(await api(a, p)); return out; };
  await signIn(DIR, PW);
  const byDir = await asEach();
  check("a director is refused at every one of the seven: a super admin's job", byDir.every((r) => r.ok === false && r.error === "This is a super admin job." && !("emails" in r) && !("email" in r)),
        JSON.stringify(byDir.map((r) => r.error)));
  await signIn(MEM, PW);
  const byMem = await asEach();
  check("a member is refused at every one of the seven", byMem.every((r) => r.ok === false && r.error === "This page is for directors." && !("emails" in r) && !("email" in r)),
        JSON.stringify(byMem.map((r) => r.error)));
  jar = "";
  const byNobody = await asEach();
  check("somebody signed out is refused at every one of the seven", byNobody.every((r) => r.ok !== true && !("emails" in r) && !("email" in r) && !("counts" in r)),
        JSON.stringify(byNobody.map((r) => r.error)));
  await signIn(SUPER, SPW);

  /* two merges */
  const L = who("l"), M = who("m");
  const upLM = await upload([[L, "Lee Fictional", "member", PW, "Staff"], [M, "Max Fictional", "member", PW, "Staff"]]);
  check("two accounts, each with a welcome waiting", (upLM.welcomes || {}).queued === 2);
  const mg = await api("adminMergePeople", { keep: L, absorb: M });
  const lRows = await rows(L);
  check("merged, the absorbed account's welcome moves to the kept one, removed, beside the kept one's own",
        mg.ok === true && (await rows(M)).length === 0 && lRows.length === 2 &&
        lRows.filter((e) => e.state === "pending").length === 1 && lRows.some((e) => e.state === "removed" && e.to === M),
        JSON.stringify([mg.ok, mg.error, lRows.map((e) => [e.state, e.to])]));
  const N = who("n"), O = who("o");
  const upNO = await upload([[N, "Nia Fictional", "member", PW, "Staff"], [O, "Oli Fictional", "member", PW, "Staff"]]);
  const nId = ((await rows(N))[0] || {}).id, oId = ((await rows(O))[0] || {}).id;
  await api("adminMailSet", { to: "removed", ids: [nId] });
  await press([oId]);
  const mg2 = await api("adminMergePeople", { keep: N, absorb: O });
  const oMoved = (await rows(N)).find((e) => e.id === oId) || {};
  check("an approved email to the absorbed address goes back to pending, to be drawn for the kept one",
        (upNO.welcomes || {}).queued === 2 && mg2.ok === true && oMoved.state === "pending" && oMoved.subject === "", JSON.stringify([mg2.ok, mg2.error, oMoved.state]));
  await press([oId]);
  const oAgain = ((await api("adminMail", { id: oId })).email) || {};
  check("…and Send draws it to the address the kept account signs in with", oAgain.state === "approved" && oAgain.to === N && oAgain.html.includes(N) && !oAgain.html.includes(O),
        JSON.stringify([oAgain.state, oAgain.to]));

}

/* ---------------------------------------------------------------- 7 · what a rig cannot wait for */
head("7 · A day nobody reported, a lease that ran out, and retention — in a Postgres of its own");
{
  /* A POSTGRES OF ITS OWN, never the rig's: in memory, whatever the shell carries. The key is this process's own. */
  delete process.env.BSI_LOCAL_DB_PATH;
  process.env.MAIL_TRANSPORT_KEY = "suite-mail-in-process";
  const { sql: dbq } = await imp("netlify/lib/db.mjs");
  const { kvGet } = await imp("netlify/lib/store.mjs");
  const { mailRoutes } = await imp("netlify/actions/mail.mjs");
  const SU = "inproc-super@example.org", P1 = "inproc-one@example.org";
  for (const [u, tier] of [[SU, "super"], [P1, "member"]]) {
    await dbq`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${"Inproc Fictional"}, ${tier}, TRUE, FALSE)`;
  }
  const session = { u: SU, t: "super", a: true };
  const run = (action, body) => mailRoutes[action].run({ body, session });
  const door7 = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: "suite-mail-in-process", op, ...extra } });
  const R = { stalled: "m-00000000000a", lapsed: "m-00000000000b", oldSent: "m-00000000000c", oldTest: "m-00000000000d", keptSent: "m-00000000000e" };
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, lease, lease_until, tries)
            VALUES (${R.stalled}, 'welcome', ${P1}, ${P1}, 'sending', 'A fictional welcome', 'lease-a', NOW() - INTERVAL '25 hours', 1)`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, lease, lease_until, tries)
            VALUES (${R.lapsed}, 'announce', ${P1}, ${P1}, 'sending', 'A fictional announcement', 'lease-b', NOW() - INTERVAL '1 minute', 1)`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, closed_at, sent_at)
            VALUES (${R.oldSent}, 'welcome', ${P1}, ${P1}, 'sent', NOW() - INTERVAL '400 days', NOW() - INTERVAL '400 days')`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_at)
            VALUES (${R.oldTest}, 'test', ${SU}, ${SU}, 'sent', NOW() - INTERVAL '31 days')`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, closed_at, sent_at)
            VALUES (${R.keptSent}, 'announce', ${P1}, ${P1}, 'sent', NOW() - INTERVAL '300 days', NOW() - INTERVAL '300 days')`;
  const row = async (id) => (await dbq`SELECT state, error FROM mail_outbox WHERE id = ${id}`)[0] || null;
  const list = await run("adminMail", {});
  const st = await row(R.stalled);
  check("a claim nobody reported for a day is shown as failed, saying where to look before trying again",
        list.ok === true && st.state === "failed" &&
        st.error === "The sender stopped before saying whether this email went. Check the Sent folder of the account that sends Connect's email before trying again.",
        JSON.stringify(st));
  check("a sent email is deleted twelve months after it closed, a test after thirty days, and nothing sooner",
        !(await row(R.oldSent)) && !(await row(R.oldTest)) && !!(await row(R.keptSent)));
  const un = await door7("unsettled");
  const lapsed = (un.emails || []).find((e) => e.id === R.lapsed);
  const claimedAgo = lapsed ? Date.now() - Date.parse(lapsed.claimedAt) : NaN;
  check("a claim whose lease ran out is listed for the sender to look for, with when it was claimed",
        un.ok === true && (un.emails || []).length === 1 && !!lapsed && lapsed.lease === "lease-b" && lapsed.to === P1 &&
        claimedAgo > 10.5 * 60000 && claimedAgo < 12 * 60000, JSON.stringify(un));
  const notThere = await door7("result", { id: R.lapsed, lease: "lease-b", outcome: "failed", error: "" });
  const lp = await row(R.lapsed);
  check("…and when it is not in the Sent folder, it is failed, saying so", notThere.recorded === true && lp.state === "failed" &&
        lp.error === "The sender could not confirm this email was sent, and it is not in the Sent folder.", JSON.stringify(lp));
  await door7("report", { error: "A fictional trouble" });
  const landed = await door7("result", { id: R.stalled, lease: "lease-a", outcome: "sent" });
  const tr = (await kvGet("mail_transport", null)) || {};
  check("a send that went lands even on a claim already marked failed, and the last problem becomes history",
        landed.recorded === true && (await row(R.stalled)).state === "sent" && tr.lastError === "A fictional trouble" && Date.parse(tr.lastSendAt) >= Date.parse(tr.lastErrorAt), JSON.stringify([landed, tr]));
  check("a wrong key is refused here too, as if the door did not exist",
        (await mailRoutes.mailTransport.run({ body: { key: "nope", op: "check" } })).error === "Unknown action.");
  /* EMAIL-LOG: only what went, newest first and an untimed one last (NULLS LAST, as the Mock sorts), and an
     invitation's words never handed back, though the row still holds them */
  const R7 = { inv: "m-0000000000f1", untimed: "m-0000000000f2" };
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, html, body, closed_at, sent_at)
            VALUES (${R7.inv}, 'inv_invite', ${SU}, 'inproc-invitee@example.org', 'sent', 'A fictional invitation', '<p>a fictional link</p>', 'a fictional link', NOW(), NOW())`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, closed_at)
            VALUES (${R7.untimed}, 'welcome', ${P1}, ${P1}, 'sent', 'A fictional welcome', NOW())`;
  const lg = await run("adminMailLog", {});
  check("the Email Log lists every email that went and nothing else, newest first, one with no time last, an invitation naming only its address",
        lg.ok === true && lg.total === 4 && JSON.stringify((lg.emails || []).map((e) => e.id)) === JSON.stringify([R7.inv, R.stalled, R.keptSent, R7.untimed]) &&
        (lg.emails || [])[0].name === "" && (lg.emails || [])[0].to === "inproc-invitee@example.org" && (lg.emails || [])[1].name === "Inproc Fictional" &&
        (lg.emails || [])[3].sentAt === null, JSON.stringify((lg.emails || []).map((e) => [e.id, e.sentAt])));
  const fi = await run("adminMailLog", { find: T.mailIdOf(R7.inv) }), fk = await run("adminMailLog", { find: "Email ID: CM-00000000000E" });
  check("…an invitation is found by its ID with its words left out, and any other with them",
        fi.ok === true && fi.email.kind === "inv_invite" && fi.email.html === "" && fi.email.body === "" &&
        fk.ok === true && fk.email.id === R.keptSent && fk.email.state === "sent", JSON.stringify([fi.email, fk.error]));
  check("…and nothing typed is refused saying what to enter", (await run("adminMailLog", { find: "" })).error === "Unable to Find. Enter the Email ID from the bottom of the email.");
  /* Q-1309 (13 December 2026) — THE SETTLE'S OWN VERDICT. Sender version 5 reports a Sent-folder search miss as
     "uncertain", never "failed": the search reads only the newest conversations, so a miss is not proof the email
     did not go, and a failed row is offered Try Again — the duplicate this card exists to prevent. Two lapsed
     claims, one of a pane kind and one of a Try Again kind, are reported the way version 5 reports them. */
  const U = { wel: "m-0000000000aa", pol: "m-0000000000ab" };
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, lease, lease_until, tries)
            VALUES (${U.wel}, 'welcome', ${P1}, ${P1}, 'sending', 'A fictional welcome', 'lease-u1', NOW() - INTERVAL '1 minute', 1)`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, lease, lease_until, tries)
            VALUES (${U.pol}, 'pol_alert', ${P1}, ${P1}, 'sending', 'A fictional policy alert', 'lease-u2', NOW() - INTERVAL '1 minute', 1)`;
  const uW = await door7("result", { id: U.wel, lease: "lease-u1", outcome: "uncertain", error: "" });
  const uWel = await row(U.wel);
  check("a settle that cannot find the email in the Sent folder leaves it unconfirmed, not failed, saying so",
        uW.recorded === true && uWel.state === "uncertain" &&
        uWel.error === "The sender could not confirm this email was sent, and it is not in the Sent folder.",
        JSON.stringify([uW, uWel]));
  const uP = await door7("result", { id: U.pol, lease: "lease-u2", outcome: "uncertain", error: "" });
  const un2 = await door7("unsettled");
  check("…and an unconfirmed email is handed back for no second look, and no Try Again is offered for it",
        uP.recorded === true && (await row(U.pol)).state === "uncertain" &&
        !(un2.emails || []).some((e) => e.id === U.wel || e.id === U.pol) &&
        (await run("adminMailRequeue", { id: U.pol })).error === "Unable to Try Again. That email is no longer waiting to be tried again.",
        JSON.stringify([uP, (un2.emails || []).map((e) => e.id)]));
  const briefU = await run("adminMail", { brief: true });
  check("…and the pane counts it as its own state, not as failed",
        briefU.ok === true && briefU.counts.uncertain === 1 && briefU.counts.failed === 1,
        JSON.stringify(briefU.counts));
  const uLate = await door7("result", { id: U.wel, lease: "lease-u1", outcome: "sent" });
  check("…and if word comes that it did go after all, the send still lands on an unconfirmed row",
        uLate.recorded === true && (await row(U.wel)).state === "sent", JSON.stringify([uLate, await row(U.wel)]));
}

/* ---------------------------------------------------------------- 8 · who can sign in, Google on and off */
head("8 · Who can sign in, with Google sign-in on and off — the server in a Postgres of its own, and the Mock");
{
  const { sql: dbq } = await imp("netlify/lib/db.mjs");
  const { kvSet } = await imp("netlify/lib/store.mjs");
  const { mailRoutes } = await imp("netlify/actions/mail.mjs");
  const GA = await imp("netlify/lib/google-auth.mjs");
  const acornMod = await import("acorn"), walkMod = await import("acorn-walk");
  mockParts.acorn = acornMod; mockParts.walk = walkMod;
  const parts = mockParts(appSrc);
  /* Four fictional people, each with one announcement waiting in one batch. The expectations are written by hand from
     QUEUE.md's three lines, never computed by either half. */
  const G = {
    netid: "inproc-netid@wisc.edu",        // no password, an address Google accepts
    alias: "inproc-aliased@example.org",   // no password, an alias Google accepts
    other: "inproc-other@example.org",     // no password, nothing Google accepts
    pw: "inproc-pw@example.org",           // a password, nothing Google accepts
  };
  const ALIAS = "inproc-aliased@badgersupports.org";
  const SU8 = "inproc-g-super@example.org", BATCH = "b-g800000000";
  const want = {
    on: { [G.netid]: true, [G.alias]: true, [G.other]: false, [G.pw]: true },
    off: { [G.netid]: false, [G.alias]: false, [G.other]: false, [G.pw]: true },
  };
  for (const u of [SU8, ...Object.values(G)]) {
    await dbq`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${"Inproc Fictional"}, ${u === SU8 ? "super" : "member"}, TRUE, FALSE)`;
  }
  await dbq`INSERT INTO credentials (username, kind, algo, hash, salt, iterations) VALUES (${G.pw}, 'starter', 'pbkdf2-sha256', 'aa', 'bb', 210000)`;
  await dbq`INSERT INTO person_alias (alias, username) VALUES (${ALIAS}, ${G.alias})`;
  let n = 0;
  for (const u of Object.values(G)) {
    await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, batch)
              VALUES (${"m-0000000008" + (n++).toString(16).padStart(2, "0")}, 'announce', ${u}, ${u}, 'pending', 'A fictional announcement', ${BATCH})`;
  }
  const session = { u: SU8, t: "super", a: true };
  const serverView = async () => {
    const r = await mailRoutes.adminMail.run({ body: { batch: BATCH }, session });
    return Object.fromEntries((r.emails || []).map((e) => [e.username, e.canSignIn]));
  };
  const mockView = (googleOn) => {
    const m = mockSide(parts);
    for (const u of Object.values(G)) m.s.users[u] = { name: "Inproc Fictional", password: u === G.pw ? "fictional" : "", active: true, profile: {}, tier: "member" };
    m.s.aliases = { [ALIAS]: G.alias };
    m.s.google_signin = { enabled: googleOn, version: 1 };
    n = 0;
    for (const u of Object.values(G)) {
      m.s.mailOutbox.push({ id: "m-0000000008" + (n++).toString(16).padStart(2, "0"), kind: "announce", username: u, to_addr: u, state: "pending",
                            subject: "A fictional announcement", batch: BATCH, created_at: "2026-10-30T00:00:00.000Z" });
    }
    const r = m.M.handle("adminMail", { batch: BATCH }, m.s, { tier: "super", admin: true }, SUPER);
    return Object.fromEntries(((r && r.emails) || []).map((e) => [e.username, e.canSignIn]));
  };
  const same = (got, exp) => Object.keys(exp).length === Object.keys(got).length && Object.keys(exp).every((k) => got[k] === exp[k]);
  const CFG = { GOOGLE_SIGNIN_CLIENT_ID: "123456789-fictionalclient.apps.googleusercontent.com",
                GOOGLE_SIGNIN_CLIENT_SECRET: "a-fictional-secret-for-the-suite", GOOGLE_SIGNIN_REDIRECT_URI: "http://127.0.0.1:8888/api/google/callback" };
  const saved = Object.fromEntries(Object.keys(CFG).map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, CFG);
    await kvSet(GA.GOOGLE_SETTING_KEY, { enabled: true, version: 1 });
    const sOn = await serverView();
    check("the server, Google available: no password at wisc.edu or with a badgersupports.org alias can sign in; another domain cannot; a password can",
          (await GA.googleAvailable()) === true && same(sOn, want.on), JSON.stringify(sOn));
    await kvSet(GA.GOOGLE_SETTING_KEY, { enabled: false, version: 2 });
    const sOff = await serverView();
    check("the server, Google switched off: only the account with a password can sign in", (await GA.googleAvailable()) === false && same(sOff, want.off), JSON.stringify(sOff));
    await kvSet(GA.GOOGLE_SETTING_KEY, { enabled: true, version: 3 });
    for (const k of Object.keys(CFG)) delete process.env[k];
    const sBare = await serverView();
    check("the server, Google switched on but not configured: the same as switched off", same(sBare, want.off), JSON.stringify(sBare));
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
  check("the Mock's helpers, handlers and googleEmailOk are found in app.js", !!parts);
  if (parts) {
    const mOn = mockView(true), mOff = mockView(false);
    check("the Mock, its Google setting on: the same four answers as the server", same(mOn, want.on), JSON.stringify(mOn));
    check("the Mock, its Google setting off: the same four answers as the server", same(mOff, want.off), JSON.stringify(mOff));
    /* THE CALIBRATION: a Mock that ignores aliases must be caught by the alias row alone. */
    const blind = { ...parts, helpers: parts.helpers.replace("return Object.keys(s.aliases || {}).some(", "return false && Object.keys(s.aliases || {}).some(") };
    let caught = false;
    const keep = parts.helpers;
    try {
      parts.helpers = blind.helpers;
      const b = mockView(true);
      caught = blind.helpers !== keep && b[G.alias] === false && b[G.netid] === true;
    } catch { caught = false; } finally { parts.helpers = keep; }
    check("…and a Mock that ignores aliases is caught", caught);
  }
}

/* ---------------------------------------------------------------- 9 · how an email says to sign in */
head("9 · How an email says to sign in (MAIL-NETID)");
{
  const OLD = /wiscard|starting password|choose a password/i;
  const effN = T.mailEffective({});
  const drawn = [["welcome", {}], ["welcome", { chosen: true }], ["announce", {}]].map(([k, o]) => [k + (o.chosen ? " (chosen)" : ""), T.mailRender(k, effN, { address: "nobody@example.org", name: "Nobody Fictional" }, o)]);
  for (const [name, d] of drawn) {
    const hit = (d.html + "\n" + d.text).match(OLD);
    check(`${name}, as drawn from the defaults, says nothing of a Wiscard, a starting password or choosing a password`, !hit, hit ? hit[0] : "");
  }
  /* The sign-in box's rows are its label cells; their attribute string occurs nowhere else in an email. */
  const rows = (html) => html.split('<td width="96" valign="top"').length - 1;
  const plainPw = (text) => text.split("\n").some((l) => l.startsWith(T.MAIL_FIXED.passwordLabel + ":"));
  for (const k of T.MAIL_KINDS) {
    const empty = T.mailMergeSettings({}, { [k + "Password"]: "" });
    const e = T.mailRender(k, T.mailEffective(empty.settings || {}), { address: "nobody@example.org", name: "" }, {});
    check(`${k}: with the Password setting empty, the sign-in box draws two rows and the plain text has no Password line`,
          !!empty.settings && rows(e.html) === 2 && !plainPw(e.text) && !e.html.includes(">" + T.MAIL_FIXED.passwordLabel + "<"), `${rows(e.html)} rows`);
    const said = T.mailMergeSettings({}, { [k + "Password"]: "A fictional password line." });
    const s = T.mailRender(k, T.mailEffective(said.settings || {}), { address: "nobody@example.org", name: "" }, {});
    check(`${k}: with a Password setting saved, the box draws three rows and the plain text names it`,
          rows(s.html) === 3 && s.text.includes(T.MAIL_FIXED.passwordLabel + ": A fictional password line."), `${rows(s.html)} rows`);
  }
  const sp = T.MAIL_PICTURES.signin, sd = dims(path.join(emailDir, sp.file));
  check("the sign-in picture is a 1200 × 800 file drawn at 520 × 347, and its alt text names no password box",
        !!sd && sd.w === 1200 && sd.h === 800 && sp.w === 520 && sp.h === 347 && !/password/i.test(sp.alt), JSON.stringify([sp.file, sd, sp.alt]));
  check("no picture's alt text mentions a password box", Object.values(T.MAIL_PICTURES).every((p) => !/password/i.test(p.alt)),
        Object.values(T.MAIL_PICTURES).map((p) => p.alt).join(" | "));
}

/* ---------------------------------------------------------------- 10 · which pictures each email draws */
head("10 · Which pictures each email draws (MAIL-ADMIN-REDESIGN)");
{
  const effP = T.mailEffective({});
  const srcOf = (k) => attrs(T.mailRender(k, effP, { address: "nobody@example.org", name: "" }, {}).html, "src").map((u) => u.split("/").pop());
  const altOf = (k) => attrs(T.mailRender(k, effP, { address: "nobody@example.org", name: "" }, {}).html, "alt");
  const w = srcOf("welcome"), a = srcOf("announce");
  check("a rendered announcement draws bss-connect-banner-still.png first and never the welcome's banner",
        a[0] === "bss-connect-banner-still.png" && !a.includes("bss-welcome-banner-still.png"), a.join(" "));
  check("a rendered welcome draws bss-welcome-banner-still.png first and never the announcement's banner",
        w[0] === "bss-welcome-banner-still.png" && !w.includes("bss-connect-banner-still.png"), w.join(" "));
  check("both draw the sign-in picture's still frame bss-signin-still.png, and no animated GIF is drawn (CON-09)",
        w.includes("bss-signin-still.png") && a.includes("bss-signin-still.png") && !w.concat(a).some((f) => f.endsWith(".gif")), w.concat(a).join(" "));
  const alts = altOf("welcome").concat(altOf("announce"));
  check("no alt text either email draws mentions a password box", alts.length >= 7 && alts.every((t) => !/password/i.test(t)), alts.join(" | "));
  const off = T.mailRender("announce", T.mailEffective({ announcePicBanner: "off" }), { address: "nobody@example.org", name: "" }, {}).html;
  check("the announcement's banner switch hides the Connect banner", !off.includes("bss-connect-banner-still.png"));
}

/* ---------------------------------------------------------------- 11 · the hold (MAIL-FLATTEN) */
head("11 · The sending hold and holding one email — in a Postgres of its own");
{
  delete process.env.BSI_LOCAL_DB_PATH;
  process.env.MAIL_TRANSPORT_KEY = "suite-mail-in-process";
  const { sql: dbq } = await imp("netlify/lib/db.mjs");
  const { mailRoutes } = await imp("netlify/actions/mail.mjs");
  const SU = "hold-super@example.org", P1 = "hold-one@example.org";
  for (const [u, tier] of [[SU, "super"], [P1, "member"]]) {
    await dbq`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${"Hold Fictional"}, ${tier}, TRUE, FALSE)`;
  }
  const session = { u: SU, t: "super", a: true };
  const run = (action, body) => mailRoutes[action].run({ body, session });
  const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: "suite-mail-in-process", op, ...extra } });
  const W = "m-0000000000d1", S = "m-0000000000d2";
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, send_after)
            VALUES (${W}, 'welcome', ${P1}, ${P1}, 'approved', 'A fictional held welcome', NOW() - INTERVAL '1 minute')`;
  await dbq`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, sent_at, closed_at)
            VALUES (${S}, 'welcome', ${P1}, ${P1}, 'sent', 'A fictional sent welcome', NOW(), NOW())`;

  const read0 = await run("adminMailHold", {});
  check("the sending hold reads off, at version 0, before anyone touches it",
        read0.ok === true && read0.hold.on === false && read0.hold.version === 0, JSON.stringify(read0));
  check("…a set that does not say on or off is refused, saying choose",
        (await run("adminMailHold", { on: "yes", expectedVersion: 0 })).error === "Unable to Save. Choose On or Off.");
  check("…and a set from a stale screen is refused, saying reload",
        (await run("adminMailHold", { on: true, expectedVersion: 5 })).error === "Unable to Save. Somebody changed the sending hold since you opened this screen. Reload and make your change again.");
  const on = await run("adminMailHold", { on: true, expectedVersion: 0 });
  const read1 = await run("adminMailHold", {});
  check("turning the hold on saves it, and the read names who and the new version",
        on.ok === true && on.hold.on === true && on.hold.version === 1 &&
        read1.hold.on === true && read1.updatedByName === "Hold Fictional", JSON.stringify([on, read1]));
  const chk = await door("check");
  check("while the hold stands, the sender's check is told nothing is due, and that it is held",
        chk.ok === true && chk.due === 0 && chk.held === true, JSON.stringify(chk));
  const clm = await door("claim", { max: 10 });
  check("…and a claim is handed nothing, of any kind",
        clm.ok === true && (clm.emails || []).length === 0 && clm.held === true, JSON.stringify(clm));
  const off = await run("adminMailHold", { on: false, expectedVersion: 1 });
  check("letting go of the hold takes the version with it", off.ok === true && off.hold.on === false && off.hold.version === 2, JSON.stringify(off));

  check("holding one email asks for Hold or Release in so many words",
        (await run("adminMailHoldSet", { ids: [W], hold: "yes" })).error === "Unable to Save. Choose Hold or Release.");
  check("…and an empty choice is refused as the other mail actions refuse it",
        (await run("adminMailHoldSet", { ids: [], hold: true })).error === "Unable to Continue. Choose at least one email.");
  const hs = await run("adminMailHoldSet", { ids: [W, S], hold: true });
  const wRow = (await dbq`SELECT state, held_at, held_by FROM mail_outbox WHERE id = ${W}`)[0];
  check("one email is held and a sent one is skipped — the held one keeps its state and names its holder",
        hs.ok === true && hs.changed === 1 && hs.skipped === 1 && wRow.state === "approved" && !!wRow.held_at && wRow.held_by === SU,
        JSON.stringify([hs, wRow]));
  const clm2 = await door("claim", { max: 10 });
  check("a held email is handed to no claim, though its time has come",
        clm2.ok === true && !(clm2.emails || []).some((e) => e.id === W), JSON.stringify((clm2.emails || []).map((e) => e.id)));
  const heldList = await run("adminMailActivity", { state: "held" });
  const heldRow = (heldList.emails || []).find((e) => e.id === W);
  check("Activity's Held filter lists it, carrying the hold and the holder's name",
        heldList.ok === true && !!heldRow && heldRow.held === true && heldRow.heldByName === "Hold Fictional" && !!heldRow.heldAt,
        JSON.stringify(heldList).slice(0, 300));
  const rel = await run("adminMailHoldSet", { ids: [W], hold: false });
  const wRow2 = (await dbq`SELECT held_at, held_by FROM mail_outbox WHERE id = ${W}`)[0];
  check("releasing clears the pair and changes nothing else",
        rel.ok === true && rel.changed === 1 && !wRow2.held_at && wRow2.held_by === "", JSON.stringify([rel, wRow2]));
  const clm3 = await door("claim", { max: 10 });
  check("…and the released email is the sender's again",
        clm3.ok === true && (clm3.emails || []).some((e) => e.id === W), JSON.stringify((clm3.emails || []).map((e) => e.id)));
}

console.log(`\n${pass} passed, ${fail} failed`);
