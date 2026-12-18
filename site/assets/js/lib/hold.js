/* Session holds for whole-reply reads (the speed fixes, 2 December 2026). A few portal reads hand
 * back a whole list that several pages share — the member pipeline (Membership and People) and the
 * directory — and every visit used to fetch the whole reply again: the pipeline is some 20 KB, and
 * it was fetched once per Membership visit and once per People visit. A hold keeps the reply for
 * the visit and hands it back on later visits, until the live marks (portal/app.js, carried on the
 * minute's summary) say a part the reply is built from has moved, or a page that changed something
 * asks for a fresh copy (Membership's reloads, which carry an `r` in the address). A hold caches a
 * read, never a write: every action still goes to the server, and the server still checks it.
 *
 * The first marks seen after a hold is taken are its baseline — the same rule app.js's live redraw
 * lives by — and a later move in a watched part drops the hold. Nothing is held in the sandbox
 * (View As / Act As / the testing copies), where a reply belongs to the person being viewed, not
 * to the visitor; there the read is made as before. */

import { call, inSandbox } from "./api.js";

const holds = new Map();
let marksSeen = null;

document.addEventListener("spill:marks", (e) => {
  const next = (e && e.detail) || {};
  for (const [key, entry] of holds) {
    if (entry.base === null) { entry.base = next; continue; }
    const moved = entry.parts.some((p) => JSON.stringify(entry.base[p] ?? null) !== JSON.stringify(next[p] ?? null));
    if (moved) holds.delete(key);
  }
  marksSeen = next;
});

function holdReply(key, parts, fetch, { fresh = false } = {}) {
  if (inSandbox()) return fetch();
  const held = holds.get(key);
  if (held && !fresh) return held.promise;
  const entry = { parts, base: marksSeen, promise: null };
  entry.promise = Promise.resolve().then(fetch).catch((err) => {
    if (holds.get(key) === entry) holds.delete(key);
    throw err;
  });
  holds.set(key, entry);
  return entry.promise;
}

/* The member pipeline, shared by Membership and People, watched by the people and practice marks —
 * the parts the Membership page itself declares live. Keyed by who is asking and whether their
 * copy carries the applicants (the server includes them only for applicants.read). */
export function holdPipeline(ctx, { fresh = false } = {}) {
  const who = (ctx.me && ctx.me.person && ctx.me.person.id) || "?";
  return holdReply(`pipeline:${who}:${ctx.can("applicants.read") ? "a" : "-"}`, ["people", "practice"], () => call("member.pipeline"), { fresh });
}

/* The directory: names, roles and photo versions, watched by the people mark (the photo versions
 * ride the Connect sync, whose writes the people mark counts). The photos themselves are already
 * held for the visit by portal/photos.js, which keeps each photo it has fetched. */
export function holdDirectory(ctx) {
  const who = (ctx.me && ctx.me.person && ctx.me.person.id) || "?";
  return holdReply(`directory:${who}`, ["people"], () => call("people.directory"));
}
