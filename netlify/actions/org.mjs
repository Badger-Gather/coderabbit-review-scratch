/* netlify/actions/org.mjs — THE ORG CHART AND THE ORGANIZATIONAL DESIGN (addendum 5b, ORG-1 to ORG-8, approved by
 * Nicholas on 5 October 2026).
 *
 *   orgChart      user   the chart resolved from the roster as it is NOW, and the design map. A read: opening either
 *                        view records nothing. Every member gets the chart; only an admin gets the flags, the
 *                        maintainers' marks and the configuration's version.
 *   adminOrgSave  super  a maintainer's change to the structure. Refused if somebody else saved since it was opened
 *                        (`base` ≠ the stored version), and refused by name if it would make a position report to
 *                        itself, a cycle, or a line to a position that does not exist. Logged in Change History.
 *
 * The rules, the defaults and the resolver are pure functions in netlify/lib/org.mjs; the Mock in
 * repo/assets/js/app.js carries their twins and both are run by ops/suite_org.mjs. People are read from the roster
 * every time, never stored here.
 */
import { sql } from "../lib/db.mjs";
import { kvGet, kvSet, kvPrefix, shownName, isTestProfile, isSpillUnlisted, spillRoleOf, AREAS } from "../lib/store.mjs";
import { ORG_DEFAULTS, orgConfigOf, orgResolve, orgValidate, orgMoves, orgDesignCheck } from "../lib/org.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  stale: () => fmt("srv:org:stale", "Unable to Save. Somebody else changed the org chart since you opened it. Reload it and make your change again."),
  self: (t) => fmt("srv:org:self", "Unable to Save. {title} would report to itself.", { title: t }),
  missing: (t, to) => fmt("srv:org:missing", "Unable to Save. {title} would report to a position that does not exist: {to}.", { title: t, to }),
  cycle: (t) => fmt("srv:org:cycle", "Unable to Save. {title} would be part of a reporting loop.", { title: t }),
  /* AM11-10 — the design's own refusals, each naming the box */
  dDup: (t) => fmt("srv:org:d-dup", "Unable to Save. {title} appears twice in the design.", { title: t }),
  dNoName: () => fmt("srv:org:d-noname", "Unable to Save. Every box in the design needs a name."),
  dDeep: (t) => fmt("srv:org:d-deep", "Unable to Save. {title} is nested more than three levels deep.", { title: t }),
  dSelf: (t) => fmt("srv:org:d-self", "Unable to Save. {title} would be connected to itself.", { title: t }),
  dMissing: (t) => fmt("srv:org:d-missing", "Unable to Save. {title} would connect to a box that is not in the design.", { title: t }),
};
/* AM11-10 — a design sent with a save is checked whole (any part it leaves out is the stored one) before anything else */
function designRefusal(cur, inc) {
  if (!inc || !inc.design || typeof inc.design !== "object") return "";
  const p = orgDesignCheck({ ...cur.design, ...inc.design })[0];
  if (!p) return "";
  return p.code === "dup" ? MSG.dDup(p.name) : p.code === "noname" ? MSG.dNoName() : p.code === "deep" ? MSG.dDeep(p.name)
    : p.code === "self" ? MSG.dSelf(p.name) : p.code === "missing" ? MSG.dMissing(p.name) : MSG.cycle(p.name);
}

/* THE DIRECTORATE A PERSON IS DRAWN UNDER: their area; else a saved Directorate naming one of the six, by id or title; else
   Badger SPILL for a SPILL role with no Directorate. It only presents: reporting lines read `area`, and nothing here
   assigns or implies one. Twin: personDir in repo/assets/js/app.js. */
function shownArea(prof) {
  const a = String(prof.area || "");
  if (AREAS.some((x) => x.id === a)) return a;
  const d = String(prof.directorate || "").trim().toLowerCase();
  if (d) return (AREAS.find((x) => x.id === d || x.title.toLowerCase() === d) || {}).id || "";
  return spillRoleOf(prof) ? "spill" : "";
}

/* The roster, as the chart reads it — or null when it cannot be read, so the chart says "personnel data unavailable"
   rather than calling everybody vacant. */
