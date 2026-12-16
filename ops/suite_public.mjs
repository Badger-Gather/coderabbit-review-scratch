/* ops/suite_public.mjs — THE PUBLIC WEBSITE'S DOOR (PUBLIC-EVENTS-EXPORT and PUBLIC-RESOURCES-AND-WALL, 20 October 2026;
 * PUBLIC-EVENTS-RECENT and PUBLIC-EVENT-IDS, 24 October 2026).
 *
 * badgersupports.org's build reads two lists from here, publicEvents and publicResourceExport
 * (netlify/actions/public.mjs), behind the lock in netlify/lib/public-service.mjs; a director chooses what is on them
 * with adminPublicPublication and adminSavePublicPublication. What is proved here, each in a numbered section, every
 * person, event, group and resource fictional:
 *   1 · THE LOCK. With PUBLIC_SITE_SERVICE_KEYS unset, a correctly signed call answers exactly like an unknown action.
 *       With it set: a good call opens; a wrong secret, an unknown key, a key whose secret is too short, a stale
 *       timestamp, a malformed nonce, a replayed nonce, a body changed after signing, a signature for another path,
 *       the public signature in SPILL's headers and SPILL's signature in the public headers all answer the same way.
 *       A public key opens nothing of SPILL's, while SPILL's own key still does. A failed call spends no nonce.
 *   2 · NOTHING UNTIL A DIRECTOR TICKS. Events, past events, groups and resources all exist; before any save, none
 *       crosses.
 *   3 · THE SAVE. A stale version, an unknown resource and an unknown event type are refused in the server's words and
 *       change nothing; a good save is version 1, names the hidden resource it approved, and carries its edit-log row.
 *       The declared tiers, and an admin action reached with no session or with a public signature, is refused.
 *   4 · WHICH EVENTS. Only published, ticked, whole-organisation events of a type that is not hidden, from today to
 *       eight weeks out, at most sixty, in date order — and of each only the fields the file lists. Who it is for, the
 *       contact, the tags, the duties, the description, the author and the sign-up address never cross.
 *   4b · THE RECENT ONES. `recent` holds the events that have ended, by the same rules: a ticked one from last week is
 *       in it and not in `events`; one that started 43 days ago, an unticked type, a retired type, a team's own and a
 *       draft are in neither. Newest first, at most twelve, the same fields as an `events` row; a new past event
 *       changes the version and `unchanged` sends neither list.
 *   4c · THE IDS. An event whose id holds anything but letters, digits, `-` and `_`, or is longer than 112, is in
 *       neither list; one of exactly 112 crosses.
 *   5 · THE WEEKLY GROUPS. None until ticked; then only the peer support groups, Sunday 0 to Saturday 6, without the
 *       team, the lead or the agendas.
 *   6 · THE RESOURCES. Only approved and not hidden, with a revision each, and `since` answers "unchanged".
 *   7 · THE MOCK IS THE SERVER. One scripted sequence of reads and saves runs against the real admin routes on a local
 *       Postgres and against the Mock's twin cut out of app.js, and every reply is compared. A Mock with one rule
 *       broken is caught.
 *
 *   8 · STAYING SIGNED IN (SIGNIN-PARITY item 4, 25 October 2026). publicSsoStatus behind the same lock and the same
 *       secret: unset, unsigned, wrongly signed or replayed, it answers like an unknown action. A director, a super
 *       admin and a director with the applications grant get a good note, active, with their scopes; a switched-off
 *       account, one waiting for its password, a member and a subject nobody has get `active: false` with no name and
 *       no scopes, the last exactly like the switched-off one. A change of tier, a grant or a tick taken away and first
 *       names switched off each show in the next answer. A bad client, nonce or subject is refused in the sign-in's
 *       words. The sign-in exchange runs end to end and its note and the next status note are one shape. Nothing is
 *       written to the edit log.
 *
 *   node ops/suite_public.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory Postgres
 * (BSI_LOCAL_DB), through the function's own entry point where a request matters; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.PUBLIC_SITE_SERVICE_KEYS;
delete process.env.SPILL_SERVICE_KEYS;
delete process.env.PUBLIC_SSO_SECRET;
delete process.env.PUBLIC_SSO_CLIENTS;
delete process.env.PUBLIC_SSO_ISSUER;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_public: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
export let publicTeamFixture = null;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe public website's door — in-process, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql, statementsAsked } = await imp("netlify/lib/db.mjs");
const { kvSet, kvDel, kvGet, shownName, portraitDriveUrl, spillRolesOf } = await imp("netlify/lib/store.mjs");
const { publicRoutes, useTeamPhotoHold } = await imp("netlify/actions/public.mjs");
const { readTypes, readWeekly } = await imp("netlify/actions/events.mjs");
const { saveEvent } = await imp("netlify/lib/evstore.mjs");
const { DAY_FMT, spillRoutes } = await imp("netlify/actions/spill.mjs");
const { signatureBase, SKEW_SECONDS, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
const { publicSiteRoutes } = await imp("netlify/actions/publicsite.mjs");
const { labelFor } = await imp("netlify/lib/editlog.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");

const DIR = "public-director@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${DIR}, 'Dora Fictional', 'director', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('public-member@example.org', 'Mo Fictional', 'member', TRUE, FALSE)`;
const SESSION = { u: DIR, t: "director", a: true };
const admin = (action, body = {}) => publicRoutes[action].run({ body: { action, ...body }, session: SESSION });
const spillAdmin = (action, body = {}) => spillRoutes[action].run({ body: { action, ...body }, session: SESSION });

const today = DAY_FMT.format(new Date());
const day = (n) => {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

const KEY_ID = "suite-public", SECRET = "suite-public-key-not-a-secret-anywhere-000001";
const SPILL_ID = "suite-spill", SPILL_SECRET = "suite-spill-key-not-a-secret-anywhere-0000001";
const hmac = (secret, s) => crypto.createHmac("sha256", secret).update(s).digest("base64url");
const nonce = () => crypto.randomBytes(16).toString("base64url");
/* One signed POST through the function's entry point, as the public site's build would send it. Every option bends
   one thing and leaves the rest correct, so each refusal below is about the one thing it names. */
async function call(action, body = {}, o = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = o.ts != null ? String(o.ts) : String(Math.floor(Date.now() / 1000));
  const n = o.nonce || nonce();
  const pre = o.prefix || "x-public-";
  const headers = { "content-type": "application/json" };
  if (!o.unsigned) {
    headers[pre + "key-id"] = o.keyId || KEY_ID;
    headers[pre + "timestamp"] = ts;
    headers[pre + "nonce"] = n;
    headers[pre + "signature"] = hmac(o.secret || SECRET, signatureBase(ts, n, "POST", o.signPath || "/api", raw));
  }
  const res = await handler(new Request("https://home.badgersupports.org" + (o.path || "/api"),
    { method: "POST", headers, body: o.tamper ? o.tamper(raw) : raw }), {});
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, text, json, nonce: n };
}
const UNK = await call("noSuchActionAnywhere", {}, { unsigned: true });
const isUnknown = (r) => r.status === UNK.status && r.text === UNK.text;
const keysOf = (o) => Object.keys(o || {}).sort();

/* ---------------------------------------------------------------- the fixtures, all fictional */
const MARK = "MARKER-7c1";
const TYPES = [...(await readTypes()), { id: "oldtype", label: "Old Type", tone: "ink", hidden: true }];
await kvSet("event_types", TYPES);
const ev = (id, extra) => ({ id, name: `Fictional ${id}`, status: "published", type: "workshop", scope: "whole",
  date: day(3), start: "18:00", end: "19:00", location: "Fictional Room 1", ...extra });
const EVENTS = [
  ev("ok-1", { whoFor: `${MARK} who`, description: `${MARK} description`, contact: `${MARK}@example.org`, tags: [MARK],
    author: `${MARK} author`, duties: `${MARK} duties`, volunteers: [{ name: `${MARK} volunteer` }], createdBy: `${MARK}@example.org`,
    signupUrl: `https://example.org/${MARK}`, fullat: true }),
  ev("ok-2", { type: "social", date: day(10), start: "12:00", end: "13:00" }),
  ev("ok-span", { date: day(-1), endDate: day(1), start: "09:00", end: "17:00" }),
  ev("ok-edge", { date: day(56) }),
  ev("no-untyped", { type: "craft" }),
  ev("no-team", { scope: "team" }),
  ev("no-draft", { status: "draft" }),
  ev("no-later", { publishAt: day(1), date: day(5) }),
  ev("no-past", { date: day(-2) }),
  ev("no-beyond", { date: day(57) }),
  ev("no-retired", { type: "oldtype" }),
  ev("recent-lastweek", { date: day(-7), whoFor: `${MARK} who`, description: `${MARK} description`, contact: `${MARK}@example.org` }),
  ev("recent-edge", { date: day(-42) }),
  ev("no-recent-old", { date: day(-43) }),
  ev("no-recent-oldspan", { date: day(-45), endDate: day(-3) }),
  ev("no-recent-untyped", { type: "craft", date: day(-5) }),
  ev("no-recent-retired", { type: "oldtype", date: day(-5) }),
  ev("no-recent-team", { scope: "team", date: day(-5) }),
  ev("no-recent-draft", { status: "draft", date: day(-5) }),
];
for (const e of EVENTS) await saveEvent(e);
const WANT_EVENTS = ["ok-span", "ok-1", "ok-2", "ok-edge"];
/* "no-past" has ended, so it is not in `events`; it is a ticked workshop from two days ago, so it is in `recent`. */
const WANT_RECENT = ["no-past", "recent-lastweek", "recent-edge"];

const wk = (id, extra) => ({ kind: "psg", id, team: "ws", dir: "Peer Support Group", day: "Monday", start: "17:00", end: "18:00",
  where: "", lead: "", leadConfirmed: false, agendas: "", ...extra });
await kvSet("weekly_meetings", [
  wk("wk-mon", { team: `${MARK} team`, lead: `${MARK} lead`, leadConfirmed: true, agendas: `${MARK} agenda`, where: "Fictional Room 2" }),
  wk("wk-sun", { day: "Sunday", start: "15:00", end: "16:00" }),
  wk("wk-meet", { kind: "meeting", dir: "Fictional Team", day: "Tuesday" }),
  wk("wk-funday", { day: "Funday" }),
  wk("", { day: "Wednesday" }),
]);

const RESOURCES = [
  { id: "r1", name: "Fictional Food Pantry", what: "Free groceries.", url: "https://example.org/pantry", cats: ["food"], approved: true, internalNote: `${MARK} note` },
  { id: "r2", name: "Fictional Hidden Line", what: "A line.", phone: "555-0100", cats: ["crisis"], hidden: true },
  { id: "r3", name: "Fictional Unapproved Desk", what: "A desk.", cats: ["food"] },
  { id: "r4", name: "", what: "No name.", cats: ["food"] },
  /* EXPLORE-X fixtures: one approved KnowledgeBase row with the full shared-library field
     set, one pending, one retired. */
  { id: "kb1", name: "Fictional KB Article", what: "The KnowledgeBase's own summary.", referral: "Send them here first for account questions.",
    url: "https://kb.wisc.edu/12345", source: "uw-kb", publisher: "UW–Madison KnowledgeBase", officialUrl: "https://kb.wisc.edu/12345",
    externalId: "12345", reviewedAt: "2026-10-01", reviewedByRole: "Wellness & Support Director", approvalStatus: "approved", verified: "2026-09-01", cats: ["tech"] },
  { id: "kb2", name: "Fictional Pending Article", what: "Not yet approved.", source: "uw-kb", publisher: "UW–Madison KnowledgeBase",
    externalId: "12346", approvalStatus: "pending", cats: ["tech"] },
  { id: "kb3", name: "Fictional Retired Article", what: "Retired.", source: "uw-kb", externalId: "12347", approvalStatus: "retired", cats: ["tech"] },
];
await kvSet("resources", { items: RESOURCES });

/* ---------------------------------------------------------------- 1 · the lock */
head("1 · The lock");
check("with PUBLIC_SITE_SERVICE_KEYS unset, a correctly signed publicEvents answers exactly like an unknown action",
  isUnknown(await call("publicEvents")), UNK.text);
check("…and so does publicResourceExport", isUnknown(await call("publicResourceExport")));
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET }, "short-key": { secret: "tooshort" } });
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
const good = await call("publicEvents");
check("with it set, a correctly signed call opens", good.status === 200 && good.json && good.json.ok === true, good.text.slice(0, 160));
const row = await sql`SELECT key_id FROM spill_service_nonces WHERE nonce = ${good.nonce}`;
check("its nonce is kept under the public site's own name, beside SPILL's and never mixed with them",
  row.length === 1 && row[0].key_id === `public-site:${KEY_ID}`, JSON.stringify(row));
const refusals = [
  ["a wrong secret", { secret: "a-wrong-secret-of-a-perfectly-good-length-0001" }],
  ["a key id nobody was given", { keyId: "nobody" }],
  ["a key whose secret is shorter than 32 characters", { keyId: "short-key", secret: "tooshort" }],
  ["a timestamp older than the window", { ts: Math.floor(Date.now() / 1000) - SKEW_SECONDS - 5 }],
  ["a timestamp further ahead than the window", { ts: Math.floor(Date.now() / 1000) + SKEW_SECONDS + 5 }],
  ["a nonce that is not 16 to 64 URL-safe characters", { nonce: "short!" }],
  ["a body changed after it was signed", { tamper: (raw) => raw.replace("}", ',"since":"x"}') }],
  ["a signature for another path", { signPath: "/.netlify/functions/api" }],
  ["a call sent to one path with a signature for another", { path: "/.netlify/functions/api" }],
  ["the public signature carried in Badger SPILL's headers", { prefix: "x-spill-" }],
  ["Badger SPILL's key and secret in the public headers", { keyId: SPILL_ID, secret: SPILL_SECRET }],
  ["no signature at all", { unsigned: true }],
];
for (const [what, o] of refusals) {
  for (const action of ["publicEvents", "publicResourceExport"]) {
    const r = await call(action, {}, o);
    check(`${action}: ${what} answers exactly like an unknown action`, isUnknown(r), `${r.status} ${r.text.slice(0, 160)}`);
  }
}
const viaFn = await call("publicEvents", {}, { path: "/.netlify/functions/api", signPath: "/.netlify/functions/api" });
check("a call to the function's other address, signed for that address, opens (so the two refusals above are about the path)",
  viaFn.json && viaFn.json.ok === true, viaFn.text.slice(0, 160));
const once = nonce();
const first = await call("publicResourceExport", {}, { nonce: once });
const again = await call("publicResourceExport", {}, { nonce: once });
check("a nonce opens once; the same nonce again answers like an unknown action",
  first.json && first.json.ok === true && isUnknown(again), `${first.text.slice(0, 80)} · ${again.text.slice(0, 80)}`);
const spentNot = nonce();
await call("publicEvents", {}, { nonce: spentNot, secret: "a-wrong-secret-of-a-perfectly-good-length-0001" });
const after = await call("publicEvents", {}, { nonce: spentNot });
check("a call that failed its signature spent no nonce: the same nonce, properly signed, still opens",
  after.json && after.json.ok === true, after.text.slice(0, 160));
