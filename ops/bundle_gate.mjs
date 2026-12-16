/* ops/bundle_gate.mjs — THE BUILT BUNDLE CARRIES WHAT THE SOURCE PROMISES (13 November 2026).
 *
 * Why this gate exists, and why the suites cannot do its job. The repo's suites cut the
 * marker-delimited blocks (MAILKINDS, MAILTPL, VOLCORE, INVITECORE) out of the SOURCE of
 * repo/assets/js/app.js and run them — so a source that is perfect passes every suite even
 * when the published bundle never receives the block. That is exactly what shipped: the
 * MAILKINDS registry sat between the BUILD:DEMO-ONLY sentinels, ops/publish.mjs's
 * exciseDemo() cut it out of every published build, and the Email Templates and Mail
 * Activity panes — which read MAIL_KIND_LIST / mailKindRule() / mailKindFamilies() —
 * threw a ReferenceError before painting, live, while all 35 mailregistry checks passed.
 *
 * This gate reads BUILT OUTPUT, never source alone:
 *   1 · DEFINITIONS. Every name a marker block declares at its own top level in source
 *       must be DEFINED in the build's pre-minify text (release-maps/<version>/…/app.src.js
 *       — the exact bytes esbuild minified into the served bundle; the minified bundle
 *       itself renames locals once a definition exists, so it cannot be grepped for them).
 *   2 · RENDER. One headless sign-in as the seeded super admin opens the two panes the
 *       missing block broke — #/admin/mailtemplates and #/admin/mailactivity — against
 *       the built site, and asserts each paints its kind list with no page error.
 *
 *   node ops/bundle_gate.mjs                 rebuilds public/, then runs both parts
 *   node ops/bundle_gate.mjs --no-build      checks the public/ already built (check.mjs's one build)
 *   node ops/bundle_gate.mjs --definitions   part 1 only — no browser, no rig (the publish preflight form)
 *   SHOTS=<folder> node ops/bundle_gate.mjs  …and keeps the two pane pictures there
 *
 * Prints "N passed, M failed" last; exits 1 on any failure. No network beyond localhost.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn, execFileSync } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const { REPO: SRC } = await import("./where.mjs");
const NO_BUILD = process.argv.includes("--no-build") || process.env.BUNDLE_GATE_NO_BUILD === "1";
const DEFINITIONS_ONLY = process.argv.includes("--definitions");
const SHOTS = process.env.SHOTS || "/tmp/bundle-gate-shots";

const results = [];
const ok = (c, s) => { results.push([!!c, s]); console.log(`  ${c ? "ok  " : "FAIL"}  ${s}`); };

/* ------------------------------------------------------------ the build */
if (!NO_BUILD || !fs.existsSync(path.join(ROOT, "public", "index.html"))) {
  execFileSync("node", [path.join(HERE, "build_public.mjs")], { cwd: ROOT, stdio: "inherit" });
}
const vDirs = fs.readdirSync(path.join(ROOT, "public", "assets", "v"));
if (vDirs.length !== 1) { console.log(`FAIL  expected exactly one built version under public/assets/v, found ${vDirs.length}`); process.exit(1); }
const VERSION = vDirs[0];
/* SOURCE-EXPOSURE FIX, 30 November 2026 — the bundle moved, and this gate moved with it.
   app.js is not a published file any more: the build collects it into the derived
   netlify/lib/builtin-appscripts.mjs and netlify/functions/app-scripts.mjs serves it
   behind a session, at the plain address. Its pre-minify text — the exact bytes the
   function serves, before esbuild minified them — is kept in the release maps at that
   plain address, so the definitions below are read from there, and the first check
   asserts the derived module really carries the app.js entry the function answers. */
const derivedPath = path.join(ROOT, "netlify", "lib", "builtin-appscripts.mjs");
const srcPathPlain = path.join(ROOT, "release-maps", VERSION, "assets", "js", "app.src.js");
const srcPathVersioned = path.join(ROOT, "release-maps", VERSION, "assets", "v", VERSION, "js", "app.src.js");
const srcPath = fs.existsSync(srcPathPlain) ? srcPathPlain : srcPathVersioned;
const derived = fs.existsSync(derivedPath) ? fs.readFileSync(derivedPath, "utf8") : "";
ok(derived.includes('"assets/js/app.js"'), `the built bundle exists (the app.js entry of ${path.relative(ROOT, derivedPath)})`);
ok(fs.existsSync(srcPath), `the build's pre-minify text exists (${path.relative(ROOT, srcPath)})`);
const builtSrc = fs.existsSync(srcPath) ? fs.readFileSync(srcPath, "utf8") : "";

