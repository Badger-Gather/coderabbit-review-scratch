/* ops/suite_public_editpaths.mjs — WHERE THE PUBLIC WEBSITE'S WORDS AND PICTURES ARE EDITED.
 *
 * badgersupports.org shows records it reads from Connect. For each kind, this suite drives the real editor action
 * through the function's own entry point, as a signed-in fictional caller, and then reads the signed export the
 * website reads. Each numbered section proves five things about one path:
 *   · the edit — the action a screen calls changes the words or the picture;
 *   · the refusal — a caller below the action's tier, or with no session, is refused and nothing changes;
 *   · stale work — a save made against an older copy is refused and nothing changes;
 *   · identity — the public id is the same before and after the edit;
 *   · refresh — the next signed read carries the change, and its version moves.
 * Each proven path also lists its routes exactly, so the day another is added this suite fails and the path has to be
 * looked at again.
 *
 *   1 · team words        saveMyBio, user tier, writes only the caller's own profile
 *   2 · team presentation adminSavePublicTeamDisplay, super tier, version and role checks
 *   3 · portraits         setPhoto, user tier, own account only; the export's photo address changes with the picture
 *  3b · names             adminSavePerson, admin tier; a renamed person keeps their id, slug and photo address
 *   4 · events            adminSaveEvent, admin tier, baseRev
 *   5 · resources         adminSaveResource, admin tier, per-field base
 *   6 · Wall of Support   adminSetWallNote moderates; it never changes a note's words
 *   7 · alumni            adminSaveAlumniHistory, super tier, expected revision; publicAlumniHistory is the export
 *   8 · form wording      adminSaveFormWording, admin tier with the form's ticked line, expected version and base;
 *                         publicFormDefinitions is the website's base and publicFormWording the export
 *   9 · legal wording     adminPublishLegalDocument, super tier and expected version; publicLegalDocuments is
 *                         the export, and publicFormIngest keeps an agreement only to the current version and fingerprint
 *  10 · receipts          adminSaveHiringSettings, super tier, keeps each version of the receipt words; publicReceipt
 *                         answers only the two application forms, and the queued receipt names the version it was
 *                         rendered from and the website's template name, and keeps both when the words change
 *
 *   node ops/suite_public_editpaths.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres (BSI_LOCAL_DB); no
 * network. Every person, record and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
process.env.MAIL_TRANSPORT_KEY = "suite-editpaths-transport-key-not-for-live";
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_public_editpaths: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_public_editpaths"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nWhere the public website's words and pictures are edited — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet, kvGet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { saveEvent, eventRev } = await imp("netlify/lib/evstore.mjs");
const { readTypes } = await imp("netlify/actions/events.mjs");
const { digest } = await imp("netlify/lib/merge.mjs");
const { DAY_FMT } = await imp("netlify/actions/spill.mjs");
const { fileWallNote } = await imp("netlify/actions/suggestions.mjs");
const { ensureHiringReceipt } = await imp("netlify/actions/hiring.mjs");
const { HIRING_SETTINGS_DEFAULTS, receiptWordsSha } = await imp("netlify/lib/hiring-lifecycle.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;

/* ---------------------------------------------------------------- callers */
const SUPER = "edit-super@example.org", DIR = "edit-director@example.org";
const MEM = "edit-member@example.org", OTHER = "edit-other@example.org";
const person = (u, name, tier, profile) =>
  sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;
await person(SUPER, "Sasha Fictional", "super", { internalTitle: "Fictional Chair" });
await person(DIR, "Dana Fictional", "director", { internalTitle: "Fictional Director" });
await person(MEM, "Mika Fictional", "member", { internalTitle: "Fictional Coordinator", bio: "First fictional paragraph." });
await person(OTHER, "Ola Fictional", "member", { internalTitle: "Fictional Volunteer Lead", bio: "Other fictional words." });

async function post(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { ok: false, error: text }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [DIR, "director"], [MEM, "member"], [OTHER, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, JSON.stringify(agreed));
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const asSuper = as(SUPER), asDir = as(DIR), asMem = as(MEM), asOther = as(OTHER);
const anon = (action, body) => post(action, body, "");
const SESSION_END = "Your session ended. Sign in to continue.";
const DIRECTORS = "This page is for directors.";
const SUPER_ONLY = "This is a super admin job.";

/* ---------------------------------------------------------------- the website's signed read */
const KEY_ID = "suite-editpaths", SECRET = "suite-editpaths-key-not-a-secret-anywhere-01";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  return res.json();
}
const teamOf = async (name) => ((await signed("publicTeam")).people || []).find((p) => p.name === name) || null;

