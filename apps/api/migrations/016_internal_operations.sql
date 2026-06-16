CREATE TABLE IF NOT EXISTS internal_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NULL REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NULL,
  action TEXT NOT NULL,
  target_entity_type TEXT NOT NULL,
  target_entity_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'not_found', 'empty_result', 'denied_access')),
  result_count INTEGER NULL CHECK (result_count IS NULL OR result_count >= 0),
  request_metadata TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS internal_audit_logs_created_idx
  ON internal_audit_logs (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS internal_audit_logs_target_idx
  ON internal_audit_logs (target_entity_type, target_entity_id, created_at DESC, id DESC);
