/* ops/suite_contract_team.mjs — THE TEAM EXPORT CONTRACT (28 November 2026, testing strategy,
 * round-2 proposal 7).
 *
 * The public website reads Connect's team list through the signed publicTeam door and drops,
 * silently, anything that is not in the shape its reader expects (Public Website/site:
 * ops/connect-feed.mjs's mapTeam, netlify/lib/live-team.mjs's teamNow and publicUpload). Until
 * today that shape lived in two places that could drift apart without any run failing: the
 * export's code here, and the reader's rules there. suite_public.mjs proves the door's
 * behaviour against THIS side's expectations; this suite proves the reply against the
 * CONSUMER's, written down as one file — ops/fixtures/team-export.contract.json — which lives
 * byte-identical in both repositories. A change to the export's shape is a change to that file
 * in both repositories in the same work pass, with both suites run; the consumer's half is
 * Public's test/contract-team.test.mjs, which feeds the fixture's recorded reply through the
 * real reader and asserts nothing is dropped.
 *
 * What is proved here, against the real actions in this process (in-memory Postgres,
 * BSI_LOCAL_DB; the signed call goes through the function's own entry point):
 *   1 · the reply's own shape: ok, the schema string exactly as the contract names it, a
 *       generatedAt that parses, a people array, and no key the contract does not list.
 *   2 · every person: no key outside the contract's list; every required key present; the
 *       contract's types — the id and slug patterns, published exactly true, the group one of
 *       the contract's groups, order a number, bio an array of strings, the optional fields
 *       strings when present, ids and slugs unique.
 *   3 · the photo: when a person carries one, exactly the keys alt and url, the url on this
 *       origin in the form /p/<id>?v=<32 hex> the consumer's publicUpload parses — and the
 *       door at that address answers GET with the photo's bytes and an image content type.
 *   4 · who is NOT in the reply: a member whose only role is SPILL Student Supporter who has
 *       not opted in, and a suspended account — the consumer cannot show people the export
 *       never sends, and an export that started sending them would change the page.
 *   5 · the fixture's own recorded reply conforms to the same rules, so the example the
 *       consumer's test reads is itself inside the contract.
 *
 *   node ops/suite_contract_team.mjs
 * Prints "N passed, M failed" — the stdout is the result.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.PUBLIC_SITE_SERVICE_KEYS;
delete process.env.SPILL_SERVICE_KEYS;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_contract_team: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe team export contract — the consumer's shape, proved on the provider\n${"=".repeat(70)}`);

const CONTRACT = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "team-export.contract.json"), "utf8"));
const C = CONTRACT._contract;

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet } = await imp("netlify/lib/store.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

const KEY_ID = "suite-contract", SECRET = "suite-contract-key-not-a-secret-anywhere-001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
const hmac = (secret, s) => crypto.createHmac("sha256", secret).update(s).digest("base64url");
const nonce = () => crypto.randomBytes(16).toString("base64url");
async function call(action, body = {}, o = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000));
  const n = nonce();
  const headers = { "content-type": "application/json" };
  if (!o.unsigned) {
    headers["x-public-key-id"] = KEY_ID;
    headers["x-public-timestamp"] = ts;
    headers["x-public-nonce"] = n;
    headers["x-public-signature"] = hmac(SECRET, signatureBase(ts, n, "POST", "/api", raw));
  }
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers, body: raw }), {});
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, text, json };
}
const UNK = await call("noSuchActionAnywhere", {}, { unsigned: true });
const isUnknown = (r) => r.status === UNK.status && r.text === UNK.text;

/* ---------------------------------------------------------------- the fixtures, all fictional */
const put = (u, name, profile, active = true) => sql`INSERT INTO people (username, subject, name, tier, active, must_change, profile)
  VALUES (${u}, ${"sub-" + u}, ${name}, 'member', ${active}, FALSE, ${JSON.stringify(profile)}::jsonb)
  ON CONFLICT (username) DO UPDATE SET profile = EXCLUDED.profile, name = EXCLUDED.name, active = EXCLUDED.active`;
const SS = "SPILL Student Supporter";
await put("contract.dir@example.org", "Dana Contractfictional", { memberType: "Staff", roleLevel: "Director", internalTitle: "Director of Programs", bio: "First fictional paragraph.\n\nSecond one.", pronouns: "they/them", expectedGrad: "2027" });
await put("contract.min@example.org", "Min Contractfictional", { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: "Outreach Volunteer" });
await put("contract.ss@example.org", "Sam Contractfictional", { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: SS, spillRole: SS });
await put("contract.gone@example.org", "Gil Contractfictional", { memberType: "Staff", internalTitle: "Coordinator" }, false);
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
await kvSet("photo:contract.dir@example.org", PNG);

