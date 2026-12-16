#!/usr/bin/env node
/* ops/override_keys.mjs — IMP-1, 11 August 2026.
 *
 * WHY THIS EXISTS. Directors edit wording straight on the live site. Every edit that lands on
 * a spot the code did not hand an explicit key (ed()/edt()/edb()/edf()) gets one minted at
 * runtime by autoStamp() in repo/assets/js/app.js:
 *
 *     "auto:" + route + ":" + parts.join(">")     (see autoKey(), app.js ~L8526)
 *
 * `parts` is the tag-name path from #view down, each segment suffixed with its nth-of-type
 * index. THE KEY IS A DOM PATH. The front-end rebuild (REBUILD/00-ARCHITECTURE.md, decision B)
 * changes every DOM path on every route, which orphans every auto: override silently — the
 * stored text stays in the KV store, simply stops applying, and nothing says so.
 *
 * Nicholas's ruling (recorded in REBUILD/00-ARCHITECTURE.md, decision B): export every
 * override key against the CURRENT front end first, then give every spot a permanent key. This
 * script is the export half. It must run against the CURRENT preview, because once the rebuild
 * starts these DOM shapes are gone and the mapping is unrecoverable.
 *
 * WHAT "BUILT-IN TEXT" MEANS HERE, AND WHY READING THE DOM IS SAFE FOR IT.
 * autoStamp() never re-renders text from the override store — it stamps `data-edit` onto
 * elements a normal render pass already built, using whatever text is already sitting in them.
 * A LATER step (editor.js's EDIT_LAYER.rescan() -> applyAll() -> applyText()) COULD overwrite an
 * element's innerHTML with a stored override for its key, and if this preview's demo store held
 * an override under one of these auto: keys, this script would be looking at the OVERRIDDEN
 * text, not the built-in — so this cannot be assumed, it has to be checked. It was checked
 * directly against this build: the Mock's demo fixture seeds `overrides: { text: {}, ... }`
 * (repo/assets/js/app.js, the ROSTER/overrides seed block, ~line 3124) — the text bucket is
 * EMPTY at load. `applyAll()`'s `each(d.text, applyText)` only visits keys present in that
 * bucket, so with it empty, applyText() never runs for anything and every element's rendered
 * text is exactly what the render function put there — which is what editor.js's own
 * snapshotOriginals() calls the "original" the first time it sees a key. This script never
 * types into a field or calls a save action, so that stays true for the whole run: the DOM text
 * read here IS the built-in, not by convention but because nothing in this run's session ever
 * had anything else to show. (copyedits2.md, a *documentation* file of a director's past edits
 * on the LIVE site, holds nine already-recorded `auto:` overrides — that is real production
 * data this preview's Mock never sees, since the Mock is a from-scratch demo fixture. The
 * production overrides are exactly what a migration will later need to re-key against the
 * `route`+`builtinText` this script records — which is the whole point of exporting the current
 * built-in text now, before the paths that mean anything change.)
 *
 * ROUTE DERIVATION — every source is code, not a hand list, per the brief:
 *   1. The `ROUTES` array literal in each of gates/ux3.mjs, gates/rules.mjs,
 *      gates/editable.mjs — parsed out of the source text (bracket/string/comment-aware scan,
 *      then evaluated as a plain array literal) rather than imported, because these files launch
 *      a browser and drive one at module-load time; importing one would run it.
 *      CORRECTED 12 November 2026 (V25/V26, SWP-35): this list also named gates/spacing.mjs,
 *      which the repository cut removed on 18 August 2026 (b16c67a). parseGateRoutes read it
 *      unconditionally, so the export threw on the missing file and could not run at all.
 *   2. `#/module/<id>` for every entry in repo/modules/registry.json's `modules` array.
 *   3. `#/admin/<id>` for every entry in ADMIN_PANES (repo/assets/js/app.js), same
 *      parse-not-import approach. The one hidden, parameterised pane ("person") is visited as
 *      `#/admin/person/blairholl@wisc.edu` — the fixture email all four gate files already use
 *      for exactly this pane, reused rather than invented.
 * A small number of entries in the gates' ROUTES arrays are not addresses at all — ux3.mjs's own
 * `go()` documents them as UI-driven STATES reached at an address already in the list under a
 * different label (`quiz:overview`, `quiz:payroll`, `events:empty`, `resources:filtered`,
 * `resources:empty`). autoStamp()'s key embeds `location.hash`, not in-page state, so visiting
 * these as literal hashes would either do nothing or 404; they are recorded as excluded, by
 * name, in both the JSON and the report, never silently dropped.
 *
 * WHETHER EDIT MODE IS LOAD-BEARING FOR THE STAMP — checked, not assumed, because the brief
 * says to enter it and the code says otherwise. route() (app.js ~L8161) calls autoStamp()
 * UNCONDITIONALLY on every navigation, signed in or not, editing or not — it is not gated on
 * EDIT_LAYER.editing() anywhere. gates/_probe_keymerge.mjs and REBUILD/06-ADMIN-MODULES.md's own
 * 384-key measurement both read data-edit attributes without ever clicking #btn-edit. This
 * script still enters edit mode on every route, exactly as briefed — it costs one extra
 * click-and-poll per route and is the documented, established pattern (see #btn-edit across
 * ops/_probe_*.mjs) — but BECAUSE stamping does not actually depend on it, a script that failed
 * to verify engagement and extracted anyway would not fail loudly: it would find real keys and
 * report a plausible, WRONG success. So engagement is verified before every extraction, and a
 * failure to engage is a hard FAILED for that route with extraction never attempted — see
 * ensureEditMode() / the OK_BREAK_ROUTE calibration hook exercised in verification.
 *
 * USAGE
 *   node ops/override_keys.mjs
 *   BSI_ROOT=/path/to/package node ops/override_keys.mjs
 *   OK_ROUTES='#/home,#/admin' node ops/override_keys.mjs        # override the derived list, smoke-test only
 *   OK_LIMIT=5 node ops/override_keys.mjs                        # cap route count, smoke-test only
 *   OK_BREAK_ROUTE='#/home' node ops/override_keys.mjs           # calibration: force one route's
 *                                                                 # edit-mode engagement to fail,
 *                                                                 # to prove FAILED != zero keys
 *
 * RESULT IS STDOUT, same convention as every ops/_probe_*.mjs and gates/*.mjs in this repo:
 * read what it prints. Ends with one verdict line.
 */

