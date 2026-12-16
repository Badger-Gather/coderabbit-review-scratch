-- 006 · Where a sign-in came from, recorded by the server.
--
-- Nicholas, 3 August 2026: "one thing the sign in log location tracking doesn't work."
--
-- He was right, and the cause was here rather than on the screen. The sign-in pane has always
-- drawn a "Where" column; `netlify/actions/people.mjs` filled it with `country: "", region: "",
-- city: ""` — three hardcoded constants — because this table had nowhere to put anything else.
-- `logSignin()` wrote username, ok, note and ip and nothing more. The demo Mock, meanwhile,
-- stored the browser's own answer, so the preview showed Madison, Wisconsin and the deployed
-- site showed "Unknown" for every row that has ever existed. That gap is why it looked done.
--
-- WHERE THE VALUES COME FROM NOW: `context.geo`, the second argument Netlify hands a v2
-- function. It is resolved at the edge, before the request reaches this code. No outside
-- service is called, nothing is billed per lookup, and there is nothing for a member's browser
-- to block or refuse — which the previous client-side lookup (ipapi.co, still present as the
-- fallback the US-only refusal uses when the server has no answer) could all do.
--
-- WHY NOT NULL DEFAULT '' RATHER THAN NULLABLE. Every existing row predates this column, and
-- the honest reading of those rows is "nobody recorded it", which is what an empty string says
-- here — `ip` and `note` on this same table already use exactly that convention. NULL would
-- mean the same thing while forcing every reader to handle a third case; the screen renders an
-- empty location as "Unknown" and does not have to know which kind of nothing it was.
--
-- Rows written before this migration therefore stay "Unknown" for ever. That is not a defect
-- to be backfilled: the address they came from was never geolocated, and inventing a location
-- for an audit row is worse than admitting there is none.
--
-- IF ADD COLUMN IF NOT EXISTS: this file runs on every cold start of the local rig (see
-- netlify/lib/db.mjs) as well as on deploy, so it has to be repeatable.

ALTER TABLE signins ADD COLUMN IF NOT EXISTS city    TEXT NOT NULL DEFAULT '';
ALTER TABLE signins ADD COLUMN IF NOT EXISTS region  TEXT NOT NULL DEFAULT '';
ALTER TABLE signins ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT '';
