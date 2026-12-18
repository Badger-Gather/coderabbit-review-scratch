/* An information page (How it works, Confidentiality, Testimonials, Resources, Get involved, About,
 * Privacy, Terms of use, Accessibility). One template, site/info/index.html, serves every address in
 * site/shared/pages.mjs; this reads the address and draws that page from the published copy. Every
 * word is editable on the page (/about/?edit=1 and so on). */

import { call, loadBundle, cachedBundle } from "./lib/api.js";
import { setContent, t, md, value, applyImages } from "./lib/content.js";
import { $, $$ } from "./lib/dom.js";
import { iconSvg } from "/shared/icons.mjs";
import { INFO_PAGES, infoPageForPath } from "/shared/pages.mjs";
import { renderPageBody, pageLede, pageIcon, wireInfoLinks, navIcons, setupMenu, offlineLine, openAlumniSignup, setExplorePageState } from "./lib/info-pages.js";
import { publicTestingBar } from "./lib/testing.js";
import { showAnnouncements, announcementStates } from "./lib/announcements.js";
import { publicPencil, markPortalLink } from "./lib/edit-fab.js";
import { stageLogos } from "./lib/logo-motion.js";
import { wave } from "./lib/waves.js";
import { wirePolicyLinks, policyStates } from "./lib/policy-popup.js";
import { wireBugReports } from "./lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";
import { pageReady } from "./lib/page-ready.js";
import { recruitmentStates } from "./lib/recruitment.js";

const page = infoPageForPath(location.pathname);
const state = { bundle: null };

