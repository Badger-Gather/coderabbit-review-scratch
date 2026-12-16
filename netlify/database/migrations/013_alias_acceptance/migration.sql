-- 013 · A merged account keeps its agreement. DATA-003, 3 September 2026.
--
-- WHAT WAS WRONG. `adminMergePeople` re-points `person_alias` and deletes the absorbed
-- `people` row, and it never touched `acceptances` — which is correct, because that table is
-- append-only and a consent record is not a director's to move. But only ONE of the three
-- readers resolved the alias: `acceptanceIndex()` in netlify/lib/notice.mjs, which is what the
-- director's pane and the acceptances file read. `latestAcceptance()` reads one username, and
-- readSession()'s subquery in netlify/lib/auth.mjs joins on `s.username` alone. So somebody who
-- agreed under the address that was later absorbed was held at the notice screen for ever by
-- the router's gate, while the pane the director opened said they had agreed.
--
-- WHAT THE FIX IS. From this deploy on, the merge itself copies the newest acceptance forward
-- under the surviving name (carryAcceptancesForward in netlify/lib/notice.mjs, and its twin in
-- the Mock). Every reader is then right without knowing that merges exist, and nothing is added
-- to readSession's query — the one statement on this backend that runs on every authenticated
-- request.
--
-- WHAT THIS FILE IS. The same statement, once, for every merge that ALREADY happened. A fix in
-- the write path repairs the future; the accounts merged before it shipped would have stayed
-- stuck at the notice screen with nothing on the site able to release them. This is the pattern
-- 010_person_area set: a ONE-TIME port of a rule, not a second copy of it in force.
--
-- IT IS SAFE TO REPLAY, and it has to be: netlify/lib/db.mjs runs every migration in order on
-- each cold start of the local rig as well as on deploy. The NOT EXISTS clause is what makes a
-- second run write nothing.
--
-- IT ONLY EVER ADDS. `acceptances` refuses UPDATE, DELETE and TRUNCATE by trigger
-- (008_acceptance), and an INSERT is the only thing this needs. A row is copied only when the
-- surviving account holds nothing at least as recent for that document, so this can never make
-- somebody's agreement older than it was.
--
-- THE COPY CARRIES THE ORIGINAL FACTS — version, text hash, timestamp, address, browser and
-- assent method — so it is a second record of ONE act under the surviving name, not a claim
-- that anybody agreed on the day this ran. The row under the absorbed address stays where it is.

INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method)
SELECT pa.username, src.doc_id, src.version, src.text_sha256, src.accepted_at,
       src.ip, src.user_agent, src.assent_method
  FROM person_alias pa
  JOIN LATERAL (
    SELECT DISTINCT ON (doc_id)
           doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method
      FROM acceptances
     WHERE username = pa.alias
     ORDER BY doc_id, accepted_at DESC, id DESC
  ) src ON TRUE
 WHERE NOT EXISTS (
   SELECT 1 FROM acceptances b
    WHERE b.username = pa.username AND b.doc_id = src.doc_id
      AND b.accepted_at >= src.accepted_at);
