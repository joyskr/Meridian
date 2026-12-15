ALTER TABLE offer_assignments ADD COLUMN callback_url TEXT;
CREATE TABLE publisher_callbacks (
 conversion_id TEXT PRIMARY KEY REFERENCES conversions(id),
 assignment_id TEXT NOT NULL REFERENCES offer_assignments(id),
 organization_id TEXT NOT NULL REFERENCES organizations(id),
 target TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending',
 attempts INTEGER NOT NULL DEFAULT 0,
 http_status INTEGER,
 next_attempt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX publisher_callbacks_due ON publisher_callbacks(state,next_attempt);
CREATE INDEX publisher_callbacks_history ON publisher_callbacks(assignment_id,created_at);
