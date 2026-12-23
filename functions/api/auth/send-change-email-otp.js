// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE EMAIL CHANGE OTP API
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
  isValidPassword,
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
        success: false,
        error: "Email verification service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // READ CURRENT SESSION

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        success: false,
        error: "Please log in first."
      }, 401);
    }

    const sessionHash = await hashToken(sessionToken);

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
    `).bind(sessionHash).first();

    if (!user) {
      return json({
        success: false,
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
        success: false,
        error: "Invalid request."
      }, 400);
    }

    const newEmail = normalizeEmail(body?.newEmail);
    const currentPassword = body?.currentPassword;

    // VALIDATE NEW EMAIL

    if (!isValidEmail(newEmail)) {
      return json({
        success: false,
        error: "Please enter a valid new email address."
      }, 400);
    }

    if (newEmail === user.email) {
      return json({
        success: false,
        error: "New email must be different from your current email."
      }, 400);
    }

    // REQUIRE IDENTITY VERIFICATION

    if (!user.password_hash) {
      return json({
        success: false,
        error: "Additional identity verification is required."
      }, 400);
    }

    if (!isValidPassword(currentPassword)) {
      return json({
        success: false,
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
        AND users.email IS ?
      )
    `).bind(
      generateId(),
      user.id,
      user.id,
      user.session_id,
      user.id,
      sessionHash,
      user.password_hash,
      user.email
    ).run();

    if (attempt.meta.changes !== 1) {
      return json({
        success: false,
        error: "Too many attempts or session changed. Please try again later."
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
        success: false,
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
        success: false,
        error: "This email address cannot be used."
      }, 409);
    }

    // GENERATE EMAIL OTP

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

    // ATOMIC OTP STORAGE AND INVALIDATION

    const results = await env.DB.batch([

      // CREATE NEW OTP CHALLENGE

      env.DB.prepare(`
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
          AND users.email IS ?
        )

        AND NOT EXISTS (
          SELECT 1
          FROM users
          WHERE email = ?
          AND id != ?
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
        sessionHash,
        user.password_hash,
        user.email,
        newEmail,
        user.id,
        newEmail,
        user.id,
        newEmail,
        user.id
      ),

      // INVALIDATE PREVIOUS EMAIL CHANGE OTP

      env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND purpose = 'change_email'
        AND channel = 'email'
        AND id != ?
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM otp_verifications AS new_challenge
          WHERE new_challenge.id = ?
          AND new_challenge.user_id = ?
          AND new_challenge.session_id = ?
        )
      `).bind(
        user.id,
        challengeId,
        challengeId,
        user.id,
        user.session_id
      ),

      // INVALIDATE PREVIOUS EMAIL CHANGE TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND purpose = 'change_email'
        AND channel = 'email'
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM otp_verifications
          WHERE id = ?
          AND user_id = ?
          AND session_id = ?
        )
      `).bind(
        user.id,
        challengeId,
        user.id,
        user.session_id
      )

    ]);

    if (results[0].meta.changes !== 1) {
      return json({
        success: false,
        error: "OTP request could not be processed. Please wait and try again."
      }, 429, {
        "Retry-After": "60"
      });
    }

    // SEND OTP ONLY TO NEW EMAIL ADDRESS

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
        AND consumed_at IS NULL
      `).bind(challengeId).run();

      return json({
        success: false,
        error: "Unable to send verification code. Please try again."
      }, 502);

    }

    // CONFIRM CHALLENGE IS STILL ACTIVE

    const activeChallenge = await env.DB.prepare(`
      SELECT otp_verifications.id

      FROM otp_verifications

      INNER JOIN user_sessions
        ON user_sessions.id =
           otp_verifications.session_id

      INNER JOIN users
        ON users.id = user_sessions.user_id

      WHERE otp_verifications.id = ?
      AND otp_verifications.user_id = ?
      AND otp_verifications.session_id = ?
      AND otp_verifications.consumed_at IS NULL
      AND datetime(otp_verifications.expires_at)
          > datetime('now')
      AND user_sessions.token_hash = ?
      AND user_sessions.revoked_at IS NULL
      AND datetime(user_sessions.expires_at)
          > datetime('now')
      AND users.account_status = 'active'
      AND users.password_hash = ?
      AND users.email IS ?

      LIMIT 1
    `).bind(
      challengeId,
      user.id,
      user.session_id,
      sessionHash,
      user.password_hash,
      user.email
    ).first();

    if (!activeChallenge) {
      return json({
        success: false,
        error: "Verification request expired or replaced. Please try again."
      }, 409);
    }

    // RECORD SECURITY EVENT

    await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )

      SELECT ?, id, 'email_change_otp_sent'
      FROM users
      WHERE id = ?
    `).bind(
      generateId(),
      user.id
    ).run();

    // SUCCESS RESPONSE

    return json({

      success: true,

      channel: "email",

      purpose: "change_email",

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

    success: false,

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