import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
/* The real adminRoutes, handed to the evaluated ROUTES arrays below: since the route-list
   unification (gates/routelist.mjs) the gate files spread ...adminRoutes() into their lists,
   so a bare evaluation throws ReferenceError. routelist.mjs is a pure reader of
   gates/routes.json — importing it runs nothing. */
import { adminRoutes } from "../gates/routelist.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, "..");
const GATES_DIR = join(ROOT, "gates");
const APP_JS = join(ROOT, "repo", "assets", "js", "app.js");
const REGISTRY_JSON = join(ROOT, "repo", "modules", "registry.json");
const PREVIEW = join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const OUT_DIR = join(ROOT, "REBUILD");
const OUT_JSON = join(OUT_DIR, "override-key-map.json");
const OUT_MD = join(OUT_DIR, "override-key-report.md");

const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

const SUPER_USER = process.env.OK_USER || "director@wisc.edu";   /* tier "super", mustChange:false — app.js ~L3079 */
const SUPER_PASS = process.env.OK_PASS || "654321";
const DEMO_PERSON_EMAIL = "blairholl@wisc.edu";                  /* the #/admin/person fixture all four gate files use */
const BREAK_ROUTE = process.env.OK_BREAK_ROUTE || "";             /* calibration only, see header */
const RECYCLE_EVERY = 60;                                         /* same threshold gates/ux3.mjs calibrated against real crashes */

const t0 = Date.now();
const findings = [];
const finding = (msg) => { findings.push(msg); console.log("  FINDING  " + msg); };
const section = (s) => console.log("\n" + s + "\n" + "-".repeat(74));

/* ============================================================ 1. ROUTE DERIVATION ========= */

/* Pulls the top-level `[...]` array literal that starts right after `marker` out of `src`,
 * tracking bracket depth while skipping over string literals and comments so a stray `[`/`]`/`/`
 * inside a quoted route or a prose comment can never desync the scan. Returns the array literal
 * TEXT (including its own brackets), not a parsed value — parsing happens in a sandboxed
 * `new Function`, one call site per caller, so each caller can supply exactly the stub globals
 * its literal actually calls (ADMIN_PANES calls edt(); the ROUTES arrays call nothing). */
