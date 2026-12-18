/* A form in Portal › My forms, in a real browser, Chromium and WebKit (Safari's engine), against slow, failed and lost
 * answers (portal/myforms.js, lib/form-render.js, lib/form-flow.js › sendForm): a Send with problems lists them in the
 * error pop-up (17 November 2026), the line under each question staying, and confirming the pop-up puts the focus on
 * the first question to fix; Send pressed twice sends once; a Send that fails opens the pop-up in front of the
 * person, and sending again after a lost answer keeps one response; a Send while a file is still uploading waits
 * sends that file; choosing a file keeps the focus; and a form changed while it was open is drawn again with the answers
 * kept. Fictional trainee and files only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

const TRAINEE = "jules.bennett@example.org";   // a Student Supporter still in training: the onboarding forms are theirs
const P = "#my-onboarding_form";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c60000000049454e44ae426082", "hex");
let db, site, cookie, pid;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  cookie = await sessionFor(TRAINEE);
  pid = await personId(TRAINEE);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const responses = async () => (await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE person_id = $1 AND form_key = 'onboarding_form'`, [pid]))[0].n;
const asked = (log, action) => log.filter((x) => x.action === action);
/* Each check starts from a form never sent, with no files: what one browser's checks sent would otherwise fill the next's. */
const unsent = async () => { await sql(`DELETE FROM form_files WHERE person_id = $1`, [pid]); await sql(`DELETE FROM form_responses WHERE person_id = $1`, [pid]); };

function holder() {
  let release; const gate = new Promise((r) => { release = r; });
  return { release: () => release(), hold: async (fetch, fn) => { await gate; return fn ? rewritten(fetch, fn) : { response: await fetch() }; } };
}

