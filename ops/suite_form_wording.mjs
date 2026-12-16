/* ops/suite_form_wording.mjs — THE WORDS ON THE PUBLIC WEBSITE'S FORMS, CHANGED IN CONNECT.
 *
 * netlify/actions/formwords.mjs: the website sends each form's wording slots (publicFormDefinitions), a ticked person
 * changes some of their words (adminFormWording, adminSaveFormWording), and the website reads the changes back
 * (publicFormWording). This suite drives the real handlers through the function's entry point as fictional signed-in
 * callers and the website's signed call, then the Mock's twin cut from app.js, and proves:
 *   · who — a member is refused; a director is refused until a super admin ticks that form's line, and then may change
 *     that form only; a super admin may change every form; a member can never be ticked for a line;
 *   · the base — the website's definitions are all or nothing, and a slot the base does not list can never be written,
 *     so no question, option or id is added, removed or renamed from here;
 *   · stale — a save against an older version, or against a base the website has since replaced, is refused with the
 *     current state, and two saves at once keep one;
 *   · history — each save is a new version, an earlier version is never rewritten, and a restore cannot make a number be
 *     taken twice;
 *   · the signed read — the overrides only, their digest, nothing about who saved them; unsigned, an unknown action;
 *   · the website's write — the signed save (publicSaveFormWording) lands in the same store with the same record,
 *     and only for a person whose own row here holds that form's open-and-close line: the wording line alone does
 *     not open this door, and neither does a member, a switched-off account or one still to choose a password;
 *   · the Mock — the same refusals in the same words and the same shapes, positioned below the director line.
 *
 *   node ops/suite_form_wording.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres (BSI_LOCAL_DB); no
 * network. Every person, form word and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_form_wording: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_form_wording"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nForm wording: ticked per form, the website's slots only, versions kept, the signed read — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
const { PUBLIC_SITE_CAPS, publicSiteGrants } = await imp("netlify/actions/publicsite.mjs");
const { WORDING_FORMS } = await imp("netlify/actions/formwords.mjs");
const eq = (a, b) => canonicalJson(a) === canonicalJson(b);
const sha = (slots) => crypto.createHash("sha256").update(canonicalJson(slots)).digest("hex");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;

/* ---------------------------------------------------------------- callers */
const SUPER = "fw-super@example.org", SUPER2 = "fw-super2@example.org", DIR = "fw-director@example.org", MEM = "fw-member@example.org";
for (const [u, name, tier] of [[SUPER, "Sasha Fictional", "super"], [SUPER2, "Sky Fictional", "super"], [DIR, "Dana Fictional", "director"], [MEM, "Mika Fictional", "member"]])
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, '{}'::jsonb)`;
async function post(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [SUPER2, "super"], [DIR, "director"], [MEM, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, agreed._text);
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const asSuper = as(SUPER), asSuper2 = as(SUPER2), asDir = as(DIR), asMem = as(MEM);
const anon = (action, body) => post(action, body, "");
const SESSION_END = "Your session ended. Sign in to continue.";
const DIRECTORS = "This page is for directors.";
const NOT_YOURS = "Unable to Save. You have not been given the wording of this form.";
const NOT_YOURS_OPEN = "Unable to Open. You have not been given the wording of this form.";

const KEY_ID = "suite-formwords", SECRET = "suite-formwords-key-not-a-secret-anywhere-01";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}
const strip = (o) => { const c = { ...o }; delete c._status; delete c._text; return c; };

/* ---------------------------------------------------------------- fixtures, all fictional */
const WORKSHOP = { id: "workshop-request", version: 3, slots: { title: "Fictional Workshop Form", "question:name.label": "Your fictional name",
  "question:topics.option:housing.label": "Fictional housing", "confirmation.title": "Fictional thanks" } };
const PROGRAM = { id: "program-request", version: 1, slots: { title: "Fictional Program Form", "question:idea.label": "Your fictional idea" } };
const defs = (forms) => signed("publicFormDefinitions", { forms });
const save = (caller, form, changes, st) => caller("adminSaveFormWording", { form, expectedVersion: st.version, baseSha256: st.baseSha256, changes });
const versionsKv = async (form) => (await sql`SELECT key, value, updated_at FROM kv WHERE key LIKE ${"ver:form-words:" + form + ":%"} ORDER BY key`);
const setPerms = async (director, member = []) => {
  const cur = await asSuper("adminPublicSitePermissions", {});
  return asSuper("adminSetPublicSitePermissions", { grants: { member, director }, firstName: true, reason: "Fictional reason", expectedVersion: cur.version });
};

/* ---------------------------------------------------------------- 1 · routes and the catalog */
head("1 · Routes, tiers and the permission lines");
check("five routes with their tiers: the editor's read and save (admin) and the website's three signed calls (public)",
  ROUTES.adminFormWording?.tier === "admin" && ROUTES.adminSaveFormWording?.tier === "admin" && ROUTES.publicFormDefinitions?.tier === "public" && ROUTES.publicFormWording?.tier === "public" && ROUTES.publicSaveFormWording?.tier === "public");
const switches = PUBLIC_SITE_CAPS.filter((c) => c.id.startsWith("forms.switch:")).map((c) => c.id.slice(13)).sort();
const words = PUBLIC_SITE_CAPS.filter((c) => c.id.startsWith("forms.words:"));
check("one wording line per website form, the same forms as the open-and-close lines, and the editor's forms are those lines",
  eq(words.map((c) => c.id.slice(12)).sort(), switches) && eq([...WORDING_FORMS].sort(), switches), JSON.stringify(words.map((c) => c.id)));
check("each line reads 'Change the wording of …', is not confidential, and is for the director tier only",
  words.every((c) => /^Change the wording of /.test(c.label) && c.confidential === false && c.directors === true && !c.person));
check("super admins have every form's wording; nobody else has any line until it is ticked",
  publicSiteGrants("super", null).includes("forms.words:*") && !publicSiteGrants("director", null).some((g) => g.startsWith("forms.words:")) &&
  !publicSiteGrants("member", null).some((g) => g.startsWith("forms.words:")));

/* ---------------------------------------------------------------- 2 · the website's definitions */
head("2 · The website sends its forms: the base");
const unknown = await post("noSuchActionAnywhere", {});
for (const a of ["publicFormDefinitions", "publicFormWording"]) {
  const u = await post(a, a === "publicFormDefinitions" ? { forms: [WORKSHOP] } : {}), m = await asMem(a, {});
  check(`unsigned ${a} answers exactly as an action that does not exist, and so does a signed-in member's browser`,
    u._status === unknown._status && u._text === unknown._text && m._text === unknown._text, u._text);
}
check("…and the unsigned definitions stored nothing", (await kvGet("public_form_base:workshop-request", null)) === null);
const BAD_DEFS = [
  ["a form the catalog does not list", [{ ...WORKSHOP, id: "made-up-form" }], "form made-up-form"],
  ["a version that is not a positive whole number", [{ ...WORKSHOP, version: 0 }], "form workshop-request"],
  ["a slot id with a space", [{ ...WORKSHOP, slots: { ...WORKSHOP.slots, "bad id": "x" } }], "form workshop-request, bad id"],
  ["words that are not text", [{ ...WORKSHOP, slots: { ...WORKSHOP.slots, title: 7 } }], "form workshop-request, title"],
  ["no slots at all", [{ ...WORKSHOP, slots: {} }], "form workshop-request"],
  ["the same form twice", [WORKSHOP, WORKSHOP], "form workshop-request"],
  ["a good form beside a bad one", [PROGRAM, { ...WORKSHOP, id: "made-up-form" }], "form made-up-form"],
  ["forms that is not a list", "nothing", "forms"],
];
for (const [what, forms, at] of BAD_DEFS) {
  const r = await defs(forms);
  check(`definitions refused, naming ${at}: ${what}`, r.ok === false && r.at === at, r._text);
}
check("…and none of them stored any base", (await sql`SELECT key FROM kv WHERE key LIKE 'public_form_base:%'`).length === 0);
const d1 = await defs([WORKSHOP, PROGRAM]);
check("good definitions are stored, each with its version and the SHA-256 of its slots' canonical JSON", d1.ok === true &&
  eq(d1.forms, [{ id: "workshop-request", version: 3, sha256: sha(WORKSHOP.slots), stored: "new" }, { id: "program-request", version: 1, sha256: sha(PROGRAM.slots), stored: "new" }]), d1._text);
