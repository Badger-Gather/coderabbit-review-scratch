/* Campus roster actions (multi-campus Phase 2, W3): the Membership page's roster tab on a
 * standalone instance. Every action refuses as not set up when the roster is Connect's, so
 * on UW's instance the surface exists in code and nowhere else. Keeping the roster is
 * membership.roster's work, as the roster upload is. */

import * as rosterAdmin from "../lib/domain/roster-admin.mjs";

export const rosterAdminActions = {
  "roster.list": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db }) { rosterAdmin.requireRosterAdmin(); return rosterAdmin.listRoster(db); },
  },
  "roster.add": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { rosterAdmin.requireRosterAdmin(); return rosterAdmin.addPerson(db, principal, body); },
  },
  "roster.setRoles": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { rosterAdmin.requireRosterAdmin(); return rosterAdmin.setRoles(db, principal, body.personId, body.roles); },
  },
  "roster.setActive": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { rosterAdmin.requireRosterAdmin(); return rosterAdmin.setActive(db, principal, body.personId, body.active); },
  },
  "roster.setupLink": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) { rosterAdmin.requireRosterAdmin(); return rosterAdmin.setupLink(db, principal, body.personId); },
  },
};
