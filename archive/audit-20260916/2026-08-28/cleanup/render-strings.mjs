/* render-strings.mjs — WORKSTREAM A's PROOF, AND IT IS A RENDER, NOT A GREP.
 * ===========================================================================
 * A source edit that looks right can still paint wrong: a saved override is painted with
 * innerHTML (editor.js) and a repo default through esc() (app.js ed()), so the only way to
 * know what a member reads is to read it off a painted screen. This drives the folded
 * preview in Chromium, signs in as the demo super admin, walks to each of the six strings
 * the Wave-0 assessment §4 names, and reads the VISIBLE TEXT of the element that carries it.
 *
 * A string PASSES when its painted text holds no `<`, no `>`, no literal `&nbsp;` / `&amp;`
 * / `&lt;` / `&gt;`, and (where an expectation is given) reads as the expected words.
 * The Links hint additionally has to be ONE REAL ANCHOR once workstream A's second commit
 * lands — asserted as a live <a> with a real href, not as text that looks like a link.
 *
 * It is written to FAIL on the unmodified tree — run it before the edit and after it.
 *
 * Run:  node docs/audit/2026-08-28/cleanup/render-strings.mjs
 *       node docs/audit/2026-08-28/cleanup/render-strings.mjs --only links,home
 * Reads preview/Badger_Supports_Intranet_PREVIEW.html; never refolds it.
 */
import { chromium } from "playwright";
import { readFileSync, existsSync } from "fs";
import { dirname, resolve, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(HERE, "..", "..", "..", "..");
const args0 = process.argv.slice(2);
const previewArg = (() => { const i = args0.indexOf("--preview"); return i > -1 ? args0[i + 1] : null; })();
/* `--preview <file>` points the same probe at a DIFFERENT build, so the before-and-after can be
   taken with ONE version of the assertions. Without it, a "before" log written by an older copy
   of this file and an "after" log written by a newer one are not the same measurement, and the
   difference between them is partly the probe rather than the site. */
const PREVIEW = previewArg ? resolve(previewArg) : join(PKG, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const CHROMIUM = process.env.BSI_CHROMIUM || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 && args[i + 1] ? args[i + 1] : d; };
const ONLY = arg("--only", "").split(",").map((s) => s.trim()).filter(Boolean);

const ADMIN = "director@wisc.edu", ADMIN_PW = "654321";
if (!existsSync(PREVIEW)) { console.log("render-strings: no preview on disk — fold it first"); process.exit(0); }

/* WHAT COUNTS AS A PRINTED TAG. A bare `&` is fine — "Work & Progress" is the point of the
   fix. What must never appear in painted text is an angle bracket or a NAMED ENTITY read as
   letters. `&nbsp;` is matched by name because the character it decodes to (U+00A0) is
   invisible and legitimate; the literal seven characters are the defect. */
const PRINTED_MARKUP = /[<>]|&(?:nbsp|amp|lt|gt|quot|#39|#x27|rsquo|ldquo|rdquo|mdash|hellip);/i;

/* RFC4180, the short version — quoted fields, doubled quotes, embedded commas and newlines. */
function parseCsv(s) {
  const rows = []; let row = [], cell = "", q = false;
  const t = String(s).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function writeCsv(rows) {
  return rows.map((r) => r.map((c) => {
    const v = String(c == null ? "" : c);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }).join(",")).join("\n");
}

let pass = 0, fail = 0;
const lines = [];
function assert(name, ok, detail) {
  if (ok) { pass++; lines.push(`  PASS  ${name}`); }
  else { fail++; lines.push(`  FAIL  ${name}\n        ${detail}`); }
}

const browser = await chromium.launch({ executablePath: CHROMIUM }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", acceptDownloads: true });
await ctx.addInitScript(() => {
  const D = new Date("2026-08-31T14:00:00-05:00").getTime();
  Date.now = () => D;
  let s = 1; Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  /* The notice sheet is handed to the browser as a Blob and never touches the DOM, so the
     only place to read it is the constructor. This is how the import case gets a REAL sheet
     with the document's real leaf keys rather than a hand-written one that gets refused. */
  const _B = window.Blob;
  window.Blob = function (parts, opts) { try { window.__LAST_CSV__ = String(parts[0]); } catch (e) { /* not text */ } return new _B(parts, opts); };
});
const page = await ctx.newPage();
page.on("dialog", (d) => d.dismiss().catch(() => {}));

await page.goto("file://" + PREVIEW, { timeout: 60000 });
await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 }).catch(() => {});
await page.evaluate(() => { location.hash = "#/signin"; });
await page.waitForSelector("#in-user", { timeout: 15000 });
await page.fill("#in-user", ADMIN);
await page.fill("#in-pass", ADMIN_PW);
await page.click("#btn-signin");
await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 });
await page.waitForTimeout(600);
if (await page.$("#spot-ov:not(.hide)")) {
  await page.click("#spot-skip").catch(() => {});
  await page.waitForFunction(() => !document.body.hasAttribute("data-tour"), { timeout: 8000 }).catch(() => {});
}

