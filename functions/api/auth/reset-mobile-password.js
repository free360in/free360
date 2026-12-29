import {
  json,
  generateId,
  hashToken,
  hashPassword,
  normalizePhone,
  isValidPhone,
  isValidPassword,
  isSameOrigin,
  clearSessionCookie
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({ error: "Password reset service unavailable." }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({ error: "Invalid request origin." }, 403);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid request." }, 400);
    }

    const phone = normalizePhone(body?.phone);
    const newPassword = body?.newPassword;
    const verificationToken = String(body?.verificationToken || "").trim();

    if (!isValidPhone(phone)) {
      return json({ error: "Invalid mobile number." }, 400);
    }

    if (!isValidPassword(newPassword)) {
      return json({
        error: "Password must contain 8 to 128 characters."
      }, 400);
    }

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        error: "Please verify your mobile number first."
      }, 400);
    }

    const tokenHash = await hashToken(verificationToken);

    const verification = await env.DB.prepare(`
      SELECT id, user_id
      FROM auth_verification_tokens
      WHERE token_hash = ?
      AND destination = ?
      AND channel = 'mobile'
      AND purpose = 'forgot_password'
      AND user_id IS NOT NULL
      AND session_id IS NULL
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      LIMIT 1
    `).bind(tokenHash, phone).first();

    if (!verification) {
      return json({
        error: "Recovery token expired or invalid. Please verify again."
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT id, password_hash
      FROM users
      WHERE id = ?
      AND phone = ?
      AND phone_verified = 1
      AND account_status = 'active'
      AND password_hash IS NOT NULL
      LIMIT 1
    `).bind(verification.user_id, phone).first();

    if (!user) {
      return json({ error: "Unable to reset password." }, 400);
    }

    const passwordHash = await hashPassword(newPassword);

    const results = await env.DB.batch([
      env.DB.prepare(`
        UPDATE users
        SET password_hash = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND phone = ?
        AND phone_verified = 1
        AND account_status = 'active'
        AND password_hash = ?
        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND user_id = ?
          AND channel = 'mobile'
          AND purpose = 'forgot_password'
          AND session_id IS NULL
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        passwordHash,
        user.id,
        phone,
        user.password_hash,
        verification.id,
        tokenHash,
        phone,
        user.id
      ),

      env.DB.prepare(`
        UPDATE user_sessions
        SET revoked_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
        AND revoked_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(user.id, user.id, passwordHash),

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
        AND purpose = 'forgot_password'
        AND consumed_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(user.id, user.id, passwordHash),

      env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
        AND purpose = 'forgot_password'
        AND consumed_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(user.id, user.id, passwordHash),

      env.DB.prepare(`
        INSERT INTO user_security_logs (id, user_id, event_type)
        SELECT ?, ?, 'password_reset_success'
        WHERE EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(generateId(), user.id, user.id, passwordHash)
    ]);

    if (results[0].meta.changes !== 1) {
      return json({
        error: "Password reset failed. Please verify your mobile number again."
      }, 400);
    }

    return json({
      success: true,
      authenticated: false,
      message: "Password reset successfully. Please log in with your new password."
    }, 200, {
      "Set-Cookie": clearSessionCookie()
    });
  } catch {
    return json({
      success: false,
      error: "Unable to reset password. Please try again."
    }, 500);
  }
}

export function onRequestGet() {
  return json({ error: "Method not allowed." }, 405, {
    "Allow": "POST"
  });
}
