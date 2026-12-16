/* ops/suite_spill_md_limit.mjs — THE MANAGING DIRECTOR LIMIT AND THE SPILL ADMIN DESIGNEE
 * (the owner's ruling of 2 December 2026).
 *
 * Connect holds two settings in the org configuration: how many people may hold the Managing
 * Director title (1, or 2 when a super admin sets it), and which one of them is the SPILL Admin
 * designee — the only one whose title produces a (pending) SPILL Admin grant on SPILL's side
 * (the crossing itself is proved in ops/suite_spill_title.mjs; the confirmation is SPILL's).
 * What is proved, every person fictional, through the function's own entry point:
 *   1 · the org chart hands an admin the limit (1) and the designee (nobody)
 *   2 · at limit 1, a second person given the title through the one-person editor is refused
 *       whole, and the first holder is untouched; a holder's own save is never refused
 *   3 · the save door refuses a designee who does not hold the title, and a limit that is not
 *       1 or 2
 *   4 · at limit 2 the same save succeeds; lowering the limit back below the holder count is
 *       refused by name
 *   5 · naming the designee resurfaces her in the SPILL account feed (her updated_at moves;
 *       nobody else's does)
 *   6 · moving the title away from the designee clears the designation in the same save
 *   7 · the roster import enforces the same limit: a row past it has its Title cell left out
 *       and named, and the rest of the row stands
 *   8 · SPILL's appointment door (spillAppointmentUpdate) enforces the same limit: an
 *       appointment that would give the title to somebody new past it is refused whole
 *   9 · an import that moves the title away from the designee clears the designation with the
 *       same apply, as the editor does in the same save
 *  10 · an appointment that moves the title away from the designee clears it too
 *
 *   node ops/suite_spill_md_limit.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process, in-memory Postgres
 * (BSI_LOCAL_DB), no network.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_spill_md_limit: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_spill_md_limit"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe Managing Director limit and the SPILL Admin designee — in-process, no network\n${"=".repeat(70)}`);

const SPILL_ID = "suite-mdlimit", SPILL_SECRET = "suite-mdlimit-key-not-a-secret-anywhere-0001";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet } = await imp("netlify/lib/store.mjs");
const { orgConfigOf } = await imp("netlify/lib/org.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

async function raw(action, body, cookie = "", extraHeaders = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...extraHeaders }, body: JSON.stringify({ action, ...body }) }), {});
  return res.json();
}
function sign(action, body) {
  const text = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SPILL_SECRET).update(signatureBase(ts, n, "POST", "/api", text)).digest("base64url");
  return { "x-spill-key-id": SPILL_ID, "x-spill-timestamp": ts, "x-spill-nonce": n, "x-spill-signature": sig };
}
const spill = (action, body = {}) => raw(action, body, "", sign(action, body));
async function sess(u, tier) {
  const cookie = `bsi_sess=${await createSession(u, tier)}`;
  await raw("acceptNotice", {}, cookie);
  return cookie;
}

/* ---------------------------------------------------------------- people */
const SUPER = "mdlimit-super@example.org", A = "mdlimit-a@example.org", B = "mdlimit-b@example.org",
      C = "mdlimit-c@example.org", D = "mdlimit-d@example.org";
