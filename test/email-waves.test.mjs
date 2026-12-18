/* The emails' waves and formats (site/shared/email-waves.mjs, email-looks.mjs, render-email.mjs › lookCard): a GIF in the
 * theme's colours that laps for about four seconds and stops on the website's resting wave, or stays still; named by its
 * colours so the claim and the portal can draw it from the name; attached inline with the logo, carried in the page in
 * a preview, and left out for a sender that takes the logo from the site's address. Every email is drawn in one of
 * five formats, its audience's unless an editor picked another, with options edited once per format; text on every
 * band reads. Also: every email's button is centred. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { waveColours, waveName, parseWaveName, wavesIn, waveGif, base64, mix, WAVE_W, WAVE_H } from "../site/shared/email-waves.mjs";
import { renderEmail, waveLook, lookColours, bandColour, effectiveTemplate, validateTemplate } from "../site/shared/render-email.mjs";
import { LOOKS, LOOK_OPTIONS, LOOK_DEFAULTS, AUDIENCE_LOOK, lookOf, lookSettings, validateLooks } from "../site/shared/email-looks.mjs";
import { validateScopeData } from "../netlify/lib/content.mjs";
import { TEMPLATE_KEYS, TEMPLATES } from "../site/shared/email-templates.mjs";
import { SAMPLE_DATA, sampleVarsAt } from "../site/shared/sample-data.mjs";
import { resolveTokens, contrast as contrastRatio } from "../site/shared/theme.mjs";
import { inlineImages, showInPortal, wavesFromSite, inlineLogoSrc, previewLogoSrc } from "../netlify/lib/mail/logo.mjs";

/* ---- a small GIF reader, enough to check what the writer made ---- */
function lzwDecode(bytes, minCode) {
  const clear = 1 << minCode, eoi = clear + 1;
  let size, next, dict, prev, pos = 0;
  const reset = () => { dict = Array.from({ length: clear }, (_, i) => [i]); size = minCode + 1; next = eoi + 1; prev = null; };
  reset();
  const out = [];
  const read = () => { let v = 0; for (let i = 0; i < size; i++, pos++) v |= ((bytes[pos >> 3] >> (pos & 7)) & 1) << i; return v; };
  for (;;) {
    const code = read();
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    const entry = code < next && dict[code] ? dict[code] : code === next && prev ? [...prev, prev[0]] : null;
    assert.ok(entry, `a code the table doesn't hold: ${code}`);
    out.push(...entry);
    if (prev) { dict[next++] = [...prev, entry[0]]; if (next === 1 << size && size < 12) size++; }
    prev = entry;
  }
  return out;
}

function readGif(b) {
  assert.equal(String.fromCharCode(...b.slice(0, 6)), "GIF89a");
  const w = b[6] | (b[7] << 8), h = b[8] | (b[9] << 8);
  const packed = b[10];
  const colours = 2 << (packed & 7);
  const palette = Array.from({ length: colours }, (_, i) => [...b.slice(13 + i * 3, 16 + i * 3)]);
  let p = 13 + colours * 3;
  const canvas = new Uint8Array(w * h);
  const frames = [];
  let gce = null, loops = false;
  while (b[p] !== 0x3b) {
    if (b[p] === 0x21) {
      const label = b[p + 1];
      if (label === 0xf9) gce = { disposal: (b[p + 3] >> 2) & 7, transparent: b[p + 3] & 1, delay: b[p + 4] | (b[p + 5] << 8), index: b[p + 6] };
      if (label === 0xff) loops = true;
      p += 2;
      while (b[p]) p += b[p] + 1;
      p++;
      continue;
    }
    assert.equal(b[p], 0x2c, `an image at ${p}`);
    const [left, top, fw, fh] = [0, 2, 4, 6].map((o) => b[p + 1 + o] | (b[p + 2 + o] << 8));
    p += 10;
    const minCode = b[p++];
    const data = [];
    while (b[p]) { data.push(...b.slice(p + 1, p + 1 + b[p])); p += b[p] + 1; }
    p++;
    const px = lzwDecode(data, minCode);
    assert.equal(px.length, fw * fh, "one index for every pixel of the frame");
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const v = px[y * fw + x];
      if (gce && gce.transparent && v === gce.index) continue;
      canvas[(top + y) * w + left + x] = v;
    }
    frames.push({ gce, canvas: canvas.slice() });
    gce = null;
  }
  return { w, h, palette, frames, loops };
}

