/* THE TUTORIALS' PRACTICE COPY — the owner, 17 October 2026: "when you are in a tutorial the website should load into a
 * testing environment for just the tutorial, show you everything and then have you exit the testing environment".
 *
 * A tutorial runs the real portal pages, answered from a recording instead of the server (api.js › setSandbox): the
 * screens of a fictional SPILL at every step, fictional applicants, a flagged SPILL, practice SPILLs and the running
 * of SPILL, each as the fictional person whose role it is (ops/tutorial-scenes.mjs records them from the dev server
 * into site/assets/tutorial/scenes.json, served to signed-in users by the tutorial.scenes action). So every step can
 * be shown filled in, to anyone, whatever is happening on the live
 * SPILL — and nothing is real: no question reaches the server, and anything that would save or send is answered
 * "this is the practice copy" (errors.tutorial.readonly). Times in the recording are moved to now, so a deadline reads
 * as it did when it was recorded.
 *
 * While it runs, the header, the counts and the pages are the fictional person's, under a line saying so, and the
 * address doesn't change (no history entries), so Back leaves the tutorial. Closing the tutorial — its last button,
 * its X or Escape — ends the practice copy and puts back the page, the account and the scroll position it began from. */

import { call, setSandbox, inSandbox } from "../lib/api.js";
import { swapMerged, restoreMerged } from "../lib/content.js";
import { h, t, md, announce } from "./ui.js";
import { walk } from "./coach.js";
import { iconSvg } from "/shared/icons.mjs";
import { titleKey, wordsKey } from "./tutorials.js";

export { inSandbox };

/* The recording is served by the tutorial.scenes action (the split, 15 November 2026): it is
 * fictional, but it also carries the portal's answer shapes, so it is no longer a public file.
 * One tutorial at a time, under a version stamp (the speed fix, 26 November 2026): opening a
 * tutorial asks only for the scenes its stops name — the server answers with those scenes,
 * every scene of the same fictional people, their roles, and the shared answers only for a
 * tutorial that walks the Website & Email screens — and the reply is held in browser storage
 * with its stamp, the way the portal content copy is held, so opening the same tutorial
 * again while the recording stands is answered "unchanged" and plays from the held copy.
 * Signing out drops the held copies with the rest (lib/staff-data.js › dropStaffData). */
const sceneLoads = new Map();
const TUTORIAL_SCENES_PREFIX = "spill.tutorialScenes.";
function heldScenes(id) {
  try {
    const held = JSON.parse(localStorage.getItem(TUTORIAL_SCENES_PREFIX + id) || "null");
    return held && typeof held.version === "string" && held.reply ? held : null;
  } catch { return null; }
}
function keepScenes(id, version, reply) {
  if (!version) return;
  try { localStorage.setItem(TUTORIAL_SCENES_PREFIX + id, JSON.stringify({ version, reply })); }
  catch { /* storage off or full: the next open asks in full */ }
}
const scenesFor = (tut) => {
  if (!sceneLoads.has(tut.id)) {
    const ids = [...new Set(tut.stops.map((s) => s.scene).filter(Boolean))];
    const held = heldScenes(tut.id);
    const ask = (full) => call("tutorial.scenes", full ? { scenes: ids } : { scenes: ids, knownVersion: held.version }, { persistent: true });
    const p = (held ? ask(false) : ask(true)).then((r) => {
      if (r && r.unchanged) {
        if (held) return held.reply;
        // "Unchanged" with nothing held (the storage went away mid-call): ask once more in full.
        return ask(true).then((full) => { keepScenes(tut.id, full.version, full); return full; });
      }
      keepScenes(tut.id, r && r.version, r);
      return r;
    }).catch((e) => { sceneLoads.delete(tut.id); throw e; });
    sceneLoads.set(tut.id, p);
  }
  return sceneLoads.get(tut.id);
};

/* The recording's times, moved forward by how long ago it was made. */
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function shift(v, by) {
  if (typeof v === "string") return STAMP.test(v) ? new Date(Date.parse(v) + by).toISOString() : v;
  if (Array.isArray(v)) return v.map((x) => shift(x, by));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, by)]));
  return v;
}

/* What is running now: { title, name } for the line above the page (app.js), or null. `self`: the account it was
 * started from (its editing pencil stays theirs, app.js › fab). `missed`: what the pages asked that the recording
 * couldn't answer (ops/tutorial-scenes.mjs reads it to check every tutorial after recording). */
export const running = { now: null, self: null, missed: [] };

