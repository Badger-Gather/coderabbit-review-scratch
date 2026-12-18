/* Operations › Settings › Guided changes. One wizard per everyday change: what it does and what is
 * set now, the choice in plain words, the change beside what is there, then why. A wizard shows only
 * when the person's role can change every setting it touches; the server checks again
 * (ops.settings.apply saves a wizard's settings together, all or nothing; ops.policy.create makes a
 * deadline policy). */

import { call } from "../lib/api.js";
import { value } from "../lib/content.js";
import { h, t, md, field, needs, notice, showError, closeDialog } from "./ui.js";
import { openWizard, changeTable, choiceCards } from "./wizard.js";
import { settingControl, REQS } from "./setting-controls.js";
import { isAllowedAddress, ALLOWED_DOMAINS } from "/shared/address.mjs";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const onOff = (b) => (b ? t("ops.wiz.on") : t("ops.wiz.off"));
const hours = (n) => t("ops.wiz.hours", { n: String(n) });
/* An hour of the day as a person says it: 9 → "9 AM", 14 → "2 PM". */
const hourWord = (n) => { const v = Number(n); if (!Number.isInteger(v) || v < 0 || v > 23) return String(n ?? ""); return v === 0 ? "12 AM" : v < 12 ? `${v} AM` : v === 12 ? "12 PM" : `${v - 12} PM`; };

/* A whole-number input with its limits, read with a message that names the field and the range. */
function num(id, label, value, min, max, help = "") {
  const input = needs(h("input", { type: "number", id, value: value ?? "", min, max, step: 1, inputmode: "numeric" }));
  return {
    el: field(id, label, input, help, { required: true }),
    read: () => {
      const n = Number(input.value);
      const ok = input.value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
      input.setAttribute("aria-invalid", ok ? "false" : "true");
      if (!ok) throw new Error(t("ops.wiz.numberRange", { what: label, min: String(min), max: String(max) }));
      return n;
    },
  };
}

/* A step whose controls are built once and read into state on Next. */
function step(label, heading, make) {
  let parts;
  return {
    label,
    build: (s) => { parts = make(s); return [h("h3", {}, heading), ...parts.els]; },
    read: (s) => { try { parts.read(s); return null; } catch (e) { return e.message; } },
  };
}

/* A step that is one set of choice cards. */
function cards(label, heading, name, options, current, into) {
  return step(label, heading, (s) => {
    const c = choiceCards(name, options, s[into] ?? current);
    return { els: [c.el], read: (st) => { const v = c.value(); if (!v) throw new Error(t("ops.wiz.pick")); st[into] = v; } };
  });
}

const currentPolicy = (S, r) => {
  const v = S["deadlines.policy_version"] ? Number(S["deadlines.policy_version"].value) : null;
  return (r.policies || []).find((p) => p.version === v) || (r.policies || [])[0] || {};
};
const choose = () => t("ops.wiz.step.choose");
/* Test recipients as one line for the review table: "Label (address)", or the address alone. */
const recipList = (xs) => (xs || []).map((r) => (r.label ? `${r.label} (${r.email})` : r.email)).join(", ") || "—";

/* ---------------------------------------------------------------- the wizards */

