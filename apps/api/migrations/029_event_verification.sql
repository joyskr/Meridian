ALTER TABLE offers ADD COLUMN verification_rules JSONB NOT NULL DEFAULT '{}';
ALTER TABLE offers ADD COLUMN verification_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversions ADD COLUMN verification_payload JSONB NOT NULL DEFAULT '{}';
ALTER TABLE conversions ADD COLUMN verification_requirement JSONB;
ALTER TABLE conversions ADD COLUMN verification_initialized BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE conversions ADD COLUMN verification_state TEXT NOT NULL DEFAULT 'not_required' CHECK(verification_state IN ('not_required','pending','verified','rejected','mismatch'));
ALTER TABLE conversions ADD COLUMN verification_result JSONB;
CREATE TABLE advertiser_receipts (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 advertiser_id TEXT NOT NULL REFERENCES advertisers(id),
 external_event_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 click_id TEXT NOT NULL REFERENCES clicks(id),
 decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
 transaction_amount NUMERIC(18,2),
 currency TEXT,
 play_seconds INTEGER,
 video_seconds INTEGER,
 reference TEXT NOT NULL,
 imported_by TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(advertiser_id,external_event_id,event_type)
);
CREATE INDEX verification_queue ON conversions(organization_id,verification_state,received_at);

CREATE VIEW publisher_approved_conversions_v3 AS
 SELECT c.id,c.organization_id,c.publisher_id,c.offer_id,c.click_id,c.event_type,c.finalized_at,c.publisher_payout
 FROM conversions c LEFT JOIN traffic_reviews r ON r.conversion_id=c.id
 WHERE c.status='finalized' AND c.approval_status='approved' AND c.verification_state IN ('not_required','verified') AND c.conversion_visible_to_publisher=true AND c.postback_eligible=true
 AND (r.state IS NULL OR r.state IN ('watch','released'));

CREATE VIEW publisher_finance_lines_v3 AS
 SELECT v.id AS conversion_id,v.organization_id,v.publisher_id,v.offer_id,v.click_id,v.event_type,v.finalized_at,
 p.id AS payout_id,p.batch_id,b.status AS batch_status,b.created_at AS batch_created_at,
 COALESCE(p.publisher_payout,v.publisher_payout) AS original_amount,
 COALESCE(a.delta,0) AS adjustments,
 COALESCE(p.publisher_payout,v.publisher_payout)+COALESCE(a.delta,0) AS net_amount,
 COALESCE(l.amount,0) AS confirmed_amount,
 f.id AS confirmation_id,f.payment_date,f.created_at AS confirmed_at
 FROM publisher_approved_conversions_v3 v
 LEFT JOIN payouts p ON p.conversion_id=v.id AND p.organization_id=v.organization_id AND p.publisher_id=v.publisher_id
 LEFT JOIN payout_batches b ON b.id=p.batch_id AND b.organization_id=v.organization_id
 LEFT JOIN (
 SELECT payout_id,organization_id,SUM(CASE WHEN adjustment_type='positive' THEN adjustment_amount ELSE -adjustment_amount END) AS delta
 FROM payout_adjustments GROUP BY payout_id,organization_id
 ) a ON a.payout_id=p.id AND a.organization_id=v.organization_id
 LEFT JOIN payout_payment_confirmations f ON f.batch_id=p.batch_id AND f.organization_id=v.organization_id
 LEFT JOIN payout_payment_lines l ON l.payout_id=p.id AND l.confirmation_id=f.id;