const d2 = await defs([WORKSHOP]);
check("the same form sent again is left as it was", d2.ok === true && d2.forms[0].stored === "same");

/* ---------------------------------------------------------------- 3 · who */
head("3 · Ticked, per form");
const sMem = await asMem("adminFormWording", {}), wMem = await asMem("adminSaveFormWording", { form: "workshop-request", expectedVersion: 0, baseSha256: sha(WORKSHOP.slots), changes: { title: "Member words" } });
const sAnon = await anon("adminSaveFormWording", { form: "workshop-request", expectedVersion: 0, baseSha256: sha(WORKSHOP.slots), changes: { title: "Nobody's words" } });
check("a member is refused reading and saving as directors-only, signed out as a lost session",
  sMem.error === DIRECTORS && wMem.error === DIRECTORS && sAnon.error === SESSION_END, [sMem, wMem, sAnon].map((x) => x._text).join(" | "));
const lDir0 = await asDir("adminFormWording", {}), oDir0 = await asDir("adminFormWording", { form: "workshop-request" });
const wDir0 = await asDir("adminSaveFormWording", { form: "workshop-request", expectedVersion: 0, baseSha256: sha(WORKSHOP.slots), changes: { title: "Director words" } });
check("an unticked director has no forms, cannot open one and cannot save one", lDir0.ok === true && lDir0.noAccess === true && lDir0.forms.length === 0 &&
  oDir0.ok === false && oDir0.error === NOT_YOURS_OPEN && wDir0.ok === false && wDir0.error === NOT_YOURS, [lDir0, oDir0, wDir0].map((x) => x._text).join(" | "));
