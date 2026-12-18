/* The Connect roster provider: the original behaviour, unchanged. The roster — who exists,
 * their SPILL roles, whether they are active — is Connect's, read over the signed
 * server-to-server contract (lib/intranet.mjs, contract v1.3), and people.mjs applies what
 * it sends. SPILL-side suspensions are pushed back the same way. The db handle the seam
 * passes is the caller's transaction, which only the standalone provider needs. */

import { accountStatus as status, accountFeed, applicantAccount as applicant, accountSetupLink as setupLink, suspendAccounts } from "../intranet.mjs";

export const accountStatus = (_db, subjects) => status(subjects);
export { accountFeed, suspendAccounts };
export const applicantAccount = (_db, args) => applicant(args);
export const accountSetupLink = (_db, subject, returnTo) => setupLink(subject, returnTo);
