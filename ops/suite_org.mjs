/* ops/suite_org.mjs — THE ORG CHART, server and Mock (addendum 5b, ORG-2 and ORG-7; approved by Nicholas on 5 Oct 2026).
 *
 * What it proves:
 *   · every row of his reporting defaults, both SPILL exceptions and the Lead Peer Facilitator rule, in the server's
 *     netlify/lib/org.mjs AND the Mock's twins in repo/assets/js/app.js, over the same fictional roster;
 *   · two specific rules that disagree, a directorate with two Directors, and a person no rule covers are FLAGGED,
 *     never guessed; directors are never routed through the Managing Director;
 *   · a persistent position with nobody in it is Vacant and keeps its lines; a roster that cannot be read is
 *     "personnel data unavailable", never a vacancy, and leaves the configuration as it was;
 *   · an override beats the defaults, a dual line is typed and is not a second appointment, an override given to one
 *     holder lapses when the holder changes (turnover);
 *   · on the real function: members get no flags; self-reporting, a cycle, a missing position and a stale save are each
 *     refused by name; dual reporting is accepted; a member cannot save; every save is in Change History;
 *   · netlify/lib/builtin-org.mjs is repo/modules/org-design.json as committed.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_org.mjs         (or --no-http for the rules and twins alone)
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const NO_HTTP = process.argv.includes("--no-http");
if (process.argv.slice(2).some((a) => a !== "--no-http")) { console.log("suite_org: REFUSED — the only argument is --no-http"); process.exit(0); }
if (!NO_HTTP) { const { refuseNonLocal } = await import("./target.mjs"); refuseNonLocal(SITE, "create fictional accounts and save org chart structure"); }
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nThe Org Chart — ${NO_HTTP ? "no server (rules and twins only)" : SITE}\n${"=".repeat(70)}`);

const L = await import(path.join(ROOT, "netlify/lib/org.mjs"));
const D = await import(path.join(ROOT, "netlify/lib/derive-builtin-org.mjs"));
const designDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/org-design.json"), "utf8"));

/* ---------------------------------------------------------------- the fictional roster (ORG-7) */
const P = (email, title, area, roleLevel = "", memberType = "", photo = "") => ({ email, name: email.split("@")[0], title, area, roleLevel, memberType, photo });
const ROSTER = [
  P("ed@org.test", "Executive Director", "executive", "Director", "Staff", "https://example.org/ed.png"),
  P("md@org.test", "Managing Director", "executive", "Director", "Staff"),
  P("adspill@org.test", "Associate Director of SPILL", "spill", "Associate Director", "Staff"),
  P("spillc@org.test", "SPILL Response Coordinator", "spill", "Coordinator", "Staff"),
  P("dev@org.test", "Director of Development (Wellness & Support)", "wellness", "Director", "Staff"),
  P("lpf@org.test", "Lead Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"),
  P("eng@org.test", "Director of Engagement", "engagement", "Director", "Staff"),
  P("engad@org.test", "Associate Director of Outreach", "engagement", "Associate Director", "Staff"),
  P("engc@org.test", "Engagement Coordinator", "engagement", "Coordinator", "Staff"),
  P("engv@org.test", "Outreach Volunteer (V)", "engagement", "Volunteer", "Volunteer"),
  P("gv@org.test", "General Volunteer", "", "Volunteer", "Volunteer"),
  P("adv@org.test", "Alumni Advisor", "", "Advisor", "Advisor"),
  P("odd@org.test", "Webmaster", "business", "", "Staff"),
  P("lpfspill@org.test", "Lead Peer Facilitator", "spill", "Peer Facilitator", "Volunteer"),
  P("prog1@org.test", "Director of Workshops (Programs)", "programs", "Director", "Staff"),
  P("prog2@org.test", "Director of Craft Nights (Programs)", "programs", "Director", "Staff"),
  /* an Events Coordinator, not "Programs Coordinator": AM7-12 ships an exception for that position, so a fixture holding
     it would no longer show what a directorate with two Directors does to a coordinator nobody has placed */
  P("progc@org.test", "Events Coordinator", "programs", "Coordinator", "Staff"),
];
const cfg0 = L.orgConfigOf({});
const R = L.orgResolve(cfg0, ROSTER);
const by = Object.fromEntries(R.nodes.map((n) => [n.id, n]));
const node = (email) => R.nodes.find((n) => n.email === email);
const parentTitle = (email) => { const n = node(email); return n && n.parent && by[n.parent] ? by[n.parent].title : ""; };

/* ---------------------------------------------------------------- 1 · his defaults, row by row */
check("the Executive Director reports to nobody", node("ed@org.test").parent === "");
check("Associate Director of SPILL → Managing Director", parentTitle("adspill@org.test") === "Managing Director");
check("all other SPILL staff → Associate Director of SPILL", parentTitle("spillc@org.test") === "Associate Director of SPILL");
check("Lead Peer Facilitators → Director of Development", parentTitle("lpf@org.test") === "Director of Development");
check("all directors, the Managing Director included → Executive Director",
      ["md@org.test", "dev@org.test", "eng@org.test", "prog1@org.test", "prog2@org.test"].every((e) => parentTitle(e) === "Executive Director"),
      JSON.stringify(["md@org.test", "dev@org.test", "eng@org.test"].map(parentTitle)));
check("directors are never routed through the Managing Director", !R.nodes.some((n) => /^director/i.test(n.title) && by[n.parent] && /managing director/i.test(by[n.parent].title)));
check("Associate Directors (not SPILL) → their directorate's Director", parentTitle("engad@org.test") === "Director of Engagement");
check("Coordinators → their directorate's Director", parentTitle("engc@org.test") === "Director of Engagement");
check("volunteers assigned to a directorate → that directorate's Director", parentTitle("engv@org.test") === "Director of Engagement");
check("general volunteers → Managing Director", parentTitle("gv@org.test") === "Managing Director");
check("advisors sit apart, outside line management", R.advisors.some((a) => a.email === "adv@org.test") && !node("adv@org.test"));
/* never guessed */
check("two specific rules that disagree are flagged, not guessed (a Lead Peer Facilitator in SPILL)",
      node("lpfspill@org.test").flags.includes("rules-conflict") && node("lpfspill@org.test").parent === "", JSON.stringify(node("lpfspill@org.test")));
const RNH = L.orgResolve(L.orgConfigOf({ heads: { programs: "" } }), ROSTER);
const progcNH = RNH.nodes.find((n) => n.email === "progc@org.test");
check("a directorate with two Directors and no chosen head flags its coordinators until a maintainer chooses",
      progcNH.flags.includes("head-unclear") && progcNH.parent === "");
check("somebody no rule covers is flagged, not placed", node("odd@org.test").flags.includes("no-rule") && node("odd@org.test").parent === "");
check("only a maintainer's flags exist: nobody was given a guessed supervisor", R.nodes.every((n) => n.parent || n.flags.length || /executive director/i.test(n.title)));
/* choosing a directorate's Director resolves its flag */
const cfgH = L.orgConfigOf({ heads: { programs: "pos:director-of-workshops" } });
const RH = L.orgResolve(cfgH, ROSTER), progc = RH.nodes.find((n) => n.email === "progc@org.test");
check("choosing the directorate's Director places its coordinator", progc.parent && RH.nodes.find((n) => n.id === progc.parent).title === "Director of Workshops");