async function go(hash, waitFor) {
  await page.evaluate((h) => { location.hash = "about:blank-x"; location.hash = h; }, hash);
  await page.waitForTimeout(700);
  if (waitFor) await page.waitForSelector(waitFor, { timeout: 15000 }).catch(() => {});
}
/* innerText, not textContent: what a person READS. textContent would report the contents of
   a display:none branch as visible words. */
const textOf = (sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? (el.innerText || "").replace(/\s+/g, " ").trim() : null;
}, sel);

/* Three blocks are OPT-IN ONLY, because each needs the tree put into a state the shipped
   one is not in: links-fallback (noteRef removed), links-unsafe (the registry entry given
   an address this site will not open) and quiz-live (the competencies module switched on).
   They are the mutation half of the proof and a plain run must not silently redden on
   them. */
const MUTATION_ONLY = ["links-fallback", "links-unsafe", "quiz-live"];
const want = (key) => (ONLY.length ? ONLY.includes(key) : !MUTATION_ONLY.includes(key));

/* ---- 1 · Links, the hint under the heading (board view) ------------------------------- */
if (want("links")) {
  await go("#/module/links", ".lk-hint");
  const t = await textOf(".lk-hint");
  assert("links hint · paints", t != null, "no .lk-hint on the Links page");
  if (t != null) {
    assert("links hint · no printed markup", !PRINTED_MARKUP.test(t), `reads: ${JSON.stringify(t)}`);
    assert("links hint · says where the directory is", /links\.badgersupports\.org/.test(t), `reads: ${JSON.stringify(t)}`);
  }
  /* THE LINK ELEMENT — a real anchor with a real destination, not a sentence about one. */
  const a = await page.evaluate(() => {
    const el = document.querySelector(".lk-hint a[href]");
    if (!el) return null;
    return { href: el.getAttribute("href"), text: (el.innerText || "").replace(/\s+/g, " ").trim(), target: el.getAttribute("target"), rel: el.getAttribute("rel") };
  });
  assert("links hint · is one real clickable link", !!a, "no <a href> inside .lk-hint");
  if (a) {
    assert("links hint · the destination is the directory", a.href === "https://links.badgersupports.org", `href is ${JSON.stringify(a.href)}`);
    assert("links hint · the link carries the words", /links\.badgersupports\.org/.test(a.text), `link text is ${JSON.stringify(a.text)}`);
    assert("links hint · opens in a new tab, safely", a.target === "_blank" && /noopener/.test(a.rel || ""), `target=${a.target} rel=${a.rel}`);
  }
  const n = await page.evaluate(() => document.querySelectorAll(".lk-hint a[href]").length);
  assert("links hint · exactly one link, not two", n === 1, `${n} anchors in the hint`);

  /* MEASURED OFF THE RENDERED ELEMENT, never off the rule (badger-intranet-design). `.ic`
     ships at 20px with a 7px RIGHT margin — a leading-icon size — and this one trails a
     14.4px sentence, so the scoped rule has to be the one that wins. */
  const ic = await page.evaluate(() => {
    const el = document.querySelector(".lk-hint a .ic");
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), ml: cs.marginLeft, mr: cs.marginRight };
  });
  assert("links hint · the external marker is there", !!ic, "no .ic inside the hint link");
  if (ic) assert("links hint · the marker is sized for a trailing position",
    ic.w === 14 && ic.h === 14 && ic.mr === "0px" && ic.ml === "4px",
    `${ic.w}x${ic.h}, margin-left ${ic.ml}, margin-right ${ic.mr}`);

  /* CONTRAST, measured, because the hint's paragraph is --muted and the link is --red on
     the same cream. The type floor is 14px and the link inherits the hint's font-size. */
  const con = await page.evaluate(() => {
    const el = document.querySelector(".lk-hint a");
    if (!el) return null;
    const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    let bg = null;
    for (let x = el; x && x !== document.documentElement; x = x.parentElement) {
      const c = parse(getComputedStyle(x).backgroundColor);
      if (c && c.a > 0.5) { bg = c; break; }
    }
    if (!bg) bg = { r: 242, g: 235, b: 225, a: 1 };
    const fg = parse(getComputedStyle(el).color);
    const la = lum(fg), lb = lum(bg);
    const cs = getComputedStyle(el);
    return { ratio: +(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2)), px: +parseFloat(cs.fontSize).toFixed(1), underline: cs.textDecorationLine };
  });
  if (con) {
    lines.push(`  NOTE  the hint link measures ${con.ratio}:1 at ${con.px}px, ${con.underline}`);
    assert("links hint · the link meets 4.5:1", con.ratio >= 4.5, `${con.ratio}:1`);
    assert("links hint · above the 14px type floor", con.px >= 14, `${con.px}px`);
    assert("links hint · reads as a link without colour alone", /underline/.test(con.underline), `text-decoration-line: ${con.underline}`);
  }

}

