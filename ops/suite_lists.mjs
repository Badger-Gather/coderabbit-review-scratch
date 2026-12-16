/* Two layers where there should be one — DATA-002 and IA-L30.
 *
 * DATA-002 — the file wins, and the editor writes only differences; IA-L30, a requirement's
 * note. B-06 — a whole-site backup a student can restore — was asked here too until 4 September
 * 2026 and is now asked in ops/suite_backup.mjs, on a database with something in it; see §D.
 *
 * His ruling, 3 September 2026. Until today `adminSaveContacts`, `adminSaveLinks` and
 * `adminSaveWorkshops` each stored the WHOLE list and the client replaced the shipped file
 * with the stored copy, so a row added to repo/modules/*.json by a commit never reached the
 * live site once any director had pressed Save. This suite is what fails if that comes back.
 *
 * TWO LEGS, and they answer two different questions.
 *
 *   A · OVER HTTP, against ops/dev.mjs — the deployed function, the real router, the real
 *       tiers, a throwaway database. This is where "a director hides one row and edits
 *       another" is driven the way a director drives it, and where the added-row case is
 *       proved: the shipped file gains a row, the database is not touched, and the merge the
 *       client runs shows it.
 *
 *   B · IN THIS PROCESS, on a second throwaway database of its own — because the migration
 *       needs a wholesale copy to already BE in the store. It seeds one directly through the
 *       same kvSet the old code used, then calls the real route and watches it convert on the
 *       way past WITHOUT storing anything and WITHOUT removing the copy — and then watches a
 *       director's save make the conversion durable and write the copy back in the old shape,
 *       which is what makes this release reversible.
 *
 * The two databases are deliberately separate: leg B imports netlify/lib/db.mjs with
 * BSI_LOCAL_DB=1, which compiles a database into THIS process, while leg A talks to the one
 * inside the rig. Nothing crosses.
 *
 *   SITE=http://127.0.0.1:8888 node ops/suite_lists.mjs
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
const REPO = path.join(ROOT, "repo");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, then save the contacts, links, workshops and training-plan lists over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }
const USER = "director@wisc.edu";

const { mergeList, listDiff, listMigrate } = await import("../netlify/lib/merge.mjs");
const { deriveLists } = await import("../netlify/lib/derive-builtin-lists.mjs");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
const clone = (v) => JSON.parse(JSON.stringify(v));

/* THE VALUES, NOT THE STRINGS. Several checks here ask "is this the same map as that one" —
   and until 4 September 2026 they asked it with `JSON.stringify(a) === JSON.stringify(b)`,
   which is a question about KEY ORDER as much as about content. Postgres hands a jsonb object's
   keys back sorted by length and then bytes, while the map a route returns at WRITE time is in
   JavaScript insertion order, so the two spellings of one identical map diverge the moment any
   object in it has more than one key: measured with two hidden links, `{"public-site":true,
   "instagram":true}` written against `{"instagram":true,"public-site":true}` read back. An
   assertion that fails on nothing is worse than no assertion, because the next person deletes
   it. Arrays are still compared in order — row order is a real claim — and only the order of an
   object's keys stops counting. */
const sameValue = (a, b) => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length &&
    ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]));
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

console.log(`\nDATA-002 — the file wins, and the editor writes only differences — ${SITE}\n${"=".repeat(70)}`);

/* ============================ THE SHIPPED ROWS, READ OFF DISK ============================
   The same three files netlify/lib/derive-builtin-lists.mjs derived the bundle's copy from.
   Read here rather than imported from builtin-lists.mjs on purpose: that would compare the
   generated file with itself, and the question this suite asks is whether the SERVER's copy
   still matches the site's own data. */
const SHIPPED = deriveLists(REPO);
check("the three shipped lists derive from repo/modules",
      SHIPPED.contacts.length > 0 && SHIPPED.links.length > 0 && SHIPPED.workshops.length > 0,
      `contacts ${SHIPPED.contacts.length} · links ${SHIPPED.links.length} · workshops ${SHIPPED.workshops.length}`);

/* THE WORDLESS ROW'S NEW SUBJECT — A FIXTURE, 28 November 2026, his ruling.
   The contacts case below protected a shipped row with no wording of its own: no `need`, its
   card drawn from its `label`. Its subject was c14, the SPILL response desk, which shipped
   with no `need` — and production has since given c14 the need "SPILL", so the shipped file
   carries no wordless row any more and the case had nothing left to stand on (finding 3 of
   the 28 November 2026 bake-in, which coded production's values into the file).
   The row that stands in is a fixture: ops/fixtures/lists-wordless-contact.json, a contact
   that exists only in this suite's data — never in repo/modules, never in production — with
   no `need` key at all. It cannot be sent to the server as a shipped row, because the
   server's shipped list is the bundle's derived copy of the file, and a row that list does
   not carry is stored as one a director ADDED, which is a different promise. So the case
   exercises it the way the links leg below exercises its added row: as a row of an augmented
   shipped list, through listDiff() and mergeList() — the very conversion adminSaveContacts
   runs (saveListOverrides calls listDiff(shippedList(kind), list) and mergeList on the
   result) — which is where the protection lives: a wordless row the save carries unchanged
   is stored nowhere and hidden nowhere, and the merge still ships it. */
const WORDLESS = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "lists-wordless-contact.json"), "utf8"));
const SHIPPED_WORDLESS = clone(SHIPPED.contacts).concat([WORDLESS]);
const WORDLESS_ID = String(WORDLESS.id);

/* THE GENERATED COPY IS FRESH. ops/build_public.mjs does not yet call the derivation (see that
   file's header), so this is what stops the committed bundle drifting from the site's data —
   a row added to a module JSON and not re-derived would make the server treat every shipped
   row as one a director had added. A regeneration, not a comparison of fields. */
{
  const { renderGenerated } = await import("../netlify/lib/derive-builtin-lists.mjs");
  const want = renderGenerated(SHIPPED);
  const have = fs.readFileSync(path.join(ROOT, "netlify/lib/builtin-lists.mjs"), "utf8");
  check("netlify/lib/builtin-lists.mjs matches repo/modules", want === have,
        "regenerate with: node netlify/lib/derive-builtin-lists.mjs");
}

/* ================================= LEG A · OVER HTTP ==================================== */
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const si = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first; changePassword is on the gate's
   allowlist. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });
if (!si.ok) { console.log("could not sign in:", JSON.stringify(si)); process.exit(1); }

console.log("\n  A · what a director's save actually stores");

for (const [action, field] of [["linkRegistry", "registry"], ["contacts", "contacts"], ["workshops", "workshops"]]) {
  const r = await api(action);
  check(`a database nobody has edited answers "${action}" with nothing at all`,
        r.ok === true && r[field] === null, JSON.stringify(r).slice(0, 160));
}

/* ---- a director edits one shipped row and hides another ---- */
const linkRows = clone(SHIPPED.links);
const editedId = String(linkRows[3].id), hiddenId = String(linkRows[0].id);
const untouched = linkRows[10];
linkRows[3].label = "Style Guide, renamed by suite_lists";

const savedLinks = await api("adminSaveLinks", { registry: { entries: linkRows } });
check("the links save is accepted", savedLinks.ok === true, savedLinks.error || "");
const linkOv = savedLinks.registry || {};
check("what comes back is an override map, not a registry",
      linkOv.v === 2 && !!linkOv.rows && Array.isArray(linkOv.added), JSON.stringify(linkOv).slice(0, 160));
check("it holds ONE changed row and nothing else",
      Object.keys(linkOv.rows || {}).length === 1 && (linkOv.rows[editedId] || {}).label === "Style Guide, renamed by suite_lists",
      JSON.stringify(linkOv.rows).slice(0, 200));
check("no shipped row that was not touched is stored at all",
      !JSON.stringify(linkOv).includes(untouched.label) && !JSON.stringify(linkOv).includes(untouched.url),
      `looked for "${untouched.label}" and ${untouched.url}`);
check("nothing was added and nothing was hidden by an ordinary save",
      (linkOv.added || []).length === 0 && Object.keys(linkOv.hidden || {}).length === 0,
      JSON.stringify({ added: linkOv.added, hidden: linkOv.hidden }).slice(0, 200));
check("the whole store is a fraction of the list it describes",
      JSON.stringify(linkOv).length < JSON.stringify(SHIPPED.links).length / 4,
      `${JSON.stringify(linkOv).length} B of override against ${JSON.stringify(SHIPPED.links).length} B of list`);

const hid = await api("adminSetLinkHidden", { hidden: { [hiddenId]: true } });
check("hiding one link is accepted", hid.ok === true, hid.error || "");
check("the hidden set names exactly that one link",
      Object.keys((hid.registry || {}).hidden || {}).join(",") === hiddenId,
      JSON.stringify((hid.registry || {}).hidden));
check("hiding did not lose the earlier edit",
      ((hid.registry || {}).rows || {})[editedId] !== undefined,
      JSON.stringify((hid.registry || {}).rows || {}).slice(0, 160));

/* SWP-5 (R3 residual 3, 5 Oct 2026) — EACH SAVE NAMES ONLY THE ROWS IT CHANGES, each as the state it wants. Hiding twice
   leaves it hidden; a later save that names another link — a stale dialog, a second director — leaves this one alone. */
{
  const other = SHIPPED.links.map((e) => String(e.id)).find((id) => id !== hiddenId && id !== editedId);
  const twice = await api("adminSetLinkHidden", { hidden: { [hiddenId]: true } });
  check("SWP-5: hiding the same link again leaves it hidden", twice.ok === true && ((twice.registry || {}).hidden || {})[hiddenId] === true, JSON.stringify((twice.registry || {}).hidden));
  const more = await api("adminSetLinkHidden", { hidden: { [other]: true } });
  check("SWP-5: a save naming another link hides that one and leaves the first hidden",
        more.ok === true && ((more.registry || {}).hidden || {})[hiddenId] === true && ((more.registry || {}).hidden || {})[other] === true, JSON.stringify((more.registry || {}).hidden));
  const shown = await api("adminSetLinkHidden", { hidden: { [other]: false } });
  check("SWP-5: false shows a link again, and still leaves the first hidden",
        shown.ok === true && !((shown.registry || {}).hidden || {})[other] && ((shown.registry || {}).hidden || {})[hiddenId] === true, JSON.stringify((shown.registry || {}).hidden));
}
const readBack = await api("linkRegistry");
check("reading it back gives the same map", sameValue(readBack.registry, hid.registry),
      JSON.stringify(readBack.registry).slice(0, 200));

/* ---- the whole point: a row ADDED TO THE SHIPPED FILE appears, with no database change ---- */
console.log("\n  A · a row added to the shipped file, with the database untouched");
const shippedPlus = clone(SHIPPED.links).concat([{
  id: "w6-added-by-commit", label: "Volunteer Handbook", url: "https://policy.badgersupports.org/handbook",
  short: "handbook", owner: "everyone",
}]);
const before = readBack.registry;
const nowMap = (await api("linkRegistry")).registry;
check("the database was not written to when the file changed", sameValue(nowMap, before),
      "the override map moved, which it cannot do without a save");

const live = mergeList(shippedPlus, nowMap);
check("the added row is live", live.some((e) => e.id === "w6-added-by-commit"),
      live.map((e) => e.id).slice(-4).join(" "));
check("the director's edit is still live", (live.find((e) => e.id === editedId) || {}).label === "Style Guide, renamed by suite_lists");
check("the hidden row is still hidden", (live.find((e) => e.id === hiddenId) || {}).hidden === true);
check("every other shipped row is still there", live.length === shippedPlus.length,
      `${live.length} rows against ${shippedPlus.length} shipped`);