/* --------------------------------------- part 1: definitions reach the build */
const appSrc = fs.readFileSync(path.join(SRC, "assets", "js", "app.js"), "utf8");
const blockRe = /\/\* ([A-Z][A-Z0-9_-]*):START \*\//g;
const blocks = [];
let m;
while ((m = blockRe.exec(appSrc)) !== null) {
  const name = m[1];
  const end = appSrc.indexOf(`/* ${name}:END */`, m.index);
  if (end === -1) continue;
  blocks.push({ name, text: appSrc.slice(m.index, end) });
}
ok(blocks.length > 0, `marker blocks found in source app.js (${blocks.map((b) => b.name).join(", ")})`);

const definedInBuild = (decl) => {
  if (decl.kind === "var") return new RegExp(`(?:var|let|const)\\s+${decl.name}\\s*=`).test(builtSrc);
  return new RegExp(`function\\s+${decl.name}\\s*\\(`).test(builtSrc);
};
for (const b of blocks) {
  /* The block's own top level = the shallowest declaration indent inside it. Names declared
     deeper are the block's internals; the contract is the shallow set other code reads. */
  const decls = [];
  for (const line of b.text.split("\n")) {
    const d = line.match(/^(\s*)(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=/);
    const f = line.match(/^(\s*)function\s+([A-Za-z_$][\w$]*)\s*\(/);
    if (d) decls.push({ indent: d[1].length, name: d[2], kind: "var" });
    else if (f) decls.push({ indent: f[1].length, name: f[2], kind: "fn" });
  }
  const minIndent = decls.length ? Math.min(...decls.map((d) => d.indent)) : null;
  const top = decls.filter((d) => d.indent === minIndent);
  ok(top.length > 0, `${b.name}: top-level names readable from the block (${top.map((d) => d.name).join(", ") || "NONE"})`);
  for (const d of top) ok(definedInBuild(d), `${b.name}: ${d.name} is defined in the built bundle's text`);
}

/* --------------------------------------------- part 2: the two panes paint */
if (!DEFINITIONS_ONLY) {
  const { chromium } = await import("playwright");
  /* The port is the gate's own unless BUNDLE_GATE_PORT names another — several
     worktrees share this machine, and a rig already listening on the gate's port
     is a collision, not a failure of the site. */
  const PORT = Number(process.env.BUNDLE_GATE_PORT || 8899);
  const SITE = `http://localhost:${PORT}`;
  const MEMBER = "director@wisc.edu", MEMBER_PW = "local-demo-1";
  fs.mkdirSync(SHOTS, { recursive: true });

  const rigEnv = { ...process.env, PORT: String(PORT) };
  for (const k of Object.keys(rigEnv)) if (/^(AUTH0_|GOOGLE_SIGNIN_|TURNSTILE_)/.test(k)) delete rigEnv[k];
  const rig = spawn("node", [path.join(HERE, "dev.mjs"), "--seed", "--no-build"], {
    cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], env: rigEnv,
  });
  let rigLog = "";
  rig.stdout.on("data", (d) => { rigLog += d; });
  rig.stderr.on("data", (d) => { rigLog += d; });
  try {
    for (let i = 0; i < 600 && !/the site is at/.test(rigLog); i++) await new Promise((r) => setTimeout(r, 250));
    if (!/the site is at/.test(rigLog)) throw new Error("the local rig did not start:\n" + rigLog.slice(-1200));

    async function post(action, body, cookie) {
      const res = await fetch(`${SITE}/api`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) });
      const set = res.headers.get("set-cookie") || "";
      return { out: await res.json(), cookie: set ? set.split(";")[0] : "" };
    }
    const first = await post("login", { username: MEMBER, password: MEMBER_PW }, "");
    let cookie = first.cookie;
    /* CF-5's remedy, taken the way the suites take it (suite_safetyexit.mjs):
       the seeded admin signs in on a starting password, and until the remedy
       every data action - the boot call included - answers "choose your own
       password first", so the panes below would paint the load-error card
       instead of their lists. next = current clears the mark and keeps the
       password this gate signs in with everywhere else. The notice pair is
       allowlisted under the password gate, so the order against the notice
       acceptance below is not load-bearing; the remedy's own answer IS
       checked, so a failed remedy fails here rather than at the panes. */
    if (first.out && first.out.user && first.out.user.mustChange) {
      const rem = await post("changePassword", { current: MEMBER_PW, next: MEMBER_PW }, cookie);
      if (rem.cookie) cookie = rem.cookie;
      ok(rem.out && rem.out.ok, "the password remedy answers for the seeded admin");
    }
    const st = await post("noticeState", {}, cookie);
    if (st.out && st.out.outstanding) { const a = await post("acceptNotice", {}, cookie); if (a.cookie) cookie = a.cookie; }

    /* EXPOSURE FIX 1 (30 November 2026): the gate itself, over HTTP against this rig —
       the same handler Netlify runs. No cookie: refused. The login above's cookie: the
       script answers. An encoded variant of the address, and a POST with no cookie:
       never the script. */
    const noCookie = await fetch(`${SITE}/assets/js/app.js`);
    ok(noCookie.status === 403, `the application script refuses a stranger (${noCookie.status})`);
    const withCookie = await fetch(`${SITE}/assets/js/app.js`, { headers: { cookie } });
    ok(withCookie.status === 200, `the application script answers a live session (${withCookie.status})`);
    const encoded = await fetch(`${SITE}/assets/js/%61pp.js`);
    ok(encoded.status !== 200, `an encoded variant of the address does not answer (${encoded.status})`);
    const postProbe = await fetch(`${SITE}/assets/js/app.js`, { method: "POST" });
    ok(postProbe.status === 403, `a POST with no session is refused (${postProbe.status})`);

    const browser = await chromium.launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));

      await page.goto(`${SITE}/#/signin`, { waitUntil: "networkidle" });
      await page.waitForSelector("#f-signin", { timeout: 15000 });
      await page.waitForFunction(() => document.getElementById("f-signin")?.getAttribute("data-mode") === "email", null, { timeout: 15000 });
      await page.fill("#in-user", MEMBER);
      await page.click("#btn-signin");
      await page.waitForFunction(() => document.getElementById("f-signin")?.getAttribute("data-mode") === "password", null, { timeout: 15000 });
      await page.fill("#in-pass", MEMBER_PW);
      await page.click("#btn-signin");
      await page.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 20000 });
      const notNow = page.getByRole("button", { name: "Not Now" });
      if (await notNow.count()) await notNow.first().click().catch(() => {});
      ok(true, "signed in as the seeded super admin");

      /* Email Templates: the pane whose renderer reads the registry inside its own
         innerHTML string — the exact throw the missing block caused. */
      pageErrors.length = 0;
      await page.goto(`${SITE}/#/admin/mailtemplates`, { waitUntil: "networkidle" });
      await page.waitForSelector("#mc-tpl-kind", { timeout: 20000 });
      const tplCount = await page.locator("#mc-tpl-kind option").count();
      ok(tplCount >= 27, `Email Templates paints its kind list (${tplCount} kinds)`);
      const tplHasPasskey = await page.locator('#mc-tpl-kind option[value="passkey_note"]').count();
      ok(tplHasPasskey === 1, "Email Templates offers passkey_note");
      const tplHasPub = await page.locator('#mc-tpl-kind option[value="pub_notify"]').count();
      ok(tplHasPub === 1, "Email Templates offers pub_notify (the registry's newest kind)");
      await page.waitForFunction(() => (document.getElementById("mc-tpl-edit")?.children.length || 0) > 0, null, { timeout: 20000 }).catch(() => {});
      const tplEdit = await page.evaluate(() => (document.getElementById("mc-tpl-edit")?.children.length || 0));
      ok(tplEdit > 0, "Email Templates loads the first kind's editor");
      ok(!pageErrors.some((e) => /MAIL_KIND|mailKind/.test(e)), "Email Templates raises no registry error" + (pageErrors.length ? ` (saw: ${pageErrors.join(" | ")})` : ""));
      await page.locator(".mc-templates-card").screenshot({ path: path.join(SHOTS, "bundle-gate-mailtemplates.png") });

      /* Mail Activity: its kind filter is built from the same globals before its
         innerHTML assignment — the second pane on the exact failing path. */
      pageErrors.length = 0;
      await page.goto(`${SITE}/#/admin/mailactivity`, { waitUntil: "networkidle" });
      await page.waitForSelector("#mc-kind", { timeout: 20000 });
      const actCount = await page.locator("#mc-kind option").count();
      ok(actCount >= 28, `Mail Activity paints its kind filter (${actCount} options: all kinds, families, kinds)`);
      const actHasPasskey = await page.locator('#mc-kind option[value="passkey_note"]').count();
      ok(actHasPasskey === 1, "Mail Activity offers passkey_note in its kind filter");
      const actHasPub = await page.locator('#mc-kind option[value="pub_notify"]').count();
      ok(actHasPub === 1, "Mail Activity offers pub_notify in its kind filter");
      ok(!pageErrors.some((e) => /MAIL_KIND|mailKind/.test(e)), "Mail Activity raises no registry error" + (pageErrors.length ? ` (saw: ${pageErrors.join(" | ")})` : ""));
      await page.locator("#mc-kind").locator("xpath=ancestor::div[contains(@class,'card')][1]").screenshot({ path: path.join(SHOTS, "bundle-gate-mailactivity.png") });
    } finally {
      await browser.close();
    }
  } catch (e) {
    ok(false, "the render half ran (" + String(e.message).slice(0, 200) + ")");
  } finally {
    rig.kill();
  }
}

const passed = results.filter((r) => r[0]).length;
console.log(`\n${passed} passed, ${results.length - passed} failed`);
process.exit(results.length - passed ? 1 : 0);
