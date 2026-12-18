/* YOUR PROFILE PHOTO, on Account (the owner, 17 October 2026: "I also want an option to upload a profile photo yourself
 * on the SPILL portal and have it sync with connect"). The picture you choose is cropped here, in this browser, into a
 * square JPEG small enough for Connect (site/shared/photos.mjs), shown for you to check, and sent only when you press
 * Save. SPILL shows it at once and the next sync gives it to your Connect profile (netlify/lib/domain/photos.mjs ›
 * uploadOwnPhoto, pushUploads). Offered only to someone whose access comes through Connect, where it goes.
 *
 * THE CROPPER is Badger Supports Connect's own (the owner, 15 November 2026: "build the image cropper the same that is
 * on Badger supports connect"): Connect's pickPhoto, in the intranet's repo/assets/js/app.js. The picture sits behind a
 * fixed square window; you drag it to reposition and the Zoom slider (1 to 3) closes in on the same point, and Use
 * Photo encodes just the square you can see. It is rebuilt here in SPILL's own shape — a native dialog, SPILL's copy
 * keys, and the encoder this file already had — and what comes out is unchanged: the square JPEG below, within
 * UPLOAD_MAX_CHARS, saved the same way as before. */

import { call } from "../lib/api.js";
import { h, t, notice, showError, openDialog } from "./ui.js";
import { avatar } from "./photos.js";
import { iconSvg } from "/shared/icons.mjs";
import { UPLOAD_MAX_CHARS, UPLOAD_SIDE } from "/shared/photos.mjs";

const fail = (code) => Object.assign(new Error(code), { code });

/* Connect says the limit before the browser struggles with the file, not after: a photo over 12 MB is refused up
 * front, with the way out in the message (errors.photo.too_large_file). */
const PHOTO_MAX_MB = 12;

/* The picture as an image the canvas can draw: an ImageBitmap where the browser makes one (it turns a phone photo the
 * right way up), an <img> otherwise. */
async function load(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file); } catch { /* the <img> below may still read it */ }
  }
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } catch { throw fail("photo.not_picture"); }
  finally { URL.revokeObjectURL(src); }
}

/* One square of the picture (its top-left corner and side, in the picture's own pixels), at most UPLOAD_SIDE pixels,
 * as a JPEG data URL Connect will take: a smaller size or a lower quality only when the first doesn't fit. A
 * see-through picture sits on white. */
function encodeSquare(img, sx, sy, side) {
  for (const size of [UPLOAD_SIDE, 200, 160, 128]) {
    const n = Math.min(size, side);
    const canvas = h("canvas", { width: String(n), height: String(n) });
    const g = canvas.getContext("2d");
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, n, n);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, sx, sy, side, side, 0, 0, n, n);
    for (const q of [0.86, 0.78, 0.7, 0.6]) {
      const url = canvas.toDataURL("image/jpeg", q);
      if (url.startsWith("data:image/jpeg;base64,") && url.length <= UPLOAD_MAX_CHARS) return url;
    }
  }
  throw fail("photo.too_big");
}

/* The cropper itself: the chosen picture behind a fixed square window, in a dialog. Drag to reposition, the slider
 * to zoom; Use Photo resolves with the encoded square, Cancel and Esc with nothing. The drag and the zoom work the
 * way Connect's do: the picture is held by a focal point (a fraction of the picture, starting at its middle), the
 * square on show is the largest that fits divided by the zoom, centred on that point and kept inside the picture. */
