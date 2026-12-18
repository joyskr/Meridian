ALTER TABLE publisher_accounts ADD COLUMN payments BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE payout_payment_confirmations (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 batch_id TEXT NOT NULL UNIQUE REFERENCES payout_batches(id),
 payment_date DATE NOT NULL,
 reference TEXT NOT NULL,
 confirmed_by_membership_id TEXT NOT NULL REFERENCES memberships(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE payout_payment_lines (
 payout_id TEXT PRIMARY KEY REFERENCES payouts(id),
 confirmation_id TEXT NOT NULL REFERENCES payout_payment_confirmations(id),
 amount NUMERIC(12,2) NOT NULL CHECK(amount>=0)
);
CREATE INDEX payment_confirmation_organization ON payout_payment_confirmations(organization_id,created_at);

CREATE VIEW publisher_finance_lines AS
 SELECT v.id AS conversion_id,v.organization_id,v.publisher_id,v.offer_id,v.click_id,v.event_type,v.finalized_at,
 p.id AS payout_id,p.batch_id,b.status AS batch_status,b.created_at AS batch_created_at,
 COALESCE(p.publisher_payout,v.publisher_payout) AS original_amount,
 COALESCE(a.delta,0) AS adjustments,
 COALESCE(p.publisher_payout,v.publisher_payout)+COALESCE(a.delta,0) AS net_amount,
 COALESCE(l.amount,0) AS confirmed_amount,
 f.id AS confirmation_id,f.payment_date,f.created_at AS confirmed_at
 FROM publisher_approved_conversions v
 LEFT JOIN payouts p ON p.conversion_id=v.id AND p.organization_id=v.organization_id AND p.publisher_id=v.publisher_id
 LEFT JOIN payout_batches b ON b.id=p.batch_id AND b.organization_id=v.organization_id
 LEFT JOIN (
 SELECT payout_id,organization_id,SUM(CASE WHEN adjustment_type='positive' THEN adjustment_amount ELSE -adjustment_amount END) AS delta
 FROM payout_adjustments GROUP BY payout_id,organization_id
 ) a ON a.payout_id=p.id AND a.organization_id=v.organization_id
 LEFT JOIN payout_payment_confirmations f ON f.batch_id=p.batch_id AND f.organization_id=v.organization_id
 LEFT JOIN payout_payment_lines l ON l.payout_id=p.id AND l.confirmation_id=f.id;