const WIZARDS = [
  {
    id: "intake", keys: ["intake.enabled", "intake.break", "intake.break_until"],
    now: (S) => (S["intake.break"].value ? (S["intake.break_until"].value ? t("ops.wiz.intake.nowBreakUntil", { date: S["intake.break_until"].value }) : t("ops.wiz.intake.nowBreak"))
      : S["intake.enabled"].value ? t("ops.wiz.intake.nowOpen") : t("ops.wiz.intake.nowClosed")),
    warn: (S, r) => (r.env && r.env.intake === false ? t("ops.wiz.intake.envOff") : ""),
    steps: (S) => [step(() => choose(), t("ops.wiz.intake.ask"), (s) => {
      const now = S["intake.break"].value ? "break" : S["intake.enabled"].value ? "open" : "closed";
      const c = choiceCards("wz-intake", ["open", "break", "closed"].map((v) => ({ value: v, label: t(`ops.wiz.intake.${v}`), help: value(`ops.wiz.intake.${v}Help`) || undefined })), s.state || now);
      const date = h("input", { type: "date", id: "wz-intake-until", value: s.until ?? S["intake.break_until"].value ?? "" });
      const until = h("div", { class: "wizard-more" }, field("wz-intake-until", t("ops.wiz.intake.until"), date, t("ops.wiz.intake.untilHelp")));
      const show = () => { until.hidden = c.value() !== "break"; };
      c.el.addEventListener("change", show);
      show();
      return { els: [c.el, until], read: (st) => {
        st.state = c.value();
        if (!st.state) throw new Error(t("ops.wiz.pick"));
        if (date.value && !/^\d{4}-\d{2}-\d{2}$/.test(date.value)) throw new Error(t("ops.wiz.intake.untilBad"));
        st.until = st.state === "break" ? date.value : "";
      } };
    })],
    changes: (s, S) => (s.state === "open" ? [["intake.enabled", true], ["intake.break", false], ["intake.break_until", ""]]
      : s.state === "break" ? [["intake.break", true], ["intake.break_until", s.until || ""]]
      : [["intake.enabled", false], ["intake.break", false], ["intake.break_until", ""]]).map(([key, value]) => ({ key, value: value ?? S[key].value })),
    review: (s, S) => {
      const label = (st) => t(`ops.wiz.intake.${st}`);
      const was = S["intake.break"].value ? "break" : S["intake.enabled"].value ? "open" : "closed";
      return [{ label: t("ops.wiz.intake.state"), before: label(was), after: label(s.state) },
        { label: t("ops.wiz.intake.until"), before: S["intake.break_until"].value || "—", after: (s.state === "break" ? s.until : "") || "—" }];
    },
  },
  {
    id: "finals", keys: ["program.mode"],
    now: (S) => t(`ops.wiz.finals.${S["program.mode"].value === "finals" ? "finals" : "standard"}`),
    steps: (S, r) => {
      const p = currentPolicy(S, r);
      return [cards(() => choose(), t("ops.wiz.finals.ask"), "wz-finals", [
        { value: "standard", label: t("ops.wiz.finals.standard"), help: t("ops.wiz.finals.respondIn", { hours: String(p.standard_hours ?? "—") }) },
        { value: "finals", label: t("ops.wiz.finals.finals"), help: t("ops.wiz.finals.respondIn", { hours: String(p.finals_hours ?? "—") }) },
      ], S["program.mode"].value, "mode")];
    },
    changes: (s) => [{ key: "program.mode", value: s.mode }],
    review: (s, S, r) => [{ label: t("ops.wiz.finals.title"), before: t(`ops.wiz.finals.${S["program.mode"].value}`), after: t(`ops.wiz.finals.${s.mode}`) },
      { label: t("ops.wiz.finals.responseHours"), before: hours(currentPolicy(S, r)[S["program.mode"].value === "finals" ? "finals_hours" : "standard_hours"]),
        after: hours(currentPolicy(S, r)[s.mode === "finals" ? "finals_hours" : "standard_hours"]) }],
  },
  {
    /* Break Mode: a dated mode (settings.mjs › breakActive). While it runs, the response window is
     * the Finals window and approveDispatch refuses new offers; after the end date it stops
     * applying by itself, like the intake break. */
    id: "breakmode", keys: ["program.break", "program.break_from", "program.break_until"],
    now: (S) => (!S["program.break"].value ? t("ops.wiz.breakmode.off")
      : S["program.break_from"].value ? t("ops.wiz.breakmode.nowFromTo", { from: S["program.break_from"].value, until: S["program.break_until"].value || "—" })
      : t("ops.wiz.breakmode.nowOn", { date: S["program.break_until"].value || "—" })),
    steps: (S) => [step(() => choose(), t("ops.wiz.breakmode.ask"), (s) => {
      const c = choiceCards("wz-break", [{ value: "on", label: t("ops.wiz.breakmode.on") }, { value: "off", label: t("ops.wiz.breakmode.off") }],
        s.on ?? (S["program.break"].value ? "on" : "off"));
      const from = h("input", { type: "date", id: "wz-break-from", value: s.from ?? S["program.break_from"].value ?? "" });
      const until = h("input", { type: "date", id: "wz-break-until", value: s.until ?? S["program.break_until"].value ?? "" });
      const dates = h("div", { class: "wizard-more" },
        field("wz-break-from", t("ops.wiz.breakmode.from"), from),
        field("wz-break-until", t("ops.wiz.breakmode.until"), until, t("ops.wiz.breakmode.datesHelp")));
      const show = () => { dates.hidden = c.value() !== "on"; };
      c.el.addEventListener("change", show);
      show();
      return { els: [c.el, dates], read: (st) => {
        st.on = c.value();
        if (!st.on) throw new Error(t("ops.wiz.pick"));
        st.from = from.value; st.until = until.value;
        if (st.on === "on") {
          const ok = (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
          if (!st.until) throw new Error(t("ops.wiz.breakmode.untilBad"));
          if (!ok(st.from) || !ok(st.until) || (st.from && st.until < st.from)) throw new Error(t("ops.wiz.breakmode.datesBad"));
        }
      } };
    })],
    changes: (s) => [{ key: "program.break", value: s.on === "on" }, { key: "program.break_from", value: s.from || "" }, { key: "program.break_until", value: s.until || "" }],
    review: (s, S) => [
      { label: t("ops.wiz.breakmode.title"), before: S["program.break"].value ? t("ops.wiz.breakmode.on") : t("ops.wiz.breakmode.off"), after: s.on === "on" ? t("ops.wiz.breakmode.on") : t("ops.wiz.breakmode.off") },
      { label: t("ops.wiz.breakmode.from"), before: S["program.break_from"].value || "—", after: s.from || "—" },
      { label: t("ops.wiz.breakmode.until"), before: S["program.break_until"].value || "—", after: s.until || "—" }],
  },
  {
    id: "deadlines", keys: ["deadlines.policy_version"], policy: true,
    now: (S, r) => { const p = currentPolicy(S, r); return t("ops.wiz.deadlines.now", { d: String(p.decision_hours), s: String(p.standard_hours), o: String(p.overnight_hours), f: String(p.finals_hours) }); },
    steps: (S, r) => {
      const p = currentPolicy(S, r);
      const F = [["decision_hours", "ops.policy.decision", 1, 168], ["standard_hours", "ops.policy.standard", 1, 336], ["overnight_hours", "ops.policy.overnight", 1, 336],
        ["finals_hours", "ops.policy.finals", 1, 336], ["overnight_start", "ops.policy.start", 0, 23], ["overnight_end", "ops.policy.end", 0, 24]];
      return [step(() => choose(), t("ops.wiz.deadlines.ask"), (s) => {
        const inputs = F.map(([k, key, min, max]) => [k, num(`wz-pol-${k}`, t(key), s[k] ?? p[k], min, max)]);
        return { els: [h("div", { class: "grid-2" }, inputs.map(([, x]) => x.el))], read: (st) => { for (const [k, x] of inputs) st[k] = x.read(); } };
      })];
    },
    review: (s, S, r) => {
      const p = currentPolicy(S, r);
      return ["decision_hours", "standard_hours", "overnight_hours", "finals_hours", "overnight_start", "overnight_end"].map((k) => ({
        label: t(`ops.wiz.deadlines.${k}`), before: String(p[k]), after: String(s[k]) }));
    },
    save: (s, S) => call("ops.policy.create", { decision_hours: s.decision_hours, standard_hours: s.standard_hours, overnight_hours: s.overnight_hours,
      finals_hours: s.finals_hours, overnight_start: s.overnight_start, overnight_end: s.overnight_end, makeCurrent: true, expectedVersion: S["deadlines.policy_version"].version }),
  },
  {
    id: "offers", keys: ["matching.initial_offers", "matching.minimum_topic_score", "matching.max_open_assignments", "matching.max_assignments_per_month", "matching.max_sensitive_per_month", "offers.include_message_in_email"],
    now: (S) => t("ops.wiz.offers.now", { n: String(S["matching.initial_offers"].value),
      max: S["matching.max_open_assignments"].value ? String(S["matching.max_open_assignments"].value) : t("ops.wiz.offers.noLimit") }),
    steps: (S) => [step(() => choose(), t("ops.wiz.offers.ask"), (s) => {
      const n = num("wz-off-n", t("ops.wiz.offers.initial"), s.initial ?? S["matching.initial_offers"].value, 1, 10);
      const score = h("fieldset", { class: "field" }, h("legend", {}, t("ops.wiz.offers.score")),
        [0, 1, 2].map((v) => h("label", { class: "check" }, h("input", { type: "radio", name: "wz-off-score", value: String(v), checked: v === (s.score ?? S["matching.minimum_topic_score"].value) }), h("span", {}, t(`ops.wiz.offers.score${v}`)))));
      const readScore = () => Number((score.querySelector("input:checked") || {}).value);
      const max = num("wz-off-max", t("ops.wiz.offers.max"), s.max ?? S["matching.max_open_assignments"].value, 0, 10, t("ops.wiz.offers.maxHelp"));
      const month = num("wz-off-month", t("ops.wiz.offers.month"), s.month ?? S["matching.max_assignments_per_month"].value, 0, 100, t("ops.wiz.offers.monthHelp"));
      const sensitive = num("wz-off-sensitive", t("ops.wiz.offers.sensitive"), s.sensitive ?? S["matching.max_sensitive_per_month"].value, 0, 100, t("ops.wiz.offers.sensitiveHelp"));
      const inc = h("input", { type: "checkbox", id: "wz-off-inc", checked: s.include ?? S["offers.include_message_in_email"].value });
      return { els: [n.el, score, max.el, month.el, sensitive.el, h("label", { class: "check", for: "wz-off-inc" }, inc, h("span", {}, t("ops.wiz.offers.include")))],
        read: (st) => { st.initial = n.read(); st.score = readScore(); st.max = max.read(); st.month = month.read(); st.sensitive = sensitive.read(); st.include = inc.checked; } };
    })],
    changes: (s) => [{ key: "matching.initial_offers", value: s.initial }, { key: "matching.minimum_topic_score", value: s.score },
      { key: "matching.max_open_assignments", value: s.max }, { key: "matching.max_assignments_per_month", value: s.month },
      { key: "matching.max_sensitive_per_month", value: s.sensitive }, { key: "offers.include_message_in_email", value: s.include }],
    review: (s, S) => [
      { label: t("ops.wiz.offers.initial"), before: String(S["matching.initial_offers"].value), after: String(s.initial) },
      { label: t("ops.wiz.offers.score"), before: t(`ops.wiz.offers.score${S["matching.minimum_topic_score"].value}`), after: t(`ops.wiz.offers.score${s.score}`) },
      { label: t("ops.wiz.offers.max"), before: S["matching.max_open_assignments"].value ? String(S["matching.max_open_assignments"].value) : t("ops.wiz.offers.noLimit"), after: s.max ? String(s.max) : t("ops.wiz.offers.noLimit") },
      { label: t("ops.wiz.offers.month"), before: S["matching.max_assignments_per_month"].value ? String(S["matching.max_assignments_per_month"].value) : t("ops.wiz.offers.noLimit"), after: s.month ? String(s.month) : t("ops.wiz.offers.noLimit") },
      { label: t("ops.wiz.offers.sensitive"), before: S["matching.max_sensitive_per_month"].value ? String(S["matching.max_sensitive_per_month"].value) : t("ops.wiz.offers.noLimit"), after: s.sensitive ? String(s.sensitive) : t("ops.wiz.offers.noLimit") },
      { label: t("ops.wiz.offers.include"), before: onOff(S["offers.include_message_in_email"].value), after: onOff(s.include) }],
  },
  {
    /* Decline Pause: the count already lived in matching.decline_pause_at; the length is
     * matching.decline_pause_days (0 = until cleared), ended by the worker (pauses.mjs). */
    id: "declines", keys: ["matching.decline_pause_at", "matching.decline_pause_days"],
    now: (S) => t("ops.wiz.declines.now", { n: String(S["matching.decline_pause_at"].value),
      length: S["matching.decline_pause_days"].value ? t("ops.wiz.declines.lengthDays", { days: String(S["matching.decline_pause_days"].value) }) : t("ops.wiz.declines.lengthCleared") }),
    steps: (S) => [step(() => choose(), t("ops.wiz.declines.ask"), (s) => {
      const n = num("wz-dec-n", t("ops.wiz.declines.count"), s.n ?? S["matching.decline_pause_at"].value, 0, 20);
      const d = num("wz-dec-d", t("ops.wiz.declines.days"), s.d ?? S["matching.decline_pause_days"].value, 0, 365, t("ops.wiz.declines.daysHelp"));
      return { els: [n.el, d.el], read: (st) => { st.n = n.read(); st.d = d.read(); } };
    })],
    changes: (s) => [{ key: "matching.decline_pause_at", value: s.n }, { key: "matching.decline_pause_days", value: s.d }],
    review: (s, S) => [
      { label: t("ops.wiz.declines.count"), before: String(S["matching.decline_pause_at"].value), after: String(s.n) },
      { label: t("ops.wiz.declines.days"), before: String(S["matching.decline_pause_days"].value), after: String(s.d) }],
  },
  {
    id: "reminders", keys: ["reminders", "reminders.gap_hours"],
    now: (S) => t("ops.wiz.reminders.now", { d: String((S.reminders.value || {}).decision_before_hours), r: String((S.reminders.value || {}).response_before_hours),
      g: String(S["reminders.gap_hours"].value) }),
    steps: (S) => [step(() => choose(), t("ops.wiz.reminders.ask"), (s) => {
      const v = S.reminders.value || {};
      const d = num("wz-rem-d", t("ops.form.decisionBefore"), s.d ?? v.decision_before_hours, 1, 48);
      const r = num("wz-rem-r", t("ops.form.responseBefore"), s.r ?? v.response_before_hours, 1, 72);
      const g = num("wz-rem-g", t("ops.form.reminderGap"), s.g ?? S["reminders.gap_hours"].value, 0, 168);
      return { els: [d.el, r.el, g.el], read: (st) => { st.d = d.read(); st.r = r.read(); st.g = g.read(); } };
    })],
    changes: (s) => [{ key: "reminders", value: { decision_before_hours: s.d, response_before_hours: s.r } }, { key: "reminders.gap_hours", value: s.g }],
    review: (s, S) => [
      { label: t("ops.form.decisionBefore"), before: hours((S.reminders.value || {}).decision_before_hours), after: hours(s.d) },
      { label: t("ops.form.responseBefore"), before: hours((S.reminders.value || {}).response_before_hours), after: hours(s.r) },
      { label: t("ops.form.reminderGap"), before: hours(S["reminders.gap_hours"].value), after: hours(s.g) }],
  },
  {
    id: "mail", keys: ["mail.mode", "mail.test_recipients"],
    now: (S) => t(`ops.mail.mode.${S["mail.mode"].value}`),
    warn: (S, r) => (r.env && r.env.sending === false ? t("ops.mail.envOff") : ""),
    steps: (S) => [step(() => choose(), t("ops.wiz.mail.ask"), (s) => {
      const c = choiceCards("wz-mail", ["paused", "test", "live"].map((v) => ({ value: v, label: t(`ops.mail.mode.${v}`) })), s.mode || S["mail.mode"].value);
      /* The designated test recipients are part of this step, shown only while Test is chosen: the
       * same control over the same setting the All Settings card carries, so the list has one home
       * and choosing Test can be finished here. The editor counts only while it is shown; for any
       * other mode the stored list goes through unchanged. */
      const testers = settingControl({ ...S["mail.test_recipients"], value: s.testers ?? S["mail.test_recipients"].value });
      const testBlock = h("div", { class: "wizard-more" },
        h("p", { class: "wizard-q" }, S["mail.test_recipients"].label),
        S["mail.test_recipients"].desc ? h("p", { class: "help" }, S["mail.test_recipients"].desc) : null,
        testers.el);
      const sure = needs(h("input", { type: "checkbox", id: "wz-mail-sure" }));
      const confirm = h("div", { class: "wizard-more" }, h("label", { class: "check", for: "wz-mail-sure" }, sure, h("span", {}, t("ops.wiz.mail.liveConfirm"))));
      const show = () => { confirm.hidden = c.value() !== "live" || S["mail.mode"].value === "live"; testBlock.hidden = c.value() !== "test"; };
      c.el.addEventListener("change", show);
      show();
      return { els: [c.el, testBlock, confirm], read: (st) => {
        st.mode = c.value();
        if (!st.mode) throw new Error(t("ops.wiz.pick"));
        st.testers = S["mail.test_recipients"].value;
        if (st.mode === "test") {
          const rows = testers.read().filter((r) => r.key || r.email || r.label);
          if (rows.length > 10 || rows.some((r) => !isAllowedAddress(r.email))) throw new Error(t("ops.wiz.mail.testerBad", { domains: ALLOWED_DOMAINS.map((d) => `@${d}`).join(" or ") }));
          if (!rows.length) throw new Error(t("ops.wiz.mail.noTest"));
          st.testers = rows;
        }
        if (!confirm.hidden && !sure.checked) { sure.setAttribute("aria-invalid", "true"); throw new Error(t("ops.wiz.mail.liveMissing")); }
      } };
    })],
    changes: (s) => [{ key: "mail.test_recipients", value: s.testers }, { key: "mail.mode", value: s.mode }],
    review: (s, S) => [{ label: t("ops.mail.mode"), before: t(`ops.mail.mode.${S["mail.mode"].value}`), after: t(`ops.mail.mode.${s.mode}`) },
      { label: S["mail.test_recipients"].label, before: recipList(S["mail.test_recipients"].value), after: recipList(s.testers) }],
  },
  {
    /* Daily Email: the morning hour (mail.morning_hour) only. The applications digest switch
     * (applications.digest) lives in the onboarding wizard only (combine ruling, 3 December 2026).
     * Who receives the claim and held-mail emails follows roles and case state, not a setting —
     * the explain text says so. */
    id: "daily", keys: ["mail.morning_hour"],
    now: (S) => t("ops.wiz.daily.now", { time: hourWord(S["mail.morning_hour"].value) }),
    steps: (S) => [step(() => choose(), t("ops.wiz.daily.ask"), (s) => {
      const hr = num("wz-daily-hour", t("ops.wiz.daily.hour"), s.hour ?? S["mail.morning_hour"].value, 0, 23, t("ops.wiz.daily.hourHelp"));
      return { els: [hr.el],
        read: (st) => { st.hour = hr.read(); } };
    })],
    changes: (s) => [{ key: "mail.morning_hour", value: s.hour }],
    review: (s, S) => [
      { label: t("ops.wiz.daily.hour"), before: hourWord(S["mail.morning_hour"].value), after: hourWord(s.hour) }],
  },
  {
    id: "applications", keys: ["applications.open", "applications.email_domains", "applications.review", "applications.connect_accounts"],
    now: (S) => t("ops.wiz.applications.now", { open: S["applications.open"].value ? t("ops.wiz.applications.isOpen") : t("ops.wiz.applications.isClosed"),
      review: t(`ops.applications.review.${S["applications.review"].value}`) }),
    steps: (S) => [
      step(() => t("ops.wiz.applications.step1"), t("ops.wiz.applications.ask1"), (s) => {
        const c = choiceCards("wz-app-open", [{ value: "yes", label: t("ops.wiz.applications.open") },
          { value: "no", label: t("ops.wiz.applications.closed") }], s.open === undefined ? (S["applications.open"].value ? "yes" : "no") : s.open ? "yes" : "no");
        const dom = h("input", { type: "text", id: "wz-app-dom", value: (s.domains ?? S["applications.email_domains"].value ?? []).join(", "), spellcheck: "false", autocapitalize: "none" });
        return { els: [c.el, h("div", { class: "wizard-more" }, field("wz-app-dom", t("ops.wiz.applications.domains"), dom))], read: (st) => {
          if (!c.value()) throw new Error(t("ops.wiz.pick"));
          st.open = c.value() === "yes";
          st.domains = dom.value.split(/[\s,]+/).map((x) => x.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
          if (st.domains.length > 10 || st.domains.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d))) throw new Error(t("ops.wiz.applications.domainsBad"));
        } };
      }),
      step(() => t("ops.wiz.applications.step2"), t("ops.wiz.applications.ask2"), (s) => {
        const rv = choiceCards("wz-app-review", ["auto", "manual"].map((v) => ({ value: v, label: t(`ops.applications.review.${v}`), help: t(`ops.wiz.applications.review.${v}`) })), s.review || S["applications.review"].value);
        const cn = choiceCards("wz-app-connect", ["auto", "manual"].map((v) => ({ value: v, label: t(`ops.applications.connect.${v}`), help: t(`ops.wiz.applications.connect.${v}`) })), s.connect || S["applications.connect_accounts"].value);
        return { els: [h("p", { class: "wizard-q" }, t("ops.wiz.applications.reviewQ")), rv.el, h("p", { class: "wizard-q" }, t("ops.wiz.applications.connectQ")), cn.el],
          read: (st) => { st.review = rv.value(); st.connect = cn.value(); if (!st.review || !st.connect) throw new Error(t("ops.wiz.pick")); } };
      }),
    ],
    changes: (s) => [{ key: "applications.open", value: s.open }, { key: "applications.email_domains", value: s.domains },
      { key: "applications.review", value: s.review }, { key: "applications.connect_accounts", value: s.connect }],
    review: (s, S) => [
      { label: t("ops.wiz.applications.step1"), before: S["applications.open"].value ? t("ops.wiz.applications.isOpen") : t("ops.wiz.applications.isClosed"), after: s.open ? t("ops.wiz.applications.isOpen") : t("ops.wiz.applications.isClosed") },
      { label: t("ops.wiz.applications.domains"), before: (S["applications.email_domains"].value || []).join(", ") || t("ops.wiz.applications.anyAddress"), after: s.domains.join(", ") || t("ops.wiz.applications.anyAddress") },
      { label: t("ops.wiz.applications.reviewQ"), before: t(`ops.applications.review.${S["applications.review"].value}`), after: t(`ops.applications.review.${s.review}`) },
      { label: t("ops.wiz.applications.connectQ"), before: t(`ops.applications.connect.${S["applications.connect_accounts"].value}`), after: t(`ops.applications.connect.${s.connect}`) }],
  },
  {
    id: "onboarding", keys: ["applications.reminder_hours", "applications.nudge_days", "applications.nudge_max", "applications.missed_after_days", "applications.link_days", "applications.digest"],
    now: (S) => t("ops.wiz.onboarding.now", { h: String(S["applications.reminder_hours"].value), d: String(S["applications.nudge_days"].value) }),
    steps: (S) => [step(() => choose(), t("ops.wiz.onboarding.ask"), (s) => {
      const F = [["reminder_hours", 0, 96], ["nudge_days", 0, 60], ["nudge_max", 0, 6], ["missed_after_days", 0, 60], ["link_days", 7, 365]].map(([k, min, max]) =>
        [k, num(`wz-onb-${k}`, t(`ops.wiz.onboarding.${k}`), s[k] ?? S[`applications.${k}`].value, min, max)]);
      const dig = h("input", { type: "checkbox", id: "wz-onb-digest", checked: s.digest ?? S["applications.digest"].value });
      return { els: [...F.map(([, x]) => x.el), h("label", { class: "check", for: "wz-onb-digest" }, dig, h("span", {}, t("ops.wiz.onboarding.digest")))],
        read: (st) => { for (const [k, x] of F) st[k] = x.read(); st.digest = dig.checked; } };
    })],
    changes: (s) => ["reminder_hours", "nudge_days", "nudge_max", "missed_after_days", "link_days", "digest"].map((k) => ({ key: `applications.${k}`, value: s[k] })),
    review: (s, S) => [...["reminder_hours", "nudge_days", "nudge_max", "missed_after_days", "link_days"].map((k) => ({ label: t(`ops.wiz.onboarding.${k}`), before: String(S[`applications.${k}`].value), after: String(s[k]) })),
      { label: t("ops.wiz.onboarding.digest"), before: onOff(S["applications.digest"].value), after: onOff(s.digest) }],
  },
  {
    id: "requirements", keys: ["membership.new_requirements", "membership.returning_requirements"],
    now: (S) => t("ops.wiz.requirements.now", { n: String(REQS.filter((q) => (S["membership.new_requirements"].value || {})[q]).length),
      r: String(REQS.filter((q) => (S["membership.returning_requirements"].value || {})[q]).length) }),
    steps: (S) => ["new", "returning"].map((who) => step(() => t(`ops.wiz.requirements.${who}Step`), t(`ops.wiz.requirements.${who}Ask`), (s) => {
      const cur = s[who] || S[`membership.${who}_requirements`].value || {};
      const boxes = REQS.map((q) => h("input", { type: "checkbox", id: `wz-req-${who}-${q}`, checked: !!cur[q] }));
      return { els: [h("div", { class: "req-grid" }, REQS.map((q, i) => h("label", { class: "check", for: boxes[i].id }, boxes[i], h("span", {}, t(`portal.home.readiness.${q}`)))))],
        read: (st) => { st[who] = { ...(S[`membership.${who}_requirements`].value || {}), ...Object.fromEntries(REQS.map((q, i) => [q, boxes[i].checked])) }; } };
    })),
    changes: (s) => [{ key: "membership.new_requirements", value: s.new }, { key: "membership.returning_requirements", value: s.returning }],
    review: (s, S) => ["new", "returning"].flatMap((who) => REQS.map((q) => ({
      label: t(`ops.wiz.requirements.${who}Row`, { step: t(`portal.home.readiness.${q}`) }),
      before: (S[`membership.${who}_requirements`].value || {})[q] ? t("ops.wiz.requirements.required") : t("ops.wiz.requirements.notRequired"),
      after: s[who][q] ? t("ops.wiz.requirements.required") : t("ops.wiz.requirements.notRequired") }))),
  },
  {
    id: "alumni", keys: ["alumni.signups_open"],
    now: (S) => (S["alumni.signups_open"].value ? t("ops.wiz.alumni.open") : t("ops.wiz.alumni.closed")),
    steps: (S) => [cards(() => choose(), t("ops.wiz.alumni.question"), "wz-alumni", [
      { value: "yes", label: t("ops.wiz.alumni.open") },
      { value: "no", label: t("ops.wiz.alumni.closed"), help: t("ops.wiz.alumni.closedHelp") }], S["alumni.signups_open"].value ? "yes" : "no", "on")],
    changes: (s) => [{ key: "alumni.signups_open", value: s.on === "yes" }],
    review: (s, S) => [{ label: t("ops.wiz.alumni.title"), before: S["alumni.signups_open"].value ? t("ops.wiz.alumni.open") : t("ops.wiz.alumni.closed"),
      after: s.on === "yes" ? t("ops.wiz.alumni.open") : t("ops.wiz.alumni.closed") }],
  },
  {
    id: "leadership", keys: ["leadership.uhs_advisors", "leadership.soc_form_url", "leadership.soc_guidance_url", "leadership.uhs_consult_url", "leadership.urgent_help_url"],
    now: (S) => t("ops.wiz.leadership.now", { n: String((S["leadership.uhs_advisors"].value || []).length) }),
    steps: (S) => [
      step(() => t("ops.wiz.leadership.step1"), t("ops.wiz.leadership.ask1"), (s) => {
        const ctl = settingControl({ ...S["leadership.uhs_advisors"], value: s.advisors ?? S["leadership.uhs_advisors"].value });
        return { els: [ctl.el], read: (st) => {
          st.advisors = ctl.read().filter((a) => a.name || a.contact);
          if (st.advisors.length > 10 || st.advisors.some((a) => !a.name || !a.contact || a.name.length > 80 || a.contact.length > 160)) throw new Error(t("ops.wiz.leadership.advisorBad"));
        } };
      }),
      step(() => t("ops.wiz.leadership.step2"), t("ops.wiz.leadership.ask2"), (s) => {
        const urls = ["soc_form_url", "soc_guidance_url", "uhs_consult_url", "urgent_help_url"].map((k) => {
          const u = needs(h("input", { type: "url", id: `wz-lead-${k}`, value: s[k] ?? S[`leadership.${k}`].value ?? "" }));
          return [k, u, field(u.id, t(`ops.wiz.leadership.${k}`), u, "", { required: true })];
        });
        return { els: urls.map(([, , el]) => el), read: (st) => {
          for (const [k, u] of urls) {
            const v = u.value.trim();
            const ok = /^https:\/\/[^\s]+$/.test(v);
            u.setAttribute("aria-invalid", ok ? "false" : "true");
            if (!ok) throw new Error(t("ops.wiz.urlBad", { what: t(`ops.wiz.leadership.${k}`) }));
            st[k] = v;
          }
        } };
      }),
    ],
    changes: (s) => [{ key: "leadership.uhs_advisors", value: s.advisors },
      ...["soc_form_url", "soc_guidance_url", "uhs_consult_url", "urgent_help_url"].map((k) => ({ key: `leadership.${k}`, value: s[k] }))],
    review: (s, S) => {
      const people = (xs) => (xs || []).map((a) => `${a.name} (${a.contact})`).join("; ") || "—";
      return [{ label: t("ops.wiz.leadership.step1"), before: people(S["leadership.uhs_advisors"].value), after: people(s.advisors) },
        ...["soc_form_url", "soc_guidance_url", "uhs_consult_url", "urgent_help_url"].map((k) => ({ label: t(`ops.wiz.leadership.${k}`), before: S[`leadership.${k}`].value || "—", after: s[k] }))];
    },
  },
  {
    /* Leadership Applications: the lifecycle settings are screen-marked and save only through
     * advancement.settings.save, so this wizard reads them from the response's guidedSettings
     * (merged into S by settingsMap) and saves through that action — one call per position whose
     * open state or window changed. Eligibility is carried through unchanged; it is set in
     * the form editor, with the leadership application it belongs to. */
    id: "advancement",
    keys: ["advancement.coordinator.enabled", "advancement.coordinator.window", "advancement.coordinator.eligibility",
      "advancement.associate_director.enabled", "advancement.associate_director.window", "advancement.associate_director.eligibility"],
    now: (S) => ["coordinator", "associate_director"].map((p) => {
      const w = S[`advancement.${p}.window`].value || {};
      const state = !S[`advancement.${p}.enabled`].value ? t("ops.wiz.advancement.closed")
        : w.mode === "window" && w.closes ? t("ops.wiz.advancement.nowOpenUntil", { date: w.closes }) : t("ops.wiz.advancement.open");
      return t("ops.wiz.advancement.nowPart", { name: t(`ops.wiz.advancement.${p === "coordinator" ? "coordinator" : "associateDirector"}`), state });
    }).join(" · "),
    steps: (S) => ["coordinator", "associate_director"].map((p) => step(() => t(`ops.wiz.advancement.${p === "coordinator" ? "coordinator" : "associateDirector"}`), t("ops.wiz.advancement.stateQ"), (s) => {
      const cur = s[p] || {};
      const win = S[`advancement.${p}.window`].value || {};
      const state = choiceCards(`wz-adv-${p}-state`, [{ value: "open", label: t("ops.wiz.advancement.open") }, { value: "closed", label: t("ops.wiz.advancement.closed") }],
        cur.open !== undefined ? (cur.open ? "open" : "closed") : S[`advancement.${p}.enabled`].value ? "open" : "closed");
      const mode = choiceCards(`wz-adv-${p}-mode`, [{ value: "rolling", label: t("ops.wiz.advancement.rolling") }, { value: "window", label: t("ops.wiz.advancement.setDates") }],
        cur.mode || win.mode || "rolling");
      const opens = h("input", { type: "date", id: `wz-adv-${p}-opens`, value: cur.opens ?? win.opens ?? "" });
      const closes = h("input", { type: "date", id: `wz-adv-${p}-closes`, value: cur.closes ?? win.closes ?? "" });
      const dates = h("div", { class: "wizard-more" },
        field(`wz-adv-${p}-opens`, t("ops.wiz.advancement.opens"), opens),
        field(`wz-adv-${p}-closes`, t("ops.wiz.advancement.closes"), closes));
      const show = () => { dates.hidden = mode.value() !== "window"; };
      mode.el.addEventListener("change", show);
      show();
      return { els: [state.el, h("p", { class: "wizard-q" }, t("ops.wiz.advancement.windowQ")), mode.el, dates], read: (st) => {
        if (!state.value() || !mode.value()) throw new Error(t("ops.wiz.pick"));
        const out = { open: state.value() === "open", mode: mode.value(), opens: opens.value, closes: closes.value };
        if (out.mode === "window") {
          const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
          if (!ok(out.opens) || !ok(out.closes) || out.closes < out.opens) throw new Error(t("ops.wiz.advancement.datesBad"));
        }
        st[p] = out;
      } };
    })),
    review: (s, S) => ["coordinator", "associate_director"].flatMap((p) => {
      const name = t(`ops.wiz.advancement.${p === "coordinator" ? "coordinator" : "associateDirector"}`);
      const w = S[`advancement.${p}.window`].value || {};
      const windowWord = (m, o, c) => (m === "window" ? t("ops.wiz.advancement.windowWord", { opens: o || "—", closes: c || "—" }) : t("ops.wiz.advancement.rollingWord"));
      return [
        { label: `${name} — ${t("ops.wiz.advancement.stateLabel")}`, before: S[`advancement.${p}.enabled`].value ? t("ops.wiz.advancement.open") : t("ops.wiz.advancement.closed"), after: s[p].open ? t("ops.wiz.advancement.open") : t("ops.wiz.advancement.closed") },
        { label: `${name} — ${t("ops.wiz.advancement.windowLabel")}`, before: windowWord(w.mode, w.opens, w.closes), after: windowWord(s[p].mode, s[p].opens, s[p].closes) }];
    }),
    save: async (s, S) => {
      for (const p of ["coordinator", "associate_director"]) {
        const before = { enabled: S[`advancement.${p}.enabled`].value, window: S[`advancement.${p}.window`].value || {} };
        const after = { enabled: s[p].open, window: s[p].mode === "window" ? { mode: "window", opens: s[p].opens, closes: s[p].closes } : { mode: "rolling" } };
        if (same(before, after)) continue;
        await call("advancement.settings.save", { position: p,
          lifecycle: { enabled: after.enabled, window: after.window, eligibility: S[`advancement.${p}.eligibility`].value },
          versions: { [`advancement.${p}.enabled`]: S[`advancement.${p}.enabled`].version, [`advancement.${p}.window`]: S[`advancement.${p}.window`].version, [`advancement.${p}.eligibility`]: S[`advancement.${p}.eligibility`].version } });
      }
      return { ok: true };
    },
  },
  {
    id: "links", keys: ["recipient.invitation_days", "recipient.session_minutes", "recipient.link_requests_per_day"],
    now: (S) => t("ops.wiz.links.now", { d: String(S["recipient.invitation_days"].value), m: String(S["recipient.session_minutes"].value) }),
    steps: (S) => [step(() => choose(), t("ops.wiz.links.ask"), (s) => {
      const F = [["recipient.invitation_days", "days", 1, 90], ["recipient.session_minutes", "minutes", 10, 480], ["recipient.link_requests_per_day", "requests", 1, 10]]
        .map(([key, k, min, max]) => [key, num(`wz-link-${k}`, t(`ops.wiz.links.${k}`), s[key] ?? S[key].value, min, max)]);
      return { els: F.map(([, x]) => x.el), read: (st) => { for (const [key, x] of F) st[key] = x.read(); } };
    })],
    changes: (s) => ["recipient.invitation_days", "recipient.session_minutes", "recipient.link_requests_per_day"].map((key) => ({ key, value: s[key] })),
    review: (s, S) => [["recipient.invitation_days", "days"], ["recipient.session_minutes", "minutes"], ["recipient.link_requests_per_day", "requests"]]
      .map(([key, k]) => ({ label: t(`ops.wiz.links.${k}`), before: String(S[key].value), after: String(s[key]) })),
  },
  {
    id: "completion", keys: ["completion.rule"],
    now: (S) => t(`ops.completion.${S["completion.rule"].value}`),
    steps: (S) => [cards(() => choose(), t("ops.wiz.completion.ask"), "wz-done",
      ["on_provider_acceptance", "manual"].map((v) => ({ value: v, label: t(`ops.completion.${v}`) })), S["completion.rule"].value, "rule")],
    changes: (s) => [{ key: "completion.rule", value: s.rule }],
    review: (s, S) => [{ label: t("ops.wiz.completion.title"), before: t(`ops.completion.${S["completion.rule"].value}`), after: t(`ops.completion.${s.rule}`) }],
  },
  {
    id: "feedback", keys: ["feedback.enabled"],
    now: (S) => (S["feedback.enabled"].value ? t("ops.wiz.feedback.ask") : t("ops.wiz.feedback.dontAsk")),
    steps: (S) => [cards(() => choose(), t("ops.wiz.feedback.question"), "wz-fb", [
      { value: "yes", label: t("ops.wiz.feedback.ask"), help: t("ops.wiz.feedback.askHelp") },
      { value: "no", label: t("ops.wiz.feedback.dontAsk") }], S["feedback.enabled"].value ? "yes" : "no", "on")],
    changes: (s) => [{ key: "feedback.enabled", value: s.on === "yes" }],
    review: (s, S) => [{ label: t("ops.wiz.feedback.title"), before: S["feedback.enabled"].value ? t("ops.wiz.feedback.ask") : t("ops.wiz.feedback.dontAsk"),
      after: s.on === "yes" ? t("ops.wiz.feedback.ask") : t("ops.wiz.feedback.dontAsk") }],
  },
  {
    // Questions About a SPILL (lib/domain/questions.mjs; the owner, 19 October 2026: "Have this Q&A feature be something
    // that can be toggled on or off"). Off stops new questions only; ones already asked can still be answered.
    id: "questions", keys: ["questions.enabled"],
    now: (S) => t(S["questions.enabled"].value ? "ops.wiz.questions.on" : "ops.wiz.questions.off"),
    steps: (S) => [cards(() => choose(), t("ops.wiz.questions.question"), "wz-q", [
      { value: "yes", label: t("ops.wiz.questions.on") },
      { value: "no", label: t("ops.wiz.questions.off"), help: t("ops.wiz.questions.offHelp") }], S["questions.enabled"].value ? "yes" : "no", "on")],
    changes: (s) => [{ key: "questions.enabled", value: s.on === "yes" }],
    review: (s, S) => [{ label: t("ops.wiz.questions.title"), before: t(S["questions.enabled"].value ? "ops.wiz.questions.on" : "ops.wiz.questions.off"),
      after: t(s.on === "yes" ? "ops.wiz.questions.on" : "ops.wiz.questions.off") }],
  },
  {
    id: "length", keys: ["intake.min_length", "intake.max_length"],
    now: (S) => t("ops.wiz.length.now", { min: String(S["intake.min_length"].value), max: String(S["intake.max_length"].value) }),
    steps: (S) => [step(() => choose(), t("ops.wiz.length.ask"), (s) => {
      const min = num("wz-len-min", t("ops.wiz.length.min"), s.min ?? S["intake.min_length"].value, 1, 200);
      const max = num("wz-len-max", t("ops.wiz.length.max"), s.max ?? S["intake.max_length"].value, 500, 10000);
      return { els: [min.el, max.el], read: (st) => { st.min = min.read(); st.max = max.read(); } };
    })],
    changes: (s) => [{ key: "intake.min_length", value: s.min }, { key: "intake.max_length", value: s.max }],
    review: (s, S) => [{ label: t("ops.wiz.length.min"), before: String(S["intake.min_length"].value), after: String(s.min) },
      { label: t("ops.wiz.length.max"), before: String(S["intake.max_length"].value), after: String(s.max) }],
  },
];

