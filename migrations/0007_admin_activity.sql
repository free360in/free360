CREATE TABLE IF NOT EXISTS admin_activity_events (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('registration', 'login')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  admin_read_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_unread
  ON admin_activity_events(admin_read_at, created_at);

CREATE INDEX IF NOT EXISTS idx_admin_activity_user_event
  ON admin_activity_events(user_id, event_type, created_at);