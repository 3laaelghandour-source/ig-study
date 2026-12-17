-- Username + password authentication.
-- Safe to run after the original email-based schema or on a fresh database.
ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
UPDATE users
SET username = 'user_' || LEFT(REPLACE(id::text, '-', ''), 10)
WHERE username IS NULL OR BTRIM(username) = '';
ALTER TABLE users ALTER COLUMN username SET NOT NULL;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));

ALTER TABLE invitations ADD COLUMN IF NOT EXISTS username TEXT;
UPDATE invitations
SET username = 'invite_' || LEFT(REPLACE(id::text, '-', ''), 10)
WHERE username IS NULL OR BTRIM(username) = '';
ALTER TABLE invitations ALTER COLUMN username SET NOT NULL;
ALTER TABLE invitations ALTER COLUMN email DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_invitations_pending_username
ON invitations (LOWER(username)) WHERE accepted_at IS NULL;
