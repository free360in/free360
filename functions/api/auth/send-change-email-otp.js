// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE EMAIL CHANGE OTP API
// File: functions/api/auth/send-change-email-otp.js
// ============================================

import {
  json,
  generateId,
  generateOTP,
  hashOTP,
  hashToken,
  verifyPassword,
  getOTPExpiry,
  normalizeEmail,
  isValidEmail,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin,
  sendOTPEmail
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (
      !env.DB ||
      !env.RESEND_API_KEY ||
      !env.OTP_SECRET
    ) {
      return json({
        error: "Email verification service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ SESSION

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

    // ATOMIC PASSWORD ATTEMPT LIMIT

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )

      SELECT ?, ?, 'email_change_otp_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'email_change_otp_attempt'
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

    // GENERATE OTP

    const challengeId = generateId();
    const otp = generateOTP();
    const purpose = "change_email";
    const expiresAt = getOTPExpiry();

    const codeMac = await hashOTP(
      env,
      newEmail,
      purpose,
      otp,
      challengeId
    );

    // ATOMIC OTP STORAGE AND RATE LIMITS

    const result = await env.DB.prepare(`
      INSERT INTO otp_verifications (
        id,
        user_id,
        session_id,
        channel,
        destination,
        purpose,
        code_mac,
        attempts,
        expires_at
      )

      SELECT ?, ?, ?, 'email', ?, ?, ?, 0, ?

      WHERE EXISTS (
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

      AND NOT EXISTS (
        SELECT 1
        FROM otp_verifications
        WHERE channel = 'email'
        AND destination = ?
        AND created_at >= datetime(
          'now', '-60 seconds'
        )
      )

      AND NOT EXISTS (
        SELECT 1
        FROM otp_verifications
        WHERE user_id = ?
        AND purpose = 'change_email'
        AND created_at >= datetime(
          'now', '-60 seconds'
        )
      )

      AND (
        SELECT COUNT(*)
        FROM otp_verifications
        WHERE channel = 'email'
        AND destination = ?
        AND created_at >= datetime(
          'now', '-1 hour'
        )
      ) < 5

      AND (
        SELECT COUNT(*)
        FROM otp_verifications
        WHERE user_id = ?
        AND purpose = 'change_email'
        AND created_at >= datetime(
          'now', '-1 hour'
        )
      ) < 5

      AND (
        SELECT COUNT(*)
        FROM otp_verifications
        WHERE channel = 'email'
        AND created_at >= datetime(
          'now', '-1 day'
        )
      ) < 80

    `).bind(
      challengeId,
      user.id,
      user.session_id,
      newEmail,
      purpose,
      codeMac,
      expiresAt,
      user.session_id,
      user.id,
      tokenHash,
      user.password_hash,
      newEmail,
      user.id,
      newEmail,
      user.id
    ).run();

    if (result.meta.changes !== 1) {
      return json({
        error: "OTP request could not be processed. Please wait and try again."
      }, 429, {
        "Retry-After": "60"
      });
    }

    // SEND OTP TO NEW EMAIL

    try {

      await sendOTPEmail(
        env,
        newEmail,
        otp
      );

    } catch {

      await env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(challengeId).run();

      return json({
        error: "Unable to send verification code. Please try again."
      }, 502);

    }

    // INVALIDATE PREVIOUS EMAIL CHANGE OTP

    await env.DB.prepare(`
      UPDATE otp_verifications
      SET consumed_at = CURRENT_TIMESTAMP

      WHERE user_id = ?
      AND session_id = ?
      AND purpose = 'change_email'
      AND channel = 'email'
      AND id != ?
      AND consumed_at IS NULL

      AND created_at <= (
        SELECT created_at
        FROM otp_verifications
        WHERE id = ?
      )

    `).bind(
      user.id,
      user.session_id,
      challengeId,
      challengeId
    ).run();

    // RECORD SECURITY EVENT

    await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )
      VALUES (?, ?, 'email_change_otp_sent')
    `).bind(
      generateId(),
      user.id
    ).run();

    // SUCCESS RESPONSE

    return json({

      success: true,

      message:
        "Verification code sent to your new email address.",

      challengeId,

      expiresIn: 300,

      resendAfter: 60

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to send email verification code. Please try again."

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