/* ---------------------------------------------------------------- running one */

/* The settings a wizard reads: the settings list, plus the guided rows the server adds for settings
 * that save through their own screen's action (the Leadership Applications lifecycle) — the same
 * shape, merged over the list. */
const settingsMap = (r) => Object.fromEntries([...(r.settings || []), ...(r.guidedSettings || [])].map((row) => [row.key, row]));

/* The wizards that change a setting, and whether this person can use one. The All Settings list
 * asks both (ops.js): a wizard's settings are changed only in that wizard, so their cards there
 * are read-only, with the way to the wizard when this person can use it. */
export function wizardsForKey(key) {
  return WIZARDS.filter((w) => w.keys.includes(key));
}
export function wizardUsable(w, r) {
  const S = settingsMap(r);
  return w.keys.every((k) => S[k] && S[k].editable) && (!w.policy || r.canEditPolicies);
}

function run(ctx, spec, S, r, draft = {}, opener = document.activeElement) {
  const warn = spec.warn ? spec.warn(S, r) : "";
  const steps = [
    ...spec.steps(S, r),
    { label: () => t("ops.wiz.step.check"), fresh: true,
      build: (s) => [h("h3", {}, t("ops.wiz.checkHeading")), changeTable(spec.review(s, S, r))],
      ready: (s) => spec.review(s, S, r).some((x) => x.before !== x.after),
      read: (s) => (spec.review(s, S, r).some((x) => x.before !== x.after) ? null : t("ops.wiz.nothing")) },
  ];
  steps[0].build = ((build) => state => { Object.assign(state, draft); return [
    h("p", { class: "wizard-now" }, h("strong", {}, t("ops.wiz.now")), " ", spec.now(S, r)),
    warn ? h("p", { class: "alert alert-warn" }, warn) : null, ...build(state),
    value(`ops.wiz.${spec.id}.explain`) ? h("details", { class: "help-tip" }, h("summary", {}, t("ops.wiz.helpDetails")), h("div", { class: "help-tip-body", html: md(`ops.wiz.${spec.id}.explain`, { content: t("portal.nav.content") }) })) : null]; })(steps[0].build);
  let activeState;
  const read = steps.at(-2).read;
  steps.at(-2).read = async state => {
    const missing = await read?.(state); if (missing) return missing;
    activeState = state;
    const latest = await call("ops.settings");
    const snapshot = settingsMap(latest);
    for (const key of spec.keys) if (snapshot[key]) S[key] = snapshot[key];
    if (snapshot["deadlines.policy_version"]) S["deadlines.policy_version"] = snapshot["deadlines.policy_version"];
    r.policies = latest.policies;
    state.policyVersion = S["deadlines.policy_version"]?.version;
  };
  const dialog = openWizard({
    title: () => t(`ops.wiz.${spec.id}.title`),
    steps, opener,
    save: spec.save ? (s) => spec.save(s, S)
      : (s) => call("ops.settings.apply", { changes: spec.changes(s, S).filter((c) => !same(c.value, S[c.key].value)).map((c) => ({ key: c.key, value: c.value, version: S[c.key].version })) }),
    explain: error => {
      if (error?.code !== "version.conflict") return null;
      const output = h("div", { "aria-live": "polite" });
      const reload = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.recruit.reviewLatest"));
      reload.addEventListener("click", async () => {
        reload.disabled = true;
        try { const latest = await call("ops.settings"); if (!dialog.open || !dialog.isConnected) return;
          const closed = new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
          closeDialog(dialog); await closed; await new Promise(requestAnimationFrame); opener?.focus();
          run(ctx, spec, settingsMap(latest), latest, activeState || {}, opener);
        } catch (e) { if (dialog.open) showError(e, output); } finally { reload.disabled = false; }
      });
      return h("div", {}, h("p", {}, t("ops.wiz.changed")), reload, output);
    },
    done: () => ctx.navigate(`/ops/settings?saved=${spec.id}&r=${Date.now()}`),
  });
}