/* ---- 1b · the fallback, as its own run ------------------------------------------------
   `--expect-fallback` inverts the Links expectations: the sentence must still paint, still
   carry its edit key and still print no tags, with NO anchor. Run it against a tree whose
   `noteRef` has been taken out (or whose registry entry cannot supply a safe address) —
   that is the mutation, and it is how the fallback branch is proved rather than asserted.
   It is not driven through the link editor because that editor's Save is refused on the
   shipped registry for an unrelated, pre-existing reason: `spill-email-src` is a `mailto:`
   address and both halves of `adminSaveLinks` require `https://`. */
if (want("links-fallback")) {
  await go("#/module/links", ".lk-hint");
  const t = await textOf(".lk-hint");
  const anchors = await page.evaluate(() => document.querySelectorAll(".lk-hint a[href]").length);
  const stamped = await page.evaluate(() => !!document.querySelector('[data-edit="module:links:note"]'));
  assert("links fallback · the sentence survives", t != null && /links\.badgersupports\.org/.test(t), `reads: ${JSON.stringify(t)}`);
  assert("links fallback · no anchor is painted", anchors === 0, `${anchors} anchors`);
  assert("links fallback · still carries its edit key", stamped, "module:links:note is not stamped");
  assert("links fallback · prints no tags", t != null && !PRINTED_MARKUP.test(t), `reads: ${JSON.stringify(t)}`);
}

/* ---- 1c · the safe-address guard, as its own run --------------------------------------
   `--only links-unsafe` is run against a tree whose `links-directory` entry carries an
   address this site will not open (`javascript:…`). The head must paint NO anchor: the
   href goes through safeCardHref, which is the same allow-list SEC-007 put on directorate
   cards. It also REPORTS what the tile does with the same address, because the tile writes
   `esc(url)` with no allow-list — a pre-existing gap, named in the report, not touched. */
if (want("links-unsafe")) {
  await go("#/module/links", ".lk-hint");
  const hintAnchors = await page.evaluate(() => [...document.querySelectorAll(".lk-hint a[href]")].map((a) => a.getAttribute("href")));
  assert("links unsafe · the head paints no anchor", hintAnchors.length === 0, `hrefs: ${JSON.stringify(hintAnchors)}`);
  const t = await textOf(".lk-hint");
  assert("links unsafe · the sentence still reads", t != null && /links\.badgersupports\.org/.test(t), `reads: ${JSON.stringify(t)}`);
  const tile = await page.evaluate(() => {
    const el = document.querySelector('[data-block="link:links"]');
    return el ? el.getAttribute("href") : null;
  });
  lines.push(`  NOTE  the tile for the same entry renders href=${JSON.stringify(tile)} — the tile has no allow-list (pre-existing)`);
}

