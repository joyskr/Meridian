ALTER TABLE clicks ADD COLUMN risk_flags TEXT;
CREATE INDEX click_burst_lookup ON clicks(organization_id,offer_assignment_id,request_ip_hash,clicked_at);
CREATE INDEX flagged_click_history ON clicks(organization_id,clicked_at) WHERE risk_flags IS NOT NULL;
CREATE INDEX conversion_rate_lookup ON conversions(organization_id,offer_assignment_id,event_type,click_id,status);
CREATE TABLE traffic_reviews (
 conversion_id TEXT PRIMARY KEY REFERENCES conversions(id),
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 signals TEXT NOT NULL,
 latency_ms BIGINT NOT NULL,
 clicks INTEGER NOT NULL,
 converted INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('watch','pending','released','excluded')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 reviewer_id TEXT,
 reviewed_at TIMESTAMPTZ,
 note TEXT
);
CREATE INDEX traffic_review_queue ON traffic_reviews(organization_id,state,created_at);