for (const [u, n, tier] of [
  [SUPER, "Sue Fictional", "super"],
  [A, "Ann Fictional", "member"],
  [B, "Bob Fictional", "member"],
  [C, "Cat Fictional", "member"],
]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, ${tier}, TRUE, FALSE, '{}'::jsonb)`;
}
const sup = await sess(SUPER, "super");
const titleOf = async (u) => {
  const p = (await sql`SELECT profile FROM people WHERE username = ${u}`)[0].profile || {};
  return p.internalTitle || "";
};
const saveTitle = (u, t) => raw("adminSavePerson", { username: u, fields: { internalTitle: t } }, sup);
const orgSave = (base, config) => raw("adminOrgSave", { base, config }, sup);

/* ---------------------------------------------------------------- 1 · the settings reach an admin */
head("1 · The org chart hands an admin the limit and the designee");
const ch0 = await raw("orgChart", {}, sup);
check("the limit reads 1 by default", ch0.mdLimit === 1, JSON.stringify(ch0.mdLimit));
check("the designee reads as nobody", ch0.spillAdminDesignee === "", JSON.stringify(ch0.spillAdminDesignee));
const v0 = ch0.v;

/* ---------------------------------------------------------------- 2 · limit 1 at the editor */
head("2 · At limit 1, a second Managing Director is refused at the one-person editor");
check("the first title save succeeds", (await saveTitle(A, "Managing Director")).ok === true);
check("the holder's own save is never refused", (await saveTitle(A, "Managing Director")).ok === true);
const refusedB = await saveTitle(B, "Managing Director");
check("the second title save is refused", refusedB.ok === false, JSON.stringify(refusedB).slice(0, 160));
check("…naming the limit", /Managing Director limit is 1/.test(refusedB.error || ""), refusedB.error || "");
check("the first holder is untouched", (await titleOf(A)) === "Managing Director");
check("the refused person holds no title", (await titleOf(B)) === "");

/* ---------------------------------------------------------------- 3 · the save door's own refusals */
head("3 · The org save refuses a designee without the title, and a limit that is not 1 or 2");
const badDesignee = await orgSave(v0, { spillAdminDesignee: C });
check("a designee who does not hold the title is refused", badDesignee.ok === false &&
  /does not hold the Managing Director title/.test(badDesignee.error || ""), JSON.stringify(badDesignee).slice(0, 200));
const badLimit = await orgSave(v0, { mdLimit: 3 });
check("a limit of 3 is refused", badLimit.ok === false && /limit is 1 or 2/.test(badLimit.error || ""), JSON.stringify(badLimit).slice(0, 200));
check("neither refusal wrote anything", orgConfigOf(await kvGet("org_config", {})).v === v0);

/* ---------------------------------------------------------------- 4 · limit 2, and no way back below the holders */
head("4 · At limit 2 the second save succeeds; lowering below the holders is refused");
const raised = await orgSave(v0, { mdLimit: 2 });
check("raising the limit to 2 succeeds", raised.ok === true, JSON.stringify(raised).slice(0, 160));
check("the second title save now succeeds", (await saveTitle(B, "Managing Director")).ok === true);
check("both hold the title", (await titleOf(A)) === "Managing Director" && (await titleOf(B)) === "Managing Director");
const lowered = await orgSave(v0 + 1, { mdLimit: 1 });
check("lowering the limit below the holder count is refused", lowered.ok === false &&
  /2 people hold the Managing Director title now/.test(lowered.error || ""), JSON.stringify(lowered).slice(0, 200));

/* ---------------------------------------------------------------- 5 · the designation resurfaces one person */
head("5 · Naming the designee resurfaces her in the SPILL feed, and nobody else");
const before = Object.fromEntries((await sql`SELECT username, updated_at FROM people WHERE username IN (${A}, ${B})`)
  .map((r) => [r.username, new Date(r.updated_at).getTime()]));
const named = await orgSave(v0 + 1, { spillAdminDesignee: A });
check("naming a holder as designee succeeds", named.ok === true, JSON.stringify(named).slice(0, 160));
const after = Object.fromEntries((await sql`SELECT username, updated_at FROM people WHERE username IN (${A}, ${B})`)
  .map((r) => [r.username, new Date(r.updated_at).getTime()]));
check("her updated_at moved, so the feed carries the designation", after[A] > before[A], `${before[A]} → ${after[A]}`);
check("nobody else's moved", after[B] === before[B], `${before[B]} → ${after[B]}`);
check("the stored designation is hers", orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee === A);

/* ---------------------------------------------------------------- 6 · the title goes, the designation goes with it */
head("6 · Moving the title away from the designee clears the designation in the same save");
check("the title save succeeds", (await saveTitle(A, "Executive Director")).ok === true);
check("the designation is cleared", orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee === "",
  JSON.stringify(orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee));

/* ---------------------------------------------------------------- 7 · the import enforces the same limit */
head("7 · The roster import leaves a Title cell out past the limit, and names it");
const csv = "Email,Name,Permission,Starting password,Internal title\n" +
  `${C},Cat Fictional,member,mdlimit-start-1,Managing Director\n` +
  `${D},Dan Fictional,member,mdlimit-start-1,Managing Director\n`;
const imp1 = await raw("adminImportPeople", { csv, apply: true }, sup);
check("the import itself succeeds", imp1.ok === true, JSON.stringify(imp1).slice(0, 240));
check("the first row's title stands — one place was left", (await titleOf(C)) === "Managing Director", await titleOf(C));
check("the second row's title was left out", (await titleOf(D)) === "", await titleOf(D));
check("…and the row names the limit", /Managing Director limit is 2/.test(JSON.stringify(imp1)), JSON.stringify(imp1).slice(0, 300));

/* ---------------------------------------------------------------- 8 · the appointment door enforces the limit */
head("8 · SPILL's appointment door refuses a title past the limit");
const E = "mdlimit-e@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
          VALUES (${E}, 'Eve Fictional', 'member', TRUE, FALSE, ${JSON.stringify({ spillRole: "Student Supporter" })}::jsonb)`;
const subOf = async (u) => (await sql`SELECT subject FROM people WHERE username = ${u}`)[0].subject;
const apptRefused = await spill("spillAppointmentUpdate", { updates: [{ sub: await subOf(E), title: "Managing Director" }] });
check("an appointment giving a third person the title is refused", apptRefused.ok === true &&
  apptRefused.results?.[0]?.outcome === "refused" && apptRefused.results?.[0]?.reason === "md-limit",
  JSON.stringify(apptRefused).slice(0, 240));
check("E holds no title after the refusal", (await titleOf(E)) === "");

/* ---------------------------------------------------------------- 9 · the import clears a dangling designation */
head("9 · An import that moves the title away from the designee clears the designation");
check("naming B as designee succeeds", (await orgSave(v0 + 2, { spillAdminDesignee: B })).ok === true);
const csv9 = "Email,Name,Permission,Starting password,Internal title\n" +
  `${B},Bob Fictional,member,mdlimit-start-1,Executive Director\n`;
const imp9 = await raw("adminImportPeople", { csv: csv9, apply: true }, sup);
check("the import itself succeeds", imp9.ok === true, JSON.stringify(imp9).slice(0, 240));
check("B's title moved", (await titleOf(B)) === "Executive Director", await titleOf(B));
check("the designation was cleared with the apply", orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee === "",
  JSON.stringify(orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee));

/* ---------------------------------------------------------------- 10 · the appointment door clears it too */
head("10 · An appointment that moves the title away from the designee clears the designation");
check("naming C as designee succeeds", (await orgSave(v0 + 3, { spillAdminDesignee: C })).ok === true);
const apptApplied = await spill("spillAppointmentUpdate", { updates: [{ sub: await subOf(C), title: "Associate Director" }] });
check("the appointment applies", apptApplied.ok === true && apptApplied.results?.[0]?.outcome === "applied",
  JSON.stringify(apptApplied).slice(0, 240));
check("C's title moved", (await titleOf(C)) === "Associate Director", await titleOf(C));
check("the designation was cleared with the appointment", orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee === "",
  JSON.stringify(orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee));

console.log(`\n${pass} passed, ${fail} failed`);