/* ---------------------------------------------------------------- 2 · vacancies, turnover, roster failure */
const noMD = ROSTER.filter((p) => p.email !== "md@org.test");
const RV = L.orgResolve(cfg0, noMD), vac = RV.nodes.find((n) => n.pos === "pos:managing-director");
check("a persistent position with nobody in it is Vacant, keeps its title and its own line",
      vac && vac.vacant === true && vac.title === "Managing Director" && RV.nodes.find((n) => n.id === vac.parent).title === "Executive Director");
check("…and its reports are not moved: the Associate Director of SPILL still reports to the vacancy",
      RV.nodes.find((n) => n.email === "adspill@org.test").parent === vac.id);
check("no account is invented for a vacancy", vac.email === "" && vac.name === "");
const turned = noMD.concat([P("md2@org.test", "Managing Director", "executive", "Director", "Staff")]);
const RT = L.orgResolve(cfg0, turned);
check("turnover: a new occupant takes the position and its lines, with nothing edited",
      RT.nodes.find((n) => n.email === "md2@org.test").parent && RT.nodes.find((n) => n.email === "adspill@org.test").parent === "a:md2@org.test" && !RT.nodes.some((n) => n.vacant && n.pos === "pos:managing-director"));
const cfgBefore = JSON.stringify(cfg0);
const RU = L.orgResolve(cfg0, null);
check("a roster that cannot be read is personnel data unavailable — nobody vacant", RU.personnel === "unavailable" && RU.nodes.length > 0 && RU.nodes.every((n) => !n.vacant && n.unknown));
check("…and the configuration is untouched by it", JSON.stringify(cfg0) === cfgBefore);

/* ---------------------------------------------------------------- 3 · overrides, dual lines, validation */
const cfgO = L.orgConfigOf({ overrides: { "pos:engagement-coordinator": { to: "pos:managing-director", dual: [{ to: "pos:director-of-engagement", type: "shared" }] } } });
const RO = L.orgResolve(cfgO, ROSTER), engc = RO.nodes.find((n) => n.email === "engc@org.test");
check("an explicit override beats the defaults", RO.nodes.find((n) => n.id === engc.parent).title === "Managing Director" && engc.rule === "override");
check("a dual line is typed and is not a second appointment", engc.dual.length === 1 && engc.dual[0].type === "shared" && RO.nodes.filter((n) => n.email === "engc@org.test").length === 1);
const cfgA = L.orgConfigOf({ overrides: { "pos:managing-director": { to: "pos:director-of-engagement", scope: "assignment", holder: "md@org.test" } } });
const RA = L.orgResolve(cfgA, turned);
check("an override given to one holder lapses when the holder changes, and says so", RA.nodes.find((n) => n.email === "md2@org.test").flags.includes("override-lapsed"));
const code = (cfg) => L.orgValidate(L.orgConfigOf(cfg), ROSTER).map((p) => p.code);
check("self-reporting is refused", code({ overrides: { "pos:engagement-coordinator": { to: "pos:engagement-coordinator" } } }).includes("self"));
check("a missing position is refused", code({ overrides: { "pos:engagement-coordinator": { to: "pos:nobody-holds-this" } } }).includes("missing"));
check("a cycle is refused", code({ overrides: { "pos:director-of-engagement": { to: "pos:engagement-coordinator" } } }).includes("cycle"));
check("dual reporting is allowed", JSON.stringify(code({ overrides: { "pos:engagement-coordinator": { to: "pos:director-of-engagement", dual: [{ to: "pos:managing-director", type: "secondary" }] } } }).sort()) === JSON.stringify(code({}).sort()));
check("a broken head is refused", code({ heads: { programs: "pos:not-a-position" } }).includes("missing"));

