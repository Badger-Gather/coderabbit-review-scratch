/* The confidential concern-reporting form (Policy Report Appendix G.6; Policies draft,
 * Art. VII.B): any Student Supporter or Coordinator raises a concern about an assignment, a
 * response, program practices, or a person, and it goes to leadership — never to a Coordinator
 * (netlify/lib/domain/concerns.mjs).
 *
 * The form carries the appendix's fields and wording only: what the concern is about, the
 * description, and the follow-up field (Y, N, or the anonymous option). Nothing else is
 * asked, and the page shows the filer nothing back but that it sent: there is no list of
 * your own concerns, because the pathway the documents specify ends at filing. */

import { call } from "../lib/api.js";
import { page, showError, notice, field, h, t, announce } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";

export const routes = [{ pattern: /^\/concern$/, render }];

async function render(ctx) {
  const said = h("div", { "aria-live": "polite" });
  const about = h("select", { id: "concern-about" },
    ["assignment", "response", "practice", "person", "other"].map((k) => h("option", { value: k }, t(`concern.about.${k}`))));
  const description = h("textarea", { id: "concern-description", rows: 6, maxlength: "2000" });
  const follow = (value, key, checked) => h("label", { class: "check" },
    h("input", { type: "radio", name: "concern-followup", value, checked: !!checked }),
    h("span", {}, t(key)));
  const followUps = h("div", {},
    follow("y", "concern.followup.y", false),
    follow("n", "concern.followup.n", true),
    follow("anonymous", "concern.followup.anonymous", false));
  const send = h("button", { type: "submit", class: "btn btn-primary" }, t("concern.send"));
  const form = h("form", { novalidate: true },
    field("concern-about", t("concern.about"), about),
    field("concern-description", t("concern.description"), description),
    field("concern-followup", t("concern.followup"), followUps),
    h("div", { class: "btn-row" }, send));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const picked = form.querySelector("input[name='concern-followup']:checked");
    const anonymous = !!picked && picked.value === "anonymous";
    send.disabled = true;
    send.textContent = t("portal.sending");
    try {
      await call("concern.file", {
        about: about.value,
        description: description.value,
        followUp: anonymous ? null : !!picked && picked.value === "y",
        anonymous,
      });
      announce(t("concern.sent"));
      page(t("concern.heading"), notice(t("concern.sent")));
    } catch (err) {
      send.disabled = false;
      send.textContent = t("concern.send");
      showError(err, said);
    }
  });
  /* The form sits in the sealed panel (design B, chosen by the owner 4 December 2026 from
   * three directions): a narrow, centred card on the warm panel cream, lifted by the soft
   * float shadow, with a lock medallion straddling its top edge like the seal on an
   * envelope — the enclosure carries the confidentiality. Design only: the panel holds the
   * same fields and Send, and no words change. The rules live with the .concern-b block at
   * the foot of portal.css. */
  const lock = h("span", { class: "concern-lock", "aria-hidden": "true", html: iconSvg("lock", { size: 22, strokeWidth: 2 }) });
  page(t("concern.heading"), said, h("section", { class: "card concern-b" }, lock, form));
}