const shown = (el) => (el && el.getClientRects().length ? el : null);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Run one tutorial (tutorials.js). Resolves false if the practice copy couldn't open. */
export async function runTutorial(ctx, tut, { opener = null } = {}) {
  if (running.now || document.querySelector("dialog.coach")) return false;
  let data;
  try { data = await scenesFor(tut); } catch (e) { console.error("tutorial:", e); announce(t("help.sandbox.failed")); return false; }
  const stops = tut.stops.filter((s, n) => n || s.scene);
  if (!stops.length || !data.scenes[stops[0].scene]) { announce(t("help.sandbox.failed")); return false; }
  const by = Date.now() - Date.parse(data.capturedAt);
  const before = { me: ctx.me, hash: location.hash || "#/", y: window.scrollY };
  running.self = ctx.me;
  // The recording's stored words (ops/tutorial-scenes.mjs): production carries the
  // People heading as a stored value, and no scene recording holds it — the heading
  // is a session answer (portal.content), not scene data. The recording keeps the
  // stored value at its top, the practice copy reads it while it runs, and the
  // person's own words go back when it ends (leave, below).
  const prevContent = data.content ? swapMerged(data.content) : null;
  let scene = null;
  let shownScene = null;

  // Each question answered from the screen in view, else any screen of the same person; never the server.
  const same = (p, q) => JSON.stringify(p || {}) === JSON.stringify(q || {});
  const pick = (list, action, payload, exact) => list.filter(([a, p]) => a === action && (!exact || same(p, payload))).pop();
  setSandbox(async (action, payload) => {
    if (!scene) return { ok: false, code: "tutorial.readonly" };
    if (action === "me") return shift(data.roles[scene.role], by);
    // Session-level answers (the editor's definitions) were recorded once, in `shared`: they
    // are the same for every screen and whoever the tutorial is walking as.
    if (data.shared) { const s = pick(data.shared, action, payload, true) || pick(data.shared, action, payload, false); if (s) return shift(s[2], by); }
    const mine = Object.values(data.scenes).filter((s) => s.role === scene.role);
    const hit = pick(scene.answers, action, payload, true) || mine.map((s) => pick(s.answers, action, payload, true)).find(Boolean)
      || pick(scene.answers, action, payload, false) || mine.map((s) => pick(s.answers, action, payload, false)).find(Boolean);
    if (!hit) running.missed.push(action);
    return hit ? shift(hit[2], by) : { ok: false, code: "tutorial.readonly" };
  });

  const chip = h("p", { class: "coach-sandbox" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("flask", { size: 16, strokeWidth: 2.2 }) }), h("span", {}));
  const title = t(titleKey(tut));
  const goTo = async (id) => {
    const next = data.scenes[id];
    if (!next) return;
    const changed = !scene || scene.role !== next.role;
    scene = next;
    const me = shift(data.roles[next.role], by);
    if (changed) {
      ctx.me = me;
      running.now = { title, name: me.person.name };
      chip.lastChild.textContent = t("help.sandbox.chip", { name: me.person.name });
    }
    await ctx.show(next.hash, { rebuild: changed });
    shownScene = id;
  };

  // Where each stop is: the screen its stop (or an earlier one) names; then what it points at, once that is drawn.
  const sceneOf = (s) => { let id = null; for (const x of stops) { if (x.scene) id = x.scene; if (x === s) return id; } return id; };
  const locate = async (s) => {
    const id = sceneOf(s);
    if (id !== shownScene || s.act) await goTo(id);
    if (s.act) {
      let b = null;
      for (let n = 0; n < 25 && !(b = s.act()); n++) await wait(80);
      if (b) { b.click(); await wait(120); }
    }
    if (!s.find) return null;
    let el = null;
    for (let n = 0; n < 25 && !(el = shown(s.find()) || s.find()); n++) await wait(80);
    if (!el) return null;
    // Something inside a step of a SPILL's steps: show that step.
    const panel = el.closest(".step-panel");
    const stepper = panel && panel.closest(".stepper");
    if (panel && panel.hidden && stepper && stepper.showStep) { stepper.showStep(panel.id.replace(/^step-/, "")); await wait(30); el = s.find() || el; }
    // Something inside a closed fold: open the fold. A closed fold's contents can still
    // report a box (the away form's flex styling beats the fold's own hiding), and the ring
    // would land on that box, over whatever the page shows in its place, instead of on the
    // thing itself once the fold is open.
    let fold = el.closest("details:not([open])");
    if (fold && fold !== el) {
      while (fold && fold !== el) { fold.open = true; fold = el.closest("details:not([open])"); }
      await wait(30);
      el = s.find() || el;
    }
    return el;
  };

  const leave = async ({ restore = true } = {}) => {
    window.removeEventListener("popstate", onBack);
    setSandbox(null);
    if (prevContent) restoreMerged(prevContent);
    scene = null;
    running.now = running.self = null;
    document.body.classList.remove("in-tutorial");
    ctx.me = before.me;
    if (restore) { await ctx.show(before.hash, { rebuild: true }); window.scrollTo(0, before.y); }
    else await ctx.show(location.hash || "#/", { rebuild: true });
    ctx.tutorialLeft = location.hash || "#/";
    ctx.redrawChrome();
    announce(t("help.sandbox.left"));
  };
  // Back (or Forward) while it runs leaves the tutorial for that page.
  let backed = false;
  const onBack = () => { backed = true; const d = document.querySelector("dialog.coach.tutorial-walk"); if (d && d.open) d.close(); };
  window.addEventListener("popstate", onBack);

  document.body.classList.add("in-tutorial");
  walk({
    stops, opener, extra: chip, className: "tutorial-walk", keepOpen: true,
    closeLabel: t("help.sandbox.close"), doneLabel: t("help.sandbox.exit"), movingLabel: t("help.sandbox.opening"),
    pos: (n, total) => t("portal.steps.count", { n, total }),
    words: (s) => ({ heading: t(`${wordsKey(tut, s)}.heading`), html: md(`${wordsKey(tut, s)}.body`) }),
    locate,
    onClose: () => { leave({ restore: !backed }).catch((e) => console.error("tutorial:", e)); },
  });
  return true;
}