const spillOwn = await call("spillAccountStatus", { subjects: [] }, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET });
check("Badger SPILL's own key still opens its own door (so the refusal below means something)",
  spillOwn.json && spillOwn.json.ok === true, spillOwn.text.slice(0, 160));
const spillByPublic = await call("spillAccountStatus", { subjects: [] }, { prefix: "x-spill-" });
check("the public site's key, in SPILL's headers, opens nothing of SPILL's", isUnknown(spillByPublic), spillByPublic.text.slice(0, 160));

/* ---------------------------------------------------------------- 2 · nothing until a director ticks */
head("2 · Nothing until a director ticks");
const ev0 = (await call("publicEvents")).json || {};
check("events exist, but before any save no event crosses", Array.isArray(ev0.events) && ev0.events.length === 0, JSON.stringify(ev0).slice(0, 200));
check("weekly groups exist, but before any save no group crosses", Array.isArray(ev0.weekly) && ev0.weekly.length === 0);
check("past events exist, but before any save no past event crosses", Array.isArray(ev0.recent) && ev0.recent.length === 0,
  JSON.stringify(ev0.recent));
const rs0 = (await call("publicResourceExport")).json || {};
check("resources exist, but before any save no resource crosses, and the count approved is 0",
  Array.isArray(rs0.resources) && rs0.resources.length === 0 && rs0.publication && rs0.publication.approved === 0 && rs0.publication.version === 0,
  JSON.stringify(rs0).slice(0, 200));

/* ---------------------------------------------------------------- 3 · the save */
head("3 · The save");
const MSG_STALE = "Unable to Save. Somebody else changed the public website list since you opened it. Reload it and make your change again.";
const stale = await admin("adminSavePublicPublication", { expectedVersion: 3, approvedIds: ["r1"] });
check("a save made against an old version is refused in the server's words", stale.ok === false && stale.error === MSG_STALE, JSON.stringify(stale));
const badId = await admin("adminSavePublicPublication", { expectedVersion: 0, approvedIds: ["r1", "not-a-resource"] });
check("a resource that is not in the library is refused by name",
  badId.ok === false && badId.error === "Unable to Save. These are not resources in the library: not-a-resource.", JSON.stringify(badId));
const badType = await admin("adminSavePublicPublication", { expectedVersion: 0, approvedIds: ["r1"], eventTypes: ["workshop", "not-a-type"] });
check("an event type that does not exist is refused by name",
  badType.ok === false && badType.error === "Unable to Save. These are not event types: not-a-type.", JSON.stringify(badType));
const still = await admin("adminPublicPublication");
check("none of the three refusals changed anything", still.ok && still.publication.version === 0 && still.publication.approvedIds.length === 0);
const saved = await admin("adminSavePublicPublication", { expectedVersion: 0, approvedIds: ["r1", " r2 ", "r1", "r4"],
  eventTypes: ["workshop", "social", "oldtype", "social"], weeklyGroups: false });
check("a good save is version 1, with each id once and trimmed", saved.ok && saved.publication.version === 1 &&
  JSON.stringify(saved.publication.approvedIds) === JSON.stringify(["r1", "r2", "r4"]) &&
  JSON.stringify(saved.publication.eventTypes) === JSON.stringify(["workshop", "social", "oldtype"]), JSON.stringify(saved).slice(0, 300));
check("it is signed with the director's shown name", saved.ok && saved.publication.updatedBy === shownName("Dora Fictional") && !!saved.publication.updatedBy);
check("it names the hidden resource it approved, which the public site will not get while it stays hidden",
  saved.ok && JSON.stringify(saved.hiddenButApproved) === JSON.stringify(["r2"]), JSON.stringify(saved.hiddenButApproved));
check("it carries its edit-log row: the target and the counts before and after",
  saved._log && saved._log.target === "public_site_publication" && saved._log.prev.count === 0 && saved._log.next.count === 3 &&
  saved._log.next.types === 3 && saved._log.next.version === 1, JSON.stringify(saved._log));
check("the edit log calls the save \"Public website list\", on the server and in the demo",
  labelFor("adminSavePublicPublication") === "Public website list" && appSrc.includes('"adminSavePublicPublication": "Public website list"'));
check("the declared tiers: both reads by the public site are `public` (their own lock), both director actions `admin`",
  publicRoutes.publicEvents.tier === "public" && publicRoutes.publicResourceExport.tier === "public" &&
  publicRoutes.adminPublicPublication.tier === "admin" && publicRoutes.adminSavePublicPublication.tier === "admin");
for (const action of ["adminPublicPublication", "adminSavePublicPublication"]) {
  const r = await call(action, { expectedVersion: 1, approvedIds: [] }, { unsigned: true });
  check(`${action} with no session is refused and hands nothing over`, r.json && r.json.ok === false && !("catalog" in r.json) && !("publication" in r.json), r.text.slice(0, 160));
  const s = await call(action, { expectedVersion: 1, approvedIds: [] });
  check(`${action} with the public site's signature and no session is refused the same way`, s.text === r.text, s.text.slice(0, 160));
}
check("and neither of those changed the list", (await admin("adminPublicPublication")).publication.version === 1);

/* ---------------------------------------------------------------- 4 · which events */
head("4 · Which events");
const evs = (await call("publicEvents")).json || {};
const ids = (evs.events || []).map((e) => e.id);
check("exactly the four that should cross, in date order: one already running, two ahead, one on the last day",
  JSON.stringify(ids) === JSON.stringify(WANT_EVENTS), JSON.stringify(ids));
for (const [id, why] of [["no-untyped", "a type nobody ticked"], ["no-team", "a team's own event"], ["no-draft", "a draft"],
  ["no-later", "one not yet published to members"], ["no-past", "one that has ended"], ["no-beyond", "one more than eight weeks out"],
  ["no-retired", "one of a ticked type that is hidden"]]) {
  check(`it leaves out ${why}`, !ids.includes(id));
}
const EV_KEYS = ["date", "end", "endDate", "endUtc", "full", "id", "room", "short", "start", "startUtc", "title", "type"];
check("each event carries exactly the fields the file lists, and no other",
  (evs.events || []).every((e) => JSON.stringify(keysOf(e)) === JSON.stringify(EV_KEYS)), JSON.stringify((evs.events || []).map(keysOf)[0]));
check("who it is for, the contact, the tags, the duties, the description, the author, the volunteers and the sign-up address never cross",
  !JSON.stringify(evs).includes(MARK));
const one = (evs.events || []).find((e) => e.id === "ok-1") || {};
const two = (evs.events || []).find((e) => e.id === "ok-2") || {};
check("nothing says whether an event has a sign-up: one with a sign-up address carries the same fields as one without",
  !!one.id && !!two.id && JSON.stringify(keysOf(one)) === JSON.stringify(keysOf(two)) && !Object.keys(one).some((k) => /sign/i.test(k)),
  JSON.stringify([keysOf(one), keysOf(two)]));
check("the place is the event's own words, and a full event is marked full",
  one.room === "Fictional Room 1" && one.full === true && two.full === false && one.title === "Fictional ok-1" && one.short === one.title);
const span = (evs.events || []).find((e) => e.id === "ok-span") || {};
check("an event that runs over several days keeps its last day, and its times as an instant",
  span.endDate === day(1) && typeof span.startUtc === "string" && span.startUtc.endsWith("Z"), JSON.stringify(span));
check("the answer names its schema, its time zone and the window", evs.schema === 1 && evs.today === today && evs.until === day(56) && !!evs.tz);
const same = (await call("publicEvents", { since: evs.version })).json || {};
check("asked again with `since` set to the version it was given, it answers \"unchanged\" and sends no list",
  same.ok === true && same.unchanged === true && !("events" in same) && !("weekly" in same) && !("recent" in same) &&
  same.version === evs.version, JSON.stringify(same));

head("4b · The recent ones");
const rec = evs.recent || [];
const recIds = rec.map((e) => e.id);
check("`recent` is exactly the three that should cross, newest first: two days ago, last week, forty-two days ago",
  JSON.stringify(recIds) === JSON.stringify(WANT_RECENT), JSON.stringify(recIds));
check("a ticked event from last week is in `recent` and not in `events`", recIds.includes("recent-lastweek") && !ids.includes("recent-lastweek"));
for (const [id, why] of [["no-recent-old", "one that started forty-three days ago"],
  ["no-recent-oldspan", "one that ended three days ago but started forty-five days ago"], ["no-recent-untyped", "a type nobody ticked"],
  ["no-recent-retired", "one of a ticked type that is hidden"], ["no-recent-team", "a team's own event"], ["no-recent-draft", "a draft"]]) {
  check(`it leaves out of both lists ${why}`, !recIds.includes(id) && !ids.includes(id));
}
check("no event is in both lists", !recIds.some((id) => ids.includes(id)));
check("every `recent` row ended before today", rec.every((e) => String(e.endDate || e.date) < today), JSON.stringify(rec.map((e) => e.endDate)));
check("each `recent` row carries exactly the keys an `events` row carries",
  rec.length > 0 && rec.every((e) => JSON.stringify(keysOf(e)) === JSON.stringify(EV_KEYS)), JSON.stringify(rec.map(keysOf)[0]));
check("who it is for, the description and the contact of a past event never cross", !JSON.stringify(rec).includes(MARK));
for (let i = 0; i < 14; i++) await saveEvent(ev(`past-${String(i).padStart(2, "0")}`, { date: day(-10) }));
const many = (await call("publicEvents")).json || {};
const manyRec = many.recent || [];
const newestFirst = manyRec.every((e, i) => i === 0 || `${manyRec[i - 1].date} ${manyRec[i - 1].start}` >= `${e.date} ${e.start}`);
check("with seventeen to choose from, `recent` holds twelve, newest first, and the oldest is the one dropped",
  manyRec.length === 12 && newestFirst && manyRec[0].id === "no-past" && !manyRec.some((e) => e.id === "recent-edge"),
  JSON.stringify(manyRec.map((e) => `${e.id}:${e.date}`)));
check("a new past event changes the version, so `since` does not hide it", many.version !== evs.version);
check("past events do not crowd `events`", JSON.stringify((many.events || []).map((e) => e.id)) === JSON.stringify(WANT_EVENTS));
const manySame = (await call("publicEvents", { since: many.version })).json || {};
check("asked with that version, it answers \"unchanged\" and sends neither list",
  manySame.unchanged === true && !("events" in manySame) && !("recent" in manySame), JSON.stringify(manySame).slice(0, 200));
for (let i = 0; i < 14; i++) await sql`DELETE FROM events WHERE id = ${`past-${String(i).padStart(2, "0")}`}`;

head("4c · The ids");
const LONG_OK = "a".repeat(112), LONG_NO = "b".repeat(113);
const BAD_IDS = ["bad.id", "bad/id", "bad id", "bad:id", LONG_NO];
for (const id of BAD_IDS) await saveEvent(ev(id, { date: day(4) }));
await saveEvent(ev("bad.past", { date: day(-3) }));
await saveEvent(ev(LONG_OK, { date: day(4) }));
await saveEvent(ev("ok_under-score9", { date: day(4) }));
const idr = (await call("publicEvents")).json || {};
const idAll = [...(idr.events || []), ...(idr.recent || [])].map((e) => e.id);
for (const id of [...BAD_IDS, "bad.past"]) {
  check(`an event whose id is ${id.length > 20 ? `${id.length} characters long` : JSON.stringify(id)} is in neither list`, !idAll.includes(id));
}
check("an id of exactly 112 letters crosses, and so does one of letters, digits, `-` and `_`",
  idAll.includes(LONG_OK) && idAll.includes("ok_under-score9"), JSON.stringify(idAll.map((x) => x.slice(0, 20))));
for (const id of [...BAD_IDS, "bad.past", LONG_OK, "ok_under-score9"]) await sql`DELETE FROM events WHERE id = ${id}`;
const back = (await call("publicEvents")).json || {};
check("with those removed, the lists are as they were", back.version === evs.version, `${back.version} ${evs.version}`);
for (let i = 0; i < 60; i++) await saveEvent(ev(`bulk-${String(i).padStart(2, "0")}`, { date: day(20) }));
const capped = (await call("publicEvents")).json || {};
check("at most sixty, and the ones dropped are the latest", (capped.events || []).length === 60 &&
  !(capped.events || []).some((e) => e.id === "ok-edge") && (capped.events || [])[0].id === "ok-span", String((capped.events || []).length));
for (let i = 0; i < 60; i++) await sql`DELETE FROM events WHERE id = ${`bulk-${String(i).padStart(2, "0")}`}`;

/* ---------------------------------------------------------------- 5 · the weekly groups */
head("5 · The weekly groups");
check("with the groups not ticked, none crosses", Array.isArray(evs.weekly) && evs.weekly.length === 0);
await admin("adminSavePublicPublication", { expectedVersion: 1, approvedIds: ["r1", "r2", "r4"], eventTypes: ["workshop", "social", "oldtype"], weeklyGroups: true });
const wks = (await call("publicEvents")).json || {};
const wkIds = (wks.weekly || []).map((w) => `${w.id}:${w.weekday}`);
check("ticked, only the peer support groups with a real day and an id cross, Sunday 0 first",
  JSON.stringify(wkIds) === JSON.stringify(["wk-sun:0", "wk-mon:1"]), JSON.stringify(wkIds));
const WK_KEYS = ["end", "from", "id", "room", "skip", "start", "title", "until", "weekday"];
check("each group carries exactly the fields the file lists", (wks.weekly || []).every((w) => JSON.stringify(keysOf(w)) === JSON.stringify(WK_KEYS)),
  JSON.stringify((wks.weekly || []).map(keysOf)[0]));
check("the team, the lead, whether the lead is confirmed and the agendas never cross", !JSON.stringify(wks).includes(MARK) &&
  !JSON.stringify(wks).includes("leadConfirmed"));
const mon = (wks.weekly || []).find((w) => w.id === "wk-mon") || {};
check("a group keeps its room words and its times", mon.room === "Fictional Room 2" && mon.start === "17:00" && mon.end === "18:00");
check("ticking the groups changed the version", wks.version !== evs.version);

/* ---------------------------------------------------------------- 6 · the resources */
head("6 · The resources");
const rs = (await call("publicResourceExport")).json || {};
check("only the approved resource that is neither hidden nor nameless crosses",
  JSON.stringify((rs.resources || []).map((r) => r.id)) === JSON.stringify(["r1"]), JSON.stringify((rs.resources || []).map((r) => r.id)));
check("the counts tell the public site what it is missing: one sent of three approved",
  rs.publication && rs.publication.count === 1 && rs.publication.approved === 3 && rs.publication.version === 2, JSON.stringify(rs.publication));
check("each resource carries its revision, and a field the projection does not list never crosses",
  /^[0-9a-f]{64}$/.test(((rs.resources || [])[0] || {}).revision || "") && !JSON.stringify(rs).includes(MARK));