check("a shipped row is HIDDEN, never deleted — it is still in the list to be put back",
      !!live.find((e) => e.id === hiddenId), "the hidden row is absent, so nothing could un-hide it");

/* ---- contacts: the pane's own Save, on the shipped list, with nothing changed ----
   The Contacts pane could not be saved AT ALL between the day c14 shipped and 4 September
   2026: repo/modules/contacts.json ships the SPILL response desk with no `need`, the pane's
   ctMissing() required one on every row, and its Save refused the whole list — so no shipped
   contact could be hidden or edited and the step-by-step, which presses that same Save, could
   not finish either. The SERVER never agreed: adminSaveContacts keeps any row whose id the
   file ships, whatever its fields say. This is that promise asserted where a client guard
   cannot reach it — send the file's own rows and read the list back. */
console.log("\n  A · the shipped contacts list, saved with nothing changed");
{
  const sent = clone(SHIPPED.contacts);
  const r = await api("adminSaveContacts", { contacts: sent });
  check("saving the shipped contacts list unchanged is accepted", r.ok === true, r.error || "");
  const ov = r.contacts || {};
  check("  it stores no difference of any kind",
        Object.keys(ov.rows || {}).length === 0 && (ov.added || []).length === 0 &&
        Object.keys(ov.hidden || {}).length === 0, JSON.stringify(ov).slice(0, 240));
  const back = mergeList(SHIPPED.contacts, ov);
  check("  and the list a member sees reads back identical to the file",
        sameValue(back, SHIPPED.contacts),
        `${back.length} rows against ${SHIPPED.contacts.length}`);
  /* The wordless row rides this same save on the augmented list: listDiff is the conversion
     the save above just ran on the server, so an unchanged save of a list that DOES ship a
     wordless row must store nothing at all, and the merge must still ship the row. */
  const wordless = SHIPPED_WORDLESS.filter((c) => !c.need).map((c) => String(c.id));
  const wback = mergeList(SHIPPED_WORDLESS, listDiff(SHIPPED_WORDLESS, clone(SHIPPED_WORDLESS)));
  check("  including the row the file ships with no wording at all",
        wordless.length > 0 && wordless.every((id) => wback.some((c) => String(c.id) === id && !c.hidden)),
        wordless.join(" ") || "the fixture no longer ships one, so this case has lost its subject");
}

/* ---- contacts: the Remove button, which is a hide ---- */
console.log("\n  A · a shipped contact removed on the pane is hidden, not deleted");
const ctRows = clone(SHIPPED.contacts);
const goneId = String(ctRows[1].id), keptId = String(ctRows[2].id);
ctRows[2].need = "Report a Concern, reworded by suite_lists";
const ctSend = ctRows.filter((c) => String(c.id) !== goneId)
  .concat([{ need: "Borrow the Projector", match: ["operations"], tone: "help", area: "", url: "", urlLabel: "", kind: "", label: "", role: "the Operations Lead", note: "" }]);
/* NAMED, not merely absent — the pane's Remove sends the id, and the floor refuses an absence
   nobody asked for. See listFloor() in netlify/actions/content.mjs. */
const savedCt = await api("adminSaveContacts", { contacts: ctSend, remove: [goneId] });
check("the contacts save is accepted", savedCt.ok === true, savedCt.error || "");
const ctOv = savedCt.contacts || {};
check("the removed shipped contact is hidden rather than gone", !!(ctOv.hidden || {})[goneId],
      JSON.stringify(ctOv.hidden));
check("the reworded contact is one changed field", ((ctOv.rows || {})[keptId] || {}).need === "Report a Concern, reworded by suite_lists",
      JSON.stringify((ctOv.rows || {})[keptId]));
const mintedId = String(((ctOv.added || [])[0] || {}).id || "");
check("the brand new contact is stored whole, with an id the server minted",
      (ctOv.added || []).length === 1 && /^c\d+$/.test(mintedId),
      JSON.stringify(ctOv.added).slice(0, 200));
/* A HIDDEN ROW STILL HOLDS ITS ID. Removing c2 and adding a row in one save used to mint c2
   for the new one, because the mint only avoided the ids in the list it was handed — and the
   new contact would then have been stored as a difference against the row the director had
   just removed. */
check("the minted id is not the one the removed contact still holds", mintedId !== goneId,
      `minted ${mintedId}, removed ${goneId}`);
check("nor any other id the shipped file uses",
      !SHIPPED.contacts.some((c) => String(c.id) === mintedId), mintedId);
/* THE SPILL DESK. A shipped contact can carry no `need` at all and be drawn from its `label`
   and `role` — c14 was the one that did, counted 4 September 2026. The save used to drop such
   a row, which deleted it from the stored whole list — the 24-28 August loss — and under an
   override map would have hidden it instead. c14 has carried the need "SPILL" since
   production gave it one (coded by the 28 November 2026 bake-in), so the row standing here
   is the fixture (see WORDLESS above): the same save this block just made — one contact
   removed by id, one reworded — run through listDiff on the augmented list, which is the
   conversion the server ran on the real one. */
const needless = SHIPPED_WORDLESS.filter((c) => !c.need).map((c) => String(c.id));
const wSend = clone(SHIPPED_WORDLESS).filter((c) => String(c.id) !== goneId);
(wSend.find((c) => String(c.id) === keptId) || {}).need = "Report a Concern, reworded by suite_lists";
const wOv = listDiff(SHIPPED_WORDLESS, wSend);
const wLive = mergeList(SHIPPED_WORDLESS, wOv);
check("the shipped contacts that carry no wording are still shipped",
      needless.length > 0 && needless.every((id) => wLive.some((c) => String(c.id) === id && !c.hidden)),
      needless.join(" "));
check("an ordinary save does not hide them",
      needless.every((id) => !(ctOv.hidden || {})[id] && !(wOv.hidden || {})[id]),
      `hidden: ${JSON.stringify(wOv.hidden)}`);
check("and it does not store a copy of them either",
      needless.every((id) => (ctOv.rows || {})[id] === undefined && (wOv.rows || {})[id] === undefined &&
        !(wOv.added || []).some((c) => String(c.id) === id)),
      JSON.stringify(Object.keys(wOv.rows || {})));
const ctLive = mergeList(SHIPPED.contacts, ctOv);
check("the hidden contact is still in the merge, carrying its flag",
      (ctLive.find((c) => String(c.id) === goneId) || {}).hidden === true);
check("the merge is the shipped list plus the one addition", ctLive.length === SHIPPED.contacts.length + 1,
      `${ctLive.length} rows`);

/* ---- workshops ---- */
console.log("\n  A · the workshops catalogue");
const wsRows = clone(SHIPPED.workshops);
wsRows[1].title = "Stress and Coping, retitled by suite_lists";
const savedWs = await api("adminSaveWorkshops", { workshops: { items: wsRows } });
check("the workshops save is accepted", savedWs.ok === true, savedWs.error || "");
check("only the retitled workshop is stored",
      Object.keys((savedWs.workshops || {}).rows || {}).length === 1,
      JSON.stringify((savedWs.workshops || {}).rows).slice(0, 200));
check("the catalogue's own words are not copied into the database",
      !JSON.stringify(savedWs.workshops).includes(SHIPPED.workshops[0].title),
      `looked for "${SHIPPED.workshops[0].title}"`);

/* ================== LEG B · THE MIGRATION, ON A DATABASE OF ITS OWN ==================== */
console.log("\n  B · an old wholesale copy, converted on the way past and left where it is");
const { kvGet, kvSet } = await import("../netlify/lib/store.mjs");
const { contentRoutes } = await import("../netlify/actions/content.mjs");

const SEEDS = [
  ["contacts", "contacts_list", "contacts", (rows) => rows],
  ["links", "linkRegistry", "registry", (rows) => ({ entries: rows })],
  ["workshops", "workshops", "workshops", (rows) => ({ items: rows })],
];
const ACTION = { contacts: "contacts", links: "linkRegistry", workshops: "workshops" };

for (const [kind, oldKey, field, wrap] of SEEDS) {
  /* A copy exactly as the pre-3-September code left it: the whole list, one row's words
     changed, one row a director had added, and one shipped row the copy does not carry.
     THAT LAST ROW IS THE WHOLE ARGUMENT. A copy cannot say why it lacks a row — the director
     may have removed it, or the FILE may have gained it in a commit written after the copy —
     and the two are indistinguishable from inside the copy. Until 4 September 2026 this
     migration read every such absence as a deliberate hide, so on the first read after a
     deploy every row the file had gained since the last Save left every member's page,
     permanently and silently. A one-way migration may never infer a deletion from an absence:
     the row is left alone, and a director who does want it gone presses Remove once. */
  const rows = clone(SHIPPED[kind]);
  const changedId = String(rows[1].id);
  const droppedId = String(rows[0].id);
  const titleField = kind === "contacts" ? "need" : kind === "links" ? "label" : "title";
  rows[1][titleField] = "changed before the migration";
  /* THE ADDED ROW WEARS AN ID ITS OWN LIST COULD ACTUALLY HOLD. adminSaveContacts mints
     `c<n>` and re-mints anything else, so a contacts row called "w6-old-added" would come back
     from a save under a different id — which the floor correctly reads as that row being taken
     off the site. That is the action's rule, not this suite's subject. */
  const addedId = kind === "contacts" ? "c99" : "w6-old-added";
  const wholesale = rows.slice(1).concat([Object.assign(clone(rows[1]), { id: addedId, [titleField]: "added before the migration" })]);
  await kvSet(oldKey, wrap(wholesale));

  const r = await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } });
  const ov = r[field];
  check(`the ${kind} wholesale copy converts to an override map`,
        r.ok === true && ov && ov.v === 2, JSON.stringify(r).slice(0, 160));
  check(`  it keeps the one row that had been changed`,
        ((ov.rows || {})[changedId] || {})[titleField] === "changed before the migration",
        JSON.stringify((ov.rows || {})[changedId]));
  check(`  it keeps the row that had been added`,
        (ov.added || []).some((x) => String(x.id) === addedId),
        JSON.stringify(ov.added).slice(0, 200));
  check(`  the shipped row the old copy does not carry is LEFT ALONE, not hidden`,
        !(ov.hidden || {})[droppedId], JSON.stringify(ov.hidden));
  check(`  so the migration hides nothing at all`,
        Object.keys(ov.hidden || {}).length === 0, JSON.stringify(ov.hidden));
  check(`  every other shipped row is back to the file's words`,
        Object.keys(ov.rows || {}).length === 1, JSON.stringify(Object.keys(ov.rows || {})));
  /* THE DECISIVE ONE, 4 September 2026. A migration may not delete what it migrated from and
     may not run on a member's read: the copy is still there afterwards, and no map has been
     stored — the conversion happened in memory and nothing was written at all. */
  check(`  the old ${oldKey} key is LEFT WHERE IT IS`, (await kvGet(oldKey, null)) !== null,
        JSON.stringify(await kvGet(oldKey, null)).slice(0, 120));
  check(`  and the read stored no override map`, (await kvGet(kind === "links" ? "links_ov" : kind + "_ov", null)) === null,
        JSON.stringify(await kvGet(kind === "links" ? "links_ov" : kind + "_ov", null)).slice(0, 120));

  const again = await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } });
  check(`  reading it a second time converts nothing and changes nothing`,
        sameValue(again[field], ov), JSON.stringify(again[field]).slice(0, 240));

  const merged = mergeList(SHIPPED[kind], ov);
  check(`  and the ${kind} list a member sees is the file, with those two differences`,
        merged.length === SHIPPED[kind].length + 1 &&
        !merged.find((x) => String(x.id) === droppedId).hidden &&
        merged.find((x) => String(x.id) === changedId)[titleField] === "changed before the migration",
        `${merged.length} rows`);

  /* AND A DIRECTOR'S OWN HIDE STILL HIDES. The migration declines to read an absence as an
     intent; it does not decline the intent itself. Whichever way this list is hidden — the
     links pencil's Hide, or a Remove on the contacts pane, which is a save that leaves the row
     out — the row goes, and it survives the next read of the migrated map. */
  {
    const after = await listOverrides_hideOne(kind, field, droppedId);
    check(`  a director hiding that same row afterwards still hides it`,
          !!((after || {}).hidden || {})[droppedId], JSON.stringify((after || {}).hidden));
    const reread = await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } });
    check(`  and the hide survives the next read`,
          !!((reread[field] || {}).hidden || {})[droppedId],
          JSON.stringify((reread[field] || {}).hidden));
  }
}

