/* THE WALK IS THE COMPLETION — reproduction and constraints, against the real function file.
 *
 * Reported 22 August 2026: "When I finish all of the Canva skill guide, it doesn't clear away
 * from the training tab." Run this on an UNMODIFIED tree to see the symptom; run it on the
 * patched tree to see it closed WITHOUT the four things beside it moving.
 */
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
const row = (p, id) => (p.assigned || []).find((x) => x.id === id) || null;
const badge = (p) => (p.assigned || []).filter((x) => !x.done).length;
const walkKeys = (id) => MODULE_ITEMS[id].items.map((k) => { const i = k.indexOf(":"); return { moduleId: k.slice(0, i), itemId: k.slice(i + 1), done: true }; });

console.log("\nThe walk is the completion\n" + "=".repeat(62));

await call("bootstrap", { secret: "local-build-key", username: "director@wisc.edu", password: "local-demo-1" });
let r = await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
if (r.user && r.user.mustChange) { await call("changePassword", { current: "local-demo-1", next: "local-demo-1-Own1" });
  await call("login", { username: "director@wisc.edu", password: "local-demo-1-Own1" }); }
await call("acceptNotice", { docId: "legal" });
await call("adminAssignTraining", { requirementId: "skills-guide", username: "director@wisc.edu", mode: "add" });
await call("adminAssignTraining", { requirementId: "brand", username: "director@wisc.edu", mode: "add" });

let plan = await call("trainingPlan", {});
console.log("  starting list:", (plan.assigned || []).map((x) => `${x.id}:${x.done ? "done" : "open"}`).join(" · "));

/* ---- MUST NOT BREAK · 1. the vacuous-walk trap ----
   `brand`'s module is the external style guide, which has no items on this site. Its completion
   route is the tick beside it, and nothing here may hand it out for free. */
check("MUST NOT BREAK — brand is NOT done for someone who has walked nothing",
      row(plan, "brand") && !row(plan, "brand").done, JSON.stringify(row(plan, "brand")));

/* ---- MUST NOT BREAK · 2. the signature requirement is untouched ---- */
check("MUST NOT BREAK — ai-use is still open until the policy is signed",
      row(plan, "ai-use") && !row(plan, "ai-use").done);

/* ---- MUST NOT BREAK · 3. a PARTIAL walk is not a completion ---- */
const sg = walkKeys("skills-guide");
await call("saveProgress", { items: sg.slice(0, sg.length - 1) });
plan = await call("trainingPlan", {});
check(`MUST NOT BREAK — ${sg.length - 1} of ${sg.length} skills is NOT done`,
      row(plan, "skills-guide") && !row(plan, "skills-guide").done,
      `done=${row(plan, "skills-guide").done}`);

/* ---- MUST NOT BREAK · 4. the guard still refuses a tick that skipped the module ---- */
const early = await call("completeRequirement", { requirementId: "compliance", done: true });
check("MUST NOT BREAK — a tick on an unwalked module is still refused", !early.ok,
      JSON.stringify(early).slice(0, 140));

/* ---- THE SYMPTOM · the last skill lands ---- */
await call("saveProgress", { items: sg.slice(-1) });
plan = await call("trainingPlan", {});
check("THE FIX — the Canva Skills Guide reads done once all 40 skills are walked",
      row(plan, "skills-guide") && !!row(plan, "skills-guide").done,
      `done=${row(plan, "skills-guide").done}; badge=${badge(plan)}`);

/* ---- and the same for the track everybody has ---- */
await call("saveProgress", { items: walkKeys("compliance") });
plan = await call("trainingPlan", {});
check("THE FIX — Organizational & GSSF Compliance reads done once its 77 sections are walked",
      row(plan, "compliance") && !!row(plan, "compliance").done,
      `done=${row(plan, "compliance").done}`);

console.log(`\n  >>> the Training badge now counts ${badge(plan)}: ` +
            ((plan.assigned || []).filter((x) => !x.done).map((x) => x.id).join(", ") || "nothing"));

/* ---- WHAT THIS CHANGES, STATED RATHER THAN HIDDEN ----
   A director's hand-mark can no longer take a walked requirement back off the list. */
const un = await call("adminMarkTraining", { username: "director@wisc.edu", requirementId: "skills-guide", done: false });
plan = await call("trainingPlan", {});
console.log(`\n  note — a director un-marking a WALKED requirement: ${JSON.stringify(un).slice(0, 90)}` +
            `\n         row afterwards: done=${row(plan, "skills-guide").done}`);

console.log(`\n${pass} passed, ${fail} failed\n`);

/* ---- THE UN-MARK IS REFUSED, NOT SILENTLY DROPPED ---- */
const un2 = await call("adminMarkTraining", { username: "director@wisc.edu", requirementId: "skills-guide", done: false });
check("a director un-marking a WALKED requirement is refused in words, not silently ignored",
      !un2.ok && /Completing the module/.test(un2.error || ""), JSON.stringify(un2).slice(0, 160));
const mk = await call("adminMarkTraining", { username: "director@wisc.edu", requirementId: "brand", done: true });
plan = await call("trainingPlan", {});
check("MUST NOT BREAK — a director can still mark an unwalkable requirement done by hand",
      mk.ok && row(plan, "brand").done, JSON.stringify(mk).slice(0, 120));
console.log(`\n${pass} passed, ${fail} failed (final)\n`);
