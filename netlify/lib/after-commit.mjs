/* Work that waits for a request's own transaction to commit, then runs at once instead of at the next worker run (the
 * owner, 11 October 2026: automatic emails "sent almost immediately", and "the sign up process should be almost
 * seamless"). A domain function asks with afterCommit(key, job); the router runs each job once, after the action's
 * transaction commits, never after one that rolled back or only previewed its mail. Best effort: a job that fails leaves
 * its work queued, and the worker does it next run, as it always did. Outside a request (the worker, a test calling a
 * domain function) nothing is deferred and the worker's own run picks the work up. */

import { AsyncLocalStorage } from "node:async_hooks";
import { errTag } from "./errors.mjs";

const watch = new AsyncLocalStorage();

export function afterCommit(key, job) {
  const jobs = watch.getStore();
  if (jobs && !jobs.has(key)) jobs.set(key, job);
}

export async function withAfterCommit(run, { rid = "" } = {}) {
  const jobs = new Map();
  const result = await watch.run(jobs, run);
  for (const [key, job] of jobs) {
    try { await job(); } catch (e) { console.error(rid, `after commit (${key}):`, errTag(e)); }
  }
  return result;
}
