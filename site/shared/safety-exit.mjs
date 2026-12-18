/* The Safety Exit: one button on every page (public and portal) that leaves at once for a calmer
 * place. Where it goes is a setting (netlify/lib/settings.mjs › safety.exit_url, Operations ›
 * Settings), which the server reads into the public bundle; unset, empty or unusable, it is the
 * Google. What counts as a usable destination is decided here only, so the
 * settings screen, the server and the page itself can never disagree about it. */

import { safeHref } from "./markup.mjs";

export const SAFETY_EXIT_DEFAULT = "https://www.google.com/";
export const SAFETY_EXIT_SETTING = "safety.exit_url";

/* A set destination counts only as a complete https address that safeHref would let a page link
 * to, exactly as written: no padding, no other scheme, nothing riding along after it. */
export function isSafetyExitDestination(v) {
  return typeof v === "string" && /^https:\/\//i.test(v) && safeHref(v) === v;
}

/* The destination in force for a stored value: the value when it is usable, the default otherwise. */
export function safetyExitDestination(v) {
  return isSafetyExitDestination(v) ? v : SAFETY_EXIT_DEFAULT;
}