/* Open one guided change from elsewhere on the settings page: the All Settings card of a setting
 * this wizard covers names it as the place the setting changes, and its button lands here. The
 * settings are fetched fresh first, as a wizard card's own Start button does. */
export async function openGuidedChange(ctx, id, opener = document.activeElement) {
  const w = WIZARDS.find((x) => x.id === id);
  if (!w) return;
  const latest = await call("ops.settings");
  run(ctx, w, settingsMap(latest), latest, {}, opener);
}

/* The cards at the top of Operations › Settings: one per wizard this person can use, sorted into what they're about
 * (the owner, 16 October 2026: "Sort guided changes into more categories in operations"). A group shows only when it
 * holds a card this person can use; "permissions" is the link to Roles, not a wizard, and
 * "advancement" is the link to the form editor, not a wizard.
 * Each group has its own colour, and the changes made most often (a few times a year: a break, Finals, opening
 * applications) come first, under Most Used, each still in its group's colour (the owner, 17 October 2026: "color code
 * GUIDED CHANGES, highlight the ones that are going to be most frequently clicked on").
 * The groups are named for the situation the admin is in (the owner, 28 November 2026, choosing the "By situation"
 * preview of this page). A Most Used wizard's home group is where it would sit without the Most Used section:
 * Pause or Open New SPILLs with new SPILLs coming in, Finals Mode with breaks and busy times, Applications with
 * people joining. */
