ALTER TABLE offers ADD COLUMN controls JSONB NOT NULL DEFAULT '{}';
ALTER TABLE offer_assignments ADD COLUMN controls JSONB NOT NULL DEFAULT '{}';
ALTER TABLE conversions ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'approved' CHECK(approval_status IN ('pending','approved','rejected'));
ALTER TABLE conversions ADD COLUMN attribution_method TEXT;
ALTER TABLE conversions ADD COLUMN attribution_hours INTEGER;
ALTER TABLE clicks ADD COLUMN device TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE clicks ADD COLUMN operating_system TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE clicks ADD COLUMN country TEXT;
ALTER TABLE clicks ADD COLUMN browser TEXT NOT NULL DEFAULT 'unknown';

CREATE INDEX campaign_capacity ON conversions(offer_id,status,approval_status,received_at);
CREATE INDEX advertiser_capacity ON conversions(advertiser_id,status,approval_status,received_at);
CREATE INDEX attribution_reference_time ON clicks(advertiser_id,attribution_sub1,clicked_at);

CREATE TABLE tracking_denials (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 assignment_id TEXT NOT NULL REFERENCES offer_assignments(id),
 reason TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX tracking_denial_history ON tracking_denials(organization_id,assignment_id,created_at);

CREATE VIEW publisher_approved_conversions_v2 AS
 SELECT c.id,c.organization_id,c.publisher_id,c.offer_id,c.click_id,c.event_type,c.finalized_at,c.publisher_payout
 FROM conversions c LEFT JOIN traffic_reviews r ON r.conversion_id=c.id
 WHERE c.status='finalized' AND c.approval_status='approved' AND c.conversion_visible_to_publisher=true AND c.postback_eligible=true
 AND (r.state IS NULL OR r.state IN ('watch','released'));

CREATE VIEW publisher_finance_lines_v2 AS
 SELECT v.id AS conversion_id,v.organization_id,v.publisher_id,v.offer_id,v.click_id,v.event_type,v.finalized_at,
 p.id AS payout_id,p.batch_id,b.status AS batch_status,b.created_at AS batch_created_at,
 COALESCE(p.publisher_payout,v.publisher_payout) AS original_amount,
 COALESCE(a.delta,0) AS adjustments,
 COALESCE(p.publisher_payout,v.publisher_payout)+COALESCE(a.delta,0) AS net_amount,
 COALESCE(l.amount,0) AS confirmed_amount,
 f.id AS confirmation_id,f.payment_date,f.created_at AS confirmed_at
 FROM publisher_approved_conversions_v2 v
 LEFT JOIN payouts p ON p.conversion_id=v.id AND p.organization_id=v.organization_id AND p.publisher_id=v.publisher_id
 LEFT JOIN payout_batches b ON b.id=p.batch_id AND b.organization_id=v.organization_id
 LEFT JOIN (
 SELECT payout_id,organization_id,SUM(CASE WHEN adjustment_type='positive' THEN adjustment_amount ELSE -adjustment_amount END) AS delta
 FROM payout_adjustments GROUP BY payout_id,organization_id
 ) a ON a.payout_id=p.id AND a.organization_id=v.organization_id
 LEFT JOIN payout_payment_confirmations f ON f.batch_id=p.batch_id AND f.organization_id=v.organization_id
 LEFT JOIN payout_payment_lines l ON l.payout_id=p.id AND l.confirmation_id=f.id;
