// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// FORGOT PASSWORD API
// File: functions/api/auth/forgot-password.js
// ============================================

import {
  json,
  generateId,
  generateOTP,
  hashOTP,
  getOTPExpiry,
  normalizeEmail,
  isValidEmail,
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
        error: "Password recovery service unavailable."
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

    // EMAIL VALIDATION

    if (!isValidEmail(email)) {
      return json({
        error: "Please enter a valid email address."
      }, 400);
    }

    // GENERATE OTP CHALLENGE

    const challengeId = generateId();
    const otp = generateOTP();
    const purpose = "forgot_password";
    const expiresAt = getOTPExpiry();

    const codeMac = await hashOTP(
      env,
      email,
      purpose,
      otp,
      challengeId
    );

    // GENERIC RESPONSE
    // PREVENT ACCOUNT ENUMERATION

    const successResponse = () => json({

      success: true,

      message:
        "If an eligible account exists, a verification code will be sent to your email.",

      challengeId,

      expiresIn: 300,

      resendAfter: 60

    });

    // FIND ELIGIBLE CUSTOMER

    const user = await env.DB.prepare(`
      SELECT id
      FROM users
      WHERE email = ?
      AND email_verified = 1
      AND account_status = 'active'
      AND password_hash IS NOT NULL
      LIMIT 1
    `).bind(email).first();

    // ATOMIC RATE LIMIT AND OTP STORAGE

    const result = await env.DB.prepare(`
      INSERT INTO otp_verifications (
        id,
        user_id,
        channel,
        destination,
        purpose,
        code_mac,
        attempts,
        expires_at
      )
      SELECT ?, ?, 'email', ?, ?, ?, 0, ?

      WHERE NOT EXISTS (
        SELECT 1
        FROM otp_verifications
        WHERE destination = ?
        AND channel = 'email'
        AND created_at >= datetime(
          'now', '-60 seconds'
        )
      )

      AND (
        SELECT COUNT(*)
        FROM otp_verifications
        WHERE destination = ?
        AND channel = 'email'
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
      user?.id || null,
      email,
      purpose,
      codeMac,
      expiresAt,
      email,
      email
    ).run();

    if (result.meta.changes !== 1) {

      return json({

        error:
          "Too many requests. Please try again later."

      }, 429, {

        "Retry-After": "60"

      });

    }

    // INVALIDATE PREVIOUS RECOVERY CODES

    await env.DB.prepare(`
      UPDATE otp_verifications
      SET consumed_at = CURRENT_TIMESTAMP
      WHERE destination = ?
      AND channel = 'email'
      AND purpose = 'forgot_password'
      AND id != ?
      AND consumed_at IS NULL
      AND created_at <= (
        SELECT created_at
        FROM otp_verifications
        WHERE id = ?
      )
    `).bind(
      email,
      challengeId,
      challengeId
    ).run();

    // DO NOT SEND OTP TO UNKNOWN ACCOUNTS

    if (!user) {

      await env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(challengeId).run();

      return successResponse();

    }

    // SEND PASSWORD RECOVERY OTP

    try {

      await sendOTPEmail(
        env,
        email,
        otp
      );

    } catch {

      await env.DB.prepare(`
        UPDATE otp_verifications
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(challengeId).run();

      return successResponse();

    }

    // RECORD SECURITY EVENT

    await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )
      VALUES (?, ?, 'password_reset_requested')
    `).bind(
      generateId(),
      user.id
    ).run();

    return successResponse();

  } catch {

    return json({

      success: false,

      error:
        "Unable to process password recovery. Please try again."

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
