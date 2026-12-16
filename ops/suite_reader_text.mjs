/* READER TEXT — the words of a row carry their own spaces. Staged 28 November 2026.
 *
 * Pieces a row sets apart with CSS alone (a flex gap, a margin) read as one joined word
 * when the row is read linearly — by a screen reader, or in any plain text view: a date
 * beside a title, a label beside its value, a form's name beside its status, a pill
 * beside the word before it. The fix is in the markup: a real space between the pieces
 * (invisible in a flex row, where the gap already shows it; a plain space where the
 * pieces sit inline). This suite holds the constructions that were joined to that rule,
 * by reading the shipped sources — no server, no accounts, nothing fictional to seed.
 *
 * What it does NOT prove: that a real screen reader reads these pages well. No pass has
 * run NVDA or VoiceOver over these screens; this suite only keeps the joined-word fault
 * from coming back in the places it was found and fixed.
 *
 *   node ops/suite_reader_text.mjs
 * Prints "N passed, M failed" — the stdout is the result. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const app = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const events = fs.readFileSync(path.join(ROOT, "repo/assets/js/pages/events.js"), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
console.log(`\nReader text — the words of a row carry their own spaces\n${"=".repeat(70)}`);

/* app.js — string-built rows. Each pair: the joined form must be gone, the spaced form present. */
const appPairs = [
  ["the report pop-up's Question ID line: the label and the ID",
   `'</span><span class="qref-id"`, `'</span> <span class="qref-id"`],
  ["the suggest-an-update line: the word Resource and the resource's name",
   `</span><span data-nostamp>" + esc(tc(it.name))`, `</span> <span data-nostamp>" + esc(tc(it.name))`],
  ["the SPILL hub form list: a form's name and its status",
   `'</strong><span class="spill-own-status">'`, `'</strong> <span class="spill-own-status">'`],
  ["the policies Review due row: the review date and the policy's title",
   `'</span><a href="#/module/policies/'`, `'</span> <a href="#/module/policies/'`],
];
for (const [name, joined, spaced] of appPairs) {
  check(`${name} — the joined form is gone`, !app.includes(joined), `app.js still builds it joined: ${joined}`);
  check(`${name} — the space is in the markup`, app.includes(spaced), `app.js does not carry the spaced form: ${spaced}`);
}

/* pages/events.js — the event card, built with h() and add(). */
check("the card's kind line: the type and the SPILL pill — the joined form is gone",
  !/\n\s*e\.spill \? h\("span", \{ data: \{ edit: "ev:event-card:spill" \}/.test(events),
  "the SPILL pill still follows the type with nothing between them");
check("the card's kind line: the type and the SPILL pill — the space is in the markup",
  events.includes(`" ", e.spill ? h("span", { data: { edit: "ev:event-card:spill" }`),
  "the SPILL pill does not carry its leading space");

const evPairs = [
  ["the card's title row: the heading and the highlight word",
   `add(titleRow, h("span", { class: "evr-hl"`,
   `add(titleRow, [" ", h("span", { class: "evr-hl"`],
  ["the card's action row: the sign-up state pill",
   `add(acts, h("span", { class: cx("pill", "pill-" + volPill(st))`,
   `add(acts, [" ", h("span", { class: cx("pill", "pill-" + volPill(st))`],
  ["the card's action row: the scheduled pill",
   `add(acts, h("span", { class: "pill pill-scheduled"`,
   `add(acts, [" ", h("span", { class: "pill pill-scheduled"`],
  ["the card's action row: the You're Signed Up pill",
   `add(acts, h("span", { class: "pill pill-open", data: { edit: "ev:vol:card-mine" }`,
   `add(acts, [" ", h("span", { class: "pill pill-open", data: { edit: "ev:vol:card-mine" }`],
  ["the card's action row: the Sign-Up Opened pill",
   `add(acts, h("span", { class: "pill pill-open", data: { edit: "ev:signup:card-opened" }`,
   `add(acts, [" ", h("span", { class: "pill pill-open", data: { edit: "ev:signup:card-opened" }`],
  ["the card's settings row: the space before the settings button",
   `add(settingsRow, trigger);`,
   `add(settingsRow, [" ", trigger]);`],
];
for (const [name, joined, spaced] of evPairs) {
  check(`${name} — the joined form is gone`, !events.includes(joined), `events.js still builds it joined: ${joined}`);
  check(`${name} — the space is in the markup`, events.includes(spaced), `events.js does not carry the spaced form: ${spaced}`);
}

/* The readable forms that were already right stay right: the card's hidden time element
   and the shared date label build the whole date as one spaced string. */
check("the event card's readable time still builds the date as one spaced string",
  events.includes(`DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y`),
  "the vh <time> in eventCard no longer builds its spaced date string");
check("the shared date label still builds the date as one spaced string",
  app.includes(`EV_DAYS[p.dow] + " " + p.d + " " + EV_MONTHS[p.mo - 1]`),
  "evDateLabel in app.js no longer builds its spaced date string");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