const colours = waveColours(mix("#7aaac6", "#fffaf3", 0.5), "#ffffff");
const hex = (c) => c.map((v) => v.toString(16).padStart(2, "0")).join("");

test("a wave's name carries its colours, and only a well-formed name draws anything", () => {
  const n = waveName("t", colours);
  assert.match(n, /^spill-wave-t-[0-9a-f]{18}$/);
  assert.ok(n.length <= 40, "Apps Script attaches content ids of up to 40 characters");
  assert.deepEqual(parseWaveName(n), { kind: "t", ...colours });
  for (const bad of ["spill-wave-x-000000000000000000", "spill-wave-t-00000000000000000", "spill-logo", "spill-wave-t-GGGGGG000000000000"]) {
    assert.equal(parseWaveName(bad), null, bad);
    assert.equal(waveGif(bad), null, bad);
  }
  assert.deepEqual(wavesIn(`<img src="cid:${n}"><img src="cid:${n}"><img src="cid:spill-logo">`), [n]);
});

test("the top wave laps for about four seconds, plays once and stops on the website's resting wave", () => {
  const g = readGif(waveGif(waveName("t", colours)));
  assert.deepEqual([g.w, g.h], [WAVE_W, WAVE_H]);
  assert.deepEqual(g.palette.slice(0, 3).map(hex), [colours.band, colours.back, colours.under]);
  assert.equal(g.loops, false, "no loop setting: browsers and mail readers play it once");
  assert.equal(g.frames.length, 64);
  const seconds = g.frames.reduce((s, f) => s + f.gce.delay, 0) / 100;
  assert.ok(seconds > 3 && seconds < 5, `${seconds}s: moving content stops within five seconds (WCAG 2.2.2)`);
  const first = g.frames[0].canvas, last = g.frames.at(-1).canvas;
  assert.notDeepEqual(first, last, "it moves");
  // At rest the front wave never dips below 8.5 of 34 and the back never reaches past 29.5: band above, card below.
  const row = (c, y) => c.slice(y * WAVE_W, (y + 1) * WAVE_W);
  assert.ok(row(last, 0).every((v) => v === 0) && row(last, 16).every((v) => v === 0), "the band across the top");
  assert.ok(row(last, 60).every((v) => v === 2) && row(last, WAVE_H - 1).every((v) => v === 2), "the card across the bottom");
  assert.ok(row(last, 40).some((v) => v === 1), "the back wave shows between them");
  // The resting shape is the website's: the band reaches lowest three eighths and seven eighths across (23.5 of 34)
  // and least far one and five eighths across (8.5 of 34).
  const depth = (x) => { let y = 0; while (y < WAVE_H && last[y * WAVE_W + x] === 0) y++; return y; };
  for (const [deep, shallow] of [[3, 1], [7, 5]]) {
    const d = depth((deep * WAVE_W) / 8), s = depth((shallow * WAVE_W) / 8);
    assert.ok(Math.abs(d - 47) <= 1 && Math.abs(s - 17) <= 1, `${d} and ${s}`);
  }
});

test("the footer's wave is one still frame, turned over: the card above, the band below", () => {
  const g = readGif(waveGif(waveName("b", colours)));
  assert.equal(g.frames.length, 1);
  const c = g.frames[0].canvas;
  assert.ok(c.slice(0, WAVE_W).every((v) => v === 2));
  assert.ok(c.slice((WAVE_H - 1) * WAVE_W).every((v) => v === 0));
});

test("a still top wave is one frame the right way up: the band above, the card below", () => {
  const g = readGif(waveGif(waveName("s", colours)));
  assert.equal(g.frames.length, 1);
  const c = g.frames[0].canvas;
  assert.ok(c.slice(0, WAVE_W).every((v) => v === 0));
  assert.ok(c.slice((WAVE_H - 1) * WAVE_W).every((v) => v === 2));
});