/* ---------------------------------------------------------------- 1 · team words */
head("1 · Team words — My Account › biography (saveMyBio, user tier)");
{
  const before = await teamOf("Mika Fictional");
  check("the member is on the team export with a public id and their stored words", !!before && /^p[0-9a-f]{24}$/.test(before.id) &&
    before.bio[0] === "First fictional paragraph.", JSON.stringify(before));
  const signedOut = await anon("saveMyBio", { bio: "Signed-out words." });
  check("signed out, the save is refused as a lost session", signedOut.ok === false && signedOut.error === SESSION_END, JSON.stringify(signedOut));
  const saved = await asMem("saveMyBio", { bio: "Second fictional paragraph.\n\nThird fictional paragraph." });
  check("the member saves their own biography", saved.ok === true, JSON.stringify(saved));
  const forged = await asOther("saveMyBio", { bio: "Words aimed at someone else.", username: MEM, u: MEM });
  check("another member naming them in the body saves only to their own account", forged.ok === true);
  const after = await teamOf("Mika Fictional"), other = await teamOf("Ola Fictional");
  check("the next signed read carries the new paragraphs, under the same public id", !!after && after.id === before.id &&
    JSON.stringify(after.bio) === JSON.stringify(["Second fictional paragraph.", "Third fictional paragraph."]), JSON.stringify(after));
  check("…and the forged save landed on the caller's own entry, not the member's", other && other.bio[0] === "Words aimed at someone else." &&
    !after.bio.includes("Words aimed at someone else."));
  check("the public slug stays when the words change", !!before.slug && after.slug === before.slug, `${before.slug} → ${after.slug}`);
}

/* ---------------------------------------------------------------- 2 · team presentation */
head("2 · Team presentation — Resources › Public Website › Team Display (super tier)");
{
  const list = await asSuper("adminPublicTeamDisplay", {});
  const row = (list.people || []).find((p) => p.name === "Mika Fictional");
  check("a super admin reads the display list with the same opaque id the export uses", !!row && row.id === (await teamOf("Mika Fictional")).id, JSON.stringify(list).slice(0, 200));
  const body = (over = {}) => ({ id: row.id, expectedName: row.name, expectedRoleVersion: row.sourceRoleVersion, expectedVersion: row.display.version,
    display: { title: "Fictional Outreach Lead", group: "", order: null }, ...over });
  const dirTry = await asDir("adminSavePublicTeamDisplay", body());
  check("a director is refused by the router", dirTry.ok === false && dirTry.error === SUPER_ONLY, JSON.stringify(dirTry));
  const memTry = await asMem("adminSavePublicTeamDisplay", body());
  check("the member themself is refused", memTry.ok === false && memTry.error === DIRECTORS, JSON.stringify(memTry));
  const stale = await asSuper("adminSavePublicTeamDisplay", body({ expectedVersion: row.display.version + 1 }));
  check("a save against another display version is refused in words", stale.ok === false && /Somebody else changed it/.test(stale.error || ""), JSON.stringify(stale));
  const roleMoved = await asSuper("adminSavePublicTeamDisplay", body({ expectedRoleVersion: "0".repeat(32) }));
  check("a save made before the person's role changed is refused", roleMoved.ok === false && /role changed/.test(roleMoved.error || ""), JSON.stringify(roleMoved));
  check("…and none of the refusals changed the export", (await teamOf("Mika Fictional")).title === "Fictional Coordinator");
  const saved = await asSuper("adminSavePublicTeamDisplay", body());
  check("a super admin saves the public title, and the display version moves by one", saved.ok === true && saved.display.version === row.display.version + 1, JSON.stringify(saved));
  const after = await teamOf("Mika Fictional");
  check("the next signed read shows the title under the same id", after.title === "Fictional Outreach Lead" && after.id === row.id, JSON.stringify(after));
  const again = await asSuper("adminSavePublicTeamDisplay", body());
  check("replaying the first save with its old version is refused", again.ok === false && /Somebody else changed it/.test(again.error || ""));
}

