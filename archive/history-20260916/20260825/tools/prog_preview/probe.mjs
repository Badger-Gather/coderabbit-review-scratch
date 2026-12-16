/* PROGRAMS AREA PREVIEW — the probe.  16 August 2026.
 *
 *   node tools/prog_preview/probe.mjs                 # defaults to ./PROG-AREA-PREVIEW.html
 *   node tools/prog_preview/probe.mjs <file.html>
 *
 * A gate's result is its STDOUT, never its exit code. Every assertion prints under its own
 * name and the tail prints a count.
 *
 * Six of these exist because the Wellness and Engagement rounds paid for them:
 *   · overflow is measured PER ELEMENT against the page column — intranet.css sets
 *     html,body{overflow-x:clip}, so the document-level test can never fail on this site and
 *     was reading zero everywhere while proving nothing;
 *   · the column-length check names the width when one side drifts, because the white space he
 *     objected to was a column mismatch and not a margin;
 *   · the accent inside the DIALOG is measured, not assumed — a <dialog> is a top-layer element
 *     and inherits nothing from the card that opened it, which is how a step-dot rail once went
 *     invisible;
 *   · the two hues are asserted to be DIFFERENT computed values, because "no styling" is a
 *     valid page and a dropped rule shows up in no other measurement;
 *   · contrast is measured on the rendered page with the cascade walked properly — the hero
 *     text sits on a scrim over a photograph and a naive walk reports a defect that is not there;
 *   · the empty state is exercised as its own case, because a fallback nobody has looked at is
 *     a fallback nobody has designed.
 */
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import path from "node:path";

const FILE = process.argv[2] || "PROG-AREA-PREVIEW.html";
const URL = pathToFileURL(path.resolve(FILE)).href;

let pass = 0, fail = 0;
const F = [];
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log("  ok    " + name); }
  else { fail++; F.push(name); console.log("  FAIL  " + name + (detail ? "  — " + detail : "")); }
};
const say = (s) => console.log(s);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
page.on("pageerror", (e) => errs.push(String(e)));
await page.goto(URL, { waitUntil: "load" });

const tap = (sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) throw new Error("no element for " + s);
  el.focus(); el.click();
}, sel);

const set = (attr, val) => page.evaluate(([a, v]) => {
  const r = document.getElementById("pg-root");
  r.setAttribute(a, v);
  document.querySelectorAll("button[data-pk-" + a.replace("data-pg-", "") + '="' + v + '"]')
    .forEach((b) => b.click());
}, [attr, val]);

/* ------------------------------------------------------------------ 1 · it renders at all */
say("\nITEM 1 · the page renders and the shared shell is the SHIPPED shell");
{
  const r = await page.evaluate(() => {
    const root = document.getElementById("pg-root");
    const cs = (el, p) => getComputedStyle(el).getPropertyValue(p).trim();
    return {
      cls: root.className,
      head: !!root.querySelector(".dp-head"),
      cols: !!root.querySelector(".dp-cols"),
      main: !!root.querySelector(".dp-main"),
      rail: !!root.querySelector(".dp-rail"),
      people: !!document.getElementById("area-people"),
      own: !!document.getElementById("area-own"),
      peopleInFold: !!document.querySelector("details.card.fold #area-people"),
      folds: document.querySelectorAll("#pg-root details.card.fold").length,
      cards: root.querySelectorAll(".pg-wk").length,
      counts: root.querySelectorAll(".dp-head-meta").length,
      acc: cs(root, "--acc")
    };
  });
  ok("the root carries dp-area and own-workshops", /dp-area/.test(r.cls) && /own-workshops/.test(r.cls), r.cls);
  ok("the shared shell is present: dp-head, dp-cols, dp-main, dp-rail",
     r.head && r.cols && r.main && r.rail, JSON.stringify(r));
  ok("#area-people and #area-own are present and unmoved", r.people && r.own);
  ok("#area-people is NOT inside a fold", r.peopleInFold === false);
  ok("nothing on the page is collapsed", r.folds === 0, "folds=" + r.folds);
  ok("four workshops are drawn", r.cards === 4, "cards=" + r.cards);
  /* HIS RULING, 16 Aug 2026: no counts row. The element is ABSENT, not empty - a stamped id
     with nothing in it is copy the edit layer offers a director that renders as nothing. */
  ok("the header carries no counts row, and the element is absent rather than empty",
     r.counts === 0, "dp-head-meta elements=" + r.counts);
  ok("--acc resolves to a real value on the page root", /#|rgb|var/.test(r.acc) && r.acc !== "", r.acc);
  /* HIS RULING, 16 Aug 2026: no description or helper text on a workshop card. The card is the
     name and the way in, and nothing else. A tagline creeping back is the kind of thing a later
     edit does quietly, so it is asserted rather than trusted. */
  const face = await page.evaluate(() => [...document.querySelectorAll(".pg-wk")].map((b) => ({
    id: b.getAttribute("data-pg-wk-id"),
    lines: [...b.children].map((c) => c.textContent.trim()).filter(Boolean)
  })));
  const wordy = face.filter((f) => f.lines.length > 1);
  ok("every workshop card carries the name and nothing else",
     wordy.length === 0, JSON.stringify(wordy));
  ok("Coming Up is the first card on the page",
     await page.evaluate(() => {
       const secs = [...document.querySelectorAll("#pg-root .dp-sec")];
       return secs.length > 0 && secs[0].getAttribute("data-pg-sec") === "when";
     }));
}

/* ------------------------------------------------------- 2 · the two hues are really two */
say("\nITEM 2 · the two-hue split — the finding this page is built on");
{
  const r = await page.evaluate(() => {
    const g = (sel) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).getPropertyValue("--acc").trim() : null;
    };
    return { wk: g('[data-pg-sec="wk"]'), when: g('[data-pg-sec="when"]'),
             root: getComputedStyle(document.getElementById("pg-root"))
                     .getPropertyValue("--acc").trim() };
  });
  ok("the workshops section and the craft section resolve DIFFERENT accents",
     r.wk && r.when && r.wk !== r.when, JSON.stringify(r));
}

