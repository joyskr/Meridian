CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'suspended', 'cancelled', 'expired')),
  trial_starts_at TIMESTAMPTZ NULL,
  trial_ends_at TIMESTAMPTZ NULL,
  current_period_starts_at TIMESTAMPTZ NULL,
  current_period_ends_at TIMESTAMPTZ NULL,
  suspended_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL,
  expired_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS subscriptions_plan_idx
  ON subscriptions (plan_id);

CREATE INDEX IF NOT EXISTS subscriptions_status_idx
  ON subscriptions (status, organization_id);

INSERT INTO plans (id, code, name, description, status)
VALUES
  ('pln_agency_starter', 'agency_starter', 'Agency Starter', 'Default active plan for Meridian MVP organizations.', 'active'),
  ('pln_agency_growth', 'agency_growth', 'Agency Growth', 'Expanded active plan for platform-admin subscription changes.', 'active'),
  ('pln_agency_legacy', 'agency_legacy', 'Agency Legacy', 'Archived historical plan retained for historical references.', 'archived')
ON CONFLICT (id) DO NOTHING;
