/* ops/suite_spill_title.mjs — THE TITLE THAT CROSSES TO BADGER SPILL (contract §4, 21 November 2026).
 *
 * The owner's ruling of 21 November 2026: "Managing Director should grant SPILL Admin" — narrowed
 * on 2 December 2026: only the ONE Managing Director Connect designates as the SPILL Admin
 * designee produces the grant, and it takes effect only once a current SPILL Admin confirms it
 * inside SPILL (SPILL's half is proved there). SPILL reads the standing off what Connect sends
 * it, so Connect carries a person's current title (profile.internalTitle, spelled as the ladder
 * spells it) and the designation (spillAdminDesignee, on every record) in the account feed, the
 * account status answer and the SSO assertion — the three records projectPerson shapes. What is
 * proved, every person fictional, through the function's own entry point with the SPILL signature:
 *   1 · the feed — the designated Managing Director holding no SPILL label and never exported
 *       appears, carrying title "Managing Director", spillAdminDesignee true, no roles, and
 *       removedFromSpill false (the designation is standing there; reporting her as removed
 *       would end it on arrival), and she is marked exported, so a later loss of the title or
 *       the designation is reported the way a loss of role is
 *   2 · the feed — a labelled person with no title is unchanged: she appears with her roles, no
 *       title key at all (absent, never an empty string — a record without the field leaves the
 *       title SPILL last saw in place) and spillAdminDesignee false
 *   3 · the feed — a labelled Managing Director who is NOT the designee carries the label and
 *       the title together, and spillAdminDesignee false
 *   4 · the feed — a different title alone ("Director") does not put a person in the feed, and
 *       neither does nothing at all, and neither does the Managing Director title on a person
 *       who is not the designee
 *   5 · the status answer carries the title and the designation the same way, and omits the
 *       title the same way; the non-designee Managing Director is reported removed
 *   6 · the assertion carries the title and the designation inside the signed bytes; without a
 *       title there is no title key
 *   7 · the title goes — changed to another title, the next feed reports the new title,
 *       spillAdminDesignee false and removedFromSpill true: the loss reaches SPILL
 *   8 · sign-in — the title restored, the unlabelled designated Managing Director's own exchange
 *       succeeds end to end: the authorize gate lets the designation through, and the assertion
 *       she is handed carries the title, the designation and no roles (she signs in to see the
 *       grant wait for confirmation on SPILL's side)
 *   9 · sign-in — the gate still refuses everyone else: no label and no title, no label with a
 *       different title ("Director"), and no label with the Managing Director title but no
 *       designation — all answer noSpillRole exactly as before
 *  10 · the designation moves — the old designee's next record carries spillAdminDesignee false
 *       and removedFromSpill true, and the new designee's carries true: the move reaches SPILL
 *
 *   node ops/suite_spill_title.mjs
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
if (process.argv.length > 2) { console.log("suite_spill_title: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_spill_title"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe title that crosses to Badger SPILL — in-process, no network\n${"=".repeat(70)}`);

const SPILL_ID = "suite-title", SPILL_SECRET = "suite-title-key-not-a-secret-anywhere-000001";
const SSO_SECRET = "suite-title-sso-not-a-secret-anywhere-00000001";
const REDIRECT = "https://spill.example.org/api/auth/callback";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
process.env.SPILL_SSO_SECRET = SSO_SECRET;
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: [REDIRECT] } });

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
/* The account feed is off in the shipped code (netlify/lib/sync-off.mjs, his ruling
 * of 10 December 2026); this suite proves the feed's working path, so the switch is
 * lifted for it here. The off state is proved in ops/suite_quiet.mjs §11. */
