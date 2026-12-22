CREATE TABLE IF NOT EXISTS auth_verification_tokens (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  destination TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_auth_verification_lookup
ON auth_verification_tokens (
  destination,
  purpose,
  expires_at
);
