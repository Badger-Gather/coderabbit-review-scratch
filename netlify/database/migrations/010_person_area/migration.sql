-- 010 · Which area a person may edit, said explicitly instead of guessed from a roster cell.
--
-- S2, 11 August 2026. Before this, the `area` tier — the one thing a director-tier account may
-- do inside its own directorate and nowhere else — resolved from `profile.directorate`, a plain
-- free-text roster field, by SUBSTRING match. `adminSavePerson` is tier `admin` and iterates
-- FIELDS skipping only `f.core`, and `directorate` is `tone: "role"`, not core. So any director
-- could write their own directorate and then edit any directorate's page, and because the match
-- was a substring, ANY string containing "exec" was enough. The same route existed through a
-- two-column roster CSV. Proved on the running router before this migration was written.
--
-- The fix is not a stricter string test. It is that a permission stops living in a field the
-- people it governs may write: `profile.area` holds one of the five ids in AREA_IDS
-- (netlify/lib/store.mjs) and is written by exactly one action, `adminSetPersonArea`, tier
-- super. `directorate` keeps doing what it always did — it is what a roster says somebody's
-- directorate is called, and it is display data.
--
-- THIS BLOCK IS THE MIGRATION AND IS NOT A SECOND COPY OF THE OLD RULE.
-- It is a ONE-TIME port of the substring rule, run once, so that nobody loses access on the day
-- the rule changes: everybody who resolved to an area yesterday resolves to the same area
-- today, and from now on the only way that value moves is a super admin changing it. The order
-- of the WHEN branches is the order the old function tested in, and it is load-bearing — a
-- string containing both "programs" and "exec" resolved to programs, and must keep doing so.
--
-- WHO IT AFFECTS: every person whose `profile.directorate` matched one of these patterns,
-- whatever their tier. Directors are the ones who had access to lose; members are migrated too,
-- because the same value is what `appliesTo()` in netlify/actions/training.mjs uses to decide
-- whether a requirement assigned to an area applies to somebody, and leaving members out would
-- have quietly unassigned area-scoped training from everybody on the roster.
--
-- IDEMPOTENT. It only fills a row that has no `area` yet, so replaying it (the local rig replays
-- every migration on every cold start) never overwrites a super admin's later decision.

UPDATE people
   SET profile = profile || jsonb_build_object('area',
         CASE
           WHEN LOWER(profile->>'directorate') LIKE '%wellness%'
             OR LOWER(profile->>'directorate') LIKE '%w&s%'          THEN 'wellness'
           WHEN LOWER(profile->>'directorate') LIKE '%engagement%'
             OR LOWER(profile->>'directorate') LIKE '%communication%'
             OR LOWER(profile->>'directorate') LIKE '%technical%'    THEN 'engagement'
           WHEN LOWER(profile->>'directorate') LIKE '%program%'
             OR LOWER(profile->>'directorate') LIKE '%workshop%'
             OR LOWER(profile->>'directorate') LIKE '%craft%'        THEN 'programs'
           WHEN LOWER(profile->>'directorate') LIKE '%business%'
             OR LOWER(profile->>'directorate') LIKE '%operation%'
             OR LOWER(profile->>'directorate') LIKE '%financ%'       THEN 'business'
           WHEN LOWER(profile->>'directorate') LIKE '%exec%'         THEN 'executive'
         END)
 WHERE profile->>'area' IS NULL
   AND COALESCE(profile->>'directorate', '') <> ''
   AND (
        LOWER(profile->>'directorate') LIKE '%wellness%'   OR LOWER(profile->>'directorate') LIKE '%w&s%'
     OR LOWER(profile->>'directorate') LIKE '%engagement%' OR LOWER(profile->>'directorate') LIKE '%communication%'
     OR LOWER(profile->>'directorate') LIKE '%technical%'  OR LOWER(profile->>'directorate') LIKE '%program%'
     OR LOWER(profile->>'directorate') LIKE '%workshop%'   OR LOWER(profile->>'directorate') LIKE '%craft%'
     OR LOWER(profile->>'directorate') LIKE '%business%'   OR LOWER(profile->>'directorate') LIKE '%operation%'
     OR LOWER(profile->>'directorate') LIKE '%financ%'     OR LOWER(profile->>'directorate') LIKE '%exec%'
   );
