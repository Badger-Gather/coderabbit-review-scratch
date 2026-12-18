/* Is testing mode on? Both halves are needed: the deployment allows it (SPILL_TESTING_ALLOWED) and a
 * master admin switched it on (setting testing.enabled). Kept apart from testing.mjs so the mail queue
 * and the public routes can ask without importing the testing tools. */

import { config } from "./config.mjs";
import { getSetting } from "./settings.mjs";

export async function testingOn(db) {
  if (!config().testingAllowed) return false;
  return (await getSetting(db, "testing.enabled", false)) === true;
}

/* The address every link SPILL makes points at, and the intranet sign-in returns to: while testing mode is on,
 * the address being tested (SPILL_TESTING_ORIGIN, the site's own address unless set), whatever
 * SPILL_SITE_ORIGIN says; otherwise SPILL_SITE_ORIGIN. */
export async function siteOrigin(db) {
  return (await testingOn(db)) ? config().testingOrigin : config().siteOrigin;
}