/* TWO HIDDEN ROWS, WRITTEN AND READ BACK. This is the shape that made the idempotency
   assertion above fail on nothing until 4 September 2026: with one hidden row the two
   spellings of the map always agree, and with two they need not. The pair is chosen so the
   registry's FILE order — which is the order the hidden set is built in — is the reverse of
   jsonb's (length, then bytes). What is asserted is that the VALUES match; the two spellings
   are printed so the next reader can see whether they still differ at all. */
{
  console.log("\n  B · two hidden links, written and read back");
  const ids = SHIPPED.links.map((e) => String(e.id));
  let first = "", second = "";
  for (let i = 0; i < ids.length && !first; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (ids[i].length > ids[j].length) { first = ids[i]; second = ids[j]; break; }
    }
  }
  const wrote = await contentRoutes.adminSetLinkHidden.run({
    body: { hidden: { [first]: true, [second]: true } }, session: { u: USER } });
  const read = await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } });
  console.log(`       at write: ${JSON.stringify((wrote.registry || {}).hidden)}`);
  console.log(`       read back: ${JSON.stringify((read.registry || {}).hidden)}`);
  check("hiding two links is accepted and names both", wrote.ok === true &&
        Object.keys((wrote.registry || {}).hidden || {}).length === 2, wrote.error || "");
  check("  and the map read back holds the same values as the map just written",
        sameValue(read.registry, wrote.registry),
        JSON.stringify(read.registry).slice(0, 240));
  await kvSet("links_ov", null);
}

/* A PRE-3-SEPTEMBER COPY THAT HELD A REORDER — DATA-009, and it is the one thing this migration
   could quietly throw away. Storing the list WHOLE is HOW a reorder used to work: a stored list
   carries its own order, which is why Move Up worked until 3 September and stopped working after
   it. So a wholesale copy is the only surviving record that a director ever pressed that button,
   and a migration that read it as unordered would destroy that at the exact moment the feature
   comes back. It is not the inference listMigrate() refuses, either: an order is something a copy
   POSITIVELY STATES about the rows it carries, and the rows it does not carry stay unnamed and
   are placed by the file — the same treatment a row tomorrow's deploy adds will get.

   THE BEHAVIOUR IS ALREADY RIGHT on both halves, because both route through diffRows(). What is
   missing is the test that would catch its removal, which is the thing this file is for. */
{
  console.log("\n  B · a wholesale copy that carried a reorder");
  await kvSet("links_ov", null);
  await kvSet("linkRegistry", null);
  check("a copy in the file's own order converts with no order stored at all",
        !Object.prototype.hasOwnProperty.call(listMigrate(SHIPPED.links, clone(SHIPPED.links)), "order"),
        JSON.stringify(listMigrate(SHIPPED.links, clone(SHIPPED.links)).order));

  const reordered = clone(SHIPPED.links);
  reordered.unshift(reordered.pop());
  const wantIds = reordered.map((e) => String(e.id));
  await kvSet("linkRegistry", { entries: reordered });
  const conv = await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } });
  const ov = conv.registry || {};
  check("  a copy that HAD been reordered converts with that order kept",
        (ov.order || []).join(" ") === wantIds.join(" "), JSON.stringify((ov.order || []).slice(0, 4)));
  check("  and the list a member sees is the order that director had left it in",
        mergeList(SHIPPED.links, ov).map((e) => String((e || {}).id)).join(" ") === wantIds.join(" "),
        mergeList(SHIPPED.links, ov).map((e) => String((e || {}).id)).slice(0, 4).join(" "));
  check("  while the migration still hides nothing and copies no words",
        Object.keys(ov.hidden || {}).length === 0 && Object.keys(ov.rows || {}).length === 0 &&
        (ov.added || []).length === 0,
        JSON.stringify({ hidden: ov.hidden, rows: Object.keys(ov.rows || {}), added: (ov.added || []).length }));
  await kvSet("links_ov", null);
  await kvSet("linkRegistry", null);
}

/* One row hidden the way this list's own editor hides one: links have a Hide of their own,
   and the other two hide by saving the list without the row. Same store either way. */
async function listOverrides_hideOne(kind, field, id) {
  if (kind === "links") {
    const r = await contentRoutes.adminSetLinkHidden.run({ body: { hidden: { [id]: true } }, session: { u: USER } });
    return r[field];
  }
  const cur = mergeList(SHIPPED[kind], (await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } }))[field]);
  const left = cur.filter((x) => String(x.id) !== id).map((x) => { const c = clone(x); delete c.hidden; return c; });
  /* NAMED, not merely absent — the floor under both actions refuses an absence nobody asked
     for, which is what an empty pane looks like. This is the pane's Remove, in one call. */
  const r = kind === "contacts"
    ? await contentRoutes.adminSaveContacts.run({ body: { contacts: left, remove: [id] }, session: { u: USER } })
    : await contentRoutes.adminSaveWorkshops.run({ body: { workshops: { items: left }, remove: [id] }, session: { u: USER } });
  return r[field];
}

/* THE ONE THING A MIGRATION ON A READ PATH MUST NOT DO. `contacts` is tier user, so a member
   opening a page runs it — and a write on a read is how an edit log quietly becomes a record
   of who looked at what (iron rule 9). It is declared maintenance in both halves. */
{
  const { trackWrites, writesSeen, writeVerbs } = await import("../netlify/lib/db.mjs");
  await kvSet("contacts_ov", null);
  await kvSet("contacts_list", clone(SHIPPED.contacts));
  const seen = await trackWrites(async () => {
    await contentRoutes.contacts.run({ body: {}, session: { u: USER } });
    return writesSeen();
  });
  check("converting on a read leaves no row in the edit log", seen === 0,
        `${seen} write(s) were counted, so a member opening a page would be logged as editing`);
  check("  and converting on a read writes NOTHING AT ALL, not even quietly",
        (await kvGet("contacts_ov", null)) === null && (await kvGet("contacts_list", null)) !== null,
        `contacts_ov ${JSON.stringify(await kvGet("contacts_ov", null))}, ` +
        `contacts_list ${(await kvGet("contacts_list", null)) === null ? "DELETED" : "still there"}`);
  void writeVerbs;
}

/* ============== THE ROUND TRIP · CAN THIS RELEASE BE BACKED OUT AGAIN ====================
 *
 * The one the preflight review stopped the batch on. A director edits under this release; the
 * release is rolled back; the OLD reader — which knows nothing of the override map and reads
 * only the wholesale key — has to see every one of those edits. It is driven here as the old
 * reader actually behaves: read the one key, take the rows out of it, and look. */
{
  console.log("\n  B2 · a director edits, the release is rolled back, and the old reader still sees it");
  const oldReaderRows = async (kind) => {
    const v = await kvGet(SEEDS.find(([k]) => k === kind)[1], null);
    if (v == null) return null;
    if (kind === "contacts") return Array.isArray(v) ? v : (v.contacts || null);
    return kind === "links" ? (v.entries || null) : (v.items || null);
  };
  for (const [kind, oldKey, field] of SEEDS) {
    await kvSet(oldKey, null);
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
    const titleField = kind === "contacts" ? "need" : kind === "links" ? "label" : "title";
    const rows = clone(SHIPPED[kind]);
    const editedId = String(rows[1].id);
    rows[1][titleField] = "EDITED UNDER THE NEW RELEASE";
    const r = kind === "contacts"
      ? await contentRoutes.adminSaveContacts.run({ body: { contacts: rows }, session: { u: USER } })
      : kind === "links"
      ? await contentRoutes.adminSaveLinks.run({ body: { registry: { entries: rows } }, session: { u: USER } })
      : await contentRoutes.adminSaveWorkshops.run({ body: { workshops: { items: rows } }, session: { u: USER } });
    check(`a director's ${kind} save is accepted`, r.ok === true, r.error || "");
    check(`  it stores the override map`, !!(r[field] && r[field].v === 2), JSON.stringify(r[field]).slice(0, 120));
    const back = await oldReaderRows(kind);
    check(`  and the PRE-RELEASE reader, reading only ${oldKey}, sees the edit`,
          !!back && String((back.find((x) => String(x.id) === editedId) || {})[titleField]) === "EDITED UNDER THE NEW RELEASE",
          back ? `${back.length} rows, ${JSON.stringify((back.find((x) => String(x.id) === editedId) || {})[titleField])}` : "the key is not there at all");
    check(`  and it sees the whole list, not just the difference`,
          !!back && back.length >= SHIPPED[kind].length, back ? `${back.length} rows` : "null");
    await kvSet(oldKey, null);
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
  }
}

