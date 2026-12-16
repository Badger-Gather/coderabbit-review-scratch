/* Does the SAME hole hit the compliance track — the one assigned to everyone? */
process.env.BSI_LOCAL_DB = "1";
process.env.BOOTSTRAP_SECRET = "local-build-key";
const { default: handler } = await import("../netlify/functions/api.mjs");
const { MODULE_ITEMS } = await import("../netlify/lib/builtin-modules.mjs");
let COOKIE = "";
async function call(action, body = {}) {
  const req = new Request("http://127.0.0.1/api", { method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}) },
    body: JSON.stringify({ action, ...body }) });
  const res = await handler(req, { geo: {} });
  const sc = res.headers.get("set-cookie"); if (sc) COOKIE = sc.split(";")[0];
  return res.json();
}
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); };
console.log("\nOrganizational & GSSF Compliance — 77 sections, assigned to EVERYONE\n" + "=".repeat(66));
await call("bootstrap", { secret: "local-build-key", username: "director@wisc.edu", password: "local-demo-1" });
let r = await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
if (r.user && r.user.mustChange) { await call("changePassword", { current: "local-demo-1", next: "local-demo-1-Own1" });
  await call("login", { username: "director@wisc.edu", password: "local-demo-1-Own1" }); }
await call("acceptNotice", { docId: "legal" });
let plan = await call("trainingPlan", {});
const rowOf = (p, id) => (p.assigned || []).find((x) => x.id === id);
check("compliance is on everyone's list", !!rowOf(plan, "compliance"));
const items = MODULE_ITEMS["compliance"].items;
console.log(`  walking all ${items.length} sections…`);
const batch = items.map((k) => ({ moduleId: k.slice(0, k.indexOf(":", "compliance".length) > -1 ? k.indexOf(":") : k.length), itemId: "", done: true }));
/* keys split at the FIRST colon — compliance:<module>:<item> stores as module "compliance" */
const good = items.map((k) => { const i = k.indexOf(":"); return { moduleId: k.slice(0, i), itemId: k.slice(i + 1), done: true }; });
const w = await call("saveProgress", { items: good });
check("every section is recorded", w.ok && w.written === items.length, JSON.stringify({ written: w.written, refused: w.refused }));
plan = await call("trainingPlan", {});
const after = rowOf(plan, "compliance");
check("SYMPTOM — compliance reads done after the whole track is walked", !!after && !!after.done,
      `done=${after && after.done}; badge would show ${(plan.assigned || []).filter((x) => !x.done).length}`);
const t = await call("completeRequirement", { requirementId: "compliance", done: true });
check("the server would ACCEPT the tick if anything asked", !!t.ok, JSON.stringify(t).slice(0, 160));
console.log(`\n${pass} passed, ${fail} failed\n`);