function extractBalancedArray(src, marker) {
  const at = src.indexOf(marker);
  if (at === -1) throw new Error("marker not found: " + JSON.stringify(marker));
  const start = at + marker.length - 1; /* marker itself ends in "[" */
  if (src[start] !== "[") throw new Error("marker did not end at '[': " + JSON.stringify(marker));
  let depth = 0, i = start, inStr = null, inLine = false, inBlock = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inLine) { if (c === "\n") inLine = false; continue; }
    if (inBlock) { if (c === "*" && src[i + 1] === "/") { inBlock = false; i++; } continue; }
    if (inStr) {
      if (c === "\\") { i++; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === "/" && src[i + 1] === "/") { inLine = true; i++; continue; }
    if (c === "/" && src[i + 1] === "*") { inBlock = true; i++; continue; }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "[") depth++;
    else if (c === "]") { depth--; if (depth === 0) { i++; break; } }
  }
  if (depth !== 0) throw new Error("never found the matching ']' for: " + JSON.stringify(marker));
  return src.slice(start, i);
}

function parseGateRoutes(filename) {
  const src = readFileSync(join(GATES_DIR, filename), "utf8");
  const arrText = extractBalancedArray(src, "const ROUTES = [");
  const arr = new Function("adminRoutes", "return " + arrText)(adminRoutes);
  if (!Array.isArray(arr)) throw new Error(`gates/${filename}: ROUTES did not evaluate to an array`);
  return arr;
}

function parseAdminPanes() {
  const src = readFileSync(APP_JS, "utf8");
  const arrText = extractBalancedArray(src, "var ADMIN_PANES = [");
  const stubEdt = (key, def) => def; /* only .id/.group/.superOnly/.hidden/.route are read below */
  const arr = new Function("edt", "return " + arrText)(stubEdt);
  if (!Array.isArray(arr)) throw new Error("app.js: ADMIN_PANES did not evaluate to an array");
  return arr;
}

function parseRegistryModules() {
  const reg = JSON.parse(readFileSync(REGISTRY_JSON, "utf8"));
  if (!Array.isArray(reg.modules)) throw new Error("registry.json: .modules is not an array");
  return reg.modules;
}

function deriveRoutes() {
  const order = [];                 /* nominal routes, first-seen order */
  const sources = new Map();        /* nominal route -> Set(source tags) */
  const excludedPseudo = [];        /* non-"#/" entries found in gate ROUTES arrays */

  const add = (route, tag) => {
    if (!sources.has(route)) { sources.set(route, new Set()); order.push(route); }
    sources.get(route).add(tag);
  };

  const GATE_FILES = ["ux3.mjs", "rules.mjs", "editable.mjs"];
  const gateCounts = {};
  for (const f of GATE_FILES) {
    const arr = parseGateRoutes(f);
    gateCounts[f] = arr.length;
    for (const r of arr) {
      if (typeof r !== "string" || !r.startsWith("#/")) { excludedPseudo.push({ value: r, from: "gates/" + f }); continue; }
      add(r, "gates/" + f);
    }
  }

  const modules = parseRegistryModules();
  for (const m of modules) add("#/module/" + m.id, "registry:" + m.id);

  const panes = parseAdminPanes();
  for (const p of panes) {
    if (!p || !p.id) continue;
    if (p.id === "person") { add("#/admin/person/" + DEMO_PERSON_EMAIL, "adminpane:person"); continue; }
    add("#/admin/" + p.id, "adminpane:" + p.id + (p.route ? " (signpost -> " + p.route + ")" : ""));
  }

  return {
    order, sources, excludedPseudo,
    counts: { gates: gateCounts, moduleCount: modules.length, paneCount: panes.length },
  };
}

/* ============================================================ 2. SMALL HELPERS ============ */

function normalizeWs(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
function sha256(s) { return createHash("sha256").update(String(s), "utf8").digest("hex"); }

async function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`TIMEOUT ${ms}ms — ${label}`)), ms); });
  try { return await Promise.race([promise, timeout]); }
  finally { clearTimeout(timer); }
}

/* ============================================================ 3. BROWSER DRIVING =========== */

