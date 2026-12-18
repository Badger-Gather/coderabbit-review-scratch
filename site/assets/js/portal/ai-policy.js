/* The Badger SPILL AI Policy (site/shared/ai-policy.mjs): read it, answer the check questions, tick
 * the box, agree. Every Student Supporter does this before accepting an offer or a practice SPILL
 * (the server refuses until then). The check comes first (the owner, 12 November 2026): agreeing
 * opens only once every answer is right, and the server grades — this page never sees which answers
 * are correct. An agreement here also clears the same requirement on the intranet, with the next
 * sync (every half hour by day). */

import { call } from "../lib/api.js";
import { AI_POLICY } from "/shared/ai-policy.mjs";
import { h, t, md, page, sealedDoc, sealPart, sealRecord, notice, showError, errorPopup, when, reqMark, openDialog, closeDialog } from "./ui.js";

/* The policy's own text: fixed, from the intranet, never typed by anyone here. */
function policyText() {
  // The version leads the document as a badge, the email editor's template-head
  // treatment (the owner, 3 December 2026); the updated line stays muted beside it.
  // The words are the one copy line, split at its first separator.
  const line = t("supporter.aiPolicy.version", { version: AI_POLICY.version, updated: AI_POLICY.updated });
  const cut = line.indexOf(" · ");
  return h("div", { class: "policy-doc" },
    h("p", { class: "cluster" }, h("span", { class: "badge" }, cut > 0 ? line.slice(0, cut) : line), " ",
      cut > 0 ? h("span", { class: "muted small" }, line.slice(cut + 3)) : null),
    AI_POLICY.sections.map((s) => h("section", { class: `policy-section policy-${s.tone === "rules" ? "rules" : "info"}`, "aria-labelledby": `pol-${s.id}` },
      h("h3", { id: `pol-${s.id}` }, s.heading), h("div", { html: s.html }))));
}

/* The understanding check: the questions as the server sends them (never which answers are right).
 * A failed try marks the questions to reconsider and can be retaken at once; a pass re-renders the
 * page with agreeing open. In the sealed document (render, below) the check is a ruled part of
 * the panel, between the policy's text and the agreement it opens. */
function checkSection(ctx, check) {
  if (check.passed) {
    return sealPart(t("supporter.aiPolicy.checkHeading"),
      h("p", {}, check.at ? t("supporter.aiPolicy.checkDone", { at: when(check.at) }) : t("supporter.aiPolicy.checkPassed")));
  }
  const out = h("div", { "aria-live": "polite" });
  const wrong = new Map();
  const groups = (check.questions || []).map((q) => {
    const note = h("p", { class: "field-error", role: "alert", hidden: true }, t("supporter.aiPolicy.checkWrong"));
    wrong.set(q.id, note);
    return h("fieldset", { class: "check-question" },
      h("legend", {}, q.text),
      h("p", { class: "muted small" }, t(q.type === "multi" ? "supporter.aiPolicy.checkAllThatApply" : "supporter.aiPolicy.checkChooseOne")),
      q.options.map((o) => h("label", { class: "check" },
        h("input", { type: q.type === "multi" ? "checkbox" : "radio", name: `aicheck-${q.id}`, value: o.id }),
        h("span", {}, o.text))),
      note);
  });
  const go = h("button", { type: "button", class: "btn btn-primary" }, t("supporter.aiPolicy.checkSubmit"));
  go.addEventListener("click", async () => {
    const answers = {};
    for (const q of check.questions || []) {
      answers[q.id] = [...document.querySelectorAll(`input[name="aicheck-${q.id}"]:checked`)].map((el) => el.value);
    }
    go.disabled = true;
    try {
      const res = await call("policy.aiCheck", { answers });
      if (res.passed) {
        await render(ctx);
        document.getElementById("main").prepend(notice(t("supporter.aiPolicy.checkPassed")));
        return;
      }
      for (const [qid, note] of wrong) note.hidden = !(res.results && res.results[qid] === false);
      errorPopup(t("supporter.aiPolicy.checkFailed"));
    } catch (e) { showError(e, out); }
    go.disabled = false;
  });
  return sealPart(t("supporter.aiPolicy.checkHeading"),
    h("div", { html: md("supporter.aiPolicy.checkIntro") }), ...groups, h("div", { class: "btn-row btn-row-end" }, go), out);
}

/* The page is the sealed document (the owner, 4 December 2026): the policy, its check and the
 * agreement sit in one panel under a shield seal (ui.js › sealedDoc), the family the concern
 * form's sealed panel started — this page is a pledge, not a working surface. Design only:
 * every word, the check, the box and the Agree press are exactly as they were, and a held
 * agreement closes the document as its seal block. */
