/* POST /api, POST /api/service and the public GET routes — one function, routed by
 * netlify/lib/router.mjs. Domain modules are imported for their mail hooks. */

import "../lib/domain/assignments.mjs";
import "../lib/domain/packages.mjs";
import "../lib/domain/practice.mjs";
import "../lib/domain/applicants.mjs";
import "../lib/domain/claim-reminders.mjs";
import { handle } from "../lib/router.mjs";

export default async (req, context) => handle(req, context);

export const config = {
  path: ["/api", "/api/*"],
  // Netlify's edge refuses a flood before this function runs or the database wakes. It stays looser than
  // netlify/lib/ratelimit.mjs › LIMITS["api.ip"] over the same window, so it only refuses traffic SPILL would refuse
  // anyway (test/rate-rule.test.mjs). Netlify allows at most a 180-second window; a refused request gets Netlify's 429.
  rateLimit: { windowLimit: 1500, windowSize: 180, aggregateBy: ["ip", "domain"] },
};
