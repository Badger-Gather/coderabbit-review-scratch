/* Read state — the one way a list surface says where its read stands (shared read-state piece,
 * 3 December 2026, built to the same contract as Connect's half). Three states, named the same
 * on both sites: `loading`, `failed`, `empty`.
 *
 * - `loading` is the site's existing loading pattern (lib/loading.js › loadingState).
 * - `failed` is its own state, never the empty state: the line "This could not be loaded."
 *   (portal.readstate.failed) with a "Try again" button (portal.readstate.retry) as an action
 *   inside the error itself, so the error carries its fix. `onRetry` is what the button runs.
 * - `empty` keeps the surface's own plain empty wording, which the caller passes as
 *   `emptyText`; the piece adds no words of its own there.
 *
 * A surface adopts the piece by drawing readState({ state: "failed", onRetry }) when its read
 * fails instead of letting the failure fall through to its empty wording. The gate for this is
 * test/read-state-gate-browser.test.mjs (wired into npm run check as the read-state gate). */

import { h } from "./dom.js";
import { t } from "./content.js";
import { loadingState } from "./loading.js";

export const READ_STATES = ["loading", "failed", "empty"];

export function readState({ state, emptyText = "", loadingText = null, onRetry = null } = {}) {
  if (state === "loading") return loadingState(loadingText || t("portal.loading"));
  if (state === "failed") {
    const retry = h("button", { type: "button", class: "btn btn-primary read-state-retry" }, t("portal.readstate.retry"));
    if (onRetry) retry.addEventListener("click", onRetry);
    return h("div", { class: "read-state read-state-failed alert alert-error", role: "alert", "data-read-state": "failed" },
      h("p", {}, t("portal.readstate.failed")),
      h("div", { class: "btn-row" }, retry));
  }
  if (state === "empty") {
    return h("div", { class: "read-state read-state-empty empty-state", "data-read-state": "empty" },
      h("p", { class: "muted" }, emptyText));
  }
  throw new Error(`readState: unknown state "${state}" (expected one of ${READ_STATES.join(", ")})`);
}

/* Whether an error is one the router itself owns (sign-in and permission outcomes): a surface
 * that catches its own read failure rethrows these, so the router's existing handling of them
 * is unchanged, and only an ordinary failed read becomes the `failed` state. */
export const isRouterOwnedError = (e) => !!e && (e.code === "perm.denied"
  || ["auth.required", "auth.expired", "auth.revalidate_failed", "auth.no_spill_access", "auth.inactive", "auth.suspended", "auth.banned"].includes(e.code));