async function rosterForOrg() {
  try {
    /* AM7-2 — a test account is never placed on the chart, nor a supporter Badger SPILL has not activated yet */
    const rows = (await sql`SELECT username, name, profile FROM people WHERE active = TRUE`)
      .filter((p) => !isTestProfile(p.profile) && !isSpillUnlisted(p.profile));
    const photos = new Map((await kvPrefix("photo:")).filter((r) => !/:merged:\d+$/.test(r.key.slice(6))).map((r) => [r.key.slice(6), r.value]));
    return rows.map((p) => {
      const prof = p.profile || {};
      /* AM7-9, AM7-13 — the SPILL role, the facilitator flag and the group times are read, never shown: they decide a place
         and a coordination link, and nothing else of them leaves the server */
      return { email: p.username, name: shownName(p.name || p.username.split("@")[0]), title: prof.internalTitle || "", roleLevel: prof.roleLevel || "",
               memberType: prof.memberType || "", area: prof.area || "", shown: shownArea(prof), photo: photos.get(p.username) || "",
               spill: !!spillRoleOf(prof), pf: String(prof.peerFacilitator || "").toLowerCase() === "yes", groups: String(prof.psgSlot || "") };
    });
  } catch (e) {
    console.error("orgChart: the roster could not be read", e && e.message);
    return null;
  }
}
const titleOfPos = (cfg, people, id) => {
  if (cfg.positions[id]) return cfg.positions[id].title;
  const n = orgResolve(cfg, people).nodes.find((x) => x.pos === id);
  return n ? n.title : id;
};

