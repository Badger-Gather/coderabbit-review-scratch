/* A607 — the training tile members actually see, proved against a real server.
 *
 * Nicholas reported it with two screenshots on 31 July 2026: on the PUBLISHED site the rows in
 * "Your training" show an empty dashed tick box and no Start or Open button, while the folded
 * preview shows a book icon and a button. Every gate was green, because every browser gate
 * renders the preview, and the preview is the Mock.
 *
 * The cause was not in the renderer. `training.mjs` synthesised a built-in requirement's
 * definition from the plan entry — { id, title, note } — so `module` and `url` came back EMPTY
 * for requirements that have both. `reqRow` gates the icon, the `locked` class and the whole
 * Start/Open block on `r.module || r.url`, `setDue` counts `r.module`, and
 * `completeRequirement`'s server guard reads `def.module`, so the rule "walk the module to
 * finish this" could not fire at all — it was enforced by the browser alone, under a comment
 * saying the server check exists "because a hidden control is not a rule."
 *
 * THE ASSERTION THAT MATTERS is the last one: posting a completion for a module-backed
 * requirement without viaModule must be REFUSED by the server. It was accepted before this
 * fix, and that is not visible from any screenshot.
 *
 * Run through ops/check.mjs, which points it at a throwaway local database. Running it
 * directly points it at PRODUCTION — see the note in check.mjs.
 */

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
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, save a training plan over the real one and delete a requirement");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { BUILT_IN_TRAINING } = await import("../netlify/lib/builtin-training.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe training tile a member sees — ${SITE}\n${"=".repeat(62)}`);

/* ---- the derived list is really derived ----
   AITRAIN fix round 1, 9 August 2026 — a FIELD-SUBSET comparison keyed on id, not whole-object
   equality. This used to reconstruct a full six-field object by hand and require the generated
   file to JSON.stringify identically to it — so the day ops/build_public.mjs legitimately grew
   a seventh field (assign, seed and completeFrom, carrying FACT 2's opt-in and derived-
   completion data through for AITRAIN), this suite went red for a shape reason that had nothing
   to do with what it was built to catch. That trap re-arms itself for whoever adds a tenth
   field, which is the actual defect: a check that hand-lists every field of a derived structure
   is the same "kept in step by eye" failure ops/build_public.mjs's own header comment names.
   What this checks instead, id by id: the generated file's value for each of these SIX named
   fields — never "every field the generated object happens to carry" — equals the source's own
   value for that id. A field ADDED to either side is invisible to this loop and cannot break it
   again the same way. A value gone STALE on one of these six, for an id present on both sides,
   or an id missing entirely, still fails it — that is the regression this suite exists to
   catch, and both are proven live: see the mutation result in this dispatch's report. */
const json = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/training.json"), "utf8"));
const FIELDS = ["title", "note", "module", "url", "due"];
const srcById = new Map((json.requirements || []).map((r) => [r.id, r]));
const genById = new Map(BUILT_IN_TRAINING.map((d) => [d.id, d]));
const problems = [];
for (const [id, r] of srcById) {
  const g = genById.get(id);
  if (!g) { problems.push(`${id}: missing from the generated file entirely`); continue; }
  for (const f of FIELDS) {
    const want = r[f] || "", have = g[f] || "";
    if (want !== have) problems.push(`${id}.${f}: source says ${JSON.stringify(want)}, generated says ${JSON.stringify(have)}`);
  }
}
for (const id of genById.keys()) if (!srcById.has(id)) problems.push(`${id}: in the generated file but gone from the source`);
check("the backend's copy of the built-in requirements is derived from the site's own JSON — every id's title, note, module, url and due carried through, field by field",
  problems.length === 0,
  `${problems.join("; ")} — regenerate with: node ops/build_public.mjs`);

const withModule = BUILT_IN_TRAINING.filter((d) => d.module);
check("at least one built-in is backed by a module on this site, so the rule has something to guard",
  withModule.length > 0, BUILT_IN_TRAINING.map((d) => `${d.id}=${d.module || "-"}`).join(" "));

/* ---- against the server ---- */

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const c = /bsi_sess=([^;]*)/.exec(sc);
  if (c) jar = `bsi_sess=${c[1]}`;
  const out = await res.json();
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}

const USER = "director@wisc.edu";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const signedIn = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first, exactly as a real first sign-in
   would; changePassword is on the gate's allowlist, so this is the one call that
   can run. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });

/* Assign a module-backed built-in to everybody — this is what a director does on day one, and
   it is the plan entry that used to be the ONLY thing the server knew about the requirement. */
const target = withModule[0];
await api("adminSaveTrainingPlan", { plan: { [target.id]: { assign: { everyone: true } } } });

const plan = await api("trainingPlan", {});
check("the requirement comes back assigned", plan.ok === true && (plan.assigned || []).some((r) => r.id === target.id),
  JSON.stringify(plan).slice(0, 200));

const row = (plan.assigned || []).find((r) => r.id === target.id) || {};
/* THE DEFECT, stated as the member sees it: no module means no book icon, no Start button and
   a bare dashed square. */
check(`the server says which module finishes "${target.id}" — the field the Start button needs`,
  row.module === target.module, `module = ${JSON.stringify(row.module)}, wanted ${JSON.stringify(target.module)}`);
check("and it carries the requirement's own title, not a blank one",
  row.title === target.title, JSON.stringify(row.title));
check("and its due date, so a module card can show its own badge",
  String(row.due || "") === String(target.due || ""), JSON.stringify(row.due));

const listed = (plan.requirements || []).find((d) => d.id === target.id) || {};
check("the director's list of requirements carries the module too",
  listed.module === target.module, `module = ${JSON.stringify(listed.module)}`);

/* A director's override still wins over the definition — the plan holds decisions, not
   definitions, and this is the half that must NOT regress. */
await api("adminSaveTrainingPlan", { plan: { [target.id]: { title: "Compliance, our wording" } } });
const overridden = await api("trainingPlan", {});
const orow = (overridden.assigned || []).find((r) => r.id === target.id) || {};
check("a director's title override still wins over the built-in definition",
  orow.title === "Compliance, our wording", JSON.stringify(orow.title));
check("and overriding the title does not blank the module",
  orow.module === target.module, JSON.stringify(orow.module));

/* ---- the rule the server could not enforce ---- */

const sneaked = await api("completeRequirement", { requirementId: target.id, done: true });
check("ticking a module-backed requirement WITHOUT walking the module is refused by the server",
  sneaked.ok === false && /work through the module/i.test(sneaked.error || ""),
  `answered ${JSON.stringify(sneaked).slice(0, 200)}`);

const after = await api("trainingPlan", {});
const arow = (after.assigned || []).find((r) => r.id === target.id) || {};
check("and it did not quietly record it as done anyway", arow.done !== true, JSON.stringify(arow.done));

/* WALKING THE MODULE IS WHAT MAKES THIS PASS NOW, and that is defect S4 removed rather than a
   harder test. This posted `viaModule: true` — a claim the client makes about itself, with
   nothing behind it — and asserted the server accepted it. The server stopped reading that
   field (moduleWalked() in netlify/actions/training.mjs asks its own `progress` rows instead),
   so the old assertion was asserting the hole. It walks the module for real first: every item
   moduleItemsOf() derives for it, through the same doors the training player uses.
   The key splits at the FIRST colon, so "compliance:overview:s6" is moduleId "compliance",
   itemId "overview:s6" — the shape saveProgress stores and the shape itemsFor() reads back.
   PASS 5 (14 November 2026): the walk's doors changed with the training-gate fix, because the
   player's did. A Quick Check item can no longer be ticked through saveProgress at all — the
   server refuses the tick and records nothing — so each check is ANSWERED through quizCheck,
   the grading door, with the authored right answers read from the same server-side copy the
   grader reads (gatedContentOf), and the acknowledgement rides last in the batch, the order
   the server now requires. The assertion is unchanged: every derived item ends up recorded,
   none refused. */
const { moduleItemsOf } = await import("../netlify/lib/builtin-modules.mjs");
const { gatedContentOf } = await import("../netlify/lib/builtin-content.mjs");
const need = moduleItemsOf(target.module);
const wireOf = (k) => {
  const i = k.indexOf(":");
  return { moduleId: k.slice(0, i), itemId: k.slice(i + 1), done: true };
};
const quizKeys = need.filter((k) => k.endsWith(":quiz"));
const restKeys = need.filter((k) => !k.endsWith(":quiz"));
/* Answer each Quick Check through the server's grading door, with the authored answers. */
const trackData = gatedContentOf(target.module);
let quizRecorded = 0;
const quizDetail = [];
for (const k of quizKeys) {
  const modId = k.split(":")[1];
  const mod = ((trackData && trackData.modules) || []).find((m) => m.id === modId) || {};
  const answers = (Array.isArray(mod.quiz) ? mod.quiz : []).map((q) => q.answer);
  const r = await api("quizCheck", { moduleId: `${target.module}:${modId}`, answers });
  if (r.ok === true && r.passed === true) quizRecorded++;
  else quizDetail.push(`${modId}: ${JSON.stringify(r).slice(0, 120)}`);
}
/* The rest through saveProgress, the acknowledgement last, as the server's order requires. */
const batchKeys = [...restKeys.filter((k) => !k.endsWith(":ack")), ...restKeys.filter((k) => k.endsWith(":ack"))];
const walk = await api("saveProgress", { items: batchKeys.map(wireOf) });
check(`walking every step of "${target.module}" is recorded — ${need.length} items`,
  walk.ok === true && walk.refused === 0 && quizRecorded + (walk.written || 0) >= need.length,
  `written ${walk.written}, refused ${walk.refused}, quizzes recorded ${quizRecorded}/${quizKeys.length}, needed ${need.length}${quizDetail.length ? " — " + quizDetail.join("; ") : ""}`);

const proper = await api("completeRequirement", { requirementId: target.id, done: true });
check("finishing it through the module is accepted — with no viaModule claim anywhere",
  proper.ok === true, JSON.stringify(proper).slice(0, 200));


/* ============================================================================================
   A2 · A DELETED REQUIREMENT'S NAME IS NOT REISSUED OVER LIVE COMPLETIONS — 20 August 2026.

   `adminDeleteRequirement` removes the definition and the plan row and KEEPS the completion
   rows, deliberately: a record of who was trained is not a director's to erase. Those rows key
   on `req:<slug>`, and `adminAddRequirement` built its taken-slug set from the catalogue alone
   — so retyping the same title handed the new requirement the retired slug, and everybody who
   had finished the OLD one showed as having finished the NEW one. Nothing on any screen shows
   that, because both halves agree; it is the compliance record asserting something untrue.

   Driven, not read: the whole reason this was missed is that the source reads correctly.
   ============================================================================================ */
console.log("\nA deleted requirement's name, reissued");

const REQ_TITLE = "Confidentiality Refresher";
/* TWO people, because "the re-add inherited somebody's completion" is a statement about other
   people's records, not about the caller's own. A fresh rig carries one account, so the second
   is created the only way this site creates one — a roster upload. */
await api("adminImportPeople", {
  csv: "Email,Name,Permission\ntrain-second@wisc.edu,Second Person,member\n", apply: true });
const roster = await api("adminRoster", {});
const twoPeople = ((roster.roster || []).map((p) => p.username).filter(Boolean)).slice(0, 2);
check("two people to record a completion against", twoPeople.length === 2, JSON.stringify(twoPeople));

const added = await api("adminAddRequirement", { title: REQ_TITLE, assign: { everyone: true }, announce: false });
check(`"${REQ_TITLE}" was added`, added.ok === true && !!added.id, JSON.stringify(added).slice(0, 160));
const firstId = added.id;

let markedBoth = true;
for (const who of twoPeople) {
  const m = await api("adminMarkTraining", { username: who, requirementId: firstId, done: true });
  if (!m.ok) markedBoth = false;
}
/* BEFORE ASSERTING THE SIDE EFFECT, ASSERT THE CALL SUCCEEDED. "nobody is marked done" passes
   beautifully when the marking never happened. */
check("both people are recorded as having finished it", markedBoth, `marking failed for one of ${twoPeople.join(", ")}`);

const removed = await api("adminDeleteRequirement", { id: firstId });
check("it was removed from the catalogue", removed.ok === true && removed.removed === true, JSON.stringify(removed).slice(0, 160));

const readded = await api("adminAddRequirement", { title: REQ_TITLE, assign: { everyone: true }, announce: false });
check("the same title can be added again", readded.ok === true && !!readded.id, JSON.stringify(readded).slice(0, 160));
check("and it does NOT get the retired slug back",
  readded.id !== firstId, `both are "${firstId}" — the re-add inherited the deleted one's completions`);