async function open(page) {
  await page.goto(`${site.origin}/portal/#/myforms/onboarding_form`);
  await page.waitForSelector(`${P}-majors`, { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
}
async function choose(page, id, name, buffer, mimeType) {
  await page.setInputFiles(`${P}-${id}`, { name, mimeType, buffer });
}
const ready = (page, id, name) => page.waitForFunction(([sel, n]) => document.querySelector(sel).closest(".q-file").querySelector(".file-status").textContent.includes(n),
  [`${P}-${id}`, name], { timeout: 10000 });
async function fill(page) {
  await choose(page, "rrr", "rrr.png", PNG, "image/png"); await ready(page, "rrr", "rrr.png");
  await page.fill(`${P}-wiscard`, "123456");
  await page.selectOption(`${P}-tshirt`, { index: 1 });
  await page.fill(`${P}-majors`, "Fictional Studies");
}
const send = (page) => page.locator("form .form-sheet-foot .btn-primary");
const sent = (page) => page.waitForSelector("#main a[href='#/myforms'].btn-primary", { timeout: 10000 });
const focusInView = (page) => page.evaluate(() => {
  const a = document.activeElement; const r = a.getBoundingClientRect();
  return { tag: a.tagName, cls: a.className, inView: a !== document.body && r.bottom > 0 && r.top < innerHeight };
});
const unexpected = (errors) => errors.filter((e) => !/Failed to load resource/.test(e));

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    await unsent();
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie, { width: 390, height: 844 });
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };

  test(`a Send with problems lists them in the error pop-up, and confirming it puts the focus on the first question (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await open(page);
    await send(page).click();
    const pop = page.locator("dialog.error-dialog[open]");
    await pop.waitFor();
    const f = await focusInView(page);
    assert.equal(f.inView, true, "the focus is in the pop-up, on screen");
    assert.ok(await pop.locator(".error-popup-body li").count() >= 4, "every required question is listed");
    // The Safety Exit link lives inside the open pop-up (the owner's ruling, 28 November
    // 2026: the exit is never blocked), so the counts here leave it out — the rule they
    // pin is about the pop-up's own words, not the page's exit.
    assert.equal(await pop.locator("a:not(.safety-exit)").count(), 0, "the pop-up lists the questions as words, not links");
    await pop.locator("button.btn-primary").click();
    await pop.waitFor({ state: "detached" });
    const where = await page.evaluate(() => {
      const a = document.activeElement;
      const bad = [...document.querySelectorAll(".field-error")].filter((el) => !el.hidden);
      return { lines: bad.length, inside: !!(bad[0] && bad[0].closest(".q") && bad[0].closest(".q").contains(a)) };
    });
    assert.ok(where.lines >= 4, "the line under each question is still shown");
    assert.equal(where.inside, true, "confirming puts the focus in the first question to fix");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`choosing a file with the keyboard keeps the focus on it (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    await open(page);
    const held = holder();
    hooks["myforms.upload"] = ({ fetch }) => held.hold(fetch);
    await page.focus(`${P}-rrr`);
    await choose(page, "rrr", "rrr.png", PNG, "image/png");
    await sleep(300);
    assert.equal(await page.evaluate(() => document.activeElement.id), "my-onboarding_form-rrr", "the focus stays while it uploads");
    held.release(); await ready(page, "rrr", "rrr.png");
    assert.equal(await page.evaluate(() => document.activeElement.id), "my-onboarding_form-rrr", "and once it has uploaded");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`Send pressed twice sends once (${name})`, opts, () => inBrowser(async ({ page, hooks, log, errors }) => {
    await open(page); await fill(page);
    const held = holder();
    hooks["myforms.submit"] = ({ fetch }) => held.hold(fetch);
    const before = await responses();
    await send(page).dblclick();
    await page.focus(`${P}-majors`); await page.keyboard.press("Enter");
    await sleep(500);
    held.release(); await sent(page);
    assert.equal(asked(log, "myforms.submit").length, 1, "one Send reached the server");
    assert.equal(await responses(), before + 1);
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a Send that fails opens the error pop-up, and sending again after a lost answer keeps one response (${name})`, opts, () => inBrowser(async ({ page, hooks, log, errors }) => {
    await open(page); await fill(page);
    const before = await responses();
    // The server takes the answers, and the answer never reaches the browser.
    hooks["myforms.submit"] = async ({ route, fetch }) => { delete hooks["myforms.submit"]; await fetch(); await route.abort("failed"); return "handled"; };
    await send(page).click();
    const pop = page.locator("dialog.error-dialog[open]");
    await pop.waitFor({ timeout: 10000 });
    assert.match(await pop.locator(".error-popup-body").textContent(), /\S/, "the failure is stated in the pop-up");
    const f = await focusInView(page);
    assert.equal(f.inView, true, `the focus is on screen after the failure: ${JSON.stringify(f)}`);
    await pop.locator("button.btn-primary").click();
    await pop.waitFor({ state: "detached" });
    await send(page).click();
    await sent(page);
    const ids = asked(log, "myforms.submit").map((x) => x.body.commandId);
    assert.equal(ids.length, 2);
    assert.ok(ids[0] && ids[0] === ids[1], "the same answers went with the same id");
    assert.equal(await responses(), before + 1, "the second Send was the same response, not another");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a Send while a file is still uploading waits for it and sends that file (${name})`, opts, () => inBrowser(async ({ page, hooks, log, errors }) => {
    await open(page); await fill(page);
    const held = holder();
    let newId = null;
    hooks["myforms.upload"] = ({ fetch }) => held.hold(fetch, (j) => { newId = j.file.id; });
    await choose(page, "rrr", "newer.png", PNG, "image/png");
    await send(page).click();
    await sleep(800);
    assert.equal(asked(log, "myforms.submit").length, 0, "nothing sent while the file is on its way");
    held.release();
    await sent(page);
    const out = asked(log, "myforms.submit");
    assert.equal(out.length, 1);
    assert.equal(out[0].body.answers.rrr, newId, "the file just chosen is the one sent");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a form changed while it was open is drawn again with the answers kept (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    // The page gets the form without its last question; the server's form still asks it.
    hooks["myforms.form"] = ({ fetch }) => { delete hooks["myforms.form"]; return rewritten(fetch, (j) => {
      for (const s of j.form.def.sections) s.questions = s.questions.filter((q) => q.id !== "majors");
    }); };
    await page.goto(`${site.origin}/portal/#/myforms/onboarding_form`);
    await page.waitForSelector(`${P}-tshirt`, { timeout: 15000 }); await page.waitForLoadState("networkidle");
    assert.equal(await page.locator(`${P}-majors`).count(), 0);
    await choose(page, "rrr", "rrr.png", PNG, "image/png"); await ready(page, "rrr", "rrr.png");
    await page.fill(`${P}-wiscard`, "123456");
    await page.selectOption(`${P}-tshirt`, { index: 1 });
    await send(page).click();
    await page.waitForSelector(`${P}-majors`, { timeout: 10000 });
    const pop = page.locator("dialog.error-dialog[open]");
    await pop.waitFor();
    assert.match(await pop.textContent(), /changed/i, "the pop-up says the form changed");
    assert.equal(await pop.locator("a:not(.safety-exit)").count(), 0, "the pop-up names the questions as words, not links");
    assert.equal(await page.inputValue(`${P}-wiscard`), "123456", "the answers given are kept");
    assert.equal(await page.$eval(`${P}-tshirt`, (s) => s.selectedIndex), 1);
    assert.match(await page.locator(`${P}-rrr`).locator("xpath=..").textContent(), /rrr\.png/, "and the files");
    await pop.locator("button.btn-primary").click();
    await pop.waitFor({ state: "detached" });
    await page.fill(`${P}-majors`, "Fictional Studies");
    await send(page).click();
    await sent(page);
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));
}
