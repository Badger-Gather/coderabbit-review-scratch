/* Public GET routes. Nothing here is personal: published site content and theme, the approved
 * resource projection, uploaded brand assets. Responses are CDN-cacheable and tagged so a publish
 * can purge them. One is not about content: the open-count picture in every email (lib/mail/opens.mjs), never cached. */

import { viaPool } from "../lib/db.mjs";
import { config, missingFor } from "../lib/config.mjs";
import { publishedBundle } from "../lib/content.mjs";
import { exploreState } from "../../site/shared/explore.mjs";
import { search } from "../lib/domain/resources.mjs";
import { getSetting, getSettings, expectedResponseHours, safetyExitUrl } from "../lib/settings.mjs";
import { json, text, clientIp } from "../lib/http.mjs";
import { instanceOpen } from "../lib/setup.mjs";
import { hit, networkKey } from "../lib/ratelimit.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { upcomingTraining } from "../lib/domain/training.mjs";
import { applicationState, openSessions } from "../lib/domain/applicants.mjs";
import { formsContent } from "../lib/domain/forms.mjs";
import { effectiveForm } from "../../site/shared/forms.mjs";
import { publicAlumni } from "../lib/domain/alumni.mjs";
import { announcementsFor } from "../lib/announcements.mjs";
import { recordOpen, PIXEL, OPEN_PATH } from "../lib/mail/opens.mjs";
import { WAVE_PATH, waveGif, waveKept, parseWaveName } from "../../site/shared/email-waves.mjs";
import { state as recruitmentState } from "../lib/domain/recruitment.mjs";
import { signinQuotes } from "../lib/providers/identity.mjs";
import { backupReady } from "../lib/providers/standalone-identity.mjs";

/* durable: one shared copy across edge nodes, not one origin run per node per minute.
 * netlify-vary: without it the whole query string is the cache key, so a made-up
 * ?x=1..n walks past the edge to the database every turn (burn hunt round 3,
 * 11 December 2026). These routes read no query parameter; the one named
 * parameter is never sent, so junk parameters share the one copy. */
const CACHE = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=60, stale-while-revalidate=300", "netlify-vary": "query=spill_cache", "cache-tag": "spill-public" };

/* The resource catalog's own cache (speed audit finding 8, 26 November 2026): the two pages that
 * read it page through the whole list, so a repeat visit inside a minute is answered by the
 * browser's own copy and the CDN's — no function run, no bytes re-sent — and a copy may be
 * served while it is fetched again for five minutes past that. Freshness is bounded twice over:
 * the tag is the public tag, so a publish (or Refresh Now) purges these copies with the rest,
 * and a catalog sync that changes the list purges them too (lib/domain/resources.mjs ›
 * syncCatalog, on the catalog version changing); anything else is at most the window above. */
const CATALOG_CACHE = { "cache-control": "public, max-age=60, stale-while-revalidate=300", "netlify-cdn-cache-control": "public, durable, s-maxage=60, stale-while-revalidate=300", "netlify-vary": "query=q|category|page|pageSize", "cache-tag": "spill-public" };

async function intakeState(db, testing) {
  const c = config();
  // The six intake settings are read in one batched trip (settings.mjs › getSettings):
  // this state answers the SPILL form's while-writing check on its own route now, and the
  // bundle route too (second speed audit, 2 December 2026, finding 1).
  const s = await getSettings(db, ["intake.break", "intake.enabled", "intake.break_until", "intake.min_length", "intake.max_length", "intake.typing_note"]);
  const savedBreak = s["intake.break"] === true;
  // Testing mode lays the break notice over the form (Nicholas, 24 November 2026): while testing is
  // on, the public side shows the on-break message and takes no SPILLs, whatever the saved intake
  // settings say — so no real SPILL can arrive and be swallowed as test data. The saved settings are
  // never written; turning testing off hands them back exactly as they were. The back-on date is the
  // saved break's own: a testing overlay has no return date of its own to promise.
  const onBreak = savedBreak || testing;
  const enabled = !testing && c.intakeEnabledEnv && s["intake.enabled"] === true;
  return {
    open: enabled && !onBreak,
    notOpen: testing ? false : !(await instanceOpen(db)),
    onBreak,
    backOn: savedBreak ? String(s["intake.break_until"] || "") : "",
    // The check is the deployment's configured one, in testing mode too (lib/captcha.mjs).
    captchaSiteKey: c.turnstile.siteKey || "",
    // The typing line in the message form (the owner, 4 December 2026): on unless the
    // intake.typing_note setting says off — an unseeded campus reads on, the shipped default.
    typingNote: s["intake.typing_note"] !== false,
    minLength: Number(s["intake.min_length"] ?? 20),
    maxLength: Number(s["intake.max_length"] ?? 5000),
    // When responses usually arrive (settings.mjs › expectedResponseHours): said on the "Your SPILL is in" reply.
    expectHours: await expectedResponseHours(db),
  };
}