check("the source date is the library's own", typeof rs.sourceUpdatedAt === "string" && rs.sourceUpdatedAt.length > 0);
const rsSame = (await call("publicResourceExport", { since: rs.catalogVersion })).json || {};
check("asked again with `since` set to the catalog version, it answers \"unchanged\" and sends no list",
  rsSame.ok === true && rsSame.unchanged === true && !("resources" in rsSame), JSON.stringify(rsSame).slice(0, 200));

/* ---------------------------------------------------------------- 6x · EXPLORE-X, the shared library */
head("6x · EXPLORE-X — one library, shared by identifier");
const pubNow = (await admin("adminPublicPublication")).publication;
const savedX = await admin("adminSavePublicPublication", { expectedVersion: pubNow.version, approvedIds: ["r1", "kb1", "kb2", "kb3"] });
check("the KB rows can all be ticked — ticking is not approving, so the save itself refuses nothing",
  savedX.ok === true, JSON.stringify(savedX).slice(0, 200));
const rsx = (await call("publicResourceExport")).json || {};
check("of the ticked rows only the approved ones cross: the library's own r1 and the approved KB article",
  JSON.stringify((rsx.resources || []).map((r) => r.id)) === JSON.stringify(["kb1", "r1"]),
  JSON.stringify((rsx.resources || []).map((r) => r.id)));
const kb1 = (rsx.resources || []).find((r) => r.id === "kb1") || {};
check("the KB article carries the shared-library fields: source, publisher, official address, the source's own id, review date and reviewer role",
  kb1.source === "uw-kb" && kb1.publisher === "UW–Madison KnowledgeBase" && kb1.officialUrl === "https://kb.wisc.edu/12345" &&
  kb1.externalId === "12345" && kb1.reviewedAt === "2026-10-01" && kb1.reviewedByRole === "Wellness & Support Director" &&
  kb1.approvalStatus === "approved", JSON.stringify(kb1).slice(0, 300));
check("its referral description is the organization's own, separate from the source's summary",
  kb1.referral === "Send them here first for account questions." && kb1.summary === "The KnowledgeBase's own summary.",
  JSON.stringify(kb1).slice(0, 300));
check("the reviewer crosses as a role only: no name-shaped reviewer field exists on the record",
  !("reviewedBy" in kb1) && !("reviewer" in kb1) && !("reviewedByName" in kb1), JSON.stringify(Object.keys(kb1)));
const r1x = (rsx.resources || []).find((r) => r.id === "r1") || {};
check("a library row with no source fields reads as the organization's own and approved, its url as the official address, and keeps the fields it had before EXPLORE-X",
  r1x.source === "badger-supports" && r1x.approvalStatus === "approved" && r1x.officialUrl === "https://example.org/pantry" &&
  r1x.id === "r1" && r1x.name === "Fictional Food Pantry" && r1x.summary === "Free groceries.", JSON.stringify(r1x).slice(0, 300));
check("the export's schema is still 1, so a consumer written before EXPLORE-X parses it exactly as before", rsx.schema === 1);
/* SPILL approves its own list (spill_resource_publication), separately from the website's:
   tick the same four rows there before asking SPILL's feed what crossed. */
const spillPub = (await spillAdmin("adminSpillPublication")).publication;
const spillSaved = await spillAdmin("adminSaveSpillPublication", { expectedVersion: spillPub.version, approvedIds: ["r1", "kb1", "kb2", "kb3"] });
check("SPILL's own list takes the same four ticks", spillSaved.ok === true, JSON.stringify(spillSaved).slice(0, 200));
const spx = await call("spillResourceExport", {}, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET });
check("SPILL's feed applies the same approval rule and carries the same KB article with the same fields",
  JSON.stringify(((spx.json || {}).resources || []).map((r) => r.id)) === JSON.stringify(["kb1", "r1"]) &&
  (((spx.json || {}).resources || []).find((r) => r.id === "kb1") || {}).externalId === "12345",
  JSON.stringify(((spx.json || {}).resources || []).map((r) => r.id)));

/* EXPLORE-E-SPILL-LIBRARY-CONNECT, Session 15 — the feed half that rode on EXPLORE-X's Build 2,
   proven against E's own Accept lines. The fixture line first: SPILL's feed itself carries the six
   fields E names, on the same KB article, not only the website's export of the same projection. */
const spKb = ((spx.json || {}).resources || []).find((r) => r.id === "kb1") || {};
check("EXPLORE-E: SPILL's feed carries id, title, referral guidance, official link, source and review status on the fixture article",
  spKb.id === "kb1" && spKb.name === "Fictional KB Article" && spKb.referral === "Send them here first for account questions." &&
  spKb.officialUrl === "https://kb.wisc.edu/12345" && spKb.source === "uw-kb" && spKb.approvalStatus === "approved",
  JSON.stringify(spKb).slice(0, 300));
/* The one-way line: nothing from SPILL flows back. The handler's only read of the request body is
   the `since` cursor (read it in netlify/actions/spill.mjs); behaviourally, a body planted with
   case-shaped content gets the plain answer byte for byte, and the cursor alone turns the answer
   to "unchanged" with no resources in it. */
const spPlanted = await call("spillResourceExport",
  { submission: "A fictional reply naming a person and their situation.", caseId: "CASE-0000", searchTerms: ["fictional", "terms"] },
  { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET });
check("EXPLORE-E: planted case content in the request changes nothing — the answer is the plain answer",
  JSON.stringify(spPlanted.json) === JSON.stringify(spx.json),
  JSON.stringify(spPlanted.json).slice(0, 200));
const spSince = await call("spillResourceExport", { since: (spx.json || {}).catalogVersion }, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET });
check("EXPLORE-E: the cursor is the request's only working part — with it, the feed answers unchanged and sends no resources",
  (spSince.json || {}).unchanged === true && !("resources" in (spSince.json || {})),
  JSON.stringify(spSince.json).slice(0, 200));

/* ---------------------------------------------------------------- 7 · the Mock is the server */
head("7 · The Mock is the server");
const A = "      /* ------------------------------------------------- THE PUBLIC WEBSITE'S LIST (Mock half)";
const B = "      /* ------------------------------------------------- THE SIX, 1 August 2026 (Mock half)";
const ai = appSrc.indexOf(A), bi = ai === -1 ? -1 : appSrc.indexOf(B, ai);
const block = ai === -1 || bi === -1 ? "" : appSrc.slice(ai, bi);
check("the Mock's twin is found in app.js", block.includes('action === "adminSavePublicPublication"'));
const oi = appSrc.indexOf("  function ovText(key) {");
const oj = oi === -1 ? -1 : appSrc.indexOf("\n  }\n", oi);
const fi = appSrc.indexOf("  function fmt(key, tpl, vars) {");
const fe = fi;
const fj = fe === -1 ? -1 : appSrc.indexOf("\n  }\n", fe);
const mockFmt = oi === -1 || oj === -1 || fi === -1 || fj === -1 ? null : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fi, fj + 4) + "\nreturn fmt;")();
check("the Mock's fmt is found in app.js", typeof mockFmt === "function");
const SCRIPT = [
  ["adminPublicPublication", {}],
  ["adminSavePublicPublication", { expectedVersion: 7, approvedIds: ["r1"] }],
  ["adminSavePublicPublication", { expectedVersion: 0, approvedIds: ["r1", "nope-1", "nope-2"] }],
  ["adminSavePublicPublication", { expectedVersion: 0, approvedIds: ["r1"], eventTypes: ["workshop", "zzz"] }],
  ["adminSavePublicPublication", { expectedVersion: 0, approvedIds: [" r1 ", "r1", "r2"], eventTypes: ["workshop", "workshop", "oldtype"], weeklyGroups: true }],
  ["adminPublicPublication", {}],
  ["adminSavePublicPublication", { expectedVersion: 1, approvedIds: ["r3"], eventTypes: [], weeklyGroups: "yes" }],
  ["adminPublicPublication", {}],
];
const norm = (o) => JSON.stringify(o, (k, v) => (k === "updatedAt" && v ? "<when>" : v));
const twinTypes = await readTypes(), twinWeekly = await readWeekly();
async function runMock(src) {
  const fn = new Function("action", "p", "s", "DATA", "EVENT_TYPES_DEFAULT", "done", "fmt", "put", "shownName", "rec", "u", src + "\nreturn null;");
  const s = { resources: { items: JSON.parse(JSON.stringify(RESOURCES)) }, eventTypes: twinTypes, weeklyMeetings: twinWeekly };
  const out = [];
  for (const [action, p] of SCRIPT) {
    out.push(fn(action, JSON.parse(JSON.stringify(p)), s, { modules: {} }, [], (o) => o, mockFmt, () => {}, shownName, { name: "Dora Fictional" }, DIR));
  }
  return out;
}
await kvDel("public_site_publication");
const server = [];
for (const [action, p] of SCRIPT) server.push(await admin(action, JSON.parse(JSON.stringify(p))));
const mock = await runMock(block);
let diffs = 0;
SCRIPT.forEach(([action], i) => {
  const same = norm(server[i]) === norm(mock[i]);
  if (!same) diffs++;
  check(`step ${i + 1} (${action}${server[i] && server[i].ok === false ? ", refused" : ""}): the Mock's reply is the server's`, same,
    `server ${norm(server[i]).slice(0, 220)}\n         mock   ${norm(mock[i]).slice(0, 220)}`);
});
const signed = (r) => ((r || {}).publication || {}).updatedBy;
check("both halves signed the save with the same shown name, and it is not empty",
  !!signed(server[4]) && signed(server[4]) === signed(mock[4]));
check("the sequence exercised every refusal and both saves", server.filter((r) => r.ok === false).length === 3 && ((server[6] || {}).publication || {}).weeklyGroups === false);
const broken = block.replace("weeklyGroups: p.weeklyGroups === true", "weeklyGroups: !!p.weeklyGroups");
const brokeMock = broken !== block ? await runMock(broken) : null;
check("a Mock that reads any truthy value as \"yes\" is caught by this comparison",
  !!brokeMock && SCRIPT.some((_, i) => norm(server[i]) !== norm(brokeMock[i])), broken === block ? "the planted break found nothing to replace" : "");

/* ---------------------------------------------------------------- 8 · staying signed in */
head("8 · Staying signed in");
const SSO = "suite-public-sso-not-a-secret-anywhere-000001";
const STATUS_CLIENT = "badgersupports-public";
const DIRECTOR_SCOPES = ["forms.read:workshop-request", "forms.read:programming-feedback", "forms.read:email-list"];
const HIRING = ["forms.read:staff-application", "forms.read:volunteer-application", "forms.read:recommendation-letter"];
/* `method` joined the note on 30 October 2026 (GOOGLE-SIGNIN): how the Connect session behind the sign-in was opened,
   "password" or "google", signed with the rest. The website's verifier ignores fields it does not use. */
const NOTE_KEYS = ["active", "aud", "exp", "iat", "iss", "method", "name", "nonce", "scopes", "sub", "v"];
const REFUSED = "Unable to sign you in to the Badger Supports website. Go back to it and press Staff sign-in again.";
const subjectOf = async (u) => ((await sql`SELECT subject FROM people WHERE username = ${u}`)[0] || {}).subject;
const person = async (u, name, tier, active, mustChange, profile) =>
  sql`INSERT INTO people (username, name, tier, active, must_change, profile)
      VALUES (${u}, ${name}, ${tier}, ${active}, ${mustChange}, ${JSON.stringify(profile || {})}::jsonb)`;
await person("status-off@example.org", "Ola Fictional", "director", false, false);
await person("status-new@example.org", "Nia Fictional", "director", true, true);
await person("status-hiring@example.org", "Hal Fictional", "director", true, false, { grants: ["applications"] });
await person("status-super@example.org", "Sue Fictional", "super", true, false);
const SUB = {
  dir: await subjectOf(DIR), off: await subjectOf("status-off@example.org"), fresh: await subjectOf("status-new@example.org"),
  member: await subjectOf("public-member@example.org"), hiring: await subjectOf("status-hiring@example.org"),
  sup: await subjectOf("status-super@example.org"),
};
check("every fixture has its own subject, given by the database", Object.values(SUB).every((s) => /^sub_[0-9a-f]{32}$/.test(s || "")) &&
  new Set(Object.values(SUB)).size === Object.keys(SUB).length, JSON.stringify(SUB));
const askNonce = () => crypto.randomBytes(16).toString("base64url");
const ask = (sub, o = {}, extra = {}) => call("publicSsoStatus", { client: STATUS_CLIENT, sub, nonce: askNonce(), ...extra }, o);
/* What the public site checks before it believes a note (its netlify/lib/connect.mjs, verifyAssertion), restated here
   from its source, read and never imported: that file belongs to the public site. */
function noteFaults(r, sentSub, sentNonce) {
  const a = r.json && r.json.assertion, out = [];
  if (!r.json || r.json.ok !== true || !a) return ["no note: " + r.text.slice(0, 160)];
  if (r.json.sig !== hmac(SSO, canonicalJson(a))) out.push("the signature is not the HMAC of the canonical note");
  if (JSON.stringify(keysOf(a)) !== JSON.stringify(NOTE_KEYS)) out.push("fields " + JSON.stringify(keysOf(a)));
  if (a.v !== 1 || a.aud !== STATUS_CLIENT) out.push(`v ${a.v} aud ${a.aud}`);
  if (a.iss !== "https://home.badgersupports.org") out.push("iss " + a.iss);
  if (typeof a.active !== "boolean") out.push("active is not a boolean");
  if (a.sub !== sentSub) out.push("sub not echoed");
  if (a.nonce !== sentNonce) out.push("nonce not echoed");
  const now = Math.floor(Date.now() / 1000);
  if (!(a.exp > now) || !(a.iat <= now + 60) || a.exp - a.iat !== 300) out.push(`iat ${a.iat} exp ${a.exp} now ${now}`);
  if (typeof a.name !== "string" || !Array.isArray(a.scopes) || !a.scopes.every((s) => typeof s === "string")) out.push("name or scopes");
  return out;
}
async function status(sub, extra = {}) {
  const n = askNonce();
  const r = await call("publicSsoStatus", { client: STATUS_CLIENT, sub, nonce: n, ...extra });
  return { r, a: (r.json && r.json.assertion) || {}, faults: noteFaults(r, sub, n) };
}
const closed = (s) => s.faults.length === 0 && s.a.active === false && s.a.name === "" && Array.isArray(s.a.scopes) && s.a.scopes.length === 0;
const show = (s) => (s.faults.length ? s.faults.join("; ") : JSON.stringify({ active: s.a.active, name: s.a.name, scopes: s.a.scopes }));
const editsBefore = (await sql`SELECT COUNT(*)::int AS n FROM edits`)[0].n;
const codesBefore = (await sql`SELECT COUNT(*)::int AS n FROM public_sso_codes`)[0].n;

check("with PUBLIC_SSO_SECRET unset, a correctly signed publicSsoStatus answers exactly like an unknown action",
  isUnknown(await ask(SUB.dir)));