async function openSession(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e && e.message || e).slice(0, 300)));
  await page.goto("file://" + PREVIEW, { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector("#in-user", { timeout: 20000 });
  await page.fill("#in-user", SUPER_USER);
  await page.fill("#in-pass", SUPER_PASS);
  await page.click("#btn-signin");
  await page.waitForTimeout(2200);
  if (await page.$("#spot-ov:not(.hide)")) { await page.click("#spot-skip").catch(() => {}); await page.waitForTimeout(400); }
  const ok = await page.evaluate((u) => {
    try {
      const raw = sessionStorage.getItem("bsi_session") || localStorage.getItem("bsi_session");
      const s = raw ? JSON.parse(raw) : null;
      return !!(s && s.user && (s.user.tier === "super") && (s.user.username || "").toLowerCase() === u.toLowerCase());
    } catch (e) { return false; }
  }, SUPER_USER);
  if (!ok) throw new Error(`sign-in did not produce a super-admin session for ${SUPER_USER}`);
  return { ctx, page, errs };
}

/* Sets location.hash and waits for it to STOP moving before returning — a route can forward
 * itself (e.g. #/module/resources -> #/resources, app.js ~L8036) and the address is only
 * meaningful once it has settled. Then one fixed render settle: autoStampRun() runs synchronously
 * inside route(), so this is not waiting on the stamp itself, only on whatever async data-fetch
 * a heavier route (compliance, resources) may still have in flight. */
async function navigateAndSettle(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  let last = null, stableSince = 0;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const cur = await page.evaluate(() => location.hash);
    if (cur === last) { stableSince += 120; if (stableSince >= 360) break; }
    else { last = cur; stableSince = 0; }
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(900);
  return last;
}

/* Verifies edit mode is engaged (body.el-editing), entering it if needed. `forceSkipClick` is
 * the calibration-only path (OK_BREAK_ROUTE): it forces edit mode OFF and deliberately never
 * clicks #btn-edit, so the caller can confirm this function correctly reports non-engagement
 * rather than silently letting extraction run on a route where entry was never proven. */
async function ensureEditMode(page, { forceSkipClick = false } = {}) {
  if (forceSkipClick) {
    await page.evaluate(() => { try { if (window.EDIT_LAYER && EDIT_LAYER.editing && EDIT_LAYER.editing()) EDIT_LAYER.exit(); } catch (e) {} });
    await page.waitForTimeout(300);
    return page.evaluate(() => document.body.classList.contains("el-editing"));
  }
  const already = await page.evaluate(() => document.body.classList.contains("el-editing"));
  if (already) return true;
  const clicked = await page.evaluate(() => {
    const b = document.getElementById("btn-edit");
    if (!b || b.classList.contains("hide")) return false;
    b.click();
    return true;
  });
  if (!clicked) return false;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (await page.evaluate(() => document.body.classList.contains("el-editing"))) return true;
    await page.waitForTimeout(150);
  }
  return false;
}

/* The extraction itself. Scoped to #view (auto keys are never stamped outside it — AUTO_SEL
 * is queried from $view, app.js ~L8573). For each element: its own auto: key, tag, the built-in
 * text (see header for why this is safe to read straight off the DOM in this run), and the
 * nearest ancestor — if any — that itself carries a data-edit attribute. (By construction,
 * autoStampRun() never stamps an element that has a data-edit ancestor at all — `el.closest(
 * "[data-edit]")` skips it, app.js ~L8576 — so this is expected to read null throughout; it is
 * computed and recorded rather than assumed, in case that invariant ever has an exception this
 * script did not reason through.) */
async function extractAutoKeys(page) {
  return page.evaluate(() => {
    const view = document.getElementById("view");
    if (!view) return { error: "no #view element in the DOM" };
    const els = Array.from(view.querySelectorAll('[data-edit^="auto:"]'));
    return {
      ok: true,
      totalStampedInView: view.querySelectorAll("[data-edit]").length,
      items: els.map((el) => {
        let ancestorKey = null, p = el.parentElement;
        while (p && p !== view) {
          if (p.hasAttribute("data-edit")) { ancestorKey = p.getAttribute("data-edit"); break; }
          p = p.parentElement;
        }
        return {
          key: el.getAttribute("data-edit"),
          tag: el.tagName.toLowerCase(),
          builtinText: (el.textContent || "").trim(),
          ancestorKey,
        };
      }),
    };
  });
}

