/* One-off probe, 22 Aug 2026: is the sign-in footer centred, and what is in it? */
import { chromium } from "playwright";
import path from "node:path";
const FILE = "file://" + path.resolve("preview/Badger_Supports_Intranet_PREVIEW.html");
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || "/opt/pw-browsers/chromium" });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.emulateMedia({ reducedMotion: "reduce" });
await p.goto(FILE + "#/signin", { waitUntil: "load" });
await p.waitForSelector(".signin-foot", { timeout: 20000 });
const out = await p.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return { sel, left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
      mid: Math.round(r.left + r.width / 2), textAlign: cs.textAlign, maxWidth: cs.maxWidth,
      ml: cs.marginLeft, mr: cs.marginRight, display: cs.display, parent: e.parentElement?.className || "" }; };
  const foot = document.querySelector(".signin-foot");
  return {
    viewport: window.innerWidth,
    boxes: [".signin-screen", ".signin-card", ".signin-outside", ".signin-foot",
            ".signin-foot p:first-child", ".signin-foot p:last-child"].map(box).filter(Boolean),
    footHTML: foot ? foot.innerHTML : null,
    linkText: document.querySelector(".signin-foot a")?.textContent || null,
    ancestry: (() => { const a = []; let e = foot; while (e && a.length < 6) { a.push(e.tagName + "." + (e.className||"")); e = e.parentElement; } return a; })(),
  };
});
console.log(JSON.stringify(out, null, 2));
await b.close();