/* ---------------------------------------------------------------- AM7 · amendment 7's corrections and relationships */
{
  /* AM7-9 — a SPILL role is SPILL for somebody whose only place would be general; a director keeps their place */
  const X = [...ROSTER, { ...P("gvs@org.test", "General Volunteer", "", "Volunteer", ""), spill: true },
             { ...P("devs@org.test", "Director of Advancement (Wellness & Support)", "wellness", "Director", "Staff"), spill: true }];
  const RX = L.orgResolve(L.orgConfigOf({}), X), nx = (e) => RX.nodes.find((n) => n.email === e), byX = Object.fromEntries(RX.nodes.map((n) => [n.id, n]));
  check("AM7-9: a general volunteer holding a SPILL role is placed in SPILL, under the Associate Director of SPILL, because of that role",
        nx("gvs@org.test").kinds.includes("spill") && byX[nx("gvs@org.test").parent].title === "Associate Director of SPILL", JSON.stringify(nx("gvs@org.test")));
  check("…a general volunteer without one stays under the Managing Director", parentTitle("gv@org.test") === "Managing Director");
  check("…and a director holding a SPILL role keeps their own line", !nx("devs@org.test").kinds.includes("spill") && byX[nx("devs@org.test").parent].title === "Executive Director");
  /* AM7-11, AM7-12 — the shipped position exceptions: chart configuration, by position, naming nobody */
  const Y = [...ROSTER, P("pc1@org.test", "Program Coordinator", "programs", "Coordinator", "Volunteer"), P("pc2@org.test", "Program Coordinator", "programs", "Coordinator", "Volunteer"),
             P("psc@org.test", "Programs Coordinator", "programs", "Coordinator", "Staff")];
  const RY = L.orgResolve(L.orgConfigOf({}), Y), byY = Object.fromEntries(RY.nodes.map((n) => [n.id, n])), py = (e) => { const n = RY.nodes.find((x) => x.email === e); return n.parent ? byY[n.parent].title : ""; };
  check("AM7-11: both Program Coordinators are drawn under the Director of Workshops, by the position's exception", py("pc1@org.test") === "Director of Workshops" && py("pc2@org.test") === "Director of Workshops" &&
        RY.nodes.find((x) => x.email === "pc1@org.test").rule === "override");
  check("AM7-12: the Programs Coordinator is drawn under the Director of Craft Nights", py("psc@org.test") === "Director of Craft Nights");
  check("…and the shipped file names nobody: its exceptions are positions", !/@/.test(JSON.stringify(designDoc.overrides)) && Object.keys(designDoc.overrides).every((k) => k.startsWith("pos:")));
  /* AM7-13 — the team, and coordination */
  const Z = [...ROSTER, P("adv1@org.test", "Director of Advancement (Wellness & Support)", "wellness", "Director", "Staff"), P("edu@org.test", "Director of Education (Wellness & Support)", "wellness", "Director", "Staff"),
             { ...P("lpf2@org.test", "Lead Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"), groups: "Monday 6:00" },
             { ...P("pfa@org.test", "Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"), pf: true, groups: "Monday 6:00, Thursday 5:00" },
             { ...P("pfb@org.test", "Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"), pf: true, groups: "Friday 3:00" }];
  const RZ = L.orgResolve(L.orgConfigOf({}), Z);
  check("AM7-13: Wellness & Support's directors are a team around the Director of Advancement — collaboration, not reporting lines",
        RZ.team.length === 2 && RZ.team.every((t) => t.a === "a:adv1@org.test" && t.type === "collaboration") && RZ.nodes.find((n) => n.email === "edu@org.test").parent !== "a:adv1@org.test", JSON.stringify(RZ.team));
  check("…a lead and a facilitator assigned the same group time coordinate, by documented assignment", RZ.coord.some((c) => c.a === "a:lpf2@org.test" && c.b === "a:pfa@org.test" && c.how === "group"));
  check("…nothing is guessed from weaker clues: a facilitator with no shared time is on the review list, unlinked", !RZ.coord.some((c) => c.b === "a:pfb@org.test") && RZ.review.pf.includes("a:pfb@org.test"));
  const RU = L.orgResolve(L.orgConfigOf({}), [...ROSTER, { ...P("lpu@org.test", "Lead Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"), groups: "Unassigned" },
                                                         { ...P("pfu@org.test", "Peer Facilitator", "wellness", "Peer Facilitator", "Volunteer"), pf: true, groups: "Unassigned, Pending" }]);
  check("…and two people both \"Unassigned\" or \"Pending\" share no assignment: no link", !RU.coord.length && L.orgGroupsOf({ groups: "Unassigned, M 5:00, Pending" }).join() === "m 5:00");
  const pfaN = RZ.nodes.find((n) => n.email === "pfa@org.test");
  /* AM10-1 supersedes AM7-13's drawing (amendment 10, 5 Oct 2026): the same links, now drawn as reporting */
  check("AM10-1: a facilitator with a lead reports to that lead — the link kept as it was, only drawn as reporting", pfaN.parent === "a:lpf2@org.test" && pfaN.rule === "lead" &&
        JSON.stringify(pfaN.leads) === '["a:lpf2@org.test"]' && RZ.coord.some((c) => c.a === "a:lpf2@org.test" && c.b === "a:pfa@org.test"), JSON.stringify(pfaN));
  check("…and one whose data names no lead stays where the rules put them, never guessed", RZ.nodes.find((n) => n.email === "pfb@org.test").rule === "r-volunteer" && !RZ.nodes.find((n) => n.email === "pfb@org.test").leads);
  const RZ2 = L.orgResolve(L.orgConfigOf({ coord: { add: [{ lpf: "lpf2@org.test", pf: "pfb@org.test" }, { lpf: "lpf@org.test", pf: "pfb@org.test" }], off: [{ lpf: "lpf2@org.test", pf: "pfa@org.test" }] } }), Z);
  check("…a maintainer adds links by hand — one facilitator with several leads — and takes a documented one away",
        RZ2.coord.filter((c) => c.b === "a:pfb@org.test" && c.how === "manual").length === 2 && !RZ2.coord.some((c) => c.a === "a:lpf2@org.test" && c.b === "a:pfa@org.test") && !RZ2.review.pf.includes("a:pfb@org.test"));
  check("…and a stored link names roster addresses, so it lives only in the stored configuration — the shipped file has none", !designDoc.coord);
  /* AM10-3 — a facilitator with two leads: one person, under each */
  const pfbN = RZ2.nodes.find((n) => n.email === "pfb@org.test");
  check("AM10-3: a facilitator with two leads is one node naming both, reporting to the first of them",
        RZ2.nodes.filter((n) => n.email === "pfb@org.test").length === 1 && (pfbN.leads || []).length === 2 && pfbN.leads.includes("a:lpf@org.test") && pfbN.leads.includes("a:lpf2@org.test") && pfbN.parent === pfbN.leads[0],
        JSON.stringify(pfbN));
  check("…the chart has as many people as the roster gives it — nobody duplicated", RZ2.nodes.length === RZ.nodes.length);
  const RZ3 = L.orgResolve(L.orgConfigOf({ coord: { add: [{ lpf: "lpf2@org.test", pf: "pfb@org.test" }] }, overrides: { "pos:peer-facilitator": { to: "pos:director-of-development" } } }), Z);
  const RZ4 = L.orgResolve(L.orgConfigOf({}), [...Z, { ...P("dfac@org.test", "Director of Education (Wellness & Support)", "wellness", "Director", "Staff"), pf: true, groups: "Monday 6:00" }]);
  const dfac = RZ4.nodes.find((n) => n.email === "dfac@org.test");
  check("…a Director who also facilitates a group keeps their own line: the link to the lead stays coordination",
        !dfac.leads && dfac.rule !== "lead" && RZ4.coord.some((c) => c.b === "a:dfac@org.test"), JSON.stringify(dfac));
  check("…and an approved exception for the position still wins over the lead", RZ3.nodes.find((n) => n.email === "pfb@org.test").rule === "override" && !RZ3.nodes.find((n) => n.email === "pfb@org.test").leads);
  /* AM7-24 — person-specific exceptions */
  const ov = { overrides: { "pos:engagement-coordinator": { to: "pos:managing-director", scope: "assignment", holder: "engc@org.test" } } };
  const RA = L.orgResolve(L.orgConfigOf(ov), ROSTER);
  check("AM7-24: a person's exception beats the default for their position, and says it is an override", RA.nodes.find((n) => n.email === "engc@org.test").parent === "a:md@org.test" && RA.nodes.find((n) => n.email === "engc@org.test").rule === "override");
  const imported = ROSTER.map((p) => (p.email === "engv@org.test" ? { ...p, title: "Outreach Volunteer (V)", area: "engagement" } : p)).concat([P("new@org.test", "Engagement Coordinator", "engagement", "Coordinator", "Staff")]);
  const RI = L.orgResolve(L.orgConfigOf(ov), imported.filter((p) => p.email !== "new@org.test"));
  check("…it survives a roster import and a recalculation: the stored exception is applied again on every read", RI.nodes.find((n) => n.email === "engc@org.test").parent === "a:md@org.test");
  const succ = ROSTER.filter((p) => p.email !== "engc@org.test").concat([P("succ@org.test", "Engagement Coordinator", "engagement", "Coordinator", "Staff")]);
  const RS = L.orgResolve(L.orgConfigOf(ov), succ), sn = RS.nodes.find((n) => n.email === "succ@org.test");
  check("…an exception for one holder does not pass to their successor in the position: it lapses, is flagged, and the default applies",
        sn.flags.includes("override-lapsed") && sn.parent === "a:eng@org.test", JSON.stringify(sn));
  const baseCodes = L.orgValidate(L.orgConfigOf({}), ROSTER).map((p) => p.code).sort();
  check("an exception for a position nobody holds is dormant: it never refuses another save, even when its target is absent",
        baseCodes.every((c) => c === "missing") && JSON.stringify(L.orgValidate(L.orgConfigOf({ overrides: { "pos:nobody-holds-this": { to: "pos:not-here" } } }), ROSTER).map((p) => p.code).sort()) === JSON.stringify(baseCodes) &&
        L.orgValidate(L.orgConfigOf({ overrides: { "pos:engagement-coordinator": { to: "pos:not-here" } } }), ROSTER).filter((p) => p.code === "missing").length === baseCodes.length + 1);
  check("…self-reporting and a loop are refused", L.orgValidate(L.orgConfigOf({ overrides: { "pos:engagement-coordinator": { to: "pos:engagement-coordinator" } } }), ROSTER).some((p) => p.code === "self") &&
        L.orgValidate(L.orgConfigOf({ overrides: { "pos:director-of-engagement": { to: "pos:engagement-coordinator" } } }), ROSTER).some((p) => p.code === "cycle"));
}

/* ---------------------------------------------------------------- 4 · the shipped structure, and the Mock's twins */
check("netlify/lib/builtin-org.mjs is repo/modules/org-design.json as committed",
      fs.readFileSync(path.join(ROOT, "netlify/lib/builtin-org.mjs"), "utf8") === D.renderOrg(D.deriveOrg()));
