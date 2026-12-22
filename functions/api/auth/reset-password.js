// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE PASSWORD RESET API
// ============================================

import {
  json,
  generateId,
  hashToken,
  hashPassword,
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isSameOrigin,
  clearSessionCookie
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Password reset service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ REQUEST

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        error: "Invalid request."
      }, 400);
    }

    const email = normalizeEmail(body?.email);

    const newPassword = body?.newPassword;

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // VALIDATE EMAIL

    if (!isValidEmail(email)) {
      return json({
        error: "Invalid email address."
      }, 400);
    }

    // VALIDATE NEW PASSWORD

    if (!isValidPassword(newPassword)) {
      return json({
        error: "Password must contain 8 to 128 characters."
      }, 400);
    }

    // VALIDATE RECOVERY TOKEN

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        error: "Please verify your email first."
      }, 400);
    }

    const tokenHash = await hashToken(
      verificationToken
    );

    // FIND ACCOUNT-BOUND RECOVERY TOKEN

    const verification = await env.DB.prepare(`
      SELECT id, user_id
      FROM auth_verification_tokens
      WHERE token_hash = ?
      AND destination = ?
      AND channel = 'email'
      AND purpose = 'forgot_password'
      AND user_id IS NOT NULL
      AND session_id IS NULL
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      LIMIT 1
    `).bind(
      tokenHash,
      email
    ).first();

    if (!verification) {
      return json({
        error: "Recovery token expired or invalid. Please verify again."
      }, 400);
    }

    // FIND VERIFIED CUSTOMER ACCOUNT

    const user = await env.DB.prepare(`
      SELECT id, password_hash
      FROM users
      WHERE id = ?
      AND email = ?
      AND email_verified = 1
      AND account_status = 'active'
      AND password_hash IS NOT NULL
      LIMIT 1
    `).bind(
      verification.user_id,
      email
    ).first();

    if (!user) {
      return json({
        error: "Unable to reset password."
      }, 400);
    }

    // HASH NEW PASSWORD

    const passwordHash = await hashPassword(
      newPassword
    );

    // ATOMIC PASSWORD RESET

    const results = await env.DB.batch([

      // UPDATE PASSWORD

      env.DB.prepare(`
        UPDATE users
        SET password_hash = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND email = ?
        AND email_verified = 1
        AND account_status = 'active'
        AND password_hash = ?

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND user_id = ?
          AND channel = 'email'
          AND purpose = 'forgot_password'
          AND session_id IS NULL
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        passwordHash,
        user.id,
        email,
        user.password_hash,
        verification.id,
        tokenHash,
        email,
        user.id
      ),

      // REVOKE ALL EXISTING SESSIONS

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
      `).bind(
        user.id,
        user.id,
        passwordHash
      ),

      // INVALIDATE ALL RECOVERY TOKENS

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
      `).bind(
        user.id,
        user.id,
        passwordHash
      ),

      // INVALIDATE OLD RECOVERY OTP CODES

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
      `).bind(
        user.id,
        user.id,
        passwordHash
      ),

      // RECORD SECURITY EVENT

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, ?, 'password_reset_success'
        WHERE EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(
        generateId(),
        user.id,
        user.id,
        passwordHash
      )

    ]);

    // CONFIRM PASSWORD RESET

    if (results[0].meta.changes !== 1) {
      return json({
        error: "Password reset failed. Please verify your email again."
      }, 400);
    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: false,

      message:
        "Password reset successfully. Please log in with your new password."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to reset password. Please try again."

    }, 500);

  }

}

// BLOCK GET REQUESTS

export function onRequestGet() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
