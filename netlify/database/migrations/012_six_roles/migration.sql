-- Badger SPILL — the six SPILL roles. 2026-10-09.
--
-- The owner's rulings: SPILL has exactly six roles, and the intranet holds and sends only their labels
-- (netlify/lib/roles.mjs). Leadership Reviewer and Identity Mapping Purge were permission types, not
-- roles; both now belong to the Associate Director of Badger SPILL, whose leadership review and identity
-- purge still wait for confirmation in SPILL. Someone already confirmed (or waiting) as a Leadership
-- Reviewer keeps that standing as an Associate Director; a purge confirmation alone never made anyone a
-- leadership reviewer, so it carries nothing over. The old rows are not deleted: they stay, marked
-- revoked, as the record of what was confirmed and by whom. Response Coordinator rows are unchanged.
-- Safe to run again.
INSERT INTO role_confirmations (person_id, role, status, observed_at, decided_by, decided_at, note)
SELECT person_id, 'associate_director', status, observed_at, decided_by, decided_at,
       'carried over from Leadership Reviewer'
  FROM role_confirmations
 WHERE role = 'leadership_reviewer' AND status IN ('pending', 'confirmed')
ON CONFLICT (person_id, role) DO NOTHING;

UPDATE role_confirmations
   SET status = 'revoked', decided_at = COALESCE(decided_at, NOW()),
       note = 'role retired: now part of Associate Director of Badger SPILL'
 WHERE role IN ('leadership_reviewer', 'identity_purger') AND status <> 'revoked';
