/* The platform admin sign-in page (site/platform/; multi-campus Phase 2, W8): ask for a
 * one-time link, land back here with it, and the exchange sets the platform session
 * cookie. The page shows only the door and the signed-in name — what a platform admin
 * can see runs through the API under that session, read-only, audited by name. The
 * request form answers the same whether or not the address is listed, here as at the
 * door itself, so the page cannot be used to probe the list either. */

import { loadBundle, call } from "./lib/api.js";
import { setContent, t, applyImages } from "./lib/content.js";
import { $, $$ } from "./lib/dom.js";

function applyCopy() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  applyImages();
  document.title = t("platform.meta.title");
  const desc = $("meta[name='description']");
  if (desc) desc.setAttribute("content", t("platform.meta.description"));
}

const show = (signedIn, name) => {
  $("#platform-out").hidden = signedIn;
  $("#platform-in").hidden = !signedIn;
  if (signedIn) $("#platform-who").textContent = t("platform.signedIn", { name });
};

async function main() {
  await loadBundle();
  applyCopy();
  const params = new URLSearchParams(location.search);
  const token = params.get("token");
  if (token) {
    history.replaceState(null, "", location.pathname);
    try {
      const me = await call("platform.exchange", { token });
      show(true, me.name);
      return;
    } catch {
      $("#platform-bad").hidden = false;
    }
  }
  try {
    const me = await call("platform.me", {});
    show(true, me.name);
  } catch { show(false); }

  $("#platform-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#platform-request");
    btn.disabled = true;
    try {
      await call("platform.request", { email: $("#platform-email").value });
      $("#platform-sent").hidden = false;
    } catch {
      $("#platform-sent").hidden = false;   // the same answer, whatever happened
    } finally { btn.disabled = false; }
  });
  $("#platform-signout").addEventListener("click", async () => {
    try { await call("platform.signout", {}); } catch { /* the cookie is gone either way */ }
    show(false);
  });
}

main();
