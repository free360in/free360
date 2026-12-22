// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE CHANGE MOBILE NUMBER API
// File: functions/api/auth/change-phone.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  verifyPassword,
  normalizePhone,
  isValidPhone,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

// ============================================
// CHANGE REGISTERED MOBILE NUMBER
// ============================================

export async function onRequestPost({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Mobile number service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ CUSTOMER SESSION

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        error: "Please log in first."
      }, 401);
    }

    const sessionHash = await hashToken(sessionToken);

    // VALIDATE CUSTOMER SESSION

    const user = await env.DB.prepare(`
      SELECT
        users.id,
        users.email,
        users.phone,
        users.password_hash,
        users.phone_verified,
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

    `).bind(sessionHash).first();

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

    const newPhone = normalizePhone(
      body?.newPhone
    );

    const currentPassword =
      body?.currentPassword;

    const verificationToken =
      body?.verificationToken;

    // VALIDATE MOBILE NUMBER

    if (!isValidPhone(newPhone)) {

      return json({

        error: "Please enter a valid 10-digit mobile number."

      }, 400);

    }

    if (
      user.phone &&
      newPhone === normalizePhone(user.phone)
    ) {

      return json({

        error: "New mobile number must be different from your current number."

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

    if (
      typeof verificationToken !== "string" ||
      !/^[a-f0-9]{64}$/.test(verificationToken)
    ) {

      return json({

        error: "Please verify your new mobile number first."

      }, 400);

    }

    // ========================================
    // PASSWORD ATTEMPT RATE LIMIT
    // ========================================

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )

      SELECT ?, ?, 'phone_change_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs

        WHERE user_id = ?
        AND event_type = 'phone_change_attempt'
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

      return json({

        error: "Current password is incorrect."

      }, 400);

    }

    // ========================================
    // VERIFY MOBILE OTP TOKEN
    // ========================================

    const verificationHash = await hashToken(
      verificationToken
    );

    const verification = await env.DB.prepare(`
      SELECT
        id,
        channel

      FROM auth_verification_tokens

      WHERE token_hash = ?
      AND user_id = ?
      AND session_id = ?
      AND destination = ?
      AND purpose = 'change_phone'
      AND channel IN ('sms', 'whatsapp')
      AND consumed_at IS NULL

      AND datetime(expires_at)
          > datetime('now')

      LIMIT 1

    `).bind(
      verificationHash,
      user.id,
      user.session_id,
      newPhone
    ).first();

    if (!verification) {

      return json({

        error: "Mobile verification expired or invalid. Please verify again."

      }, 400);

    }

    // CHECK DUPLICATE MOBILE NUMBER

    const existingUser = await env.DB.prepare(`
      SELECT id

      FROM users

      WHERE phone = ?
      AND id != ?

      LIMIT 1

    `).bind(
      newPhone,
      user.id
    ).first();

    if (existingUser) {

      return json({

        error: "This mobile number cannot be used."

      }, 409);

    }

    // ========================================
    // ATOMIC MOBILE NUMBER UPDATE
    // ========================================

    const changeEventId = generateId();

    const results = await env.DB.batch([

      // RECORD AUTHORIZED CHANGE

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'phone_changed'

        WHERE EXISTS (

          SELECT 1

          FROM users

          INNER JOIN user_sessions
            ON user_sessions.user_id = users.id

          WHERE users.id = ?
          AND users.phone IS ?
          AND users.password_hash = ?
          AND users.account_status = 'active'

          AND user_sessions.id = ?
          AND user_sessions.token_hash = ?
          AND user_sessions.revoked_at IS NULL

          AND datetime(user_sessions.expires_at)
              > datetime('now')

        )

        AND EXISTS (

          SELECT 1

          FROM auth_verification_tokens

          WHERE id = ?
          AND token_hash = ?
          AND user_id = ?
          AND session_id = ?
          AND destination = ?
          AND purpose = 'change_phone'
          AND channel IN ('sms', 'whatsapp')
          AND consumed_at IS NULL

          AND datetime(expires_at)
              > datetime('now')

        )

        AND NOT EXISTS (

          SELECT 1

          FROM users

          WHERE phone = ?
          AND id != ?

        )

      `).bind(
        changeEventId,
        user.id,
        user.id,
        user.phone,
        user.password_hash,
        user.session_id,
        sessionHash,
        verification.id,
        verificationHash,
        user.id,
        user.session_id,
        newPhone,
        newPhone,
        user.id
      ),

      // UPDATE REGISTERED MOBILE NUMBER

      env.DB.prepare(`
        UPDATE users

        SET phone = ?,
            phone_verified = 1,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?
          AND event_type = 'phone_changed'

        )

      `).bind(
        newPhone,
        user.id,
        changeEventId,
        user.id
      ),

      // CONSUME VERIFICATION TOKEN

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND token_hash = ?
        AND consumed_at IS NULL

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?

        )

      `).bind(
        verification.id,
        verificationHash,
        changeEventId,
        user.id
      ),

      // INVALIDATE PREVIOUS MOBILE TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE consumed_at IS NULL

        AND channel IN (
          'sms',
          'mobile',
          'whatsapp'
        )

        AND (
          user_id = ?
          OR destination = ?
          OR destination = ?
        )

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?

        )

      `).bind(
        user.id,
        user.phone,
        newPhone,
        changeEventId,
        user.id
      ),

      // INVALIDATE PREVIOUS MOBILE OTP CODES

      env.DB.prepare(`
        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE consumed_at IS NULL

        AND channel IN (
          'sms',
          'mobile',
          'whatsapp'
        )

        AND (
          user_id = ?
          OR destination = ?
          OR destination = ?
        )

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?

        )

      `).bind(
        user.id,
        user.phone,
        newPhone,
        changeEventId,
        user.id
      ),

      // RESET MOBILE NOTIFICATION PREFERENCES

      env.DB.prepare(`
        UPDATE user_notification_preferences

        SET sms_enabled = 0,
            whatsapp_enabled = 0,
            updated_at = CURRENT_TIMESTAMP

        WHERE user_id = ?

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?

        )

      `).bind(
        user.id,
        changeEventId,
        user.id
      ),

      // REVOKE ALL CUSTOMER SESSIONS

      env.DB.prepare(`
        UPDATE user_sessions

        SET revoked_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND revoked_at IS NULL

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?
          AND user_id = ?

        )

      `).bind(
        user.id,
        changeEventId,
        user.id
      )

    ]);

    // CONFIRM MOBILE NUMBER UPDATE

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1 ||
      results[2].meta.changes !== 1
    ) {

      return json({

        error: "Mobile number could not be changed. Please verify again."

      }, 409);

    }

    // ========================================
    // SUCCESS RESPONSE
    // ========================================

    return json({

      success: true,

      authenticated: false,

      phone: newPhone,

      phoneVerified: true,

      message:
        "Mobile number changed successfully. Please log in again.",

      notifications: {

        smsEnabled: false,

        whatsappEnabled: false

      }

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to change mobile number. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK GET REQUESTS
// ============================================

export function onRequestGet() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