function applyCopy() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  for (const el of $$("[data-md]")) el.innerHTML = md(el.dataset.md);
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  for (const el of $$("[data-title]")) el.setAttribute("title", t(el.dataset.title));
  applyImages();
  renderFundingLine();
  const logoOn = value("home.brandImage.visible") !== false;
  $(".site-brand-logo").hidden = !logoOn;
  $(".site-brand-name").classList.toggle("visually-hidden", logoOn);
  $(".info-cta-cow").hidden = value("home.cow.visible") === false;
  $(".login-glyph").innerHTML = iconSvg("jug", { size: 22, strokeWidth: 1.8 });
  $(".info-cta-btn .send-icon").innerHTML = iconSvg("send", { size: 20, strokeWidth: 2.6 });
  navIcons();
  // Where you are, in the navigation bar and the footer.
  for (const a of $$("a[data-page]")) {
    if (a.dataset.page === page.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

function render() {
  const title = t(`panel.${page.id}.title`);
  // The tab shows the page's short name, as in the navigation bar or the footer.
  document.title = t("panel.page.meta.title", { page: t(page.policy ? `home.footer.${page.id}` : `home.nav.${page.id}.label`) });
  const desc = $("meta[name='description']");
  if (desc) desc.setAttribute("content", t("home.meta.description"));
  $("#info-title").textContent = title;
  $("#info-icon").innerHTML = iconSvg(pageIcon(page.id), { size: 30, strokeWidth: 2 });
  // About shows its picture (the logo) in the heading instead of the icon.
  const img = page.id === "about" ? value("panel.about.image") : null;
  const pic = $("#info-img");
  const shown = pic.closest(".logo-stage") || pic;   // the logo in parts (lib/logo-motion.js), or the picture itself
  shown.hidden = !(img && img.src);
  $("#info-icon").hidden = !shown.hidden;
  if (img && img.src) { pic.setAttribute("src", img.src); pic.setAttribute("alt", img.alt || ""); }
  const lede = pageLede(page.id);
  $("#info-lede").innerHTML = lede;
  $("#info-lede").hidden = !lede;
  document.body.dataset.page = page.id;

  const intake = (state.bundle && state.bundle.intake) || {};
  const applying = !!(state.bundle && state.bundle.applications && state.bundle.applications.open);
  const cta = $("#info-cta");
  // The Testimonials page leaves a slot for the SPILL! box beside its featured story (renderPageBody,
  // below). Take the box home first, so redrawing the body cannot carry it away with the old body.
  const crisis = $("#info-crisis");
  if (cta.parentElement !== crisis.parentElement) crisis.parentElement.insertBefore(cta, crisis);
  renderPageBody(page.id, $("#info-body"), { applying });

  // "Write your SPILL" only while there is somewhere to write it. On the Testimonials page the box
  // stands in the featured row's slot, as the card the approved design shows; everywhere else, and
  // whenever it is hidden, it keeps its place under the body.
  const spillOpen = !!(intake.open || intake.onBreak);
  const slot = $("#story-cta-slot");
  if (slot && spillOpen) { slot.appendChild(cta); cta.classList.add("info-cta-card"); }
  else cta.classList.remove("info-cta-card");
  cta.hidden = !spillOpen;
  // Resources opens with its own crisis line.
  $("#info-crisis").hidden = page.id === "resources";
}

/* ---------------- edit text on the page (content editors, ?edit=1) ----------------
 * "Show" moves between the pages; each opens in the editor too, and the draft is the same. */
async function startEditing({ notes = false } = {}) {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  const go = (path) => () => location.assign(`${path}?edit=1`);
  await openEditLayer({
    surface: "home",
    rerender: async () => {
      applyCopy();
      render();
      await publicTestingBar(state.bundle, { view: () => `page-${page.id}` });
    },
    states: [
      { id: `page-${page.id}`, labelKey: "editor.onpage.homeState.page", labelVars: () => ({ page: t(`panel.${page.id}.title`) }), show: () => {} },
      // Privacy, Terms and Accessibility as the pop-ups visitors see (over this page), and this page's announcements.
      ...(page.id === "alumni" ? [{ id: "alumni-signup", labelKey: "panel.alumni.form.heading", show: openAlumniSignup }] : []),
      ...(page.id === "involved" ? recruitmentStates() : []),
      ...policyStates().filter((s) => s.id !== `policy-${page.id}`),
      ...announcementStates(state.bundle && state.bundle.announcements),
      ...INFO_PAGES.filter((p) => p.id !== page.id && !p.policy).map((p) => ({ id: `page-${p.id}`, labelKey: "editor.onpage.homeState.page",
        labelVars: () => ({ page: t(`panel.${p.id}.title`) }), show: go(p.path) })),
      { id: "homepage", labelKey: "editor.onpage.homeState.homepage", show: go("/") },
    ],
    startNotes: notes,
  });
}

/* ---------------- start ---------------- */

(async () => {
  if (!page) { location.replace("/"); return; }
  const editing = new URLSearchParams(location.search).has("edit");
  // Privacy, Terms and Accessibility draw here like every other information page (renderPageBody >
  // policyText, the same words the pop-up shows). The pop-up is only for a policy link clicked from
  // another page (lib/policy-popup.js); sending a direct visit to the homepage to host it loaded two
  // complete pages (speed audit finding 7, 26 November 2026).
  wirePolicyLinks();
  wireBugReports();   // Report a Bug, in the footer
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  $(".info-hero").appendChild(wave("info-wave"));
  // Drawn at once from the words this tab last loaded (lib/api.js › cachedBundle), then again if the fresh ones differ,
  // so moving between pages doesn't flash an empty page (base.css › moving between pages).
  const draw = (b) => { state.bundle = b; setExplorePageState(b && b.explore && b.explore.state); setContent(b.content || {}); applyCopy(); render(); offlineLine(b); };
  let wired = false;
  const wire = () => { if (wired) return; wired = true; stageLogos(); setupMenu(); wireInfoLinks(); };
  const early = editing ? null : cachedBundle();
  if (early) { draw(early); wire(); pageReady(); }
  const bundle = await loadBundle();
  if (!early || JSON.stringify(early) !== JSON.stringify(bundle)) draw(bundle);
  wire();
  pageReady();
  publicTestingBar(bundle, { view: () => `page-${page.id}` });
  if (editing) startEditing();
  else showAnnouncements(bundle.announcements, { limit: 1 });   // one pop-up at a time, as the homepage does: the rest wait for a later visit
  markPortalLink(call, t("home.login.back"));
  publicPencil(call, startEditing);
})();
