CREATE TABLE fraud_alert_acknowledgements (
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 alert_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(organization_id,alert_id)
);
CREATE INDEX fraud_review_period ON traffic_reviews(organization_id,created_at);
CREATE INDEX fraud_conversion_period ON conversions(organization_id,received_at);
