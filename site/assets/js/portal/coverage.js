/* SUPPORTERS › COVERAGE — how many Student Supporters can take an offer in each of the next four weeks, and who is
 * away (netlify/lib/domain/coverage.mjs). One card per week: a calendar disc beside the week's heading, the week's
 * available count as one line in a tinted chip (a range when the days differ), and a "Show who is away" fold under
 * it naming everyone away that week — one row per person, their avatar initials beside their name, their dates
 * muted after it; a week with nobody away folds to that one line. No day lines and no away counts on the card.
 * Read only. Tutorials find the parts by data-coverage, never by a style class. */

import { call } from "../lib/api.js";
import { h, t, page, emptyNote } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { initials } from "./photos.js";

export const routes = [{ pattern: /^\/coverage$/, render, caps: ["case.match", "roles.confirm"] }];

// Calendar days, so formatted as the day itself (noon UTC), never shifted by the reader's zone.
const asDay = (ymd, opts) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${ymd}T12:00:00Z`));
const short = (ymd) => asDay(ymd, { month: "short", day: "numeric" });

function weekTitle(i) {
  if (i === 0) return t("coord.coverage.thisWeek");
  if (i === 1) return t("coord.coverage.nextWeek");
  return t("coord.coverage.inWeeks", { n: String(i) });
}

const awayText = (a) => (a.startsOn === a.endsOn ? t("coord.coverage.awayOne", { name: a.name, day: short(a.startsOn) })
  : t("coord.coverage.awayRange", { name: a.name, from: short(a.startsOn), to: short(a.endsOn) })) + (a.test ? ` (${t("coord.test")})` : "");

/* Everyone away in the week, once each, with the range that starts first — the day rows already list a person
 * once per day with that same range, so the week's list takes it from their first day in the week. */
function weekAway(w) {
  const seen = new Map();
  for (const d of w.days) for (const a of d.away) if (!seen.has(a.name)) seen.set(a.name, a);
  return [...seen.values()].sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.name.localeCompare(b.name));
}

/* One person away, as a row: their initials in the site's avatar disc, their name leading, and the rest of the
 * away line — the dates, in their brackets — muted after it. The line itself is awayText unchanged, split after
 * the name the way the version badges split their copy lines, so every word survives in order. */
function awayRow(a) {
  const full = awayText(a);
  return h("li", { class: "coverage-away-row" },
    h("span", { class: "avatar avatar-sm", "aria-hidden": "true" }, initials(a.name)),
    h("span", { class: "coverage-away-who" },
      h("strong", {}, a.name),
      h("span", { class: "coverage-away-when" }, full.slice(a.name.length))));
}

function weekCard(w, i) {
  const range = w.days.length ? t("coord.coverage.range", { from: short(w.days[0].day), to: short(w.end) }) : "";
  const counts = w.days.map((d) => d.canTake);
  const lo = counts.length ? Math.min(...counts) : 0;
  const hi = counts.length ? Math.max(...counts) : 0;
  const away = weekAway(w);
  return h("section", { class: "card coverage-week", "data-coverage": "week", "aria-labelledby": `coverage-week-${i}` },
    h("div", { class: "coverage-head" },
      h("span", { class: "coverage-icon", "aria-hidden": "true", html: iconSvg("calendar", { size: 22, strokeWidth: 2 }) }),
      h("div", { class: "coverage-head-text" },
        h("h2", { id: `coverage-week-${i}` }, weekTitle(i), " ", h("span", { class: "coverage-range" }, range)),
        h("p", { class: "coverage-available", "data-coverage": "available" },
          h("span", { class: "coverage-available-count" }, lo === hi ? String(lo) : `${lo}–${hi}`),
          " ",
          h("strong", {}, t("coord.coverage.available"))))),
    h("details", { class: "coverage-away-toggle", "data-coverage": "away" },
      h("summary", {},
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg("users", { size: 20, strokeWidth: 2 }) }),
        t("coord.coverage.showAway")),
      away.length
        ? h("div", {}, h("p", { class: "small" }, h("strong", {}, t("coord.coverage.awayLabel"))),
          h("ul", { class: "coverage-away-list" }, away.map(awayRow)))
        : h("p", { class: "small coverage-nobody" },
          h("span", { class: "i", "aria-hidden": "true", html: iconSvg("check", { size: 18, strokeWidth: 2.2 }) }),
          t("coord.coverage.nobodyAway"))));
}

async function render() {
  const r = await call("coord.coverage");
  page(t("coord.coverage.heading"), h("p", { class: "help" }, t("coord.coverage.help")),
    r.pool || r.activeAvailable ? h("div", { "data-coverage": "weeks" }, r.weeks.map(weekCard))
      : emptyNote(t("coord.coverage.empty"), { icon: "users" }));
}
