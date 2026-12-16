/* ops/suite_profdev.mjs — PROF DEV INTERESTS (14 November 2026, his ruling from the Decisions
 * Dashboard: "Gap fix — Prof Dev Interests: Add the field").
 *
 * The tags the monthly professional-development newsletter matches events to get a home on the
 * person's record: one registry field, `profDevInterests`, holding the newsletter's own
 * comma-separated codes. What it proves, on the real function over HTTP:
 *   · an admin (a director, not only a super admin) sets the tags through adminSavePerson, and
 *     what is stored is the vocabulary's own spelling and order, however they were typed;
 *   · a member cannot set them — not on themselves, not on anybody else, and not through the
 *     roster import either — and the record is untouched by the attempt;
 *   · the member reads their own tags back in their session, which is what My Account shows;
 *   · a tag that is not on the newsletter's list refuses a save whole, and in an upload is left
 *     out and named, so what is stored is always a set the newsletter can match;
 *   · clearing the set is an ordinary edit, and the field ships in the registry and the
 *     template the fieldRegistry action hands over.
 * Every person here is fictional, and no real roster value is imported: the field's data
 * import is a separate step this suite does not perform.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_profdev.mjs
 * Prints "N passed, M failed" — the stdout is the result.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8899";
if (process.argv.length > 2) { console.log("suite_profdev: REFUSED — it takes no arguments"); process.exit(0); }
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "create fictional accounts and set their Prof Dev Interests");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nProf Dev Interests — ${SITE}\n${"=".repeat(70)}`);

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
const SUPER = "pd-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-profdev-1";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Profdev Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
const MEM = "pd-mem@wisc.edu", DIR = "pd-dir@wisc.edu";
const csv = "Email,Name,Permission,Starting password,Internal title\n" +
  [[MEM, "Mem Fictional", "member", "Programs Coordinator"], [DIR, "Dir Fictional", "director", "Director of Programs"]]
    .map((r) => [r[0], r[1], r[2], PW, r[3]].join(",")).join("\n") + "\n";
check("two fictional people arrive by roster upload", (await api("adminImportPeople", { csv, apply: true })).ok === true);

const tagsOf = async (u) => {
  await signIn(SUPER, SPW);
  const r = await api("adminPerson", { username: u });
  return r && r.ok ? (r.person.profile || {}).profDevInterests : undefined;
};

/* ---- the registry carries the field, and the template ends with its column ---- */
{
  const r = await api("fieldRegistry", {});
  const f = (r.fields || []).find((x) => x.key === "profDevInterests");
  check("the registry carries Prof Dev Interests as a tags field", !!f && f.type === "tags" && f.label === "Prof Dev Interests");
  check("the downloadable template ends with its column", String(r.templateCsv || "").trimEnd().endsWith(",Prof Dev Interests"));
}

/* ---- a member cannot set it, by either door ---- */
await signIn(MEM, PW);
check("a member setting their own tags is refused", (await api("adminSavePerson", { username: MEM, fields: { profDevInterests: "COMM, LEAD" } })).ok === false);
check("a member setting somebody else's tags is refused", (await api("adminSavePerson", { username: DIR, fields: { profDevInterests: "COMM, LEAD" } })).ok === false);
check("a member importing tags is refused", (await api("adminImportPeople", { csv: `Email,Prof Dev Interests\n${MEM},"COMM, LEAD"\n`, apply: true })).ok === false);
check("the refusals stored nothing", (await tagsOf(MEM)) === undefined);

/* ---- an admin sets it, and what lands is the vocabulary's own spelling ---- */
await signIn(DIR, PW);
const set = await api("adminSavePerson", { username: MEM, fields: { profDevInterests: "comm lead, psych-grad-apply" } });
check("a director sets the tags", set.ok === true, JSON.stringify(set));
check("the save names the field among its changes", (set.changed || []).includes("Prof Dev Interests"), JSON.stringify(set.changed));
check("what is stored is canonical — the vocabulary's spelling and order",
  (await tagsOf(MEM)) === "COMM, PSYCH-GRAD-APPLY, LEAD", await tagsOf(MEM));

/* ---- the member reads their own back ---- */
{
  const o = await signIn(MEM, PW);
  const own = o && o.user && o.user.profile ? o.user.profile.profDevInterests : undefined;
  check("the member's own session carries their tags, which is what My Account shows", own === "COMM, PSYCH-GRAD-APPLY, LEAD", JSON.stringify(own));
}

/* ---- a tag that is not on the list refuses the save, whole ---- */
await signIn(DIR, PW);
const bad = await api("adminSavePerson", { username: MEM, fields: { profDevInterests: "COMM, BANANA" } });
check("an unknown tag refuses the save", bad.ok === false, JSON.stringify(bad));
check("the refusal names the field's list", /Prof Dev Interest/.test(String(bad.error || "")), String(bad.error || ""));
check("the refused save changed nothing", (await tagsOf(MEM)) === "COMM, PSYCH-GRAD-APPLY, LEAD");

/* ---- clearing is an ordinary edit ---- */
await signIn(DIR, PW);
check("a director clears the set", (await api("adminSavePerson", { username: MEM, fields: { profDevInterests: "" } })).ok === true);
check("a cleared set leaves no key on the record", (await tagsOf(MEM)) === undefined);

/* ---- an upload carrying the column lands in the field; an unknown code is left out and named ---- */
await signIn(SUPER, SPW);
const NEW1 = "pd-new1@wisc.edu", NEW2 = "pd-new2@wisc.edu";
const up = "Email,Name,Permission,Starting password,Prof Dev Interests\n" +
  `${NEW1},"New One Fictional",member,${PW},"PSYCH, LEAD"\n` +
  `${NEW2},"New Two Fictional",member,${PW},"PSYCH, NOPE"\n`;
const dry = await api("adminImportPeople", { csv: up, apply: false });
check("the upload's dry run names the unknown tag", JSON.stringify(dry).includes("not a Prof Dev Interest"), JSON.stringify(dry).slice(0, 400));
check("the upload applies", (await api("adminImportPeople", { csv: up, apply: true })).ok === true);
check("the known set landed, canonical", (await tagsOf(NEW1)) === "PSYCH, LEAD", await tagsOf(NEW1));
check("the unknown set was left out, not stored", (await tagsOf(NEW2)) === undefined);

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
