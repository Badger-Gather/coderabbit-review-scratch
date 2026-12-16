/* suite_files.mjs — THE FILES REGISTRY, 24 November 2026.
 *
 * Stage 1 of the Files section inside the Links page (CONNECT-DRIVE-NAV-BUILD-PLAN-
 * 2026-11-24.md). An entry is a link and nothing more, and the one rule with teeth is
 * that a restricted entry's EXISTENCE is restricted: the server filters the registry per
 * reader before replying, so a title a member may not see never reaches their browser.
 *
 * WHAT THIS SUITE PROVES, in three legs:
 *
 *   A · THE DERIVATION — the server's copy (netlify/lib/builtin-files.mjs) is exactly
 *       what the derivation makes of repo/modules/file-registry.json today, every
 *       shipped entry derives to a Drive address, and the derivation REFUSES the named
 *       exclusion both ways it could arrive: by the Neo Order Board's Drive id, and by
 *       its name on some other id. Presence in the drive is not belonging. It also
 *       refuses a form-response folder: Nicholas's ruling of 24 November 2026 is that
 *       the folder a form's uploads land in is never a Files entry.
 *
 *   B · THE CLASS RULE, in this process — visibleFileEntries() from the action file,
 *       against synthetic entries, because the shipped Stage 1 set is all Everyone and a
 *       rule tested only against data that never exercises it is not tested: a member
 *       sees their own directorate's entries and no other directorate's, a member with
 *       no assigned area sees no directorate entry at all, leadership entries go only to
 *       a reader who directs, and a retired entry goes to nobody.
 *
 *   C · OVER HTTP — the real router: signed out is refused, the bootstrap director reads
 *       the whole shipped set with directs set, and a member's reply carries the area a
 *       super admin ASSIGNED them (profile.area, through adminSetPersonArea) — the
 *       assigned field, never the roster's Directorate text, which is the S2 rule this
 *       feature inherits.
 *
 *   SITE=http://127.0.0.1:8888 node ops/suite_files.mjs
 * Prints "N passed, M failed" and exits non-zero only on a failure — the stdout is the result.
 */

/* BEFORE the import, not after: db.mjs reads this at module load to decide which database it
   is, and getting it wrong here would point a test at production. */
process.env.BSI_LOCAL_DB = "1";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, then import two fictional members and set their areas");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { deriveFiles, serializeFiles, FILE_REFUSED_IDS } = await import("../netlify/lib/derive-builtin-files.mjs");
const { visibleFileEntries } = await import("../netlify/actions/files.mjs");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
  const out = await res.json();
  /* The post-sign-in sequence, walked the way a member walks it — the router refuses every
     action outside PRE_ACCEPTANCE_OK until this account has agreed to the current notice.
     Only if outstanding: agreeing is a write and would put a row in the edit log. Same three
     lines every suite here carries. */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}
const signIn = async (u, p) => { jar = ""; return api("login", { username: u, password: p }); };

console.log(`\nTHE FILES REGISTRY — classes on the server, the derivation fresh, the exclusion refused — ${SITE}\n${"=".repeat(70)}`);