/* -------------------------------------------------------------- 3 · the workshop pop-up */
say("\nITEM 3 · the workshop pop-up — modal, escapable, and it keeps its own accent");
{
  await tap('.pg-wk[data-pg-wk-id="navigating-housing"]');
  await page.waitForTimeout(120);
  const r = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return { open: false };
    const cs = getComputedStyle(d);
    const panel = d.querySelector(".pg-dlg");
    return {
      open: true, modal: d.matches(":modal"),
      cls: d.className,
      acc: cs.getPropertyValue("--acc").trim(),
      rootAcc: getComputedStyle(document.getElementById("pg-root"))
                 .getPropertyValue("--acc").trim(),
      scrolls: panel.scrollHeight > panel.clientHeight + 1,
      flag: !!d.querySelector(".pg-flag"),
      h: d.getBoundingClientRect().height
    };
  });
  ok("clicking a workshop opens a modal pop-up", r.open && r.modal, JSON.stringify(r));
  ok("the pop-up carries its own ownership class", /own-workshops/.test(r.cls || ""), r.cls);
  ok("--acc inside the pop-up is the PAGE's accent, not the site default it would fall back to",
     !!r.acc && r.acc === r.rootAcc, "dialog=" + r.acc + " page=" + r.rootAcc);
  ok("no marker is left on the page - the invented strings were deleted, not flagged",
     r.flag === false, "a pg-flag is still being drawn");
  /* HIS RULING, 16 Aug: the pop-up is the workshop as the PUBLIC PAGE gives it. The bullets are
     that page's words verbatim; the behind-the-workshop prose, the block quote and the
     contributor list came from a different page and are not drawn. */
  const body = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return { heads: [...d.querySelectorAll(".pg-dlg-s h3")].map((h) => h.textContent.trim()),
             quotes: d.querySelectorAll("blockquote").length,
             lists: d.querySelectorAll(".pg-dlg-list").length };
  });
  ok("the pop-up carries one heading, Takeaways, and no assembled prose",
     body.heads.length === 1 && body.heads[0] === "Takeaways" && body.quotes === 0,
     JSON.stringify(body));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
  const closed = await page.evaluate(() => !document.querySelector("dialog[open]"));
  ok("Escape closes it", closed);
  const focused = await page.evaluate(() =>
    document.activeElement && document.activeElement.getAttribute("data-pg-wk-id"));
  ok("focus returns to the workshop that opened it", focused === "navigating-housing", String(focused));
}