process.env.PUBLIC_SSO_SECRET = SSO;
check("with it set: unsigned, it answers exactly like an unknown action", isUnknown(await ask(SUB.dir, { unsigned: true })));
check("…and so it does with a wrong secret", isUnknown(await ask(SUB.dir, { secret: "a-wrong-secret-of-a-perfectly-good-length-0001" })));
check("…and so it does in Badger SPILL's headers, with SPILL's own key", isUnknown(await ask(SUB.dir, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET })));
const replayN = nonce();
await ask(SUB.dir, { nonce: replayN });
check("…and so it does when the call's nonce was spent already", isUnknown(await ask(SUB.dir, { nonce: replayN })));
check("its declared tier is `public` (its own lock), like the sign-in exchange's", publicSiteRoutes.publicSsoStatus.tier === "public" &&
  publicSiteRoutes.publicSsoToken.tier === "public");

const dirNow = await status(SUB.dir);
check("a director who could sign in now: a good note, active, with their first name and their scopes in the catalog's order",
  dirNow.faults.length === 0 && dirNow.a.active === true && dirNow.a.name === "Dora" &&
  JSON.stringify(dirNow.a.scopes) === JSON.stringify(DIRECTOR_SCOPES), show(dirNow));
const supNow = await status(SUB.sup);
check("a super admin: active, with every form, every form's wording and both site lines", supNow.faults.length === 0 && supNow.a.active === true &&
  JSON.stringify(supNow.a.scopes) === JSON.stringify(["forms.read:*", "forms.switch:*", "forms.words:*", "site.edit", "site.publish"]), show(supNow));
const hireNow = await status(SUB.hiring);
check("a director holding the applications grant: active, with the three hiring lines after the tier's three",
  hireNow.faults.length === 0 && hireNow.a.active === true &&
  JSON.stringify(hireNow.a.scopes) === JSON.stringify([...DIRECTOR_SCOPES, ...HIRING]), show(hireNow));

const offNow = await status(SUB.off);
check("a switched-off account: a good note, `active: false`, no name, no scopes", closed(offNow), show(offNow));
const freshNow = await status(SUB.fresh);
check("an account still waiting to choose its password: `active: false`", closed(freshNow), show(freshNow));
const memberNow = await status(SUB.member);
check("a member, given nothing on the website: `active: false`", closed(memberNow), show(memberNow));
const ghost = await status("sub_" + "0".repeat(32));
check("a subject nobody has: `active: false`", closed(ghost), show(ghost));
const sameBut = (x) => JSON.stringify({ ...x.a, sub: 0, nonce: 0, iat: 0, exp: 0 });
check("and that answer is the switched-off one exactly, but for the subject, the nonce and the times it was asked",
  sameBut(ghost) === sameBut(offNow) && keysOf(ghost.r.json).join() === keysOf(offNow.r.json).join(), `${sameBut(ghost)} · ${sameBut(offNow)}`);

await sql`UPDATE people SET active = FALSE WHERE username = ${DIR}`;
const dirOff = await status(SUB.dir);
await sql`UPDATE people SET active = TRUE WHERE username = ${DIR}`;
check("switching the director off closes the next answer, with nothing else changed", closed(dirOff), show(dirOff));
await sql`UPDATE people SET tier = 'member' WHERE username = ${DIR}`;
const dirMember = await status(SUB.dir);
await sql`UPDATE people SET tier = 'director' WHERE username = ${DIR}`;
check("making the director a member closes it", closed(dirMember), show(dirMember));
await sql`UPDATE people SET profile = '{}'::jsonb WHERE username = 'status-hiring@example.org'`;
const hireLess = await status(SUB.hiring);
check("taking the applications grant away narrows the next answer to the tier's three",
  hireLess.faults.length === 0 && hireLess.a.active === true && JSON.stringify(hireLess.a.scopes) === JSON.stringify(DIRECTOR_SCOPES), show(hireLess));
/* PUBLIC-FORM-SWITCH-GRANT · the note carries a tier's switch for exactly the forms ticked, and nothing else moves */
await kvSet("publicsite_permissions", { roles: { director: { add: ["forms.switch:workshop-request"], remove: [] } } });
const dirSwitch = await status(SUB.dir);
check("PUBLIC-FORM-SWITCH-GRANT: a director's note carries the switch for the one form ticked, after the lines they hold",
  dirSwitch.a.active === true && JSON.stringify(dirSwitch.a.scopes) === JSON.stringify([...DIRECTOR_SCOPES, "forms.switch:workshop-request"]), show(dirSwitch));
await kvSet("publicsite_permissions", { roles: {} });
const dirNoSwitch = await status(SUB.dir);
check("PUBLIC-FORM-SWITCH-GRANT: …and none without the tick", !dirNoSwitch.a.scopes.some((x) => x.startsWith("forms.switch:")), show(dirNoSwitch));
await kvSet("publicsite_permissions", { roles: { director: { add: [], remove: ["forms.read:email-list"] } } });
const oneTickOff = await status(SUB.dir);
check("a director's tick taken away in the setting narrows the next answer to what is left",
  oneTickOff.faults.length === 0 && oneTickOff.a.active === true &&
  JSON.stringify(oneTickOff.a.scopes) === JSON.stringify(DIRECTOR_SCOPES.slice(0, 2)), show(oneTickOff));
await kvSet("publicsite_permissions", { roles: { director: { add: [], remove: DIRECTOR_SCOPES } } });
const allTicksOff = await status(SUB.dir);
check("every tick taken away: `active: false`", closed(allTicksOff), show(allTicksOff));
await kvSet("publicsite_permissions", { firstName: false });
const noName = await status(SUB.dir);
check("first names switched off: still active, with the scopes, and an empty name", noName.faults.length === 0 &&
  noName.a.active === true && noName.a.name === "" && noName.a.scopes.length === 3, show(noName));
await kvDel("publicsite_permissions");

for (const [what, extra] of [
  ["a client that is not the public site", { client: "somebody-else" }],
  ["no nonce", { nonce: "" }],
  ["a nonce shorter than 8 characters", { nonce: "short" }],
  ["a nonce with a character outside the URL-safe set", { nonce: "abcdefgh!" }],
  ["no subject", { sub: "" }],
  ["a subject that is not a string", { sub: 12345678 }],
  ["a subject longer than 200 characters", { sub: "s".repeat(201) }],
]) {
  const r = await ask(SUB.dir, {}, extra);
  check(`${what} is refused in the sign-in's own words, with no note`, r.json && r.json.ok === false && r.json.error === REFUSED &&
    !("assertion" in r.json) && !("sig" in r.json), r.text.slice(0, 160));
}

/* The sign-in itself, end to end, so the two notes are proved to be one shape: a director asks for a code, the public
   site's server trades it, and then asks about the same person. */
const REDIRECT = "https://example.org/api/auth/callback";
process.env.PUBLIC_SSO_CLIENTS = JSON.stringify({ [STATUS_CLIENT]: { redirect: REDIRECT } });
const verifier = crypto.randomBytes(32).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const signNonce = askNonce();
const authz = await publicSiteRoutes.publicSsoAuthorize.run({ body: { client: STATUS_CLIENT, redirect: REDIRECT,
  state: crypto.randomBytes(16).toString("base64url"), challenge, nonce: signNonce }, session: SESSION });
const code = authz && authz.ok ? authz.formPost.fields.code : "";
check("a director signed in here is given a code for the public site", !!code, JSON.stringify(authz).slice(0, 200));
const token = await call("publicSsoToken", { client: STATUS_CLIENT, code, verifier, redirect: REDIRECT });
const signFaults = noteFaults(token, SUB.dir, signNonce);
check("the public site's server trades it for a good note: active, with the director's name and scopes",
  signFaults.length === 0 && token.json.assertion.active === true && token.json.assertion.name === "Dora" &&
  JSON.stringify(token.json.assertion.scopes) === JSON.stringify(DIRECTOR_SCOPES), signFaults.join("; ") || token.text.slice(0, 200));
const asked = await status(SUB.dir);
check("asking again straight after gives the same person, the same name and the same scopes, in the same fields",
  asked.faults.length === 0 && signFaults.length === 0 && sameBut(asked) === sameBut({ a: token.json.assertion }), `${sameBut(asked)} · ${signFaults.length ? "" : sameBut({ a: token.json.assertion })}`);
check("the code is spent: a second trade is refused", ((await call("publicSsoToken", { client: STATUS_CLIENT, code, verifier, redirect: REDIRECT })).json || {}).error === REFUSED);
delete process.env.PUBLIC_SSO_CLIENTS;

check("none of the questions wrote to the edit log", (await sql`SELECT COUNT(*)::int AS n FROM edits`)[0].n === editsBefore);
check("and none of them stored anything beside the one sign-in code", (await sql`SELECT COUNT(*)::int AS n FROM public_sso_codes`)[0].n === codesBefore + 1);
delete process.env.PUBLIC_SSO_SECRET;

