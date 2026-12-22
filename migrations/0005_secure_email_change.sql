-- ============================================
-- FREE360 CUSTOMER ACCOUNT SYSTEM V1
-- MIGRATION 0005
-- SECURE EMAIL CHANGE
-- ============================================

-- ADD CUSTOMER ASSOCIATION TO VERIFICATION TOKENS

ALTER TABLE auth_verification_tokens
ADD COLUMN user_id TEXT
REFERENCES users(id)
ON DELETE CASCADE;


-- ADD SESSION ASSOCIATION TO VERIFICATION TOKENS

ALTER TABLE auth_verification_tokens
ADD COLUMN session_id TEXT
REFERENCES user_sessions(id)
ON DELETE CASCADE;


-- ADD SESSION ASSOCIATION TO OTP VERIFICATIONS

ALTER TABLE otp_verifications
ADD COLUMN session_id TEXT
REFERENCES user_sessions(id)
ON DELETE CASCADE;


-- VERIFICATION TOKEN CUSTOMER INDEX

CREATE INDEX IF NOT EXISTS
idx_auth_verification_user
ON auth_verification_tokens(user_id);


-- VERIFICATION TOKEN SESSION INDEX

CREATE INDEX IF NOT EXISTS
idx_auth_verification_session
ON auth_verification_tokens(session_id);


-- SECURE EMAIL CHANGE LOOKUP INDEX

CREATE INDEX IF NOT EXISTS
idx_auth_secure_email_change
ON auth_verification_tokens(
    user_id,
    session_id,
    destination,
    purpose,
    expires_at
);


-- OTP SESSION INDEX

CREATE INDEX IF NOT EXISTS
idx_otp_session
ON otp_verifications(session_id);


-- SECURE OTP LOOKUP INDEX

CREATE INDEX IF NOT EXISTS
idx_otp_secure_email_change
ON otp_verifications(
    user_id,
    session_id,
    destination,
    purpose,
    expires_at
);
