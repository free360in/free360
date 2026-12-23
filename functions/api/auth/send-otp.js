// ============================================
// FREE360 - SEND EMAIL OTP API
// WITH TEMPORARY CONFIGURATION DIAGNOSTICS
// File: functions/api/auth/send-otp.js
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

      // TEMPORARY CONFIGURATION DIAGNOSTICS
      // LOG ONLY AVAILABILITY, NEVER SECRET VALUES

      console.error("FREE360 OTP CONFIG CHECK", {
        DB: Boolean(env.DB),
        RESEND_API_KEY: Boolean(env.RESEND_API_KEY),
        OTP_SECRET: Boolean(env.OTP_SECRET)
      });

      return json({
        error: "Verification service unavailable."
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
    const purpose = body?.purpose || "signup";

    // EMAIL VALIDATION

    if (!isValidEmail(email)) {
      return json({
        error: "Please enter a valid email address."
      }, 400);
    }

    // PASSWORD RECOVERY MUST USE DEDICATED API

    if (purpose === "forgot_password") {
      return json({
        error: "Please use the forgot password service."
      }, 400);
    }

    // ALLOWED VERIFICATION PURPOSES

    const allowedPurposes = [
      "signup",
      "login",
      "email_verification"
    ];

    if (!allowedPurposes.includes(purpose)) {
      return json({
        error: "Invalid verification purpose."
      }, 400);
    }

    // GENERATE SECURE OTP

    const challengeId = generateId();
    const otp = generateOTP();
    const expiresAt = getOTPExpiry();

    const codeMac = await hashOTP(
      env,
      email,
      purpose,
      otp,
      challengeId
    );

    // ATOMIC RATE LIMIT AND OTP STORAGE

    const result = await env.DB.prepare(`
      INSERT INTO otp_verifications (
        id,
        channel,
        destination,
        purpose,
        code_mac,
        attempts,
        expires_at
      )
      SELECT ?, 'email', ?, ?, ?, 0, ?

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
      email,
      purpose,
      codeMac,
      expiresAt,
      email,
      email
    ).run();

    if (result.meta.changes !== 1) {
      return json({
        error: "Too many requests. Please try again later."
      }, 429, {
        "Retry-After": "60"
      });
    }

    // SEND OTP EMAIL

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

      return json({
        error: "Unable to send verification email."
      }, 502);
    }

    // INVALIDATE OLDER OTP CODES

    await env.DB.prepare(`
      UPDATE otp_verifications
      SET consumed_at = CURRENT_TIMESTAMP
      WHERE destination = ?
      AND channel = 'email'
      AND purpose = ?
      AND id != ?
      AND consumed_at IS NULL
      AND created_at <= (
        SELECT created_at
        FROM otp_verifications
        WHERE id = ?
      )
    `).bind(
      email,
      purpose,
      challengeId,
      challengeId
    ).run();

    // SUCCESS RESPONSE

    return json({
      success: true,
      message: "Verification code sent to your email.",
      challengeId,
      expiresIn: 300,
      resendAfter: 60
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