check("the design map is his slide: four directorates in his order, the Technical dual line, rev. 5 October 2026",
      JSON.stringify(designDoc.design.directorates.map((d) => d.id)) === '["wellness","programs","business","engagement"]' &&
      designDoc.design.dual[0].from === "u-technical" && designDoc.design.rev === "2026-10-05");
check("no unit implies a clinical or emergency service", !JSON.stringify(designDoc.design).includes("Crisis Intervention"));
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const TW = ["orgConfigOfM", "orgSlugM", "orgTitleOfM", "orgKindsOfM", "orgResolveM", "orgValidateM", "orgCloneM", "orgIsPfM", "orgGroupsOfM", "orgMovesM",
            "orgDTextM", "orgDIdM", "orgDesignCleanM", "orgDesignCheckM"];
function grab(name) { const a = appSrc.indexOf(`    function ${name}(`); if (a === -1) return null; const b = appSrc.indexOf("\n    }\n", a); return b === -1 ? null : appSrc.slice(a, b + 6); }
const kindsSrc = (/    var ORG_KINDS_M = [^\n]*\n/.exec(appSrc) || [""])[0];
const twinSrc = TW.map(grab);
check("the Mock's org twins were found in app.js", twinSrc.every(Boolean) && !!kindsSrc, TW.filter((n, i) => !twinSrc[i]).join(" "));
const loadTwins = (text) => new Function("ORG_DEFAULTS_M", kindsSrc + text + "\nreturn {" + TW.join(",") + "};")(JSON.parse(JSON.stringify(L.ORG_DEFAULTS)));
const M = loadTwins(twinSrc.join("\n"));
const raws = [{}, cfgO, cfgA, cfgH, { rules: [{ id: "x", when: "nonsense", to: "a" }], heads: { programs: 7 }, external: [{ name: "  UHS Fictional  ", photo: "http://no", kind: "uhs" }] },
              { positions: { "pos:bad id": { title: "x" }, "pos:ok": { title: " A Post ", area: "business" }, "pos:managing-director": null } }];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let diffs = [];