/* ---------------------------------------------------------------- the contract, applied */
const ID_RE = /^p[0-9a-f]{24}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function personFaults(p, groups) {
  const f = [];
  if (!p || typeof p !== "object") return ["not an object"];
  for (const k of Object.keys(p)) if (!C.person.keys.includes(k)) f.push(`carries ${k}, which the contract does not list`);
  for (const k of C.person.required) if (!(k in p)) f.push(`is missing ${k}, which the contract requires`);
  if ("id" in p && !ID_RE.test(String(p.id))) f.push("the id is not p + 24 hex");
  if ("slug" in p && !SLUG_RE.test(String(p.slug))) f.push("the slug is not in the contract's pattern");
  if ("published" in p && p.published !== true) f.push("published is not exactly true");
  if ("group" in p && !groups.includes(p.group)) f.push(`the group ${p.group} is not one of the contract's groups`);
  if ("order" in p && typeof p.order !== "number") f.push("order is not a number");
  if ("bio" in p && !(Array.isArray(p.bio) && p.bio.every((x) => typeof x === "string"))) f.push("bio is not an array of strings");
  for (const k of ["name", "pronouns", "classYear", "title", "role", "contact"]) if (k in p && typeof p[k] !== "string") f.push(`${k} is not a string`);
  if ("photo" in p) {
    const ph = p.photo || {};
    if (JSON.stringify(Object.keys(ph).sort()) !== JSON.stringify([...C.person.photo.keys].sort())) f.push("the photo's keys are not exactly the contract's");
    if (typeof ph.alt !== "string") f.push("the photo's alt is not a string");
    const want = new RegExp(`^https://home\\.badgersupports\\.org/p/${p.id}\\?v=[0-9a-f]{32}$`);
    if (!want.test(String(ph.url))) f.push("the photo's url is not this origin, /p/<id>, ?v=<32 hex>");
  }
  return f;
}

head("The reply, against the contract file");
check("CONTRACT-TEAM: an unsigned read answers like an unknown action", isUnknown(await call("publicTeam", {}, { unsigned: true })));
const r = (await call("publicTeam")).json || {};
check("CONTRACT-TEAM: the reply is the contract's shape — ok, the schema string exactly, a generatedAt that parses, a people array, no unlisted key",
  r.ok === true && r.schema === C.reply.schema && !Number.isNaN(Date.parse(r.generatedAt)) && Array.isArray(r.people) &&
  Object.keys(r).every((k) => C.reply.keys.includes(k)) && C.reply.keys.every((k) => k in r),
  JSON.stringify(r).slice(0, 200));
const people = Array.isArray(r.people) ? r.people : [];
check("CONTRACT-TEAM: every person conforms — keys, required fields, and the contract's types",
  people.length > 0 && people.every((p) => personFaults(p, C.groups).length === 0),
  people.map((p) => personFaults(p, C.groups).map((x) => `${p && p.slug}: ${x}`).join("; ")).filter(Boolean).join("; ").slice(0, 300));
check("CONTRACT-TEAM: ids and slugs are unique in the reply",
  new Set(people.map((p) => p.id)).size === people.length && new Set(people.map((p) => p.slug)).size === people.length);
const byName = (n) => people.find((p) => String(p.name || "").startsWith(n));
check("CONTRACT-TEAM: a supporter who has not opted in, and a suspended account, are not in the reply",
  !byName("Sam") && !byName("Gil"), JSON.stringify(people.map((p) => p.name)));
const dana = byName("Dana") || {};
check("CONTRACT-TEAM: the member with an uploaded photo carries it in the contract's form, alt her name",
  !!dana.photo && dana.photo.alt === "Dana Contractfictional" && personFaults(dana, C.groups).length === 0,
  JSON.stringify(dana.photo || null));
const min = byName("Min") || {};
check("CONTRACT-TEAM: a member with nothing optional set carries no photo, pronouns or class year — the unset fields omitted, not nulled",
  !("photo" in min) && !("pronouns" in min) && !("classYear" in min) &&
  Object.keys(min).every((k) => C.person.required.includes(k) || ["name", "title", "role", "contact"].includes(k)) &&
  Array.isArray(min.bio) && min.bio.length === 0,
  JSON.stringify(min));

head("The photo door, at the address the reply gives");
if (dana.photo && dana.photo.url) {
  const res = await handler(new Request(dana.photo.url, { method: "GET" }), {});
  check("CONTRACT-TEAM: GET on the reply's photo address answers 200 with an image content type",
    res.status === 200 && String(res.headers.get("content-type") || "").startsWith("image/"),
    `status ${res.status}, content-type ${res.headers.get("content-type")}`);
} else {
  check("CONTRACT-TEAM: GET on the reply's photo address answers 200 with an image content type", false, "the reply carried no photo url to follow");
}

head("The fixture's own recorded reply");
const ex = CONTRACT.reply || {};
check("CONTRACT-TEAM: the recorded example conforms to the same rules, so the consumer's test reads a reply inside the contract",
  ex.ok === true && ex.schema === C.reply.schema && Array.isArray(ex.people) && ex.people.length > 0 &&
  ex.people.every((p) => personFaults(p, C.groups).length === 0),
  ex.people ? ex.people.map((p) => personFaults(p, C.groups).join("; ")).filter(Boolean).join("; ").slice(0, 300) : "no example people");

console.log(`\n${pass} passed, ${fail} failed`);
if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) process.exit(0);
