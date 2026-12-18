CREATE TABLE fraud_policies (
 organization_id TEXT PRIMARY KEY REFERENCES organizations(id),
 settings JSONB NOT NULL DEFAULT '{}',
 version INTEGER NOT NULL DEFAULT 1,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE fraud_blocks (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 kind TEXT NOT NULL CHECK(kind IN ('ip','source')),
 fingerprint TEXT NOT NULL,
 value TEXT,
 label TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(organization_id,kind,fingerprint)
);
ALTER TABLE clicks ADD COLUMN fraud_ip_hash TEXT;
ALTER TABLE conversions ADD COLUMN fraud_assessment JSONB;
ALTER TABLE traffic_reviews ADD COLUMN risk_score INTEGER;
ALTER TABLE traffic_reviews ADD COLUMN policy_version INTEGER;
ALTER TABLE traffic_reviews ADD COLUMN evidence JSONB;
ALTER TABLE clicks ADD COLUMN fraud_click_snapshot JSONB;
CREATE INDEX fraud_click_event_lookup ON conversions(organization_id,click_id,event_type,status);
CREATE INDEX fraud_denials_window ON tracking_denials(organization_id,created_at);