/* ---------------------------------------------------------------- PUBLIC-TEAM-PROFILES */
head("The team page's list, and what a member controls");
{
  const { contentRoutes: CR } = await imp("netlify/actions/content.mjs");
  const put = (u, name, profile, active = true) => sql`INSERT INTO people (username, subject, name, tier, active, must_change, profile)
    VALUES (${u}, ${"sub-" + u}, ${name}, 'member', ${active}, FALSE, ${JSON.stringify(profile)}::jsonb)
    ON CONFLICT (username) DO UPDATE SET profile = EXCLUDED.profile, name = EXCLUDED.name, active = EXCLUDED.active`;
  await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || '{"test": true}'::jsonb`;
  const SS = "SPILL Student Supporter";
  await put("team.dir@example.org", "Dana Teamfictional", { memberType: "Staff", roleLevel: "Director", internalTitle: "Director of Programs", bio: "First fictional paragraph.\n\nSecond one.", pronouns: "they/them", expectedGrad: "2027", phone: "608-555-0100", payrollSlot: "01 ED", workdayId: "1234567", tShirt: "M", minHrs: "5" });
  await put("team.assoc@example.org", "Abel Teamfictional", { memberType: "Staff", roleLevel: "Associate Director", internalTitle: "Associate Director of Outreach" });
  await put("team.staff@example.org", "Sol Teamfictional", { memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Programs Coordinator" });
  await put("team.vol@example.org", "Val Teamfictional", { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: "Outreach Volunteer" });
  await put("team.adv@example.org", "Ari Teamfictional", { memberType: "Advisor", roleLevel: "Advisor", internalTitle: "Faculty Advisor" });
  await put("team.off@example.org", "Olive Teamfictional", { memberType: "Staff", internalTitle: "Coordinator", publicOff: true });
  await put("team.ss@example.org", "Sam Teamfictional", { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: SS, spillRole: SS });
  await put("team.both@example.org", "Bo Teamfictional", { memberType: "Staff", roleLevel: "Peer Facilitator", internalTitle: `Peer Facilitator, ${SS}`, spillRole: SS });
  await put("team.test@example.org", "Tess Teamfictional", { memberType: "Staff", internalTitle: "Coordinator", test: true });
  await put("team.unlisted@example.org", "Uma Teamfictional", { memberType: "Staff", internalTitle: "Coordinator", spillUnlisted: true });
  await put("team.gone@example.org", "Gil Teamfictional", { memberType: "Staff", internalTitle: "Coordinator" }, false);
  await put("team.twin@example.org", "Dana Teamfictional", { memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Coordinator" });
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  await kvSet("photo:team.dir@example.org", PNG);
  await kvSet("photo:team.staff@example.org", "https://example.org/a-linked-photo.jpg");
  const read = async () => (await call("publicTeam")).json;
  const byName = (r, n) => (r.people || []).find((p) => String(p.name || "").startsWith(n));
  check("PUBLIC-TEAM-PROFILES: an unsigned read answers like an unknown action", isUnknown(await call("publicTeam", {}, { unsigned: true })));
  const r1 = await read();
  check("PUBLIC-TEAM-PROFILES: the answer is bss.team/1", r1.ok === true && r1.schema === "bss.team/1" && !Number.isNaN(Date.parse(r1.generatedAt)) && Array.isArray(r1.people), JSON.stringify(r1).slice(0, 200));
  const d1 = byName(r1, "Dana");
  check("PUBLIC-TEAM-PROFILES: with no choice made, an account is in the answer with published exactly true", !!d1 && d1.published === true && d1.title === "Director of Programs", JSON.stringify(d1));
  check("PUBLIC-TEAM-PROFILES: with no choice made, the account's own address shows — email is on by default (his ruling, 12 Nov 2026, 17:34)", !!d1 && d1.contact === "team.dir@example.org" && byName(r1, "Abel").contact === "team.assoc@example.org", JSON.stringify([d1 && d1.contact, byName(r1, "Abel")]));
  const ALLOWED = ["bio", "classYear", "contact", "group", "id", "name", "order", "photo", "pronouns", "published", "role", "slug", "title"];
  check("PUBLIC-TEAM-PROFILES: only the contract's fields cross, for every person", (r1.people || []).every((p) => Object.keys(p).every((k) => ALLOWED.includes(k))), JSON.stringify((r1.people || []).map((p) => Object.keys(p).filter((k) => !ALLOWED.includes(k)))));
  const text1 = JSON.stringify(r1);
  check("PUBLIC-TEAM-PROFILES: no phone, roster, SSID, tier, permission or private email crosses", !/608-555-0100|01 ED|1234567|example\.org|"tier"|"grants"|minHrs/.test(text1.replace(/https:\/\/home\.badgersupports\.org/g, "").replace(/"contact":"[^"]*"/g, '"contact":""')), text1.slice(0, 300));
  check("PUBLIC-TEAM-PROFILES: the id is opaque, not the account or the subject", !!d1 && /^p[0-9a-f]{24}$/.test(d1.id) && !d1.id.includes("team"), d1 && d1.id);
  check("PUBLIC-TEAM-PROFILES: the bio is paragraphs", !!d1 && JSON.stringify(d1.bio) === JSON.stringify(["First fictional paragraph.", "Second one."]), JSON.stringify(d1 && d1.bio));
  const groups = Object.fromEntries((r1.people || []).map((p) => [p.name.split(" ")[0], p.group]));
  check("PUBLIC-TEAM-PROFILES: each person is in the group their record says", ((r1.people || []).find((p) => p.title === "Director of Programs") || {}).group === "directors" && groups.Abel === "associate-directors" && groups.Sol === "staff" && groups.Val === "volunteers" && groups.Ari === "advisors", JSON.stringify(groups));
  check("PUBLIC-TEAM-PROFILES: a test account, an unlisted one and a suspended one are not in the answer", !byName(r1, "Tess") && !byName(r1, "Uma") && !byName(r1, "Gil"));
  check("PUBLIC-TEAM-PROFILES: an account an admin has taken off the page is not in the answer at all — no name, photo or bio (his ruling, 12 Nov 2026, 17:34)", !byName(r1, "Olive"), JSON.stringify((r1.people || []).map((p) => p.name)));
  check("PUBLIC-TEAM-PROFILES: someone whose only role is Student Supporter is not shown until they opt in", !byName(r1, "Sam"));
  const bo1 = byName(r1, "Bo");
  check("PUBLIC-TEAM-PROFILES: someone with another role is shown under it, and the words Student Supporter do not appear", !!bo1 && bo1.title === "Peer Facilitator" && !/student supporter/i.test(JSON.stringify(bo1)), JSON.stringify(bo1));
  const save = (u, body) => CR.saveMyPublicProfile.run({ body, session: { u, t: "member" } });
  const repeatedTitle = "Director of Outreach, Student Supporter / SPILL Student Supporter";
  await put("team.repeated@example.org", "Riley Repeatedfictional", { memberType: "Student Supporter / SPILL Student Supporter", roleLevel: "Director", internalTitle: repeatedTitle });
  const repeatedOff = byName(await read(), "Riley");
  check("PUBLIC-TEAM-PROFILES: every repeated supporter label is suppressed before opt-in while the other role remains", !!repeatedOff && repeatedOff.title === "Director of Outreach" && repeatedOff.role === "Director" && !/student\s+supporter/i.test(JSON.stringify(repeatedOff)), JSON.stringify(repeatedOff));
  await save("team.repeated@example.org", { supporter: true });
  const repeatedOn = byName(await read(), "Riley");
  check("PUBLIC-TEAM-PROFILES: opting in preserves the recorded supporter labels and the other role", !!repeatedOn && repeatedOn.title === repeatedTitle && repeatedOn.role === "Director", JSON.stringify(repeatedOn));
  await save("team.repeated@example.org", { supporter: false });
  for (const [suffix, title] of [["and", "Student Supporter and Student Supporter"], ["mixed", "Student Supporter, / & and SPILL Student Supporter"], ...[["hyphen", "-"], ["en-dash", "–"], ["em-dash", "—"], ["brackets", "[]"], ["middle-dot", "·"], ["dash-and", "— and —"]].map(([suffix, separator]) => [suffix, `Student Supporter ${separator} SPILL Student Supporter`])]) {
    const username = `team.repeated-${suffix}@example.org`, name = `Only ${suffix} Fictional`;
    await put(username, name, { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: title, spillRole: SS });
    check(`PUBLIC-TEAM-PROFILES: supporter-only repeated ${suffix} labels stay out without opt-in`, !byName(await read(), name));
    await save(username, { supporter: true });
    check(`PUBLIC-TEAM-PROFILES: supporter-only repeated ${suffix} labels are preserved after opt-in`, byName(await read(), name)?.title === title);
    await save(username, { supporter: false });
  }
  await put("team.planning@example.org", "Planning Fictional", { memberType: "Staff", roleLevel: "Director", internalTitle: "Planning and Development Director and Student Supporter and SPILL Student Supporter", spillRole: SS });
  check("PUBLIC-TEAM-PROFILES: suppressing supporter labels preserves a legitimate title's internal conjunction", byName(await read(), "Planning").title === "Planning and Development Director");
  for (const [suffix, title, wanted] of [["hyphen-role", "Co-Director and Student Supporter", "Co-Director"], ["unicode-role", "支持主任 and Student Supporter", "支持主任"], ["no-supporter-title", "Planning and Development Co-Director", "Planning and Development Co-Director"]]) {
    const name = `Actual ${suffix} Fictional`;
    await put(`team.${suffix}@example.org`, name, { memberType: "Staff", roleLevel: "Director", internalTitle: title, spillRole: SS });
    check(`PUBLIC-TEAM-PROFILES: the recorded ${suffix} title is preserved`, byName(await read(), name)?.title === wanted);
  }
  const op1 = await save("team.ss@example.org", { supporter: true });
  const r2 = await read();
  check("PUBLIC-TEAM-PROFILES: opting in shows a Student Supporter, in those words", op1.ok === true && !!byName(r2, "Sam") && /student supporter/i.test(byName(r2, "Sam").title), JSON.stringify(byName(r2, "Sam")));
  await save("team.both@example.org", { supporter: true });
  check("PUBLIC-TEAM-PROFILES: …and someone with another role then shows it too", /student supporter/i.test(byName(await read(), "Bo").title));
  const off1 = await save("team.dir@example.org", { show: false, supporter: false });
  check("PUBLIC-TEAM-PROFILES: no save takes a person off the page — the retired switch's word in a save changes nothing", off1.ok === true && !!off1._log && ((await read()).people || []).some((p) => p.title === "Director of Programs"), JSON.stringify(off1));
  await save("team.dir@example.org", { supporter: false });
  /* the address: the member's own Connect address, shown only by their one switch; no other address exists to show */
  const onS = await save("team.staff@example.org", { email: true, contact: "programs@badgersupports.org" });
  const onV = await save("team.vol@example.org", { email: true });
  const r3 = await read();
  check("PUBLIC-TEAM-PROFILES: the address shown is the account's own — a save naming another address changes nothing, and a member who never answered shows by default", onS.ok === true && onV.ok === true && byName(r3, "Sol").contact === "team.staff@example.org" && byName(r3, "Val").contact === "team.vol@example.org" && byName(r3, "Ari").contact === "team.adv@example.org", JSON.stringify([onS, byName(r3, "Sol").contact]));
  await save("team.staff@example.org", { email: false });
  check("PUBLIC-TEAM-PROFILES: switched off, no address is shown", !("contact" in byName(await read(), "Sol")));
  await save("team.vol@example.org", { email: false });
  /* the handover from the retired typed-in address, read off stored profiles directly */
  await sql`UPDATE people SET profile = profile || '{"publicContact": "team.adv@example.org"}'::jsonb WHERE username = 'team.adv@example.org'`;
  await sql`UPDATE people SET profile = profile || '{"publicContact": "abel-elsewhere@example.org"}'::jsonb WHERE username = 'team.assoc@example.org'`;
  const rH = await read();
  check("PUBLIC-TEAM-PROFILES: a stored typed-in address decides nothing — both members show their account address, the typed-in one never appears", byName(rH, "Ari").contact === "team.adv@example.org" && byName(rH, "Abel").contact === "team.assoc@example.org" && !JSON.stringify(rH).includes("abel-elsewhere"), JSON.stringify([byName(rH, "Ari"), byName(rH, "Abel")]));
  await sql`UPDATE people SET profile = profile - 'publicContact' WHERE username IN ('team.adv@example.org', 'team.assoc@example.org')`;
  /* the admin's removal, through the real action: the whole entry goes, and comes back on restore */
  const { peopleRoutes: PR } = await imp("netlify/actions/people.mjs");
  check("PUBLIC-TEAM-PROFILES: the removal action is a super admin's, like the test-account mark", PR.adminSetPublicOff.tier === "super", PR.adminSetPublicOff.tier);
  await put("team.rm@example.org", "Remy Teamfictional", { memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Programs Coordinator" });
  check("PUBLIC-TEAM-PROFILES: the removal case starts on the page, address showing", byName(await read(), "Remy")?.contact === "team.rm@example.org");
  const rmRemy = await PR.adminSetPublicOff.run({ body: { username: "team.rm@example.org", publicOff: true } });
  check("PUBLIC-TEAM-PROFILES: an admin removal takes the whole entry off the page — no name, photo or bio", rmRemy.ok === true && !byName(await read(), "Remy"), JSON.stringify(rmRemy));
  const backRemy = await PR.adminSetPublicOff.run({ body: { username: "team.rm@example.org", publicOff: false } });
  check("PUBLIC-TEAM-PROFILES: restoring puts the entry back, address and all", backRemy.ok === true && byName(await read(), "Remy")?.contact === "team.rm@example.org");
  /* the slug */
  const slugs = (r3.people || []).map((p) => p.slug);
  check("PUBLIC-TEAM-PROFILES: every slug is lower case with single hyphens, and none repeats, a shared name included", slugs.every((x) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x)) && new Set(slugs).size === slugs.length && slugs.includes("dana-teamfictional") && slugs.includes("dana-teamfictional-2"), JSON.stringify(slugs));
  const before = byName(r3, "Abel").slug;
  await sql`UPDATE people SET name = 'Abel Renamedfictional' WHERE username = 'team.assoc@example.org'`;
  check("PUBLIC-TEAM-PROFILES: a slug stays when the name changes", byName(await read(), "Abel").slug === before && byName(await read(), "Abel").name === "Abel Renamedfictional");
  /* the photo */
  const dir = (await read()).people.find((p) => p.slug === "dana-teamfictional" || p.photo);
  const sol = byName(await read(), "Sol");
  check("PUBLIC-TEAM-PROFILES: an uploaded photo has an address Connect serves; a linked one has none", !!dir.photo && new RegExp(`^https://home\\.badgersupports\\.org/p/${dir.id}\\?v=[0-9a-f]{32}$`).test(dir.photo.url) && !!dir.photo.alt && !("photo" in sol), JSON.stringify([dir.photo, sol.photo]));
  const fetchPhoto = (id, method = "GET") => handler(new Request(`https://home.badgersupports.org/p/${id}`, { method }), {});
  const got = await fetchPhoto(dir.id);
  const bytes = Buffer.from(await got.arrayBuffer());
  check("PUBLIC-TEAM-PROFILES: the address answers with the picture, and sets no cookie", got.status === 200 && got.headers.get("content-type") === "image/png" && bytes.subarray(1, 4).toString() === "PNG" && !got.headers.get("set-cookie"), `${got.status} ${got.headers.get("content-type")}`);
  const holdStart = statementsAsked();
  const again = await fetchPhoto(dir.id);
  check("PUBLIC-TEAM-PROFILES: a repeat fetch inside the five-minute hold asks the database nothing", again.status === 200 && statementsAsked() - holdStart === 0, `${again.status} ${statementsAsked() - holdStart}`);
  check("PUBLIC-TEAM-PROFILES: a guessed address and a malformed one answer nothing", (await fetchPhoto("p" + "0".repeat(24))).status === 404 && (await fetchPhoto("nonsense")).status === 404);
  const solPhoto = await fetchPhoto(sol.id);
  check("PUBLIC-TEAM-PROFILES: a linked photo is never served", solPhoto.status === 404, String(solPhoto.status));
  await sql`UPDATE people SET profile = profile || '{"spillUnlisted": true}'::jsonb WHERE username = 'team.dir@example.org'`;
  const heldHidden = await fetchPhoto(dir.id);
  check("PUBLIC-TEAM-PROFILES: unlisted inside the hold, the address still answers — the accepted five-minute removal latency", heldHidden.status === 200, String(heldHidden.status));
  useTeamPhotoHold(5 * 60 * 1000);
  const hidden = await fetchPhoto(dir.id);
  check("PUBLIC-TEAM-PROFILES: unlisted from SPILL, the photo's address stops answering once the hold lapses — no profile switch does this now", hidden.status === 404, String(hidden.status));
  await sql`UPDATE people SET profile = profile - 'spillUnlisted' WHERE username = 'team.dir@example.org'`;
  /* Completion requirements are prompts, never a condition for a public profile. */
  const settingsSave = (body) => publicRoutes.adminSavePublicProfileSettings.run({ body, session: { u: DIR, t: "super" } });
  const own = (u, body = {}) => publicRoutes.publicProfileCompletion.run({ body, session: { u, t: "member" } });
  check("P1: completion read is user tier and settings write is super tier", publicRoutes.publicProfileCompletion.tier === "user" && publicRoutes.adminSavePublicProfileSettings.tier === "super");
  check("P1: requirements start empty", JSON.stringify((await own("team.staff@example.org")).settings) === JSON.stringify({ required: [], version: 0 }));
  await put("team.empty@example.org", "", {});
  await put("team.unicode@example.org", "李明", {});
  const incomplete = (await read()).people;
  const empty = incomplete.find((p) => !p.name);
  const unicode = incomplete.find((p) => p.name === "李明");
  check("P1: empty eligible profile is present without invented name/title/role", !!empty && !Object.hasOwn(empty, "title") && !Object.hasOwn(empty, "role") && empty.bio.length === 0, JSON.stringify(empty));
  check("P1: names without Latin letters get a stable opaque fallback, not an account address", !!unicode && unicode.slug === `profile-${unicode.id.slice(1)}` && !!empty && empty.slug === `profile-${empty.id.slice(1)}`);
  check("P1: opaque slug is unchanged on the next export", (await read()).people.find((p) => p.id === empty.id).slug === empty.slug);
  const firstReq = await settingsSave({ expectedVersion: 0, required: ["bio", "photo"] });
  check("P1: required public fields are saved with a new version and audit details", firstReq.ok === true && firstReq.settings.version === 1 && firstReq._log.target === "public_profile_settings");
  const missing = await own("team.staff@example.org", { username: "team.dir@example.org" });
  check("P1: own completion reports the actual missing details, never another requested account", JSON.stringify(missing.missing) === JSON.stringify(["bio", "photo"]) && missing.eligible === true, JSON.stringify(missing));
  check("P1: required details do not hide incomplete profiles", !!byName(await read(), "Sol") && (await read()).people.some((p) => p.id === empty.id));
  for (const field of ["phone", "payrollSlot", "publicOff", "publicSupporter", "spillRole", "contact"]) {
    const bad = await settingsSave({ expectedVersion: 1, required: [field] });
    check(`P1: private or disclosure field ${field} cannot be made required`, bad.ok === false && (await own("team.staff@example.org")).settings.version === 1);
  }
  const stale = await settingsSave({ expectedVersion: 0, required: [] });
  check("P1: a stale settings save changes nothing", stale.ok === false && (await own("team.staff@example.org")).settings.required.length === 2);
  const raced = await Promise.all([settingsSave({ expectedVersion: 1, required: ["bio"] }), settingsSave({ expectedVersion: 1, required: ["photo"] })]);
  check("P1: overlapping settings saves allow exactly one winner", raced.filter((r) => r.ok).length === 1 && (await own("team.staff@example.org")).settings.version === 2, JSON.stringify(raced));
  await settingsSave({ expectedVersion: 2, required: ["bio", "photo"] });
  await CR.saveMyBio.run({ body: { bio: "A completed fictional biography." }, session: { u: "team.staff@example.org" } });
  await kvSet("photo:team.staff@example.org", PNG);
  check("P1: completing the chosen fields clears the missing-detail prompt", (await own("team.staff@example.org")).missing.length === 0);
  await kvSet("photo:team.staff@example.org", "https://example.org/a-linked-photo.jpg");
  check("P1: a linked photo does not satisfy the uploaded-photo requirement", JSON.stringify((await own("team.staff@example.org")).missing) === JSON.stringify(["photo"]));
  check("P1: accounts that are not shown receive no completion prompt", (await own("team.unlisted@example.org")).eligible === false && !(await own("team.unlisted@example.org")).missing.length);
  await save("team.ss@example.org", { supporter: false });
  check("P1: completion requirements never opt in a Student Supporter", !(await own("team.ss@example.org")).eligible && !byName(await read(), "Sam"));
  await save("team.dir@example.org", { supporter: false });
  const photoBefore = byName(await read(), "Dana").photo.url;
  const changedPNG = PNG.replace("AAAAfFcSJ", "AAAAfFcSK");
  await kvSet("photo:team.dir@example.org", changedPNG);
  const photoAfter = byName(await read(), "Dana").photo.url;
  check("P1: an uploaded-photo change versions the address but keeps the opaque path", photoBefore !== photoAfter && new URL(photoBefore).pathname === new URL(photoAfter).pathname);
  const cache = (await fetchPhoto(dir.id)).headers.get("cache-control");
  check("P1: photo cache lasts at most five minutes and revalidates", /max-age=300/.test(cache) && /must-revalidate/.test(cache), cache);
  await kvSet("photo:team.dir@example.org", PNG);
  publicTeamFixture = await read();
  check("P1: public fixture contains no completion settings or private field values", !/public_profile_settings|payrollSlot|workdayId|example\.org/.test(JSON.stringify(publicTeamFixture).replace(/"contact":"[^"]*"/g, '"contact":""')));
  const { createSession, sessionCookie } = await imp("netlify/lib/auth.mjs");
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('team.super@example.org', 'Super Fictional', 'super', TRUE, FALSE)`;
  const userCall = async (u, tier, action, body) => {
    await CR.acceptNotice.run({ session: { u }, body: { docId: "legal" }, req: new Request("https://example.org/") });
    const token = await createSession(u, tier);
    const r = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json", cookie: sessionCookie(token).split(";")[0] }, body: JSON.stringify({ action, ...body }) }), {});
    return r.json();
  };
  const memberWrite = await userCall("team.staff@example.org", "member", "adminSavePublicProfileSettings", { expectedVersion: 3, required: [] });
  const directorWrite = await userCall(DIR, "director", "adminSavePublicProfileSettings", { expectedVersion: 3, required: [] });
  check("P1: real handler refuses member and director settings writes", memberWrite.ok === false && directorWrite.ok === false);
  const superWrite = await userCall("team.super@example.org", "super", "adminSavePublicProfileSettings", { expectedVersion: 3, required: ["name"] });
  check("P1: real super-admin handler saves requirements", superWrite.ok === true && superWrite.settings.version === 4, JSON.stringify(superWrite));
  const snapshot = await CR.adminSnapshotSite.run({ body: { note: "Fictional completion settings restore test" }, session: { u: "team.super@example.org", t: "super" } });
  await settingsSave({ expectedVersion: 4, required: ["photo"] });
  await CR.adminRollbackSite.run({ body: { v: snapshot.version, apply: true }, session: { u: "team.super@example.org", t: "super" } });
  check("P1: restore points carry the completion requirements", JSON.stringify((await own("team.staff@example.org")).settings) === JSON.stringify({ required: ["name"], version: 4 }));
  const memberRead = await userCall("team.staff@example.org", "member", "publicProfileCompletion", {});
  check("P1: real member handler reads own completion state", memberRead.ok === true && memberRead.eligible === true && memberRead.missing.length === 0, JSON.stringify(memberRead));
  /* Public presentation is explicit, without editing the roster's permissions or eligibility. */
  const { publicGroupOf, publicOrderOf } = await imp("netlify/lib/team-display.mjs");
  const classification = [
    [{ roleLevel: "Associate Director", memberType: "Volunteer" }, "associate-directors"],
    [{ roleLevel: "Coordinator", memberType: "Volunteer" }, "volunteers"],
    [{ roleLevel: "Coordinator", memberType: "Staff" }, "staff"],
    [{ roleLevel: "Peer Facilitator", memberType: "Volunteer" }, "volunteers"],
    [{ roleLevel: "Peer Facilitator", memberType: "Staff" }, "staff"],
    [{ roleLevel: "Director", memberType: "Advisor" }, "advisors"],
  ];
  check("TEAM-DISPLAY: explicit source role and member category preserve associate and volunteer distinctions", classification.every(([p, g]) => publicGroupOf(p) === g));
  const ranked = ["Executive Director", "Managing Director", "Director of Business Development", "Director of Outreach", "Director of Advancement (Wellness & Support)", "Director of Education", "Director of Development", "Director of Engagement", "Director of Workshops (Programs)", "Director of Craft Nights (Programs)"];
  check("TEAM-DISPLAY: established director positions have their explicit presentation order", ranked.every((title, i) => publicOrderOf({ internalTitle: title }, "directors") === (i + 1) * 10));
  check("TEAM-DISPLAY: technical associate and digital outreach aliases rank, unrelated titles do not borrow a keyword", publicOrderOf({ internalTitle: "Associate Technical Director" }, "associate-directors") === 40 && publicOrderOf({ internalTitle: "Digital Outreach Coordinator" }, "staff") === 20 && publicOrderOf({ internalTitle: "Deputy to the Executive Director" }, "directors") === 99999);
  const displayRead = () => publicRoutes.adminPublicTeamDisplay.run({});
  const displaySave = (person, display, extra = {}) => publicRoutes.adminSavePublicTeamDisplay.run({ body: { id: person.id, expectedName: person.name, expectedVersion: person.display.version, expectedRoleVersion: person.sourceRoleVersion, display, ...extra } });
  const solBefore = (await displayRead()).people.find((p) => p.name.startsWith("Sol "));
  const profileBefore = (await sql`SELECT profile FROM people WHERE username = 'team.staff@example.org'`)[0].profile;
  const override = await displaySave(solBefore, { title: "Programs Coordinator", group: "volunteers", order: 0 });
  const solDisplay = byName(await read(), "Sol");
  check("TEAM-DISPLAY: title/group/zero order save and export without exposing private metadata", override.ok && solDisplay.title === "Programs Coordinator" && solDisplay.group === "volunteers" && solDisplay.order === 0 && !Object.hasOwn(solDisplay, "publicDisplay"));
  const profileAfter = (await sql`SELECT profile FROM people WHERE username = 'team.staff@example.org'`)[0].profile;
  delete profileAfter.publicDisplay;
  check("TEAM-DISPLAY: presentation edits preserve every original roster field", canonicalJson(profileBefore) === canonicalJson(profileAfter));
  check("TEAM-DISPLAY: stale writes and wrong current names are refused", !(await displaySave(solBefore, { title: "", group: "", order: null })).ok && !(await displaySave({ ...solBefore, name: "Wrong Fictional" }, { title: "", group: "", order: null })).ok);
  const solNow = (await displayRead()).people.find((p) => p.id === solBefore.id);
  const invalid = [NaN, Infinity, -1, 100000, 1.2, "2"];
  check("TEAM-DISPLAY: malformed public order never coerces to a rank", (await Promise.all(invalid.map((order) => displaySave(solNow, { title: "", group: "staff", order })))).every((r) => !r.ok));
  const won = await Promise.all([displaySave(solNow, { title: "", group: "staff", order: 3 }), displaySave(solNow, { title: "", group: "staff", order: 4 })]);
  check("TEAM-DISPLAY: simultaneous stale saves have exactly one winner", won.filter((r) => r.ok).length === 1);
  const resetPerson = (await displayRead()).people.find((p) => p.id === solBefore.id);
  await sql`UPDATE people SET name = 'Sol Renamedfictional' WHERE username = 'team.staff@example.org'`;
  check("TEAM-DISPLAY: name changes preserve role-bound presentation", byName(await read(), "Sol").order === won.find((r) => r.ok).display.order);
  await sql`UPDATE people SET name = 'Sol Teamfictional', profile = profile || '{"roleLevel":"Volunteer","memberType":"Volunteer"}'::jsonb WHERE username = 'team.staff@example.org'`;
  const staleRole = (await displayRead()).people.find((p) => p.id === solBefore.id);
  check("TEAM-DISPLAY: role changes expire old public title/group/order and flag review", staleRole.stale && byName(await read(), "Sol").group === "volunteers" && byName(await read(), "Sol").order === 99999 && !(await displaySave(resetPerson, { title: "", group: "", order: null })).ok);
  await sql`UPDATE people SET profile = profile || '{"roleLevel":"Coordinator","memberType":"Staff"}'::jsonb WHERE username = 'team.staff@example.org'`;
  await displaySave(resetPerson, { title: "", group: "", order: null });
  check("TEAM-DISPLAY: explicit reset returns to current source role/title/order", byName(await read(), "Sol").group === "staff" && byName(await read(), "Sol").title === "Programs Coordinator" && byName(await read(), "Sol").order === 50);
  const beforeOff = (await displayRead()).people.find((p) => p.name.startsWith("Sam "));
  check("TEAM-DISPLAY: unlisted profiles are absent from the editor, and so is a person an admin took off the page — the editor curates who is shown, and the person's own screen is where an admin restores them", !beforeOff && !(await displayRead()).people.some((p) => /^Uma/.test(p.name)) && !(await displayRead()).people.some((p) => /^Olive/.test(p.name)));
  const supporterDisplay = (await displayRead()).people.find((p) => p.name.startsWith("Bo "));
  await displaySave(supporterDisplay, { title: "Student Supporter and Programs Coordinator", group: "staff", order: 0 });
  await save("team.both@example.org", { supporter: false });
  check("TEAM-DISPLAY: presentation titles do not bypass supporter disclosure", !/student supporter/i.test(byName(await read(), "Bo").title));
  check("TEAM-DISPLAY: real handler refuses member and director presentation writes", !(await userCall("team.staff@example.org", "member", "adminSavePublicTeamDisplay", {})).ok && !(await userCall(DIR, "director", "adminSavePublicTeamDisplay", {})).ok);
  check("TEAM-DISPLAY: real handler allows super-admin presentation read", (await userCall("team.super@example.org", "super", "adminPublicTeamDisplay", {})).ok);
  const acorn = await import("acorn"), walker = await import("acorn-walk");
  const tree = acorn.parse(appSrc, { ecmaVersion: 2022 }), functions = new Map();
  walker.simple(tree, { FunctionDeclaration(node) { if (node.id) functions.set(node.id.name, appSrc.slice(node.start, node.end)); } });
  const helperNames = ["teamWithoutSupporterM", "portraitUploadOfM", "portraitDriveUrlM", "publicPortraitOfM", "publicDisplayOfM", "publicRoleBasisM", "effectivePublicDisplayM", "publicGroupOfM", "publicOrderOfM", "teamMockDisplayRows", "teamFields", "teamMockCompletion"];
  const helpers = helperNames.map((name) => { if (!functions.has(name)) throw new Error(name); return functions.get(name); }).join("\n");
  const mockStart = appSrc.indexOf('      if (action === "adminPublicTeamDisplay")'), mockEnd = appSrc.indexOf("      /* END PUBLIC PROFILE COMPLETION */", mockStart);
  const makeDispatch = new Function("shownName", "spillRolesOf", "edt", "crypto", "TextEncoder", "var TEAM_GROUPS_M = ['directors','associate-directors','staff','volunteers','advisors'];\n" + helpers + "\nreturn function(action,p,s,done,fmt,put,store,rec,u){" + appSrc.slice(mockStart, mockEnd) + "\n};");
  const dispatch = makeDispatch(shownName, spillRolesOf, (key, value) => value, crypto.webcrypto, TextEncoder);
  const serverPerson = (await sql`SELECT username, subject, name, active, profile FROM people WHERE username = 'team.staff@example.org'`)[0];
  let mockState = { users: { [serverPerson.username]: { ...serverPerson, tier: "super", admin: true } }, photos: {} };
  const invokeMock = (action, body = {}) => new Promise((resolve, reject) => {
    const snapshot = structuredClone(mockState);
    Promise.resolve(dispatch(action, body, snapshot, resolve, mockFmt, (next) => { mockState = structuredClone(next); }, () => structuredClone(mockState), snapshot.users[serverPerson.username], serverPerson.username)).catch(reject);
  });
  const mockPerson = (await invokeMock("adminPublicTeamDisplay")).people[0], realPerson = (await displayRead()).people.find((p) => p.id === mockPerson.id);
  check("TEAM-DISPLAY: Mock read matches the real projection and private role marker", canonicalJson(mockPerson) === canonicalJson(realPerson));
  const mockBody = { id: mockPerson.id, expectedName: mockPerson.name, expectedVersion: mockPerson.display.version, expectedRoleVersion: mockPerson.sourceRoleVersion, display: { title: "", group: "staff", order: 8 } };
  const mockRaces = await Promise.all([invokeMock("adminSavePublicTeamDisplay", mockBody), invokeMock("adminSavePublicTeamDisplay", mockBody)]);
  check("TEAM-DISPLAY: concurrent Mock saves have exactly one winner like the real server", mockRaces.filter((r) => r.ok).length === 1);
  const badPhotoMock = await invokeMock("adminSavePublicTeamDisplay", { ...mockBody, expectedVersion: mockPerson.display.version + 1, photo: { dataUrl: 7, portrait: "nonsense" } });
  check("TEAM-DISPLAY: malformed Mock photo is a normal refusal, not an exception", !badPhotoMock.ok && badPhotoMock.error.includes("Photo"));
  /* Larger portraits stay out of boot/directory and SPILL's thumbnail contract. */
  const THUMB = "data:image/jpeg;base64," + "QUFB".repeat(100), LARGE = "data:image/jpeg;base64," + "QUFB".repeat(10000);
  const completionVersion = (await own("team.empty@example.org")).settings.version;
  await settingsSave({ expectedVersion: completionVersion, required: ["photo", "title"] });
  const completionMock = new Function("shownName", "spillRolesOf", "edt", "crypto", "TextEncoder", "var TEAM_GROUPS_M = ['directors','associate-directors','staff','volunteers','advisors'];\n" + helpers + "\nreturn teamMockCompletion;")(shownName, spillRolesOf, (key, value) => value, crypto.webcrypto, TextEncoder);
  for (const [label, thumbnail, portrait] of [["approved Drive", "https://lh3.googleusercontent.com/d/fictional-image-id-0000000000=w400", ""], ["separate larger", "", LARGE]]) {
    await kvSet("photo:team.empty@example.org", thumbnail); await kvSet("portrait:team.empty@example.org", portrait);
    const entry = (await sql`SELECT name, active, profile FROM people WHERE username = 'team.empty@example.org'`)[0];
    const actual = await own("team.empty@example.org"), mirrored = completionMock(entry, { required: ["title", "photo"] }, thumbnail, portrait);
    check(`TEAM-COMPLETION: ${label} photo satisfies the same field in both halves`, JSON.stringify(actual.missing) === JSON.stringify(["title"]) && canonicalJson(actual.missing) === canonicalJson(mirrored.missing));
  }
  const completionPerson = (await displayRead()).people.find((p) => p.name === "");
  await displaySave(completionPerson, { title: "Fictional Public Title", group: "staff", order: 5 });
  const completedEntry = (await sql`SELECT name, active, profile FROM people WHERE username = 'team.empty@example.org'`)[0];
  check("TEAM-COMPLETION: an active public title override clears the prompt in both halves", (await own("team.empty@example.org")).missing.length === 0 && completionMock(completedEntry, { required: ["title", "photo"] }, "", LARGE).missing.length === 0);
  await sql`UPDATE people SET profile = profile - 'publicDisplay' WHERE username = 'team.empty@example.org'`;
  await kvDel("photo:team.empty@example.org"); await kvDel("portrait:team.empty@example.org");
  await settingsSave({ expectedVersion: completionVersion + 1, required: ["name"] });
  const photoSave = (dataUrl, portrait) => CR.setPhoto.run({ body: { dataUrl, portrait }, session: { u: "team.dir@example.org" } });
  const uploaded = await photoSave(THUMB, LARGE), largeEntry = byName(await read(), "Dana");
  const servedLarge = Buffer.from(await (await fetchPhoto(largeEntry.id)).arrayBuffer());
  check("TEAM-PORTRAIT: public photo serves the separate large bytes and versions those same bytes", uploaded.ok && servedLarge.equals(Buffer.from(LARGE.split(",")[1], "base64")) && largeEntry.photo.url.endsWith(crypto.createHash("sha256").update(LARGE).digest("hex").slice(0, 32)));
  const detailStart = statementsAsked();
  const detailPortrait = await CR.profilePortrait.run({ body: { username: "team.dir@example.org" }, session: { u: "team.staff@example.org" } });
  check("TEAM-PORTRAIT: current person detail reads the larger portrait in one database trip", detailPortrait.photo === LARGE && statementsAsked() - detailStart === 1);
  const directory = await CR.directory.run({ session: { u: "team.staff@example.org" } });
  check("TEAM-PORTRAIT: directory still carries only the small thumbnail", directory.people.find((p) => p.email === "team.dir@example.org").photo === THUMB && !JSON.stringify(directory).includes(LARGE));
  await sql`UPDATE people SET profile = profile || '{"spillUnlisted": true}'::jsonb WHERE username = 'team.dir@example.org'`;
  useTeamPhotoHold(5 * 60 * 1000);
  check("TEAM-PORTRAIT: unlisted from SPILL, the public photo stops once the hold lapses while the member's own detail keeps it — no profile switch does this now", (await fetchPhoto(largeEntry.id)).status === 404 && (await CR.profilePortrait.run({ body: { username: "team.dir@example.org" }, session: { u: "team.dir@example.org" } })).photo === LARGE);
  await sql`UPDATE people SET profile = profile - 'spillUnlisted' WHERE username = 'team.dir@example.org'`;
  await sql`UPDATE people SET active = FALSE WHERE username = 'team.dir@example.org'`;
  check("TEAM-PORTRAIT: inactive profiles have no authenticated portrait", (await CR.profilePortrait.run({ body: { username: "team.dir@example.org" }, session: { u: "team.staff@example.org" } })).photo === "");
  await sql`UPDATE people SET active = TRUE WHERE username = 'team.dir@example.org'`;
  for (const [suffix, profile, memberSees, directorSees] of [["hidden", { spillUnlisted: true }, false, false], ["test", { test: true }, false, true]]) {
    const username = `team.portrait-${suffix}@example.org`;
    await put(username, `Portrait ${suffix} Fictional`, profile); await kvSet(`portrait:${username}`, LARGE);
    const member = await CR.profilePortrait.run({ body: { username }, session: { u: "team.staff@example.org", a: false } });
    const director = await CR.profilePortrait.run({ body: { username }, session: { u: DIR, a: true } });
    const ownPortrait = await CR.profilePortrait.run({ body: {}, session: { u: username, a: false } });
    check(`TEAM-PORTRAIT: ${suffix} visibility matches the directory, including own-person access`, !!member.photo === memberSees && !!director.photo === directorSees && ownPortrait.photo === LARGE);
  }
  await save("team.dir@example.org", { supporter: false });
  const badLarge = await photoSave(THUMB, "data:image/svg+xml;base64,PHN2Zz4=");
  check("TEAM-PORTRAIT: invalid or over-budget portrait changes neither rendition", !badLarge.ok && !(await photoSave(THUMB, "data:image/jpeg;base64," + "A".repeat(800001))).ok && await kvGet("portrait:team.dir@example.org", "") === LARGE && await kvGet("photo:team.dir@example.org", "") === THUMB);
  const old = (await displayRead()).people.find((p) => p.id === largeEntry.id);
  await photoSave(THUMB, LARGE.replace("QUFB", "QkJC"));
  const stalePhoto = await displaySave(old, { title: "", group: "", order: null }, { photo: { dataUrl: THUMB, portrait: LARGE }, expectedPhotoVersion: old.photoVersion });
  check("TEAM-PORTRAIT: delayed photo import cannot replace a newer photo", !stalePhoto.ok && stalePhoto.error.includes("photo changed"));
  await photoSave(THUMB, LARGE);
  await sql`UPDATE people SET profile = profile || '{"spillRole":"Student Supporter"}'::jsonb WHERE username = 'team.dir@example.org'`;
  const spillThumb = "data:image/jpeg;base64," + "QkJC".repeat(100);
  const spillWrite = (await call("spillSetProfilePhoto", { photos: [{ ref: "fictional-large-replace", sub: "sub-team.dir@example.org", dataUrl: spillThumb }] }, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET })).json;
  check("TEAM-PORTRAIT: SPILL replacement clears the old larger portrait while keeping its small-photo contract", spillWrite.ok && spillWrite.results[0].outcome === "saved" && !await kvGet("portrait:team.dir@example.org", "") && (await CR.profilePortrait.run({ body: {}, session: { u: "team.dir@example.org" } })).photo === spillThumb && byName(await read(), "Dana").photo.url !== largeEntry.photo.url);
  await sql`UPDATE people SET profile = profile - 'spillRole' WHERE username = 'team.dir@example.org'`;
  await photoSave(THUMB);
  check("TEAM-PORTRAIT: old-client thumbnail replacement clears the stale larger photo", await kvGet("portrait:team.dir@example.org", "") === "" && (await CR.profilePortrait.run({ body: {}, session: { u: "team.dir@example.org" } })).photo === THUMB);
  await photoSave(THUMB, LARGE);
  await CR.removePhoto.run({ session: { u: "team.dir@example.org" } });
  check("TEAM-PORTRAIT: removal clears both renditions and the public route", !await kvGet("photo:team.dir@example.org", "") && !await kvGet("portrait:team.dir@example.org", "") && (await fetchPhoto(largeEntry.id)).status === 404);
  check("TEAM-PORTRAIT: only exact approved Drive sources normalize to a larger private source", portraitDriveUrl("https://lh3.googleusercontent.com/d/fictional-image-id-0000000000=w400") === "https://lh3.googleusercontent.com/d/fictional-image-id-0000000000=w1024" && ["https://example.org/photo.jpg", "https://lh3.googleusercontent.com.evil.test/d/fictional-image-id-0000000000", "http://lh3.googleusercontent.com/d/fictional-image-id-0000000000", "https://user:pass@lh3.googleusercontent.com/d/fictional-image-id-0000000000", "https://lh3.googleusercontent.com:444/d/fictional-image-id-0000000000"].every((x) => !portraitDriveUrl(x)));
  await kvSet("photo:team.dir@example.org", "https://lh3.googleusercontent.com/d/fictional-image-id-0000000000=w400");
  useTeamPhotoHold(5 * 60 * 1000);
  const driveEntry = byName(await read(), "Dana"), oldFetch = globalThis.fetch;
  let asked = null;
  try {
    globalThis.fetch = async (input, options) => { asked = { input, options }; return new Response(Buffer.from(PNG.split(",")[1], "base64"), { status: 200, headers: { "content-type": "image/png" } }); };
    const gotDrive = await fetchPhoto(driveEntry.id);
    check("TEAM-PORTRAIT: approved Drive source stays behind the opaque route with no redirects or cookies", gotDrive.status === 200 && asked.input.endsWith("=w1024") && asked.options.redirect === "error" && !asked.options.headers.cookie && !JSON.stringify(driveEntry).includes("googleusercontent"));
    globalThis.fetch = async () => new Response("<svg/>", { status: 200, headers: { "content-type": "image/svg+xml" } });
    useTeamPhotoHold(5 * 60 * 1000);
    check("TEAM-PORTRAIT: linked SVG never reaches the public photo route", (await fetchPhoto(driveEntry.id)).status === 404);
    globalThis.fetch = async () => new Response(new Uint8Array(1500001), { status: 200, headers: { "content-type": "image/jpeg" } });
    useTeamPhotoHold(5 * 60 * 1000);
    check("TEAM-PORTRAIT: oversized streamed image is refused without a declared length", (await fetchPhoto(driveEntry.id)).status === 404);
  } finally { globalThis.fetch = oldFetch; }
  await kvSet("photo:team.dir@example.org", PNG);
  await kvDel("portrait:team.dir@example.org");
  publicTeamFixture = await read();
  /* Adding current profiles must not add a database round trip for each portrait. */
  let speedStart = statementsAsked();
  const smallTeam = await read(), smallQueries = statementsAsked() - speedStart;
  for (let i = 0; i < 40; i++) {
    const username = `team.speed-${i}@example.org`;
    await put(username, `Speed ${i} Fictional`, { memberType: "Staff", roleLevel: "Coordinator", publicSlug: `speed-${i}-fictional` });
    await kvSet(`photo:${username}`, PNG);
  }
  speedStart = statementsAsked();
  const expandedTeam = await read(), expandedQueries = statementsAsked() - speedStart;
  check("TEAM-PORTRAIT: a larger current team avoids per-person photo database trips", expandedTeam.people.length === smallTeam.people.length + 40 &&
    expandedTeam.people.filter(p => p.slug.startsWith("speed-")).every(p => p.photo?.url) && expandedQueries - smallQueries <= 4,
    `${smallQueries} queries before; ${expandedQueries} after adding 40 profiles`);
  await sql`UPDATE people SET active = FALSE WHERE username LIKE 'team.speed-%'`;
  await sql`UPDATE people SET profile = profile - 'test' WHERE username NOT LIKE 'team.%'`;
}

/* ---------------------------------------------------------------- 9 · a time the clock skips (PUBLIC-EVENT-TIME-INSTANTS) */
head("9 · A time the clock skips");
{
  const { projectPublicEvent } = await imp("netlify/actions/public.mjs");
  const { wallTimeSkipped } = await imp("netlify/lib/evtime.mjs");
  const { eventProblem } = await imp("netlify/lib/evvalid.mjs");
  const { eventRoutes } = await imp("netlify/actions/events.mjs");
  const at = (date, start, end, extra) => projectPublicEvent(ev("gap", { date, start, end, ...extra }));
  /* Expected instants written by hand from the zone rules, never computed by the code under test. */
  const gap = at("2027-03-14", "02:30", "03:30"), early = at("2027-03-14", "01:30", "02:15"), fall = at("2026-11-01", "01:30", "02:30");
  const summer = at("2026-07-01", "09:00", "10:00");
  check("a start the spring-forward night skips crosses with no instant, its typed words kept", gap.startUtc === null && gap.start === "02:30" &&
    gap.endUtc === "2027-03-14T08:30:00.000Z", JSON.stringify(gap));
  check("an end the night skips crosses with no instant, the real start kept", early.startUtc === "2027-03-14T07:30:00.000Z" && early.endUtc === null,
    JSON.stringify(early));
  check("the repeated fall-back hour resolves to its earlier occurrence, on daylight time", fall.startUtc === "2026-11-01T06:30:00.000Z" &&
    fall.endUtc === "2026-11-01T08:30:00.000Z", JSON.stringify(fall));
  check("an ordinary day is unchanged", summer.startUtc === "2026-07-01T14:00:00.000Z" && summer.endUtc === "2026-07-01T15:00:00.000Z", JSON.stringify(summer));

  const types = await readTypes(), opts = (extra = {}) => ({ types, tags: [], ...extra });
  const base = { name: "Fictional gap", date: "2027-03-14", location: "Fictional Room 1", type: "workshop", start: "02:30", end: "04:00" };
  const p1 = eventProblem(base, opts()), p2 = eventProblem({ ...base, start: "01:00", end: "2:45" }, opts());
  check("a save at a skipped start is refused by name, with the time and the day", p1 && p1.code === "time-skipped" && p1.text === "02:30" &&
    p1.day === "2027-03-14", JSON.stringify(p1));
  check("a save at a skipped end is refused by name", p2 && p2.code === "time-skipped" && p2.text === "2:45", JSON.stringify(p2));
  check("one minute either side of the gap saves", !eventProblem({ ...base, start: "01:59", end: "03:00" }, opts()));
  check("a file row that writes only the name leaves a stored skipped time alone", !eventProblem(base, opts({ require: ["name"], fields: new Set(["name"]) })));
  check("a file row that moves the day onto the gap is refused", (eventProblem(base, opts({ require: ["name"], fields: new Set(["date"]) })) || {}).code === "time-skipped");
  const saved = await eventRoutes.adminSaveEvent.run({ body: { action: "adminSaveEvent", event: { ...base } }, session: SESSION });
  check("the real save answers with the sentence", saved && saved.ok === false &&
    saved.error === "Unable to Save. 02:30 does not happen on 2027-03-14: clocks jump from 2:00 to 3:00 that night. Choose another time.", JSON.stringify(saved));

  /* The Mock's predicate, cut from app.js, against the server's over every minute of six transition days and two plain ones. */
  const A9 = "    var MOCK_TZ = SITE_TZ;", B9 = "    /* WHICH FIELDS MUST BE FILLED IN";
  const a9 = appSrc.indexOf(A9), b9 = a9 === -1 ? -1 : appSrc.indexOf(B9, a9);
  const cut = a9 === -1 || b9 === -1 ? "" : appSrc.slice(a9, b9);
  const mockOf = (src) => new Function(`var SITE_TZ = "America/Chicago";\n${src}\nreturn mockWallSkipped;`)();
  check("the Mock's twin is found in app.js", cut.includes("function mockWallSkipped("));
  const days = ["2026-03-08", "2027-03-14", "2028-03-12", "2026-11-01", "2027-11-07", "2028-11-05", "2026-07-01", "2027-01-15"];
  const grid = [];
  for (const d of days) for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) grid.push([d, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`]);
  grid.push(["2027-03-14", "2:30"], ["2027-03-14", "02:30:00"], ["2027-03-14", ""], ["2027-03-14", "25:00"], ["bad", "02:30"]);
  const serverSkips = grid.filter(([d, t]) => wallTimeSkipped(d, t));
  const mockSkipped = cut ? mockOf(cut) : null;
  const disagree = mockSkipped ? grid.filter(([d, t]) => mockSkipped(d, t) !== wallTimeSkipped(d, t)) : grid;
  check("the server skips exactly the 02:00–02:59 hour of each spring-forward day, and the short forms", serverSkips.length === 3 * 60 + 2 &&
    serverSkips.every(([d, t]) => /^20\d\d-03-/.test(d) && /^0?2:/.test(t)), String(serverSkips.length));
  check("the Mock and the server agree on every input", disagree.length === 0, JSON.stringify(disagree.slice(0, 3)));
  const broken9 = cut.replace("return !isNaN(ts) && ts + mockTzOffsetMs(ts) !== naive;", "return false;");
  const brokeMock9 = broken9 !== cut ? mockOf(broken9) : null;
  check("a Mock that never refuses is caught by this comparison", !!brokeMock9 && grid.some(([d, t]) => brokeMock9(d, t) !== wallTimeSkipped(d, t)),
    broken9 === cut ? "the planted break found nothing to replace" : "");
  const mockRefusal = appSrc.includes('fmt("srv:ev:time-skipped", "Unable to Save. {typed} does not happen on {day}: clocks jump from 2:00 to 3:00 that night. Choose another time."');
  check("the Mock refuses in the server's words", mockRefusal && appSrc.includes('return { code: "time-skipped", text: String(gaps[i][1]).trim(), day: String(gaps[i][0]) };'));
}

