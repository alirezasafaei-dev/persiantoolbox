ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

CREATE TABLE IF NOT EXISTS password_resets (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS password_resets_expiry_idx ON password_resets (expires_at);

CREATE TABLE IF NOT EXISTS password_reset_requests (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  created_at bigint NOT NULL,
  available_at bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS password_reset_requests_available_idx
  ON password_reset_requests (available_at);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at bigint;

CREATE TABLE IF NOT EXISTS identity_email_requests (
  id uuid PRIMARY KEY,
  purpose text NOT NULL CHECK (purpose IN ('register', 'change')),
  email text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at bigint NOT NULL,
  available_at bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  CHECK ((purpose = 'register' AND user_id IS NULL) OR (purpose = 'change' AND user_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS identity_email_requests_available_idx
  ON identity_email_requests (available_at);

CREATE TABLE IF NOT EXISTS identity_email_challenges (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  purpose text NOT NULL CHECK (purpose IN ('register', 'change')),
  email text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  expires_at bigint NOT NULL,
  CHECK ((purpose = 'register' AND user_id IS NULL) OR (purpose = 'change' AND user_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS identity_email_challenges_expiry_idx
  ON identity_email_challenges (expires_at);
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_phone text;
CREATE UNIQUE INDEX IF NOT EXISTS users_verified_phone_unique
  ON users (verified_phone) WHERE verified_phone IS NOT NULL;

CREATE TABLE IF NOT EXISTS phone_challenges (
  id uuid PRIMARY KEY,
  purpose text NOT NULL CHECK (purpose IN ('login', 'attach')),
  phone text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  password_hash text,
  code_hash text,
  created_at bigint NOT NULL,
  expires_at bigint NOT NULL,
  available_at bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  delivery_attempts integer NOT NULL DEFAULT 0,
  consumed_at bigint
);
CREATE INDEX IF NOT EXISTS phone_challenges_delivery_idx ON phone_challenges (available_at);
CREATE TABLE IF NOT EXISTS security_email_events (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('password', 'email', 'phone', 'sessions', 'test')),
  requested_by uuid REFERENCES users(id) ON DELETE CASCADE,
  created_at bigint NOT NULL,
  available_at bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  sent_at bigint
);
CREATE INDEX IF NOT EXISTS security_email_events_available_idx ON security_email_events (available_at);
-- This key is used only for one-time gift eligibility. Account identity remains the
-- exact confirmed email and existing subscriptions are never merged or altered.
CREATE OR REPLACE FUNCTION pt_signup_gift_identity(address text) RETURNS text
LANGUAGE SQL IMMUTABLE STRICT AS $$
  SELECT encode(sha256(convert_to(CASE
    WHEN split_part(lower(address), '@', 2) IN ('gmail.com', 'googlemail.com')
      THEN replace(split_part(split_part(lower(address), '@', 1), '+', 1), '.', '') || '@gmail.com'
    ELSE lower(trim(address))
  END, 'UTF8')), 'hex')
$$;

CREATE TABLE IF NOT EXISTS signup_gift_claims (
  identity text PRIMARY KEY,
  claimed_at bigint NOT NULL
);
INSERT INTO signup_gift_claims (identity, claimed_at)
SELECT pt_signup_gift_identity(u.email), MIN(u.created_at)
FROM users u
WHERE EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.plan_id = 'trial')
GROUP BY pt_signup_gift_identity(u.email)
ON CONFLICT DO NOTHING;
