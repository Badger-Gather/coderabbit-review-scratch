/* The funding line in every footer (the owner, 4 December 2026). The sentence itself is editable
 * copy (home.footer.funding — the plain words, held in the editor like every other footer line),
 * and this file draws its two links into it: "Badger Supports" links to the Badger Supports
 * website, and "Associated Students of Madison" opens the small pop-up below, which holds the ASM
 * logo (its own editable picture, home.footer.asmLogo) linked on to the ASM website. The pop-up is
 * arranged the way the policy pop-ups are (lib/policy-popup.js): a plain click opens it, a click
 * with a modifier key follows the address, and it closes the usual ways. A stored sentence that
 * names neither organisation (another campus's own funding words, shared/campus-defaults.mjs) is
 * left as the plain words it is stored as. */

import { h, openDialog, closeDialog } from "./dom.js";
import { t, value } from "./content.js";
import { iconSvg } from "/shared/icons.mjs";

const SUPPORTS_NAME = "Badger Supports";
const SUPPORTS_URL = "https://badgersupports.org";
const ASM_NAME = "Associated Students of Madison";
const ASM_URL = "https://asm.wisc.edu";

/* The stored sentence with its two names drawn as links. Each page calls this wherever it applies
 * its words, right after the plain-text pass: that pass sets the sentence as plain text (which is
 * what keeps it editable), and this pass puts the links back, so the two never disagree. */
export function renderFundingLine(root = document) {
  for (const el of root.querySelectorAll(".footer-funding")) {
    const sentence = t("home.footer.funding");
    if (!sentence.includes(SUPPORTS_NAME) && !sentence.includes(ASM_NAME)) continue;
    const nodes = [];
    let rest = sentence;
    while (rest) {
      const atSupports = rest.indexOf(SUPPORTS_NAME);
      const atAsm = rest.indexOf(ASM_NAME);
      let at = -1, name = "", link = null;
      if (atSupports !== -1 && (atAsm === -1 || atSupports < atAsm)) {
        at = atSupports; name = SUPPORTS_NAME;
        link = h("a", { href: SUPPORTS_URL }, SUPPORTS_NAME);
      } else if (atAsm !== -1) {
        at = atAsm; name = ASM_NAME;
        link = h("a", { href: ASM_URL, "data-asm": true, "aria-haspopup": "dialog" }, ASM_NAME);
      }
      if (at === -1) { nodes.push(rest); break; }
      if (at > 0) nodes.push(rest.slice(0, at));
      nodes.push(link);
      rest = rest.slice(at + name.length);
    }
    el.replaceChildren(...nodes);
  }
}

/* The ASM pop-up: the organisation's name over its logo, and the logo links on to the ASM website.
 * Built fresh each time it opens, so an editor's new logo or name is the one that shows. */
export function openAsm({ opener = null } = {}) {
  document.querySelectorAll("dialog.asm-dialog").forEach((d) => closeDialog(d));
  const logo = value("home.footer.asmLogo") || {};
  const name = logo.alt || ASM_NAME;
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("panel.policy.close"), html: iconSvg("close", { size: 22 }) });
  const img = h("img", { class: "asm-logo", src: logo.src || "/assets/img/asm-logo.png", alt: name });
  const d = h("dialog", { class: "asm-dialog", "aria-labelledby": "asm-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "asm-title" }, name), close),
    h("div", { class: "dialog-body asm-body" }, h("a", { class: "asm-logo-link", href: ASM_URL }, img)));
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });   // a click on the dimmed page around it
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
  return d;
}

/* Every ASM link in a funding line opens the pop-up instead (not while the page's words are being
 * edited). Once per page. */
export function wireAsmLinks() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (document.body.classList.contains("edit-on")) return;
    const a = e.target.closest && e.target.closest("a[data-asm]");
    if (!a) return;
    e.preventDefault();
    openAsm({ opener: a });
  });
}
