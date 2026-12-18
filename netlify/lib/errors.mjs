/* One error type for refusals the user should see. `code` is a registry key under `errors.` so the
 * browser shows editable text; `message` is an English fallback for logs and API callers. */

export class SpillError extends Error {
  constructor(code, message = "", { status = 200, extra = {} } = {}) {
    super(message || code);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

export const fail = (code, message, opts) => { throw new SpillError(code, message, opts); };

export function assert(cond, code, message, opts) {
  if (!cond) throw new SpillError(code, message, opts);
}

/* How an error may be named in a log line: its class and, for a database error, its code and the
 * schema objects it names (table, column, constraint) — never its message or stack. A database
 * error's message can carry a submitted value verbatim (proven with a synthetic marker in the
 * 2026-11-12 verification pass, register R15), so raw error text in a function log can hold case
 * text; the class and code keep what an operator needs to tell what failed and where (security
 * fix C-29, 13 November 2026). Every server log site on the request path logs this, not the error. */
export function errTag(err) {
  if (!err || typeof err !== "object") return "unknown error";
  const parts = [String(err.name || (err.constructor && err.constructor.name) || "Error").slice(0, 60)];
  if (err.code) parts.push(`code ${String(err.code).slice(0, 40)}`);
  const where = [err.table, err.column].filter(Boolean).join(".");
  if (where) parts.push(`on ${where}`);
  if (err.constraint) parts.push(`constraint ${String(err.constraint).slice(0, 80)}`);
  return parts.join(" ");
}