for (const r of raws) {
  if (!same(L.orgConfigOf(r), M.orgConfigOfM(r))) diffs.push("config " + JSON.stringify(r).slice(0, 60));
  for (const ppl of [ROSTER, noMD, turned, null]) {
    if (!same(L.orgResolve(L.orgConfigOf(r), ppl), M.orgResolveM(M.orgConfigOfM(r), ppl))) diffs.push("resolve " + JSON.stringify(r).slice(0, 40));
    if (!same(L.orgValidate(L.orgConfigOf(r), ppl), M.orgValidateM(M.orgConfigOfM(r), ppl))) diffs.push("validate " + JSON.stringify(r).slice(0, 40));
    /* AM7-23 — what a save would change, from the defaults to this configuration */
    if (!same(L.orgMoves(L.orgResolve(cfg0, ppl), L.orgResolve(L.orgConfigOf(r), ppl)), M.orgMovesM(M.orgResolveM(M.orgConfigOfM({}), ppl), M.orgResolveM(M.orgConfigOfM(r), ppl)))) diffs.push("moves " + JSON.stringify(r).slice(0, 40));
  }
}
for (const p of ROSTER) if (!same(L.orgKindsOf(p), M.orgKindsOfM(p))) diffs.push("kinds " + p.title);
check("the server and the Mock agree on every configuration, roster and rule case", !diffs.length, diffs.slice(0, 4).join(" | "));
/* ORG-SPILL-AD — his message of 9 Oct 2026: the SPILL head titled as the roster and the SPILL roles spell it holds the kept
   position, not a second box under its vacancy */
{
  const Z = ROSTER.map((p) => p.email === "adspill@org.test" ? { ...p, title: "Associate Director of Badger SPILL" } : p);
  const RZ = L.orgResolve(L.orgConfigOf({}), Z), byZ = Object.fromEntries(RZ.nodes.map((n) => [n.id, n])), nz = (e) => RZ.nodes.find((n) => n.email === e);
  const head = nz("adspill@org.test");
  check("ORG-SPILL-AD: an \"Associate Director of Badger SPILL\" holds the kept Associate Director of SPILL position, under the Managing Director",
        head.pos === "pos:associate-director-of-spill" && head.kinds[0] === "adSpill" && !!byZ[head.parent] && byZ[head.parent].title === "Managing Director", JSON.stringify(head));
  check("…no vacancy is drawn for it, the rest of SPILL reports to them, and their card keeps the roster's words",
        !RZ.nodes.some((n) => n.pos === "pos:associate-director-of-spill" && n.vacant) && nz("spillc@org.test").parent === head.id &&
        head.title === "Associate Director of Badger SPILL", JSON.stringify(RZ.nodes.filter((n) => /spill/.test(n.pos)).map((n) => [n.id, n.pos, n.parent, n.vacant])));
  check("…and the Mock draws it the same", same(RZ, M.orgResolveM(M.orgConfigOfM({}), Z)) &&
        same(L.orgKindsOf(Z.find((p) => p.email === "adspill@org.test")), M.orgKindsOfM(Z.find((p) => p.email === "adspill@org.test"))) &&
        L.orgSlug("Associate Director of Badger  SPILL") === M.orgSlugM("Associate Director of Badger  SPILL"));
}
/* AM7-23 — the review's list: an exception moves one line and names it; a kept position appears as a box; nothing else moves */
{
  const mv = L.orgMoves(R, L.orgResolve(L.orgConfigOf({ overrides: { "pos:engagement-coordinator": { to: "pos:managing-director" } }, positions: { "pos:outreach-coordinator": { title: "Outreach Coordinator", area: "engagement" } } }), ROSTER));
  check("the setup wizard's review names each line that moves and each box that appears, and nothing else",
        mv.length === 2 && mv.some((m) => m.kind === "moved" && m.title === "Engagement Coordinator" && m.from === "Director of Engagement" && m.to === "Managing Director") &&
        mv.some((m) => m.kind === "added" && m.title === "Outreach Coordinator" && m.to === "Director of Engagement"), JSON.stringify(mv));
  const two = L.orgMoves(L.orgResolve(L.orgConfigOf({ heads: { engagement: "" } }), ROSTER), L.orgResolve(L.orgConfigOf({ heads: { engagement: "" }, positions: { "pos:director-of-fun": { title: "Director of Fun", area: "engagement" } } }), ROSTER));
  check("…and a second Director kept in a directorate shows who would then wait for a decision",
        two.some((m) => m.kind === "added" && m.title === "Director of Fun") && two.some((m) => m.kind === "waits" && m.title === "Engagement Coordinator"), JSON.stringify(two).slice(0, 200));
  check("…and a configuration that changes nothing lists nothing", L.orgMoves(R, L.orgResolve(L.orgConfigOf({}), ROSTER)).length === 0);
}
/* ---------------------------------------------------------------- 4b · AM11-10, the design as boxes that can be edited */
{
  const D0 = JSON.parse(JSON.stringify(L.ORG_DEFAULTS.design));
  const dsg = (f) => { const d = JSON.parse(JSON.stringify(D0)); f(d); return d; };
  const dirOf = (d, id) => d.directorates.find((x) => x.id === id);
  const ops = {
    add: dsg((d) => { dirOf(d, "engagement").units.push({ id: "u-research", name: "Research", functions: ["Surveys"] }); }),
    delete: dsg((d) => { dirOf(d, "wellness").units = dirOf(d, "wellness").units.filter((u) => u.id !== "u-advancement"); }),
    rename: dsg((d) => { dirOf(d, "wellness").units[0].name = "Peer Support Circles"; }),
    move: dsg((d) => { const u = dirOf(d, "wellness").units.shift(); dirOf(d, "engagement").units.push(u); }),
    reorder: dsg((d) => { dirOf(d, "wellness").units.reverse(); }),
    group: dsg((d) => { const w = dirOf(d, "wellness"); const two = w.units.splice(0, 2); w.units.unshift({ id: "u-care", name: "Care", functions: [], units: two }); }),
    connect: dsg((d) => { d.dual.push({ from: "u-psg", to: "business", label: "Peer Support Groups reports to Business for budgets." }); }),
  };
  const designOk = {
    add: (c) => dirOf(c.design, "engagement").units.some((u) => u.id === "u-research" && u.functions[0] === "Surveys"),
    delete: (c) => !dirOf(c.design, "wellness").units.some((u) => u.id === "u-advancement"),
    rename: (c) => dirOf(c.design, "wellness").units[0].name === "Peer Support Circles",
    move: (c) => !dirOf(c.design, "wellness").units.some((u) => u.id === "u-psg") && dirOf(c.design, "engagement").units.some((u) => u.id === "u-psg"),
    reorder: (c) => dirOf(c.design, "wellness").units.map((u) => u.id).join() === D0.directorates.find((x) => x.id === "wellness").units.map((u) => u.id).reverse().join(),
    group: (c) => { const g = dirOf(c.design, "wellness").units[0]; return g.id === "u-care" && (g.units || []).map((u) => u.id).join() === "u-psg,u-development"; },
    connect: (c) => c.design.dual.some((x) => x.from === "u-psg" && x.to === "business"),
  };
  for (const [k, d] of Object.entries(ops)) {
    const c = L.orgConfigOf({ design: d });
    check(`AM11-10 ${k}: the stored design carries it, and it passes the design's own checks`, designOk[k](c) && L.orgDesignCheck(d).length === 0, JSON.stringify(L.orgDesignCheck(d)));
  }
  const refusals = {
    cycle: dsg((d) => { d.dual.push({ from: "wellness", to: "u-psg", label: "loop" }); }),
    self: dsg((d) => { d.dual.push({ from: "u-psg", to: "u-psg", label: "x" }); }),
    missing: dsg((d) => { d.dual.push({ from: "u-psg", to: "u-nowhere", label: "x" }); }),
    dup: dsg((d) => { dirOf(d, "engagement").units.push({ id: "u-psg", name: "Second", functions: [] }); }),
    noname: dsg((d) => { dirOf(d, "wellness").units[0].name = "  "; }),
    deep: dsg((d) => { dirOf(d, "wellness").units[0].units = [{ id: "u-a", name: "A", units: [{ id: "u-b", name: "B", units: [{ id: "u-c", name: "C" }] }] }]; }),
  };
  for (const [k, d] of Object.entries(refusals)) check(`AM11-10 the design check names a ${k}`, L.orgDesignCheck(d).some((p) => p.code === k), JSON.stringify(L.orgDesignCheck(d)));
  check("AM11-10 a loop through the Executive Director is a loop too (every directorate hangs from it)",
        L.orgDesignCheck(dsg((d) => { d.dual.push({ from: "d-exec", to: "u-psg", label: "x" }); })).some((p) => p.code === "cycle"));
  check("AM11-10 the shipped design cleans to itself, byte for byte", JSON.stringify(L.orgConfigOf({ design: D0 }).design) === JSON.stringify(L.orgConfigOf({}).design));
  let dd = [];
  for (const d of [...Object.values(ops), ...Object.values(refusals), { top: { exec: { id: "d-exec", name: "ED" } }, directorates: [{ id: "x", name: "X", style: "biz", units: [{ id: "u-1", name: "One", units: [{ id: "u-2", name: "Two" }] }] }], dual: [{ from: "u-2", to: "x", label: "y" }] }]) {
    if (!same(L.orgConfigOf({ design: d }), M.orgConfigOfM({ design: d }))) dd.push("config " + JSON.stringify(d).slice(0, 50));
    if (!same(L.orgDesignCheck(d), M.orgDesignCheckM(d))) dd.push("check " + JSON.stringify(d).slice(0, 50));
  }
  check("AM11-10 the server and the Mock clean and check every design the same way", !dd.length, dd.slice(0, 3).join(" | "));
  /* ORGD-SPILL-STYLE, 11 Oct 2026 — SPILL's blue is a colour a directorate can be given, and the Colour list offers exactly
     the colours both halves keep: the list's ids, the server's STYLES and the Mock's are one set in one order */
  const sp = { top: { exec: { id: "d-exec", name: "ED" } }, directorates: [{ id: "d-badger-spill", name: "Badger SPILL", style: "spill", units: [] }], dual: [] };
  const spS = L.orgConfigOf({ design: sp }).design.directorates[0] || {}, spM = M.orgConfigOfM({ design: sp }).design.directorates[0] || {};
  check("ORGD-SPILL-STYLE a directorate given SPILL blue keeps it, on the server and in the Mock",
        spS.style === "spill" && spM.style === "spill" && same(L.orgConfigOf({ design: sp }), M.orgConfigOfM({ design: sp })), JSON.stringify([spS, spM]));
  const stylesIn = (src) => ((/STYLES = \[([^\]]*)\]/.exec(src || "") || [])[1] || "").split(",").map((s) => s.trim().replace(/"/g, "")).filter(Boolean);
  const pickSrc = (/\n  function orgdStyles\(\) \{\n[\s\S]*?\n  \}\n/.exec(appSrc) || [""])[0];
  const pickIds = [...pickSrc.matchAll(/\["([a-z]+)", edt\("app:orgd:c-\1"/g)].map((m) => m[1]);
  const srvStyles = stylesIn(fs.readFileSync(path.join(ROOT, "netlify/lib/org.mjs"), "utf8")), mockStyles = stylesIn(twinSrc[TW.indexOf("orgDesignCleanM")]);
  check("ORGD-SPILL-STYLE the Colour list offers exactly the colours the server and the Mock keep, in their order",
        srvStyles.includes("spill") && srvStyles.join() === mockStyles.join() && srvStyles.join() === pickIds.join(),
        `server ${srvStyles.join()} · Mock ${mockStyles.join()} · list ${pickIds.join()}`);
}
const broken = twinSrc.join("\n").replace('if (r.to === "head") {', 'if (r.to === "head" && false) {');
check("a deliberately broken Mock copy is caught", (() => { const B = loadTwins(broken); return !same(L.orgResolve(cfg0, ROSTER), B.orgResolveM(B.orgConfigOfM({}), ROSTER)); })());

/* ---------------------------------------------------------------- 5 · the real function */
if (!NO_HTTP) {
  let jar = "";
  const api = async (action, payload = {}) => {
    const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify({ action, ...payload }) });
    const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || ""); if (m) jar = `bsi_sess=${m[1]}`;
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
  const SUPER = "org-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-org-1";
  await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Org Super", tier: "super", replace: true });
  check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
  const PEOPLE = [["org-ed@wisc.edu", "Ed Fictional", "Executive Director", "Director", "Staff", "executive"],
                  ["org-eng@wisc.edu", "Eng Fictional", "Director of Engagement", "Director", "Staff", "engagement"],
                  ["org-engc@wisc.edu", "Coord Fictional", "Engagement Coordinator", "Coordinator", "Staff", "engagement"],
                  ["org-mem@wisc.edu", "Mem Fictional", "Outreach Volunteer (V)", "Volunteer", "Volunteer", "engagement"]];
  const csv = "Email,Name,Permission,Starting password,Internal title,Role level,Member type\n" + PEOPLE.map(([e, n, t, l, m]) => `${e},${n},member,${PW},${t},${l},${m}`).join("\n") + "\n";
  check("four fictional members arrive by roster upload", (await api("adminImportPeople", { csv, apply: true })).ok === true);
  for (const [e, , , , , a] of PEOPLE) await api("adminSetPersonArea", { username: e, area: a });
  let ch = await api("orgChart");
  const cn = (email) => (ch.nodes || []).find((n) => n.email === email);
  const ct = (email) => { const n = cn(email); const p = n && (ch.nodes || []).find((x) => x.id === n.parent); return p ? p.title : ""; };
  check("the chart is read from the roster: the coordinator reports to the Director of Engagement", ct("org-engc@wisc.edu") === "Director of Engagement" && ct("org-eng@wisc.edu") === "Executive Director", JSON.stringify(cn("org-engc@wisc.edu")));
  check("with nobody holding it, the Managing Director is Vacant", (ch.nodes || []).some((n) => n.pos === "pos:managing-director" && n.vacant));
  check("a super admin gets the flags and the version", Array.isArray(ch.flags) && typeof ch.v === "number");
  await signIn("org-mem@wisc.edu", PW);
  const chM = await api("orgChart");
  check("a member gets the chart and no flags, version or maintainers' marks", chM.ok && !chM.flags && chM.v === undefined && !(chM.nodes || []).some((n) => n.flags) && chM.design && chM.design.confirmed === undefined);
  check("a member cannot save the structure", (await api("adminOrgSave", { base: 0, config: { heads: { programs: "" } } })).ok !== true);
  await signIn(SUPER, SPW);
  const v0 = ch.v;
  const e0 = (await api("adminEdits", { limit: 1 })).total;
  check("self-reporting refused by name", (await api("adminOrgSave", { base: v0, config: { overrides: { "pos:engagement-coordinator": { to: "pos:engagement-coordinator" } } } })).error === "Unable to Save. Engagement Coordinator would report to itself.");
  check("a missing position refused by name", (await api("adminOrgSave", { base: v0, config: { overrides: { "pos:engagement-coordinator": { to: "pos:nobody" } } } })).error === "Unable to Save. Engagement Coordinator would report to a position that does not exist: pos:nobody.");
  check("a cycle refused by name", /would be part of a reporting loop/.test((await api("adminOrgSave", { base: v0, config: { overrides: { "pos:director-of-engagement": { to: "pos:engagement-coordinator" } } } })).error || ""));
  const okDual = await api("adminOrgSave", { base: v0, config: { overrides: { "pos:engagement-coordinator": { to: "pos:director-of-engagement", dual: [{ to: "pos:executive-director", type: "secondary" }] } } } });
  check("dual reporting accepted, and the version moves", okDual.ok === true && okDual.v === v0 + 1, JSON.stringify(okDual));
  check("a stale save is refused, not written over", (await api("adminOrgSave", { base: v0, config: { heads: { programs: "" } } })).error === "Unable to Save. Somebody else changed the org chart since you opened it. Reload it and make your change again.");
  ch = await api("orgChart");
  check("the dual line reaches the chart", (cn("org-engc@wisc.edu").dual || []).some((d) => d.type === "secondary"));
  const ed = await api("adminEdits", { limit: 3 });
  check("each save is in Change History, in words", ed.total === e0 + 1 && (ed.edits || []).some((x) => x.action === "adminOrgSave" && /Org chart: overrides/.test(JSON.stringify(x))), JSON.stringify((ed.edits || [])[0]).slice(0, 200));
  /* AM7-23 — the setup wizard's review asks first: the same checks, what would change, nothing written */
  const pv = await api("adminOrgSave", { base: v0 + 1, preview: true, config: { overrides: { "pos:engagement-coordinator": { to: "pos:executive-director" } } } });
  const after = await api("orgChart"), edP = await api("adminEdits", { limit: 1 });
  check("a preview says what would move and writes nothing: same version, same line, no Change History row",
        pv.ok === true && pv.preview === true && (pv.moves || []).some((m) => m.title === "Engagement Coordinator" && m.to === "Executive Director") &&
        after.v === v0 + 1 && edP.total === e0 + 1, JSON.stringify(pv).slice(0, 240));
  check("…and a preview of a refused change is refused with the same sentence",
        (await api("adminOrgSave", { base: v0 + 1, preview: true, config: { overrides: { "pos:engagement-coordinator": { to: "pos:engagement-coordinator" } } } })).error === "Unable to Save. Engagement Coordinator would report to itself.");
  const back = await api("adminOrgSave", { base: v0 + 1, config: { overrides: { "pos:engagement-coordinator": null } } });
  ch = await api("orgChart");
  check("an override cleared returns the position to the defaults", back.ok === true && !(cn("org-engc@wisc.edu").dual || []).length && ct("org-engc@wisc.edu") === "Director of Engagement");
  /* a save may not make things worse, and may not be frozen by what was already there: an exception whose target has
     left the roster is a decision, not a lock on the pane */
  const vB = (await api("orgChart")).v;
  const broke = await api("adminOrgSave", { base: vB, config: { overrides: { "pos:engagement-coordinator": { to: "pos:gone-from-the-roster" } } } });
  check("an exception to a position not on the roster is refused when it is made", broke.ok === false && /does not exist/.test(broke.error || ""), JSON.stringify(broke));
  const later = await api("adminOrgSave", { base: vB, config: { heads: { engagement: "" } } });
  check("…and a save that brings no new problem goes through, whatever the chart already needs decided", later.ok === true, JSON.stringify(later));
  /* AM11-10 — each of the seven operations through the real function, read back; a loop refused by name; a removal that
     changes no person and no permission; each save one Change History row */
  {
    const roster0 = await api("adminRoster", {});
    const ppl0 = (roster0.roster || []).map((r) => r.email + ":" + (r.tier || r.permission || "")).sort().join();
    let cur = await api("orgChart"), D = JSON.parse(JSON.stringify(cur.design));
    const dir = (d, id) => d.directorates.find((x) => x.id === id);
    const save = async (f, label) => {
      const d = JSON.parse(JSON.stringify(D)); f(d);
      const e0 = (await api("adminEdits", { limit: 1 })).total;
      const r = await api("adminOrgSave", { base: cur.v, config: { design: d } });
      cur = await api("orgChart"); D = JSON.parse(JSON.stringify(cur.design));
      const e1 = (await api("adminEdits", { limit: 1 })).total;
      return { r, logged: e1 === e0 + 1 };
    };
    const steps = [
      ["add", (d) => dir(d, "engagement").units.push({ id: "u-research", name: "Research", functions: ["Surveys"] }), () => dir(D, "engagement").units.some((u) => u.id === "u-research")],
      ["rename", (d) => { dir(d, "engagement").units.find((u) => u.id === "u-research").name = "Research and Evaluation"; }, () => dir(D, "engagement").units.some((u) => u.name === "Research and Evaluation")],
      ["move", (d) => { const e = dir(d, "engagement"); const u = e.units.find((x) => x.id === "u-research"); e.units = e.units.filter((x) => x !== u); dir(d, "business").units.push(u); }, () => dir(D, "business").units.some((u) => u.id === "u-research")],
      ["reorder", (d) => { const b = dir(d, "business"); b.units.unshift(b.units.pop()); }, () => dir(D, "business").units[0].id === "u-research"],
      ["group", (d) => { const b = dir(d, "business"); const two = b.units.splice(0, 2); b.units.unshift({ id: "u-insight", name: "Insight", functions: [], units: two }); }, () => (dir(D, "business").units[0].units || []).length === 2],
      ["connect", (d) => d.dual.push({ from: "u-insight", to: "engagement", label: "Insight works with Engagement on surveys." }), () => D.dual.some((x) => x.from === "u-insight" && x.to === "engagement")],
      ["delete", (d) => { const b = dir(d, "business"); const g = b.units.shift(); b.units = (g.units || []).concat(b.units); d.dual = d.dual.filter((x) => x.from !== g.id && x.to !== g.id); }, () => !dir(D, "business").units.some((u) => u.id === "u-insight") && dir(D, "business").units.some((u) => u.id === "u-research")],
    ];
    for (const [k, f, seen] of steps) {
      const { r, logged } = await save(f);
      check(`AM11-10 ${k} saved through the real function, read back, and in Change History`, r.ok === true && seen() && logged, JSON.stringify(r).slice(0, 200));
    }
    const loop = JSON.parse(JSON.stringify(D)); loop.dual.push({ from: "business", to: "u-research", label: "x" });
    const lr = await api("adminOrgSave", { base: cur.v, config: { design: loop } });
    check("AM11-10 a reporting loop in the design is refused by name", lr.ok === false && lr.error === "Unable to Save. Business Development would be part of a reporting loop.", JSON.stringify(lr));
    const roster1 = await api("adminRoster", {});
    const ppl1 = (roster1.roster || []).map((r) => r.email + ":" + (r.tier || r.permission || "")).sort().join();
    check("AM11-10 after a box was removed, the same people with the same permissions", ppl0 === ppl1 && (roster0.roster || []).length === (roster1.roster || []).length && (roster0.roster || []).length > 0);
    await api("adminOrgSave", { base: cur.v, config: { design: JSON.parse(JSON.stringify(L.ORG_DEFAULTS.design)) } });
  }
  /* AUDIT-9 · a saved Directorate presents when the area is empty, and changes nothing else; an advisor is findable.
     AUDIT-8 · after a save that changes Member type, a fresh People read and Admin agree. */
  {
    const COORD = "org-spillc@wisc.edu", ADV = "org-adv@wisc.edu";
    const csv9 = "Email,Name,Permission,Starting password,Internal title,Role level,Member type\n" +
      `${COORD},Spill Fictional,member,${PW},SPILL Coordinator,Coordinator,Staff\n${ADV},Adv Fictional,member,${PW},Advisor,Advisor,Advisor\n`;
    check("AUDIT-9: a fictional SPILL coordinator and advisor arrive by roster upload", (await api("adminImportPeople", { csv: csv9, apply: true })).ok === true);
    const before = (await api("orgChart")).nodes.find((n) => n.email === COORD) || {};
    check("AUDIT-9: with no area and no Directorate, they are under no directorate", before.area === "", JSON.stringify(before));
    const saved = await api("adminSavePerson", { username: COORD, fields: { directorate: "Badger SPILL" } });
    const chart9 = await api("orgChart"), after = chart9.nodes.find((n) => n.email === COORD) || {};
    check("AUDIT-9: with Directorate Badger SPILL and no area, the chart draws them under Badger SPILL", saved.ok === true && after.area === "spill", JSON.stringify([saved.ok, after]));
    const stored = await api("adminPerson", { username: COORD });
    check("AUDIT-9: …their stored area is unchanged", ((stored.person || {}).profile || {}).area === undefined || stored.person.profile.area === "", JSON.stringify(((stored.person || {}).profile || {}).area));
    check("AUDIT-9: …and their reporting line is what it was", after.parent === before.parent, JSON.stringify([before.parent, after.parent]));
    await api("adminSavePerson", { username: COORD, fields: { directorate: "Somewhere Else" } });
    check("AUDIT-9: a Directorate naming none of the six implies no directorate", ((await api("orgChart")).nodes.find((n) => n.email === COORD) || {}).area === "");
    await api("adminSavePerson", { username: COORD, fields: { directorate: "Badger SPILL" } });
    check("AUDIT-9: an advisor is on the chart's Advisors list with the address Find Me reads", (chart9.advisors || []).some((a) => a.email === ADV), JSON.stringify(chart9.advisors));

    const inPeople = async () => ((await api("directory")).people || []).find((p) => p.email === COORD) || {};
    const typeSaved = await api("adminSavePerson", { username: COORD, fields: { memberType: "Volunteer" } });
    const dirRow = await inPeople(), admRow = await api("adminPerson", { username: COORD });
    check("AUDIT-8: after a save that changes Member type, a fresh People read and Admin both hold the new type",
      typeSaved.ok === true && dirRow.memberType === "Volunteer" && admRow.person.profile.memberType === "Volunteer", JSON.stringify([typeSaved.ok, dirRow.memberType, admRow.person.profile.memberType]));
    await api("adminSavePerson", { username: COORD, fields: { memberType: "Staff" } });
    check("AUDIT-8: …and back again", (await inPeople()).memberType === "Staff");
  }
  jar = "";
  check("signed out, the chart does not answer", (await api("orgChart")).ok !== true);
}
/* SESSION3-AFTER line 4 · the chart's search reads every entry the chart shows — the line-management nodes, the
   advisors beside the tree and the external partners — cut from app.js and run over a fictional chart. */
{
  const src = fs.readFileSync(path.resolve(HERE, "../repo/assets/js/app.js"), "utf8");
  const i = src.indexOf("  function orgSearchHits(R, t) {"), j = i < 0 ? -1 : src.indexOf("\n  function orgReveal(id)", i);
  const code = i < 0 || j < 0 ? "" : src.slice(i, j);
  check("SESSION3-AFTER 4: the chart search pool was found in app.js", !!code);
  if (code) {
    const orgSearchHits = new Function("orgAreaName", `${code}\nreturn orgSearchHits;`)((a) => (a ? String(a) : "No directorate"));
    const R = { nodes: [{ id: "a:dir@example.org", email: "dir@example.org", name: "Dee Director", title: "Director of Programs", area: "programs" }],
      advisors: [{ id: "a:adv@example.org", email: "adv@example.org", name: "Ada Advisor", title: "Advisor", area: "" }],
      external: [{ id: "x-0", kind: "uhs", name: "Uma Partner", title: "Clinical Partner", affiliation: "University Health Services" },
                 { id: "x-1", kind: "advisor", name: "Eli External", title: "Advisor", affiliation: "Alumni" }] };
    const kinds = (t) => orgSearchHits(R, t).map((x) => x.kind + ":" + (x.email || x.id)).join(",");
    check("SESSION3-AFTER 4: an advisor's name finds the advisor, not Nobody matches", kinds("ada advisor") === "advisor:adv@example.org", kinds("ada advisor"));
    check("SESSION3-AFTER 4: a partner's name finds the external entry", kinds("uma partner") === "side:x-0", kinds("uma partner"));
    check("SESSION3-AFTER 4: an external advisor is found too", kinds("eli external") === "side:x-1", kinds("eli external"));
    check("SESSION3-AFTER 4: a line-management name still finds its node", kinds("dee director") === "node:dir@example.org", kinds("dee director"));
    check("SESSION3-AFTER 4: a name nobody has still finds nothing", orgSearchHits(R, "zzz nobody").length === 0);
  }
}
/* AUDIT-8 · one rule says Staff, Volunteer or Advisor on People. The expectations are written here by hand from the item's
   table and the directory's own group boundaries; the code under test is cut from app.js and run. */
{
  const src = fs.readFileSync(path.resolve(HERE, "../repo/assets/js/app.js"), "utf8");
  const cut = (from, to) => { const i = src.indexOf(from), j = i < 0 ? -1 : src.indexOf(to, i); return i < 0 || j < 0 ? "" : src.slice(i, j); };
  const parts = [cut("  var TITLE_RANK = [0];", "  /* Is the module behind a requirement"), cut("  var LEVEL_WORDS = [", "  function bucketFor(text)"), cut("  function levelIdOf(p) {", "  /* THE ID ABOVE, AS THE WORD")];
  const ok = parts.every(Boolean);
  check("AUDIT-8: the rank table, the classifier and the account helper were found in app.js", ok, JSON.stringify(parts.map((x) => x.length)));
  if (ok) {
    const { titleRank, rankTone, levelIdOf } = new Function(`${parts.join("\n")}\nreturn { titleRank, rankTone, levelIdOf };`)();
    const groupOf = (p) => { const r = titleRank(p); return r <= 30 ? "Executive & Directors" : r <= 60 ? "Staff" : r <= 80 ? "Volunteers" : "Advisors"; };
    const WORD = { exec: "Executive", dir: "Director", assoc: "Associate Director", coord: "Coordinator", lead: "Lead Facilitator", vol: "Volunteer", advisor: "Advisor", peer: "Peer Facilitator", staff: "Staff", member: "Member" };
    const row = (memberType, internalTitle, roleLevel) => ({ memberType, internalTitle, title: internalTitle, roleLevel });
    const says = (p) => `${JSON.stringify(p)} → ${groupOf(p)} / ${WORD[rankTone(p)] || rankTone(p)} (level ${levelIdOf(p)})`;
    const table = [
      [row("Staff", "Peer Facilitator", "Peer Facilitator"), "Peer Facilitator"],
      [row("Staff", "Wellness & Support Coordinator", "Peer Facilitator"), "Coordinator"],
      [row("Staff", "Peer Facilitator", "Coordinator"), "Coordinator"],
      [row("Staff", "Wellness & Support Coordinator", "Coordinator"), "Coordinator"],
    ];
    for (const [p, word] of table) {
      check(`AUDIT-8: the table: ${p.internalTitle} / ${p.roleLevel} shows in Staff, labelled ${word}, never Volunteer`,
        groupOf(p) === "Staff" && WORD[rankTone(p)] === word && levelIdOf(p) === "Staff", says(p));
    }
    check("AUDIT-8: Staff directors keep Executive & Directors",
      ["Director of Programs", "Executive Director", "Managing Director"].every((t) => groupOf(row("Staff", t, "Director")) === "Executive & Directors"), says(row("Staff", "Director of Programs", "Director")));
    const ad = row("Staff", "Associate Director of Programs", "Associate Director");
    check("AUDIT-8: an associate director keeps their group and label as before: Staff group, Associate Director, Director level for the account helper",
      groupOf(ad) === "Staff" && rankTone(ad) === "assoc" && levelIdOf(ad) === "Director", says(ad));
    check("AUDIT-8: a Volunteer with a Coordinator title stays a Volunteer", groupOf(row("Volunteer", "SPILL Coordinator", "Coordinator")) === "Volunteers" && rankTone(row("Volunteer", "SPILL Coordinator", "Coordinator")) === "vol", says(row("Volunteer", "SPILL Coordinator", "Coordinator")));
    check("AUDIT-8: an Advisor stays an Advisor, whatever the title", groupOf(row("Advisor", "Programs Coordinator", "Coordinator")) === "Advisors" && rankTone(row("Advisor", "Programs Coordinator", "Coordinator")) === "advisor", says(row("Advisor", "Programs Coordinator", "Coordinator")));
    check("AUDIT-8: Adviser is the same spelling: as Member type, as a title and as a role level",
      [row("Adviser", "Fictional Friend", ""), row("", "Adviser", ""), row("", "", "Adviser"), row("Advisor", "Adviser", "Adviser")].every((p) => groupOf(p) === "Advisors" && rankTone(p) === "advisor"), says(row("", "Adviser", "")));
    const blanks = [row("Staff", "", ""), row("Staff", "Special Projects", ""), row("Staff", "Special Projects", "Something Unknown"), row("", "", ""), row("", "Special Projects", ""), row("Volunteer", "", ""), row("Advisor", "", "")];
    check("AUDIT-8: a blank or unknown role claims no rank: no Lead Facilitator on any of them", blanks.every((p) => rankTone(p) !== "lead"), blanks.map(says).join(" | "));
    check("AUDIT-8: …and its label says only what the Member type says", rankTone(blanks[0]) === "staff" && rankTone(blanks[2]) === "staff" && rankTone(blanks[3]) === "member" && rankTone(blanks[5]) === "vol" && rankTone(blanks[6]) === "advisor", blanks.map(says).join(" | "));
    check("AUDIT-8: …and a Staff record with no role stays in Staff", groupOf(blanks[0]) === "Staff" && groupOf(blanks[1]) === "Staff");
    check("AUDIT-8: a real Lead Peer Facilitator is still labelled one", rankTone(row("Staff", "Lead Peer Facilitator", "Peer Facilitator")) === "lead");
    check("AUDIT-8: a Staff phrase from above the group never leaves Staff: Volunteer, Student Supporter and Advisor as a title or level",
      [row("Staff", "SPILL Student Supporter", ""), row("Staff", "Volunteer", "Volunteer"), row("Staff", "Fictional Advisor", ""), row("Staff", "Campus Partner", "")].every((p) => groupOf(p) === "Staff" && rankTone(p) === "staff"), says(row("Staff", "Volunteer", "Volunteer")));
    check("AUDIT-8: the order inside Staff still runs by seniority", titleRank(row("Staff", "Coordinator", "")) < titleRank(row("Staff", "Lead Peer Facilitator", "")) && titleRank(row("Staff", "Lead Peer Facilitator", "")) < titleRank(row("Staff", "Peer Facilitator", "")));
    check("AUDIT-8: the rule does not depend on which field holds the phrase, nor on its length", titleRank(row("", "Coordinator", "Peer Facilitator")) === titleRank(row("", "Peer Facilitator", "Coordinator")));
    check("AUDIT-8: a person's account helper and People's group agree across the whole matrix",
      ["Staff", "Volunteer", "Advisor"].every((mt) => ["", "Peer Facilitator", "Coordinator", "Lead Peer Facilitator", "Special Projects", "Volunteer", "Advisor"].every((t) => ["", "Peer Facilitator", "Coordinator", "Volunteer", "Advisor", "Unknown"].every((l) => {
        const p = row(mt, t, l), g = groupOf(p), lvl = levelIdOf(p);
        return mt === "Volunteer" ? g === "Volunteers" && lvl === "Volunteer" : mt === "Advisor" ? g === "Advisors" && lvl === "Advisor" : g === "Staff" && lvl === "Staff";
      }))));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
