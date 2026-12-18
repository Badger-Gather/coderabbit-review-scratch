/* Remembered choices: where a list or queue was left — a sort, a filter, a search — kept per person
 * in this browser, so leaving a page and coming back (or reloading) finds it as it was left.
 *
 * Browser storage is the only place SPILL keeps anything per person (the tour's seen mark and the
 * stepper's full-view choice live there too: ui.js › readPref); the server's settings are the
 * program's, not a person's. The key carries the person's id, so on a shared browser one person's
 * choices are never read into another's sign-in — what is left behind is no more than sign-out
 * already leaves behind (it clears no browser storage). A stepped-in view (View As, or helping as
 * someone) neither reads nor writes them: they are the signed-in person's own.
 *
 * A choice set to its surface's empty state (a search cleared, a filter back to All) is no choice at
 * all: set() drops the stored value then, so clearing by hand is also how the memory is cleared. */

const PREFIX = "spill.choices.v1.";

const who = (ctx) => {
  const me = ctx && ctx.me;
  if (!me || me.viewAs || me.actingFor || !me.person || !me.person.id) return null;
  return me.person.id;
};

/* remembered(ctx, "directory") → { get, set, clear } for one surface's choices (a plain object of
 * short values). get() is null when nothing is remembered. Every operation is silent when storage
 * is unavailable: a browser without it simply forgets, as it does today. */
export function remembered(ctx, surface) {
  const id = who(ctx);
  if (!id) return { get: () => null, set: () => {}, clear: () => {} };
  const key = `${PREFIX}${id}.${surface}`;
  return {
    get() {
      try {
        const v = JSON.parse(localStorage.getItem(key) || "null");
        return v && typeof v === "object" && !Array.isArray(v) ? v : null;
      } catch { return null; }
    },
    set(v) {
      try {
        if (v && Object.values(v).some((x) => x !== "" && x !== false && x !== null && x !== undefined)) localStorage.setItem(key, JSON.stringify(v));
        else localStorage.removeItem(key);
      } catch { /* storage unavailable: fine */ }
    },
    clear() { try { localStorage.removeItem(key); } catch { /* storage unavailable: fine */ } },
  };
}
