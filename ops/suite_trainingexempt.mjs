/* ops/suite_trainingexempt.mjs — TRAINING EXEMPTIONS (Nicholas's direction, 8 December 2026:
 * "Exempt this year training requirements — have this option to be in Settings.")
 *
 * One flag per person per programme year excuses the person from every training
 * requirement the site tracks for the year — all assigned training requirements and
 * RRR. What it proves, on the real function over HTTP:
 *   · a plain member cannot set an exemption (the door is the training
 *     administration tier: admin, directorate-scoped, super unscoped);
 *   · once set, the member's own reads show the third state everywhere: myRrr
 *     answers exempt:true with done:false, and trainingPlan's rows all carry
 *     exempt:true with nothing overdue — never done, never missing;
 *   · the standing is recorded with who set it and when, and the act is in the
 *     change log;
 *   · the records views agree: the matrix counts the member's requirements as
 *     exempt (not done, not outstanding) and names them in each item's exemptBy,
 *     and the CSV writes the status word "exempt";
 *   · a member with no exemption is unchanged throughout;
 *   · removing the exemption returns the member to not-on-file / outstanding.
 * The Mock's half is held to the same shapes by gates/parity.mjs.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_trainingexempt.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8899";
if (process.argv.length > 2) { console.log("suite_trainingexempt: REFUSED — it takes no arguments"); process.exit(0); }
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "create fictional accounts and set a training exemption");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nTraining exemptions — ${SITE}\n${"=".repeat(70)}`);

let jar = "";
const api = async (action, payload = {}) => {
  const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify({ action, ...payload }) });
  const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || "");
  if (m) jar = `bsi_sess=${m[1]}`;
  return r.json();
};
const chosenPw = new Map();
const signIn = async (u, p) => { jar = ""; let pw = chosenPw.get(u) || p; let o = await api("login", { username: u, password: pw }); if ((!o || !o.ok) && pw !== p) { pw = p; o = await api("login", { username: u, password: p }); } if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice"); if (o && o.ok && o.user && o.user.mustChange) { await api("changePassword", { current: pw, next: p + "-chosen-1" }); chosenPw.set(u, p + "-chosen-1"); } return o; };
const SUPER = "te-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-trainexempt-1";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Trainexempt Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
const ADA = "te-ada@wisc.edu", BEA = "te-bea@wisc.edu";
const csv = "Email,Name,Permission,Starting password,Internal title\n" +
  [[ADA, "Ada Fictional", "member", "Programs Coordinator"], [BEA, "Bea Fictional", "member", "Workshop Programs Coordinator"]]
    .map((r) => [r[0], r[1], r[2], PW, r[3]].join(",")).join("\n") + "\n";
check("two fictional members arrive by roster upload", (await api("adminImportPeople", { csv, apply: true })).ok === true);

/* ---------------------------------------------------------------- the baseline */
await signIn(ADA, PW);
const baseRrr = await api("myRrr");
check("before any exemption, the member's RRR reads not done and not exempt",
  baseRrr.ok === true && baseRrr.done === false && baseRrr.exempt === false, JSON.stringify(baseRrr));
const basePlan = await api("trainingPlan", {});
check("…and the member is assigned training to be exempt from",
  basePlan.ok === true && (basePlan.assigned || []).length > 0, JSON.stringify((basePlan.assigned || []).length));
check("…with no exemption standing and no row exempt",
  basePlan.exemption && basePlan.exemption.exempt === false && (basePlan.assigned || []).every((a) => a.exempt === false));

/* ---------------------------------------------------------------- the gate */
check("a plain member cannot set an exemption — not even their own",
  (await api("adminSetTrainingExemption", { username: ADA, exempt: true })).ok !== true);
check("…and the refused attempt set nothing",
  (await api("myRrr")).exempt === false);