test("base64 matches Node's", () => {
  for (const n of [0, 1, 2, 3, 4, 5, 255, 1000]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.equal(base64(bytes), Buffer.from(bytes).toString("base64"), String(n));
  }
});

const render = (key, logoSrc, emailData = {}, themeData = {}) => renderEmail({ templateKey: key, emailData, themeData, vars: { ...sampleVarsAt("https://badgerspill.org"), reference: "OM-TEST" },
  data: SAMPLE_DATA, origin: "https://badgerspill.org", logoSrc });
const kinds = (html) => wavesIn(html).map((n) => parseWaveName(n).kind);

test("the final response is drawn with the waves: the heading on the band, the responses on tinted cards, the footer on a band", () => {
  assert.equal(TEMPLATES.final_response.look, "waves");
  const html = render("final_response", inlineLogoSrc).html;
  const names = wavesIn(html);
  assert.deepEqual(names.map((n) => parseWaveName(n).kind), ["t", "b"]);
  const look = waveLook({ primary: "#7aaac6", accent: "#e6a0ca", panel: "#fffaf3", card: "#ffffff", ink: "#2a374b", btnText: "#2a374b" });
  assert.equal(`#${parseWaveName(names[0]).band}`, look.top);
  assert.match(html, /<h1[^>]*>Your Student Supporters have written back<\/h1>/);
  assert.ok(html.indexOf("Your Student Supporters have written back") < html.indexOf(names[0]), "the first heading sits on the band, above the wave");
  assert.equal((html.match(/border-radius:999px;padding:5px 14px/g) || []).length, SAMPLE_DATA.responses.length, "each response's label on a tab");
  assert.match(html, /<h2[^>]*>Written by students, for students<\/h2>/, "later headings are smaller");
  assert.ok(html.indexOf(names[1]) < html.indexOf("Email ID: OM-TEST"), "the footer is under its wave");
  assert.match(html, /aria-hidden="true"[^>]*>&#9829;&#9829;&#9829;<\/p>/, "little hearts under the headline, hidden from screen readers");
  assert.ok(!/Georgia|serif;/.test(html.replace(/sans-serif/g, "")), "one typeface, the emails' own");
  // Tight under the logo: no gap between the logo, the headline and the wave (the owner, 16 October 2026).
  const band = html.slice(html.indexOf("<img src=\"cid:spill-logo\""), html.indexOf(names[0]));
  assert.ok(!/margin:(1[6-9]|[2-9]\d)px 0 0 0/.test(band), "no large gap above the headline");
});

test("every email has the waves, in its audience's format unless an editor picks another", () => {
  for (const key of TEMPLATE_KEYS) {
    const tpl = TEMPLATES[key];
    const html = render(key, inlineLogoSrc).html;
    const L = lookSettings(lookOf(tpl));
    assert.equal(lookOf(tpl), tpl.look || AUDIENCE_LOOK[tpl.audience], key);
    assert.deepEqual(kinds(html), [L.motion === "still" ? "s" : "t", ...(L.foot === "none" ? [] : ["b"])], key);
  }
  assert.equal(lookOf(TEMPLATES.leadership_alert), "notice", "internal notifications get the Notice format");
  assert.equal(lookOf(TEMPLATES.assignment_offer), "team", "Student Supporters get the Team format");
  assert.equal(lookOf(TEMPLATES.intake_confirmation), "waves", "SPILLers get the Heartfelt format");
  // An editor's pick: the intake confirmation as a letter, its heading in the body and the waves still.
  const edited = { templates: { intake_confirmation: { ...effectiveTemplate("intake_confirmation", {}), look: "letter" } } };
  assert.equal(effectiveTemplate("intake_confirmation", edited).look, "letter");
  const letter = render("intake_confirmation", inlineLogoSrc, edited).html;
  assert.deepEqual(kinds(letter), ["s", "b"]);
  const heading = TEMPLATES.intake_confirmation.blocks.find((b) => b.type === "heading").text;
  assert.ok(letter.indexOf(`>${heading}</h1>`) > letter.indexOf(wavesIn(letter)[0]), "the Letter puts the first heading in the body");
  // A pick that isn't a format is no refusal (the owner, 24 November 2026): the email is
  // drawn in its base format, and publishing drops the setting with a warning
  // (publish-warnings.test.mjs). An edit without a pick keeps the template's own format.
  assert.deepEqual(validateTemplate("final_response", { ...effectiveTemplate("final_response", {}), look: "neon" }), []);
  assert.equal(effectiveTemplate("final_response", { templates: { final_response: { ...effectiveTemplate("final_response", {}), look: "neon" } } }).look, "waves");
  assert.equal(effectiveTemplate("final_response", { templates: { final_response: { subject: "x" } } }).look, "waves");
});

test("a format's options are edited once and change every email drawn in it", () => {
  const looks = { waves: { flourish: "none", foot: "none", motion: "still", kicker: "For You" }, notice: { band: "accent" } };
  const html = render("final_response", inlineLogoSrc, { looks }).html;
  assert.ok(!/&#9829;/.test(html), "no hearts");
  assert.deepEqual(kinds(html), ["s"], "still waves, and no footer band");
  assert.match(html, /border-top:1px solid[^>]*>[^<]*Email ID|border-top:1px solid/, "the footer under a hairline");
  assert.match(html, />For You<\/p>/, "the label over the headline");
  assert.deepEqual(kinds(render("intake_confirmation", inlineLogoSrc, { looks }).html), ["s"], "the other SPILLer email too");
  assert.deepEqual(kinds(render("assignment_offer", inlineLogoSrc, { looks }).html), ["t", "b"], "not the Team format");
  // Outlined cards: the responses inside a line of their tab's colour instead of on its tint.
  const outlined = render("final_response", inlineLogoSrc, { looks: { waves: { cards: "outlined" } } }).html;
  assert.ok((outlined.match(/;border:2px solid #/g) || []).length >= SAMPLE_DATA.responses.length);
  // The SPILL in an outlined card: a line of the format's colour, its heading in that colour, readable.
  const offer = render("assignment_offer", inlineLogoSrc).html;
  const m = offer.match(/<p style="margin:0 0 10px 0;[^"]*color:(#[0-9a-f]{6})">The SPILL<\/p>/);
  assert.ok(m, "the SPILL's heading");
  assert.notEqual(m[1], resolveTokens({}, "email")["color.ink"], "in colour");
  const fill = offer.slice(0, offer.indexOf(">The SPILL<")).match(/bgcolor="(#[0-9a-f]{6})"[^>]*border:2px solid #[0-9a-f]{6}">(?![\s\S]*bgcolor=)/);
  assert.ok(fill, "the card's own colour");
  assert.ok(contrastRatio(m[1], fill[1]) >= 4.5, `${m[1]} on ${fill[1]}`);
  // Unknown or ill-formed options are ignored when drawing. A bad value on a real option
  // is refused when publishing; an entry for a format or an option that doesn't exist is
  // a stray — publishing drops it with a warning instead (the owner, 24 November 2026).
  assert.equal(lookSettings("waves", { waves: { band: "neon", kicker: "<b>" } }).band, LOOK_DEFAULTS.waves.band);
  assert.equal(lookSettings("waves", { waves: { kicker: "<b>" } }).kicker, "");
  for (const bad of [{ waves: { band: "neon" } }, { waves: { kicker: "x".repeat(41) } }, { waves: { kicker: "{{name}}" } }, { waves: [] }, []]) {
    assert.ok(validateLooks(bad).length, JSON.stringify(bad));
    assert.ok(validateScopeData("email", { looks: bad }).length, `publishing refuses ${JSON.stringify(bad)}`);
  }
  for (const stray of [{ neon: {} }, { waves: { shade: "x" } }]) {
    assert.deepEqual(validateLooks(stray), [], JSON.stringify(stray));
    const ps = validateScopeData("email", { looks: stray });
    assert.ok(ps.length && ps.every((p) => p.warning), `publishing warns, never refuses: ${JSON.stringify(stray)}`);
  }
  assert.deepEqual(validateLooks(looks), []);
  assert.deepEqual(validateScopeData("email", { looks }), []);
  for (const id of LOOKS) for (const [k, choices] of Object.entries(LOOK_OPTIONS)) assert.ok(choices.includes(LOOK_DEFAULTS[id][k]), `${id}.${k}`);
});

test("a highlighted note sits inside a dotted line", () => {
  const key = TEMPLATE_KEYS.find((k) => TEMPLATES[k].blocks.some((b) => b.type === "callout"));
  assert.ok(key, "some email has a highlighted note");
  assert.match(render(key, inlineLogoSrc).html, /border:2px dotted #/);
});

test("the text on every band stays readable, whatever the band's colour and the theme", () => {
  const themes = [{}, { tokens: { "color.primary": "#1f3a93", "color.accent": "#8b1e5a", "color.success": "#14532d" } }];
  for (const theme of themes) {
    const t = resolveTokens(theme, "email");
    const s = { primary: t["color.primary"], accent: t["color.accent"], success: t["color.success"], panel: t["color.panel"], card: t["color.surface"], ink: t["color.ink"], muted: t["color.muted"], btnText: t["color.buttonText"] };
    for (const band of LOOK_OPTIONS.band) {
      const c = bandColour(s, band);
      assert.ok(contrastRatio(s.ink, c) >= 4.5 && contrastRatio(s.muted, c) >= 4.5, `${band} on ${JSON.stringify(theme)}: ${c}`);
    }
    for (const id of LOOKS) assert.ok(lookColours(s, lookSettings(id)).top, id);
  }
});

test("the waves' text stays readable on the default theme", () => {
  const t = resolveTokens({}, "email");
  const s = { primary: t["color.primary"], accent: t["color.accent"], panel: t["color.panel"], card: t["color.surface"], ink: t["color.ink"], muted: t["color.muted"], btnText: t["color.buttonText"] };
  const look = waveLook(s);
  assert.ok(contrastRatio(t["color.ink"], look.top) >= 4.5, "the heading on the top band");
  assert.ok(contrastRatio(t["color.muted"], look.foot) >= 4.5, "the footer on its band");
  for (const tab of look.tabs) {
    assert.ok(contrastRatio(tab.fg, tab.bg) >= 4.5, `a label on its tab ${tab.bg}`);
    assert.ok(contrastRatio(t["color.ink"], tab.tint) >= 4.5, `a response on its tint ${tab.tint}`);
  }
});

test("the waves go inline with the logo, inside the page in the portal, and from the site's address for any other sender", () => {
  const cid = render("final_response", inlineLogoSrc).html;
  const names = wavesIn(cid);
  const imgs = inlineImages([cid, render("intake_confirmation", inlineLogoSrc).html]);
  assert.deepEqual(Object.keys(imgs), ["spill-logo", ...names]);
  for (const n of names) {
    assert.equal(imgs[n].contentType, "image/gif");
    assert.ok(Buffer.from(imgs[n].base64, "base64").equals(Buffer.from(waveGif(n))));
  }
  const notice = render("leadership_alert", inlineLogoSrc).html;
  assert.deepEqual(Object.keys(inlineImages([notice])), ["spill-logo", ...wavesIn(notice)], "every email carries its own waves");
  assert.equal(wavesIn(notice).length, 1);
  const shown = showInPortal(cid);
  assert.ok(!/cid:/.test(shown), "the test mailbox shows them from inside the page");
  assert.equal((shown.match(/src="data:image\/gif;base64,/g) || []).length, 2);
  const preview = render("final_response", previewLogoSrc()).html;
  assert.equal((preview.match(/src="data:image\/gif;base64,/g) || []).length, 2, "a portal preview carries them");
  // The owner, 16 October 2026: "what happened to all of the waves in the emails?" A transport that doesn't attach
  // pictures takes the logo from the site's address, and now the waves too.
  const site = render("final_response", undefined).html;
  const fromSite = [...site.matchAll(/<img src="(https:\/\/badgerspill\.org\/api\/public\/wave\/(spill-wave-[a-z0-9-]+)\.gif)"/g)];
  assert.equal(fromSite.length, 2, "both waves, from the site");
  assert.deepEqual(fromSite.map((m) => m[2]), names, "the same pictures as the inline ones");
  const copy = wavesFromSite(cid, "https://badgerspill.org");
  assert.ok(!/cid:spill-wave/.test(copy), "a test copy for such a sender takes them from the site too");
  assert.equal((copy.match(/\/api\/public\/wave\/spill-wave-/g) || []).length, 2);
});

test("the site draws a wave from its name, and nothing else", async () => {
  const { freshDatabase, closeAdmin, loadApp, get } = await import("./helpers.mjs");
  const db = await freshDatabase();
  try {
    await loadApp();
    const name = wavesIn(render("final_response", inlineLogoSrc).html)[0];
    const res = await get(`/api/public/wave/${name}.gif`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/gif");
    assert.match(res.headers.get("cache-control") || "", /immutable/);
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(waveGif(name))));
    for (const bad of ["spill-wave-x-000000000000000000.gif", "../../etc/passwd", "spill-logo.gif"]) assert.equal((await get(`/api/public/wave/${bad}`)).status, 404, bad);
    // Security audit run 1: only the address an email names answers, and made-up names don't buy a render each.
    for (const alias of [`x/${name}.gif`, name, `${name}.gif/x`]) assert.equal((await get(`/api/public/wave/${alias}`)).status, 404, alias);
    const { handle } = await import("../netlify/lib/router.mjs");
    const from = (path, ip) => handle(new Request(`http://localhost:8888${path}`, { headers: { "x-nf-client-connection-ip": ip } }));
    const madeUp = (i) => `spill-wave-b-${i.toString(16).padStart(6, "0")}0000000000ff`;
    for (let i = 1; i <= 30; i++) assert.equal((await from(`/api/public/wave/${madeUp(i)}.gif`, "2001:db8:5:6::1")).status, 200, `render ${i}`);
    const over = await from(`/api/public/wave/${madeUp(31)}.gif`, "2001:db8:5:6::2");
    assert.equal(over.status, 429, "the thirty-first new picture from one network in ten minutes");
    assert.equal((await from(`/api/public/wave/${name}.gif`, "2001:db8:5:6::3")).status, 200, "a picture already drawn costs nothing");
    assert.equal((await from(`/api/public/wave/${madeUp(31)}.gif`, "198.51.100.30")).status, 200, "another network has its own allowance");
  } finally { await db.close(); await closeAdmin(); }
});

test("every email's button is centred", () => {
  for (const key of TEMPLATE_KEYS) {
    const html = render(key, inlineLogoSrc).html;
    for (const m of html.matchAll(/<table role="presentation"([^>]*)><tr><td align="center" bgcolor="[^"]*" style="border-radius:[^"]*;background:[^"]*;border:[^"]*"><a /g)) {
      assert.match(m[1], /align="center"[^>]*margin:8px auto 22px auto/, key);
    }
    if (TEMPLATES[key].blocks.some((b) => b.type === "button")) assert.match(html, /align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 22px auto"/, key);
  }
});

test("every email starts with a headline, and its logo is big enough to read on the band", () => {
  // The owner, 16 October 2026: "all of the emails by default should have some sort of headline. Even if it's as simple
  // as Reminder or Notice", and "Some of the emails look weird with such a small logo".
  for (const key of TEMPLATE_KEYS) {
    assert.equal((TEMPLATES[key].blocks[0] || {}).type, "heading", `${key} starts with a headline`);
    const { html } = render(key);
    assert.match(html, /<h1 style=/, `${key} draws its headline`);
    const w = Number((html.match(/<img src="[^"]+" width="(\d+)"/) || [])[1]);
    assert.ok(w >= 150, `${key}: the logo is ${w}px`);
  }
  assert.equal(lookSettings("waves").logo, "large");
});