/* ================ B4 · A SAVE THAT STORES DIFFERENCES HAS A FLOOR =======================
 *
 * Finding 6 of the preflight review, and the shared contract's rule 3. `ensureData("contacts")`
 * resolves FALSE rather than rejecting when modules/contacts.json fails to fetch, and route()
 * paints anyway — so #/admin/contacts rendered an empty pane with a live "Save the list"
 * button, and one press hid all twelve shipped contacts site-wide: the SPILL desk, the
 * work-injury row, and every Who-to-Ask card on Home, People and all six directorate pages,
 * with no path back through any screen. adminSaveContacts had no length check and no
 * leave-one-showing rule; the other two had one of the two.
 *
 * The rule now: a save takes a row off the site only by NAMING it. An absence nobody asked for
 * is refused, by count and by name. Asserted on all three lists — same rule, same sentence. */
{
  console.log("\n  B4 · an empty or short save cannot hide a list");
  for (const kind of ["contacts", "links", "workshops"]) {
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
    await kvSet(SEEDS.find(([k]) => k === kind)[1], null);
    const call = async (list, remove) => (
      kind === "contacts" ? contentRoutes.adminSaveContacts.run({ body: { contacts: list, remove }, session: { u: USER } })
      : kind === "links" ? contentRoutes.adminSaveLinks.run({ body: { registry: { entries: list } , remove }, session: { u: USER } })
      : contentRoutes.adminSaveWorkshops.run({ body: { workshops: { items: list }, remove }, session: { u: USER } }));

    const empty = await call([]);
    check(`an EMPTY ${kind} save is refused`, empty.ok === false, JSON.stringify(empty).slice(0, 200));
    check(`  and the refusal says how many rows it would have taken off`,
          /\b\d+ rows?\b/.test(String(empty.error || "")), JSON.stringify(empty.error));
    check(`  and names one of them`, /starting with "/.test(String(empty.error || "")),
          JSON.stringify(empty.error));

    const all = mergeList(SHIPPED[kind], null);
    const short = all.slice(0, 1);
    const shortSave = await call(short);
    check(`  a SHORT ${kind} save is refused too`, shortSave.ok === false, JSON.stringify(shortSave).slice(0, 200));

    const stored = await kvGet(kind === "links" ? "links_ov" : kind + "_ov", null);
    check(`  and neither refusal wrote anything`, stored === null, JSON.stringify(stored).slice(0, 160));
    const stillShowing = mergeList(SHIPPED[kind], stored).filter((r) => !r.hidden).length;
    check(`  so every shipped ${kind} row is still on the site`, stillShowing === SHIPPED[kind].length,
          `${stillShowing} of ${SHIPPED[kind].length}`);

    /* AND THE EXPLICIT PER-ROW REMOVE THE REFUSAL SENDS THEM TO STILL WORKS. */
    const one = String(all[1].id);
    const okSave = await call(all.filter((r) => String(r.id) !== one), [one]);
    check(`  a director naming ONE ${kind} row still takes that row off`, okSave.ok === true, okSave.error || "");
    const field = kind === "links" ? "registry" : kind;
    check(`    and only that one`,
          Object.keys((okSave[field] || {}).hidden || {}).join(",") === one,
          JSON.stringify((okSave[field] || {}).hidden));

    /* AND ONE ROW ALWAYS SHOWS AFTERWARDS. */
    const nowRows = mergeList(SHIPPED[kind], okSave[field]).filter((r) => !r.hidden);
    const wipe = await call(nowRows, nowRows.map((r) => String(r.id)));
    check(`  naming every remaining ${kind} row at once is still refused`, wipe.ok === false,
          JSON.stringify(wipe).slice(0, 160));
    check(`    with the leave-one-showing sentence`, /at least one/.test(String(wipe.error || "")),
          JSON.stringify(wipe.error));
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
    await kvSet(SEEDS.find(([k]) => k === kind)[1], null);
  }

  /* THE TWO ROWS THE REVIEW NAMED, ON THE SITE, AFTER ALL OF THAT. */
  const ct = mergeList(SHIPPED.contacts, await kvGet("contacts_ov", null));
  check("the SPILL desk and the work-injury row are showing",
        !!ct.find((c) => String(c.id) === "c14" && !c.hidden) &&
        !!ct.find((c) => String(c.id) === "c12" && !c.hidden), JSON.stringify(ct.map((c) => [c.id, !!c.hidden])));
}

/* ============ B3 · A CONTROL THAT REPORTS SUCCESS HAS DONE THE THING ====================
 *
 * Finding 5 of the preflight review, and the shared contract's rule 5. A director presses
 * Remove on a shipped link that no tile points at, presses Save Link Registry, reads "Changes
 * Saved. Linked pages updated." — and the link was back on the Links list and on every
 * directorate page the next time anybody loaded one, because adminSaveLinks replaced the
 * hidden set with the one already stored and threw away the hide it had just derived from the
 * row's absence. A plain admin had no working way to take a link off the site at all. */
{
  console.log("\n  B3 · Remove on the Link Registry takes the link off the site, and keeps it off");
  await kvSet("links_ov", null);
  await kvSet("linkRegistry", null);
  const all = mergeList(SHIPPED.links, null);
  const goneId = String(all[5].id);
  const left = all.filter((e) => String(e.id) !== goneId);
  const r = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: left }, remove: [goneId] }, session: { u: USER } });
  check("the save is accepted", r.ok === true, r.error || "");
  check("  and it records the hide the Remove made", !!((r.registry || {}).hidden || {})[goneId],
        JSON.stringify((r.registry || {}).hidden));
  const back = mergeList(SHIPPED.links, (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry);
  const row = back.find((e) => String(e.id) === goneId);
  check("  the row is still IN the registry — hidden, never deleted", !!row, "the row is gone entirely");
  check("  and it is off the site on the next read", !!(row && row.hidden), JSON.stringify(row));

  /* AND THE RULING IT MUST NOT BREAK. adminSaveLinks is tier admin and may not UN-hide: that
     is adminSetLinkHidden, declared super. A save carrying the row again, with no flag, must
     leave it hidden. */
  const again = mergeList(SHIPPED.links, (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry)
    .map((e) => { const c = clone(e); delete c.hidden; return c; });
  const r2 = await contentRoutes.adminSaveLinks.run({ body: { registry: { entries: again } }, session: { u: USER } });
  const back2 = mergeList(SHIPPED.links, r2.registry).find((e) => String(e.id) === goneId);
  check("  an admin-tier save still cannot un-hide it", !!(back2 && back2.hidden), JSON.stringify(back2));

  /* AND THE SUPER ADMIN'S OWN CONTROL STILL CAN — by naming the row with `false` (SWP-5, 5 Oct 2026: a save names only the
     rows it changes, so an empty map no longer means "show everything"; it is refused as nothing to save) */
  const none = await contentRoutes.adminSetLinkHidden.run({ body: { hidden: {} }, session: { u: USER } });
  check("  an empty map changes nothing and says so", none.ok === false && /Nothing to save/.test(none.error || ""), JSON.stringify(none).slice(0, 120));
  const un = await contentRoutes.adminSetLinkHidden.run({ body: { hidden: { [goneId]: false } }, session: { u: USER } });
  const back3 = mergeList(SHIPPED.links, un.registry).find((e) => String(e.id) === goneId);
  check("  and a super admin putting it back does put it back", un.ok === true && !back3.hidden,
        un.error || JSON.stringify(back3));

  /* A ROW A DIRECTOR ADDED IS GENUINELY GONE, because it only ever existed here. */
  await kvSet("links_ov", null); await kvSet("linkRegistry", null);
  const withNew = mergeList(SHIPPED.links, null)
    .concat([{ id: "director-added", label: "Added By A Director", url: "https://added.example.org", short: "x", owner: "everyone" }]);
  const added = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: withNew }, base: null }, session: { u: USER } });
  /* EDIT-1 — the second save carries the map the FIRST one answered with, which is what the
     pane holds after it repaints. Removing a row is a DELETION from the stored map, and a
     deletion is the one thing the merge will not take on trust from a client that cannot say
     what it was looking at. */
  const r4 = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: mergeList(SHIPPED.links, null) }, remove: ["director-added"],
              base: added.registry }, session: { u: USER } });
  const back4 = mergeList(SHIPPED.links, r4.registry).find((e) => String(e.id) === "director-added");
  check("  a row a director ADDED and then removed is gone, not hidden", !back4,
        JSON.stringify(back4));

  /* EDIT-1 · AND A CALLER THAT SENDS NO BASE AT ALL — a tab holding an app.js from before this
     change — CAN ADD BUT CANNOT REMOVE, and is told so. That is the whole of the compatibility
     decision: the old behaviour wrote this client's stale map over the store and erased a
     colleague's row silently; this one leaves every stored row alone, so the failure is a row
     that comes back and can be pressed again. */
  await kvSet("links_ov", null); await kvSet("linkRegistry", null);
  const oldAdd = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: withNew } }, session: { u: USER } });
  check("  a caller that sends no base is told its save was merged", oldAdd.merged === true && !!oldAdd.note,
        JSON.stringify({ merged: oldAdd.merged, note: oldAdd.note }).slice(0, 200));
  check("    and its own new row did land",
        !!mergeList(SHIPPED.links, oldAdd.registry).find((e) => String(e.id) === "director-added"));
  const oldGone = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: mergeList(SHIPPED.links, null) }, remove: ["director-added"] }, session: { u: USER } });
  check("    and it cannot take that row off the site",
        !!mergeList(SHIPPED.links, oldGone.registry).find((e) => String(e.id) === "director-added"),
        "an old client removed a row after all");
  await kvSet("links_ov", null); await kvSet("linkRegistry", null);
}

/* =================== B5 · MOVE UP AND MOVE DOWN ACTUALLY MOVE ============================
 *
 * Finding 7 of the preflight review, and the shared contract's rule 4: every editable list
 * keeps order, and if the shape is a map then order is a field in it. Both editable-list panes
 * ship Move Up and Move Down. listDiff stored a keyed object and an appended `added` array with
 * no position in it at all, and mergeList re-emitted the shipped rows in the FILE's order — so
 * on Contacts the arrangement snapped back under "Changes Saved. People and Area Pages
 * Updated.", and on Links the pane did not even repaint, so the director saw their order until
 * they navigated away and found it gone on the next visit. It is member-facing: dpLinkList
 * draws "Forms and Tools" in registry order. */
{
  console.log("\n  B5 · a director's arrangement is stored, and a save that moved nothing stores nothing");
  for (const [kind, oldKey, field] of SEEDS) {
    await kvSet(oldKey, null);
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
    /* EDIT-1, 16 September 2026 — EVERY SAVE CARRIES THE MAP THE PANE IS SHOWING. A save is
       now merged onto what is STORED, against the override map the saving client loaded, so a
       second director cannot revert the first. This suite is ONE director saving in sequence
       off a pane that repaints from every reply, and that is what `base` says here: read the
       current map, then save against it. A caller that sends NO base takes the compatibility
       path — it can add but not remove — and that branch has a case of its own below. */
    const call = async (rows) => {
      const base = (await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } }))[field];
      return kind === "contacts" ? contentRoutes.adminSaveContacts.run({ body: { contacts: rows, base }, session: { u: USER } })
        : kind === "links" ? contentRoutes.adminSaveLinks.run({ body: { registry: { entries: rows }, base }, session: { u: USER } })
        : contentRoutes.adminSaveWorkshops.run({ body: { workshops: { items: rows }, base }, session: { u: USER } });
    };

    const rows = mergeList(SHIPPED[kind], null);
    const flat = await call(rows);
    check(`a ${kind} save that moved nothing stores no order`, !(flat[field] || {}).order,
          JSON.stringify((flat[field] || {}).order));

    /* Move Up on the second row, which is the gesture the pane makes. */
    const moved = [rows[1], rows[0], ...rows.slice(2)];
    const r = await call(moved);
    check(`  a ${kind} Move Up is accepted`, r.ok === true, r.error || "");
    check(`    and the arrangement is a field in the map`, Array.isArray((r[field] || {}).order),
          JSON.stringify((r[field] || {}).order || null).slice(0, 120));
    const back = mergeList(SHIPPED[kind], (await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } }))[field]);
    check(`    and the list a member sees keeps it`,
          back.map((x) => String(x.id)).join(",") === moved.map((x) => String(x.id)).join(","),
          `${back.slice(0, 3).map((x) => x.id)} against ${moved.slice(0, 3).map((x) => x.id)}`);
    check(`    and the whole list is still there`, back.length === rows.length,
          `${back.length} of ${rows.length}`);

    /* AND A ROW THE FILE GAINS LATER STILL ARRIVES — the property the whole item is built on. */
    const plus = clone(SHIPPED[kind]).concat([Object.assign(clone(SHIPPED[kind][0]), { id: "w6-added-by-a-commit" })]);
    const live = mergeList(plus, (await contentRoutes[ACTION[kind]].run({ body: {}, session: { u: USER } }))[field]);
    check(`    and a row a commit adds to the file still arrives, after the arrangement`,
          live.some((x) => String(x.id) === "w6-added-by-a-commit") &&
          String(live[live.length - 1].id) === "w6-added-by-a-commit",
          live.map((x) => x.id).slice(-3).join(" "));

    /* PUT IT BACK, and the stored order goes with it. */
    const undo = await call(rows);
    check(`  moving it back leaves no arrangement stored`, !(undo[field] || {}).order,
          JSON.stringify((undo[field] || {}).order));
    await kvSet(oldKey, null);
    await kvSet(kind === "links" ? "links_ov" : kind + "_ov", null);
  }
}