export const publicRoutes = {
  /* The recruitment state and the sign-in quotes carry the bundle's edge caching (a minute
   * at the CDN, never in the browser): both were answered no-store with a rate-limit write
   * on every ask, so every Get Involved view — and any steady poller of the quotes — paid
   * database statements the other public reads pay at most once a minute (burn hunt,
   * 11 December 2026). A switch flipped in Settings shows within the minute, as the
   * bundle's own copy already does. */
  "/api/public/recruitment": async (req,{rid}) => {
    const db=viaPool(); await hit(db,"public.read.ip",networkKey(clientIp(req)));
    return json({ok:true,...await recruitmentState(db),captchaSiteKey:config().turnstile.siteKey || ""},{rid,headers:{...CACHE,"cache-control":"no-store"}});
  },
  "/api/public/bundle": async (req, { rid }) => {
    const db = viaPool();
    const b = await publishedBundle(db);
    const testing = await testingOn(db);
    const page = await getSettings(db, ["feedback.enabled", "site.explore_page"]);
    return json({ ok: true, ...b, intake: await intakeState(db, testing), dev: config().isDevelopment, testing: { on: testing },
      // The backup sign-in door shows on the sign-in pop-up only when it can actually run:
      // the campus carries it and its client id and secret are both in place.
      signin: { backup: backupReady() },
      feedback: { enabled: (page["feedback.enabled"] ?? true) === true },
      safetyExit: { url: await safetyExitUrl(db) },
      explore: { state: exploreState(page["site.explore_page"] ?? "hidden") },
      applications: { open: (await applicationState(db)).open }, announcements: await announcementsFor(db, "site") },
    { rid, headers: { ...CACHE, "cache-control": "no-store" } });
  },
  /* The intake state alone: the SPILL form's while-writing check (site/assets/js/home.js ›
   * watchIntake) asks every two minutes whether SPILLs are still being taken, and used to
   * download the whole published bundle to read this slice of it (second speed audit,
   * 2 December 2026, finding 1). The answer carries the bundle's own caching: the edge may
   * hold it for a minute, as it could the bundle's copy. */
  "/api/public/intake": async (req, { rid }) => {
    const db = viaPool();
    const testing = await testingOn(db);
    return json({ ok: true, intake: await intakeState(db, testing) }, { rid, headers: { ...CACHE, "cache-control": "no-store" } });
  },
  /* Optional shared quotes; provider choice and availability are owned by Connect. */
  "/api/public/signin": async (req, { rid }) => {
    const db = viaPool();
    await hit(db, "public.read.ip", networkKey(clientIp(req)));
    const ready = !missingFor("sso").length;
    const shared = ready ? await signinQuotes() : { quotes: [], google: false };
    return json({ ok: true, quotes: shared.quotes }, { rid, headers: { ...CACHE, "cache-control": "no-store" } });
  },
  /* Student Supporter training sessions from the intranet's last export (lib/domain/training.mjs). */
  "/api/public/training": async (req, { rid }) => {
    const out = await upcomingTraining(viaPool());
    return json({ ok: true, events: out.events, fetchedAt: out.fetchedAt, fictional: !!out.fictional }, { rid, headers: CACHE });
  },
  /* The Student Supporter application as it is now: the published form, the sessions that can be
   * chosen, and whether applications are open. It carries the bundle's caching (Nicholas,
   * 14 December 2026, deep credit audit S-F2): it was the one public read with no cache at all,
   * so every application-page load paid the full database trip — the rate-bucket write, the
   * state, the whole published forms version, the open sessions. A session filling or
   * applications closing now shows within the minute, as a Settings switch already does on the
   * recruitment state above; the submit itself re-checks both server-side
   * (actions/applications.mjs), so a stale copy can disappoint an applicant but can never book
   * them into a full or closed session. */
  "/api/public/apply": async (req, { rid }) => {
    const db = viaPool();
    await hit(db, "public.read.ip", networkKey(clientIp(req)));
    const state = await applicationState(db);
    const { version, data } = await formsContent(db);
    const sessions = state.open ? await openSessions(db) : [];
    return json({ ok: true, open: state.open, testing: state.testing, captchaSiteKey: state.captchaSiteKey, emailDomains: state.emailDomains,
      review: state.review, formsVersion: version, form: effectiveForm("application", data), sessions }, { rid, headers: { ...CACHE, "cache-control": "no-store" } });
  },
  /* The Alumni page: each academic year that has ended, newest first, with who served in it (a name and a
   * role, nothing else), and the key for the sign-up form's check. A year joins on 1 July by itself. */
  "/api/public/alumni": async (req, { rid }) => {
    const db = viaPool();
    const testing = await testingOn(db);
    const out = await publicAlumni(db, { testing });
    const signupsOpen = (await getSetting(db, "alumni.signups_open", true)) === true;
    return json({ ok: true, ...out, signupsOpen, testing, captchaSiteKey: config().turnstile.siteKey || "" }, { rid, headers: testing ? { "cache-control": "no-store" } : CACHE });
  },
  "/api/public/resources": async (req, { url, rid }) => {
    await hit(viaPool(), "public.read.ip", networkKey(clientIp(req)));
    const out = await search(viaPool(), { q: url.searchParams.get("q") || "", category: url.searchParams.get("category") || "",
      page: url.searchParams.get("page") || 1, pageSize: url.searchParams.get("pageSize") || 50 });
    return json({ ok: true, ...out }, { rid, headers: CATALOG_CACHE });
  },
  // The picture at the end of every email, which counts opens (lib/mail/opens.mjs): read for its path and nothing else,
  // never logged, and answered with the same transparent GIF whatever it records.
  [OPEN_PATH]: async (req, { path }) => {
    if (req.method === "GET") { try { await recordOpen(viaPool(), path); } catch { /* the picture answers anyway */ } }
    return new Response(PIXEL, { headers: { "content-type": "image/gif", "content-length": String(PIXEL.length),
      "cache-control": "no-store, no-cache, must-revalidate, private", "x-content-type-options": "nosniff" } });
  },
  // An email's wave, for a sender that doesn't attach pictures (site/shared/email-waves.mjs): drawn from its name, which
  // holds its colours, so the same address is the same picture forever. Nothing is read. Only the address waveUrl writes
  // answers, and a wave not yet drawn here is counted against the network asking: any name with three colours in it
  // draws, so made-up names would otherwise buy a render each (security audit run 1).
  [WAVE_PATH]: async (req, { path }) => {
    const name = path.slice(WAVE_PATH.length + 1).replace(/\.gif$/, "");
    if (path !== `${WAVE_PATH}/${name}.gif` || !parseWaveName(name)) return text("not found", { status: 404 });
    if (!waveKept(name)) await hit(viaPool(), "public.wave", networkKey(clientIp(req)));
    const gif = waveGif(name);
    if (!gif) return text("not found", { status: 404 });
    return new Response(gif, { headers: { "content-type": "image/gif", "content-length": String(gif.length),
      "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  },
  "/api/public/asset": async (req, { path }) => {
    const id = path.split("/").pop();
    if (!/^[a-f0-9]{64}$/.test(id)) return text("not found", { status: 404 });
    await hit(viaPool(), "public.read.ip", networkKey(clientIp(req)));
    const r = (await viaPool().query(`SELECT mime, bytes FROM content_assets WHERE id = $1`, [id])).rows[0];
    if (!r) return text("not found", { status: 404 });
    return new Response(r.bytes, { headers: { "content-type": r.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  },
};