/* ---- 2 · Home, the Resources card and the Concerns strip ------------------------------ */
if (want("home")) {
  await go("#/", '[data-edit="home:resText"]');
  const res = await textOf('[data-edit="home:resText"]');
  assert("home:resText · paints", res != null, "not on the page");
  if (res != null) {
    assert("home:resText · no printed markup", !PRINTED_MARKUP.test(res), `reads: ${JSON.stringify(res)}`);
    assert("home:resText · reads as the words", res === "Badger Supports Resource Finder", `reads: ${JSON.stringify(res)}`);
  }
  const rep = await textOf('[data-edit="home:reportText"]');
  assert("home:reportText · paints", rep != null, "not on the page");
  if (rep != null) {
    assert("home:reportText · no printed markup", !PRINTED_MARKUP.test(rep), `reads: ${JSON.stringify(rep)}`);
    assert("home:reportText · reads as the words", rep === "Have a question or concern?", `reads: ${JSON.stringify(rep)}`);
  }
}

/* ---- 3 · My Account, the Sign Out card ------------------------------------------------ */
if (want("account")) {
  await go("#/account", '[data-edit="account:signoutNote"]');
  const t = await textOf('[data-edit="account:signoutNote"]');
  assert("account:signoutNote · paints", t != null, "not on the page");
  if (t != null) {
    assert("account:signoutNote · no printed markup", !PRINTED_MARKUP.test(t), `reads: ${JSON.stringify(t)}`);
    assert("account:signoutNote · the ampersand is an ampersand", /Work & Progress are saved\./.test(t), `reads: ${JSON.stringify(t)}`);
  }
}

/* ---- 4 · Admin, one person, Permissions (director-visible) ---------------------------- */
if (want("person")) {
  await go("#/admin/people", "#view");
  /* Open the first person the roster lists. The pane is painted per person, so there is no
     address that reaches it directly. */
  await page.evaluate(() => {
    const row = document.querySelector("#view [data-person], #view a[href*='#/admin/person'], #view tbody tr");
    if (!row) return;
    const link = row.matches("a") ? row : row.querySelector("a, button");
    (link || row).click();
  });
  await page.waitForSelector('[data-edit="app:onePerson:permHow"]', { timeout: 15000 }).catch(() => {});
  const t = await textOf('[data-edit="app:onePerson:permHow"]');
  assert("app:onePerson:permHow · paints", t != null, "the Permissions card was not reached");
  if (t != null) {
    assert("app:onePerson:permHow · no printed markup", !PRINTED_MARKUP.test(t), `reads: ${JSON.stringify(t)}`);
    assert("app:onePerson:permHow · reads as the words", t === "Add additional permissions.", `reads: ${JSON.stringify(t)}`);
  }
}

