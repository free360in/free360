// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE CHANGE PASSWORD API
// File: functions/api/auth/change-password.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  hashPassword,
  verifyPassword,
  isValidPassword,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        success: false,
        error: "Account service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // READ SESSION COOKIE

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        success: false,
        error: "Please log in first."
      }, 401);
    }

    const tokenHash = await hashToken(sessionToken);

    // VALIDATE CUSTOMER SESSION

    const user = await env.DB.prepare(`
      SELECT
        users.id,
        users.email,
        users.password_hash,
        user_sessions.id AS session_id

      FROM user_sessions

      INNER JOIN users
        ON users.id = user_sessions.user_id

      WHERE user_sessions.token_hash = ?
      AND user_sessions.revoked_at IS NULL
      AND datetime(user_sessions.expires_at)
          > datetime('now')
      AND users.account_status = 'active'

      LIMIT 1
    `).bind(tokenHash).first();

    if (!user) {
      return json({
        success: false,
        error: "Session expired. Please log in again."
      }, 401, {
        "Set-Cookie": clearSessionCookie()
      });
    }

    // CHECK EXISTING PASSWORD

    if (!user.password_hash) {
      return json({
        success: false,
        error: "No password is configured for this account."
      }, 400);
    }

    // READ REQUEST BODY

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const currentPassword = body?.currentPassword;
    const newPassword = body?.newPassword;

    // VALIDATE PASSWORDS

    if (!isValidPassword(currentPassword)) {
      return json({
        success: false,
        error: "Please enter your current password."
      }, 400);
    }

    if (!isValidPassword(newPassword)) {
      return json({
        success: false,
        error: "New password must contain 8 to 128 characters."
      }, 400);
    }

    if (currentPassword === newPassword) {
      return json({
        success: false,
        error: "New password must be different from your current password."
      }, 400);
    }

    // ATOMIC PASSWORD ATTEMPT LIMIT
    // MAXIMUM 5 ATTEMPTS PER 15 MINUTES

    const attemptId = generateId();

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )

      SELECT ?, ?, 'password_change_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'password_change_attempt'
        AND created_at >= datetime('now', '-15 minutes')
      ) < 5

      AND EXISTS (
        SELECT 1
        FROM user_sessions
        INNER JOIN users
          ON users.id = user_sessions.user_id

        WHERE user_sessions.id = ?
        AND user_sessions.user_id = ?
        AND user_sessions.token_hash = ?
        AND user_sessions.revoked_at IS NULL
        AND datetime(user_sessions.expires_at)
            > datetime('now')
        AND users.account_status = 'active'
        AND users.password_hash = ?
      )
    `).bind(
      attemptId,
      user.id,
      user.id,
      user.session_id,
      user.id,
      tokenHash,
      user.password_hash
    ).run();

    if (attempt.meta.changes !== 1) {

      const activeSession = await env.DB.prepare(`
        SELECT user_sessions.id
        FROM user_sessions
        INNER JOIN users
          ON users.id = user_sessions.user_id

        WHERE user_sessions.id = ?
        AND user_sessions.user_id = ?
        AND user_sessions.token_hash = ?
        AND user_sessions.revoked_at IS NULL
        AND datetime(user_sessions.expires_at)
            > datetime('now')
        AND users.account_status = 'active'
        AND users.password_hash = ?

        LIMIT 1
      `).bind(
        user.session_id,
        user.id,
        tokenHash,
        user.password_hash
      ).first();

      if (!activeSession) {
        return json({
          success: false,
          error: "Session expired. Please log in again."
        }, 401, {
          "Set-Cookie": clearSessionCookie()
        });
      }

      return json({
        success: false,
        error: "Too many attempts. Please try again after 15 minutes."
      }, 429, {
        "Retry-After": "900"
      });
    }

    // VERIFY CURRENT PASSWORD

    const passwordValid = await verifyPassword(
      currentPassword,
      user.password_hash
    );

    if (!passwordValid) {

      await env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'password_change_failed'

        WHERE EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
        )
      `).bind(
        generateId(),
        user.id,
        user.id
      ).run();

      return json({
        success: false,
        error: "Current password is incorrect."
      }, 400);
    }

    // HASH NEW PASSWORD

    const newPasswordHash = await hashPassword(
      newPassword
    );

    // ATOMIC PASSWORD CHANGE

    const results = await env.DB.batch([

      // 1. UPDATE CUSTOMER PASSWORD

      env.DB.prepare(`
        UPDATE users

        SET password_hash = ?,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND password_hash = ?
        AND account_status = 'active'

        AND EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
          AND token_hash = ?
          AND revoked_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        newPasswordHash,
        user.id,
        user.password_hash,
        user.session_id,
        user.id,
        tokenHash
      ),

      // 2. REVOKE ALL EXISTING SESSIONS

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
        newPasswordHash
      ),

      // 3. INVALIDATE PASSWORD RECOVERY TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE purpose = 'forgot_password'
        AND consumed_at IS NULL

        AND (
          user_id = ?
          OR (
            user_id IS NULL
            AND channel = 'email'
            AND destination = ?
          )
        )

        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(
        user.id,
        user.email,
        user.id,
        newPasswordHash
      ),

      // 4. INVALIDATE OLD RECOVERY OTP CODES

      env.DB.prepare(`
        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE purpose = 'forgot_password'
        AND consumed_at IS NULL

        AND (
          user_id = ?
          OR (
            user_id IS NULL
            AND channel = 'email'
            AND destination = ?
          )
        )

        AND EXISTS (
          SELECT 1
          FROM users
          WHERE id = ?
          AND password_hash = ?
        )
      `).bind(
        user.id,
        user.email,
        user.id,
        newPasswordHash
      ),

      // 5. INVALIDATE SESSION-BOUND TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND session_id IS NOT NULL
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
        newPasswordHash
      ),

      // 6. INVALIDATE SESSION-BOUND OTP CODES

      env.DB.prepare(`
        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND session_id IS NOT NULL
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
        newPasswordHash
      ),

      // 7. INVALIDATE LEGACY PASSWORD RESET TOKENS

      env.DB.prepare(`
        UPDATE password_resets

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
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
        newPasswordHash
      ),

      // 8. RECORD SECURITY EVENT

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'password_changed'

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
        newPasswordHash
      )

    ]);

    // CONFIRM PASSWORD CHANGE

    if (results[0].meta.changes !== 1) {
      return json({
        success: false,
        error: "Password could not be changed. Please log in again."
      }, 409);
    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: false,

      message:
        "Password changed successfully. Please log in with your new password."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to change password. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK GET REQUESTS
// ============================================

export function onRequestGet() {

  return json({

    success: false,

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
