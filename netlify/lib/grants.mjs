/* NAMED GRANTS — one specific thing one specific person may do.
 *
 * Nicholas, 31 July 2026: *"add to the admin panel an ability to set what directors may change,
 * grant them more permissions etc, also allow speciifc permissions to members, in case we want
 * to give someoen the ability to do one specific thing"*, and, scoping it in the same
 * conversation: *"Per-person permissions should just be an added feature for niche cases."*
 *
 * THIS IS A DELIBERATE, NARROW UNLOCK OF A LOCKED RULE. The scope ceiling reads "no roles beyond
 * member/director/super". Those three stay the base and stay the whole story for almost everyone.
 * A grant sits ON TOP of a role for one person; it is not a fourth role, it is not a group, and
 * there is no inheritance. If a grant ever needs to apply to a category of people, that is a
 * conversation with Nicholas, not a widening of this file.
 *
 * TWO PROPERTIES, AND THEY ARE THE WHOLE DESIGN:
 *
 *   1. A GRANT ONLY EVER WIDENS. It is consulted after the tier check has already refused, and
 *      it can turn a refusal into an allow. It can never turn an allow into a refusal. That
 *      makes a bug here fail in the direction of "the feature does not work" rather than "a
 *      director lost access to their own directorate", and it means removing every grant on the
 *      roster restores exactly the behaviour that existed before this file.
 *
 *   2. NOTHING REACHES `super`. The tier that can change permissions, reset a password, upload a
 *      roster or wipe a year is not grantable — otherwise "one specific thing" becomes a route to
 *      everything, one grant at a time. `assertGrants()` throws at module load if any grant names
 *      a super-tier action, so a mistake here stops the backend from starting rather than
 *      shipping. Same reasoning as `assertTiers()`: fail to start beats fail open, and a check
 *      that refuses to let the program exist cannot be skipped, unread or dead.
 *
 * The actions in each grant are named explicitly rather than derived from a pane or a prefix.
 * A prefix rule ("everything starting adminEvent") silently absorbs the next action somebody
 * adds with that name, which is exactly how a narrow grant stops being narrow — and nobody would
 * ever see it happen.
 */

export const GRANTS = [
  {
    id: "events",
    label: "Post and edit events",
    note: "Add events, change them, mark one full, take one down. Not the event types and roles themselves.",
    actions: ["adminSaveEvent", "adminSetEventFull", "adminSetEventHighlight", "adminDuplicateEvent", "adminWithdrawEvent",
              "adminEndCancelEvent", "adminEventPurgeStatus"],
  },
  {
    id: "announcements",
    label: "Write announcements",
    note: "Post, edit and take down announcements and banners, and correct or hide an imported newsletter.",
    actions: ["adminPostAnnouncement", "adminDeleteAnnouncement", "adminEditAnnouncement", "adminEditNewsletter", "adminHideNewsletter"],
  },
  {
    id: "links",
    label: "Keep the links list",
    note: "Add, edit and reorder the shortlinks everyone uses.",
    actions: ["adminSaveLinks"],
  },
  {
    id: "workshops",
    label: "Keep the workshop list",
    note: "Add a workshop a group can request, and hide one that is no longer offered.",
    actions: ["adminSaveWorkshops"],
  },
  {
    id: "resources",
    label: "Keep the resource list",
    note: "Edit the campus and community resources, including the file round-trip.",
    actions: ["adminSaveResources", "adminSaveResource", "adminImportResources", "adminResourcesCsv", "resourceVersions", "adminRollbackResources",
              "adminKbQueue", "adminKbDecide", "adminKbSaveSettings", "adminKbRunCheck"],
  },
  {
    id: "contacts",
    label: "Keep the contacts list",
    note: "Edit who the site names for each role. Names are never typed into the text itself.",
    actions: ["adminSaveContacts"],
  },
  /* APPLICATION-FORMS-24OCT, 24 October 2026. His answers: "Only Executive and Super ADMINS" read and approve the
     website's staff and volunteer applications, and one more named person may be given it "by a grant". What it
     really opens is netlify/actions/publicsite.mjs (readsApplications), which reads it on a DIRECTOR only; the three
     actions are named because a grant has to name what it opens. `directors` makes adminSetGrants refuse it for a
     member (netlify/actions/people.mjs), and a member who still holds one from before a demotion reads nothing. */
  {
    id: "applications",
    label: "Read and approve applications",
    note: "Read and approve staff and volunteer applications, and read recommendation letters, on Website Forms. Directors only.",
    actions: ["adminPublicSubmission", "adminPublicFile", "adminLinkPublicLetter"],
    directors: true,
  },
];

/* Which actions a set of grant ids unlocks. Unknown ids are ignored rather than refused: a grant
   removed from this file must not lock somebody out of their role, and a stored id that no
   longer exists is a tidy-up job, not an incident. */
export function actionsFor(ids) {
  const out = new Set();
  for (const id of ids || []) {
    const g = GRANTS.find((x) => x.id === id);
    if (g) for (const a of g.actions) out.add(a);
  }
  return out;
}

export const grantIds = () => GRANTS.map((g) => g.id);
export const knownGrant = (id) => GRANTS.some((g) => g.id === id);
/* A grant only a director may hold (the `applications` grant, above). */
export const directorsOnlyGrant = (id) => GRANTS.some((g) => g.id === id && g.directors === true);

/* Read the ids somebody actually holds. Stored on the person's profile under one key, so it
   travels with the record and needs no second table.
   TWO READERS HAVE TO NAME IT RATHER THAN INHERIT IT, because `grants` is not a field in
   netlify/lib/fields.mjs and everything that walks the registry steps straight past it:
   adminRosterExport (netlify/actions/people.mjs) puts it on the row it hands back, and
   backupPerson (netlify/actions/content.mjs) puts it in the site backup. Until 16 September
   2026 neither did, so this comment claimed an export that did not carry it and a restore
   revoked every grant on the roster. The downloadable roster CSV still does not have a column
   for it — that file is built from the registry so it stays importable — so "shows it" means
   the exported ROW, and the place a person reads a grant back is the person's own screen. */
export const grantsOf = (person) => {
  const raw = ((person || {}).profile || {}).grants;
  return Array.isArray(raw) ? raw.filter(knownGrant) : [];
};

/* ---------------------------------------------------------------- the load-time refusal
   Called once from api.mjs beside assertTiers. Throws — the backend does not start, the deploy
   does not publish, and the last working version stays up. */
export function assertGrants(routes) {
  const problems = [];
  const seen = new Set();
  for (const g of GRANTS) {
    if (!g.id || !g.label || !g.note) problems.push(`grant "${g.id || "?"}" is missing an id, a label or a note`);
    if (seen.has(g.id)) problems.push(`grant "${g.id}" is declared twice`);
    seen.add(g.id);
    if (!Array.isArray(g.actions) || !g.actions.length) problems.push(`grant "${g.id}" unlocks nothing`);
    for (const a of g.actions || []) {
      const route = routes[a];
      if (!route) { problems.push(`grant "${g.id}" names "${a}", which is not an action`); continue; }
      /* THE ONE THAT MATTERS. */
      if (route.tier === "super") problems.push(`grant "${g.id}" names the super-only action "${a}" — nothing reaches super`);
      if (route.tier === "public" || route.tier === "user")
        problems.push(`grant "${g.id}" names "${a}", which needs no grant (tier ${route.tier})`);
    }
  }
  if (problems.length) {
    throw new Error("grants.mjs refuses to load:\n  · " + problems.join("\n  · "));
  }
  return GRANTS.length;
}
