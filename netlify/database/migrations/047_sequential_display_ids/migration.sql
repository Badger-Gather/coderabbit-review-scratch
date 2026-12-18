-- Badger SPILL — sequential display numbers for applicants and outbound mail
-- (Nicholas's notes 2 and 3, 17 November 2026; scheme approved by his vote the same day).
--
-- People found the random IDs (AP-BAJD94ZH, OM-RXC6J9DX4V) impossible to remember or say.
-- Every applicant and every email now also carries a number in the SPILL-ID style —
-- AP-0001…, OM-0001… — allocated from id_sequences ('applicant' / 'outbound') in creation
-- order. The number is the ID people see (behind a "show IDs" checkbox in the portal) and
-- cite; the random IDs stay exactly as they were underneath, because they are load-bearing:
-- outbound_messages.id is the primary key and is printed at the foot of every sent email,
-- quoted back in replies and matched on them, and claimed by the Mail Transport;
-- applicants.ref is the workbook's "Applicant ID", names the Drive upload folders, and is
-- the reference Connect records when it makes an account.
--
-- Existing records are numbered here, oldest first (created_at, then the row's own key as
-- the tiebreak), and each sequence is left pointing past the highest number given out.
-- Safe to run again: only rows still missing a number are numbered, continuing from the
-- highest number already given, and a sequence never rewinds.

INSERT INTO id_sequences (name, format, next_value) VALUES
  ('applicant', 'AP-{0000}', 1),
  ('outbound',  'OM-{0000}', 1)
ON CONFLICT (name) DO NOTHING;

ALTER TABLE applicants ADD COLUMN IF NOT EXISTS display_id TEXT;
ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS display_id TEXT;

WITH base AS (
  SELECT COALESCE(MAX(CAST(SUBSTRING(display_id FROM 4) AS BIGINT)), 0) AS top
    FROM applicants WHERE display_id ~ '^AP-[0-9]+$'
),
numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS n
    FROM applicants WHERE display_id IS NULL
)
UPDATE applicants a
   SET display_id = 'AP-' || LPAD((b.top + n)::text, 4, '0')
  FROM numbered, base b
 WHERE a.id = numbered.id;

WITH base AS (
  SELECT COALESCE(MAX(CAST(SUBSTRING(display_id FROM 4) AS BIGINT)), 0) AS top
    FROM outbound_messages WHERE display_id ~ '^OM-[0-9]+$'
),
numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS n
    FROM outbound_messages WHERE display_id IS NULL
)
UPDATE outbound_messages m
   SET display_id = 'OM-' || LPAD((b.top + n)::text, 4, '0')
  FROM numbered, base b
 WHERE m.id = numbered.id;

CREATE UNIQUE INDEX IF NOT EXISTS applicants_display_id ON applicants (display_id);
CREATE UNIQUE INDEX IF NOT EXISTS outbound_messages_display_id ON outbound_messages (display_id);

UPDATE id_sequences s
   SET next_value = GREATEST(s.next_value,
         (SELECT COALESCE(MAX(CAST(SUBSTRING(display_id FROM 4) AS BIGINT)), 0) + 1
            FROM applicants WHERE display_id ~ '^AP-[0-9]+$')),
       updated_at = NOW()
 WHERE s.name = 'applicant';

UPDATE id_sequences s
   SET next_value = GREATEST(s.next_value,
         (SELECT COALESCE(MAX(CAST(SUBSTRING(display_id FROM 4) AS BIGINT)), 0) + 1
            FROM outbound_messages WHERE display_id ~ '^OM-[0-9]+$')),
       updated_at = NOW()
 WHERE s.name = 'outbound';