async function cropPhoto(file) {
  if (file && file.size > PHOTO_MAX_MB * 1024 * 1024) throw fail("photo.too_large_file");
  const img = await load(file);
  const w = img.naturalWidth || img.width, ht = img.naturalHeight || img.height;
  if (!w || !ht) throw fail("photo.not_picture");
  return new Promise((resolve, reject) => {
    const box = Math.min(460, Math.max(240, window.innerWidth - 90));
    const cv = h("canvas", { width: String(box), height: String(box) });
    const stage = h("div", { class: "crop-stage", style: { width: `${box}px`, height: `${box}px` } },
      cv, h("span", { class: "crop-frame", "aria-hidden": "true" }));
    const slider = h("input", { type: "range", id: "crop-z", class: "crop-zoom-input", min: "100", max: "300", value: "100" });
    const use = h("button", { type: "button", class: "btn btn-primary", autofocus: true }, t("portal.photo.use"));
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.photo.cancel"));
    const titleEl = h("h2", { id: "crop-title" }, t("portal.photo.crop"));
    const zoomEl = h("label", { class: "crop-zoom", for: "crop-z" }, t("portal.photo.zoom"));
    const d = h("dialog", { "aria-labelledby": "crop-title" },
      h("div", { class: "dialog-head" }, titleEl),
      h("div", { class: "dialog-body" },
        stage,
        zoomEl,
        slider,
        h("div", { class: "btn-row btn-row-end" }, cancel, use)));
    /* The content editor redraws open dialogs after a publish (edit-layer.js): the words
     * around the picture are read again. The picture, the zoom, and the focal point stay. */
    d.redraw = () => {
      titleEl.textContent = t("portal.photo.crop");
      zoomEl.textContent = t("portal.photo.zoom");
      use.textContent = t("portal.photo.use");
      cancel.textContent = t("portal.photo.cancel");
    };

    const g = cv.getContext("2d");
    let zoom = 1, ox = 0.5, oy = 0.5;   /* the focal point, as a fraction of the picture */
    const srcRect = () => {
      const side = Math.min(w, ht) / zoom;       /* the largest square that fits, divided by the zoom */
      return {
        sx: Math.max(0, Math.min(w - side, ox * w - side / 2)),
        sy: Math.max(0, Math.min(ht - side, oy * ht - side / 2)),
        side,
      };
    };
    const paint = () => {
      const r = srcRect();
      g.fillStyle = "#f2ebe1";
      g.fillRect(0, 0, box, box);
      g.drawImage(img, r.sx, r.sy, r.side, r.side, 0, 0, box, box);
    };
    paint();

    let drag = null;
    const down = (e) => { drag = { x: e.touches ? e.touches[0].clientX : e.clientX, y: e.touches ? e.touches[0].clientY : e.clientY }; };
    const move = (e) => {
      if (!drag) return;
      e.preventDefault();
      const cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY;
      const r = srcRect();
      ox -= ((cx - drag.x) / box) * (r.side / w);
      oy -= ((cy - drag.y) / box) * (r.side / ht);
      ox = Math.max(0, Math.min(1, ox)); oy = Math.max(0, Math.min(1, oy));
      drag = { x: cx, y: cy };
      paint();
    };
    const up = () => { drag = null; };
    cv.addEventListener("mousedown", down); cv.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("mousemove", move); cv.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("mouseup", up); cv.addEventListener("touchend", up);
    slider.addEventListener("input", () => { zoom = Number(slider.value) / 100; paint(); });

    let settled = false;
    const finish = (url, err) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (d.open) d.close();
      if (err) reject(err); else resolve(url);
    };
    use.addEventListener("click", () => {
      const r = srcRect();
      try { finish(encodeSquare(img, r.sx, r.sy, r.side)); } catch (e) { finish(null, e); }
    });
    cancel.addEventListener("click", () => finish(null));
    d.addEventListener("close", () => { finish(null); d.remove(); });
    document.body.appendChild(d);
    openDialog(d);
  });
}

/* The photo and its tools, as the two pieces the Account header places (app.js › renderAccount): the picture
 * itself, with Change Photo (Add Photo when there's none) as a pencil button over its corner — the same button
 * it always was, opening the same cropper — and the tools a choice brings: the cropped picture to check, then
 * Save or Cancel in the button row, and the waiting note while a saved photo waits for the next sync. Returns
 * [face, tools]; tools is null when no upload is offered. `onSaved` redraws the page once SPILL has it. */
export function photoBlock(me, { onSaved }) {
  const p = me.person;
  const name = p.preferredName || p.name;
  const pic = h("div", { class: "photo-own-pic" }, avatar({ id: p.id, name, photo: p.photo }, { size: "avatar-xl" }));
  if (!p.photoCanUpload) return [h("div", { class: "photo-own-face" }, pic), null];

  const input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/heic,image/heif,image/*", hidden: true });
  const chooseWord = t(p.photo ? "portal.photo.change" : "portal.photo.add");
  const choose = h("button", { type: "button", class: "photo-edit", "aria-label": chooseWord, title: chooseWord },
    h("span", { "aria-hidden": "true", html: iconSvg("pencil", { size: 18, strokeWidth: 2.2 }) }));
  const face = h("div", { class: "photo-own-face" }, pic, choose);
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("portal.photo.save"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.photo.cancel"));
  const status = h("div", { "aria-live": "polite" });
  const buttons = h("div", { class: "btn-row btn-row-end" });
  const note = p.photoUpload ? h("p", { class: "help" }, t("portal.photo.waiting")) : null;
  let chosen = null;

  const reset = () => {
    chosen = null;
    pic.replaceChildren(avatar({ id: p.id, name, photo: p.photo }, { size: "avatar-xl" }));
    buttons.replaceChildren();
    if (note) note.hidden = false;
    input.value = "";
  };
  choose.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    status.replaceChildren();
    try {
      const url = await cropPhoto(file);
      input.value = "";   // the same picture can be chosen again, cropped differently
      if (!url) { choose.focus(); return; }   // the cropper was closed without choosing: nothing has changed
      chosen = url;
      pic.replaceChildren(h("span", { class: "avatar avatar-xl has-photo", "aria-hidden": "true" }, h("img", { src: chosen, alt: "" })));
      buttons.replaceChildren(cancel, save);
      if (note) note.hidden = true;   // it speaks of the photo already saved, not the one being checked
      status.replaceChildren(h("p", { class: "help" }, t("portal.photo.check")));
      save.focus();
    } catch (e) { reset(); showError(e, status); choose.focus(); }
  });
  cancel.addEventListener("click", () => { reset(); status.replaceChildren(); choose.focus(); });
  save.addEventListener("click", async () => {
    if (!chosen) return;
    save.disabled = cancel.disabled = true;
    save.textContent = t("portal.saving");
    try {
      await call("me.photo.set", { dataUrl: chosen });
      status.replaceChildren(notice(t("portal.photo.saved")));
      await onSaved();
    } catch (e) { showError(e, status); }
    finally { save.disabled = cancel.disabled = false; save.textContent = t("portal.photo.save"); }
  });
  return [face, h("div", { class: "photo-own-tools" }, buttons, input, note, status)];
}