check("…and nothing was stored", (await kvGet("public_form_words:workshop-request", null)) === null);
const lSup = await asSuper("adminFormWording", {});
check("a super admin lists every website form, received or not, with the title the website sent", lSup.ok === true && lSup.forms.length === WORDING_FORMS.length &&
  lSup.forms.find((f) => f.form === "workshop-request").title === "Fictional Workshop Form" && lSup.forms.find((f) => f.form === "workshop-request").received === true &&
  lSup.forms.find((f) => f.form === "email-list").received === false, lSup._text.slice(0, 300));
const memTick = await setPerms([], ["forms.words:workshop-request"]);
check("a member can never be ticked for a wording line", memTick.ok === false && /not in the expected shape/.test(memTick.error), memTick._text);
await kvSet("publicsite_permissions", { version: 1, roles: { member: { add: ["forms.words:workshop-request"], remove: [] } }, firstName: true, history: [] });
check("…and one stored by hand is dropped when it is applied", !publicSiteGrants("member", await kvGet("publicsite_permissions")).includes("forms.words:workshop-request"));
const tick = await setPerms(["forms.read:workshop-request", "forms.read:programming-feedback", "forms.read:email-list", "forms.words:workshop-request"]);
check("a super admin ticks one form's line for directors", tick.ok === true && tick.grants.director.includes("forms.words:workshop-request") &&
  !tick.grants.director.includes("forms.words:program-request"), tick._text);
const lDir1 = await asDir("adminFormWording", {});
check("the ticked director lists that form only", lDir1.ok === true && lDir1.forms.map((f) => f.form).join() === "workshop-request", lDir1._text);
const st0 = await asDir("adminFormWording", { form: "workshop-request" });
check("…opens it: the base, no record, version 0, the base digest", st0.ok === true && eq(st0.base.slots, WORKSHOP.slots) && st0.base.version === 3 && st0.record === null &&
  st0.version === 0 && st0.baseSha256 === sha(WORKSHOP.slots) && st0.versions.length === 0, st0._text.slice(0, 300));
const s1 = await save(asDir, "workshop-request", { "question:name.label": "  Your full fictional name ", title: "Fictional Workshop Form" }, st0);
check("…and saves that form's words: version 1, trimmed, a change to the website's own words kept as no change", s1.ok === true && s1.version === 1 &&
  eq(s1.record.slots, { "question:name.label": "Your full fictional name" }) && s1.record.savedBy === DIR && s1.record.baseVersion === 3, s1._text.slice(0, 300));
const pBase = await asDir("adminFormWording", { form: "program-request" });
const pSave = await asDir("adminSaveFormWording", { form: "program-request", expectedVersion: 0, baseSha256: sha(PROGRAM.slots), changes: { title: "Director words" } });
check("the same director is refused every other form", pBase.error === NOT_YOURS_OPEN && pSave.error === NOT_YOURS && (await kvGet("public_form_words:program-request", null)) === null);
const pSup = await save(asSuper, "program-request", { "question:idea.label": "Your fictional plan" }, await asSuper("adminFormWording", { form: "program-request" }));
check("a super admin saves any form", pSup.ok === true && pSup.version === 1, pSup._text.slice(0, 200));
const log1 = await sql`SELECT actor, label, summary FROM edits WHERE action = 'adminSaveFormWording' ORDER BY id`;
check("each save is in the edit log under its label", log1.length === 2 && log1[0].actor === DIR && log1[0].label === "Wording of a form on the public website" &&
  log1[0].summary === "Wording of the website's workshop-request form saved as version 1.", JSON.stringify(log1));

