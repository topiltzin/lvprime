-- Plan registrations and their health questionnaire (specs/019-plans-and-registration).
-- Run in Supabase dashboard -> SQL Editor. Safe to re-run.
-- Then check it with: node --env-file=.env.local server/migrations/020-registrations.js
--
-- Only the API server (SUPABASE_SECRET_KEY, which bypasses RLS) reads or writes this
-- table. RLS is on with no policies, so the publishable key can't reach it. It holds
-- health data: never expose it any other way.

CREATE TABLE IF NOT EXISTS registrations (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                  TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  birth_date            DATE NOT NULL,
  gender                TEXT NOT NULL CHECK (gender IN ('female', 'male', 'other', 'undisclosed')),
  email                 TEXT NOT NULL CHECK (length(email) <= 254 AND email = lower(email)),
  phone                 TEXT NOT NULL CHECK (phone ~ '^\+[0-9]{8,15}$'),
  plan_id               TEXT NOT NULL CHECK (plan_id IN ('essential', 'nutrition', 'premium')),
  price_eur             INTEGER NOT NULL,
  lang                  TEXT NOT NULL CHECK (lang IN ('es', 'en')),
  status                TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'completed')),
  privacy_accepted_at   TIMESTAMPTZ NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  payment_email_at      TIMESTAMPTZ NULL,
  paid_at               TIMESTAMPTZ NULL,
  link_version          INTEGER NOT NULL DEFAULT 1,
  link_expires_at       TIMESTAMPTZ NULL,
  link_email_at         TIMESTAMPTZ NULL,
  parq                  JSONB NULL,
  lifestyle             JSONB NULL,
  questionnaire_version INTEGER NULL,
  parq_flag             BOOLEAN NOT NULL DEFAULT false,
  health_consent_at     TIMESTAMPTZ NULL,
  completed_at          TIMESTAMPTZ NULL
);

-- One unpaid registration per email; a paid client can register again (renewal).
CREATE UNIQUE INDEX IF NOT EXISTS registrations_pending_email_idx
  ON registrations (email) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS registrations_created_idx ON registrations (created_at);

ALTER TABLE registrations ENABLE ROW LEVEL SECURITY;
