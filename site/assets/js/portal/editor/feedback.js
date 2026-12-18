/* Website & email › Testimonials & ratings: testimonials sent from the private response page wait
 * here for a decision; approving puts the words on the website at once. An editor can also add one
 * directly. Ratings are shown only as monthly totals. */

import { call } from "../../lib/api.js";
import { clear } from "../../lib/dom.js";
import { h, t, md, section, table, notice, showError, field } from "../ui.js";

function pendingCard(subs, rerender) {
  const out = h("div", { "aria-live": "polite" });
  if (!subs.length) return section(t("editor.feedback.pending.heading"), h("div", { html: md("editor.feedback.pending.help") }), h("p", { class: "muted" }, t("editor.feedback.pending.empty")));
  const items = subs.map((s, i) => {
    const id = `fb-quote-${i}`;
    const text = h("textarea", { id, rows: 4, maxlength: 1200 }, s.body);
    const approve = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("editor.feedback.approve"));
    const decline = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.feedback.decline"));
    const decide = (decision, btn) => async () => {
      btn.disabled = true;
      try {
        await call("feedback.decide", { id: s.id, decision, quote: text.value });
        out.replaceChildren(notice(t(decision === "approve" ? "editor.feedback.approved" : "editor.feedback.declined")));
        setTimeout(rerender, 900);
      } catch (e) { showError(e, out); btn.disabled = false; }
    };
    approve.addEventListener("click", decide("approve", approve));
    decline.addEventListener("click", decide("decline", decline));
    return h("li", { class: "card card-quiet" },
      h("p", { class: "small muted cluster" }, t("editor.feedback.pending.month", { month: s.month }), " ",
        s.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null),
      field(id, t("editor.feedback.pending.edit"), text),
      h("div", { class: "btn-row" }, approve, decline));
  });
  return section(t("editor.feedback.pending.heading"), h("div", { html: md("editor.feedback.pending.help") }), out, h("ul", { class: "plain-list" }, items));
}

function addCard(rerender) {
  const quote = h("textarea", { rows: 4, maxlength: 1200 });
  const attribution = h("input", { type: "text", maxlength: 120 });
  const out = h("div", { "aria-live": "polite" });
  const add = h("button", { type: "button", class: "btn btn-secondary" }, t("editor.feedback.add.submit"));
  add.addEventListener("click", async () => {
    add.disabled = true;
    try {
      await call("feedback.add", { quote: quote.value, attribution: attribution.value });
      out.replaceChildren(notice(t("editor.feedback.approved")));
      setTimeout(rerender, 900);
    } catch (e) { showError(e, out); add.disabled = false; }
  });
  return section(t("editor.feedback.add.heading"),
    field("fb-add-quote", t("editor.feedback.add.quote"), quote, "", { required: true }),
    field("fb-add-attribution", t("editor.feedback.add.attribution"), attribution),
    h("div", { class: "btn-row" }, add), out);
}

function ratingsCard(sum) {
  const overall = sum.overall && sum.overall.n
    ? h("p", {}, h("strong", {}, t("editor.feedback.ratings.overall", { n: String(sum.overall.n), average: String(sum.overall.average) })))
    : h("p", { class: "muted" }, t("editor.feedback.ratings.none"));
  return section(t("editor.feedback.ratings.heading"), h("div", { html: md("editor.feedback.ratings.help") }),
    h("p", { class: "small" }, t(sum.enabled ? "editor.feedback.enabled.on" : "editor.feedback.enabled.off")),
    overall,
    sum.months.length ? table([
      { label: t("editor.feedback.ratings.month"), sort: (m) => m.month, cell: (m) => m.month },
      { label: t("editor.feedback.ratings.count"), sort: (m) => m.n, cell: (m) => String(m.n) },
      { label: t("editor.feedback.ratings.average"), sort: (m) => m.average, cell: (m) => String(m.average) },
      { label: t("editor.feedback.ratings.spread"), cell: (m) => `${m.r1} · ${m.r2} · ${m.r3} · ${m.r4} · ${m.r5}` },
    ], sum.months, { caption: t("editor.feedback.ratings.heading") }) : null);
}

/* The whole published list, edited here: words, order and removals, published at once by the
 * Publish button — this tab is the list's single home (combine, 3 December 2026). The Website
 * tab's field for the list only summarises it and links here. */
function listCard(items, rerender) {
  const list = items.map((it) => ({ quote: it.quote || "", attribution: it.attribution || "" }));
  const wrap = h("div", { class: "list-editor" });
  const out = h("div", { "aria-live": "polite" });
  const draw = () => {
    clear(wrap);
    if (!list.length) wrap.appendChild(h("p", { class: "muted small" }, t("editor.feedback.list.empty")));
    list.forEach((item, i) => {
      const card = h("fieldset", { class: "list-item" }, h("legend", {}, t("editor.list.item", { n: String(i + 1) })));
      const qid = `fb-list-${i}-quote`;
      const quote = h("textarea", { id: qid, rows: 3, maxlength: 1200 }, item.quote);
      quote.addEventListener("input", () => { list[i].quote = quote.value; });
      card.appendChild(field(qid, t("editor.list.quote"), quote));
      const aid = `fb-list-${i}-attribution`;
      const attribution = h("input", { type: "text", id: aid, maxlength: 120, value: item.attribution });
      attribution.addEventListener("input", () => { list[i].attribution = attribution.value; });
      card.appendChild(field(aid, t("editor.list.attribution"), attribution));
      const up = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === 0 }, t("editor.list.up"));
      const down = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === list.length - 1 }, t("editor.list.down"));
      const rm = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.list.remove"));
      up.addEventListener("click", () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); });
      down.addEventListener("click", () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; draw(); });
      rm.addEventListener("click", () => { list.splice(i, 1); draw(); });
      card.appendChild(h("div", { class: "btn-row" }, up, down, rm));
      wrap.appendChild(card);
    });
  };
  draw();
  const publish = h("button", { type: "button", class: "btn btn-primary" }, t("editor.feedback.list.publish"));
  publish.addEventListener("click", async () => {
    publish.disabled = true;
    try {
      await call("feedback.setList", { items: list });
      out.replaceChildren(notice(t("editor.feedback.list.published")));
      setTimeout(rerender, 900);
    } catch (e) { showError(e, out); publish.disabled = false; }
  });
  return section(t("editor.feedback.list.heading"), h("div", { html: md("editor.feedback.list.help") }), wrap,
    h("div", { class: "btn-row" }, publish), out);
}

export async function renderFeedback(ctx, rerender) {
  const [sum, subs, lst] = await Promise.all([call("feedback.summary"), call("feedback.submissions"), call("feedback.list")]);
  return h("div", {}, pendingCard(subs.submissions, rerender), addCard(rerender), listCard(lst.items, rerender), ratingsCard(sum));
}
