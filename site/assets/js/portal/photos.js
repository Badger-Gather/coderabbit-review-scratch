/* AVATARS — initials, and the person's Connect profile photo over them once it arrives (contract §14,
 * netlify/lib/domain/photos.mjs). Pictures are asked for together, fifty at a time, and kept in memory for this visit
 * only, never in the browser's storage. A picture the server doesn't give (no photo, or one this person may not see)
 * leaves the initials. A photo Connect holds as a link comes as the link, and this browser loads it from there (the
 * owner, 17 October 2026: "have connect display the photo as a link, that SPILL can just display"): no page address
 * goes with it, and a link that gives no picture leaves the initials too. */

import { call } from "../lib/api.js";
import { h } from "../lib/dom.js";

const cache = new Map();      // `${id}@${version}` → the picture, or null for none
let waiting = new Map();      // `${id}@${version}` → avatars waiting for it
let soon = null;

export function initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

/* `person`: { id, name, photo } where photo is the version the server gave (null: none). `size`: "", "avatar-sm", "avatar-lg". */
export function avatar(person, { size = "" } = {}) {
  const el = h("span", { class: `avatar ${size}`.trim(), "aria-hidden": "true", "data-data": "" }, initials(person.name));
  if (person.id && person.photo) want(el, `${person.id}@${person.photo}`, person.id);
  return el;
}

function show(el, src) {
  const img = h("img", { src, alt: "", draggable: "false", decoding: "async", loading: "lazy", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => { img.remove(); el.classList.remove("has-photo"); });
  el.classList.add("has-photo");
  el.append(img);
}

function want(el, key, id) {
  if (cache.has(key)) { const src = cache.get(key); if (src) show(el, src); return; }
  if (!waiting.has(key)) waiting.set(key, { id, els: [] });
  waiting.get(key).els.push(el);
  if (!soon) soon = setTimeout(fetchWaiting, 0);
}

async function fetchWaiting() {
  soon = null;
  const batch = waiting;
  waiting = new Map();
  const ids = [...new Set([...batch.values()].map((w) => w.id))];
  for (let i = 0; i < ids.length; i += 50) {
    try {
      // Persistent: an avatar in the header outlives the page that asked.
      const out = await call("people.photos", { ids: ids.slice(i, i + 50) }, { persistent: true });
      for (const p of out.photos || []) cache.set(`${p.id}@${p.version}`, p.src);
    } catch { /* initials stay */ }
  }
  for (const [key, w] of batch) {
    if (!cache.has(key)) cache.set(key, null);
    const src = cache.get(key);
    if (src) for (const el of w.els) show(el, src);
  }
}
