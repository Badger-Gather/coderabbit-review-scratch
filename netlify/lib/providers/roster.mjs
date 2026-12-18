/* The roster provider seam. Both providers expose the same interface, in the Connect
 * contract's shapes (contract v1.3), so callers never learn which provider an instance runs:
 *
 *   accountStatus(db, subjects) -> Promise<record[]>    (a record per known subject)
 *   accountFeed({ sinceEventId, limit }) -> Promise<{ events, health }>
 *   applicantAccount(db, { email, name, pronouns, applicant, profile })
 *     -> Promise<{ outcome: "created" | "existing" | "inactive", person? }>
 *   accountSetupLink(db, subject, returnTo) -> Promise<{ ready?, notOurs?, url? }>
 *   suspendAccounts(subjects) -> Promise<{ updated }>
 *
 * The db handle is the caller's transaction: the standalone provider reads and writes
 * this instance's own tables inside it. Connect's provider ignores it.
 */

import * as connect from "./connect-roster.mjs";
import * as standalone from "./standalone-roster.mjs";
import { providerKind } from "./index.mjs";

const impl = providerKind("roster") === "standalone" ? standalone : connect;

export const accountStatus = impl.accountStatus;
export const accountFeed = impl.accountFeed;
export const applicantAccount = impl.applicantAccount;
export const accountSetupLink = impl.accountSetupLink;
export const suspendAccounts = impl.suspendAccounts;