/* ========== B6 · A COMMIT MOVES THE FILE UNDER A DIRECTOR'S ARRANGEMENT ==================
 *
 * B5 above proves the arrangement is stored and read back. This asks the other half of the
 * question: what happens to a row the arrangement has never heard of, because a COMMIT put it
 * in the file after the director last pressed Save. It must appear — dropping it is the
 * "added rows disappear" defect of 24-28 August arriving through a different door — and WHERE
 * it appears is a real decision, because the natural order has three places a row can be:
 *
 *   · BEFORE every ranked row in the file — it goes to the FRONT of the whole list;
 *   · AFTER every ranked row in the file — it goes to the BACK;
 *   · BETWEEN two of them — it follows the ranked row it was shipped behind, wherever the
 *     director has since moved that row to.
 *
 * THE TWO SINGLE RULES THAT LOOK SIMPLER ARE EACH WRONG AT ONE END, which is why the edges are
 * kept apart. Anchoring EVERY unnamed row to its file predecessor puts a row APPENDED to the
 * end of the file directly behind the file's old last row — so a director who had moved that
 * last row to the top would find tomorrow's new link sitting second, at the top of the page,
 * where nobody put it. Appending EVERY unnamed row to the end — which is what this merge did
 * until today — buries a link added at the TOP of repo/modules/link-registry.json, the one
 * everybody needs, at the bottom of 75 rows, on the one site whose director had ever pressed
 * Move Up.
 *
 * AND A HIDDEN ROW KEEPS THE PLACE THE DIRECTOR PUT IT IN, which is the other half of the same
 * item and is asserted here rather than in a file of its own, because the two have to hold at
 * once. The Links pane PAINTS hidden rows and Move Up can move them, so the save carries every
 * row on screen, hidden ones included — a row left out of the save is a row left out of the
 * arrangement, and on the next read it would come back somewhere the director did not put it.
 * That is the same defect this whole item exists to close, arriving on any list with a hidden
 * row in it.
 *
 * Driven against a shipped list the deploy WOULD have produced, because the file cannot be
 * edited at runtime — the same technique the added-row case in leg A uses. The stored map is
 * the one the reorder actually wrote, read back off the database, not a hand-built one: a
 * hand-built map proves the function and not the seam. */
{
  console.log("\n  B6 · a commit moves the file under a director's arrangement, and a hidden row keeps its place");
  await kvSet("linkRegistry", null);
  await kvSet("links_ov", null);
  const idsOf = (list) => list.map((e) => String((e || {}).id));

  /* A REAL STORED MAP, not an arrangement on its own: one row reworded and one row taken off
     the site first, so every claim below is made about a map that carries all three kinds of
     difference at once — which is what a director's store actually looks like. */
  const rows = mergeList(SHIPPED.links, null);
  const editedId = String(rows[1].id), hiddenId = String(rows[2].id);
  const edited = clone(rows).filter((e) => String(e.id) !== hiddenId);
  edited.find((e) => String(e.id) === editedId).label = "Style Guide, renamed by suite_lists";
  await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: edited }, remove: [hiddenId] }, session: { u: USER } });

  /* THE ARRANGEMENT, made the way the pane makes one: the bottom row walked to the top. Read
     through mergeList() rather than off SHIPPED, because the pane sends back what it is
     SHOWING and it has already been edited once. */
  const showing = mergeList(SHIPPED.links,
    (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry);
  const moved = [showing[showing.length - 1], ...showing.slice(0, -1)];
  const movedIds = idsOf(moved);
  const r = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: clone(moved) } }, session: { u: USER } });
  check("a reordered links save is accepted", r.ok === true, r.error || "");
  const ov = (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry || {};
  check("  and the arrangement is stored, as a list of ids",
        (ov.order || []).join(" ") === movedIds.join(" ") &&
        (ov.order || []).every((id) => typeof id === "string"),
        JSON.stringify((ov.order || []).slice(0, 4)));
  check("  the earlier edit and the earlier hide came through the reorder untouched",
        (mergeList(SHIPPED.links, ov).find((e) => String(e.id) === editedId) || {}).label ===
          "Style Guide, renamed by suite_lists" &&
        (mergeList(SHIPPED.links, ov).find((e) => String(e.id) === hiddenId) || {}).hidden === true,
        JSON.stringify(ov.rows).slice(0, 160));

  /* AN ORDER IS NOT A COPY OF THE LIST, and this is where that stops being a claim. Seventy-five
     link ids are about 990 bytes against 13.5 KB of registry; a store that had quietly started
     keeping the ROWS as well would clear this line long before anybody noticed that the reorder
     still worked. Same rule, same reason, as the "only differences" line in leg A. */
  check("  and the whole store is still a fraction of the list it describes",
        JSON.stringify(ov).length < JSON.stringify(SHIPPED.links).length / 4,
        `${JSON.stringify(ov).length} B of override against ${JSON.stringify(SHIPPED.links).length} B of list`);

  /* THE VERSION MARKER DID NOT MOVE, and the reason is in the other half of this site. `v: 2` is
     not a schema version anybody negotiates: repo/assets/js/app.js's listOvIsMap() is literally
     `v.v === 2`, and everything that fails that test is run through listOvMigrate() as an old
     WHOLESALE COPY. A browser holding a cached app.js would therefore read a `v: 3` map as a
     wholesale copy and migrate it — the 24-28 August disappearance, delivered by a version bump,
     into a database that cannot be rolled back. THE PREDICATE IS ASSERTED, NOT ASSUMED: if that
     line in app.js ever changes shape, the argument for not bumping has changed with it and
     somebody has to look. */
  check("  the version marker did not move — an added field is not a new shape",
        ov.v === 2, JSON.stringify(ov.v));
  check("  and the client's own listOvIsMap() still recognises what this wrote",
        /v\.v === 2/.test(fs.readFileSync(path.join(REPO, "assets/js/app.js"), "utf8")),
        "listOvIsMap() in repo/assets/js/app.js no longer tests `v.v === 2`, so the reason " +
        "DATA-009 refused to bump the version marker has changed and needs re-deciding");

  const newRow = (id) => ({ id, label: "Added By A Commit " + id,
    url: "https://policy.badgersupports.org/" + id, short: id, owner: "everyone" });

  /* A DEPLOY INSERTS A ROW AT THE TOP OF THE FILE. Nothing the arrangement ranks comes before
     it in the file, so nothing the arrangement ranks comes before it in the answer. */
  const atTop = [newRow("w7-new-first")].concat(clone(SHIPPED.links));
  const liveTop = idsOf(mergeList(atTop, ov));
  check("a row a commit inserts at the TOP of the file reads FIRST, where the file put it",
        liveTop[0] === "w7-new-first", liveTop.slice(0, 4).join(" "));
  check("  and the whole of the director's arrangement is intact behind it",
        liveTop.slice(1).join(" ") === movedIds.join(" "),
        `${liveTop.length} rows against ${movedIds.length} ranked`);

  /* A DEPLOY INSERTS A ROW IN THE MIDDLE. Between two ranked rows, so it follows the one the
     file shipped it behind — wherever the director has since moved that row to. */
  const inserted = clone(SHIPPED.links);
  const behindId = String(inserted[0].id);
  inserted.splice(1, 0, newRow("w7-inserted"));
  const liveMid = idsOf(mergeList(inserted, ov));
  check("a row a commit inserts MID-FILE follows the row the file shipped it behind",
        liveMid[liveMid.indexOf(behindId) + 1] === "w7-inserted",
        `${behindId} is at ${liveMid.indexOf(behindId)}, the new row at ${liveMid.indexOf("w7-inserted")}`);
  check("  and the ranked rows still read in the director's order around it",
        liveMid.filter((id) => id !== "w7-inserted").join(" ") === movedIds.join(" "),
        liveMid.slice(0, 4).join(" "));

  /* AND THE EDGE THE OTHER SINGLE RULE GETS WRONG: an APPENDED row is behind every ranked row
     in the file, so it goes to the BACK — not behind the row that used to be last, which the
     director has moved to the top. */
  const appended = clone(SHIPPED.links).concat([newRow("w7-appended")]);
  const liveEnd = idsOf(mergeList(appended, ov));
  check("a row a commit APPENDS still lands last, not behind the row it was shipped behind",
        liveEnd[liveEnd.length - 1] === "w7-appended" &&
        liveEnd.slice(0, -1).join(" ") === movedIds.join(" "),
        liveEnd.slice(0, 3).join(" ") + " … " + liveEnd.slice(-2).join(" "));

  /* A DEPLOY REMOVES A ROW THE ARRANGEMENT NAMES. The arrangement must not refuse to apply over
     one missing name — that would throw away a whole reorder because a commit deleted one link. */
  const goneLink = movedIds[3];
  const shortened = clone(SHIPPED.links).filter((e) => String(e.id) !== goneLink);
  const liveShort = idsOf(mergeList(shortened, ov));
  check("a row a commit REMOVES does not break the arrangement",
        liveShort.join(" ") === movedIds.filter((id) => id !== goneLink).join(" "),
        `${goneLink} removed; got ${liveShort.slice(0, 4).join(" ")}`);
  check("  and the list is exactly the rows the file now ships",
        liveShort.length === shortened.length,
        `${liveShort.length} rows against ${shortened.length} shipped`);
  /* AND NOT A HOLE WHERE THAT ID USED TO BE, which is the other way this can go wrong and the
     one that does not show up as a wrong order. mergeList() skips a name it cannot find; a merge
     that looked the id up anyway would put `undefined` in the list, and every caller of this
     seam then reads `.id` off nothing. Asserted on the ROWS rather than on their ids, because
     reading the ids is exactly what would crash — and on this project a check that crashed
     reads like a check that found nothing. */
  check("  and there is no hole in it where the removed id used to be",
        mergeList(shortened, ov).every((e) => e && e.id != null),
        JSON.stringify(mergeList(shortened, ov).map((e) => (e && e.id) || null)).slice(0, 160));

  /* STALE IN BOTH DIRECTIONS AT ONCE, which is what a term of commits actually looks like: a
     row gone, a row added at the front, a row added at the back. The rules are independent and
     compose, so this needs no rule of its own — it needs proving. */
  const bothWays = clone(SHIPPED.links).filter((e) => String(e.id) !== goneLink);
  bothWays.unshift(newRow("w7-new-first"));
  bothWays.push(newRow("w7-new-last"));
  const liveBoth = idsOf(mergeList(bothWays, ov));
  check("an arrangement stale in BOTH directions at once still applies, and loses nothing",
        liveBoth.length === bothWays.length &&
        new Set(liveBoth).size === liveBoth.length &&
        bothWays.every((e) => liveBoth.includes(String(e.id))),
        `${liveBoth.length} rows against ${bothWays.length} shipped`);
  check("  the row the file now ships FIRST is first, and the one it ships last is last",
        liveBoth[0] === "w7-new-first" && liveBoth[liveBoth.length - 1] === "w7-new-last",
        liveBoth.slice(0, 2).join(" ") + " … " + liveBoth.slice(-2).join(" "));
  check("  and what is left of the director's arrangement is still in it",
        liveBoth.filter((id) => !/^w7-/.test(id)).join(" ") === movedIds.filter((id) => id !== goneLink).join(" "),
        liveBoth.slice(0, 4).join(" "));

  /* ---- AND EVERY MAP ALREADY IN THE LIVE DATABASE STILL BEHAVES EXACTLY AS IT DID ----
     This database cannot be rolled back, so the map a director saved yesterday — which has no
     `order` field and never will — has to keep reading in the FILE's order. That is what makes
     `order` an addition rather than a migration, and it is the whole reason the version marker
     could stay at 2. Built by taking the field back off the map the reorder just wrote, so the
     rest of it is real stored state rather than an empty object that would pass on nothing. */
  const asStoredBefore = clone(ov);
  delete asStoredBefore.order;
  const liveLegacy = mergeList(SHIPPED.links, asStoredBefore);
  check("an override map with no order at all reads in the FILE's order, exactly as before",
        idsOf(liveLegacy).join(" ") === SHIPPED.links.map((e) => String(e.id)).join(" "),
        idsOf(liveLegacy).slice(0, 4).join(" "));
  check("  with its differences and its hidden row still applied over the file",
        (liveLegacy.find((e) => String(e.id) === editedId) || {}).label === "Style Guide, renamed by suite_lists" &&
        (liveLegacy.find((e) => String(e.id) === hiddenId) || {}).hidden === true,
        JSON.stringify(asStoredBefore.rows).slice(0, 160));

  /* ---- AND A HIDDEN ROW KEEPS THE PLACE THE DIRECTOR PUT IT IN ---- */
  await kvSet("linkRegistry", null);
  await kvSet("links_ov", null);
  const all = mergeList(SHIPPED.links, null);
  const hideId = String(all[3].id);
  await contentRoutes.adminSaveLinks.run({
    body: { registry: { entries: clone(all.filter((e) => String(e.id) !== hideId)) }, remove: [hideId] },
    session: { u: USER } });
  const onPane = mergeList(SHIPPED.links,
    (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry);
  check("a hidden row is still on the pane, carrying its flag, to be arranged",
        onPane.some((e) => String(e.id) === hideId && e.hidden === true),
        JSON.stringify(onPane.find((e) => String(e.id) === hideId)));

  const withHiddenFirst = [onPane.find((e) => String(e.id) === hideId)]
    .concat(onPane.filter((e) => String(e.id) !== hideId));
  const rh = await contentRoutes.adminSaveLinks.run(
    { body: { registry: { entries: clone(withHiddenFirst) } }, session: { u: USER } });
  check("  moving it to the top is accepted", rh.ok === true, rh.error || "");
  const ovh = (await contentRoutes.linkRegistry.run({ body: {}, session: { u: USER } })).registry || {};
  check("  and the stored arrangement names it, in the place it was moved to",
        (ovh.order || [])[0] === hideId, JSON.stringify((ovh.order || []).slice(0, 3)));
  const backh = mergeList(SHIPPED.links, ovh);
  check("  so it comes back at the top on the next read, still hidden",
        String(backh[0].id) === hideId && backh[0].hidden === true,
        JSON.stringify(backh[0]));
  check("  and every other row is exactly where the director left it",
        idsOf(backh).join(" ") === idsOf(withHiddenFirst).join(" "),
        idsOf(backh).slice(0, 4).join(" "));

  /* THE PANE'S OWN LINE, READ OUT OF THE SOURCE, because everything above is the server's half
     and the thing that would silently undo it is in the browser's. A save that filtered hidden
     rows out would send an arrangement with a hole in it, the server would store that hole, and
     the row would come back behind its FILE neighbour instead of where the director put it. */
  const appJs = fs.readFileSync(path.join(REPO, "assets/js/app.js"), "utf8");
  check("  and the Links pane still sends EVERY row it is showing, hidden ones included",
        /var sending = reg\.entries;/.test(appJs) &&
        !/var sending = reg\.entries\.filter/.test(appJs),
        "the Links pane filters hidden rows out of the save again, so their place is not stored");

  await kvSet("linkRegistry", null);
  await kvSet("links_ov", null);
}

/* ========= C · IA-L30 · A REQUIREMENT'S NOTE, IN TWO LAYERS THAT READ AS ONE =============
 *
 * The plan row carries a `note` and the page draws it through a `req:<id>:note` WORDING
 * OVERRIDE stored in the `overrides` bucket, which wins. The training pane reads the plan and
 * could not see that layer, so a director editing the note there changed a sentence no member
 * was reading.
 *
 * The first fix copied the override into the plan and DELETED the key, on a member's read.
 * That is the shape the preflight review stopped the batch over, and this is what fails if it
 * comes back: the fold writes nothing, removes nothing, and makes the two screens agree; and
 * the ONE thing allowed to remove a key is a director rewriting that sentence in the pane. */
console.log("\n  C · a requirement's reason, folded on read and settled by a director's write");
{
  const { trainingRoutes } = await import("../netlify/actions/training.mjs");
  const { trackWrites, writesSeen } = await import("../netlify/lib/db.mjs");
  const ID = "compliance";
  const WORDS = "The words only the page could see.";
  const KEY = "req:" + ID + ":note";

  await kvSet("training_plan", { [ID]: { note: "the plan's own note", assign: {} } });
  await kvSet("overrides", { text: { [KEY]: WORDS, "app:home:title": "Home" },
                             links: {}, icons: {}, styles: {}, blocks: {} });
  /* A person to read a plan for. `trainingPlan` resolves one, and the route is tier user. */
  const { sql } = await import("../netlify/lib/db.mjs");
  await sql`INSERT INTO people (username, name, profile, active)
            VALUES (${USER}, ${"Demo Director"}, ${JSON.stringify({ area: "" })}, TRUE)
            ON CONFLICT (username) DO NOTHING`;

  const seen = await trackWrites(async () => {
    await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
    return writesSeen();
  });
  const read = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  const stored = await kvGet("training_plan", {});
  const ov = await kvGet("overrides", {});
  check("what the pane is handed is the sentence the page shows", ((read.plan || {})[ID] || {}).note === WORDS,
        JSON.stringify((read.plan || {})[ID]));
  check("  the page override is STILL THERE — a read removes nothing", (ov.text || {})[KEY] === WORDS,
        JSON.stringify(Object.keys(ov.text || {})));
  check("  and the read stored nothing: the plan on disk is untouched",
        (stored[ID] || {}).note === "the plan's own note", JSON.stringify(stored[ID]));
  check("  nothing else in the wording store was touched", (ov.text || {})["app:home:title"] === "Home",
        JSON.stringify(ov.text));
  check("  folding it left no row in the edit log", seen === 0,
        `${seen} write(s) were counted, so a member opening the training page would be logged`);

  const read2 = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  check("a second read moves nothing and changes nothing",
        sameValue(read2.plan, read.plan), JSON.stringify(read2.plan).slice(0, 240));

  /* AND THE PANE CAN NOW SEE IT — that is the whole point. A director rewriting the reason in
     the pane is the one gesture that settles which layer meant it, so it is the one gesture
     that removes the key. The words survive the removal in the plan, which is what the
     pre-3-September renderer hands ed() as its default. */
  await trainingRoutes.adminSaveTrainingPlan.run({
    body: { plan: { [ID]: { note: "reworded in the pane" } } }, session: { u: USER, a: true } });
  const after = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  check("what the pane saves is what the page will render",
        ((after.plan || {})[ID] || {}).note === "reworded in the pane",
        JSON.stringify((after.plan || {})[ID]));
  check("  the page's own override for that one requirement is gone",
        !(((await kvGet("overrides", {})).text || {})[KEY]));
  check("  and the words are in the plan, where the PRE-RELEASE renderer falls back to them",
        ((await kvGet("training_plan", {}))[ID] || {}).note === "reworded in the pane",
        JSON.stringify((await kvGet("training_plan", {}))[ID]));
  check("  nothing else in the wording store was touched by the removal",
        ((await kvGet("overrides", {})).text || {})["app:home:title"] === "Home");

  /* THE OTHER DIRECTION. A director rewrites the reason ON THE PAGE, which writes the wording
     override; the pane has to read back the same string, or the two layers have drifted again. */
  await trainingRoutes.adminSaveTrainingPlan.run({
    body: { plan: { [ID]: { note: "the plan's note again" } } }, session: { u: USER, a: true } });
  const ovNow = await kvGet("overrides", {});
  ovNow.text[KEY] = "rewritten on the page";
  await kvSet("overrides", ovNow);
  const both = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  check("a rewrite on the PAGE is what the pane reads back",
        ((both.plan || {})[ID] || {}).note === "rewritten on the page",
        JSON.stringify((both.plan || {})[ID]));
}

/* ===== C · IA-L30b · A REASON REWORDED ON THE PAGE IS WORDS, NOT THE ESCAPE OF WORDS =====
 *
 * The page draws the reason through ed("req:<id>:note", …), which ESCAPES, and
 * repo/assets/js/editor.js records an in-page edit as `el.innerHTML` — so what comes back into
 * the wording store is the escape rather than the sentence. The shipped `brand` note is
 * `Review Badger Supports Brand & Style Basics`; one edit on the page turned that into
 * `Review Badger Supports Brand &amp; Style Basics`, the fold handed THAT to the training
 * pane's Description box and to `plan.note` on the next pane save, and ed() escaped it again —
 * so the director read `&amp;` where the member should read `&`. An in-page edit can carry
 * markup too, because a browser toolbar can bold a word.
 *
 * Driven through the REAL route rather than by calling the flattener, because the claim is
 * about what the pane is handed on an ordinary read. */
{
  console.log("\n  C · a reason reworded on the page is read as words, not as an escape");
  const { trainingRoutes } = await import("../netlify/actions/training.mjs");
  const ID = "compliance";
  const KEY = "req:" + ID + ":note";
  const PLAIN = "the plan's own note";
  const fold = async (body) => {
    await kvSet("training_plan", { [ID]: { note: PLAIN, assign: {} } });
    await kvSet("overrides", { text: { [KEY]: body }, links: {}, icons: {}, styles: {}, blocks: {} });
    const r = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
    return ((r.plan || {})[ID] || {}).note;
  };

  /* THE REAL SHIPPED SENTENCE, after one edit on the page. */
  const amp = await fold("Review Badger Supports Brand &amp; Style Basics");
  check("an ampersand that came back escaped from the page is a plain `&` again",
        amp === "Review Badger Supports Brand & Style Basics", JSON.stringify(amp));

  /* THE TOOLBAR'S OWN TAGS, which are inline and leave no gap where they stood. */
  const bold = await fold("Read the <b>policy</b> before the shift.");
  check("  a word the page toolbar bolded reads as the word, with no tag and no stray space",
        bold === "Read the policy before the shift.", JSON.stringify(bold));

  /* AND A TAG A BROWSER REALLY DOES BREAK A LINE AT — the <br> and the <div>
     contenteditable makes when somebody presses Enter — becomes one space, never nothing. */
  const brk = await fold("Do this.<br>Then that.");
  check("  a line break the page made is a space, not two sentences run together",
        brk === "Do this. Then that.", JSON.stringify(brk));
  const div = await fold("<div>Do this.</div><div>Then that.</div>");
  check("  and so is the block a browser makes when somebody presses Enter",
        div === "Do this. Then that.", JSON.stringify(div));

  /* ONE PASS, NEVER TO A FIXED POINT. A director who deliberately types the six characters
     `&quot;` on the page must get those six characters back, exactly as they would from the
     pane — decoding repeatedly would make the two doors mean different things by one value,
     and an escaped `&amp;` and a typed `&amp;` are the same seven bytes. */
  const once = await fold("She said &amp;quot;yes&amp;quot;.");
  check("  the decode is ONE pass: `&amp;quot;` becomes `&quot;` and stops there",
        once === 'She said &quot;yes&quot;.', JSON.stringify(once));

  /* THE SAME CLEANER THE PANE'S OWN SAVE USES, over the DECODED text — because decoding is the
     step that can turn `&lt;script&gt;` back into a tag. */
  const script = await fold("Careful &lt;script&gt;alert(1)&lt;/script&gt; here");
  check("  a script tag the decode brings back is removed, not handed to the pane",
        !/script|alert\(/.test(String(script)), JSON.stringify(script));

  /* A NON-BREAKING SPACE IS A SPACE. contenteditable puts one wherever a trailing or doubled
     space would otherwise be dropped, and runs of whitespace collapse because the render puts
     the note in one <p>, where a browser collapses them anyway. */
  const nb = await fold("Two&nbsp;&nbsp;spaces   and a tail. ");
  check("  a non-breaking space is a space, and runs of them collapse",
        nb === "Two spaces and a tail.", JSON.stringify(nb));

  /* AND IT IS A FIXED POINT, which matters more here than anywhere: the fold is pure, so it
     runs on EVERY read for ever. A flattening that was not idempotent would hand the pane a
     different sentence on every visit. */
  const first = await fold("Review Badger Supports Brand &amp; Style Basics");
  const second = await fold(first);
  const third = await fold(second);
  check("  folding what it produced produces the same thing, twice over",
        first === second && second === third, `${JSON.stringify(first)} → ${JSON.stringify(third)}`);

  /* THE CAP IS THE PANE'S OWN — adminSaveTrainingPlan stores sanitizeHTML(…).slice(0, 2000),
     and two doors into one stored sentence cannot disagree about how long it may be. */
  const long = await fold("x".repeat(2500));
  check("  and it is capped at the 2,000 characters the pane's own save caps at",
        String(long).length === 2000, `${String(long).length} characters`);

  /* THE FLATTENER IS WRITTEN TWICE, so it is RUN twice over one corpus — the Mock's copy
     lifted out of the shipped source with the SERVER's sanitizeHTML held constant, so what is
     compared is the flattening itself. gates/parity.mjs compares action names, shapes and
     tiers and cannot see two flatteners disagreeing; ops/p19_listparity.mjs was written for
     the same blind spot on the list seam. */
  const appSrc = fs.readFileSync(path.join(REPO, "assets/js/app.js"), "utf8");
  const srvSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/training.mjs"), "utf8");
  /* Counting one pair of braces from the declaration, the way ops/p17_storedtext.mjs and
     ops/p19_listparity.mjs do: a lazy regex to the closing line stops at the first brace inside
     a string literal, and the entity table is nothing but string literals. */
  const liftBlock = (src, decl, open = "{", close = "}") => {
    const at = src.indexOf(decl);
    if (at < 0) return null;
    let depth = 0, started = false;
    for (let i = at; i < src.length; i++) {
      if (src[i] === open) { depth++; started = true; }
      else if (src[i] === close) { depth--; if (started && depth === 0) return src.slice(at, i + 1); }
    }
    return null;
  };
  const half = (src, kw, fn) => [
    [`${kw} NOTE_ENTITIES`, liftBlock(src, `${kw} NOTE_ENTITIES = {`)],
    [`${kw} NOTE_ENTITY_RE`, (new RegExp(`${kw} NOTE_ENTITY_RE = /[^\\n]*/g;`).exec(src) || [null])[0]],
    [`${kw} NOTE_INLINE`, (new RegExp(`${kw} NOTE_INLINE = /[^\\n]*/i;`).exec(src) || [null])[0]],
    [fn, liftBlock(src, `function ${fn}(body) {`)],
  ];
  const mockParts = half(appSrc, "var", "mockNoteFromPage");
  const srvParts = half(srvSrc, "const", "noteFromPage");
  for (const [n, src] of mockParts) check(`  app.js still defines ${n}`, !!src, "the Mock's twin of noteFromPage() is not where this can find it");
  for (const [n, src] of srvParts) check(`  training.mjs still defines ${n}`, !!src, "noteFromPage() is not where this can find it");
  if (mockParts.concat(srvParts).every(([, src]) => !!src)) {
    const { sanitizeHTML } = await import("../netlify/lib/sanitize.mjs");
    /* the Mock's flattener stores through storedHTML (SWP-7, its twin of the server's sanitizeHTML); both names are the server's here */
    const load = (parts, ret) => new Function("sanitizeHTML", "storedHTML",
      parts.map(([, src]) => (/^(var|const) NOTE_ENTITIES/.test(src) ? src + ";" : src)).join("\n") +
      `\nreturn ${ret};`)(sanitizeHTML, sanitizeHTML);
    let mock = null, noteFromPageServer = null;
    try {
      mock = load(mockParts, "mockNoteFromPage");
      noteFromPageServer = load(srvParts, "noteFromPage");
    } catch (e) { check("  both flatteners lift and load", false, String(e)); }
    if (mock && noteFromPageServer) {
      check("  both flatteners lift and load", true);
      const CORPUS = ["Review Badger Supports Brand &amp; Style Basics",
                      "Read the <b>policy</b> before the shift.",
                      "Do this.<br>Then that.",
                      "<div>Do this.</div><div>Then that.</div>",
                      "She said &amp;quot;yes&amp;quot;.",
                      "Careful &lt;script&gt;alert(1)&lt;/script&gt; here",
                      "Two&nbsp;&nbsp;spaces   and a tail. ",
                      "&#39;quoted&#39; &#160;and&nbsp;spaced",
                      "<a href=\"https://x.example\">a link</a> and <span style=\"color:red\">colour</span>",
                      "<p>para</p><ul><li>one</li><li>two</li></ul>",
                      "plain words with no markup at all",
                      "", "   ", "<b></b>", "&amp;&amp;&amp;",
                      "a < b and c > d", "trailing tag <img src=x",
                      "x".repeat(2500)];
      /* Every case, and every case FOLDED AGAIN, because the fixed-point property has to hold
         on both halves or the two doors drift apart on the second visit. */
      const bad = [];
      for (const c of CORPUS) {
        const s1 = noteFromPageServer(c), m1 = mock(c);
        if (s1 !== m1) bad.push(`${JSON.stringify(c).slice(0, 60)} → server ${JSON.stringify(s1).slice(0, 60)} · Mock ${JSON.stringify(m1).slice(0, 60)}`);
        else if (noteFromPageServer(s1) !== mock(m1)) bad.push(`${JSON.stringify(c).slice(0, 60)} → the two halves drift on the SECOND fold`);
      }
      check(`  the two halves flatten all ${CORPUS.length} cases to the same bytes, twice over`,
            bad.length === 0, bad.slice(0, 3).join("\n         "));
    }
  }
}

/* ===== C · IA-L30b · AN EMPTIED SENTENCE IS A DELETION, THE SAME AS IT IS IN THE PANE =====
 *
 * The fold's guard read `body != null && String(body).trim()`, so clearing the reason ON THE
 * PAGE threw the clearing away and the old words came back on the next read. The pane means
 * the opposite by the same gesture: adminSaveTrainingPlan stores a blank note AS WRITTEN,
 * because a blank note is a director's deliberate deletion and refilling it would silently
 * undo them. Two doors into one stored sentence cannot mean different things by an empty box.
 *
 * `body != null` stays, because that is a different question: null is "no value stored under
 * this key", not "a director cleared the box". */
{
  console.log("\n  C · an emptied sentence is a deletion, the same as it is in the pane");
  const { trainingRoutes } = await import("../netlify/actions/training.mjs");
  const ID = "compliance";
  const KEY = "req:" + ID + ":note";
  const PLAIN = "the plan's own note";
  const read = async (body) => {
    await kvSet("training_plan", { [ID]: { note: PLAIN, assign: { everyone: true } } });
    await kvSet("overrides", { text: { [KEY]: body }, links: {}, icons: {}, styles: {}, blocks: {} });
    return trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  };
  const noteOf = (r) => ((r.plan || {})[ID] || {}).note;

  const cleared = await read("");
  check("clearing the reason on the page clears it, instead of repainting the old words",
        noteOf(cleared) === "", JSON.stringify(noteOf(cleared)));
  check("  a box left with nothing but spaces in it means the same thing",
        noteOf(await read("   ")) === "", JSON.stringify(noteOf(await read("   "))));
  check("  and so does a paragraph a director emptied down to a line break",
        noteOf(await read("<br>")) === "", JSON.stringify(noteOf(await read("<br>"))));
  check("  the requirement itself is not deleted with the sentence",
        JSON.stringify(((cleared.plan || {})[ID] || {}).assign) === JSON.stringify({ everyone: true }),
        JSON.stringify((cleared.plan || {})[ID]));

  /* AND THE OTHER DOOR ALREADY MEANT THIS. The pane stores a blank note as written, so after
     this the two gestures land on one stored value rather than two. */
  await trainingRoutes.adminSaveTrainingPlan.run({
    body: { plan: { [ID]: { note: "" } } }, session: { u: USER, a: true } });
  check("  the pane's own empty box still stores a blank, which is what it always did",
        (((await kvGet("training_plan", {}))[ID]) || {}).note === "",
        JSON.stringify((await kvGet("training_plan", {}))[ID]));

  /* WHAT THIS STILL DOES NOT REACH, asserted rather than described, because it makes the
     deletion less complete than it reads. allDefs() and resolveFor() resolve a note as
     `entry.note || def.note || ""`, so a cleared sentence falls through to the SHIPPED
     definition's words for a built-in that has some — `brand` does, `compliance` does not.
     A director who clears the box on `brand` therefore watches the definition's sentence come
     back, through EITHER door, which is the sense in which the two now agree. Making a blank
     STICK means reading `entry.note !== undefined ? entry.note : def.note`, and that is
     deliberately not done: adminImportTrainingPlan sends `note: ""` for every row of a sheet
     whose Note column is empty, so the same change would blank every note on the site the next
     time a director uploads the training spreadsheet, on a database that cannot be rolled back.
     It needs the importer's "an absent cell is unmentioned, not blank" rule first. */
  const reqOf = (r, id) => (r.requirements || []).find((d) => d.id === id) || {};
  check("  a cleared reason on a requirement whose SHIPPED definition has none reads as nothing",
        reqOf(cleared, ID).note === "", JSON.stringify(reqOf(cleared, ID).note));
  await kvSet("training_plan", { brand: { note: "the plan's own note" } });
  await kvSet("overrides", { text: { "req:brand:note": "" }, links: {}, icons: {}, styles: {}, blocks: {} });
  const brand = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: USER, a: true } });
  check("  and one whose definition DOES have a sentence falls back to it, by design",
        ((brand.plan || {}).brand || {}).note === "" &&
        reqOf(brand, "brand").note === "Review Badger Supports Brand & Style Basics",
        `${JSON.stringify(((brand.plan || {}).brand || {}).note)} on the plan, ` +
        `${JSON.stringify(reqOf(brand, "brand").note)} on the list`);
}

