/* ============================================================================
 * netlify/lib/safekey.mjs — A NAME FROM A REQUEST BODY IS NOT A PLACE TO WRITE
 *
 * SEC-001, 28 August 2026, reproduced on the rig before this file existed.
 *
 * WHAT HAPPENED. `adminSaveTrainingPlan` did this, with `id` taken off the request body:
 *
 *     const cur = plan[id] || {};
 *     cur.off = !!v.off;
 *     plan[id] = cur;
 *
 * With `id` = `"__proto__"`, `plan["__proto__"]` does not read a missing entry. It reads
 * `Object.prototype`. So `cur.off = true` writes `Object.prototype.off = true`, and from that
 * instant every object in the process that does not carry its own `off` answers `true` —
 * including every training requirement `resolveFor()` walks, whose loop says
 * `if (entry.off) continue`. A director who has never heard of a member blanks that member's
 * entire training list, and every other member's, for the life of the warm function instance.
 * Measured: a never-targeted member's assigned training went from 2 to 0 and back to 2 when
 * `off:false` was sent. `constructor` is the same door — `plan["constructor"]` is the `Object`
 * constructor — and `prototype` is named with them because the three travel together.
 *
 * WHY THE AUDIT FIRST RECORDED IT AS NOT REPRODUCED, which is worth keeping written down:
 * `JSON.stringify({ plan: { __proto__: {} } })` DROPS the key. The probe was testing its own
 * serialiser. It only reproduces from a raw body — ops/suite_safety.mjs sends bytes.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A DENY-LIST AND NOT AN IDENTIFIER TEST, which is the decision in this file.
 *
 * The obvious guard — "a key must look like an identifier" — would have refused most of the
 * keys this site legitimately stores, and it would have done it silently:
 *
 *   · a theme token is a CSS custom property:   `--done-green-dark`
 *   · a page-wording key minted by autoStamp() is a DOM PATH, and paths contain `>`:
 *     `auto:home:section2>div1>h21`   (repo/assets/js/app.js, autoKey())
 *   · a quiz key is `module:slug`, a requirement note is `req:<id>:note`
 *
 * Refusing those would have thrown away every wording edit a director has ever made on a spot
 * the code did not hand an explicit key to — a larger member-facing failure than the one being
 * fixed, and a silent one. So the test is: the three names that reach a prototype are refused,
 * and a key must otherwise be a bounded, single-line, printable string. That is narrow, but it
 * is narrow around the actual mechanism rather than around a guess at what keys look like.
 *
 * Its twin is `isSafeKey` in the Mock inside repo/assets/js/app.js — same three names, same
 * ceiling, same answer.
 * ========================================================================== */

/* The three that reach a prototype. `__proto__` is the setter/getter pair every plain object
   inherits; `constructor` reaches the constructor function and through it `prototype`. */
export const PROTOTYPE_KEYS = ["__proto__", "constructor", "prototype"];
const PROTOTYPE_SET = new Set(PROTOTYPE_KEYS);

/* 200 is above every key shape in the tree — the longest measured is an `auto:` DOM path — and
   far below anything that is a payload rather than a name. */
const KEY_MAX = 200;
/* A control character in a key is not a key. Refused because a stored name with a newline or a
   NUL in it prints as a different name than it matches on, everywhere it is later shown. */
const CONTROL_RE = /[\u0000-\u001f\u007f]/;

/** True when `key` may be used as an object key for a value that came from a request. */
export function isSafeKey(key) {
  if (typeof key !== "string") return false;
  if (!key || key.length > KEY_MAX) return false;
  if (PROTOTYPE_SET.has(key)) return false;
  return !CONTROL_RE.test(key);
}

/** The sentence every caller refuses with, so one rule reads the same wherever it bites. */
export function unsafeKeyMessage(key) {
  const shown = String(key == null ? "" : key).slice(0, 60);
  return `“${shown}” is not a name this site can store.`;
}

/**
 * The first unsafe key in a body-supplied map, or "" when every key is fine. Callers that build
 * a map out of `Object.entries(body.something)` check the whole map once, up front, and refuse
 * the request — rather than skipping the bad key and half-applying a save nobody asked for.
 */
/**
 * SWP-4 (addendum 9 Batch 1, 5 Oct 2026) — THE FIRST PROTOTYPE NAME ANYWHERE IN A REQUEST BODY, at any depth, or "".
 * The router asks this once, before dispatch, so a key that reaches a prototype can never arrive at any of the computed-key
 * writes this backend has (the census found 148, 96 with no guard of their own nearby). Only the three names: every other key
 * shape is each action's own business, as isSafeKey's own note explains. NO COUNT CAP: a cap fails open (a body of 300,000
 * empty objects fits in the router's one-megabyte ceiling and would hide a name past it), and that ceiling already bounds the walk.
 */
export function deepPrototypeKey(value) {
  const stack = [value];
  while (stack.length) {
    const v = stack.pop();
    if (!v || typeof v !== "object") continue;
    for (const k of Object.keys(v)) {
      if (PROTOTYPE_SET.has(k)) return k;
      const c = v[k];
      if (c && typeof c === "object") stack.push(c);
    }
  }
  return "";
}

export function firstUnsafeKey(obj) {
  if (!obj || typeof obj !== "object") return "";
  for (const k of Object.keys(obj)) if (!isSafeKey(k)) return k;
  return "";
}

/**
 * A map with no prototype, for anything assembled out of request keys. Belt as well as braces:
 * `isSafeKey` is what refuses, and this is what makes the write harmless if a call site is ever
 * added without it — `Object.create(null)` has no `__proto__` setter to trigger.
 */
export function bareMap(from) {
  const out = Object.create(null);
  if (from && typeof from === "object") {
    for (const k of Object.keys(from)) if (isSafeKey(k)) out[k] = from[k];
  }
  return out;
}
