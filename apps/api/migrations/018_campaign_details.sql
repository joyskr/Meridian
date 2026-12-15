ALTER TABLE advertisers ADD COLUMN billing_contact TEXT;
ALTER TABLE advertisers ADD COLUMN billing_email TEXT;
ALTER TABLE advertisers ADD COLUMN monthly_budget NUMERIC(12,2) CHECK (monthly_budget >= 0);

ALTER TABLE publishers ADD COLUMN country TEXT;
ALTER TABLE publishers ADD COLUMN timezone TEXT;

ALTER TABLE offers ADD COLUMN category TEXT;
ALTER TABLE offers ADD COLUMN goal_type TEXT;
ALTER TABLE offers ADD COLUMN external_source TEXT;
ALTER TABLE offers ADD COLUMN external_campaign_id TEXT;
ALTER TABLE offers ADD COLUMN preview_url TEXT;
ALTER TABLE offers ADD COLUMN traffic_restrictions TEXT;