/* ---------------------------------------------------------------- 3 · portraits */
head("3 · Portraits — My Account › Add Photo (setPhoto, user tier)");
{
  const THUMB_A = "data:image/jpeg;base64," + "QUFB".repeat(100), LARGE_A = "data:image/jpeg;base64," + "QUFB".repeat(2000);
  const THUMB_B = "data:image/jpeg;base64," + "QkJC".repeat(100), LARGE_B = "data:image/jpeg;base64," + "QkJC".repeat(2000);
  const signedOut = await anon("setPhoto", { dataUrl: THUMB_A, portrait: LARGE_A });
  check("signed out, the upload is refused and stores nothing", signedOut.error === SESSION_END && (await kvGet(`photo:${MEM}`, null)) === null);
  const first = await asMem("setPhoto", { dataUrl: THUMB_A, portrait: LARGE_A });
  const a = await teamOf("Mika Fictional");
  check("the member uploads a portrait and the export gives an address under their public id", first.ok === true && !!a.photo &&
    a.photo.url.startsWith(`https://home.badgersupports.org/p/${a.id}?v=`), JSON.stringify(a.photo));
  const bad = await asMem("setPhoto", { dataUrl: THUMB_B, portrait: "data:image/svg+xml;base64,PHN2Zz4=" });
  check("a portrait that is not a picture is refused and the stored one stays", bad.ok === false && (await kvGet(`portrait:${MEM}`, "")) === LARGE_A);
  await asOther("setPhoto", { dataUrl: THUMB_B, portrait: LARGE_B, username: MEM });
  check("another member naming them uploads only to their own account", (await kvGet(`portrait:${MEM}`, "")) === LARGE_A && (await kvGet(`portrait:${OTHER}`, "")) === LARGE_B);
  await asMem("setPhoto", { dataUrl: THUMB_B, portrait: LARGE_B });
  const b = await teamOf("Mika Fictional");
  check("a new picture changes the address's version and keeps the id", b.photo && b.photo.url !== a.photo.url && b.id === a.id, `${a.photo.url} → ${b.photo && b.photo.url}`);
  const { teamPhoto } = await imp("netlify/actions/public.mjs");
  const got = await teamPhoto(`/p/${b.id}`, "GET");
  const bytes = Buffer.from(await got.arrayBuffer());
  check("GET /p/<id> serves the new portrait's bytes", got.status === 200 && bytes.equals(Buffer.from(LARGE_B.split(",")[1], "base64")), String(got.status));
}

/* ---------------------------------------------------------------- 3b · a renamed person keeps their id */
head("3b · Names — Admin › People › the person (adminSavePerson, admin tier)");
{
  const before = await teamOf("Mika Fictional");
  const memTry = await asMem("adminSavePerson", { username: MEM, fields: { name: "Mika Renamed" } });
  check("a member is refused by the router", memTry.ok === false && memTry.error === DIRECTORS, JSON.stringify(memTry));
  const saved = await asDir("adminSavePerson", { username: MEM, fields: { name: "Mika Renamed Fictional" } });
  const after = await teamOf("Mika Renamed Fictional");
  check("a director renames the person, and the next signed read shows the new name", saved.ok === true && !!after, JSON.stringify(saved).slice(0, 200));
  check("…under the same public id, slug and photo address", !!after && after.id === before.id && after.slug === before.slug &&
    after.photo && after.photo.url === before.photo.url, JSON.stringify({ before: [before.id, before.slug], after: after && [after.id, after.slug] }));
}

/* ---------------------------------------------------------------- 4 · events */
head("4 · Events — Admin › Events (adminSaveEvent, admin tier)");
{
  const today = DAY_FMT.format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10);
  const type = (await readTypes()).find((t) => !t.hidden).id;
  const base = { id: "edit-ev-1", name: "Fictional Study Night", status: "published", type, scope: "whole", date, start: "18:00", end: "19:00", location: "Fictional Room 3" };
  await saveEvent(base);
  const pub = (await asDir("adminPublicPublication", {})).publication;
  const ticked = await asDir("adminSavePublicPublication", { expectedVersion: pub.version, approvedIds: [], eventTypes: [type], weeklyGroups: false });
  check("setup: a director ticks the event's type for the website", ticked.ok === true, JSON.stringify(ticked));
  const r1 = await signed("publicEvents");
  const e1 = (r1.events || []).find((e) => e.id === "edit-ev-1");
  check("the event is on the export under its own id", !!e1 && e1.title === "Fictional Study Night", JSON.stringify(r1).slice(0, 200));
  const loaded = (await sql`SELECT data FROM events WHERE id = 'edit-ev-1'`)[0].data, rev = eventRev(loaded);
  const edit = (over = {}) => ({ event: { ...loaded, name: "Fictional Study Night, Renamed", ...over }, baseRev: rev });
  const memTry = await asMem("adminSaveEvent", edit());
  check("a member is refused by the router", memTry.ok === false && memTry.error === DIRECTORS, JSON.stringify(memTry));
  const saved = await asDir("adminSaveEvent", edit());
  check("a director renames the event", saved.ok === true, JSON.stringify(saved).slice(0, 300));
  const stale = await asDir("adminSaveEvent", edit({ name: "Fictional Stale Rename" }));
  check("a second save from the same loaded copy is refused, and the current record goes back with it", stale.ok === false && !!stale.current &&
    (await sql`SELECT data FROM events WHERE id = 'edit-ev-1'`)[0].data.name === "Fictional Study Night, Renamed", JSON.stringify(stale).slice(0, 300));
  const r2 = await signed("publicEvents", { since: r1.version });
  const e2 = (r2.events || []).find((e) => e.id === "edit-ev-1");
  check("the next signed read, sent the old version, is not `unchanged` and carries the new title under the same id",
    r2.unchanged === false && r2.version !== r1.version && !!e2 && e2.title === "Fictional Study Night, Renamed", JSON.stringify(e2));
  const r3 = await signed("publicEvents", { since: r2.version });
  check("a read sent the current version answers `unchanged`", r3.unchanged === true && !r3.events);
}