/* ============================ LEG A · THE DERIVATION ==================================== */
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/file-registry.json"), "utf8"));
const vocabulary = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/search-vocabulary.json"), "utf8"));
const SHIPPED = deriveFiles(registry, vocabulary);
check("the shipped registry derives", SHIPPED.length > 0, `${SHIPPED.length} entries`);
check("every derived entry points at Drive",
      SHIPPED.every((e) => /^https:\/\/drive\.google\.com\//.test(e.url)));
check("no derived entry is a refused item",
      SHIPPED.every((e) => !FILE_REFUSED_IDS.some((id) => e.url.includes(id))));
check("every derived entry carries search terms", SHIPPED.every((e) => e.terms && e.terms.length > 0));
{
  const want = serializeFiles(SHIPPED);
  const have = fs.readFileSync(path.join(ROOT, "netlify/lib/builtin-files.mjs"), "utf8");
  check("netlify/lib/builtin-files.mjs matches repo/modules/file-registry.json", want === have,
        "regenerate with: node netlify/lib/derive-builtin-files.mjs");
}
const clone = (v) => JSON.parse(JSON.stringify(v));
{
  const doctored = clone(registry);
  doctored.entries.push({ id: "files-neo-by-id", title: "A Board", driveId: FILE_REFUSED_IDS[0],
    kind: "file", purpose: "", directorate: "business", purposes: [], visibility: "everyone",
    source: "admin", pinned: null, archive: false, keywords: [], rank: 99 });
  let threw = false;
  try { deriveFiles(doctored, vocabulary); } catch (e) { threw = /exclusion/.test(e.message); }
  check("the derivation refuses the Neo Order Board by its Drive id", threw);
}
{
  const doctored = clone(registry);
  doctored.entries.push({ id: "files-neo-by-name", title: "Neo Order Board", driveId: "1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    kind: "file", purpose: "", directorate: "business", purposes: [], visibility: "everyone",
    source: "admin", pinned: null, archive: false, keywords: [], rank: 99 });
  let threw = false;
  try { deriveFiles(doctored, vocabulary); } catch (e) { threw = /not a Badger Supports item/.test(e.message); }
  check("the derivation refuses the Neo Order Board by its name", threw);
}
check("no shipped entry is a form-response folder",
      SHIPPED.every((e) => e.source !== "form-responses"));
{
  const doctored = clone(registry);
  doctored.entries.push({ id: "files-form-by-source", title: "A Form (File responses)", driveId: "1BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    kind: "folder", purpose: "", directorate: "everyone", purposes: [], visibility: "everyone",
    source: "form-responses", pinned: null, archive: false, keywords: [], rank: 99 });
  let threw = false;
  try { deriveFiles(doctored, vocabulary); } catch (e) { threw = /never gets an entry/.test(e.message); }
  check("the derivation refuses a form-response folder", threw);
}

/* ============================ LEG B · THE CLASS RULE ==================================== */
const SYNTH = [
  { id: "open", visibility: "everyone", directorate: "everyone" },
  { id: "biz", visibility: "directorate", directorate: "business" },
  { id: "ws", visibility: "directorate", directorate: "wellness" },
  { id: "lead", visibility: "leadership", directorate: "executive" },
  { id: "gone", visibility: "everyone", directorate: "everyone", retired: true },
];
const ids = (list) => list.map((e) => e.id).sort().join(",");
check("a member with no assigned area sees only the open entries",
      ids(visibleFileEntries(SYNTH, "", false)) === "open");
check("a business member sees business's directorate entries and no other directorate's",
      ids(visibleFileEntries(SYNTH, "business", false)) === "biz,open");
check("a wellness member sees wellness's directorate entries and no other directorate's",
      ids(visibleFileEntries(SYNTH, "wellness", false)) === "open,ws");
check("a reader who directs sees every class, and a retired entry goes to nobody",
      ids(visibleFileEntries(SYNTH, "", true)) === "biz,lead,open,ws");

/* ============================ LEG C · OVER HTTP ========================================= */
jar = "";
const anon = await api("filesList");
check("signed out, filesList is refused", anon.ok === false, JSON.stringify(anon).slice(0, 120));

const SUPER = "files-super@wisc.edu", PW = fx.DEMO_PASSWORD;
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: PW,
                         name: "Files Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, PW)).ok === true);
/* CF-5, 30 November 2026 — the bootstrapped account carries must_change from its
   starting password, and the router gate holds every non-remedy action until it
   chooses its own. It completes the remedy at its first sign-in (the b9951c69
   pattern); changePassword is on the gate's allowlist. */
await api("changePassword", { current: PW, next: PW + "-chosen-1" });
const all = await api("filesList");
check("a directing reader is told they direct", all.ok === true && all.directs === true);
check("a directing reader gets the whole shipped set",
      all.ok === true && all.entries.length === SHIPPED.length,
      `reply ${all.entries && all.entries.length} · shipped ${SHIPPED.length}`);
check("no entry in the reply is a refused item",
      all.ok === true && all.entries.every((e) => !FILE_REFUSED_IDS.some((id) => e.url.includes(id))));

const MEMBERS = [["files-biz@wisc.edu", "Biz Fictional"], ["files-ws@wisc.edu", "Ws Fictional"]];
const MPW = "local-files-1";
const csv = "Email,Name,Permission,Starting password\n" +
  MEMBERS.map(([e, n]) => `${e},${n},member,${MPW}`).join("\n") + "\n";
check("two fictional members arrive by roster upload",
      (await api("adminImportPeople", { csv, apply: true })).ok === true);
check("a super admin assigns the business area",
      (await api("adminSetPersonArea", { username: MEMBERS[0][0], area: "business" })).ok === true);
check("a super admin assigns the wellness area",
      (await api("adminSetPersonArea", { username: MEMBERS[1][0], area: "wellness" })).ok === true);

check("the business member signs in", (await signIn(MEMBERS[0][0], MPW)).ok === true);
/* CF-5: a roster-uploaded member carries must_change from the starting password;
   the remedy completes at the first sign-in, as above. */
await api("changePassword", { current: MPW, next: MPW + "-chosen-1" });
const bizView = await api("filesList");
check("the business member's reply carries their assigned area",
      bizView.ok === true && bizView.area === "business" && bizView.directs === false,
      JSON.stringify(bizView).slice(0, 160));
check("the business member gets the whole shipped set — Stage 1's set is all Everyone",
      bizView.ok === true && bizView.entries.length === SHIPPED.length);

check("the wellness member signs in", (await signIn(MEMBERS[1][0], MPW)).ok === true);
/* CF-5: the remedy, as above. */
await api("changePassword", { current: MPW, next: MPW + "-chosen-1" });
const wsView = await api("filesList");
check("the wellness member's reply carries their assigned area",
      wsView.ok === true && wsView.area === "wellness" && wsView.directs === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
