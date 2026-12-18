/* Contact choices are explicit; existing subscriptions retain their earlier consent separately. */
export const CONTACT_MODES = ["training", "followup", "summary"];
export const LEGACY_CONTACT_CONFIG = { training: true, followup: false, summary: false, summaryDays: 0 };
export const SUMMARY_INTERVAL_MAX = 365;
export function validateContactConfig(v) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).length !== 4
    || !CONTACT_MODES.every(k => typeof v[k] === "boolean")) return { code: "request.invalid" };
  if (v.summary && v.summaryDays === 0) return { code: "recruitment.summary_interval_required", field: "summaryDays" };
  if (!Number.isInteger(v.summaryDays) || v.summaryDays < 0 || v.summaryDays > SUMMARY_INTERVAL_MAX)
    return { code: "recruitment.summary_interval_range", field: "summaryDays" };
  return null;
}
export const validContactConfig = v => validateContactConfig(v) === null;
export const validContactModes = v => Array.isArray(v) && v.length > 0 && v.length <= 3
  && new Set(v).size === v.length && v.every(k => CONTACT_MODES.includes(k));
