/* Pasted image links (S1 amendment, 5 November 2026; the owner's confirmed media decisions).
 *
 * An editor may give an image by link instead of choosing or uploading a file. Only two hosts are
 * accepted — Google Drive and the operator’s own sites — the same allowlist Connect keeps; any other
 * host is refused, at entry here, again by the registry when the value is saved
 * (site/shared/registry.mjs), and again by the page's Content-Security-Policy when it renders.
 * A Drive link is normalised to the form that serves the picture itself
 * (lh3.googleusercontent.com/d/<id>), the normalisation Connect uses, so what is stored is the
 * direct image address, never a sharing page. Replacing by link changes only the selected slot;
 * Replace Everywhere is a separate, explicit action in the editor, not something a paste does. */

const DRIVE_ID = /(?:\/file\/d\/|[?&]id=|googleusercontent\.com\/d\/)([-\w]{20,})/;
const LINKED_LH3 = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}(=w\d+)?$/;
/* The operator’s own domain, from the campus config: at UW–Madison that is badgersupports.org
 * (multi-campus Phase 1, W6). */
import { CAMPUS } from "./campus.generated.mjs";
const ORG_HOST = new RegExp("(^|\\.)" + CAMPUS.mail.defaultSenderAddress.split("@")[1].replace(/\./g, "\\.") + "$");

/* A pasted link, judged: { ok: true, src } with the address to store, or { ok: false, why } with
 * why one of "empty" | "not-a-link" | "host" | "drive" for the editor's message. */
export function normalizeImageLink(raw) {
  const text = String(raw || "").trim();
  if (!text) return { ok: false, why: "empty" };
  let url;
  try { url = new URL(text); } catch { return { ok: false, why: "not-a-link" }; }
  if (url.protocol !== "https:") return { ok: false, why: "not-a-link" };
  if (url.hostname === "drive.google.com" || url.hostname === "lh3.googleusercontent.com") {
    const m = DRIVE_ID.exec(text);
    if (!m) return { ok: false, why: "drive" };
    return { ok: true, src: `https://lh3.googleusercontent.com/d/${m[1]}=w1200` };
  }
  if (ORG_HOST.test(url.hostname)) return { ok: true, src: url.toString() };
  return { ok: false, why: "host" };
}

/* A stored image address that came from a link: the normalised Drive form, or an https address on a
 * Badger Supports host. The registry accepts exactly these beyond the site's own images. */
export function isLinkedImage(src) {
  if (typeof src !== "string") return false;
  if (LINKED_LH3.test(src)) return true;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && ORG_HOST.test(url.hostname);
  } catch { return false; }
}
