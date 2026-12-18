-- Badger SPILL — two Response Coordinators, and role permissions a master admin can adjust. 2026-10-09.
--
-- TWO COORDINATORS, NO BACKUP. The owner: "there is not a backup, there is just 2 coordinators". The
-- Backup Response Coordinator role is retired; its intranet label now means Response Coordinator
-- (netlify/lib/roles.mjs). Someone already confirmed (or waiting) as a backup keeps exactly the access
-- they had, as a Response Coordinator. Their backup row is not deleted: it stays, marked revoked, as the
-- record of what was confirmed and by whom. Safe to run again.
INSERT INTO role_confirmations (person_id, role, status, observed_at, decided_by, decided_at, note)
SELECT person_id, 'response_coordinator', status, observed_at, decided_by, decided_at,
       'carried over from Backup Response Coordinator'
  FROM role_confirmations
 WHERE role = 'backup_response_coordinator' AND status IN ('pending', 'confirmed')
ON CONFLICT (person_id, role) DO NOTHING;

UPDATE role_confirmations
   SET status = 'revoked', decided_at = COALESCE(decided_at, NOW()),
       note = 'role retired: now a Response Coordinator'
 WHERE role = 'backup_response_coordinator' AND status <> 'revoked';

-- ROLE PERMISSIONS. What each role can do starts from netlify/lib/roles.mjs. A master admin can give a
-- role more or take some away (Operations › Roles & Permissions); the change is one versioned setting,
-- with its author and reason in settings_history like every other setting. The server applies it on
-- every request and refuses any change that would give case content, a SPILLer's identity, flagged
-- SPILLs or identity purging to a role SPILL does not confirm itself (netlify/lib/permissions.mjs).
-- Empty means every role is as written in roles.mjs.
INSERT INTO settings (key, value) VALUES ('roles.permissions', '{}'::jsonb) ON CONFLICT (key) DO NOTHING;
