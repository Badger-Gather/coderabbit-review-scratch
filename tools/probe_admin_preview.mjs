/* Verify the folded Admin preview: fonts actually loaded, nothing under 14px,
   every shell x screen x surface x tier at 320px and at 1280px, and the
   reduced-motion state as its own case.

   Run:  node tools/probe_admin_preview.mjs
*/
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(ROOT, "out", "Admin-Design-Round-20260814.html");
if (!fs.existsSync(FILE)) { console.error("no folded file at " + FILE); process.exit(1); }

const SHELLS = ["a", "b", "c"];
const SCREENS = ["landing", "roster", "announce", "states"];
const TIERS = ["director", "super"];
const WIDTHS = [320, 390, 768, 1280];

let pass = 0, fail = 0;
const say = (ok, name, detail) => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const browser = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
  args: ["--no-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));
await page.goto("file://" + FILE);
await page.waitForTimeout(800);
/* The stage is an iframe so the width buttons move a REAL viewport and the
   700px media queries answer honestly. Everything below drives that frame. */
const F = () => page.frames()[1];

/* ---- 1 · fonts. document.fonts.check() answers about the CSS match, not the
        network, so it returns true while everything renders in a fallback.
        Read each FACE's status instead; an empty array means nothing loaded. ---- */
const faces = await F().evaluate(async () => {
  await document.fonts.ready;
  /* A face is only fetched when something uses it, so "unloaded" is lazy, not
     broken. Force every one and report what actually came back — that is the
     only thing that proves the data URLs are real. */
  const out = [];
  for (const f of document.fonts) {
    try { await f.load(); } catch (e) { /* status becomes "error" */ }
    out.push(f.family + " " + f.weight + " = " + f.status);
  }
  return out;
});
say(faces.length === 8, "eight font faces are present", faces.length + " found");
say(faces.length > 0 && faces.every((f) => f.endsWith("= loaded")),
    "every face loads when forced — no fallback face anywhere", faces.join(" · "));
const lies = await F().evaluate(() => document.fonts.check("16px 'Baloo 2'"));
console.log(`  note  document.fonts.check() says ${lies} — the CSS match, not the network. The line above is the real proof.`);

/* ---- 2 · the type floor: no rendered text below 14px, anywhere, any state ---- */
async function tinyText() {
  return F().evaluate(() => {
    const bad = [];
    const walk = document.querySelectorAll("body *");
    for (const el of walk) {
      if (!el.textContent || !el.textContent.trim()) continue;
      const hasOwnText = [...el.childNodes].some(
        (n) => n.nodeType === 3 && n.textContent.trim());
      if (!hasOwnText) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const px = parseFloat(cs.fontSize);
      if (px < 14) bad.push(el.className + "|" + px.toFixed(1) + "px|" +
        el.textContent.trim().slice(0, 26));
    }
    return [...new Set(bad)];
  });
}

/* ---- 3 · every combination paints, at 320 and at 1280 ---- */
async function set(shell, screen, tier, surface) {
  await page.click(`[data-pk-shell="${shell}"]`);
  await page.click(`[data-pk-tier="${tier}"]`);
  await page.click(`[data-pk-surface="${surface}"]`);
  await page.click(`[data-pk-screen="${screen}"]`);
  await page.waitForTimeout(60);
}
/* Move the real viewport, not a div. This is the whole reason the stage is a frame. */
async function width(w) {
  await page.click(`[data-pk-width="${w}"]`);
  await page.waitForTimeout(120);
  /* Wait for the frame to actually BE that wide before measuring anything.
     A measurement taken mid-resize reported 399px for a 320px frame and made
     an overflow look like a layout bug for two runs. */
  if (w !== "full") {
    await page.waitForFunction(
      (want) => {
        const f = document.getElementById("pk-frame");
        return f.contentDocument &&
          Math.abs(f.contentDocument.documentElement.clientWidth - want) < 20;
      }, w, { timeout: 4000 }).catch(() => {});
  }
  await page.waitForTimeout(60);
}

const tinySeen = new Set();
let combos = 0, empties = [], overflows = [];
for (const shell of SHELLS) {
  for (const screen of SCREENS) {
    for (const tier of TIERS) {
      for (const surface of ["plain", "paper"]) {
        await set(shell, screen, tier, surface);
        for (const w of [320, 1280]) {
          await width(w);
          combos++;
          /* The honest test is whether the page ACTUALLY slides sideways, not
             whether a scrollWidth is larger. body.scrollWidth reported a healthy
             318 while the page slid 252px, because an absolutely positioned
             .sr-only resolved against the initial containing block. */
          const info = await F().evaluate(() => {
            const b = document.getElementById("adm-body");
            window.scrollTo(99999, 0);
            const slid = window.scrollX || document.documentElement.scrollLeft || 0;
            window.scrollTo(0, 0);
            return { text: (b.textContent || "").trim().length, slid: slid,
                     clientW: document.documentElement.clientWidth };
          });
          const tag = `${shell}/${screen}/${tier}/${surface}@${w}`;
          if (info.text < 20) empties.push(tag);
          if (info.slid > 1) overflows.push(`${tag} slides ${info.slid}px`);
          for (const t of await tinyText()) tinySeen.add(tag + " :: " + t);
        }
      }
    }
  }
}
say(empties.length === 0, `all ${combos} combinations paint something`, empties.join(", "));
say(overflows.length === 0, "the page never slides sideways, 320px included",
    overflows.slice(0, 4).join(", "));
say(tinySeen.size === 0, "no rendered text below 14px",
    [...tinySeen].slice(0, 4).join(" | "));

/* ---- 4 · the pop-up editor, its focus behaviour, and one row per field ---- */
await set("a", "roster", "super", "plain");
await width(1280);
await F().evaluate(() => document.querySelector(".btn-pencil").click());
await page.waitForTimeout(150);
const dlg = await F().evaluate(() => {
  const d = document.getElementById("adm-dlg");
  const rows = [...d.querySelectorAll(".frow")];
  /* Wrapped means the label sits ABOVE its control rather than beside it —
     k's bottom at or above v's top. Side by side, the two boxes overlap
     vertically, which is the opposite test. */
  const wrapped = rows.filter((r) => {
    const k = r.querySelector(".k"), v = r.querySelector(".v");
    if (!k || !v) return true;
    return k.getBoundingClientRect().bottom <= v.getBoundingClientRect().top + 2;
  });
  return { open: d.open, rows: rows.length, wrapped: wrapped.length,
           find: !!d.querySelector("#pf-find") };
});
say(dlg.open, "the round pencil opens a modal pop-up, not an inline panel");
say(dlg.rows >= 7, "the editor has one row per field", dlg.rows + " rows");
say(dlg.wrapped === 0, "no field row wraps at 1280px", dlg.wrapped + " wrapped");
say(dlg.find, "a find-a-setting box sits above the form");
const escaped = await F().evaluate(() => {
  document.getElementById("adm-dlg").close();
  return !document.getElementById("adm-dlg").open;
});
say(escaped, "the pop-up closes");

/* ---- 5 · badges: a number, never a word, and nothing at zero ---- */
await set("a", "landing", "super", "plain");
const badges = await F().evaluate(() =>
  [...document.querySelectorAll(".count-badge")]
    .map((b) => b.firstChild.textContent.trim()));
say(badges.length > 0 && badges.every((b) => /^\d+$/.test(b)),
    "every badge is a number, never a word", badges.join(","));
say(!badges.includes("0"), "no badge renders at zero", badges.join(","));

/* ---- 6 · no emoji anywhere in the admin rail. Ruled 11 August, twice. ---- */
const emoji = await F().evaluate(() => {
  const rail = document.getElementById("adm-rail");
  return /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(rail.textContent);
});
say(!emoji, "no emoji in the admin rail");

/* ---- 7 · reduced motion is its own case, not an assumption ---- */
await page.click("#pk-motion-toggle");
await page.waitForTimeout(80);
const rm = await F().evaluate(() => {
  const moving = [...document.querySelectorAll("body *")].filter((el) => {
    const cs = getComputedStyle(el);
    const dur = (s) => s.split(",").map((x) => parseFloat(x) || 0);
    return Math.max(...dur(cs.transitionDuration), ...dur(cs.animationDuration)) > 0.01;
  });
  return { on: document.documentElement.classList.contains("pk-reduced-motion"),
           moving: moving.length };
});
say(rm.on && rm.moving === 0, "reduced motion stops every transition and animation",
    rm.moving + " still moving");
await page.click("#pk-motion-toggle");

/* ---- 8 · the phone chrome ceiling: <=130px at 390px, and the fold ---- */
await set("a", "roster", "super", "plain");
await width(390);
const chrome = await F().evaluate(() =>
  document.querySelector(".adm-chrome").getBoundingClientRect().height);
say(chrome <= 130, "phone chrome is at or under 130px", chrome.toFixed(0) + "px");

/* Measured from the top of the FRAME, not the browser window — the harness
   toolbar above it is not part of the screen being ruled on. */
let worstFold = 0, worstTag = "";
for (const shell of SHELLS) {
  for (const tier of TIERS) {
    for (const screen of ["roster", "announce"]) {
      await set(shell, screen, tier, "plain");
      await width(390);
      const top = await F().evaluate(() => {
        const el = document.querySelector(
          "#adm-body .adm-headact .btn, #adm-body .adm-find input, #adm-body .adm-list");
        return el ? el.getBoundingClientRect().top + window.scrollY : 9999;
      });
      if (top > worstFold) { worstFold = top; worstTag = `${shell}/${screen}/${tier}`; }
    }
  }
}
say(worstFold < 500, "every pane's first control starts above the fold at 390x844, both tiers",
    `worst ${worstFold.toFixed(0)}px at ${worstTag}`);

/* ---- 9 · the search keeps no history of any kind ---- */
await F().evaluate(() => {
  const i = document.getElementById("adm-search-in");
  i.value = "roster"; i.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(150);
const hits = await F().evaluate(() =>
  document.querySelectorAll("#adm-search-results .adm-search-hit").length);
say(hits > 0, "the search finds panes by title and note", hits + " hits for \"roster\"");
const stores = await F().evaluate(() => ({
  ls: localStorage.length, ss: sessionStorage.length, cookie: document.cookie.length,
}));
say(stores.ls === 0 && stores.ss === 0 && stores.cookie === 0,
    "the search writes nothing to storage, prefs or cookies",
    `localStorage ${stores.ls} · sessionStorage ${stores.ss} · cookie ${stores.cookie}`);

/* ---- 10 · nothing throws ---- */
say(consoleErrors.length === 0, "no console errors", consoleErrors.slice(0, 2).join(" | "));

/* ---- 11 · the wizard: refuses to advance, says why on that step, keeps what
        was entered when you switch to the full form ---- */
await set("b", "roster", "super", "paper");
await width(1280);
await F().evaluate(() => document.querySelector('[data-wizopen="person"]').click());
await page.waitForTimeout(150);
const w1 = await F().evaluate(() => {
  const d = document.getElementById("adm-dlg");
  return { open: d.open, q: (d.querySelector(".wiz-q") || {}).textContent,
           step: (d.querySelector(".wiz-step") || {}).textContent,
           bar: !!d.querySelector(".wiz-fill") };
});
say(w1.open && !!w1.q, "the sparkle opens a step-by-step pop-up", w1.step);
say(w1.bar, "it carries a progress bar");

/* advance with the field empty — it must refuse, on THIS step */
await F().evaluate(() => document.querySelector('[data-wiz="next"]').click());
await page.waitForTimeout(120);
const w2 = await F().evaluate(() => {
  const d = document.getElementById("adm-dlg");
  return { err: (d.querySelector(".msg-error") || {}).textContent,
           step: (d.querySelector(".wiz-step") || {}).textContent };
});
say(!!w2.err && /^Step 1 /.test(w2.step || ""),
    "it refuses to advance and says why on that step", (w2.err || "no error") + " · " + w2.step);
say(/^Unable to/.test(w2.err || ""), "the refusal reads failed-action-then-recovery", w2.err);

/* type a name, advance, then bail out to the full form and check it kept it */
await F().evaluate(() => {
  const i = document.querySelector("#wz-name"); i.value = "Wren Ashbury";
  document.querySelector('[data-wiz="next"]').click();
});
await page.waitForTimeout(120);
await F().evaluate(() => document.querySelector('[data-wiz="form"]').click());
await page.waitForTimeout(160);
const kept = await F().evaluate(() => {
  const el = document.getElementById("pf-name");
  return el ? el.value : null;
});
say(kept === "Wren Ashbury", '"Use the full form" keeps what was entered', String(kept));

/* ---- 12 · the contrast fix: no tone background carries red ink ---- */
await F().evaluate(() => document.getElementById("adm-dlg").close());
const lum = (rgb) => {
  const [r, g, b] = rgb.match(/\d+/g).map(Number).map((c) => c / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const worst = [];
for (const g of ["people", "training", "events", "content", "system"]) {
  const r = await F().evaluate((gid) => {
    document.querySelector('[data-admrail="' + gid + '"]').click();
    const el = document.querySelector(".adm-rail-item.is-active");
    const cs = getComputedStyle(el);
    const ico = el.querySelector(".adm-rail-icon");
    return { bg: cs.backgroundColor,
             label: getComputedStyle(el.querySelector(".adm-rail-label")).color,
             icon: ico ? getComputedStyle(ico).color : cs.color };
  }, g);
  const cr = (a, b) => {
    const L = [lum(a), lum(b)].sort((x, y) => y - x);
    return (L[0] + 0.05) / (L[1] + 0.05);
  };
  worst.push(`${g} ${Math.min(cr(r.label, r.bg), cr(r.icon, r.bg)).toFixed(2)}`);
}
const lowest = Math.min(...worst.map((w) => parseFloat(w.split(" ")[1])));
say(lowest >= 4.5, "every selected section clears 4.5:1, text and icon", worst.join(" · "));

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