/* ---------------------------------------------------------------- setting it */
await signIn(SUPER, SPW);
const set = await api("adminSetTrainingExemption", { username: ADA, exempt: true });
check("a super admin sets the exemption", set.ok === true && set.exemption && set.exemption.exempt === true, JSON.stringify(set));
check("…recorded with who set it and when",
  !!set.exemption && set.exemption.by === SUPER && !!set.exemption.at, JSON.stringify(set.exemption));
check("…and the act is in the change log",
  ((await api("adminEdits", { limit: 5 })).edits || []).some((e) => e.action === "adminSetTrainingExemption"));

/* ---------------------------------------------------------------- what the member reads */
await signIn(ADA, PW);
const exRrr = await api("myRrr");
check("the exempt member's RRR panel reads exempt — and still not done",
  exRrr.ok === true && exRrr.exempt === true && exRrr.done === false, JSON.stringify(exRrr));
const exPlan = await api("trainingPlan", {});
check("the member's plan reports the exemption standing",
  exPlan.ok === true && exPlan.exemption && exPlan.exemption.exempt === true && exPlan.exemption.by === SUPER, JSON.stringify(exPlan.exemption));
check("every assigned row carries exempt, and none reads overdue",
  (exPlan.assigned || []).length > 0 && exPlan.assigned.every((a) => a.exempt === true) && exPlan.assigned.every((a) => a.overdue === false));
check("no assigned row was turned into a completion by the exemption",
  JSON.stringify(exPlan.assigned.filter((a) => a.done).map((a) => a.id)) ===
  JSON.stringify(basePlan.assigned.filter((a) => a.done).map((a) => a.id)),
  JSON.stringify(exPlan.assigned.map((a) => [a.id, a.done])));

/* ---------------------------------------------------------------- the control member is unchanged */
await signIn(BEA, PW);
const beaRrr = await api("myRrr");
const beaPlan = await api("trainingPlan", {});
check("the member with no exemption is unchanged: RRR not done, not exempt",
  beaRrr.done === false && beaRrr.exempt === false, JSON.stringify(beaRrr));
check("…plan shows no exemption and no exempt rows",
  beaPlan.exemption && beaPlan.exemption.exempt === false && (beaPlan.assigned || []).every((a) => a.exempt === false));

/* ---------------------------------------------------------------- the records views */
await signIn(SUPER, SPW);
const mx = await api("adminTrainingMatrix", {});
const mxRow = (mx.rows || []).find((r) => r.username === ADA) || {};
check("the matrix counts the member's assigned requirements as exempt or done — none outstanding",
  mxRow.assigned > 0 && mxRow.exempt > 0 && mxRow.exempt + mxRow.done === mxRow.assigned, JSON.stringify(mxRow));
check("…and names the member in an item's exemptBy",
  (mx.items || []).some((it) => (it.exemptBy || []).includes(ADA)));
const file = await api("adminTrainingCsv", {});
const adaLines = String(file.csv || "").split("\n").filter((l) => l.includes(ADA));
check("the CSV writes the status word \"exempt\" for the member's rows — never overdue or outstanding",
  adaLines.length > 0 && adaLines.some((l) => l.split(",")[8] === "exempt") &&
  adaLines.every((l) => ["exempt", "done"].includes(l.split(",")[8])), adaLines.slice(0, 3).join(" | "));

/* ---------------------------------------------------------------- removing it */
const cleared = await api("adminSetTrainingExemption", { username: ADA, exempt: false });
check("the exemption can be removed", cleared.ok === true && cleared.exemption && cleared.exemption.exempt === false, JSON.stringify(cleared));
await signIn(ADA, PW);
const backRrr = await api("myRrr");
const backPlan = await api("trainingPlan", {});
check("after removal the member is back to not on file, not exempt",
  backRrr.done === false && backRrr.exempt === false, JSON.stringify(backRrr));
check("…and the plan's rows carry no exemption",
  backPlan.exemption && backPlan.exemption.exempt === false && (backPlan.assigned || []).every((a) => a.exempt === false));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
