/* Account announcements retain the current and past messages visible to this person.
 * Authorized editors follow a contextual link to the single Operations announcement editor. */

import { call } from "../lib/api.js";
import { h, t, page, section, whenBrief } from "./ui.js";
import { toHtml } from "/shared/markup.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { openAnnouncement } from "../lib/announcements.js";

const external = (href) => /^https?:\/\//i.test(href);

function card(a, { past = false } = {}) {
  const dates = past
    ? (a.until ? t("portal.announcements.shown", { from: whenBrief(a.from), until: whenBrief(a.until) }) : t("portal.announcements.since", { from: whenBrief(a.from) }))
    : null;
  let again = null;
  if (!past && a.style === "popup") {
    again = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.announcements.open"));
    again.addEventListener("click", () => openAnnouncement(a, { opener: again }));
  }
  return h("article", { class: "ann-card" },
    h("div", { class: "ann-card-head" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg(a.style === "popup" ? "bell" : "flag", { size: 22, strokeWidth: 2 }) }),
      h("h3", { "data-data": "" }, a.title || t("home.ann.region"))),
    dates ? h("p", { class: "ann-card-facts muted small" }, dates) : null,
    a.body ? h("div", { class: "ann-card-text", "data-data": "", html: toHtml(a.body) }) : null,
    a.link || again ? h("div", { class: "btn-row" },
      a.link ? h("a", { class: "btn btn-small btn-secondary", href: a.link.href, "data-data": "", ...(external(a.link.href) ? { target: "_blank", rel: "noopener" } : {}) }, a.link.label) : null,
      again) : null);
}

async function renderAnnouncements(ctx) {
  const r = await call("announcements.mine");
  page(t("portal.announcements.heading"),
    ctx.can("settings.intake") ? h("p",{},h("a",{class:"btn btn-secondary",href:"#/ops/announcements?set=announcements"},t("ops.ann.settingsLink"))) : null,
    section(t("portal.announcements.now"), r.now.length ? h("div", { class: "ann-cards" }, r.now.map((a) => card(a))) : h("p", { class: "muted" }, t("portal.announcements.noneNow"))),
    section(t("portal.announcements.past"), r.past.length ? h("div", { class: "ann-cards" }, r.past.map((a) => card(a, { past: true }))) : h("p", { class: "muted" }, t("portal.announcements.nonePast"))));
}

export const routes = [
  { pattern: /^\/announcements$/, render: renderAnnouncements, caps: ["portal.access"] },
];