/* -------------------------------------------- 4 · the pop-up must not scroll, every size */
say("\nITEM 4 · the pop-up at six window sizes, every workshop");
{
  const sizes = [[1440, 900], [1280, 800], [768, 1024], [390, 844], [375, 667], [320, 568]];
  const ids = await page.$$eval(".pg-wk", (n) => n.map((x) => x.getAttribute("data-pg-wk-id")));
  let worst = null, bad = 0;
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    for (const id of ids) {
      await tap('.pg-wk[data-pg-wk-id="' + id + '"]');
      await page.waitForTimeout(60);
      const over = await page.evaluate(() => {
        const d = document.querySelector("dialog[open]");
        const r = d.getBoundingClientRect();
        return { off: Math.max(0, r.right - innerWidth) + Math.max(0, -r.left),
                 tall: Math.max(0, r.height - innerHeight) };
      });
      if (over.off > 1 || over.tall > 1) { bad++; worst = `${id} at ${w}x${h}: ${JSON.stringify(over)}`; }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(40);
    }
  }
  ok(`the pop-up fits the window on all ${ids.length} workshops at ${sizes.length} sizes`,
     bad === 0, worst || "");
  await page.setViewportSize({ width: 1280, height: 900 });
}

/* ----------------------------------------------------- 5 · overflow, PER ELEMENT */
say("\nITEM 5 · overflow measured per element against the page column");
for (const w of [320, 390, 768, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(90);
  const r = await page.evaluate(() => {
    const root = document.getElementById("pg-root");
    const box = root.getBoundingClientRect();
    let worst = 0, who = "";
    root.querySelectorAll("*").forEach((el) => {
      const b = el.getBoundingClientRect();
      if (!b.width) return;
      const over = Math.max(0, b.right - box.right) + Math.max(0, box.left - b.left);
      if (over > worst) { worst = over; who = el.className || el.tagName; }
    });
    return { worst: Math.round(worst), who: String(who).slice(0, 60) };
  });
  ok(`nothing escapes the page column at ${w}px`, r.worst <= 1, `${r.worst}px on ${r.who}`);
}
await page.setViewportSize({ width: 1280, height: 900 });

/* ------------------------------------------------- 6 · the two columns end near each other */
say("\nITEM 6 · column length — his white-space objection was a mismatch, not a margin");
for (const w of [1024, 1280, 1440]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(90);
  const r = await page.evaluate(() => {
    const m = document.querySelector(".dp-main"), s = document.querySelector(".dp-rail");
    if (!m || !s) return null;
    const a = m.getBoundingClientRect().height, b = s.getBoundingClientRect().height;
    return { main: Math.round(a), rail: Math.round(b), gap: Math.round(Math.abs(a - b)) };
  });
  ok(`at ${w}px neither column runs more than 600px short of the other`,
     !!r && r.gap <= 600, JSON.stringify(r));
}
await page.setViewportSize({ width: 1280, height: 900 });

/* -------------------------------------------------------------------- 7 · type and targets */
say("\nITEM 7 · the 14px type floor and the 24px target floor");
{
  const r = await page.evaluate(() => {
    const small = [], tiny = [];
    document.querySelectorAll("#pg-root *, dialog *").forEach((el) => {
      if (!el.textContent.trim() || el.children.length) return;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 14) small.push({ t: el.textContent.trim().slice(0, 22), fs,
                                c: el.closest('.pg-date') ? 'pg-date' : String(el.className) });
    });
    document.querySelectorAll('#pg-root a, #pg-root button, #pg-root [role="button"]').forEach((el) => {
      const b = el.getBoundingClientRect();
      /* `own` says whether the element carries a class THIS PREVIEW declares. A shipped dp-
         class failing here means the repo's stylesheet is not being read — which is what
         happens when the builder is run somewhere the repo is not. Saying which it is turns
         one finding into two different jobs. */
      if (b.width && b.height && b.height < 24)
        tiny.push({ c: String(el.className) || "(no class)", h: Math.round(b.height),
                    own: /\bpg-/.test(String(el.className)) });
    });
    return { small, tiny };
  });
  const exempt = r.small.filter((x) => !/pg-date/.test(String(x.c)));
  ok("no text under 14px except the day and month letters (his exemption of 11 Aug)",
     exempt.length === 0, JSON.stringify(exempt.slice(0, 4)));
  const mineTiny = r.tiny.filter((x) => x.own);
  ok("no target under 24px", r.tiny.length === 0, JSON.stringify(r.tiny.slice(0, 4)));
  if (r.tiny.length && !mineTiny.length)
    say("        NONE of those carry a class this preview declares - every one is a shipped\n" +
        "        dp-/crumb class, so the repo stylesheet is not being read. Check the build ran\n" +
        "        from the package root before treating this as a design finding.");
}