/* ---------------------------------------------------------------- 10 · skipped dates on a weekly group (PUBLIC-SCHEDULE-EXCEPTIONS) */
head("10 · Skipped dates");
{
  const { eventRoutes, weeklySkips } = await imp("netlify/actions/events.mjs");
  const save = (meeting) => eventRoutes.adminSaveWeeklyMeeting.run({ body: { action: "adminSaveWeeklyMeeting", meeting }, session: SESSION });
  const g = { id: "wk-mon", kind: "psg", team: "ws", dir: "Peer Support Group", day: "Monday", start: "17:00", end: "18:00", where: "Fictional Room 2" };
  const s1 = await save({ ...g, skip: ["2026-11-16", "2026-11-09", "2026-11-09", " 2026-11-23 "] });
  const rec = () => ((s1.weekly || []).find((w) => w.id === "wk-mon") || {});
  check("a save keeps real dates on the group's day, sorted, once each", s1.ok && JSON.stringify(rec().skip) === '["2026-11-09","2026-11-16","2026-11-23"]',
    JSON.stringify(rec()));
  const s2 = await save({ ...g, where: "Fictional Room 3" });
  const kept = ((s2.weekly || []).find((w) => w.id === "wk-mon") || {}).skip;
  check("a save that sends no skipped dates keeps the stored ones", s2.ok && JSON.stringify(kept) === '["2026-11-09","2026-11-16","2026-11-23"]', JSON.stringify(kept));
  const wrongDay = await save({ ...g, skip: ["2026-11-11"] });
  check("a date on another weekday is refused in words", wrongDay.ok === false &&
    wrongDay.error === "Unable to Save. 2026-11-11 is not a Monday. Choose a Monday.", JSON.stringify(wrongDay));
  const notDate = await save({ ...g, skip: ["2026-02-30"] });
  check("a day that does not exist is refused in words", notDate.ok === false &&
    notDate.error === 'Unable to Save. "2026-02-30" is not a date. Write it as 2026-11-09.', JSON.stringify(notDate));
  const notList = await save({ ...g, skip: "2026-11-09" });
  check("skipped dates that are not a list are refused", notList.ok === false && /must be a list of dates/.test(notList.error || ""), JSON.stringify(notList));
  const many = [];
  for (let i = 0; i < 61; i++) many.push(new Date(Date.UTC(2026, 10, 9 + 7 * i)).toISOString().slice(0, 10));
  const tooMany = await save({ ...g, skip: many });
  check("more than sixty dates is refused", tooMany.ok === false && /at most 60 dates/.test(tooMany.error || ""), JSON.stringify(tooMany).slice(0, 160));
  /* A group whose day moved (a file import can move it) keeps its stored dates; only a newly added date is judged. */
  const movedDay = await save({ ...g, day: "Tuesday", skip: ["2026-11-09", "2026-11-16", "2026-11-23"] });
  check("a group whose day moved still saves with its stored dates", movedDay.ok === true, JSON.stringify(movedDay).slice(0, 200));
  const movedNew = await save({ ...g, day: "Tuesday", skip: ["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-12"] });
  check("…while a newly added date on another weekday is refused", movedNew.ok === false &&
    movedNew.error === "Unable to Save. 2026-11-12 is not a Tuesday. Choose a Tuesday.", JSON.stringify(movedNew));
  check("…and the stored dates that are no longer on its day never leave", JSON.stringify(weeklySkips({ day: "Tuesday",
    skip: ((await readWeekly()).find((w) => w.id === "wk-mon") || {}).skip })) === "[]");
  await save({ ...g, where: "Fictional Room 3" });
  const stored = (await readWeekly()).find((w) => w.id === "wk-mon") || {};
  check("a refused save wrote nothing", JSON.stringify(stored.skip) === '["2026-11-09","2026-11-16","2026-11-23"]' && stored.where === "Fictional Room 3",
    JSON.stringify(stored));
  const pubNow = (await admin("adminPublicPublication", {})).publication || {};
  const ticked = await admin("adminSavePublicPublication", { expectedVersion: pubNow.version, approvedIds: pubNow.approvedIds || [],
    eventTypes: pubNow.eventTypes || [], weeklyGroups: true });
  check("the weekly groups are ticked for the export", ticked.ok === true, JSON.stringify(ticked).slice(0, 160));
  const out = (await call("publicEvents")).json || {};
  const monOut = (out.weekly || []).find((w) => w.id === "wk-mon") || {};
  check("the website's export carries the skipped dates", JSON.stringify(monOut.skip) === '["2026-11-09","2026-11-16","2026-11-23"]', JSON.stringify(monOut));
  check("a stored date that is not on the group's day never leaves", JSON.stringify(weeklySkips({ day: "Wednesday", skip: ["2026-11-09", "2026-11-11", "x"] })) === '["2026-11-11"]');
  check("a group with no skipped dates exports an empty list", (out.weekly || []).filter((w) => w.id !== "wk-mon").every((w) => Array.isArray(w.skip) && w.skip.length === 0));

  /* The Mock's helpers, cut from app.js, against the server's export rule over the same inputs. */
  const A10 = "    var MOCK_WK_SKIP_MAX = 60;", B10 = "    function mockNormaliseTime(value) {";
  const a10 = appSrc.indexOf(A10), b10 = a10 === -1 ? -1 : appSrc.indexOf(B10, a10);
  const cut10 = a10 === -1 || b10 === -1 ? "" : appSrc.slice(a10, b10);
  check("the Mock's twin is found in app.js", cut10.includes("function mockKeptSkip("));
  const mockOf10 = (src) => new Function(`${src}\nreturn { day: mockSkipDay, kept: mockKeptSkip };`)();
  const M = cut10 ? mockOf10(cut10) : null;
  const inputs = [["2026-11-09", "2026-11-09", "2026-11-11", "2026-02-30", "2028-02-29", "2027-02-29", " 2026-11-16 ", "", null, 5, "2026-1-09"], "nope", null];
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const agree = !!M && inputs.every((raw) => days.every((day) =>
    JSON.stringify(M.kept(raw).filter((d) => M.day(d) === day)) === JSON.stringify(weeklySkips({ day, skip: raw }))));
  check("the Mock keeps and reads skipped dates exactly as the server does", agree);
  const broken10 = cut10.replace("return t.toISOString().slice(0, 10) === m[0] ? MOCK_WK_DOW[t.getUTCDay()] : \"\";", "return MOCK_WK_DOW[t.getUTCDay()];");
  const B = broken10 !== cut10 ? mockOf10(broken10) : null;
  check("a Mock that accepts a day that does not exist is caught", !!B && inputs.some((raw) => days.some((day) =>
    JSON.stringify(B.kept(raw).filter((d) => B.day(d) === day)) !== JSON.stringify(weeklySkips({ day, skip: raw })))), broken10 === cut10 ? "the planted break found nothing to replace" : "");
  check("the Mock refuses in the server's words", ['"Unable to Save. {date} is not a {day}. Choose a {day}."', `'Unable to Save. "{typed}" is not a date. Write it as 2026-11-09.'`,
    '"Unable to Save. A meeting can skip at most {n} dates."', '"Unable to Save. The skipped dates must be a list of dates."'].every((t) => appSrc.includes(t)));
}

