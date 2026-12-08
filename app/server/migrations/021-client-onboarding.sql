-- New-client onboarding form (specs/020-client-onboarding-form).
-- Run in Supabase dashboard -> SQL Editor. Safe to re-run.
-- Then check it with: node --env-file=.env.local server/migrations/021-client-onboarding.js
--
-- Holds health data. Only the API server (SUPABASE_SECRET_KEY) reads or writes it: RLS is
-- on with no policies, so the publishable key can't reach it.
-- A row with completed_at NULL means the client still owes the form; no row, never asked.

CREATE TABLE IF NOT EXISTS client_onboarding (
  customer_slug VARCHAR(255) PRIMARY KEY REFERENCES customers (slug) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at  TIMESTAMPTZ NULL,
  version       INTEGER NULL,
  lang          TEXT NULL CHECK (lang IN ('es', 'en')),
  answers       JSONB NULL,
  parq_flag     BOOLEAN NOT NULL DEFAULT false,
  consent_at    TIMESTAMPTZ NULL,
  coach_notes   TEXT NULL
);

ALTER TABLE client_onboarding ENABLE ROW LEVEL SECURITY;

-- Which client a registration was turned into.
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS client_slug VARCHAR(255) NULL;
