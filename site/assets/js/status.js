/* The public status page (site/status/): whether each part of Badger SPILL is working now, the way status pages
 * commonly are (the owner, 16 October 2026: "a more styled API health check that people can access, look at what the
 * indstury standard is https://status.claude.com … just the current status of things … for a public and student
 * supporter audience, so keep it broad"). A banner for the whole, a row for each part, when it was checked, and a
 * button to check again; it checks again by itself each minute while the page is in view. No incidents, no history.
 * GET /api/status (lib/domain/public-status.mjs) says what each part is; every word here is copy (uptime.*), and a
 * content editor edits it on the page with the pencil, as on the other public pages (the owner, 16 October 2026: "the
 * edit button should also carry over to the Status page as well"), with each state drawn from a sample to see its words. */

import { loadBundle, call } from "./lib/api.js";
import { publicPencil } from "./lib/edit-fab.js";
import { setContent, t, md, applyImages } from "./lib/content.js";
import { $, $$ } from "./lib/dom.js";
import { iconSvg } from "/shared/icons.mjs";
import { pageBand } from "./lib/waves.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";

const PARTS = ["website", "spill", "responses", "email", "portal"];
const ICON = { operational: "check", degraded: "alert", outage: "close", paused: "clock", maintenance: "gear", unknown: "help", checking: "refresh" };
const EVERY_MS = 60000;
const IDLE_MS = 10 * 60 * 1000;

function applyCopy() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  for (const el of $$("[data-md]")) el.innerHTML = md(el.dataset.md);
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  applyImages();
  renderFundingLine();
  document.title = t("uptime.meta.title");
  const desc = $("meta[name='description']");
  if (desc) desc.setAttribute("content", t("uptime.meta.description"));
}

const mark = (state, size) => iconSvg(ICON[state] || ICON.unknown, { size, strokeWidth: 2.6 });
const when = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function draw(answer) {
  const overall = answer ? answer.overall : "unknown";
  const states = Object.fromEntries((answer ? answer.parts : []).map((p) => [p.id, p.state]));
  const banner = $("#status-banner");
  banner.className = `status-banner is-${overall}`;
  $("#status-mark").innerHTML = mark(overall, 30);
  $("#status-overall").textContent = t(`uptime.overall.${overall}`);
  $("#status-overall-help").textContent = t(`uptime.overallHelp.${overall}`);
  $("#status-checked").textContent = answer ? t("uptime.checked", { time: when(answer.checkedAt) }) : "";
  $("#status-list").replaceChildren(...PARTS.map((id) => {
    const state = states[id] || "unknown";
    const li = document.createElement("li");
    li.className = `status-part is-${state}`;
    const words = document.createElement("div");
    words.className = "status-part-words";
    const name = document.createElement("h3");
    name.textContent = t(`uptime.part.${id}.name`);
    const help = document.createElement("p");
    help.textContent = state === "paused" && ["spill", "email"].includes(id) ? t(`uptime.part.${id}.paused`) : t(`uptime.part.${id}.help`);
    words.append(name, help);
    const pill = document.createElement("span");
    pill.className = "status-pill";
    pill.innerHTML = mark(state, 18);
    pill.append(t(`uptime.state.${state}`));
    li.append(words, pill);
    return li;
  }));
}

let busy = false;
let last = null;       // the last real answer
let sample = null;     // while editing: the state being looked at, drawn from a sample, or null for the real one
async function check() {
  if (busy) return;
  busy = true;
  const btn = $("#status-refresh");
  btn.disabled = true; btn.setAttribute("aria-busy", "true");
  btn.textContent = t("uptime.checking");
  try {
    const r = await fetch("/api/status", { credentials: "same-origin", cache: "no-cache" });
    const answer = await r.json();
    last = answer && answer.ok && Array.isArray(answer.parts) ? answer : null;
  } catch {
    last = null;
  } finally {
    if (!sample) draw(last);
    busy = false;
    btn.disabled = false; btn.removeAttribute("aria-busy");
    btn.textContent = t("uptime.refresh");
  }
}

/* ---- editing the words on the page (content editors: the pencil, or /status/?edit=1) ---- */
const SAMPLES = {
  degraded: { overall: "degraded", parts: { email: "degraded" } },
  paused: { overall: "operational", parts: { spill: "paused", email: "paused" } },
  outage: { overall: "outage", parts: { spill: "outage", responses: "outage", email: "outage", portal: "outage" } },
  maintenance: { overall: "maintenance", parts: Object.fromEntries(PARTS.map((p) => [p, "maintenance"])) },
};
const sampleAnswer = (id) => (id === "unknown" ? null
  : { overall: SAMPLES[id].overall, parts: PARTS.map((p) => ({ id: p, state: SAMPLES[id].parts[p] || "operational" })), checkedAt: new Date().toISOString() });
const drawNow = () => draw(sample ? sampleAnswer(sample) : last);

async function startEditing({ notes = false } = {}) {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  const look = (id) => () => { sample = id; drawNow(); };
  await openEditLayer({
    surface: "uptime",
    rerender: async () => { applyCopy(); drawNow(); },
    states: [
      { id: "now", labelKey: "editor.onpage.uptimeState.now", show: look(null) },
      ...["degraded", "paused", "outage", "maintenance", "unknown"].map((id) => ({ id, labelKey: `editor.onpage.uptimeState.${id}`, show: look(id) })),
    ],
    onExit: () => { sample = null; drawNow(); },
    startNotes: notes,
  });
}

async function start() {
  pageBand();   // the logo and the question on the band, the waves under them (base.css › a page's band)
  $("#status-mark").innerHTML = mark("checking", 30);
  // While the first check runs, the five part rows hold their own shape (a name bar and a help bar
  // where the words go, a pill at the right), so the parts arriving move nothing below them. draw()
  // replaces them with the real rows; a re-check keeps the real rows on screen instead.
  $("#status-list").replaceChildren(...PARTS.map(() => {
    const li = document.createElement("li");
    li.className = "status-part is-checking-row";
    li.setAttribute("aria-hidden", "true");
    const words = document.createElement("span");
    words.className = "status-part-words";
    const name = document.createElement("span");
    name.className = "ld ld-name";
    const help = document.createElement("span");
    help.className = "ld ld-help";
    words.append(name, help);
    const pill = document.createElement("span");
    pill.className = "ld ld-pill";
    li.append(words, pill);
    return li;
  }));
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  const bundle = await loadBundle();
  setContent(bundle.content || {});
  applyCopy();
  $("#status-mark").innerHTML = mark("checking", 30);
  $("#status-refresh").addEventListener("click", check);
  await check();
  /* The minute check stops after ten untouched minutes, as the portal's counts do
   * (portal/shell.js): a status tab left in view would otherwise ask every minute
   * for ever, and each ask that reaches the origin reads the database, so it could
   * never sleep. The first touch, key or scroll back asks at once. */
  let seen = Date.now();
  const back = () => {
    const away = Date.now() - seen >= IDLE_MS;
    seen = Date.now();
    if (away && document.visibilityState === "visible") check();
  };
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(type, back, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { seen = Date.now(); check(); } });
  setInterval(() => { if (document.visibilityState === "visible" && Date.now() - seen < IDLE_MS) check(); }, EVERY_MS);
  if (new URLSearchParams(location.search).has("edit")) startEditing();
  publicPencil(call, startEditing);
}

start();
