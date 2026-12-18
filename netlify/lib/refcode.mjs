/* Incident codes for error references (the error-reference scheme, adopted by the owner
 * 4 December 2026; site/shared/error-registry.mjs holds the type numbers). Every request
 * carries one incident code, minted here: eight Crockford Base32 characters grouped 4–4 —
 * no I, L, O or U, so a code read aloud or typed from a screenshot can't be confused —
 * the first seven random (35 bits), the eighth a check character: the value of the first
 * seven, mod 37, redrawn when the check value lands on 32–36 so one of the standard's five
 * special symbols (* ~ $ = U) never has to be typed. A mistyped code fails the check
 * (isValidIncidentCode below) instead of silently pointing at the wrong request.
 *
 * This code IS the per-request rid (lib/http.mjs › requestId): the same value rides the
 * x-request-id header, prefixes the server's log lines, and forms the second half of the
 * reference an error shows ("Reference: E412 · M3T8-2QZK"). What changed with the scheme is
 * the rid's format — 32-bit hex became a checked, typeable code — and its reach: deliberate
 * errors now carry it too, not only unhandled 500s.
 */

import { randomBytes } from "node:crypto";
import { errorNumberFor, fallbackErrorNumber } from "../../site/shared/error-registry.mjs";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";   // Crockford Base32: no I, L, O, U

/* A fresh incident code, grouped 4–4. A byte names a character exactly (256 = 8 × 32, so
 * masking the low five bits is uniform — no rejection sampling needed for the seven). */
export function newIncidentCode() {
  for (;;) {
    const bytes = randomBytes(7);
    let value = 0;
    let head = "";
    for (const b of bytes) {
      const d = b & 31;
      head += ALPHABET[d];
      value = value * 32 + d;
    }
    const check = value % 37;
    if (check > 31) continue;   // 32–36 would print a special symbol: draw again
    const raw = head + ALPHABET[check];
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  }
}

/* What a typed code means: case, hyphens and spaces don't matter, and the confusable letters
 * the alphabet leaves out read as their look-alikes (O as 0, I and L as 1), per the standard. */
export function normalizeIncidentCode(code) {
  return String(code || "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

/* True when the code is eight alphabet characters whose check character matches — a mistyped
 * code (one wrong character, or two swapped) fails here rather than finding nothing. */
export function isValidIncidentCode(code) {
  const raw = normalizeIncidentCode(code);
  if (raw.length !== 8 || [...raw].some((c) => !ALPHABET.includes(c))) return false;
  let value = 0;
  for (const c of raw.slice(0, 7)) value = value * 32 + ALPHABET.indexOf(c);
  return ALPHABET.indexOf(raw[7]) === value % 37;
}

/* The reference an error shows: the type's registry number (or the class anchor for its
 * status, when the code has no row yet) plus this request's incident code. */
export function referenceFor(code, status, incident) {
  const n = errorNumberFor(code) ?? fallbackErrorNumber(status || 200);
  return `E${n} · ${incident}`;
}
