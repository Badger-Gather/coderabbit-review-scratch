/* THE EMAIL LOGO, CARRIED WITH THE SERVER — so it shows whatever serves the site's domain.
 *
 * An email's logo was an address on the site (render-email.mjs › EMAIL_LOGO_PATH). While the domain is
 * still another site's, or SPILL's own site is password-protected for testing, that address answers
 * with a sign-in page, so the logo was broken in the portal's previews and in every inbox. Now:
 *
 *   - a preview shown in the portal carries the image inside the page (a data: URI the portal's content
 *     policy allows; a sandboxed preview sends no cookies, so it could never load a protected file);
 *   - a transport that says it can (`mail.claim` with `inline: true`, Mail Transport v13.1) gets the
 *     message with `cid:spill-logo` and the image once per claim, and attaches it inline (and the same for the waves
 *     of an email drawn with them, `cid:spill-wave-…`, site/shared/email-waves.mjs);
 *   - an older transport still gets the site address, as before, and the waves from the site's address too
 *     (wavesFromSite below).
 *
 * The bytes are netlify/lib/mail/logo-image.mjs, generated from the image (npm run email-logo). */

import { LOGO_IMAGE } from "./logo-image.mjs";
import { wavesIn, waveGif, waveDataUri, waveUrl, WAVE_CID } from "../../../site/shared/email-waves.mjs";

export const LOGO_CID = "spill-logo";

/* For renderEmail's logoSrc. */
export const inlineLogoSrc = `cid:${LOGO_CID}`;
export const previewLogoSrc = () => `data:${LOGO_IMAGE.contentType};base64,${LOGO_IMAGE.base64}`;

/* What a claim hands the transport alongside its messages: each inline image once, by content id — the logo, and the
 * waves (site/shared/email-waves.mjs) any of the messages name, drawn from their names. */
export function inlineImages(htmls = []) {
  const out = { [LOGO_CID]: { contentType: LOGO_IMAGE.contentType, name: "badger-spill-logo.png", base64: LOGO_IMAGE.base64 } };
  for (const name of new Set(htmls.flatMap((h) => wavesIn(h)))) {
    const gif = waveGif(name);
    if (gif) out[name] = { contentType: "image/gif", name: "badger-spill-waves.gif", base64: Buffer.from(gif).toString("base64") };
  }
  return out;
}

/* Mail kept for showing in the portal (the test mailbox) names the inline logo and waves; show them from inside the page. */
export function showInPortal(html) {
  return String(html || "").split(`src="${inlineLogoSrc}"`).join(`src="${previewLogoSrc()}"`)
    .replace(WAVE_CID, (m, name) => waveDataUri(name) || m);
}

/* For a sender that takes the logo from the site's address: the waves come from there too (public.mjs › WAVE_PATH). */
export function wavesFromSite(html, origin) {
  return String(html || "").replace(WAVE_CID, (m, name) => waveUrl(origin, name) || m);
}
