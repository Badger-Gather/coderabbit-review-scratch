/* versions.mjs — numbered snapshots and rollback, for any dataset the site stores.
 *
 * Generalised 1 August 2026 from the resource-list history, because Nicholas asked for "the
 * ability to roll back the website as well". The three decisions are the resource list's and
 * they are repeated here because they are the whole design:
 *
 *   1. A VERSION STORES THE WHOLE THING, not a patch. A patch has to be replayed through
 *      whatever the code does TODAY to reconstruct anything, so the day a shape changes every
 *      old version silently becomes a different list. A snapshot is what it was.
 *
 *   2. A RESTORE IS A NEW VERSION, NEVER AN ERASURE. Rolling back to v3 writes v9 whose
 *      content is v3's, and v8 is still there to roll forward to. A rollback that deletes
 *      history is the one operation nobody can undo, and it is the operation people reach for
 *      when they are already panicking.
 *
 *   3. THE FIRST WRITE BACKFILLS A STARTING POINT. Without it the oldest reachable state is
 *      the one that came out of the first mistake.
 *
 * Keys are `ver:<kind>:0001`, zero-padded, so ascending key order is chronological order
 * without parsing a date — the same trick the announcement keys use. The cap is per kind and
 * the number pruned is RETURNED, because a silent trim reads as "everything is here".
 */

import { kvGet, kvSet, kvDel, kvPrefix } from "./store.mjs";

export const VER_KEEP = 12;
const key = (kind, n) => `ver:${kind}:${String(n).padStart(4, "0")}`;

export async function versionRows(kind) {
  const rows = await kvPrefix(`ver:${kind}:`);
  return rows
    .map((r) => ({ n: Number(r.key.slice(`ver:${kind}:`.length)), v: r.value }))
    .filter((r) => r.n > 0)
    .sort((a, b) => a.n - b.n);
}

/* Metadata only. The stored payload is the big part and nothing that DRAWS a history needs it. */
export function versionMeta(r) {
  return {
    v: r.n, at: r.v.at, by: r.v.by, source: r.v.source,
    summary: r.v.summary || "", counts: r.v.counts || {},
  };
}

export async function versionOne(kind, n) {
  return kvGet(key(kind, Number(n) || 0), null);
}

/* `summarise(prev, next)` returns { summary, counts } — a plain sentence and whatever numbers
   that dataset wants shown. It is passed in rather than switched on `kind` here, because the
   thing that knows what changed is the action that changed it. */
export async function recordVersion(kind, prev, next, by, source, summarise) {
  const rows = await versionRows(kind);
  let seq = rows.length ? rows[rows.length - 1].n : 0;
  const at = new Date().toISOString();

  if (!rows.length && prev != null) {
    seq += 1;
    const s0 = summarise ? summarise(null, prev) : { summary: "", counts: {} };
    await kvSet(key(kind, seq), {
      at, by: "", source: "Before the first change",
      summary: s0.summary || "", counts: s0.counts || {}, data: prev,
    });
  }

  seq += 1;
  const s = summarise ? summarise(prev, next) : { summary: "", counts: {} };
  await kvSet(key(kind, seq), {
    at, by: by || "", source: source || "",
    summary: s.summary || "", counts: s.counts || {}, data: next,
  });

  const after = await versionRows(kind);
  let pruned = 0;
  for (const r of after.slice(0, Math.max(0, after.length - VER_KEEP))) {
    await kvDel(key(kind, r.n)); pruned += 1;
  }
  return { version: seq, pruned };
}
