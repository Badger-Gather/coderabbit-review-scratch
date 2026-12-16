/* ops/suite_spill_exitkind.mjs — THE EXIT MARK THAT CROSSES TO BADGER SPILL (contract §4, 3 December 2026).
 *
 * The owner's direction of 2 December 2026 built the account-end emails on SPILL's side (branch
 * spill-account-emails-2026-12-02): a person whose account ends is written to once — the removal
 * email, or the graduation email when the ending is a graduation. The graduation mark is Connect's
 * (people.exit_kind, set by adminSetExitStatus — "graduated" or "fired"), and SPILL can only act
 * on it if the feed carries it, so with the owner's approval of 3 December 2026 projectPerson now
 * sends it as `exitKind`, spelled as Connect stores it. Unlike the title it crosses on EVERY
 * record, "" when the person holds no mark: SPILL keeps the mark it last saw, so the empty string
 * is how a lifted mark is reported. The §3 status answer and the §2 signed assertion carry it
 * when a mark is held, the way they carry the title. What is proved, every person fictional,
 * through the function's own entry points with the SPILL signature, the marks set through the
 * real adminSetExitStatus:
 *   1 · the feed — a labelled person never marked carries the key, empty: exitKind ""
 *   2 · the feed — marked graduated, her record carries exitKind "graduated" and active false,
 *       her SPILL role still on it (the mark ends access; it does not strip the role)
 *   3 · the feed — marked fired, his record carries exitKind "fired"
 *   4 · the status answer carries a held mark ("graduated", "fired") and omits the key entirely
 *       for a person holding none
 *   5 · the mark lifted — restoring her brings the account back and the next feed record carries
 *       exitKind "" again: the lift reaches SPILL, it is not left holding the old mark
 *   6 · the assertion — a labelled person's exchange succeeds and her signed assertion carries
 *       no exitKind key: the field does not leak into an ordinary sign-in
 *   7 · the exchange — a code minted while he stood, traded after he was marked fired, is
 *       refused: no assertion is ever minted for an ended account (the exchange's own re-check),
 *       so the mark is never carried by an assertion in practice
 *
 *   node ops/suite_spill_exitkind.mjs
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
if (process.argv.length > 2) { console.log("suite_spill_exitkind: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_spill_exitkind"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe exit mark that crosses to Badger SPILL — in-process, no network\n${"=".repeat(70)}`);

const SPILL_ID = "suite-exitkind", SPILL_SECRET = "suite-exitkind-key-not-a-secret-anywhere-0001";
const SSO_SECRET = "suite-exitkind-sso-not-a-secret-anywhere-00000001";
const REDIRECT = "https://spill.example.org/api/auth/callback";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
process.env.SPILL_SSO_SECRET = SSO_SECRET;
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: [REDIRECT] } });

const { sql } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
const { peopleRoutes: P } = await imp("netlify/actions/people.mjs");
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
const DIR = "exitkind-director@example.org",
      GRAD = "exitkind-grad@example.org", FIRED = "exitkind-fired@example.org", PLAIN = "exitkind-plain@example.org";
for (const [u, n, t, profile] of [
  [DIR, "Dee Fictional", "director", {}],
  [GRAD, "Gail Fictional", "member", { spillRole: "Student Supporter" }],
  [FIRED, "Fred Fictional", "member", { spillRole: "Student Supporter" }],
  [PLAIN, "Pam Fictional", "member", { spillRole: "Student Supporter" }],
]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;
}
const subOf = async (u) => (await sql`SELECT subject FROM people WHERE username = ${u}`)[0].subject;
const gradSub = await subOf(GRAD), firedSub = await subOf(FIRED), plainSub = await subOf(PLAIN);
const sDir = { u: DIR, t: "director", a: true };
const mark = (username, kind) => P.adminSetExitStatus.run({ body: { username, kind }, session: sDir });
const feed = async () => {
  const r = await spill("spillAccountFeed", { limit: 500 });
  return new Map((r.people || []).map((p) => [p.sub, p]));
};
async function authorizeOnly(u, tag) {
  const cookie = `bsi_sess=${await createSession(u, "member")}`;
  await raw("acceptNotice", {}, {}, cookie);
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const auth = await raw("spillSsoAuthorize", { client: "badger-spill", redirect: REDIRECT,
    state: `state-exitkind-${tag}-xxxx`, challenge, nonce: `nonce-exitkind-${tag}` }, {}, cookie);
  return { auth, verifier };
}
async function assertionFor(u, tag) {
  const { auth, verifier } = await authorizeOnly(u, tag);
  if (!auth.ok) return { error: JSON.stringify(auth) };
  const code = auth.formPost.fields.code;
  return spill("spillSsoToken", { client: "badger-spill", code, verifier, redirect: REDIRECT });
}

/* His code is minted while he still stands; it is traded in case 7, after the mark. */
const firedMint = await authorizeOnly(FIRED, "fired");
check("setup: the labelled supporter's authorize succeeds while he stands", firedMint.auth.ok === true,
  JSON.stringify(firedMint.auth).slice(0, 160));