/* ---- 5 · Admin, the notice import summary (director-visible) -------------------------- */
if (want("notice")) {
  await go("#/admin/notice", "#anot-sheet-csv");
  await page.click("#anot-sheet-csv");
  await page.waitForFunction(() => !!window.__LAST_CSV__, { timeout: 20000 }).catch(() => {});
  const csv = await page.evaluate(() => window.__LAST_CSV__ || "");
  assert("notice sheet · downloaded", csv.length > 0, "no CSV was produced");
  if (csv.length) {
    /* Put a BARE AMPERSAND in the first data row's wording. That is exactly what the
       importer's entity repair exists for, so the "Automatic Corrections" summary — the
       line that is a sentence ABOUT entities and printed one — is drawn.
       A real parse and a real re-serialise, because the wording column holds commas,
       quotes and newlines and a split(",") would corrupt the sheet the importer then
       refuses, which reads as "the fix works" for the wrong reason. */
    const rows = parseCsv(csv);
    const head = (rows[0] || []).map((h) => String(h).trim().toLowerCase());
    const ti = head.indexOf("text");
    let edited = null;
    if (ti > -1) {
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i] || rows[i].length <= ti) continue;
        rows[i][ti] = String(rows[i][ti] || "") + " Coffee & Cake";
        edited = i;
        break;
      }
    }
    assert("notice sheet · a row was edited to carry a bare ampersand", edited != null,
      `text column at ${ti}; header: ${JSON.stringify(head)}`);
    if (edited != null) {
      await page.fill("#anot-imp-text", writeCsv(rows));
      await page.click("#anot-imp-check");
      await page.waitForSelector(".anot-imp-repairs", { timeout: 20000 }).catch(() => {});
      await page.evaluate(() => { const d = document.querySelector(".anot-imp-repairs"); if (d) d.open = true; });
      await page.waitForTimeout(200);
      const t = await page.evaluate(() => {
        const d = document.querySelector(".anot-imp-repairs");
        if (!d) return null;
        const li = [...d.querySelectorAll("li")].map((x) => (x.innerText || "").replace(/\s+/g, " ").trim());
        return li.join(" | ");
      });
      assert("notice repairs · the summary paints", t != null && t.length > 0, "no Automatic Corrections list");
      if (t) {
        const entityLine = t.split(" | ").find((x) => /Entity Correction/i.test(x)) || "";
        assert("notice repairs · the entity line paints", entityLine.length > 0, `list reads: ${JSON.stringify(t)}`);
        assert("sheetRepairEntity · no printed markup", !PRINTED_MARKUP.test(entityLine), `reads: ${JSON.stringify(entityLine)}`);
        assert("sheetRepairEntity · the ampersand is an ampersand", /Such as &(?!amp;)/.test(entityLine), `reads: ${JSON.stringify(entityLine)}`);
      }
    }
  }
}

/* ---- 5b · Page Not Found, in a real browser --------------------------------------------
   ops/p18_templatetext.mjs proves the FUNCTION is inert by lifting it and running it. This is
   the other half: a real address bar, a real hash, a real innerHTML. It asserts three things —
   nothing executed, no element was created inside the card's paragraph, and the address is
   still legible to whoever has to fix the link. */
if (want("notfound")) {
  const payload = "<img src=x onerror=\"window.__PWNED__=1\">";
  await page.evaluate(() => { window.__PWNED__ = 0; });
  await page.evaluate((p) => { location.hash = "about:blank-x"; location.hash = "#/" + p; }, payload);
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    const p = document.querySelector("#view .card p");
    return {
      pwned: window.__PWNED__ === 1,
      imgs: document.querySelectorAll("#view .card img, #view .card script, #view .card svg:not(.ic)").length,
      text: p ? (p.innerText || "").replace(/\s+/g, " ").trim() : null,
      hash: location.hash,
    };
  });
  assert("not found · nothing ran", !r.pwned, JSON.stringify(r));
  assert("not found · no element was created from the address", r.imgs === 0, JSON.stringify(r));
  assert("not found · the card names the address", r.text != null && /page does not exist/i.test(r.text), JSON.stringify(r));
  /* The browser percent-encodes the brackets on the way into the fragment, so what a member
     reads is the encoded address — which is what they would see in their own address bar, and
     legible enough to fix a link with. What must NOT appear is a rendered element. */
  assert("not found · the address is legible, not swallowed", r.text != null && /img/i.test(r.text), JSON.stringify(r));
  lines.push(`  NOTE  hash ${JSON.stringify(r.hash)} painted as ${JSON.stringify(r.text)}`);
}

