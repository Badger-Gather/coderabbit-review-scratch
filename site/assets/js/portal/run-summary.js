/* Sync Now's results in words (the owner, 16 October 2026: "the sync results are too technical, try and have it be
 * easier to understand"). What each part of the run did, the parts that did something first; a part that failed, in
 * red with the reason; the parts with nothing to do on one quiet line; the numbers as the worker returned them folded
 * at the end for whoever needs them. netlify/lib/domain/worker.mjs › TASKS says what each part is. */

import { h, t } from "./ui.js";
import { errorText, value } from "../lib/content.js";
import { iconSvg } from "/shared/icons.mjs";

const num = (x) => (typeof x === "number" ? x : 0);
// How many things each part did. A part missing here (a new one) shows by its name with no count.
const DID = {
  expireLeases: (r) => num(r),
  reminders: (r) => num(r),
  notices: (r) => num(r),
  claims: (r) => num(r.sent),
  held: (r) => num(r.sent),
  alerts: (r) => num(r.sent),
  tombstones: (r) => num(r),
  housekeeping: (r) => (typeof r === "number" ? r : 0),
  suspensions: (r) => num(r.pushed),
  accounts: (r) => num(r.applied),
  photoUploads: (r) => num(r.sent),
  photos: (r) => num(r.stored) + num(r.removed),
  connect: (r) => num(r.made) + num(r.created) + num(r.existing) + num(r.inactive),
  resources: (r) => num(r.count),
  readiness: (r) => num(r.pushed),
  policy: (r) => num(r.pushed),
  applications: (r) => num(r.sent) + num(r.missed && r.missed.marked),
  training: (r) => num(r.count),
  recruitment: (r) => num(r.queued),
  policyDocument: (r) => (r.stored === "advanced" ? 1 : 0),
};
const has = (key) => typeof value(key) === "string";
const nameOf = (part) => (has(`ops.run.name.${part}`) ? t(`ops.run.name.${part}`) : part);

function skipped(why) {
  const w = String(why || "");
  if (w === "fresh enough") return t("ops.run.skip.fresh");
  if (w === "intranet not configured") return t("ops.run.skip.unconfigured");
  if (w === "off") return t("ops.run.skip.off");
  if (w.startsWith("before ")) return t("ops.run.skip.later");
  return t("ops.run.skip.other");
}

/* What Connect said about everyone's photo (domain/photos.mjs › photoCatchUp), so a run that saved none says why. */
function photoAnswer(r) {
  const c = r.caughtUp;
  const out = [t("ops.run.extra.photosAsked", { n: String(c.asked || 0) })];
  if (c.withPhoto) out.push(t("ops.run.extra.photosSome", { n: String(c.withPhoto) }));
  else if (c.noPhoto) out.push(t("ops.run.extra.photosNone"));
  if (c.silent) out.push(t("ops.run.extra.photosSilent", { n: String(c.silent) }));
  if (typeof r.held === "number") out.push(t("ops.run.extra.photosHeld", { n: String(r.held) }));
  return out;
}

/* Anything worth a second sentence beside a part's count. */
function extras(part, r) {
  const out = [];
  if (part === "accounts" && r.deactivated) out.push(t("ops.run.extra.deactivated", { n: String(r.deactivated) }));
  if (part === "accounts" && r.errors) out.push(t("ops.run.extra.accountErrors", { n: String(r.errors) }));
  if (part === "photoUploads" && r.waiting) out.push(t("ops.run.extra.uploadsWaiting", { n: String(r.waiting) }));
  if (part === "photoUploads" && r.refused) out.push(t("ops.run.extra.uploadsRefused", { n: String(r.refused) }));
  if (part === "photos" && r.queued) out.push(t("ops.run.extra.photosQueued", { n: String(r.queued) }));
  if (part === "photos" && r.stored && typeof r.added === "number") out.push(t("ops.run.extra.photosAdded", { added: String(r.added), replaced: String(r.stored - r.added) }));
  if (part === "photos" && r.refused) out.push(t("ops.run.extra.photosRefused", { n: String(r.refused) }));
  if (part === "photos" && r.tooBig) out.push(t("ops.run.extra.photosTooBig", { n: String(r.tooBig) }));
  if (part === "photos" && r.linked) out.push(t("ops.run.extra.photosLinked", { n: String(r.linked) }));
  if (part === "photos" && r.caughtUp) out.push(...photoAnswer(r));
  if (r && r.more) out.push(t("ops.run.extra.more"));
  return out;
}

const mark = (icon) => h("span", { class: "run-mark", "aria-hidden": "true", html: iconSvg(icon, { size: 18, strokeWidth: 2.4 }) });

export function runSummary(results) {
  const did = [], failed = [], quiet = [], waited = [], scheduler = [];
  for (const [part, r] of Object.entries(results || {})) {
    if (r && typeof r === "object" && r.error) { failed.push([part, r.error]); continue; }
    // With the scheduler off, what it would do waits for it (worker.mjs › syncNow): one line for all of them.
    if (r && typeof r === "object" && r.skipped === "scheduler off") { scheduler.push(part); continue; }
    if (r && typeof r === "object" && r.skipped) { waited.push([part, skipped(r.skipped)]); continue; }
    if (r && typeof r === "object" && r.unchanged) { quiet.push(part); continue; }
    const n = DID[part] ? DID[part](r || {}) : 0;
    const more = r && typeof r === "object" ? extras(part, r) : [];
    if (n || more.length) did.push([part, n, more]);
    else quiet.push(part);
  }
  const line = (cls, icon, ...words) => h("li", { class: `run-item ${cls}` }, mark(icon), h("span", {}, ...words));
  return h("div", { class: "run-summary" },
    h("p", { class: "run-lead" }, failed.length ? t("ops.run.leadFailed", { n: String(failed.length) }) : did.length ? t("ops.run.lead") : t("ops.run.leadQuiet")),
    failed.length || did.length ? h("ul", { class: "run-list" },
      failed.map(([part, code]) => line("is-failed", "alert", h("strong", {}, nameOf(part)), " — ", t("ops.run.failed", { why: errorText(code) }))),
      did.map(([part, n, more]) => line("is-done", "check", h("strong", {}, nameOf(part)), " — ",
        has(`ops.run.did.${part}`) ? t(`ops.run.did.${part}`, { n: String(n) }) : String(n), more.length ? ` ${more.join(" ")}` : ""))) : null,
    waited.length ? h("p", { class: "run-quiet" }, waited.map(([part, why]) => `${nameOf(part)}: ${why}`).join(" · ")) : null,
    quiet.length ? h("p", { class: "run-quiet" }, t("ops.run.nothing", { list: quiet.map(nameOf).join(", ") })) : null,
    scheduler.length ? h("p", { class: "run-quiet" }, t("ops.run.schedulerOff", { list: scheduler.map(nameOf).join(", ") })) : null,
    h("details", { class: "run-raw" }, h("summary", {}, t("ops.run.raw")), h("pre", { class: "prewrap small" }, JSON.stringify(results, null, 2))));
}