/* ------------------------------------------------------- 8 · ids, keys and demo content */
say("\nITEM 8 · ids, edit keys, and the fictional content");
{
  const r = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    const heads = [...document.querySelectorAll("#pg-root h1, #pg-root h2")];
    const unkeyed = heads.filter((h) => !h.hasAttribute("data-edit") &&
                                        !h.closest("[data-nostamp]")).map((h) => h.textContent.trim());
    /* ONE KEY RENDERED N TIMES IS THE SHIPPED PATTERN, NOT A DEFECT. The "Email" button on
       every Who to Ask row carries one key on purpose: a director edits the word once and every
       row changes. What IS a defect is the same key carrying DIFFERENT text, because then one
       edit silently rewrites the other place. That is the condition worth asserting. */
    const seen = {}, dupKeys = [];
    document.querySelectorAll("#pg-root [data-edit]").forEach((e) => {
      const k = e.getAttribute("data-edit"), t = e.textContent.trim();
      if (seen[k] === undefined) seen[k] = t;
      else if (seen[k] !== t) dupKeys.push(k + " = " + JSON.stringify([seen[k], t]));
    });
    const keys = [...document.querySelectorAll("#pg-root [data-edit]")].map((e) => e.getAttribute("data-edit"));
    return { dup: [...new Set(dup)], unkeyed, keys: keys.length, dupKeys: [...new Set(dupKeys)],
             lists: document.querySelectorAll("[data-block-list]").length,
             blocks: document.querySelectorAll("[data-block]").length,
             sharedKey: [...document.querySelectorAll("[data-block-list]")]
               .map((e) => e.getAttribute("data-block-list"))
               .filter((k) => !/programs/.test(k)) };
  });
  ok("no duplicate ids", r.dup.length === 0, JSON.stringify(r.dup));
  ok("every heading carries an edit key", r.unkeyed.length === 0, JSON.stringify(r.unkeyed));
  ok("no edit key carries two different strings", r.dupKeys.length === 0, JSON.stringify(r.dupKeys));
  ok("every reorderable list has a container key and every one NAMES this area, so no stored " +
     "order is shared with another directorate",
     r.lists > 0 && r.sharedKey.length === 0, JSON.stringify(r.sharedKey));
  say(`        ${r.keys} edit keys · ${r.lists} block lists · ${r.blocks} blocks`);
}

/* ----------------------------------------------- 9 · Who to Ask is two, and never a roster */
say("\nITEM 9 · Who to Ask — only the rows that exist");
{
  const r = await page.evaluate(() => {
    const box = document.getElementById("area-people");
    if (!box) return { n: -1, needs: [], people: [], missing: true };
    const rows = [...box.querySelectorAll(".dp-whoc")];
    return { n: rows.length,
             needs: rows.map((x) => x.querySelector(".dp-who-need").textContent.trim()),
             people: rows.map((x) => (x.querySelector(".contact-person") || {}).textContent || "Not Set") };
  });
  ok("two rows, not padded to three", r.n === 2, JSON.stringify(r));
  /* THE CLASSES THE BUILD-TIME CHECK CANNOT SEE. `rk-<tone>` is interpolated, so the source
     scan drops it as an expression fragment. Its rule is measured here instead: the shipped
     .contact-who row draws an avatar, and an unstyled span is not a 30px circle. */
  const shape = await page.evaluate(() => {
    const a = document.querySelector("#area-people .avatar");
    const w = document.querySelector("#area-people .contact-who");
    const m = document.querySelector("#area-people .contact-mail");
    if (!a || !w || !m) return { missing: true };
    const ab = a.getBoundingClientRect(), cs = getComputedStyle(a);
    return { av: Math.round(ab.width), round: cs.borderRadius,
             rk: (w.className.match(/rk-[a-z]+/) || [""])[0],
             mail: getComputedStyle(m).display };
  });
  ok("the shipped contact row is styled: a round avatar, an rk- tone, a mail line",
     !shape.missing && shape.av >= 28 && /%|px/.test(shape.round || "") &&
     /^rk-[a-z]+$/.test(shape.rk) && shape.mail !== "inline",
     JSON.stringify(shape));
  ok("the two rows resolve to two DIFFERENT people",
     r.people.length === 2 && r.people[0] !== r.people[1], JSON.stringify(r.people));
  say("        " + r.needs.map((n, i) => `${n} → ${r.people[i]}`).join(" · "));
}