/* ---- 6 · The quiz — the shipped file, and the screen it will paint the day it is on ---- */
if (want("quiz-live")) {
  /* registry.json sets this module status:soon + hidden and app.js answers Page Not Found
     before it renders anything, so there is no screen to read on the shipped tree. This
     block is run against a tree whose registry entry has been switched on — a mutation,
     restored afterwards — because the question that matters is what a member reads the day
     somebody turns the module on, and only a render answers it. */
  /* The quiz lives in the STEP PLAYER under a track, not on the track's own index — the
     same shape as #/module/compliance/payroll. basic-listening-techniques is the lesson
     that carries the three reworded questions. */
  await go("#/module/competencies/basic-listening-techniques", "[data-step]");
  /* The lesson is a three-step player and the quiz is the last step. Walk every step
     rather than assuming which one holds it — a lesson gaining a section would otherwise
     turn this proof into a silent pass on an empty screen. */
  const steps = await page.evaluate(() => document.querySelectorAll("[data-step]").length);
  for (let i = 0; i < steps; i++) {
    await page.evaluate((n) => { const b = document.querySelector(`[data-step="${n}"]`); if (b) b.click(); }, i);
    await page.waitForTimeout(400);
    if (await page.$(".qz-q")) break;
  }
  const qs = await page.evaluate(() => [...document.querySelectorAll(".qz-q")].map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()));
  assert("quiz live · the questions paint", qs.length > 0, "no .qz-q on the competencies page");
  const bad = qs.filter((t) => PRINTED_MARKUP.test(t));
  assert("quiz live · no question prints a tag or an entity", bad.length === 0, bad.map((t) => JSON.stringify(t)).join("\n        "));
  const src = await page.evaluate(() => [...document.querySelectorAll("#view .src-note")].map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()).filter(Boolean));
  const badSrc = src.filter((t) => PRINTED_MARKUP.test(t));
  assert("quiz live · no source line prints an entity", badSrc.length === 0, badSrc.map((t) => JSON.stringify(t)).join("\n        "));
  lines.push(`  NOTE  ${qs.length} question(s) and ${src.length} source line(s) read on this screen`);
}

if (want("quiz")) {
  /* The shipped file, as the second half: the render above covers one lesson's screen, this
     covers every escaped field in the file whether or not a walk reaches it. */
  /* Beside the preview when one is named, so a "before" build's own file is read rather than the
     working tree's. */
  const compPath = previewArg
    ? join(dirname(PREVIEW), "repo", "modules", "competencies.json")
    : join(PKG, "repo", "modules", "competencies.json");
  const comp = JSON.parse(readFileSync(existsSync(compPath) ? compPath : join(PKG, "repo", "modules", "competencies.json"), "utf8"));
  const qs = [];
  (comp.modules || []).forEach((l) => (l.quiz || []).forEach((q) => qs.push({ lesson: l.id, id: q.id, q: q.q })));
  assert("quiz · questions were found in the shipped file", qs.length > 0, "no quiz rows read");
  const tagged = qs.filter((q) => /[<>]/.test(q.q || ""));
  assert("quiz · no question carries a tag", tagged.length === 0,
    tagged.map((q) => `${q.lesson}/${q.id}: ${JSON.stringify(q.q)}`).join("\n        "));

  /* EVERY ESCAPED FIELD IN THE FILE, not just the three that were reported. `html` and its
     two siblings are authored rich text painted raw on purpose (app.js:25654 says so for
     the phishing twin); everything else in this file reaches its sink through esc(), so a
     tag or a named entity in one of them is a printed tag the day the module is on. */
    const RAW_FIELDS = new Set(["html", "purposeHtml", "ackHtml"]);
  const ENT = /&(?:nbsp|amp|lt|gt|quot|#39|#x27|rsquo|lsquo|ldquo|rdquo|mdash|ndash|hellip|#\d+);/;
  const dirty = [];
  (function walk(n, path) {
    if (typeof n === "string") {
      const k = path[path.length - 1];
      if (!RAW_FIELDS.has(k) && (/[<>]/.test(n) || ENT.test(n))) dirty.push(`${path.join(".")}: ${JSON.stringify(n.slice(0, 90))}`);
      return;
    }
    if (Array.isArray(n)) return n.forEach((v, i) => walk(v, path.concat(i)));
    if (n && typeof n === "object") return Object.keys(n).forEach((k) => walk(n[k], path.concat(k)));
  })(comp, []);
  assert("quiz · no escaped field anywhere in the file carries markup", dirty.length === 0,
    dirty.join("\n        "));
  const neg = qs.filter((q) => /^lcq3-/.test(q.id || ""));
  assert("quiz · the three negative questions still ask for the unhelpful answer",
    neg.length === 3 && neg.every((q) => /least helpful|not help|unhelpful/i.test(q.q || "")),
    neg.map((q) => `${q.id}: ${JSON.stringify(q.q)}`).join("\n        "));
}

await ctx.close();
await browser.close();

console.log("# render-strings — the six member-facing strings, read off a painted screen");
console.log(`# preview: ${PREVIEW}`);
console.log(lines.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
