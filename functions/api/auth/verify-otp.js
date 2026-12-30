// ============================================
// FREE360 - EMAIL OTP VERIFICATION API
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
  isSameOrigin,
  OTP_MAX_ATTEMPTS
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.OTP_SECRET) {
      return json({
        error: "Verification service unavailable."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        error: "Invalid request."
      }, 400);
    }

    const email = normalizeEmail(body?.email);
    const otp = String(body?.otp || "").trim();
    const requestedPurpose = body?.purpose || "signup";
    let purpose = requestedPurpose;

    const challengeId = String(
      body?.challengeId || ""
    ).trim();

    const allowedPurposes = [
      "signup",
      "login",
      "forgot_password",
      "entry",
      "email_verification"
    ];

    if (
      !isValidEmail(email) ||
      !/^\d{6}$/.test(otp) ||
      !/^[a-f0-9-]{36}$/i.test(challengeId) ||
      !allowedPurposes.includes(purpose)
    ) {
      return json({
        error: "Invalid verification details."
      }, 400);
    }

    // RESERVE VERIFICATION ATTEMPT

    const record = await env.DB.prepare(`
      UPDATE otp_verifications
      SET attempts = attempts + 1
      WHERE id = ?
      AND destination = ?
      AND channel = 'email'
      AND purpose = ?
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      AND attempts < ?
      AND session_id IS NULL
      AND (
        purpose != 'forgot_password'
        OR user_id IS NOT NULL
      )
      RETURNING id, code_mac, attempts, user_id
    `).bind(
      challengeId,
      email,
      requestedPurpose,
      OTP_MAX_ATTEMPTS
    ).first();

    if (!record) {
      return json({
        error: "Invalid or expired OTP. Request a new code."
      }, 400);
    }

    // VERIFY OTP HASH

    const calculatedMac = await hashOTP(
      env,
      email,
      requestedPurpose,
      otp,
      challengeId
    );

    if (!safeCompare(
      calculatedMac,
      record.code_mac
    )) {
      return json({
        error: "Incorrect verification code.",
        attemptsRemaining: Math.max(
          0,
          OTP_MAX_ATTEMPTS - record.attempts
        )
      }, 400);
    }

    // PASSWORD RECOVERY ACCOUNT BINDING

    let recoveryUserId = null;

    if (requestedPurpose === "entry") {
      const existingUser = await env.DB.prepare(`
        SELECT id, email_verified, account_status
        FROM users
        WHERE email = ?
        LIMIT 1
      `).bind(email).first();

      if (
        existingUser &&
        Number(existingUser.email_verified) === 1 &&
        existingUser.account_status === "active"
      ) {
        purpose = "login";
        recoveryUserId = existingUser.id;
      } else {
        purpose = "signup";
      }
    }

    if (purpose === "forgot_password") {

      const user = await env.DB.prepare(`
        SELECT id
        FROM users
        WHERE id = ?
        AND email = ?
        AND email_verified = 1
        AND account_status = 'active'
        AND password_hash IS NOT NULL
        LIMIT 1
      `).bind(
        record.user_id,
        email
      ).first();

      if (!user) {
        return json({
          error: "Invalid or expired recovery request."
        }, 400);
      }

      recoveryUserId = user.id;
    }

    // GENERATE VERIFICATION TOKEN

    const verificationToken = generateToken();

    const tokenHash = await hashToken(
      verificationToken
    );

    const tokenId = generateId();

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    ).toISOString();

    // ATOMIC TOKEN CREATION AND OTP CONSUMPTION

    const results = await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO auth_verification_tokens (
          id,
          token_hash,
          channel,
          destination,
          purpose,
          expires_at,
          user_id
        )
        SELECT ?, ?, 'email', ?, ?, ?, ?
        WHERE EXISTS (
          SELECT 1
          FROM otp_verifications
          WHERE id = ?
          AND destination = ?
          AND channel = 'email'
          AND purpose = ?
          AND code_mac = ?
          AND consumed_at IS NULL
          AND session_id IS NULL
          AND datetime(expires_at) > datetime('now')
          AND (
            (
              purpose != 'forgot_password'
              AND user_id IS NULL
            )
            OR
            (
              purpose = 'forgot_password'
              AND user_id = ?
              AND EXISTS (
                SELECT 1
                FROM users
                WHERE users.id = otp_verifications.user_id
                AND users.email = otp_verifications.destination
                AND users.email_verified = 1
                AND users.account_status = 'active'
                AND users.password_hash IS NOT NULL
              )
            )
          )
        )
      `).bind(
        tokenId,
        tokenHash,
        email,
        purpose,
        expiresAt,
        recoveryUserId,
        challengeId,
        email,
        requestedPurpose,
        calculatedMac,
        recoveryUserId
      ),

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
        tokenId,
        tokenHash
      )

    ]);

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        error: "OTP expired or already used."
      }, 400);
    }

    // SUCCESS RESPONSE

    return json({
      success: true,
      verified: true,
      purpose,
      verificationToken,
      expiresIn: 600,
      message: "Email verification successful."
    });

  } catch {
    return json({
      error: "Something went wrong. Please try again."
    }, 500);
  }
}

// BLOCK UNSUPPORTED METHODS

export function onRequestGet() {
  return json({
    error: "Method not allowed."
  }, 405, {
    "Allow": "POST"
  });
}