const GROUPS = [
  { id: "breaks", wizards: ["finals", "breakmode", "deadlines"] },
  { id: "intake", wizards: ["intake", "length", "questions"] },
  { id: "offers", wizards: ["offers", "declines"] },
  { id: "mail", wizards: ["mail", "reminders", "daily", "links", "completion", "feedback"] },
  { id: "joining", wizards: ["applications", "onboarding", "requirements", "alumni"] },
  { id: "leadership", wizards: ["leadership", "advancement", "permissions"] },
];
const MOST_USED = ["intake", "finals", "applications"];

export function guidedChanges(ctx, r, params) {
  const S = settingsMap(r);
  const usable = WIZARDS.filter((w) => wizardUsable(w, r));
  const saved = params.get("saved");
  const groupOf = (id) => (GROUPS.find((g) => g.wizards.includes(id)) || { id: "other" }).id;
  const card = (id, ...parts) => {
    const top = MOST_USED.includes(id);
    return h("li", { class: `wizard-card${top ? " is-top" : ""}`, "data-group": groupOf(id) },
      top ? h("span", { class: "wizard-chip" }, h("span", { class: "wizard-dot", "aria-hidden": "true" }), t(`ops.wiz.group.${groupOf(id)}`)) : null,
      ...parts);
  };
  const cards = new Map(usable.filter((w) => w.id !== "advancement").map((w) => {
    const start = h("button", { type: "button", class: `btn ${MOST_USED.includes(w.id) ? "btn-primary" : "btn-secondary"} btn-small`, "aria-describedby": `wz-card-${w.id}` }, t("ops.wiz.start", { title: t(`ops.wiz.${w.id}.title`) }));
    const problem = h("div", { "aria-live": "polite" });
    start.addEventListener("click", async () => {
      problem.replaceChildren();
      start.disabled = true;
      try { const latest = await call("ops.settings"); start.disabled = false; start.focus();
        run(ctx, w, settingsMap(latest), latest);
      } catch (error) { showError(error, problem); } finally { start.disabled = false; }
    });
    return [w.id, card(w.id,
      h("h4", { id: `wz-card-${w.id}` }, t(`ops.wiz.${w.id}.title`)),
      t(`ops.wiz.${w.id}.card`) ? h("p", {}, t(`ops.wiz.${w.id}.card`)) : null,
      h("p", { class: "wizard-now small" }, h("strong", {}, t("ops.wiz.now")), " ", w.now(S, r)),
      start, problem)];
  }));
  /* Leadership Applications is a link card: the open/close switch and its dates are set in the
   * form editor, with the application they belong to, so the card links there — one link per
   * application — and keeps the read-only Now line. The advancement wizard definition above is
   * unchanged; nothing on this card edits the switch. */
  const adv = usable.find((w) => w.id === "advancement");
  if (adv) {
    const advCard = card("advancement",
      h("h4", { id: "wz-card-advancement" }, t("ops.wiz.advancement.title")),
      h("p", {}, t("ops.wiz.advancement.card")),
      h("p", { class: "wizard-now small" }, h("strong", {}, t("ops.wiz.now")), " ", adv.now(S, r)),
      h("div", { class: "btn-row" }, ["coordinator", "associate_director"].map((p) =>
        h("a", { class: "btn btn-secondary btn-small", href: `#/content?tab=forms&form=leadership_${p}` },
          p === "associate_director" ? t("ops.wiz.advancement.linkAssociateDirector") : t(`ops.advancement.position.${p}`)))));
    /* The card is wide (portal-admin.css, .wizard-card.is-wide): its two links are one row's
     * buttons and belong on one line (the split-row ruling), and side by side they are wider
     * than one grid column, so at one column's width the row wrapped and the second link
     * rendered on its own line below the first (split-row sweep, 7 December 2026). */
    advCard.classList.add("is-wide");
    cards.set("advancement", advCard);
  }
  if (ctx.can("roles.permissions")) {
    cards.set("permissions", card("permissions", h("h4", {}, t("ops.wiz.permissions.title")), h("p", {}, t("ops.wiz.permissions.card")),
      h("a", { class: "btn btn-secondary btn-small", href: "#/ops/roles?change=1" }, t("ops.wiz.start", { title: t("ops.wiz.permissions.title") }))));
  }
  if (!cards.size) return null;
  const grouped = new Set(GROUPS.flatMap((g) => g.wizards));
  const groups = [{ id: "top", wizards: MOST_USED }, ...GROUPS.map((g) => ({ ...g, wizards: g.wizards.filter((id) => !MOST_USED.includes(id)) })),
    { id: "other", wizards: [...cards.keys()].filter((id) => !grouped.has(id)) }]
    .map((g) => ({ ...g, items: g.wizards.map((id) => cards.get(id)).filter(Boolean) }))
    .filter((g) => g.items.length);
  return h("section", { class: "card", "aria-labelledby": "wz-heading" },
    h("h2", { id: "wz-heading" }, t("ops.wiz.heading")),
    saved ? notice(t("ops.wiz.saved")) : null,
    groups.map((g) => h("section", { class: "wizard-group", "data-group": g.id, "aria-labelledby": `wz-group-${g.id}` },
      h("h3", { id: `wz-group-${g.id}` }, h("span", { class: "wizard-dot", "aria-hidden": "true" }), t(`ops.wiz.group.${g.id}`)),
      h("ul", { class: "wizard-cards" }, g.items))));
}
