CREATE TABLE IF NOT EXISTS payout_adjustments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  payout_id TEXT NOT NULL REFERENCES payouts(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES payout_batches(id) ON DELETE CASCADE,
  conversion_id TEXT NOT NULL REFERENCES conversions(id) ON DELETE RESTRICT,
  publisher_id TEXT NOT NULL REFERENCES publishers(id) ON DELETE RESTRICT,
  original_publisher_payout NUMERIC(12, 2) NOT NULL CHECK (original_publisher_payout >= 0),
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('positive', 'negative')),
  adjustment_amount NUMERIC(12, 2) NOT NULL CHECK (adjustment_amount > 0),
  reason TEXT NOT NULL,
  created_by_membership_id TEXT NOT NULL REFERENCES memberships(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payout_adjustments_organization_created_idx
  ON payout_adjustments (organization_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS payout_adjustments_payout_created_idx
  ON payout_adjustments (payout_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS payout_adjustments_batch_created_idx
  ON payout_adjustments (batch_id, created_at ASC, id ASC);
