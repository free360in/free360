-- FREE360 account performance indexes
-- Additive only: no data or account settings are changed.

CREATE INDEX IF NOT EXISTS idx_orders_user_created_at
ON orders(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
ON order_items(order_id);

CREATE INDEX IF NOT EXISTS idx_user_security_logs_user_created_at
ON user_security_logs(user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
ON user_sessions(user_id, revoked_at, expires_at);
