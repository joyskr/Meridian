CREATE TABLE publisher_accounts (
 publisher_id TEXT PRIMARY KEY REFERENCES publishers(id),
 email TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('invited','active','suspended','disabled')),
 password_hash TEXT,
 challenge_hash TEXT UNIQUE,
 challenge_expires TIMESTAMPTZ,
 session_hash TEXT UNIQUE,
 session_expires TIMESTAMPTZ,
 last_login TIMESTAMPTZ,
 conversions BOOLEAN NOT NULL DEFAULT TRUE,
 earnings BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX publisher_conversion_history ON conversions(organization_id,publisher_id,finalized_at,id);

CREATE VIEW publisher_approved_conversions AS
 SELECT c.id,c.organization_id,c.publisher_id,c.offer_id,c.click_id,c.event_type,c.finalized_at,c.publisher_payout
 FROM conversions c LEFT JOIN traffic_reviews r ON r.conversion_id=c.id
 WHERE c.status='finalized' AND c.conversion_visible_to_publisher=true AND c.postback_eligible=true
 AND (r.state IS NULL OR r.state IN ('watch','released'));

UPDATE publisher_callbacks SET state='held'
 WHERE state IN ('pending','sending','failed') AND conversion_id IN
 (SELECT conversion_id FROM traffic_reviews WHERE state='pending');

UPDATE publisher_callbacks SET state='cancelled'
 WHERE state IN ('pending','sending','failed') AND conversion_id IN
 (SELECT conversion_id FROM traffic_reviews WHERE state='excluded');