/* ---------------------------------------------------------------- 4 · only the website's slots */
head("4 · Only the words of what the form already asks");
const cur1 = await asSuper("adminFormWording", { form: "workshop-request" });
const BAD_SAVES = [
  ["a slot the website did not send (a new question)", { "question:new_q.label": "A new fictional question" }, "question:new_q.label"],
  ["a slot that would rename an option id", { "question:topics.option:housing.id": "renamed_option" }, "question:topics.option:housing.id"],
  ["a slot that would rename a field id", { "question:name.id": "full_name" }, "question:name.id"],
  ["words that are not text", { title: ["Fictional"] }, "title"],
  ["words over 4000 characters", { title: "W".repeat(4001) }, "title"],
  ["words with a line break", { title: "Fictional\nForm" }, "title"],
  ["words with a control character", { title: "Fictional\u0007Form" }, "title"],
];
for (const [what, changes, at] of BAD_SAVES) {
  const r = await save(asSuper, "workshop-request", changes, cur1);
  check(`refused, naming ${at}: ${what}`, r.ok === false && r.at === at && r.error.includes(at), r._text);
}
const noCh = await save(asSuper, "workshop-request", {}, cur1), same = await save(asSuper, "workshop-request", { "question:name.label": "Your full fictional name" }, cur1);
check("no changes, and changes that change nothing, are refused", noCh.ok === false && noCh.at === "the changes" && same.ok === false && /Nothing changed/.test(same.error), noCh._text + " | " + same._text);
const after4 = await kvGet("public_form_words:workshop-request");
check("…and none of them changed the record, kept a version or touched the base", after4.version === 1 && (await versionsKv("workshop-request")).length === 1 &&
  eq((await kvGet("public_form_base:workshop-request")).slots, WORKSHOP.slots));
const ids = await asSuper("adminFormWording", { form: "workshop-request" });
check("the slot ids are still exactly the website's, before and after a save", eq(Object.keys(ids.base.slots).sort(), Object.keys(WORKSHOP.slots).sort()) &&
  Object.keys(ids.record.slots).every((k) => k in WORKSHOP.slots));

/* ---------------------------------------------------------------- 5 · stale */
head("5 · A save against an older version or an older base");
const s2 = await save(asSuper2, "workshop-request", { "confirmation.title": "Fictional thank you" }, cur1);
const stale = await save(asSuper, "workshop-request", { title: "Stale fictional title" }, cur1);
check("another super admin saves version 2; a save against version 1 is refused with the current state", s2.ok === true && s2.version === 2 &&
  stale.ok === false && /Somebody else changed it/.test(stale.error) && stale.version === 2 && eq(stale.record.slots, s2.record.slots), stale._text.slice(0, 300));
const noVer = await asSuper("adminSaveFormWording", { form: "workshop-request", baseSha256: s2.baseSha256, changes: { title: "x" } });
check("a save that names no version is refused the same way", noVer.ok === false && /Somebody else/.test(noVer.error));
const W2 = { ...WORKSHOP, version: 4, slots: { ...WORKSHOP.slots, "question:name.help": "Fictional help" } };
await defs([W2]);
const staleBase = await save(asSuper, "workshop-request", { title: "Against the old base" }, s2);
check("after the website sends a new version of the form, a save against the old base is refused with the new base", staleBase.ok === false &&
  /website sent a new version/.test(staleBase.error) && staleBase.baseSha256 === sha(W2.slots) && staleBase.base.version === 4, staleBase._text.slice(0, 300));
check("…and the new base's slot can now be changed, against the new base", (await save(asSuper, "workshop-request", { "question:name.help": "Fictional help, changed" }, staleBase)).ok === true);
const now5 = await asSuper("adminFormWording", { form: "workshop-request" });
const raced = await Promise.all([save(asSuper, "workshop-request", { title: "Race one" }, now5), save(asSuper2, "workshop-request", { title: "Race two" }, now5)]);
check("two saves at once against one version: exactly one is kept, the other refused with the current state",
  raced.filter((x) => x.ok).length === 1 && raced.filter((x) => !x.ok && /Somebody else/.test(x.error)).length === 1 && (await versionsKv("workshop-request")).length === 4,
  raced.map((x) => x._text.slice(0, 120)).join(" | "));

