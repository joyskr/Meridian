CREATE TABLE advertiser_integrations (
 advertiser_id TEXT PRIMARY KEY REFERENCES advertisers(id),
 mode TEXT NOT NULL DEFAULT 'api_key',
 credential TEXT,
 enabled BOOLEAN NOT NULL DEFAULT TRUE,
 allowed_ips TEXT NOT NULL DEFAULT '',
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE postback_nonces (
 advertiser_id TEXT NOT NULL REFERENCES advertisers(id),
 nonce TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(advertiser_id,nonce)
);
CREATE INDEX nonce_age ON postback_nonces(created_at);
CREATE TABLE postback_logs (
 advertiser_id TEXT NOT NULL REFERENCES advertisers(id),
 outcome TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX postback_history ON postback_logs(advertiser_id,created_at);
CREATE INDEX postback_age ON postback_logs(created_at);
ALTER TABLE publishers ADD COLUMN callback_url TEXT;
ALTER TABLE publishers ADD COLUMN callback_method TEXT NOT NULL DEFAULT 'GET';
ALTER TABLE publishers ADD COLUMN callback_auth TEXT;
ALTER TABLE offer_assignments ADD COLUMN callback_mode TEXT NOT NULL DEFAULT 'inherit';
ALTER TABLE offer_assignments ADD COLUMN callback_method TEXT NOT NULL DEFAULT 'GET';
UPDATE offer_assignments SET callback_mode='custom' WHERE callback_url IS NOT NULL;
ALTER TABLE publisher_callbacks ADD COLUMN method TEXT NOT NULL DEFAULT 'GET';
ALTER TABLE publisher_callbacks ADD COLUMN auth TEXT;
ALTER TABLE publisher_callbacks ADD COLUMN inherited BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE publisher_callbacks ADD COLUMN template TEXT;