/* ---------------------------------------------------------------- 5 · resources */
head("5 · Resources — Admin › Resources (adminSaveResource, admin tier)");
{
  await kvSet("resources", { items: [{ id: "edit-r1", name: "Fictional Pantry", what: "Free fictional groceries.", url: "https://example.org/pantry", cats: ["food"], approved: true }] });
  const pub = (await asDir("adminPublicPublication", {})).publication;
  await asDir("adminSavePublicPublication", { expectedVersion: pub.version, approvedIds: ["edit-r1"], eventTypes: pub.eventTypes, weeklyGroups: false });
  const x1 = await signed("publicResourceExport");
  const r1 = (x1.resources || []).find((r) => r.id === "edit-r1");
  check("the approved resource is on the export with a revision", !!r1 && !!r1.revision, JSON.stringify(x1).slice(0, 200));
  const body = (value, words) => ({ id: "edit-r1", fields: { what: { base: digest(words), value } } });
  const memTry = await asMem("adminSaveResource", body("Member words.", "Free fictional groceries."));
  check("a member is refused by the router", memTry.ok === false && memTry.error === DIRECTORS, JSON.stringify(memTry));
  const saved = await asDir("adminSaveResource", body("Free fictional groceries, every weekday.", "Free fictional groceries."));
  check("a director changes the description", saved.ok === true, JSON.stringify(saved).slice(0, 300));
  const stale = await asDir("adminSaveResource", body("A stale description.", "Free fictional groceries."));
  check("a save whose base is the old words is refused as a conflict and saves nothing", stale.ok === false && !!stale.conflicts &&
    !JSON.stringify(await signed("publicResourceExport")).includes("A stale description."), JSON.stringify(stale).slice(0, 300));
  const x2 = await signed("publicResourceExport", { since: x1.catalogVersion });
  const r2 = (x2.resources || []).find((r) => r.id === "edit-r1");
  check("the next signed read carries the new words under the same id, with a new revision and catalog version",
    x2.unchanged === false && !!r2 && r2.revision !== r1.revision && x2.catalogVersion !== x1.catalogVersion &&
    JSON.stringify(r2).includes("every weekday"), JSON.stringify(r2));
}

/* ---------------------------------------------------------------- 6 · Wall of Support */
head("6 · Wall of Support — Admin › Wall Notes moderates and never edits");
{
  await fileWallNote("edit-wall-0001", "A fictional note of thanks.");
  const id = (await sql`SELECT id FROM wall_of_support_notes ORDER BY id DESC LIMIT 1`)[0].id;
  const memTry = await asMem("adminSetWallNote", { id, status: "approved" });
  check("a member is refused by the router", memTry.ok === false && memTry.error === DIRECTORS, JSON.stringify(memTry));
  const ok1 = await asDir("adminSetWallNote", { id, status: "approved", text: "Words a director typed in." });
  const notes = (await signed("publicWallNotes")).notes || [];
  check("a director approves it, and the export shows it as w<id> with its original words", ok1.ok === true &&
    notes.some((n) => n.id === `w${id}` && n.text === "A fictional note of thanks."), JSON.stringify(notes));
  check("GAP: a `text` sent with the moderation is ignored — no Connect action changes a note's words",
    !notes.some((n) => n.text === "Words a director typed in."));
  await asDir("adminSetWallNote", { id, status: "rejected" });
  check("rejecting it takes it off the next signed read", !((await signed("publicWallNotes")).notes || []).some((n) => n.id === `w${id}`));
}