const { useSyncOff } = await imp("netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

async function raw(action, body, headers = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  return res.json();
}
function sign(action, body, { id = SPILL_ID, secret = SPILL_SECRET, prefix = "x-spill-", nonce } = {}) {
  const text = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = nonce || crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", text)).digest("base64url");
  return { [prefix + "key-id"]: id, [prefix + "timestamp"]: ts, [prefix + "nonce"]: n, [prefix + "signature"]: sig };
}
const spill = (action, body = {}, o = {}) => raw(action, body, sign(action, body, o));

/* ---------------------------------------------------------------- people */
const MD = "title-md@example.org", LAB = "title-labelled@example.org", BOTH = "title-both@example.org",
      DIR = "title-director@example.org", PLAIN = "title-plain@example.org", MD2 = "title-md2@example.org";
for (const [u, n, profile] of [
  [MD, "Josie Fictional", { internalTitle: "Managing Director" }],
  [LAB, "Lena Fictional", { spillRole: "Student Supporter" }],
  [BOTH, "Bea Fictional", { spillRole: "Student Supporter", internalTitle: "Managing Director" }],
  [DIR, "Dee Fictional", { internalTitle: "Director" }],
  [PLAIN, "Pam Fictional", {}],
  [MD2, "Mara Fictional", { internalTitle: "Managing Director" }],
]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, 'member', TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;
}
/* Josie is the one SPILL Admin designee (the org configuration's own setting; the save door that
   validates and resurfaces it is proved in ops/suite_spill_md_limit.mjs). Mara holds the same
   title and is not designated. */
await kvSet("org_config", { spillAdminDesignee: MD });
const subOf = async (u) => (await sql`SELECT subject FROM people WHERE username = ${u}`)[0].subject;
const mdSub = await subOf(MD), labSub = await subOf(LAB), bothSub = await subOf(BOTH),
      dirSub = await subOf(DIR), plainSub = await subOf(PLAIN), md2Sub = await subOf(MD2);
const feed = async () => {
  const r = await spill("spillAccountFeed", { limit: 500 });
  return new Map((r.people || []).map((p) => [p.sub, p]));
};

/* ---------------------------------------------------------------- 1 · the feed: the designation is enough */
head("1 · The feed — the designated Managing Director with no SPILL label appears, by designation");
const f1 = await feed();
const md = f1.get(mdSub);
check("she is in the feed", !!md, [...f1.keys()].join(","));
check("her record carries the title, spelled as Connect spells it", !!md && md.title === "Managing Director", JSON.stringify(md));
check("her record carries the designation", !!md && md.spillAdminDesignee === true, JSON.stringify(md && md.spillAdminDesignee));
check("she carries no SPILL roles", !!md && Array.isArray(md.spillRoles) && md.spillRoles.length === 0, JSON.stringify(md && md.spillRoles));
check("she is not reported removed — the designation is standing on SPILL's side", !!md && md.removedFromSpill === false, JSON.stringify(md && md.removedFromSpill));
check("she is active", !!md && md.active === true);
const exportedAt = (await sql`SELECT spill_exported_at FROM people WHERE username = ${MD}`)[0].spill_exported_at;
check("she is marked exported, so a later loss of the title or the designation is reported", !!exportedAt);

/* ---------------------------------------------------------------- 2 · a label and no title: unchanged */
head("2 · The feed — a labelled person with no title is unchanged");
const lab = f1.get(labSub);
check("she is in the feed", !!lab);
check("her roles cross as before", !!lab && JSON.stringify(lab.spillRoles) === JSON.stringify(["SPILL Student Supporter"]), JSON.stringify(lab && lab.spillRoles));
check("her record has no title key at all — absent, never an empty string", !!lab && !("title" in lab), JSON.stringify(lab && Object.keys(lab)));
check("her record carries the designation as false — it crosses on every record", !!lab && lab.spillAdminDesignee === false, JSON.stringify(lab && lab.spillAdminDesignee));
check("she is not reported removed", !!lab && lab.removedFromSpill === false);

/* ---------------------------------------------------------------- 3 · both together */
head("3 · The feed — a labelled Managing Director who is not the designee carries both");
const both = f1.get(bothSub);
check("she is in the feed with her label and her title", !!both && both.title === "Managing Director" &&
  JSON.stringify(both.spillRoles) === JSON.stringify(["SPILL Student Supporter"]), JSON.stringify(both));
check("…and the designation as false — the title alone produces no grant", !!both && both.spillAdminDesignee === false,
  JSON.stringify(both && both.spillAdminDesignee));

/* ---------------------------------------------------------------- 4 · no other title opens the feed */
head("4 · The feed — no other title, nothing, and an undesignated title stay out");
check("a Director with no label is not in the feed", !f1.has(dirSub));
check("a person with no label and no title is not in the feed", !f1.has(plainSub));
check("a Managing Director who is not the designee, with no label, is not in the feed", !f1.has(md2Sub));

/* ---------------------------------------------------------------- 5 · the status answer */
head("5 · The status answer carries the title and the designation the same way");
const st = await spill("spillAccountStatus", { subjects: [mdSub, labSub, md2Sub] });
const stMd = (st.people || []).find((p) => p.sub === mdSub), stLab = (st.people || []).find((p) => p.sub === labSub),
      stMd2 = (st.people || []).find((p) => p.sub === md2Sub);
check("the designated Managing Director's status record carries the title", !!stMd && stMd.title === "Managing Director", JSON.stringify(stMd));
check("…and the designation", !!stMd && stMd.spillAdminDesignee === true, JSON.stringify(stMd && stMd.spillAdminDesignee));
check("…and does not report her removed", !!stMd && stMd.removedFromSpill === false);
check("the labelled person's status record omits the title", !!stLab && !("title" in stLab), JSON.stringify(stLab && Object.keys(stLab)));
check("the undesignated Managing Director's status record carries the designation as false", !!stMd2 && stMd2.spillAdminDesignee === false,
  JSON.stringify(stMd2 && stMd2.spillAdminDesignee));
check("…and reports her removed — no label and no grant", !!stMd2 && stMd2.removedFromSpill === true,
  JSON.stringify(stMd2 && stMd2.removedFromSpill));

/* ---------------------------------------------------------------- 6 · the assertion */
head("6 · The assertion carries the title inside the signed bytes");
async function authorizeOnly(u) {
  const cookie = `bsi_sess=${await createSession(u, "member")}`;
  await raw("acceptNotice", {}, {}, cookie);
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const auth = await raw("spillSsoAuthorize", { client: "badger-spill", redirect: REDIRECT,
    state: "state-title-0001-xxxx", challenge, nonce: "nonce-title-1" }, {}, cookie);
  return { auth, verifier };
}
async function assertionFor(u) {
  const { auth, verifier } = await authorizeOnly(u);
  if (!auth.ok) return { error: JSON.stringify(auth) };
  const code = auth.formPost.fields.code;
  const tok = await spill("spillSsoToken", { client: "badger-spill", code, verifier, redirect: REDIRECT });
  return tok;
}
const aBoth = await assertionFor(BOTH);
check("the labelled Managing Director's exchange succeeds", !!aBoth.assertion, aBoth.error || JSON.stringify(aBoth).slice(0, 160));
check("her assertion carries the title", !!aBoth.assertion && aBoth.assertion.title === "Managing Director",
  JSON.stringify(aBoth.assertion && aBoth.assertion.title));
check("her assertion carries the designation as false — she is not the designee", !!aBoth.assertion && aBoth.assertion.spillAdminDesignee === false,
  JSON.stringify(aBoth.assertion && aBoth.assertion.spillAdminDesignee));
check("the title is inside the signed bytes", !!aBoth.assertion &&
  crypto.createHmac("sha256", SSO_SECRET).update(canonicalJson(aBoth.assertion)).digest("base64url") === aBoth.sig);
const aLab = await assertionFor(LAB);
check("the labelled non-title-holder's exchange succeeds", !!aLab.assertion, aLab.error || JSON.stringify(aLab).slice(0, 160));
check("her assertion has no title key", !!aLab.assertion && !("title" in aLab.assertion),
  JSON.stringify(aLab.assertion && Object.keys(aLab.assertion)));
check("her assertion carries the designation as false", !!aLab.assertion && aLab.assertion.spillAdminDesignee === false,
  JSON.stringify(aLab.assertion && aLab.assertion.spillAdminDesignee));

/* ---------------------------------------------------------------- 7 · the title goes */
head("7 · The title goes — the loss reaches SPILL");
await sql`UPDATE people SET profile = ${JSON.stringify({ internalTitle: "Executive Director" })}::jsonb,
          updated_at = NOW() WHERE username = ${MD}`;
const f2 = await feed();
const mdGone = f2.get(mdSub);
check("she is still reported (she was exported)", !!mdGone);
check("the new title crosses", !!mdGone && mdGone.title === "Executive Director", JSON.stringify(mdGone && mdGone.title));
check("the designation no longer crosses as hers", !!mdGone && mdGone.spillAdminDesignee === false,
  JSON.stringify(mdGone && mdGone.spillAdminDesignee));
check("…and she is reported removed from SPILL, holding neither a role nor the standing title",
  !!mdGone && mdGone.removedFromSpill === true, JSON.stringify(mdGone && mdGone.removedFromSpill));

/* ---------------------------------------------------------------- 8 · the unlabelled designee signs in */
head("8 · Sign-in — the designated Managing Director with no SPILL label is handed over, by designation");
await sql`UPDATE people SET profile = ${JSON.stringify({ internalTitle: "Managing Director" })}::jsonb,
          updated_at = NOW() WHERE username = ${MD}`;
const aMd = await assertionFor(MD);
check("her exchange succeeds — the authorize gate lets the designation through", !!aMd.assertion, aMd.error || JSON.stringify(aMd).slice(0, 160));
check("her assertion carries the title", !!aMd.assertion && aMd.assertion.title === "Managing Director",
  JSON.stringify(aMd.assertion && aMd.assertion.title));
check("her assertion carries the designation", !!aMd.assertion && aMd.assertion.spillAdminDesignee === true,
  JSON.stringify(aMd.assertion && aMd.assertion.spillAdminDesignee));
check("her assertion carries no SPILL roles", !!aMd.assertion && Array.isArray(aMd.assertion.spillRoles) &&
  aMd.assertion.spillRoles.length === 0, JSON.stringify(aMd.assertion && aMd.assertion.spillRoles));
check("the title is inside the signed bytes", !!aMd.assertion &&
  crypto.createHmac("sha256", SSO_SECRET).update(canonicalJson(aMd.assertion)).digest("base64url") === aMd.sig);

/* ---------------------------------------------------------------- 9 · the gate still refuses everyone else */
head("9 · Sign-in — no label and no designation is still refused");
const rPlain = (await authorizeOnly(PLAIN)).auth;
check("a member with no label and no title is refused, as before", rPlain.ok === false && rPlain.noSpillRole === true,
  JSON.stringify(rPlain).slice(0, 160));
const rDir = (await authorizeOnly(DIR)).auth;
check("a Director with no label is refused — no other title opens the door", rDir.ok === false && rDir.noSpillRole === true,
  JSON.stringify(rDir).slice(0, 160));
const rMd2 = (await authorizeOnly(MD2)).auth;
check("a Managing Director who is not the designee is refused — the title alone no longer opens the door",
  rMd2.ok === false && rMd2.noSpillRole === true, JSON.stringify(rMd2).slice(0, 160));

/* ---------------------------------------------------------------- 10 · the designation moves */
head("10 · The designation moves — the old designee's grant ends, the new one's begins");
await kvSet("org_config", { spillAdminDesignee: MD2 });
/* The save door bumps both people's updated_at so the feed resurfaces them (proved in
   ops/suite_spill_md_limit.mjs); here the same move is made directly. */
await sql`UPDATE people SET updated_at = NOW() WHERE username IN (${MD}, ${MD2})`;
const f3 = await feed();
const oldD = f3.get(mdSub), newD = f3.get(md2Sub);
check("the old designee is still reported (she was exported)", !!oldD);
check("her record now carries the designation as false", !!oldD && oldD.spillAdminDesignee === false,
  JSON.stringify(oldD && oldD.spillAdminDesignee));
check("…and she is reported removed — no label and no grant", !!oldD && oldD.removedFromSpill === true,
  JSON.stringify(oldD && oldD.removedFromSpill));
check("the new designee appears in the feed", !!newD, [...f3.keys()].join(","));
check("her record carries the designation", !!newD && newD.spillAdminDesignee === true,
  JSON.stringify(newD && newD.spillAdminDesignee));
check("…and she is not reported removed", !!newD && newD.removedFromSpill === false);
const exported2 = (await sql`SELECT spill_exported_at FROM people WHERE username = ${MD2}`)[0].spill_exported_at;
check("she is marked exported, so the designation moving again is reported", !!exported2);

console.log(`\n${pass} passed, ${fail} failed`);
