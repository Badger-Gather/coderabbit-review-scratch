/* REPRODUCTION — "I finished the whole Canva Skills Guide and the Training badge still says 1."
   Drives the REAL function file against a throwaway in-process Postgres. No preview, no Mock. */
process.env.BSI_LOCAL_DB = "1";
process.env.BOOTSTRAP_SECRET = "local-build-key";

const { default: handler } = await import("../netlify/functions/api.mjs");
const { MODULE_ITEMS } = await import("../netlify/lib/builtin-modules.mjs");

let COOKIE = "";
async function call(action, body = {}) {
  const req = new Request("http://127.0.0.1/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const res = await handler(req, { geo: {} });
  const sc = res.headers.get("set-cookie");
  if (sc) COOKIE = sc.split(";")[0];
  return res.json();
}
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); };

console.log("\nCanva Skills Guide → does the Training badge clear?\n" + "=".repeat(62));

/* 1. an account, in Engagement, so skills-guide is actually assigned */
let r = await call("bootstrap", { secret: "local-build-key", username: "director@wisc.edu", password: "local-demo-1" });
console.log("  bootstrap:", JSON.stringify(r).slice(0, 160));
r = await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
console.log("  login:", JSON.stringify(r).slice(0, 220));
if (r.user && r.user.mustChange) {
  let cp = await call("changePassword", { current: "local-demo-1", next: "local-demo-1-Own1" });
  console.log("  changePassword:", JSON.stringify(cp).slice(0, 120));
  r = await call("login", { username: "director@wisc.edu", password: "local-demo-1-Own1" });
  console.log("  re-login:", JSON.stringify(r).slice(0, 120));
}
const acc = await call("acceptNotice", { docId: "legal" });
console.log("  acceptNotice:", JSON.stringify(acc).slice(0, 160));

/* put the account in Engagement so the area-scoped requirement resolves */
let up = await call("adminSavePerson", { username: "director@wisc.edu", fields: { area: "engagement" } });
console.log("  set area:", JSON.stringify(up).slice(0, 200));

let plan = await call("trainingPlan", {});
const rowOf = (p, id) => (p.assigned || []).find((x) => x.id === id);
console.log("  assigned:", (plan.assigned || []).map((x) => `${x.id}:${x.done ? "done" : "open"}`).join(" · "));

/* if the area move did not take, assign it by hand — the bug is about completion, not assignment */
if (!rowOf(plan, "skills-guide")) {
  const a = await call("adminAssignTraining", { requirementId: "skills-guide", username: "director@wisc.edu", mode: "add" });
  console.log("  hand-assigned:", JSON.stringify(a).slice(0, 120));
  plan = await call("trainingPlan", {});
  console.log("  assigned now:", (plan.assigned || []).map((x) => `${x.id}:${x.done ? "done" : "open"}`).join(" · "));
}
const before = rowOf(plan, "skills-guide");
check("the Canva Skills Guide is on the list and open", !!before && !before.done, JSON.stringify(before));

/* 1b. THE GUARD IS REAL — before the walk, the server refuses the tick */
const early = await call("completeRequirement", { requirementId: "skills-guide", done: true });
check("before the walk the server REFUSES the tick (the guard works)", !early.ok, JSON.stringify(early).slice(0, 200));

/* 2. WALK THE WHOLE MODULE — every skill the site ships, ticked, exactly as the guide does it */
const items = MODULE_ITEMS["skills-guide"].items.map((k) => k.slice("skills-guide:".length));
console.log(`\n  walking all ${items.length} skills…`);
for (const it of items) {
  const c = await call("complete", { moduleId: "skills-guide", itemId: it, done: true });
  if (!c.ok) { console.log("   write refused:", it, JSON.stringify(c)); break; }
}
const prog = await call("saveProgress", { items: [] });
const stored = prog.items || [];
const walked = items.every((it) => stored.includes(`skills-guide:${it}`));
check("every skill is recorded on the server", walked,
      `stored ${stored.filter((k) => k.startsWith("skills-guide:")).length} of ${items.length}`);

/* 3. THE SYMPTOM */
plan = await call("trainingPlan", {});
const after = rowOf(plan, "skills-guide");
const open = (plan.assigned || []).filter((x) => !x.done).length;
check("SYMPTOM — the requirement reads done after the walk", !!after && !!after.done,
      `row: ${JSON.stringify(after)}\n         badge would show ${open}`);
console.log(`\n  >>> the nav badge counts ${open} outstanding: ` +
            (plan.assigned || []).filter((x) => !x.done).map((x) => x.id).join(", "));

/* 4. THE DISCRIMINATOR — would the server accept the tick if anything asked for it? */
const t = await call("completeRequirement", { requirementId: "skills-guide", done: true });
check("the server ACCEPTS completeRequirement once the module is walked", !!t.ok, JSON.stringify(t).slice(0, 200));
plan = await call("trainingPlan", {});
const fixed = rowOf(plan, "skills-guide");
check("…and the row then reads done", !!fixed && !!fixed.done, JSON.stringify(fixed));
console.log(`\n  >>> badge after that one call: ${(plan.assigned || []).filter((x) => !x.done).length}`);

console.log(`\n${pass} passed, ${fail} failed\n`);