/* ---------------------------------------------------------------- 7 · alumni */
const names = Object.keys(ROUTES);
head("7 · Alumni — Admin › Content › Alumni (super tier)");
{
  /* The three alumni routes are the whole of it: a new one fails here and is read before this is called proven. */
  check("the alumni routes are exactly the editor's read, its save and the website's signed read", names.filter((n) => /alum/i.test(n)).sort().join() ===
    "adminAlumniHistory,adminSaveAlumniHistory,publicAlumniHistory" && ROUTES.adminSaveAlumniHistory.tier === "super", names.filter((n) => /alum/i.test(n)).join(", "));
  const groups = (heading, name) => [{ id: "g-edit-1", heading, organization: "BSS", people: [{ id: "a-edit-1", name, years: "2020–2022", titles: ["Fictional Chair"] }] }];
  const first = await asSuper("adminSaveAlumniHistory", { expectedRevision: "", groups: groups("Fictional Board", "Rowan Fictional") });
  const before = await signed("publicAlumniHistory");
  check("a super admin saves the list and the signed read carries it", first.ok === true && before.revision === first.revision &&
    before.groups[0].people[0].name === "Rowan Fictional", JSON.stringify(before).slice(0, 200));
  const dirTry = await asDir("adminSaveAlumniHistory", { expectedRevision: first.revision, groups: groups("Fictional Board", "Director's Words") });
  const memTry = await asMem("adminSaveAlumniHistory", { expectedRevision: first.revision, groups: groups("Fictional Board", "Member's Words") });
  const anonTry = await anon("adminSaveAlumniHistory", { expectedRevision: first.revision, groups: groups("Fictional Board", "Nobody's Words") });
  check("a director, a member and a signed-out caller are refused, and nothing changes", dirTry.error === SUPER_ONLY && memTry.error === DIRECTORS &&
    anonTry.error === SESSION_END && (await signed("publicAlumniHistory")).revision === first.revision, JSON.stringify([dirTry, memTry, anonTry]));
  const saved = await asSuper("adminSaveAlumniHistory", { expectedRevision: first.revision, groups: groups("Fictional Board, Renamed", "Rowan Fictional-Renamed") });
  const stale = await asSuper("adminSaveAlumniHistory", { expectedRevision: first.revision, groups: groups("Fictional Stale Board", "Stale Words") });
  check("a save against the older revision is refused with the current record", saved.ok === true && stale.ok === false && stale.revision === saved.revision &&
    stale.record.groups[0].heading === "Fictional Board, Renamed", JSON.stringify(stale).slice(0, 200));
  const after = await signed("publicAlumniHistory");
  check("the next signed read carries the change under the same group and person ids, with a new revision", after.revision === saved.revision &&
    after.revision !== before.revision && after.groups[0].id === before.groups[0].id && after.groups[0].people[0].id === before.groups[0].people[0].id &&
    after.groups[0].heading === "Fictional Board, Renamed" && after.groups[0].people[0].name === "Rowan Fictional-Renamed", JSON.stringify(after).slice(0, 200));
}
/* ---------------------------------------------------------------- 8 · form wording */
head("8 · Website form wording — Admin › Website Forms › Form Wording (admin tier, ticked per form)");
{
  /* The Website Forms screen's routes take in answers, files, decisions, cycles and permissions. The list is written
     out so that a new route there fails this check and is read before it is called proven. */
  const { publicSiteRoutes } = await imp("netlify/actions/publicsite.mjs");
  const KNOWN = ["publicSsoAuthorize", "publicSsoToken", "publicSsoStatus", "publicFormIngest", "publicReceipt", "publicNotify", "publicFormFilePiece", "publicDeliveryDetail",
    "adminPublicSubmissions", "adminPublicSubmission", "adminPublicFile", "adminLinkPublicLetter", "adminSetPublicSubmission",
    "adminHiringCycles", "adminSaveHiringCycle", "adminActivateHiringCycle", "adminAssignHiringCycle", "adminSetHiringDefaultOwner", "adminPublicSitePermissions", "adminSetPublicSitePermissions"];
  const added = Object.keys(publicSiteRoutes).filter((n) => !KNOWN.includes(n));
  check("the website-forms routes are exactly the known intake, review, cycle and permission routes", !added.length, added.join(", "));
  /* The wording routes are the whole of it — the four form-wording routes, the website staff pages'
     signed save (publicSaveFormWording, read and proven in suite_form_wording.mjs section 9 when it was
     added, 3 December 2026) and the Status page's own save (adminSaveStatusWording, the CONNECT-STATUS
     amendment, 3 December 2026): a new one fails here and is read before this is called proven. */
  const wording = names.filter((n) => /definition|label|wording|question|placeholder|confirmation/i.test(n)).sort();
  check("the wording routes are exactly the website's base, the editor's read and save, the website's signed read and save, and the Status page's save",
    wording.join() === "adminFormWording,adminSaveFormWording,adminSaveStatusWording,publicFormDefinitions,publicFormWording,publicSaveFormWording" && ROUTES.adminSaveFormWording.tier === "admin" &&
    ROUTES.adminSaveStatusWording.tier === "super" &&
    ROUTES.publicFormDefinitions.tier === "public" && ROUTES.publicFormWording.tier === "public" && ROUTES.publicSaveFormWording.tier === "public", wording.join(", "));
  const slots = { title: "Fictional Workshop Form", "question:name.label": "Your fictional name", "question:topics.option:housing.label": "Fictional housing" };
  const sent = await signed("publicFormDefinitions", { forms: [{ id: "workshop-request", version: 1, slots }] });
  check("the website's signed definitions store the form's slots as the base", sent.ok === true && sent.forms[0].stored === "new", JSON.stringify(sent));
  const st = await asSuper("adminFormWording", { form: "workshop-request" });
  const body = (changes, over = {}) => ({ form: "workshop-request", expectedVersion: st.version, baseSha256: st.baseSha256, changes, ...over });
  const dirTry = await asDir("adminSaveFormWording", body({ title: "Director's words" }));
  const memTry = await asMem("adminSaveFormWording", body({ title: "Member's words" }));
  const anonTry = await anon("adminSaveFormWording", body({ title: "Nobody's words" }));
  check("an unticked director, a member and a signed-out caller are refused, and nothing changes", /not been given the wording/.test(dirTry.error || "") &&
    memTry.error === DIRECTORS && anonTry.error === SESSION_END && !Object.keys((await signed("publicFormWording")).forms || {}).length, JSON.stringify([dirTry, memTry, anonTry]));
  const first = await asSuper("adminSaveFormWording", body({ "question:name.label": "Your full fictional name" }));
  const before = await signed("publicFormWording");
  check("a super admin changes a label and the signed read carries it", first.ok === true && before.forms["workshop-request"].version === 1 &&
    before.forms["workshop-request"].slots["question:name.label"] === "Your full fictional name", JSON.stringify(before).slice(0, 200));
  const newSlot = await asSuper("adminSaveFormWording", body({ "question:new_q.label": "A new fictional question" }, { expectedVersion: first.version }));
  check("a slot the website did not send cannot be written, so no question or id is added or renamed", newSlot.ok === false && newSlot.at === "question:new_q.label", JSON.stringify(newSlot));
  const saved = await asSuper("adminSaveFormWording", body({ "question:topics.option:housing.label": "Fictional housing help" }, { expectedVersion: first.version }));
  const stale = await asSuper("adminSaveFormWording", body({ title: "Stale words" }, { expectedVersion: first.version }));
  check("a save against the older version is refused with the current words", saved.ok === true && stale.ok === false && stale.version === saved.version &&
    stale.record.slots["question:topics.option:housing.label"] === "Fictional housing help", JSON.stringify(stale).slice(0, 200));
  const after = await signed("publicFormWording");
  check("the next signed read carries the change under the same form and slot ids, with a new version and digest", after.forms["workshop-request"].version === 2 &&
    after.forms["workshop-request"].sha256 !== before.forms["workshop-request"].sha256 &&
    JSON.stringify(Object.keys(after.forms["workshop-request"].slots).sort()) === JSON.stringify(["question:name.label", "question:topics.option:housing.label"]),
    JSON.stringify(after).slice(0, 200));
}
head("9 · Website legal wording and acceptance — Admin › Content › Website Legal Documents (super tier)");
{
  check("Connect's own documents keep their own versioned editor (adminSaveNotice, admin tier)", ROUTES.adminSaveNotice && ROUTES.adminSaveNotice.tier === "admin");
  /* The three legal routes are the whole of it: a new one fails here and is read before this is called proven. */
  const legal = names.filter((n) => /legal|^public.*(notice|terms|privacy|policy|accept)/i.test(n)).sort();
  check("the website's legal routes are exactly the editor's read, its publish and the website's signed read", legal.join() ===
    "adminLegalDocuments,adminPublishLegalDocument,publicLegalDocuments" && ROUTES.adminPublishLegalDocument.tier === "super" &&
    ROUTES.publicLegalDocuments.tier === "public", legal.join(", "));
  const pub = (caller, words, expectedVersion, reason = "Fictional reason") =>
    caller("adminPublishLegalDocument", { doc: "privacy-policy", expectedVersion, title: "Fictional Privacy Policy", words, reason });
  const first = await pub(asSuper, "Fictional privacy words, one.", 0);
  const before = await signed("publicLegalDocuments");
  const doc0 = (before.documents || []).find((d) => d.id === "privacy-policy");
  check("a super admin publishes and the signed read carries the words and their fingerprint", first.ok === true && !!doc0 &&
    doc0.version === 1 && doc0.words === "Fictional privacy words, one." && doc0.sha256 === crypto.createHash("sha256").update("Fictional privacy words, one.").digest("hex"), JSON.stringify(before).slice(0, 200));
  const noReason = await pub(asSuper, "Fictional privacy words, two.", 1, "");
  const dirTry = await pub(asDir, "Director's words", 1), memTry = await pub(asMem, "Member's words", 1);
  const anonTry = await anon("adminPublishLegalDocument", { doc: "privacy-policy", expectedVersion: 1, title: "T", words: "Nobody's words", reason: "R" });
  check("a publish with no reason succeeds; a director, a member and a signed-out caller are refused, and their tries change nothing", noReason.ok === true &&
    dirTry.error === SUPER_ONLY && memTry.error === DIRECTORS && anonTry.error === SESSION_END &&
    (await signed("publicLegalDocuments")).documents.find((d) => d.id === "privacy-policy").version === 2, JSON.stringify([noReason, dirTry, memTry, anonTry]).slice(0, 300));
  const stale = await pub(asSuper, "Fictional stale words.", 1);
  check("a publish against the older version is refused with the current one", noReason.ok === true && stale.ok === false && stale.version === 2 &&
    stale.record.words === "Fictional privacy words, two.", JSON.stringify(stale).slice(0, 200));
  const after = (await signed("publicLegalDocuments")).documents.find((d) => d.id === "privacy-policy");
  check("the next signed read carries the change under the same id, with a new version and fingerprint", after.version === 2 && after.sha256 !== doc0.sha256 &&
    after.words === "Fictional privacy words, two.", JSON.stringify(after).slice(0, 200));
  const deliver = (ref, agreements) => signed("publicFormIngest", { ref, form: "workshop-request", formTitle: "Workshop request", version: 1,
    columns: [{ id: "name", label: "Name" }], answers: { name: "Quinn Fictional" }, receivedAt: new Date().toISOString(), agreements });
  const agreedOld = await deliver("edit-legal-0001", [{ doc: "privacy-policy", version: doc0.version, sha256: doc0.sha256 }]);
  const agreedNow = await deliver("edit-legal-0002", [{ doc: "privacy-policy", version: after.version, sha256: after.sha256 }]);
  const kept = await sql`SELECT ref, context FROM public_form_submissions WHERE ref IN ('edit-legal-0001', 'edit-legal-0002')`;
  check("an agreement to the replaced version is refused as out of date; one to the current version is kept with the answer",
    agreedOld.ok === false && agreedOld.outOfDate === true && agreedNow.ok === true && kept.length === 1 && kept[0].ref === "edit-legal-0002" &&
    kept[0].context?.agreements?.[0]?.version === after.version && kept[0].context?.agreements?.[0]?.sha256 === after.sha256, JSON.stringify([agreedOld, agreedNow, kept]).slice(0, 300));
}

