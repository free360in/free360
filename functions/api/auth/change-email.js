// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE CHANGE EMAIL API
// File: functions/api/auth/change-email.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Email change service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ CURRENT SESSION

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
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
        error: "Session expired. Please log in again."
      }, 401, {
        "Set-Cookie": clearSessionCookie()
      });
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

    const newEmail = normalizeEmail(body?.newEmail);

    const currentPassword = body?.currentPassword;

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // VALIDATE NEW EMAIL

    if (!isValidEmail(newEmail)) {
      return json({
        error: "Please enter a valid new email address."
      }, 400);
    }

    if (newEmail === user.email) {
      return json({
        error: "New email must be different from your current email."
      }, 400);
    }

    // REQUIRE CURRENT PASSWORD

    if (!user.password_hash) {
      return json({
        error: "Additional identity verification is required."
      }, 400);
    }

    if (
      typeof currentPassword !== "string" ||
      currentPassword.length < 8 ||
      currentPassword.length > 128
    ) {
      return json({
        error: "Please enter your current password."
      }, 400);
    }

    // VALIDATE VERIFICATION TOKEN

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        error: "Please verify your new email address first."
      }, 400);
    }

    const verificationHash = await hashToken(
      verificationToken
    );

    // ATOMIC ATTEMPT LIMIT

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )
      SELECT ?, ?, 'email_change_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'email_change_attempt'
        AND created_at >= datetime(
          'now', '-15 minutes'
        )
      ) < 5
    `).bind(
      generateId(),
      user.id,
      user.id
    ).run();

    if (attempt.meta.changes !== 1) {
      return json({
        error: "Too many attempts. Please try again later."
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
      return json({
        error: "Current password is incorrect."
      }, 400);
    }

    // VERIFY NEW EMAIL TOKEN
    // TOKEN MUST BELONG TO CURRENT USER AND SESSION

    const verification = await env.DB.prepare(`
      SELECT id

      FROM auth_verification_tokens

      WHERE token_hash = ?
      AND destination = ?
      AND channel = 'email'
      AND purpose = 'change_email'
      AND user_id = ?
      AND session_id = ?
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')

      LIMIT 1
    `).bind(
      verificationHash,
      newEmail,
      user.id,
      user.session_id
    ).first();

    if (!verification) {
      return json({
        error: "Email verification expired or invalid."
      }, 400);
    }

    // CHECK EMAIL AVAILABILITY

    const existingUser = await env.DB.prepare(`
      SELECT id
      FROM users
      WHERE email = ?
      AND id != ?
      LIMIT 1
    `).bind(
      newEmail,
      user.id
    ).first();

    if (existingUser) {
      return json({
        error: "This email address cannot be used."
      }, 409);
    }

    // ATOMIC EMAIL CHANGE

    const results = await env.DB.batch([

      // UPDATE VERIFIED EMAIL

      env.DB.prepare(`
        UPDATE users

        SET email = ?,
            email_verified = 1,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND email IS ?
        AND password_hash = ?
        AND account_status = 'active'

        AND NOT EXISTS (
          SELECT 1
          FROM users AS other_user
          WHERE other_user.email = ?
          AND other_user.id != ?
        )

        AND EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
          AND token_hash = ?
          AND revoked_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND destination = ?
          AND channel = 'email'
          AND purpose = 'change_email'
          AND user_id = ?
          AND session_id = ?
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        newEmail,
        user.id,
        user.email,
        user.password_hash,
        newEmail,
        user.id,
        user.session_id,
        user.id,
        tokenHash,
        verification.id,
        verificationHash,
        newEmail,
        user.id,
        user.session_id
      ),

      // CONSUME EMAIL CHANGE TOKEN

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND token_hash = ?
        AND consumed_at IS NULL

        AND changes() = 1
      `).bind(
        verification.id,
        verificationHash
      ),

      // INVALIDATE OLD AND NEW EMAIL TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE channel = 'email'
        AND destination IN (?, ?)
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens AS used_token
          INNER JOIN users
            ON users.id = used_token.user_id
          WHERE used_token.id = ?
          AND used_token.consumed_at IS NOT NULL
          AND users.id = ?
          AND users.email = ?
        )
      `).bind(
        user.email,
        newEmail,
        verification.id,
        user.id,
        newEmail
      ),

      // INVALIDATE OLD EMAIL OTP CODES

      env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE channel = 'email'
        AND destination IN (?, ?)
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens AS used_token
          INNER JOIN users
            ON users.id = used_token.user_id
          WHERE used_token.id = ?
          AND used_token.consumed_at IS NOT NULL
          AND users.id = ?
          AND users.email = ?
        )
      `).bind(
        user.email,
        newEmail,
        verification.id,
        user.id,
        newEmail
      ),

      // REVOKE ALL CUSTOMER SESSIONS

      env.DB.prepare(`
        UPDATE user_sessions
        SET revoked_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND revoked_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens AS used_token
          INNER JOIN users
            ON users.id = used_token.user_id
          WHERE used_token.id = ?
          AND used_token.consumed_at IS NOT NULL
          AND users.id = ?
          AND users.email = ?
        )
      `).bind(
        user.id,
        verification.id,
        user.id,
        newEmail
      ),

      // RECORD SECURITY EVENT

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'email_changed'

        WHERE EXISTS (
          SELECT 1
          FROM auth_verification_tokens AS used_token
          INNER JOIN users
            ON users.id = used_token.user_id
          WHERE used_token.id = ?
          AND used_token.consumed_at IS NOT NULL
          AND users.id = ?
          AND users.email = ?
        )
      `).bind(
        generateId(),
        user.id,
        verification.id,
        user.id,
        newEmail
      )

    ]);

    // CONFIRM EMAIL CHANGE

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        error: "Email could not be changed. Please verify again."
      }, 409);
    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: false,

      email: newEmail,

      emailVerified: true,

      message:
        "Email changed successfully. Please log in with your new email address."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to change email address. Please try again."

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