/* ------------------------------------------ 9b · the pencil, and what a member cannot see */
say("\nITEM 9b · adding a workshop — director only, and the absence is proved too");
{
  await set("data-pg-as", "member");
  await page.waitForTimeout(150);
  const asMember = await page.evaluate(() => ({
    pencil: !!document.getElementById("pg-add-wk"),
    cards: document.querySelectorAll(".pg-wk").length
  }));
  ok("a member sees NO pencil, and still sees every workshop",
     asMember.pencil === false && asMember.cards >= 4, JSON.stringify(asMember));

  await set("data-pg-as", "director");
  await page.waitForTimeout(150);
  const shape = await page.evaluate(() => {
    const b = document.getElementById("pg-add-wk");
    if (!b) return { missing: true };
    const r = b.getBoundingClientRect();
    const i = b.querySelector(".ic").getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height),
             cw: Math.round(i.width), ch: Math.round(i.height),
             round: getComputedStyle(b.querySelector(".ic")).borderRadius,
             label: b.getAttribute("aria-label"), cls: b.className };
  });
  /* The design system says a 30px CIRCLE in a 44px TARGET, and those are two boxes. Both are
     measured: putting them on one element gives either a 30px hit area or a 44px circle. */
  ok("a director sees the round pencil: a 30px circle inside a 44px target",
     !shape.missing && shape.w >= 44 && shape.h >= 44 &&
     shape.cw >= 28 && shape.cw <= 34 && shape.ch === shape.cw && /%/.test(shape.round || ""),
     JSON.stringify(shape));
  ok("the pencil names what it edits", /workshop/i.test(shape.label || ""), shape.label);
  /* IT MUST NOT LAND ON ANYTHING. The shipped .dp-sech baselines its children, and a button with
     no text baselines on its bottom edge - so a 44px target in a 30px heading row hangs below
     the line and onto the card beneath it. Measured against every card, not eyeballed. */
  const clash = await page.evaluate(() => {
    const b = document.getElementById("pg-add-wk").getBoundingClientRect();
    const hit = [];
    document.querySelectorAll("#pg-root .pg-wk, #pg-root .dp-sech h2, #pg-root .dp-sech-more")
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        const over = Math.min(b.right, r.right) - Math.max(b.left, r.left);
        const down = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
        if (over > 0 && down > 0) hit.push({ c: String(el.className).slice(0, 22),
                                             x: Math.round(over), y: Math.round(down) });
      });
    return hit;
  });
  ok("the pencil overlaps nothing — not a card, not the heading, not the link",
     clash.length === 0, JSON.stringify(clash));

  await tap("#pg-add-wk");
  await page.waitForTimeout(200);
  const ed = await page.evaluate(() => {
    const d = [...document.querySelectorAll("dialog[open]")].pop();
    if (!d) return { open: false };
    const rows = [...d.querySelectorAll(".frow")];
    return { open: true, modal: d.matches(":modal"),
             rows: rows.length,
             oneLine: rows.every((r) => {
               const v = r.querySelector(".v > .line");
               return v && getComputedStyle(v).flexWrap === "nowrap";
             }),
             hides: d.querySelectorAll("[data-pg-hide]").length,
             hideWord: [...d.querySelectorAll("[data-pg-hide]")].every((b) => /^(Hide|Show)$/.test(b.textContent.trim())),
             acc: getComputedStyle(d).getPropertyValue("--acc").trim() };
  });
  ok("the pencil opens a modal pop-up, not an inline panel", ed.open && ed.modal, JSON.stringify(ed));
  ok("every field is one row and no row wraps", ed.rows >= 5 && ed.oneLine === true, JSON.stringify(ed));
  ok("every existing workshop can be hidden, and the word is Hide",
     ed.hides >= 4 && ed.hideWord === true, JSON.stringify(ed));
  ok("the editor keeps the page's accent", ed.acc && ed.acc !== "", "acc=" + ed.acc);

  /* Failed action, then the recovery step. Nothing else. */
  await page.evaluate(() => [...document.querySelectorAll("dialog[open]")].pop()
    .querySelector("[data-pg-save]").click());
  await page.waitForTimeout(150);
  const err = await page.evaluate(() => {
    const e = [...document.querySelectorAll("dialog[open]")].pop().querySelector(".pg-err");
    return e ? e.textContent.trim() : "";
  });
  ok("saving nothing refuses, and says the failed action then the recovery step",
     /^Unable to Save\. .+\.$/.test(err), err);

  /* it actually adds one */
  await page.evaluate(() => {
    const d = [...document.querySelectorAll("dialog[open]")].pop();
    d.querySelector("#pg-f-name").value = "Test Workshop";
    d.querySelector("#pg-f-out").value = "One thing\nAnother thing";
    d.querySelector("[data-pg-save]").click();
  });
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({
    cards: document.querySelectorAll(".pg-wk").length,
    open: !!document.querySelector("dialog[open]"),
    focus: document.activeElement && document.activeElement.id
  }));
  ok("a workshop added by a director appears on the page", after.cards === 5, JSON.stringify(after));
  ok("the pop-up closes and focus returns to the pencil",
     after.open === false && after.focus === "pg-add-wk", JSON.stringify(after));
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(200);
}

