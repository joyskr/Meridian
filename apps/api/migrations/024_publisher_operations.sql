ALTER TABLE publisher_accounts ADD COLUMN manage_postbacks BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE publisher_accounts ADD COLUMN retry_postbacks BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE publisher_accounts ADD COLUMN reports BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE publisher_accounts ADD COLUMN export_reports BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE publishers ADD COLUMN callback_publisher_owned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE publisher_portal_activity (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 publisher_id TEXT NOT NULL REFERENCES publishers(id),
 action TEXT NOT NULL,
 details TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX publisher_activity_history ON publisher_portal_activity(publisher_id,created_at);