/* ---------------------------------------------------------------- 6 · history */
head("6 · Every version kept, none rewritten");
const kv4 = await versionsKv("workshop-request");
check("versions 1 to 4 are kept whole under ver:, version 1 as it was saved", kv4.map((x) => x.value.version).join() === "1,2,3,4" && eq(kv4[0].value, s1.record) &&
  kv4.every((x) => x.key.startsWith("ver:form-words:workshop-request:")));
const read4 = await asSuper("adminFormWording", { form: "workshop-request" });
check("the editor's read lists them newest first, with who saved each and how many slots were changed", read4.versions.map((v) => v.version).join() === "4,3,2,1" &&
  read4.versions[3].savedBy === DIR && read4.versions[2].savedBy === SUPER2 && read4.versions[3].changed === 1 && read4.versions[2].changed === 2);
const earlier = await asSuper("adminFormWording", { form: "workshop-request", version: 1 }), nope = await asSuper("adminFormWording", { form: "workshop-request", version: 99 });
check("an earlier version opens whole, and one that does not exist is refused", earlier.ok === true && eq(earlier.earlier, s1.record) &&
  nope.ok === false && /not in this form's wording history/.test(nope.error));
const back = await save(asSuper, "workshop-request", { title: "", "confirmation.title": "", "question:name.help": "" }, read4);
check("putting slots back to the website's words is a new version that keeps the rest", back.ok === true && back.version === 5 &&
  eq(back.record.slots, { "question:name.label": "Your full fictional name" }), back._text.slice(0, 300));
await kvSet("public_form_words:workshop-request", s1.record);
const afterRestore = await save(asSuper, "workshop-request", { title: "After a fictional restore" }, await asSuper("adminFormWording", { form: "workshop-request" }));
const kv6 = await versionsKv("workshop-request");
check("after a restore to version 1, the next save is version 6 and versions 1 to 5 are untouched", afterRestore.ok === true && afterRestore.version === 6 &&
  kv6.length === 6 && eq(kv6.slice(0, 4).map((x) => x.value), kv4.map((x) => x.value)), afterRestore._text.slice(0, 200));

/* ---------------------------------------------------------------- 7 · the signed read */
head("7 · What the website reads");
const pub = await signed("publicFormWording", {});
const wr = await kvGet("public_form_words:workshop-request"), pr = await kvGet("public_form_words:program-request");
check("the signed read is { ok, schema, forms } with one entry per form whose words were saved", eq(Object.keys(strip(pub)).sort(), ["forms", "ok", "schema"]) &&
  pub.schema === "bss.form-wording/1" && eq(Object.keys(pub.forms).sort(), ["program-request", "workshop-request"]), pub._text.slice(0, 300));
check("each entry is exactly { version, sha256, slots }: the overrides only, their digest the SHA-256 of their canonical JSON",
  eq(pub.forms["workshop-request"], { version: 6, sha256: sha(wr.slots), slots: wr.slots }) && eq(pub.forms["program-request"], { version: 1, sha256: sha(pr.slots), slots: pr.slots }) &&
  pub.forms["workshop-request"].slots.title === "After a fictional restore" && !("question:topics.option:housing.label" in pub.forms["workshop-request"].slots));
check("nothing about who saved them crosses", !pub._text.includes("@") && !pub._text.includes("savedBy"));
const allBack = await save(asSuper, "program-request", { "question:idea.label": "" }, await asSuper("adminFormWording", { form: "program-request" }));
const pub2 = await signed("publicFormWording", {});
check("a form whose words are all put back is still listed, with no slots, so the website drops what it had", allBack.ok === true &&
  eq(pub2.forms["program-request"], { version: 2, sha256: sha({}), slots: {} }), pub2._text.slice(0, 300));
const direct = await ROUTES.publicFormWording.run({ body: {}, rawBody: '{"action":"publicFormWording"}',
  req: new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json" }, body: '{"action":"publicFormWording"}' }) });
check("the handler itself, called with no signature, answers \"Unknown action.\"", JSON.stringify(direct) === JSON.stringify({ ok: false, error: "Unknown action." }));

/* ---------------------------------------------------------------- 8 · the Mock */
head("8 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const GATE = '      if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors", "This page is for directors.") });';
const A = appSrc.indexOf('      if (action === "adminFormWording" || action === "adminSaveFormWording") {');
const B = appSrc.indexOf("      /* ------------------------------------------------- SIGN-IN SETTINGS (Mock half)", A);
const C0 = appSrc.indexOf("  var MOCK_WS_CAPS = ["), C1 = appSrc.indexOf("  /* The lazy half of the image purge.", C0);
const F0 = appSrc.indexOf("    function mockFingerprint(text) {"), F1 = appSrc.indexOf("\n    }\n", F0) + 7;
const gateAt = appSrc.indexOf(GATE);
check("the Mock's form-wording block is found, below the director line, with its catalog", A !== -1 && B > A && gateAt !== -1 && gateAt < A && C0 !== -1 && C1 > C0 && F0 !== -1);
const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const copy = (v) => JSON.parse(JSON.stringify(v));
const dispatch = new Function("fmt", "store", "put", "action", "p", "s", "rec", "u", "done",
  appSrc.slice(C0, C1) + appSrc.slice(F0, F1) + "\n" + GATE + "\n" + appSrc.slice(A, B) + "\nreturn done({ ok: false, error: 'not cut' });");
const catalog = new Function(appSrc.slice(C0, C1) + "\nreturn { caps: MOCK_WS_CAPS, grants: mockWsGrants };")();
check("Mock: its catalog is the server's, line for line", eq(catalog.caps, PUBLIC_SITE_CAPS), "MOCK_WS_CAPS and PUBLIC_SITE_CAPS differ");
check("Mock: a member's hand-stored wording line is dropped, and super admins hold the wildcard", !catalog.grants("member", { roles: { member: { add: ["forms.words:workshop-request"] } } }).includes("forms.words:workshop-request") &&
  catalog.grants("super", null).includes("forms.words:*"));
const MB = { form: "workshop-request", version: 3, sha256: "f".repeat(64), slots: copy(WORKSHOP.slots), receivedAt: "2030-01-01T00:00:00.000Z" };
let mockState = { users: { [SUPER]: { tier: "super", admin: true }, [SUPER2]: { tier: "super", admin: true }, [DIR]: { tier: "director", admin: true }, [MEM]: { tier: "member" } },
  formWordBases: { "workshop-request": MB } };
const mock = (u) => (action, p) => new Promise((resolve) => {
  const s = copy(mockState);
  dispatch(fmt, () => copy(mockState), (next) => { mockState = copy(next); }, action, copy(p), s, s.users[u], u, resolve);
});
const msave = (u, changes, st) => mock(u)("adminSaveFormWording", { form: "workshop-request", expectedVersion: st.version, baseSha256: st.baseSha256, changes });
const keys = (o) => JSON.stringify(Object.keys(o || {}).filter((k) => k !== "_log" && k !== "_status" && k !== "_text").sort());
const mm = [await mock(MEM)("adminFormWording", {}), await mock(MEM)("adminSaveFormWording", { form: "workshop-request" })];
const md = [await mock(DIR)("adminFormWording", {}), await mock(DIR)("adminFormWording", { form: "workshop-request" }), await msave(DIR, { title: "x" }, { version: 0, baseSha256: MB.sha256 })];
check("Mock: a member is refused as directors-only; an unticked director has no forms and is refused in the server's words",
  mm.every((x) => x.error === DIRECTORS) && md[0].noAccess === true && md[1].error === NOT_YOURS_OPEN && md[2].error === NOT_YOURS && !mockState.formWords, JSON.stringify([mm, md]));
mockState.publicsite_permissions = { version: 1, roles: { director: { add: ["forms.words:workshop-request"], remove: [] } }, firstName: true, history: [] };
const ml = await mock(DIR)("adminFormWording", {}), mst0 = await mock(DIR)("adminFormWording", { form: "workshop-request" });
check("Mock: ticked, the director lists that form only, with the server's list-row and state shapes", ml.forms.map((f) => f.form).join() === "workshop-request" &&
  keys(ml.forms[0]) === keys(lSup.forms[0]) && keys(mst0) === keys(st0) && mst0.record === null, JSON.stringify([ml, keys(mst0), keys(st0)]));
let same8 = 0;
const differs = [];
const srvCur = await asSuper("adminFormWording", { form: "workshop-request" });
for (const [what, changes] of BAD_SAVES) {
  const a = await save(asSuper, "workshop-request", changes, srvCur), b = await msave(SUPER, changes, mst0);
  if (a.ok === false && b.ok === false && a.at === b.at && a.error === b.error) same8++; else differs.push(`${what}: ${a._text} vs ${JSON.stringify(b)}`);
}
check(`Mock: each of the ${BAD_SAVES.length} refused saves is refused naming the same slot in the same words`, same8 === BAD_SAVES.length && !mockState.formWords, differs.join("\n         "));
const m1 = await msave(DIR, { "question:name.label": "  Your full fictional name ", title: "Fictional Workshop Form" }, mst0);
check("Mock: the first save is version 1 with the server's answer, record and version-summary shapes and the same slots", m1.ok === true && m1.version === 1 &&
  keys(m1) === keys(s1) && keys(m1.record) === keys(s1.record) && keys(m1.versions[0]) === keys(s1.versions[0]) && eq(m1.record.slots, s1.record.slots) &&
  /^[0-9a-f]{64}$/.test(m1.record.sha256), [keys(m1), keys(s1), keys(m1.record), keys(s1.record)].join(" "));
check("Mock: its edit-log entry reads as the server's", m1._log && m1._log.summary === "Wording of the website's workshop-request form saved as version 1." &&
  m1._log.target === "public_form_words:workshop-request");
const m2 = await msave(SUPER2, { "confirmation.title": "Fictional thank you" }, m1), mstale = await msave(SUPER, { title: "Stale" }, m1);
check("Mock: a save against an older version is refused in the server's words with the current state", m2.ok === true && mstale.ok === false &&
  mstale.error === stale.error && mstale.version === 2 && eq(mstale.record.slots, m2.record.slots));
const mbase = await msave(SUPER, { title: "Old base" }, { version: 2, baseSha256: "0".repeat(64) });
check("Mock: a save against another base is refused the same way", mbase.ok === false && mbase.error === stale.error);
const msame = await msave(SUPER, { "confirmation.title": "Fictional thank you" }, m2);
check("Mock: a change that changes nothing is refused in the server's words", msame.ok === false && msame.error === same.error);
check("Mock: versions 1 and 2 kept, version 1 unchanged", mockState.formWordVersions["workshop-request"].map((v) => v.version).join() === "1,2" &&
  eq(mockState.formWordVersions["workshop-request"][0], m1.record));
const mEarlier = await mock(SUPER)("adminFormWording", { form: "workshop-request", version: 1 }), mNope = await mock(SUPER)("adminFormWording", { form: "workshop-request", version: 99 });
check("Mock: an earlier version opens whole, and a missing one is refused in the server's words", mEarlier.ok === true && eq(mEarlier.earlier, m1.record) && mNope.error === nope.error);
const mNoBase = await mock(SUPER)("adminSaveFormWording", { form: "email-list", expectedVersion: 0, baseSha256: "", changes: { title: "x" } });
const sNoBase = await asSuper("adminSaveFormWording", { form: "email-list", expectedVersion: 0, baseSha256: "", changes: { title: "x" } });
check("Mock: a form the website has not sent is refused in the server's words", mNoBase.ok === false && mNoBase.error === sNoBase.error && /has not sent this form/.test(sNoBase.error));

/* ---------------------------------------------------------------- 9 · the website's write */
head("9 · The website saves words for its own switch holders");
/* The website names the saver by the subject the sign-in note carried, and a subject is permanent once set,
   so this section's people are born with theirs: a super admin, a director, a member, a director switched
   off, and a director still to choose a password. */
const W_SUPER = "fw-wsuper@example.org", W_DIR = "fw-wdirector@example.org", W_MEM = "fw-wmember@example.org";
const GHOST = "fw-ghost@example.org", MUSTY = "fw-musty@example.org";
for (const [u, name, tier, active, mustChange, s] of [
  [W_SUPER, "Wren Fictional", "super", true, false, "fw-subject-wsuper"],
  [W_DIR, "Wade Fictional", "director", true, false, "fw-subject-wdirector"],
  [W_MEM, "Wyn Fictional", "member", true, false, "fw-subject-wmember"],
  [GHOST, "Gone Fictional", "director", false, false, "fw-subject-ghost"],
  [MUSTY, "New Fictional", "director", true, true, "fw-subject-musty"],
]) await sql`INSERT INTO people (username, name, tier, active, must_change, profile, subject) VALUES (${u}, ${name}, ${tier}, ${active}, ${mustChange}, '{}'::jsonb, ${s})`;
const wsState = (form) => asSuper("adminFormWording", { form });
const wsave = (actor, form, changes, st) => signed("publicSaveFormWording", { form, actor, expectedVersion: st.version, baseSha256: st.baseSha256, changes });
const wUnsigned = await post("publicSaveFormWording", { form: "workshop-request", actor: "fw-subject-wdirector", expectedVersion: 0, baseSha256: "", changes: { title: "x" } });
check("unsigned, the website's save answers exactly like an unknown action", wUnsigned.ok === false && wUnsigned.error === unknown.error, wUnsigned._text);
const wNobody = await wsave("fw-subject-nobody", "workshop-request", { title: "Nobody's title" }, await wsState("workshop-request"));
check("a subject nobody here has is refused in the not-yours words", wNobody.ok === false && wNobody.error === NOT_YOURS, wNobody._text);
await setPerms([]);
const wEarly = await wsave("fw-subject-wdirector", "workshop-request", { title: "Too soon" }, await wsState("workshop-request"));
check("a director without the form's open-and-close line is refused", wEarly.ok === false && wEarly.error === NOT_YOURS, wEarly._text);
await setPerms(["forms.switch:workshop-request"]);
const wMemDoor = await wsave("fw-subject-wmember", "workshop-request", { title: "A member's title" }, await wsState("workshop-request"));
check("a member is refused, signed call or not", wMemDoor.ok === false && wMemDoor.error === NOT_YOURS, wMemDoor._text);
const wGhostDoor = await wsave("fw-subject-ghost", "workshop-request", { title: "A ghost's title" }, await wsState("workshop-request"));
check("a director switched off here is refused, tick or not", wGhostDoor.ok === false && wGhostDoor.error === NOT_YOURS, wGhostDoor._text);
const wMustyDoor = await wsave("fw-subject-musty", "workshop-request", { title: "Too soon" }, await wsState("workshop-request"));
check("a director still to choose a password is refused", wMustyDoor.ok === false && wMustyDoor.error === NOT_YOURS, wMustyDoor._text);
const wstDoor = await wsState("workshop-request");
const wSaved = await wsave("fw-subject-wdirector", "workshop-request", { title: "Fictional Workshop Form, Staff Page" }, wstDoor);
const wState = await wsState("workshop-request");
check("with the line ticked, the director's save through the website lands as the next version, saved by them",
  wSaved.ok === true && wSaved.version === wstDoor.version + 1 && wState.record.savedBy === W_DIR && wState.record.slots.title === "Fictional Workshop Form, Staff Page", wSaved._text);
check("the website's own answer names no saver: no record and no history crosses",
  !("record" in wSaved) && !("versions" in wSaved) && !JSON.stringify(wSaved).includes(W_DIR), wSaved._text);
check("the save is the audit trail: the version history names the director as its saver", wState.versions?.[0]?.version === wSaved.version && wState.versions[0].savedBy === W_DIR, JSON.stringify(wState.versions?.[0]));
const wReadBack = await signed("publicFormWording", {});
check("the website reads the change back like any other", wReadBack.forms?.["workshop-request"]?.slots?.title === "Fictional Workshop Form, Staff Page", wReadBack._text);
const wOtherForm = await wsave("fw-subject-wdirector", "program-request", { title: "Not theirs" }, await wsState("program-request"));
check("the same director is refused for a form whose line they do not hold", wOtherForm.ok === false && wOtherForm.error === NOT_YOURS, wOtherForm._text);
const wStaleDoor = await wsave("fw-subject-wdirector", "workshop-request", { title: "Stale again" }, wstDoor);
check("a save against the version before it is refused as stale, with the current state", wStaleDoor.ok === false && wStaleDoor.error === stale.error && wStaleDoor.version === wSaved.version, wStaleDoor._text);
const wBadSlot = await wsave("fw-subject-wdirector", "workshop-request", { "question:nope.label": "Nope" }, await wsState("workshop-request"));
check("a slot the base does not list is refused, naming it", wBadSlot.ok === false && wBadSlot.at === "question:nope.label", wBadSlot._text);
const wHistory = await asSuper("adminFormWording", { form: "workshop-request", version: wSaved.version });
check("the version the website saved opens in the editor's history, whole", wHistory.ok === true && eq(wHistory.earlier, wState.record), wHistory._text);
await setPerms(["forms.words:workshop-request"]);
const wWordsDoor = await wsave("fw-subject-wdirector", "workshop-request", { title: "Wrong door" }, await wsState("workshop-request"));
check("the wording line alone does not open the website's door", wWordsDoor.ok === false && wWordsDoor.error === NOT_YOURS, wWordsDoor._text);
const pstDoor = await wsState("program-request");
const wSuperDoor = await wsave("fw-subject-wsuper", "program-request", { title: "Fictional Program Form, Staff Page" }, pstDoor);
const pState = await wsState("program-request");
check("a super admin's subject holds the wildcard and may save any form through the website", wSuperDoor.ok === true && pState.record.savedBy === W_SUPER, wSuperDoor._text);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