/* ---------------------------------------------------------------- 10 · receipts */
head("10 · Application receipts — the words' versions, publicReceipt and the queued snapshot");
{
  const SUP = { u: SUPER, t: "super", a: true };
  const { hiringRoutes: H } = await imp("netlify/actions/hiring.mjs");
  const { publicSiteRoutes: P } = await imp("netlify/actions/publicsite.mjs");
  await kvSet("email_owner_accounts", [SUPER]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  const training = { id: "edit-training", name: "Fictional Training", date: "2030-02-01", start: "18:00", end: "19:00", where: "Fictional Room", status: "published", type: "training" };
  await sql`INSERT INTO events(id,data) VALUES(${training.id},${JSON.stringify(training)}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Fictional Cycle", reason: "Fictional", expectedVersion: 0 }, session: SUP });
  const cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application"], reason: "Fictional", expectedVersion: created.version }, session: SUP });
  let version = 0;
  const settings = async (over) => {
    const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: version, reason: "Fictional", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER, enabled: true, trainingEventId: training.id, reminderHours: 24, ...over } }, session: SUP });
    if (r.ok) version = r.settings.version;
    return r;
  };
  const s1 = await settings({ receiptSubject: "Fictional receipt subject one" });
  check("setup: a super admin saves the cycle's receipt words", s1.ok === true, JSON.stringify(s1).slice(0, 200));
  const ref = "edit-hiring-0001", to = `${ref}@example.org`;
  const app = (r, form) => sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,cycle_id)
    VALUES(${r},${form},'Fictional Form',${JSON.stringify([{ id: "email", label: "Email" }])}::jsonb,${JSON.stringify({ email: `${r}@example.org` })}::jsonb,'[]'::jsonb,${new Date().toISOString()},${cycle})`;
  await app(ref, "staff-application");
  await app("edit-other-0001", "contact-us");
  const other = await signed("publicReceipt", { ref: "edit-other-0001", form: "contact-us", to: "edit-other-0001@example.org" });
  check("a receipt for a form that is not an application is refused", other.ok === false, JSON.stringify(other));
  const wrongTo = await signed("publicReceipt", { ref, form: "staff-application", to: "someone-else@example.org" });
  check("a receipt whose address is not the stored answer is refused", wrongTo.ok === false);
  const handled = await signed("publicReceipt", { ref, form: "staff-application", to, template: "website-template-xyz", templateId: "website-template-xyz" });
  const rows = await sql`SELECT subject, body, html FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`;
  check("a good call is handled and queues one receipt rendered from the cycle's words", handled.ok === true && handled.stored === "handled" &&
    rows.length === 1 && rows[0].subject === "Fictional receipt subject one", JSON.stringify({ handled, rows: rows.map((r) => r.subject) }));
  const meta1 = (await sql`SELECT meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0].meta;
  check("the queued receipt names version 1 of the words, their hash and the website's template name", meta1.receiptVersion === 1 &&
    meta1.receiptSha256 === receiptWordsSha(s1.settings) && meta1.websiteTemplate === "website-template-xyz", JSON.stringify(meta1));
  const staleWords = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: version - 1, reason: "Fictional", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER, enabled: true, trainingEventId: training.id, reminderHours: 24, receiptSubject: "Fictional stale subject" } }, session: SUP });
  const dirWords = await asDir("adminSaveHiringSettings", { cycleId: cycle, expectedVersion: version, reason: "Fictional", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER, enabled: true, trainingEventId: training.id, reminderHours: 24, receiptSubject: "Fictional director subject" } });
  check("a stale save and a director's save of the words are refused, and keep no version", staleWords.ok === false && dirWords.ok === false && dirWords.error === SUPER_ONLY &&
    (await sql`SELECT count(*)::int AS n FROM kv WHERE key LIKE ${"ver:hiring-receipt:" + cycle + ":%"}`)[0].n === 1, JSON.stringify([staleWords, dirWords]));
  const s2 = await settings({ receiptSubject: "Fictional receipt subject two" });
  await ensureHiringReceipt(ref);
  const after = await sql`SELECT subject, body FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`;
  check("after the template changes, the queued receipt keeps its rendered words and no second one is queued", s2.ok === true &&
    after.length === 1 && after[0].subject === "Fictional receipt subject one" && after[0].body === rows[0].body, JSON.stringify(after.map((r) => r.subject)));
  const meta2 = (await sql`SELECT meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0].meta;
  const kept = (await sql`SELECT value FROM kv WHERE key LIKE ${"ver:hiring-receipt:" + cycle + ":%"} ORDER BY key`).map((r) => r.value);
  check("the changed words are version 2 beside version 1; the queued receipt still names version 1 and its words", meta2.receiptVersion === 1 &&
    kept.length === 2 && kept[0].version === 1 && kept[0].subject === "Fictional receipt subject one" && kept[1].version === 2 &&
    kept[1].subject === "Fictional receipt subject two" && (s2.receiptVersions || []).map((v) => v.version).join() === "2,1", JSON.stringify({ meta2, kept: kept.map((v) => v.version) }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
