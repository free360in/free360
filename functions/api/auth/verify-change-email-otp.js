// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// VERIFY EMAIL CHANGE OTP API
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
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // REQUIRED CONFIGURATION

    if (!env.DB || !env.OTP_SECRET) {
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

    // READ CURRENT SESSION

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

    const newEmail = normalizeEmail(body?.newEmail);

    const otp = String(
      body?.otp || ""
    ).trim();

    const challengeId = String(
      body?.challengeId || ""
    ).trim();

    // VALIDATE INPUT

    if (!isValidEmail(newEmail)) {
      return json({
        error: "Please enter a valid email address."
      }, 400);
    }

    if (newEmail === user.email) {
      return json({
        error: "New email must be different from your current email."
      }, 400);
    }

    if (!/^\d{6}$/.test(otp)) {
      return json({
        error: "Please enter a valid 6-digit OTP."
      }, 400);
    }

    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
        .test(challengeId)
    ) {
      return json({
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
      AND attempts < 5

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
      )

      RETURNING id, code_mac, attempts

    `).bind(
      challengeId,
      user.id,
      user.session_id,
      newEmail,
      user.session_id,
      user.id,
      sessionHash
    ).first();

    if (!challenge) {
      return json({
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

        attemptsRemaining:
          Math.max(0, 5 - challenge.attempts)

      }, 400);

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
          AND attempts <= 5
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
        user.session_id,
        user.id,
        sessionHash
      ),

      // CONSUME VERIFIED OTP

      env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
        )

      `).bind(
        challengeId,
        verificationId,
        verificationHash
      ),

      // INVALIDATE PREVIOUS EMAIL CHANGE TOKENS

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND session_id = ?
        AND purpose = 'change_email'
        AND id != ?
        AND consumed_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
        )

      `).bind(
        user.id,
        user.session_id,
        verificationId,
        verificationId,
        verificationHash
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
        )

      `).bind(
        generateId(),
        user.id,
        verificationId,
        verificationHash
      )

    ]);

    // CONFIRM VERIFICATION

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        error: "Verification failed. Please request a new OTP."
      }, 409);
    }

    // SUCCESS RESPONSE

    return json({

      success: true,

      verified: true,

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

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