async function render(ctx) {
  const st = await call("policy.ai");
  const check = st.check || { passed: false, at: null, questions: [] };
  const parts = [policyText()];
  if (st.agreed) {
    parts.push(sealRecord(t("supporter.aiPolicy.agreedHeading"), h("p", {}, t("supporter.aiPolicy.agreedOn", { at: when(st.at) })),
      h("p", { class: "muted small" }, t(st.onIntranet ? "supporter.aiPolicy.onIntranet" : "supporter.aiPolicy.toIntranet"))));
  } else {
    parts.push(checkSection(ctx, check));
    const box = h("input", { type: "checkbox", id: "ai-agree", disabled: !check.passed });
    const out = h("div", { "aria-live": "polite" });
    const go = h("button", { type: "button", class: "btn btn-primary btn-glow", disabled: !check.passed }, t("supporter.aiPolicy.agree"));
    go.addEventListener("click", async () => {
      if (!box.checked) { box.setAttribute("aria-invalid", "true"); out.replaceChildren(h("div", { class: "alert alert-error", role: "alert" }, t("errors.policy.ai_confirm"))); box.focus(); return; }
      go.disabled = true;
      try {
        await call("policy.aiAgree", { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256, agreed: true });
        await ctx.refreshMe();
        await render(ctx);
        document.getElementById("main").prepend(notice(t("supporter.aiPolicy.thanks")));
      } catch (e) { showError(e, out); go.disabled = false; }
    });
    const foot = sealPart(t("supporter.aiPolicy.agreeHeading"),
      ...(check.passed ? [] : [h("p", {}, t("supporter.aiPolicy.checkFirst"))]),
      h("label", { class: "check", for: "ai-agree" }, box, h("span", {}, t("supporter.aiPolicy.statement", { version: AI_POLICY.version }), " ", reqMark())),
      h("div", { class: "btn-row" }, go), out);
    foot.classList.add("doc-seal-agree");
    parts.push(foot);
  }
  page(AI_POLICY.title, sealedDoc(h("div", { html: md("supporter.aiPolicy.intro") }), ...parts));
}

/* The agreement as a pop-up (the owner, 25 November 2026): the banner that used to sit above every
 * page until the person agreed could be worked around, so it is a pop-up now. It meets a person who
 * has not agreed on the first page they land on, whichever page that is, and it has no close button,
 * no Escape and no backdrop press. The ways out are the agreement itself (Read and Agree leads to
 * the policy page, as it always did, and the move closes the pop-up), signing out, and the Safety
 * Exit's three Shifts, which work over a modal pop-up by design (base.css). It never shows on the
 * policy page itself, nor in a tutorial (app.js does not ask there), nor under View As or Act As --
 * agreeing there would be written on the wrong person's record (the welcome pop-up's rule,
 * portal/welcome.js). Once a person has agreed it never shows again: the agreement is on their
 * record, and ctx.me carries it. */
let aiPopupUp = false;

export function maybeShowAiPolicy(ctx, path, signOut) {
  const s = ctx.me && ctx.me.aiPolicy;
  if (!s || s.agreed || path === "/ai-policy" || ctx.me.viewAs || ctx.me.actingFor) return;
  // A pop-up of the moment (an announcement, a tour card) goes first: this one waits for the
  // screen to clear rather than stacking over it, and keeps waiting -- a gate that gave up
  // because an announcement was open would leave the page behind it reachable once the
  // announcement closed. Every try checks the state again, so the wait ends on its own when
  // the person agrees, signs out, or reaches the policy page.
  const attempt = () => {
    if (aiPopupUp || !ctx.me || !ctx.me.aiPolicy || ctx.me.aiPolicy.agreed) return;
    const here = (location.hash.replace(/^#/, "") || "/").split("?")[0];
    if (here === "/ai-policy") return;
    if (document.querySelector("dialog[open]")) { setTimeout(attempt, 600); return; }
    showAiPolicy(ctx, signOut);
  };
  attempt();
}

function showAiPolicy(ctx, signOut) {
  aiPopupUp = true;
  const out = typeof signOut === "function"
    ? h("button", { type: "button", class: "btn btn-secondary" }, t("portal.signout")) : null;
  if (out) out.addEventListener("click", () => { closeDialog(dialog); signOut(); });
  const dialog = h("dialog", { class: "ai-policy-dialog", "aria-labelledby": "ai-policy-popup-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "ai-policy-popup-title" }, t("supporter.aiPolicy.bannerTitle"))),
    h("div", { class: "dialog-body" },
      h("p", {}, t("supporter.aiPolicy.bannerBody")),
      h("div", { class: "btn-row btn-row-end" }, out,
        h("a", { class: "btn btn-primary", href: "#/ai-policy", autofocus: true }, t("supporter.aiPolicy.bannerGo")))));
  dialog.addEventListener("cancel", (e) => e.preventDefault());   // Escape does not clear it
  dialog.addEventListener("close", () => { aiPopupUp = false; dialog.remove(); });
  document.body.append(dialog);
  openDialog(dialog);
  return dialog;
}

export const routes = [{ pattern: /^\/ai-policy$/, render }];