/* ---------------------------------------------------------------- 11 · telling the website a team photo changed (TEAM-PHOTO-NOTE) */
head("11 · Telling the website a team photo changed");
{
  const { useTeamPhotoFetch, teamPhotoSendConfig } = await imp("netlify/lib/public-refresh.mjs");
  const { noteTeamPhoto, teamPhotoNoteFor } = await imp("netlify/actions/public.mjs");
  const { contentRoutes: CR11 } = await imp("netlify/actions/content.mjs");
  const { peopleRoutes: PR11 } = await imp("netlify/actions/people.mjs");
  const THUMB = "data:image/jpeg;base64," + "QUFB".repeat(100);
  const LARGE = "data:image/jpeg;base64," + "QUFB".repeat(10000);
  const LARGE2 = "data:image/jpeg;base64," + "QkJC".repeat(10000);
  const sha32 = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
  const roster = async () => (await call("publicTeam")).json;
  const danaEntry = async () => (await roster()).people.find((x) => x.name && x.name.startsWith("Dana"));
  const danaId = (await danaEntry()).id;
  const sent = [];
  let answer = 200;
  useTeamPhotoFetch(async (u, init) => { sent.push({ url: u, init }); return new Response("{}", { status: answer }); });
  const noteOf = (c) => JSON.parse(c.init.body);
  const verifies = (c) => { const h = c.init.headers; return h["x-public-key-id"] === KEY_ID && /^[0-9]{9,11}$/.test(h["x-public-timestamp"]) &&
    /^[A-Za-z0-9_-]{16,64}$/.test(h["x-public-nonce"]) &&
    h["x-public-signature"] === hmac(SECRET, signatureBase(h["x-public-timestamp"], h["x-public-nonce"], "POST", "/api/team-photo-refresh", c.init.body)); };
  const photoSave = (dataUrl, portrait) => CR11.setPhoto.run({ body: { dataUrl, portrait }, session: { u: "team.dir@example.org" } });
  check("TEAM-PHOTO-NOTE: with one usable key in the ring, that key is the one that signs", (teamPhotoSendConfig() || {}).keyId === KEY_ID);
  await photoSave(THUMB, LARGE);
  check("TEAM-PHOTO-NOTE: a member's new photo sends one signed note with the new version", sent.length === 1 && sent[0].url === "https://badgersupports.org/api/team-photo-refresh" &&
    sent[0].init.method === "POST" && verifies(sent[0]) && noteOf(sent[0]).id === danaId && noteOf(sent[0]).v === sha32(LARGE) && !("gone" in noteOf(sent[0])), JSON.stringify(sent.map((c) => c.init.body)));
  await photoSave(THUMB, LARGE2);
  check("TEAM-PHOTO-NOTE: a replacement sends the replacement's version", sent.length === 2 && noteOf(sent[1]).v === sha32(LARGE2), JSON.stringify(sent.map((c) => c.init.body)));
  answer = 500;
  await photoSave(THUMB, LARGE);
  check("TEAM-PHOTO-NOTE: a failed send is attempted, then marked for a retry", sent.length === 3 && !!(await kvGet("teamphoto-pending:team.dir@example.org", null)));
  answer = 200; sent.length = 0;
  await roster();
  check("TEAM-PHOTO-NOTE: the next roster read retries the note as the photo now stands, and clears the mark", sent.length === 1 && noteOf(sent[0]).v === sha32(LARGE) &&
    !(await kvGet("teamphoto-pending:team.dir@example.org", null)), JSON.stringify(sent.map((c) => c.init.body)));
  sent.length = 0;
  await CR11.removePhoto.run({ session: { u: "team.dir@example.org" } });
  check("TEAM-PHOTO-NOTE: removing the photo tells the website it is gone", sent.length === 1 && noteOf(sent[0]).id === danaId && noteOf(sent[0]).gone === true && !("v" in noteOf(sent[0])), JSON.stringify(sent.map((c) => c.init.body)));
  await photoSave(THUMB, LARGE);
  sent.length = 0;
  await PR11.adminSetPublicOff.run({ body: { username: "team.dir@example.org", publicOff: true } });
  check("TEAM-PHOTO-NOTE: an admin taking a person off the page tells the website the photo is gone", sent.length === 1 && noteOf(sent[0]).gone === true, JSON.stringify(sent.map((c) => c.init.body)));
  sent.length = 0;
  await PR11.adminSetPublicOff.run({ body: { username: "team.dir@example.org", publicOff: false } });
  check("TEAM-PHOTO-NOTE: putting them back sends the photo's current version", sent.length === 1 && noteOf(sent[0]).v === sha32(LARGE), JSON.stringify(sent.map((c) => c.init.body)));
  const displayRead = () => publicRoutes.adminPublicTeamDisplay.run({});
  const danaDisplay = (await displayRead()).people.find((x) => x.id === danaId);
  sent.length = 0;
  const displaySaved = await publicRoutes.adminSavePublicTeamDisplay.run({ body: { id: danaId, expectedName: danaDisplay.name, expectedVersion: danaDisplay.display.version,
    expectedRoleVersion: danaDisplay.sourceRoleVersion, display: { title: "", group: "", order: null }, photo: { dataUrl: THUMB, portrait: LARGE2 }, expectedPhotoVersion: danaDisplay.photoVersion } });
  check("TEAM-PHOTO-NOTE: a photo written in the team editor sends its version too", displaySaved.ok === true && sent.length === 1 && noteOf(sent[0]).v === sha32(LARGE2), JSON.stringify([displaySaved, sent.map((c) => c.init.body)]));
  await sql`UPDATE people SET profile = profile || '{"spillRole":"Student Supporter"}'::jsonb WHERE username = 'team.dir@example.org'`;
  const spillThumb = "data:image/jpeg;base64," + "QkJC".repeat(100);
  sent.length = 0;
  const spillWrite = (await call("spillSetProfilePhoto", { photos: [{ ref: "fictional-note", sub: "sub-team.dir@example.org", dataUrl: spillThumb }] }, { prefix: "x-spill-", keyId: SPILL_ID, secret: SPILL_SECRET })).json;
  check("TEAM-PHOTO-NOTE: a photo replaced from Badger SPILL sends the new version", spillWrite.ok === true && spillWrite.results[0].outcome === "saved" && sent.length === 1 && noteOf(sent[0]).v === sha32(spillThumb), JSON.stringify([spillWrite, sent.map((c) => c.init.body)]));
  await sql`UPDATE people SET profile = profile - 'spillRole' WHERE username = 'team.dir@example.org'`;
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES ('team.note-none@example.org', 'Noor Fictional', 'member', TRUE, FALSE, '{"memberType":"Staff","roleLevel":"Coordinator","internalTitle":"Programs Coordinator"}'::jsonb)`;
  const noPhoto = await teamPhotoNoteFor("team.note-none@example.org");
  check("TEAM-PHOTO-NOTE: a shown person with no uploaded photo is told as gone, and an unknown address computes no note", !!noPhoto && noPhoto.gone === true && (await teamPhotoNoteFor("team.no-such@example.org")) === null, JSON.stringify(noPhoto));
  await sql`DELETE FROM people WHERE username = 'team.note-none@example.org'`;
  process.env.PUBLIC_SITE_SEND_KEY_ID = "no-such-key";
  sent.length = 0;
  await photoSave(THUMB, LARGE);
  check("TEAM-PHOTO-NOTE: a send key id that names no usable key sends nothing and marks nothing", teamPhotoSendConfig() === null && sent.length === 0 && !(await kvGet("teamphoto-pending:team.dir@example.org", null)));
  delete process.env.PUBLIC_SITE_SEND_KEY_ID;
  useTeamPhotoFetch(null);
  await photoSave(THUMB, LARGE2);
  check("TEAM-PHOTO-NOTE: in the local rig with no transport installed, a photo save sends nothing and marks nothing", !(await kvGet("teamphoto-pending:team.dir@example.org", null)));
  await kvSet("photo:team.dir@example.org", "data:image/png;base64," + "QUFB".repeat(10));
  await kvDel("portrait:team.dir@example.org");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) process.exit(0);