/* ---- and the key the page draws that reason through, read out of the source ----
 *
 * Finding 16. IA-L30 replaced ed("req:<id>:note", …) with a bare <p class="step-reason"> and
 * gave it neither a key nor `data-nostamp`, so autoStampRun() minted one from where the element
 * SITS — "auto:module/training:div2>div2>div2>div>p". A positional key re-points the moment a
 * requirement is added, removed or reordered, so a director's rewrite lands on a different
 * requirement's reason; and it reaches no copy review, because it exists in no index.
 *
 * A SOURCE READ, in a suite that otherwise drives handlers, and that is deliberate: what this
 * asserts is the CALL SITE, and the call site is the thing that was lost. The behaviour either
 * side of it — the fold above, and a director's edit on the page and in the pane resolving to
 * one string — is driven in a browser, and the run is recorded with this item's evidence. */
{
  console.log("\n  C · the copy key the page draws a requirement's reason through");
  const app = fs.readFileSync(path.join(REPO, "assets/js/app.js"), "utf8");
  check('the reason is rendered through ed("req:<id>:note", …)',
        app.includes('ed("req:" + r.id + ":note", r.note, "p", "step-reason")'),
        "reqRow() draws .step-reason some other way, so the key is minted from its position");
  check("  and no bare step-reason paragraph is built beside it",
        !/'<p class="step-reason">'/.test(app),
        "a <p class=\"step-reason\"> is assembled by hand somewhere in this file");
}

