/* The waves in an email: the website's soft double wave (site/assets/js/lib/waves.js), drawn as a GIF in the theme's
 * colours. The owner, 16 October 2026: "I want a more stylied final response email to the SPILLer something with the
 * waves or animations and what not, the current HTML email is too boring."
 *
 * A GIF because it is the one moving picture that Gmail, Outlook and Apple Mail all show: they drop CSS animation and
 * SVG. The wave under the top band laps for about four seconds and settles on the website's resting shape; the GIF
 * has no loop setting, so it plays once and stops (no moving content longer than five seconds: WCAG 2.2.2). A reader
 * that shows only a GIF's first frame (older Outlook) shows a still wave. The wave above the footer is still.
 *
 * Its colours are in its name, so whoever needs the picture can draw it from the name alone: the claim that hands
 * mail to the transport (netlify/lib/mail/queue.mjs) attaches each one an email names (cid:spill-wave-…), the
 * portal shows one from inside the page (data:), and a sender that doesn't attach pictures has its email load them
 * from the site's address, as it does the logo (WAVE_PATH, netlify/actions/public.mjs; the owner, 16 October 2026:
 * "what happened to all of the waves in the emails?"). Pure JavaScript: the server and the browser both load this file. */

export const WAVE_W = 1200;   // twice the email's width, for sharp edges on high-density screens
export const WAVE_H = 68;
export const WAVE_CID = /cid:(spill-wave-([tbs])-([0-9a-f]{6})([0-9a-f]{6})([0-9a-f]{6}))/g;

const hex = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || "").trim()) || /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(c || "").trim());
  if (!m) return null;
  const h6 = m.length === 2 ? m[1] : m.slice(1, 4).map((x) => x + x).join("");
  return h6.toLowerCase();
};
const rgb = (h6) => [0, 2, 4].map((i) => parseInt(h6.slice(i, i + 2), 16));
const toHex = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/* color-mix(in srgb, a p, b): a at share p over b, as the website's CSS mixes its pastels. */
export function mix(a, b, p) {
  const A = rgb(hex(a) || "000000"), B = rgb(hex(b) || "ffffff");
  return "#" + toHex(A.map((v, i) => v * p + B[i] * (1 - p)));
}

/* The three colours of one wave: the band, the back wave (the band softened toward what lies below, as base.css ›
 * .wave-back) and what lies below it. */
export function waveColours(band, under) {
  return { band: hex(band), back: hex(mix(band, under, 0.45)), under: hex(under) };
}

/* The name a wave goes by in an email: t, the top one, which laps; s, a top one that stays still (a format whose waves
 * don't move, email-looks.mjs › motion); b, the one above the footer, still and turned over. */
export function waveName(kind, { band, back, under }) {
  return `spill-wave-${kind}-${band}${back}${under}`;
}

export function parseWaveName(name) {
  WAVE_CID.lastIndex = 0;
  const m = WAVE_CID.exec(`cid:${name}`);
  WAVE_CID.lastIndex = 0;
  return m && m[1] === name ? { kind: m[2], band: m[3], back: m[4], under: m[5] } : null;
}

/* Every wave an email's HTML names, by name. */
export function wavesIn(html) {
  const out = new Set();
  for (const m of String(html || "").matchAll(WAVE_CID)) out.add(m[1]);
  return [...out];
}

/* ---------- drawing ---------- */

/* The website's two curves (lib/waves.js), in its 400 × 34 box: the back wave about 22 with crests of 7.5 either
 * side, the front about 16 the other way round, each repeating every 200. `shift` slides them apart; `swell` raises
 * the crests. At shift 0 and swell 1 it is the website's resting wave. */
function curves(x, shift, swell) {
  const a = 7.5 * swell;
  const back = 22 - a * Math.sin((2 * Math.PI * (400 - x + shift)) / 200);
  const front = 16 + a * Math.sin((2 * Math.PI * (400 - x - shift)) / 200);
  return [front, back];
}

/* The palette: the three colours and seven steps between each pair, for smooth edges. */
const STEPS = 8;
function palette({ band, back, under }) {
  const c = [band, back, under].map(rgb);
  const out = [c[0], c[1], c[2]];
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) for (let s = 1; s < STEPS; s++) out.push(c[i].map((v, k) => v + (c[j][k] - v) * (s / STEPS)));
  while (out.length < 32) out.push([0, 0, 0]);
  return out;
}
const blend = (i, j, share) => {   // share of j, 0..1, as a palette index
  const s = Math.round(share * STEPS);
  if (s <= 0) return i;
  if (s >= STEPS) return j;
  const base = i === 0 && j === 1 ? 3 : i === 1 && j === 2 ? 3 + (STEPS - 1) : 3 + 2 * (STEPS - 1);
  return base + s - 1;
};