/* ============================================================ 4. MAIN ====================== */

async function main() {
  section("ROUTE DERIVATION");
  const derived = deriveRoutes();
  console.log(`  gates/ux3.mjs ROUTES: ${derived.counts.gates["ux3.mjs"]} entries`);
  console.log(`  gates/rules.mjs ROUTES: ${derived.counts.gates["rules.mjs"]} entries`);
  console.log(`  gates/editable.mjs ROUTES: ${derived.counts.gates["editable.mjs"]} entries`);
  console.log(`  repo/modules/registry.json modules: ${derived.counts.moduleCount}`);
  console.log(`  ADMIN_PANES (app.js): ${derived.counts.paneCount}`);
  if (derived.excludedPseudo.length) {
    console.log(`  EXCLUDED (not a "#/" address — a UI-driven state ux3.mjs's own go() reaches at an\n` +
                `  address already in this list, under a different label; autoStamp()'s key embeds\n` +
                `  location.hash, not in-page state, so visiting these as literal hashes is meaningless):`);
    derived.excludedPseudo.forEach((x) => console.log(`    - ${JSON.stringify(x.value)}  (from ${x.from})`));
  }
  console.log(`  UNION: ${derived.order.length} distinct nominal routes to visit`);

  /* Calibration-only narrowing, same shape as gates/spacing.mjs's BSI_SPACING_ROUTES: nothing
     sets these in a normal run, so an ordinary invocation is unaffected. OK_ROUTES replaces the
     derived list outright (for a fast, targeted smoke test); OK_LIMIT truncates it. Both print
     loudly so a narrowed run can never be mistaken for the real export. */
  if (process.env.OK_ROUTES) {
    const forced = process.env.OK_ROUTES.split(",").map((s) => s.trim()).filter(Boolean);
    derived.order = forced;
    derived.sources = new Map(forced.map((r) => [r, new Set(["OK_ROUTES override"])]));
    console.log(`  OK_ROUTES OVERRIDE — narrowed to ${forced.length} route(s): ${forced.join(", ")}`);
  } else if (process.env.OK_LIMIT) {
    const n = Number(process.env.OK_LIMIT);
    if (Number.isFinite(n) && n > 0 && n < derived.order.length) {
      derived.order = derived.order.slice(0, n);
      console.log(`  OK_LIMIT OVERRIDE — narrowed to the first ${n} route(s)`);
    }
  }

  let previewStat;
  try { previewStat = readFileSync(PREVIEW); } catch (e) { throw new Error(`cannot read preview: ${e.message}`); }
  const previewBytes = previewStat.length;
  const previewSha256 = sha256(previewStat);
  console.log(`\n  preview: ${PREVIEW}`);
  console.log(`  previewBytes=${previewBytes}  previewSha256=${previewSha256.slice(0, 16)}…`);
  if (BREAK_ROUTE) console.log(`\n  CALIBRATION MODE: OK_BREAK_ROUTE=${BREAK_ROUTE} — edit mode will be forced OFF on that one route.`);

  section("DRIVING THE PREVIEW");
  const browser = await chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox"] });
  let session;
  try { session = await withTimeout(openSession(browser), 60000, "initial sign-in"); }
  catch (e) {
    finding(`sign-in never took: ${e.message}`);
    await browser.close();
    return { fatal: true, findings, derived, previewBytes, previewSha256 };
  }
  console.log(`  signed in as ${SUPER_USER}`);

  const visits = [];            /* one record per nominal route attempted */
  const entriesByKey = new Map(); /* deduped global key -> entry */
  let navCount = 0;

  for (let idx = 0; idx < derived.order.length; idx++) {
    const route = derived.order[idx];
    const label = `[${idx + 1}/${derived.order.length}] ${route}`;
    const rec = { nominal: route, sources: Array.from(derived.sources.get(route)), status: "pending" };

    if (++navCount % RECYCLE_EVERY === 0) {
      try {
        const carried = session.errs.slice();
        await session.ctx.close().catch(() => {});
        session = await withTimeout(openSession(browser), 60000, "recycled sign-in");
        session.errs.push(...carried);
        console.log(`  … context recycled after ${navCount} navigations`);
      } catch (e) { finding(`context recycle failed at nav ${navCount}: ${e.message}`); }
    }

    try {
      const landed = await withTimeout(navigateAndSettle(session.page, route), 20000, `navigate to ${route}`);
      rec.landedHash = landed;
      if (landed !== route) rec.forwarded = true;

      const forceBreak = BREAK_ROUTE && route === BREAK_ROUTE;
      const engaged = await withTimeout(ensureEditMode(session.page, { forceSkipClick: forceBreak }), 8000, `enter edit mode on ${route}`);
      rec.editEngaged = engaged;
      if (!engaged) {
        rec.status = "FAILED";
        rec.reason = forceBreak
          ? "CALIBRATION: edit mode deliberately forced off (OK_BREAK_ROUTE) — proving this is reported as FAILED, not as zero keys"
          : "edit mode did not engage — body.el-editing never appeared after clicking #btn-edit";
        console.log(`  ${label} -> FAILED (${rec.reason})`);
        visits.push(rec);
        continue;
      }

      const data = await withTimeout(extractAutoKeys(session.page), 20000, `extract auto keys on ${route}`);
      if (data.error) throw new Error(data.error);

      rec.status = "OK";
      rec.keyCountThisVisit = data.items.length;
      rec.totalStampedThisVisit = data.totalStampedInView;
      console.log(`  ${label} -> OK, ${data.items.length} auto key(s)${rec.forwarded ? `  (forwarded to ${landed})` : ""}`);

      for (const item of data.items) {
        if (!item.key || !item.key.startsWith("auto:")) { finding(`${route}: an element matched [data-edit^="auto:"] but its key reads ${JSON.stringify(item.key)} — skipped`); continue; }
        const afterAuto = item.key.slice(5);
        const sep = afterAuto.indexOf(":");
        if (sep === -1) { finding(`${route}: auto key has no second ":" — ${JSON.stringify(item.key)} — skipped`); continue; }
        const routeStr = afterAuto.slice(0, sep);
        const tagPath = afterAuto.slice(sep + 1);
        const entry = {
          key: item.key,
          route: routeStr,
          tagPath,
          builtinText: item.builtinText,
          textHash: sha256(normalizeWs(item.builtinText)),
          tag: item.tag,
          ancestorKey: item.ancestorKey,
        };
        const prior = entriesByKey.get(item.key);
        if (prior) {
          if (prior.builtinText !== entry.builtinText) {
            finding(`UNSTABLE KEY within this run: ${item.key} — builtinText differed between sightings ("${prior.builtinText.slice(0, 60)}" vs "${entry.builtinText.slice(0, 60)}")`);
          }
          prior.seenVia = prior.seenVia || [prior._firstNominal];
          prior.seenVia.push(route);
        } else {
          entry._firstNominal = route;
          entriesByKey.set(item.key, entry);
        }
      }
    } catch (e) {
      rec.status = "FAILED";
      rec.reason = String(e && e.message || e).slice(0, 300);
      console.log(`  ${label} -> FAILED (${rec.reason})`);
      finding(`${route}: ${rec.reason}`);
      if (/crash|closed|disconnected|Target page/i.test(rec.reason)) {
        try {
          const carried = session.errs.slice();
          await session.ctx.close().catch(() => {});
          session = await withTimeout(openSession(browser), 60000, "post-crash recovery sign-in");
          session.errs.push(...carried);
          console.log(`  … recovered a fresh context after a crash-like failure on ${route}`);
        } catch (e2) { finding(`could not recover a fresh context after ${route}: ${e2.message}`); }
      }
    }
    visits.push(rec);
  }

  const pageErrs = session.errs.slice();
  await browser.close();

  return { fatal: false, findings, derived, previewBytes, previewSha256, visits, entriesByKey, pageErrs };
}