/* The consequence, stated as the consequence rather than as a fact about slugs: nobody is
   marked done on a requirement that was created a second ago. */
const csv = await api("adminTrainingCsv", {});
const lines = String((csv && csv.csv) || "").split("\n").filter(Boolean);
const head = (lines[0] || "").split(",");
const iReq = head.indexOf("requirementId"), iStatus = head.indexOf("status"), iEmail = head.indexOf("email");
check("the completion export can be read", csv.ok === true && iReq >= 0 && iStatus >= 0 && iEmail >= 0,
  lines[0] || JSON.stringify(csv).slice(0, 160));
const inherited = lines.slice(1)
  .map((l) => l.split(","))
  .filter((c) => c[iReq] === readded.id && c[iStatus] === "done")
  .map((c) => c[iEmail]);
check("and nobody is already marked done on it",
  inherited.length === 0, `${inherited.join(", ")} inherited a completion from the deleted requirement`);
/* NOT ASSERTED HERE, and worth saying why rather than leaving the gap: that the deleted
   requirement's completion rows still EXIST is the premise of this whole test, but no action
   can show them — every read walks allDefs(), and a deleted requirement is in no definition
   list, so the export has no row to print. The rows are what makes the slug collide; the
   collision not happening is the evidence they are still there. */

await api("adminDeleteRequirement", { id: readded.id });

console.log(`\n${pass} passed, ${fail} failed`);