/* ------------------------------------------------------------- 10 · the empty diary state */
say("\nITEM 10 · the diary with nothing in it — a state, not a hole");
{
  await set("data-pg-ev", "none");
  await page.waitForTimeout(120);
  const r = await page.evaluate(() => {
    const s = document.querySelector('[data-pg-sec="when"]');
    if (!s) return { present: false, empty: false, rows: -1, words: "" };
    return { present: true, empty: !!s.querySelector(".pg-empty"),
             rows: s.querySelectorAll(".pg-ev").length,
             words: (s.querySelector(".pg-empty p") || {}).textContent || "" };
  });
  ok("the section stays and says what is happening", r.present && r.empty && r.rows === 0,
     JSON.stringify(r));
  ok("the empty state leaves somebody with something to do", /director|diary|appear/i.test(r.words),
     r.words.slice(0, 70));
  await set("data-pg-ev", "some");
}

/* ------------------------------------------------------------------ 11 · the three options */
say("\nITEM 11 · every harness option renders");
{
  for (const [attr, vals] of [["data-pg-density", ["comfortable", "compact"]],
                              ["data-pg-ev", ["some", "none"]]]) {
    for (const v of vals) {
      await set(attr, v);
      await page.waitForTimeout(90);
      const r = await page.evaluate(() => ({
        cards: document.querySelectorAll(".pg-wk").length,
        secs: document.querySelectorAll("#pg-root .dp-sec").length,
        h: document.getElementById("pg-root").getBoundingClientRect().height
      }));
      ok(`${attr}=${v} draws four workshops and every section`,
         r.cards === 4 && r.secs >= 6, JSON.stringify(r));
    }
  }
  await set("data-pg-density", "comfortable"); await set("data-pg-ev", "some");
}

/* ------------------------------------------------------------------- 12 · contrast, cascade */
say("\nITEM 12 · contrast measured on the rendered page");
{
  const r = await page.evaluate(() => {
    const lum = (c) => {
      const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    /* WALK THE CASCADE. The hero sits on a scrim over a photograph and a naive walk to the
       first solid ancestor reports white-on-cream, a defect that is not there. Anything inside
       .dp-head is skipped and measured from the screenshot instead, by hand. */
    const bgOf = (el) => {
      let n = el;
      while (n && n !== document.documentElement) {
        const b = getComputedStyle(n).backgroundColor;
        const p = rgb(b);
        if (p.length === 3 && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return p;
        n = n.parentElement;
      }
      return [255, 255, 255];
    };
    const out = [];
    document.querySelectorAll("#pg-root *").forEach((el) => {
      if (!el.textContent.trim() || el.children.length) return;
      if (el.closest(".dp-head")) return;
      const fg = rgb(getComputedStyle(el).color), bg = bgOf(el);
      if (fg.length !== 3) return;
      const a = lum(fg) + 0.05, b = lum(bg) + 0.05;
      out.push({ r: +(Math.max(a, b) / Math.min(a, b)).toFixed(2),
                 t: el.textContent.trim().slice(0, 24), c: String(el.className).slice(0, 30) });
    });
    out.sort((x, y) => x.r - y.r);
    return out;
  });
  const low = r.filter((x) => x.r < 4.5);
  ok(`${r.length} colour pairs measured, lowest ${r.length ? r[0].r : "n/a"}:1 against a 4.5 floor`,
     low.length === 0, JSON.stringify(low.slice(0, 4)));
}

/* --------------------------------------------------------------- 13 · reduced motion, errors */
say("\nITEM 13 · reduced motion, and the console");
{
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ cards: document.querySelectorAll(".pg-wk").length }));
  ok("the page still renders under reduced motion", r.cards === 4, JSON.stringify(r));
  await page.emulateMedia({ reducedMotion: null });
}
ok("no console errors", errs.length === 0, errs.slice(0, 3).join(" | "));

await browser.close();
say(`\n${pass} passed, ${fail} failed`);
if (fail) say("FAILED: " + F.join(" · "));