/* ============================================================ 5. REPORTING ================== */

function buildOutputs(result) {
  const { derived, previewBytes, previewSha256, visits, entriesByKey } = result;

  const entries = Array.from(entriesByKey.values())
    .map((e) => ({ key: e.key, route: e.route, tagPath: e.tagPath, builtinText: e.builtinText, textHash: e.textHash, tag: e.tag, ancestorKey: e.ancestorKey }))
    .sort((a, b) => (a.route < b.route ? -1 : a.route > b.route ? 1 : (a.tagPath < b.tagPath ? -1 : a.tagPath > b.tagPath ? 1 : 0)));

  const perRoute = new Map(); /* canonical route -> entries[] */
  entries.forEach((e) => { if (!perRoute.has(e.route)) perRoute.set(e.route, []); perRoute.get(e.route).push(e); });

  const dupGroups = []; /* { route, textHash, count, keys[] } */
  let dupEntryTotal = 0;
  for (const [route, list] of perRoute) {
    const byHash = new Map();
    list.forEach((e) => { if (!byHash.has(e.textHash)) byHash.set(e.textHash, []); byHash.get(e.textHash).push(e); });
    for (const [hash, group] of byHash) {
      if (group.length > 1) { dupGroups.push({ route, textHash: hash, count: group.length, keys: group.map((g) => g.key) }); dupEntryTotal += group.length; }
    }
  }

  const okVisits = visits.filter((v) => v.status === "OK");
  const failedVisits = visits.filter((v) => v.status === "FAILED");
  const zeroVisits = okVisits.filter((v) => v.keyCountThisVisit === 0);

  const json = {
    generatedFrom: relative(ROOT, PREVIEW),
    previewBytes,
    previewSha256,
    routeCount: derived.order.length,
    entries,
  };

  const perRouteSorted = Array.from(perRoute.entries()).map(([route, list]) => ({ route, count: list.length })).sort((a, b) => b.count - a.count);

  const md = [];
  md.push(`# Override key export — REBUILD/override-key-map.json`);
  md.push("");
  md.push(`Generated ${new Date().toISOString()} by \`ops/override_keys.mjs\`, against \`${relative(ROOT, PREVIEW)}\`.`);
  md.push("");
  md.push(`- **Distinct \`auto:\` keys recorded:** ${entries.length} (prior spot-measurement, 11 Aug 2026, REBUILD/06-ADMIN-MODULES.md §7.2: 384 across 46 routes)`);
  md.push(`- **Nominal routes visited:** ${derived.order.length}`);
  md.push(`- **Routes OK:** ${okVisits.length}   **Routes FAILED:** ${failedVisits.length}   **Routes with zero keys (OK, genuinely empty):** ${zeroVisits.length}`);
  md.push(`- **Duplicate-\`textHash\`-within-same-route groups:** ${dupGroups.length} (covering ${dupEntryTotal} entries — these cannot be resolved by text match alone and need \`tagPath\` as a tiebreak)`);
  md.push(`- preview: ${previewBytes} bytes, sha256 ${previewSha256}`);
  md.push("");
  md.push(`## How the route list was derived`);
  md.push("");
  md.push(`Union of three code-derived sources (never hand-listed):`);
  md.push(`1. The \`ROUTES\` array literal in \`gates/ux3.mjs\`, \`gates/rules.mjs\`, \`gates/editable.mjs\` — ` +
    `${derived.counts.gates["ux3.mjs"]}/${derived.counts.gates["rules.mjs"]}/${derived.counts.gates["editable.mjs"]} entries respectively, parsed out of the source text.`);
  md.push(`2. \`#/module/<id>\` for every one of the ${derived.counts.moduleCount} entries in \`repo/modules/registry.json\`'s \`modules\` array (every id, including the three \`status:"soon"\` stubs and the one external link — visited regardless, so a zero there is on the record rather than assumed).`);
  md.push(`3. \`#/admin/<id>\` for every one of the ${derived.counts.paneCount} entries in \`ADMIN_PANES\` (\`repo/assets/js/app.js\`). The hidden, parameterised \`person\` pane is visited as \`#/admin/person/${DEMO_PERSON_EMAIL}\`.`);
  md.push("");
  if (derived.excludedPseudo.length) {
    md.push(`**Excluded — not real addresses.** ux3.mjs's own \`go()\` documents these as UI-driven states reached at an address already covered above, under a different label:`);
    derived.excludedPseudo.forEach((x) => md.push(`- \`${x.value}\` (from ${x.from})`));
    md.push("");
  }
  md.push(`## Keys per route, descending`);
  md.push("");
  md.push(`| Route | auto: keys |`);
  md.push(`|---|---:|`);
  perRouteSorted.forEach((r) => md.push(`| #/${r.route} | ${r.count} |`));
  md.push("");
  md.push(`## Duplicate textHash within the same route`);
  md.push("");
  if (!dupGroups.length) {
    md.push(`None. Every entry's normalised built-in text is unique within its own route.`);
  } else {
    md.push(`${dupGroups.length} group(s), ${dupEntryTotal} entries total — a text-match-only migration cannot place these; it needs \`tagPath\` as a tiebreak.`);
    md.push("");
    md.push(`| Route | textHash | keys sharing it |`);
    md.push(`|---|---|---|`);
    dupGroups.sort((a, b) => b.count - a.count).forEach((g) => md.push(`| #/${g.route} | ${g.textHash.slice(0, 12)}… | ${g.keys.map((k) => "\`" + k + "\`").join(", ")} |`));
  }
  md.push("");
  md.push(`## Routes that produced zero \`auto:\` keys (edit mode confirmed engaged — a genuine zero, not a failure)`);
  md.push("");
  if (!zeroVisits.length) {
    md.push(`None.`);
  } else {
    zeroVisits.forEach((v) => {
      const totalStamped = v.totalStampedThisVisit;
      const why = totalStamped === 0
        ? "nothing at all is stamped on this route (no data-edit of any kind in #view — check the route actually rendered content)"
        : `${totalStamped} element(s) carry an EXPLICIT (non-auto) data-edit key here; nothing on this route fell through to the auto-stamper`;
      md.push(`- \`${v.nominal}\`${v.forwarded ? ` (forwarded to \`${v.landedHash}\`)` : ""} — ${why}`);
    });
  }
  md.push("");
  md.push(`## Routes that FAILED (never reached extraction — not counted as zero)`);
  md.push("");
  if (!failedVisits.length) {
    md.push(`None.`);
  } else {
    failedVisits.forEach((v) => md.push(`- \`${v.nominal}\` — ${v.reason}`));
  }
  md.push("");
  md.push(`## Nominal routes that forwarded elsewhere`);
  md.push("");
  const forwarded = visits.filter((v) => v.forwarded);
  if (!forwarded.length) {
    md.push(`None.`);
  } else {
    forwarded.forEach((v) => md.push(`- \`${v.nominal}\` -> \`${v.landedHash}\``));
  }
  md.push("");

  return { json, md: md.join("\n") + "\n" };
}

/* ============================================================ 6. RUN ======================== */

let result;
try {
  result = await main();
} catch (e) {
  console.log("\nFINDINGS SO FAR (script threw before finishing):");
  findings.forEach((f) => console.log("  - " + f));
  console.log(`\nVERDICT: DID NOT FINISH — ${e && (e.stack || e.message) || e}`);
  process.exit(1);
}

if (result.fatal) {
  console.log("\nFINDINGS:");
  findings.forEach((f) => console.log("  - " + f));
  console.log(`\nVERDICT: DID NOT FINISH — sign-in never succeeded, nothing was driven.`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
const { json, md } = buildOutputs(result);
writeFileSync(OUT_JSON, JSON.stringify(json, null, 2) + "\n");
writeFileSync(OUT_MD, md);

section("RESULT");
console.log(`  entries (distinct auto: keys): ${json.entries.length}`);
console.log(`  routes visited (nominal): ${result.derived.order.length}`);
console.log(`  routes OK: ${result.visits.filter((v) => v.status === "OK").length}`);
console.log(`  routes FAILED: ${result.visits.filter((v) => v.status === "FAILED").length}`);
console.log(`  routes with zero keys (OK): ${result.visits.filter((v) => v.status === "OK" && v.keyCountThisVisit === 0).length}`);
console.log(`  page errors during the run: ${result.pageErrs.length}${result.pageErrs.length ? "  — " + result.pageErrs.slice(0, 3).join(" | ") : ""}`);
console.log(`  wrote ${relative(ROOT, OUT_JSON)}`);
console.log(`  wrote ${relative(ROOT, OUT_MD)}`);
console.log(`  elapsed: ${((Date.now() - t0) / 1000).toFixed(1)}s`);

if (findings.length) {
  console.log("\nFINDINGS:");
  findings.forEach((f) => console.log("  - " + f));
}

const hardFail = result.visits.some((v) => v.status === "FAILED" && !/CALIBRATION/.test(v.reason || ""));
console.log(`\nVERDICT: ${hardFail ? "COMPLETED WITH FAILURES — see FAILED routes above, not clean" : "COMPLETED CLEAN"} — ${json.entries.length} keys across ${result.derived.order.length} routes visited.`);
