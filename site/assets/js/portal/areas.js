/* The portal's areas that only some roles open, loaded the first time one of their pages is asked for (P S4, 25 October
 * 2026). Before, every role's first visit fetched every area's code: 96 modules, 356 KiB compressed, of which a Student
 * Supporter's own pages need about 210 (ops/measure-loading.mjs; the figures are in docs/DECISIONS.md). Everything
 * else in the portal is imported by app.js as before.
 *
 * Each entry names the first part of its pages' addresses (`/cases/…` → "cases") and the modules whose `routes` hold
 * them, loaded relative to this file. test/portal-areas.test.mjs reads every module's route patterns and fails when this table and the routes
 * disagree, or when app.js imports one of these modules directly. Hiding an area's code is never the guard: the server
 * checks every action.
 *
 * `caps` names the permissions that open the area's pages. It drives the idle-time prefetch below
 * (the speed fixes, 2 December 2026): nothing here grants anything — it only decides whose browser
 * is likely to ask for the code. */

import { OPERATIONS_CAPS } from "../lib/staff-data.js";
import { MAIL_CAPS } from "./mail-tabs.js";

export const AREAS = [
  { first: ["cases", "queue", "triage"], modules: ["./coordinator.js"], caps: ["case.queue", "case.triage", "case.read"] },
  { first: ["practice-review", "practice-send"], modules: ["./practice-admin.js"], caps: ["practice.review", "practice.send"] },
  { first: ["leadership"], modules: ["./leadership.js"], caps: ["leadership.read"] },
  { first: ["membership"], modules: ["./membership.js"], caps: ["membership.read"] },
  { first: ["applicants"], modules: ["./applicants.js"], caps: ["applicants.read"] },
  { first: ["purge"], modules: ["./purge.js"], caps: ["purge.preview"] },
  { first: ["content"], modules: ["./editor.js"], caps: ["content.edit", "practice.library"] },
  // The Operations caps are read when the prefetch runs, not when this table is built: the
  // client copy in staff-data.js is an empty array until the portal's first data load fills it,
  // and the prefetch is called after that load, so the getter sees the filled list.
  { first: ["ops", "mail", "write"], modules: ["./ops.js", "./mail.js", "./mail-write.js"], get caps() { return [...OPERATIONS_CAPS, ...MAIL_CAPS]; } },
  { first: ["testing"], modules: ["./testing.js"], caps: ["testing.manage"] },
];

const firstPart = (path) => String(path || "").replace(/^\/+/, "").split(/[/?#]/)[0];
const loading = new Map();
const ready = new Set();
const failures = new Map();

/* A browser keeps a module it failed to fetch as failed for good (Chromium: a second import() of the address rejects
 * without asking again), so a load tried again after a failure asks for each module at a fresh address. A module one of
 * them imports that also failed stays failed until the page is reloaded. */
const load = (area) => {
  const n = failures.get(area) || 0;
  return Promise.all(area.modules.map((m) => import(n ? `${m}?retry=${n}` : m)));
};

/* The load of the area `path` belongs to, or null when no area here holds it or it has already loaded. Its routes are
 * handed to `add` once, when its modules arrive; two navigations to an area still loading share the one load, and a
 * load that failed (offline) is tried again by the next. */
export function loadArea(path, add) {
  const area = AREAS.find((a) => a.first.includes(firstPart(path)));
  if (!area || ready.has(area)) return null;
  let pending = loading.get(area);
  if (!pending) {
    pending = load(area).then((mods) => { add(mods.flatMap((m) => m.routes || [])); ready.add(area); });
    loading.set(area, pending);
    pending.catch(() => { loading.delete(area); failures.set(area, (failures.get(area) || 0) + 1); });
  }
  return pending;
}

/* Idle-time prefetch: once the first page has drawn, the areas this person can open load one at a
 * time while the browser is idle, so the first click into the queue, Operations or the editor no
 * longer waits on the download — the wait the speed review named the most felt one left. The loads
 * are loadArea's own, so a click during a prefetch shares the load already running, and a prefetch
 * that fails is silent: the area stays unloaded and the click that needs it loads it again and
 * shows the error, exactly as before. An area whose pages this person cannot open is never
 * fetched, and a browser that asks to save data is left alone. Starts once per visit. */
let prefetchStarted = false;
export function prefetchAreas(can, add) {
  if (prefetchStarted) return;
  prefetchStarted = true;
  if (typeof navigator !== "undefined" && navigator.connection && navigator.connection.saveData) return;
  const queue = AREAS.filter((a) => a.caps.some((c) => can(c)));
  const step = async () => {
    const area = queue.shift();
    if (!area) return;
    const pending = loadArea(area.first[0], add);
    if (pending) await pending.catch(() => {});
    schedule();
  };
  const schedule = () => {
    if (!queue.length) return;
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => { step(); }, { timeout: 4000 });
    else setTimeout(step, 1200);
  };
  schedule();
}