export const orgRoutes = {
  orgChart: {
    tier: "user",
    async run({ session }) {
      const cfg = orgConfigOf(await kvGet("org_config", {}));
      const people = await rosterForOrg();
      const chart = orgResolve(cfg, people);
      const admin = !!(session && session.a);
      /* AM7-10 — for a maintainer, what each exception replaces: where that position would report without it */
      const autoOf = {};
      if (admin) for (const id of Object.keys(cfg.overrides)) {
        const c2 = { ...cfg, overrides: { ...cfg.overrides } }; delete c2.overrides[id];
        const r2 = orgResolve(c2, people), n2 = r2.nodes.find((x) => x.pos === id), par = n2 && n2.parent && r2.nodes.find((x) => x.id === n2.parent);
        autoOf[id] = par ? par.title : "";
      }
      return ok({
        personnel: chart.personnel,
        /* ORG-CHART (his message of 8 Oct 2026) — `dir`: a director as the rules read one, from which the chart draws the
           Managing Director's dashed line to each Engagement director. Twin: the Mock's orgChart. */
        nodes: chart.nodes.map((n) => ({ id: n.id, email: n.email, pos: n.pos, title: n.title, name: n.name, photo: n.photo, area: n.shown,
                                         parent: n.parent, dual: n.dual, vacant: n.vacant, unknown: !!n.unknown, ...(n.leads ? { leads: n.leads } : {}),
                                         ...(n.kinds.includes("director") ? { dir: true } : {}),
                                         ...(admin ? { flags: n.flags, rule: n.rule, pf: !!n.pf, lead: n.kinds.includes("lpf") } : {}) })),
        advisors: chart.advisors.map((n) => ({ id: n.id, email: n.email, title: n.title, name: n.name, photo: n.photo })),
        external: chart.external,
        design: admin ? cfg.design : { ...cfg.design, confirmed: undefined },
        /* AM7-13 — collaboration and coordination are drawn for everybody; what is unresolved is a maintainer's list */
        team: chart.team, coord: chart.coord,
        ...(admin ? { flags: chart.flags, v: cfg.v, heads: cfg.heads, positions: cfg.positions, overrides: cfg.overrides, rules: cfg.rules,
                      teams: cfg.teams, coordSet: cfg.coord, review: chart.review, autoOf,
                      /* the SPILL Admin grant controls (the owner, 2 December 2026): an admin sees the limit and the designee */
                      mdLimit: cfg.mdLimit, spillAdminDesignee: cfg.spillAdminDesignee } : {}),
      });
    },
  },

  adminOrgSave: {
    tier: "super",
    async run({ body, session }) {
      const raw = (await kvGet("org_config", {})) || {};
      const cur = orgConfigOf(raw);
      if (Math.trunc(Number(body.base)) !== cur.v) return no(MSG.stale());
      const inc = body.config && typeof body.config === "object" ? body.config : {};
      const dRef = designRefusal(cur, inc);
      if (dRef) return no(dRef);
      const next = { ...raw };
      for (const k of ["rules", "heads", "positions", "overrides", "external", "design", "teams", "coord"]) {
        if (!(k in inc)) continue;
        if (k === "heads" || k === "positions" || k === "overrides" || k === "teams") next[k] = { ...(raw[k] || {}), ...(inc[k] || {}) };
        else next[k] = inc[k];
      }
      /* a position or override removed is sent as null: an override cleared returns its position to the defaults */
      if (next.overrides) for (const id of Object.keys(next.overrides)) if (next.overrides[id] === null) delete next.overrides[id];
      const after = orgConfigOf({ ...next, v: cur.v });
      const people = await rosterForOrg();
      /* The SPILL Admin grant controls (the owner, 2 December 2026) ride this same save as
         scalars. Each is refused by name when it would not hold: the Managing Director limit is
         1 or 2 and may not drop below the number of people who hold the title now; a designee
         must be a person who holds the title now. */
      const mdHolders = (people || []).filter((p) => String(p.title || "").trim().toLowerCase() === "managing director");
      if ("mdLimit" in inc) {
        if (inc.mdLimit !== 1 && inc.mdLimit !== 2) return no(fmt("srv:org:md-limit-value", "Unable to Save. The Managing Director limit is 1 or 2."));
        next.mdLimit = inc.mdLimit;
        if (inc.mdLimit < mdHolders.length) return no(fmt("srv:org:md-limit-below", "Unable to Save. {n} people hold the Managing Director title now, so the limit cannot be set below that.", { n: String(mdHolders.length) }));
      }
      let designeeChange = null;
      if ("spillAdminDesignee" in inc) {
        const want = String(inc.spillAdminDesignee || "").trim().toLowerCase().slice(0, 120);
        if (want && !mdHolders.some((p) => p.email === want)) return no(fmt("srv:org:designee-not-md", "Unable to Save. {who} does not hold the Managing Director title, so they cannot be the SPILL Admin designee.", { who: want }));
        next.spillAdminDesignee = want;
        if (want !== cur.spillAdminDesignee) designeeChange = { from: cur.spillAdminDesignee, to: want };
      }
      /* A SAVE MAY NOT MAKE THINGS WORSE (amendment 7, found 5 Oct 2026): it is refused for a problem it brings, never for
         one already there — a position whose target holder left is Needs a Decision, and must not freeze every other save */
      const had = new Set(orgValidate(cur, people || []).map((q) => q.code + "|" + q.pos + "|" + q.to));
      const problems = orgValidate(after, people || []).filter((q) => !had.has(q.code + "|" + q.pos + "|" + q.to));
      if (problems.length) {
        /* WF265-26 — EVERY NEW PROBLEM, IN ONE ANSWER. This used to return only the
           first, so a maintainer fixed one problem per save attempt, meeting the rest
           serially. The sentences are the same ones, joined, and the structured list
           rides along for any client that wants them apart. */
        const sentences = problems.map((p) => {
          const t = titleOfPos(after, people || [], p.pos);
          return p.code === "self" ? MSG.self(t) : p.code === "cycle" ? MSG.cycle(t) : MSG.missing(t, p.to);
        });
        return no(sentences.join(" "), { problems: sentences });
      }
      /* AM7-23 — THE SETUP WIZARD'S REVIEW asks first: the same checks, the same refusal, and what the chart would show,
         with nothing written (and so no Change History row). Twin: the Mock's adminOrgSave. */
      if (body.preview === true) return ok({ preview: true, v: cur.v, moves: people ? orgMoves(orgResolve(cur, people), orgResolve(after, people)) : [], personnel: people ? "ok" : "unavailable" });
      next.v = cur.v + 1; next.by = session.u; next.at = new Date().toISOString();
      await kvSet("org_config", next);
      /* A designee change resurfaces both people in the SPILL account feed, which pages by
         updated_at: without this, SPILL would keep the old designation until something else
         touched those two records. */
      if (designeeChange) {
        const names = [designeeChange.from, designeeChange.to].filter(Boolean);
        if (names.length) await sql`UPDATE people SET updated_at = NOW() WHERE username = ANY(${names})`;
      }
      return ok({ v: next.v, _log: { summary: fmt("srv:org:log-save", "Org chart: {parts}", { parts: Object.keys(inc).filter((k) => ["rules", "heads", "positions", "overrides", "external", "design", "teams", "coord", "mdLimit", "spillAdminDesignee"].includes(k)).join(", ") }),
                                     prev: Object.fromEntries(Object.keys(inc).map((k) => [k, raw[k] === undefined ? null : raw[k]])), next: inc } });
    },
  },
};
export { ORG_DEFAULTS };