/* ================= D · B-06 · MOVED, 4 SEPTEMBER 2026 =====================================
 *
 * The whole-site backup and restore used to be proved here, and it was proved on the database
 * this file leaves behind — one announcement, one wording override and one completion, about
 * 30 KB in total. Every assertion passed, and none of them could have failed the way the live
 * site fails: the router refuses any request body over 1 MB and a real copy of this site is
 * megabytes, so the restore could never have run at all. His preflight review of 4 September
 * 2026 named that pair as the dangerous one.
 *
 * So B-06's proof now lives in `ops/suite_backup.mjs`, which FILLS a database first — a real
 * roster, the shipped resource list saved often enough to hold twelve stored copies of itself,
 * photos, announcements, events and a year of training progress — and fails under its own name
 * if the file it takes comes out under a megabyte. Every assertion that stood here is carried
 * there unchanged, with the size, the parts, the resumption, the restore point, the remembered
 * devices and the ended sessions added around them.
 *
 * Nothing was dropped. This note is here so the next person to look for B-06 in this file finds
 * where it went rather than concluding it was never covered.
 */

/* SWP-3 (SCHEMA-7 to 10; addendum 9 Batch 1, 5 October 2026) — migration 023's shape checks, against this process's own
   database, which ran every migration on start. Each bad write is refused by the schema itself; each ordinary one still lands. */