/* ---------------------------------------------------------------- 1 · no mark yet */
head("1 · The feed — a labelled person never marked carries the key, empty");
const f1 = await feed();
for (const [sub, who] of [[gradSub, "the future graduate"], [firedSub, "the future fired"], [plainSub, "the unmarked"]]) {
  const p = f1.get(sub);
  check(`${who} is in the feed`, !!p);
  check(`${who} carries exitKind, empty — the key is present on every record`, !!p && "exitKind" in p && p.exitKind === "",
    JSON.stringify(p && p.exitKind));
}

/* ---------------------------------------------------------------- 2 · graduated */
head("2 · The feed — marked graduated, the mark crosses");
const m1 = await mark(GRAD, "graduated");
check("a director marks her graduated, through the real door", m1.ok === true, JSON.stringify(m1).slice(0, 160));
const f2 = await feed();
const g = f2.get(gradSub);
check("she is still reported (she held a role)", !!g);
check("her record carries exitKind \"graduated\", spelled as Connect stores it", !!g && g.exitKind === "graduated",
  JSON.stringify(g && g.exitKind));
check("her record reports the account ended", !!g && g.active === false);
check("her SPILL role is still on the record — the mark ends access, it does not strip the role",
  !!g && JSON.stringify(g.spillRoles) === JSON.stringify(["SPILL Student Supporter"]), JSON.stringify(g && g.spillRoles));
check("she is not reported removed — she holds her role still", !!g && g.removedFromSpill === false);

/* ---------------------------------------------------------------- 3 · fired */
head("3 · The feed — marked fired, the mark crosses");
const m2 = await mark(FIRED, "fired");
check("a director marks him fired, through the real door", m2.ok === true, JSON.stringify(m2).slice(0, 160));
const f3 = await feed();
const fr = f3.get(firedSub);
check("his record carries exitKind \"fired\"", !!fr && fr.exitKind === "fired", JSON.stringify(fr && fr.exitKind));
check("his record reports the account ended", !!fr && fr.active === false);

/* ---------------------------------------------------------------- 4 · the status answer */
head("4 · The status answer carries a held mark, and omits an unheld one");
const st = await spill("spillAccountStatus", { subjects: [gradSub, firedSub, plainSub] });
const stG = (st.people || []).find((p) => p.sub === gradSub), stF = (st.people || []).find((p) => p.sub === firedSub),
      stP = (st.people || []).find((p) => p.sub === plainSub);
check("the graduate's status record carries exitKind \"graduated\"", !!stG && stG.exitKind === "graduated", JSON.stringify(stG));
check("the fired supporter's status record carries exitKind \"fired\"", !!stF && stF.exitKind === "fired", JSON.stringify(stF));
check("the unmarked supporter's status record has no exitKind key at all", !!stP && !("exitKind" in stP),
  JSON.stringify(stP && Object.keys(stP)));

/* ---------------------------------------------------------------- 5 · the mark lifted */
head("5 · The mark lifted — the empty string crosses again");
const m3 = await mark(GRAD, "");
check("restoring her succeeds", m3.ok === true, JSON.stringify(m3).slice(0, 160));
const f4 = await feed();
const g2 = f4.get(gradSub);
check("her next feed record carries exitKind \"\" — the lift reaches SPILL", !!g2 && "exitKind" in g2 && g2.exitKind === "",
  JSON.stringify(g2 && g2.exitKind));
check("…and she is active again", !!g2 && g2.active === true);

/* ---------------------------------------------------------------- 6 · the assertion */
head("6 · The assertion — no exitKind key on an ordinary sign-in");
const aPlain = await assertionFor(PLAIN, "plain");
check("the labelled supporter's exchange succeeds", !!aPlain.assertion, aPlain.error || JSON.stringify(aPlain).slice(0, 160));
check("her assertion has no exitKind key", !!aPlain.assertion && !("exitKind" in aPlain.assertion),
  JSON.stringify(aPlain.assertion && Object.keys(aPlain.assertion)));
check("the assertion is inside the signed bytes, as ever", !!aPlain.assertion &&
  crypto.createHmac("sha256", SSO_SECRET).update(canonicalJson(aPlain.assertion)).digest("base64url") === aPlain.sig);

/* ---------------------------------------------------------------- 7 · the exchange refuses the ended */
head("7 · The exchange — a code minted while he stood is refused once he is marked");
const code = firedMint.auth.formPost && firedMint.auth.formPost.fields.code;
const tok = await spill("spillSsoToken", { client: "badger-spill", code, verifier: firedMint.verifier, redirect: REDIRECT });
check("no assertion is minted for the ended account", !!tok && tok.ok === false && !tok.assertion, JSON.stringify(tok).slice(0, 160));

console.log(`\n${pass} passed, ${fail} failed`);
