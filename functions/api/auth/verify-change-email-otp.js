// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE VERIFY EMAIL CHANGE OTP API
// ============================================

import {
  json,
  generateId,
  generateToken,
  hashToken,
  hashOTP,
  safeCompare,
  normalizeEmail,
  isValidEmail,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin,
  OTP_MAX_ATTEMPTS
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {
  try {

    // REQUIRED CONFIGURATION

    if (!env.DB || !env.OTP_SECRET) {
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

    const otp = String(
      body?.otp || ""
    ).trim();

    const challengeId = String(
      body?.challengeId || ""
    ).trim();

    // VALIDATE EMAIL ADDRESS

    if (!isValidEmail(newEmail)) {
      return json({
        success: false,
        error: "Please enter a valid email address."
      }, 400);
    }

    if (newEmail === user.email) {
      return json({
        success: false,
        error: "New email must be different from your current email."
      }, 400);
    }

    if (!user.password_hash) {
      return json({
        success: false,
        error: "Additional identity verification is required."
      }, 400);
    }

    // VALIDATE OTP

    if (!/^\d{6}$/.test(otp)) {
      return json({
        success: false,
        error: "Please enter a valid 6-digit OTP."
      }, 400);
    }

    // VALIDATE CHALLENGE ID

    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
        .test(challengeId)
    ) {
      return json({
        success: false,
        error: "Invalid verification request."
      }, 400);
    }

    // ATOMIC OTP ATTEMPT CHECK

    const challenge = await env.DB.prepare(`
      UPDATE otp_verifications

      SET attempts = attempts + 1

      WHERE id = ?
      AND user_id = ?
      AND session_id = ?
      AND channel = 'email'
      AND destination = ?
      AND purpose = 'change_email'
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      AND attempts < ?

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

      RETURNING id, code_mac, attempts

    `).bind(
      challengeId,
      user.id,
      user.session_id,
      newEmail,
      OTP_MAX_ATTEMPTS,
      user.session_id,
      user.id,
      sessionHash,
      user.password_hash,
      user.email
    ).first();

    if (!challenge) {
      return json({
        success: false,
        error: "OTP expired, invalid or maximum attempts reached."
      }, 400);
    }

    // VERIFY OTP HASH

    const submittedMac = await hashOTP(
      env,
      newEmail,
      "change_email",
      otp,
      challengeId
    );

    if (!safeCompare(
      submittedMac,
      challenge.code_mac
    )) {

      return json({

        success: false,

        error: "Incorrect verification code.",

        attemptsRemaining: Math.max(
          0,
          OTP_MAX_ATTEMPTS - challenge.attempts
        )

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

    // GENERATE SECURE VERIFICATION TOKEN

    const verificationToken = generateToken();

    const verificationHash = await hashToken(
      verificationToken
    );

    const verificationId = generateId();

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    ).toISOString();

    // ATOMIC OTP VERIFICATION

    const results = await env.DB.batch([

      // CREATE SESSION-BOUND TOKEN

      env.DB.prepare(`
        INSERT INTO auth_verification_tokens (
          id,
          token_hash,
          user_id,
          session_id,
          channel,
          destination,
          purpose,
          expires_at
        )

        SELECT ?, ?, ?, ?, 'email', ?,
               'change_email', ?

        WHERE EXISTS (
          SELECT 1
          FROM otp_verifications

          WHERE id = ?
          AND user_id = ?
          AND session_id = ?
          AND destination = ?
          AND channel = 'email'
          AND purpose = 'change_email'
          AND code_mac = ?
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
          AND attempts <= ?
        )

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

        AND NOT EXISTS (
          SELECT 1
          FROM users
          WHERE email = ?
          AND id != ?
        )

      `).bind(
        verificationId,
        verificationHash,
        user.id,
        user.session_id,
        newEmail,
        expiresAt,
        challengeId,
        user.id,
        user.session_id,
        newEmail,
        submittedMac,
        OTP_MAX_ATTEMPTS,
        user.session_id,
        user.id,
        sessionHash,
        user.password_hash,
        user.email,
        newEmail,
        user.id
      ),

      // CONSUME VERIFIED OTP

      env.DB.prepare(`
        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND user_id = ?
        AND session_id = ?
        AND channel = 'email'
        AND purpose = 'change_email'
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND user_id = ?
          AND session_id = ?
        )

      `).bind(
        challengeId,
        user.id,
        user.session_id,
        verificationId,
        verificationHash,
        user.id,
        user.session_id
      ),

      // INVALIDATE PREVIOUS EMAIL CHANGE TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND channel = 'email'
        AND purpose = 'change_email'
        AND id != ?
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
            AS new_token

          WHERE new_token.id = ?
          AND new_token.token_hash = ?
          AND new_token.user_id = ?
          AND new_token.session_id = ?
        )

      `).bind(
        user.id,
        verificationId,
        verificationId,
        verificationHash,
        user.id,
        user.session_id
      ),

      // RECORD SECURITY EVENT

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT ?, ?, 'new_email_verified'

        WHERE EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND user_id = ?
          AND session_id = ?
        )

      `).bind(
        generateId(),
        user.id,
        verificationId,
        verificationHash,
        user.id,
        user.session_id
      )

    ]);

    // CONFIRM VERIFICATION

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {

      return json({

        success: false,

        error:
          "Verification failed. Please request a new OTP."

      }, 409);

    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      verified: true,

      channel: "email",

      purpose: "change_email",

      newEmail,

      verificationToken,

      expiresIn: 600,

      message:
        "New email verified successfully."

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to verify email. Please try again."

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