console.log("\n  SWP-3 · the database's own shape checks");
{
  const { sql } = await import("../netlify/lib/db.mjs");
  const refused = async (fn) => { try { await fn(); return false; } catch (e) { return /check constraint|violates/i.test(String((e && e.message) || e)); } };
  await sql`INSERT INTO people (username, name, profile) VALUES ('swp3@wisc.edu', 'Swp Three', '{}'::jsonb) ON CONFLICT (username) DO NOTHING`;
  check("SWP-3: a profile that is not a JSON object is refused", await refused(() => sql`UPDATE people SET profile = '"a string"'::jsonb WHERE username = 'swp3@wisc.edu'`));
  check("SWP-3: a preference row that is not a JSON object is refused", await refused(() => sql`INSERT INTO prefs (username, value) VALUES ('swp3@wisc.edu', '[1,2]'::jsonb)`));
  check("SWP-3: an event whose data names another id is refused", await refused(() => sql`INSERT INTO events (id, ord, data) VALUES ('swp3-a', 0, '{"id":"swp3-b","name":"x"}'::jsonb)`));
  check("SWP-3: a session with a tier that does not exist is refused", await refused(() => sql`INSERT INTO sessions (token_hash, username, tier, expires_at) VALUES ('swp3-hash', 'swp3@wisc.edu', 'god', NOW() + interval '1 hour')`));
  check("SWP-3: a training row for year -5 is refused", await refused(() => sql`INSERT INTO progress (year, username, module_id, item_id) VALUES (-5, 'swp3@wisc.edu', 'm', 'i')`));
  let fine = true;
  try {
    await sql`UPDATE people SET profile = '{"pronouns":"they/them"}'::jsonb WHERE username = 'swp3@wisc.edu'`;
    await sql`INSERT INTO events (id, ord, data) VALUES ('swp3-ok', 0, '{"id":"swp3-ok","name":"x"}'::jsonb)`;
    await sql`INSERT INTO progress (year, username, module_id, item_id) VALUES (2026, 'swp3@wisc.edu', 'm', 'i')`;
  } catch (e) { fine = String(e.message || e); }
  check("SWP-3: …and the ordinary shapes still go in", fine === true, String(fine));
  await sql`DELETE FROM events WHERE id IN ('swp3-ok', 'swp3-a')`;
  await sql`DELETE FROM people WHERE username = 'swp3@wisc.edu'`;
}

/* ===== AD2-9 · THE START OF YEAR FILE, SENT BACK UNTOUCHED, CHANGES NOTHING (5 Oct 2026) =====
   Reproduced on a local copy before the fix: an unedited Start of Year file read "Training: 5 updated" — the sheet is
   filled from the requirement wherever the plan has nothing, and the importer compared it with the plan alone — and
   "Contacts: 1 refused, 1 removed", because a refused row was counted as left out, so applying deleted a stored contact
   (the shipped c14, whose card text is its label and whose need is blank). */
{
  const { trainingRoutes } = await import("../netlify/actions/training.mjs");
  const S = { u: USER, a: true, t: "super" };
  const NOTE = "<p>Read the <strong>brand</strong> guide first.</p>";
  await kvSet("training_plan", { brand: { note: NOTE } });
  await kvSet("overrides", { text: {}, links: {}, icons: {}, styles: {}, blocks: {} });
  const tp = await trainingRoutes.trainingPlan.run({ body: {}, session: S });
  /* the sheet exactly as Start of Year builds it (soyRowsFor, repo/assets/js/app.js) */
  const rows = [["id", "title", "required", "due", "note"]].concat((tp.requirements || []).map((d) => {
    const pv = (tp.plan || {})[d.id] || {};
    return [d.id || "", pv.title || d.title || "", pv.off ? "no" : "yes", pv.due || d.due || "", String(pv.note || d.note || "").replace(/<[^>]*>/g, "")];
  }));
  const toCsv = (g) => g.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : String(c))).join(",")).join("\n");
  const pre = await trainingRoutes.adminImportTrainingPlan.run({ body: { csv: toCsv(rows), apply: false }, session: S });
  check("AD2-9: the training sheet sent back untouched reads as all unchanged",
        pre.ok && pre.updated === 0 && pre.created === 0 && pre.unchanged === rows.length - 1, JSON.stringify(pre));
  /* reading the plan seeds the built-ins' default assignments into it, so this is the state the import starts from */
  const planBefore = JSON.parse(JSON.stringify((await kvGet("training_plan", {})) || {}));
  const at = rows.findIndex((r, i) => i > 0 && r[0] !== "brand");
  const edited = rows.map((r, i) => (i === at ? [r[0], r[1], r[2], "2026-11-30", r[4]] : r));
  const app = await trainingRoutes.adminImportTrainingPlan.run({ body: { csv: toCsv(edited), apply: true }, session: S });
  const after = (await kvGet("training_plan", {})) || {};
  const id = rows[at][0];
  check("AD2-9: changing one due date reads as one update, and applying writes only that",
        app.ok && app.updated === 1 && app.unchanged === rows.length - 2 && (after[id] || {}).due === "2026-11-30" && !(after[id] || {}).title && !(after[id] || {}).note,
        JSON.stringify({ app: [app.ok, app.updated, app.unchanged, app.error], row: after[id] }));
  const expect = JSON.parse(JSON.stringify(planBefore)); expect[id] = { ...(expect[id] || {}), due: "2026-11-30" };
  const stable = (v) => (Array.isArray(v) ? "[" + v.map(stable).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}" : JSON.stringify(v));
  check("AD2-9: …and the formatted note the sheet showed bare is still formatted, and nothing else in the plan moved",
        (after.brand || {}).note === NOTE && stable(after) === stable(expect), JSON.stringify({ after, expect }).slice(0, 400));
  /* contacts: the shipped c14 has no need, so its row is refused — and kept */
  /* with no saved rows the list IS the shipped file, which is what the Start of Year download reads */
  await kvSet("contacts_ov", null);
  const shipped = JSON.parse(fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)), "..", "repo", "modules", "contacts.json"), "utf8"));
  const list = (shipped.contacts || []).filter((c) => !c.hidden);
  const head = ["id", "need", "area", "match", "url", "urlLabel", "tone", "role", "kind"];
  const crow = [head].concat(list.map((c) => [c.id || "", c.need || "", c.area || "", (c.match || []).join("; "), c.url || "", c.urlLabel || "", c.tone || "", c.role || "", c.kind || ""]));
  const cpre = await contentRoutes.adminImportContacts.run({ body: { csv: toCsv(crow), apply: false }, session: S });
  check("AD2-9: the contacts sheet sent back untouched reads as all unchanged — c14, stored without a need, included — and removes nothing",
        list.some((c) => c.id === "c14") && cpre.ok && cpre.rejected === 0 && cpre.unchanged === list.length && (cpre.preview.removed || []).length === 0 && cpre.updated === 0,
        JSON.stringify({ n: list.length, u: cpre.unchanged, r: cpre.rejected, rm: (cpre.preview || {}).removed, e: cpre.error }));
  /* a need somebody blanked is refused — and that contact is kept, not taken off */
  const victim = list.find((c) => c.need && c.id !== "c14");
  const blanked = crow.map((r) => (r[0] === victim.id ? [r[0], ""].concat(r.slice(2)) : r));
  const cb = await contentRoutes.adminImportContacts.run({ body: { csv: toCsv(blanked), apply: false }, session: S });
  check("AD2-9: a need blanked on the sheet is refused by row, and that contact is not counted as removed",
        cb.ok && cb.rejected === 1 && (cb.preview.removed || []).length === 0, JSON.stringify({ r: cb.rejected, p: cb.problems, rm: (cb.preview || {}).removed }));
  /* applied, with one real change beside the refused row: the save goes through, the refused contact keeps its need,
     c14 keeps the label its card is drawn from, and the one edit is stored */
  const other = list.find((c) => c.need && c.id !== "c14" && c.id !== victim.id);
  const mixed = blanked.map((r) => (r[0] === other.id ? r.slice(0, 5).concat(["AD2-9 label"]).concat(r.slice(6)) : r));
  const ca = await contentRoutes.adminImportContacts.run({ body: { csv: toCsv(mixed), apply: true }, session: S });
  const merged = mergeList((shipped.contacts || []), (await kvGet("contacts_ov", null)) || {});
  const byId = (id) => merged.find((c) => c.id === id) || {};
  check("AD2-9: applied with one refused row, the save goes through and keeps every stored row whole",
        ca.ok && ca.applied === true && byId(victim.id).need === victim.need && byId("c14").label === (list.find((c) => c.id === "c14") || {}).label &&
        byId(other.id).urlLabel === "AD2-9 label" && merged.filter((c) => !c.hidden).length === list.length,
        JSON.stringify({ ok: ca.ok, e: ca.error, need: byId(victim.id).need, c14: byId("c14").label, lab: byId(other.id).urlLabel, n: merged.filter((c) => !c.hidden).length }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
