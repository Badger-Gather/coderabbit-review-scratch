/* Derived SPILL metadata is private to its current subject's own endpoint, never a profile or backup field. */
import { sql, asMaintenance } from "./db.mjs";

export const FORM_KEYS = ["topic_form", "resource_form", "onboarding_form"];
export const MAX_AGE_MS = 36 * 60 * 60 * 1000;
export const normalizedInstant = (v) => v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
const exact = (v, keys) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
const SUMMARY_KEYS = ["schema", "revision", "programYear", "formsVersion", "accountVersion", "checkedAt", "access", "basis", "forms"];
const ENTRY_KEYS = ["key", "title", "required", "completed", "completedAt", "path"];

/* Reject rather than drop unknown keys: an answer or upload can never accidentally enter this cache. */
export function validateFormSummary(raw, { now = Date.now(), allowExpired = false } = {}) {
  if (!exact(raw, SUMMARY_KEYS) || raw.schema !== 1 || typeof raw.revision !== "string" || !/^[1-9]\d{0,19}$/.test(raw.revision) ||
      !/^\d{4}-\d{2}$/.test(raw.programYear) || Number(raw.programYear.slice(5)) !== (Number(raw.programYear.slice(0, 4)) + 1) % 100 ||
      !Number.isSafeInteger(raw.formsVersion) || raw.formsVersion < 0 || raw.formsVersion > 1000000000 ||
      typeof raw.accountVersion !== "string" || typeof raw.checkedAt !== "string" ||
      normalizedInstant(raw.accountVersion) !== raw.accountVersion || normalizedInstant(raw.checkedAt) !== raw.checkedAt ||
      Date.parse(raw.checkedAt) > now + 5 * 60 * 1000 || (!allowExpired && now - Date.parse(raw.checkedAt) > MAX_AGE_MS) ||
      !["available", "restricted"].includes(raw.access) || !Array.isArray(raw.forms)) return null;
  if (raw.access === "restricted") {
    if (raw.basis !== null || raw.forms.length !== 0) return null;
  } else {
    if (!["role", "linked_admin"].includes(raw.basis) || raw.forms.length !== FORM_KEYS.length) return null;
    const seen = new Set();
    for (const f of raw.forms) {
      if (!exact(f, ENTRY_KEYS) || !FORM_KEYS.includes(f.key) || seen.has(f.key) || typeof f.title !== "string" ||
          !f.title.trim() || f.title.length > 120 || /[\u0000-\u001f<>]/.test(f.title) || typeof f.required !== "boolean" ||
          typeof f.completed !== "boolean" ||
          (f.completedAt !== null && (!f.completed || normalizedInstant(f.completedAt) !== f.completedAt || Date.parse(f.completedAt) > Date.parse(raw.checkedAt))) ||
          f.path !== `/portal/#/myforms/${f.key}`) return null;
      seen.add(f.key);
    }
  }
  return JSON.parse(JSON.stringify(raw));
}

/* A delayed old source version is never blessed against the account now holding the subject. */
export async function storeFormSummary(sub, raw) {
  const value = validateFormSummary(raw);
  if (!value) return "refused";
  const p = (await sql`SELECT subject, active, updated_at FROM people WHERE subject = ${sub}`)[0];
  if (!p) return "unknown";
  if (normalizedInstant(p.updated_at) !== value.accountVersion || (!p.active && value.access === "available")) return "stale";
  const out = await asMaintenance(() => sql`INSERT INTO spill_own_forms (subject, revision, checked_at, account_version, summary)
    SELECT subject, ${value.revision}::numeric, ${value.checkedAt}::timestamptz, ${value.accountVersion}::timestamptz, ${JSON.stringify(value)}::jsonb
      FROM people WHERE subject = ${sub} AND date_trunc('milliseconds', updated_at) = ${value.accountVersion}::timestamptz
        AND (active OR ${value.access} = 'restricted')
    ON CONFLICT (subject) DO UPDATE SET revision = EXCLUDED.revision, checked_at = EXCLUDED.checked_at,
      account_version = EXCLUDED.account_version, summary = EXCLUDED.summary
      WHERE EXCLUDED.checked_at > spill_own_forms.checked_at OR
        (EXCLUDED.checked_at = spill_own_forms.checked_at AND EXCLUDED.revision > spill_own_forms.revision)
    RETURNING subject`);
  return out.length ? "applied" : "older";
}

/* session.u is the only selector. Read-only: no records, completions, activity or mail are written. */
export async function ownFormSummary(username, { now = Date.now() } = {}) {
  const p = (await sql`SELECT subject, active, updated_at, profile FROM people WHERE username = ${username}`)[0];
  if (!p || !p.active || p.profile?.spillSuspension?.suspended === true) return { state: "restricted", summary: null };
  if (!p.subject) return { state: "unlinked", summary: null };
  const row = (await sql`SELECT summary FROM spill_own_forms WHERE subject = ${p.subject}`)[0];
  if (!row) return { state: "missing", summary: null };
  const value = validateFormSummary(row.summary, { now, allowExpired: true });
  if (!value) return { state: "unavailable", summary: null };
  if (normalizedInstant(p.updated_at) !== value.accountVersion || now - Date.parse(value.checkedAt) > MAX_AGE_MS) return { state: "stale", summary: null };
  if (value.access !== "available") return { state: "restricted", summary: null };
  return { state: "available", summary: value };
}
