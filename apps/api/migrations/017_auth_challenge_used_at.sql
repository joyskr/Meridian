ALTER TABLE auth_challenge_tokens
  ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ NULL;

UPDATE auth_challenge_tokens
SET used_at = consumed_at
WHERE used_at IS NULL
  AND consumed_at IS NOT NULL;