/* One frame, as palette indices, row by row. */
function frame(shift, swell, flip) {
  const px = new Uint8Array(WAVE_W * WAVE_H);
  const k = WAVE_H / 34;
  for (let x = 0; x < WAVE_W; x++) {
    const [f, b] = curves(((x + 0.5) / WAVE_W) * 400, shift, swell).map((y) => y * k);
    for (let y = 0; y < WAVE_H; y++) {
      const front = Math.max(0, Math.min(1, f - y));            // share of this pixel above the front curve
      const behind = Math.max(0, Math.min(1, b - y) - front);   // share between the curves (the back wave)
      const under = 1 - front - behind;
      let idx;
      if (under <= 0.0001 && behind <= 0.0001) idx = 0;
      else if (front <= 0.0001 && under <= 0.0001) idx = 1;
      else if (front <= 0.0001 && behind <= 0.0001) idx = 2;
      else if (under <= 0.0001) idx = blend(0, 1, behind / (front + behind));
      else if (front <= 0.0001) idx = blend(1, 2, under / (behind + under));
      else if (behind <= 0.0001) idx = blend(0, 2, under / (front + under));
      else idx = behind >= front ? blend(1, 2, under / (behind + under)) : blend(0, 2, under / (front + under));
      px[(flip ? WAVE_H - 1 - y : y) * WAVE_W + x] = idx;
    }
  }
  return px;
}

/* ---------- GIF ---------- */

/* LZW as GIF wants it, written into 255-byte sub-blocks. */
function lzw(indices, minCode, out) {
  out.push(minCode);
  const clearCode = 1 << minCode, eoi = clearCode + 1;
  let next = eoi + 1, size = minCode + 1, cur = 0, bits = 0;
  let block = [];
  const flush = (all) => {
    while (bits >= 8) { block.push(cur & 255); cur >>>= 8; bits -= 8; if (block.length === 255) { out.push(255, ...block); block = []; } }
    if (all) {
      if (bits > 0) { block.push(cur & 255); cur = 0; bits = 0; }
      if (block.length) out.push(block.length, ...block);
      out.push(0);
    }
  };
  const emit = (code) => { cur |= code << bits; bits += size; flush(false); };
  let table = new Map();
  emit(clearCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next === 4096) { emit(clearCode); next = eoi + 1; size = minCode + 1; table = new Map(); }
    else { if (next >= 1 << size) size++; table.set(key, next++); }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  flush(true);
}

const u16 = (n) => [n & 255, (n >> 8) & 255];
const TRANSPARENT = 31;

function gif(frames, pal, delay) {
  const out = [...[0x47, 0x49, 0x46, 0x38, 0x39, 0x61], ...u16(WAVE_W), ...u16(WAVE_H), 0xf4, 0, 0];   // GIF89a, a 32-colour table
  for (const c of pal) out.push(...c.map((v) => Math.round(v)));
  let prev = null;
  frames.forEach((px, n) => {
    // After the first frame, only the rows that changed, and in them only the pixels that changed (the rest see through).
    let top = 0, bottom = WAVE_H - 1;
    let data = px;
    if (prev) {
      while (top < WAVE_H && px.subarray(top * WAVE_W, (top + 1) * WAVE_W).every((v, i) => v === prev[top * WAVE_W + i])) top++;
      if (top === WAVE_H) top = bottom = 0;
      while (bottom > top && px.subarray(bottom * WAVE_W, (bottom + 1) * WAVE_W).every((v, i) => v === prev[bottom * WAVE_W + i])) bottom--;
      data = new Uint8Array((bottom - top + 1) * WAVE_W);
      for (let i = 0; i < data.length; i++) { const v = px[top * WAVE_W + i]; data[i] = v === prev[top * WAVE_W + i] ? TRANSPARENT : v; }
    }
    const last = n === frames.length - 1;
    out.push(0x21, 0xf9, 4, (1 << 2) | (prev ? 1 : 0), ...u16(last ? 0 : delay), TRANSPARENT, 0);
    out.push(0x2c, ...u16(0), ...u16(top), ...u16(WAVE_W), ...u16(bottom - top + 1), 0);
    lzw(data, 5, out);
    prev = px;
  });
  out.push(0x3b);
  return Uint8Array.from(out);
}

/* The picture a wave's name stands for, as GIF bytes (kept: the same colours draw the same picture). The 32 asked for
 * most recently are kept, so a stream of new names never pushes out the few an email really names. */
const drawn = new Map();
export function waveGif(name) {
  if (drawn.has(name)) { const kept = drawn.get(name); drawn.delete(name); drawn.set(name, kept); return kept; }
  const w = parseWaveName(name);
  if (!w) return null;
  const pal = palette(w);
  let frames;
  if (w.kind === "b") frames = [frame(0, 1, true)];
  else if (w.kind === "s") frames = [frame(0, 1, false)];
  else {
    // About four seconds: sliding apart and swelling a little at first, easing to the resting wave.
    const count = 64, delay = 6;
    frames = Array.from({ length: count }, (_, i) => {
      const left = 1 - (1 - Math.pow(1 - i / (count - 1), 3));   // 1 → 0, slowing as it settles
      return frame(150 * left, 1 + 0.3 * left, false);
    });
    frames.delay = delay;
  }
  const bytes = gif(frames, pal, frames.delay || 0);
  if (drawn.size >= 32) drawn.delete(drawn.keys().next().value);
  drawn.set(name, bytes);
  return bytes;
}
/* Whether a wave is already drawn here, so asking for it again costs nothing. */
export const waveKept = (name) => drawn.has(name);

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "=");
  }
  return s;
}

export const waveDataUri = (name) => { const b = waveGif(name); return b ? `data:image/gif;base64,${base64(b)}` : ""; };
/* The picture at the site's address: drawn from its name, the same bytes forever. */
export const WAVE_PATH = "/api/public/wave";
export const waveUrl = (origin, name) => (parseWaveName(name) ? `${String(origin || "").replace(/\/+$/, "")}${WAVE_PATH}/${name}.gif` : "");
