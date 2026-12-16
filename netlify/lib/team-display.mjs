/* Public presentation never changes an account's role, access or publication consent. */
export const TEAM_GROUPS = ["directors", "associate-directors", "staff", "volunteers", "advisors"];
export function publicDisplayOf(value) {
  const v = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return { title: typeof v.title === "string" ? v.title.trim().slice(0, 160) : "",
    group: TEAM_GROUPS.includes(v.group) ? v.group : "",
    order: Number.isInteger(v.order) && v.order >= 0 && v.order <= 99999 ? v.order : null,
    version: Number.isSafeInteger(v.version) && v.version >= 0 ? v.version : 0 };
}
export function publicRoleBasis(prof) {
  const p = prof || {};
  return JSON.stringify([p.internalTitle, p.roleLevel, p.memberType, p.spillRole].map((v) => String(v || "").trim().replace(/\s+/g, " ").toLowerCase()));
}
export function effectivePublicDisplay(prof) {
  const p = prof || {}, display = publicDisplayOf(p.publicDisplay);
  return p.publicDisplay && p.publicDisplay.sourceRole === publicRoleBasis(p) ? display : { ...display, title: "", group: "", order: null };
}
export function publicGroupOf(prof) {
  const p = prof || {}, explicit = effectivePublicDisplay(p).group;
  if (explicit) return explicit;
  const role = String(p.roleLevel || "").trim(), title = String(p.internalTitle || "").trim(), member = String(p.memberType || "").trim();
  if (/^advisor$/i.test(role) || /^advisor$/i.test(member)) return "advisors";
  if (/^associate director$/i.test(role)) return "associate-directors";
  if (/^director$/i.test(role)) return "directors";
  if (/^coordinator$/i.test(role)) return /^volunteer$/i.test(member) ? "volunteers" : "staff";
  if (/^peer facilitator$/i.test(role)) return /^volunteer$/i.test(member) ? "volunteers" : "staff";
  if (/^volunteer$/i.test(role)) return "volunteers";
  if (/^(?:associate director\b|AD\s)/i.test(title)) return "associate-directors";
  if (/^(?:[\w &-]+ coordinator|lead peer facilitator)$/i.test(title)) return /^volunteer$/i.test(member) ? "volunteers" : "staff";
  if (/^(?:(?:student )?(?:executive|managing) director|director of [\w &-]+)$/i.test(title)) return "directors";
  return /^volunteer$/i.test(member) || /^volunteer$/i.test(role) ? "volunteers" : "staff";
}
export function publicOrderOf(prof, group) {
  const p = prof || {}, explicit = effectivePublicDisplay(p).order;
  if (explicit !== null) return explicit;
  const title = String(p.internalTitle || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const patterns = group === "directors" ? [
    /^(?:(?:student )?executive(?: director)?|director of (?:student )?executive)$/,
    /^(?:managing(?: director)?|director of managing)$/,
    /^(?:director of )?(?:business(?: development)?|financ(?:e|ial))(?: director)?$/,
    /^(?:director of )?outreach(?: (?:and|&) communications)?(?: director)?$/,
    /^(?:director of )?advancement(?: director)?$/, /^(?:director of )?education(?: director)?$/,
    /^(?:director of )?development(?: director)?$/, /^(?:director of )?engagement(?: director)?$/,
    /^(?:director of )?workshops?(?: director)?$/, /^(?:director of )?craft nights?(?: director)?$/,
  ] : group === "associate-directors" ? [
    /^(?:(?:associate director(?: of)?|ad) campus relations|campus relations associate director)$/,
    /^(?:(?:associate director(?: of)?|ad) operations|operations associate director)$/,
    /^(?:(?:associate director(?: of)?|ad) business(?: development)?|business(?: development)? associate director)$/,
    /^(?:(?:associate director(?: of)?|ad) tech(?:nology|nical)?|tech(?:nology|nical)? associate director|associate technical director)$/,
    /^(?:(?:associate director(?: of)?|ad) badger spill|badger spill associate director)$/,
  ] : group === "staff" ? [
    /^wellness (?:and|&) support(?: coordinator)?$/, /^(?:digital )?outreach(?: coordinator)?$/,
    /^design(?: coordinator)?$/, /^engagement(?: coordinator)?$/, /^programs?(?: coordinator)?$/, /^lead peer facilitator$/,
  ] : [];
  const at = patterns.findIndex((pattern) => pattern.test(title));
  return at < 0 ? 99999 : (at + 1) * 10;
}
