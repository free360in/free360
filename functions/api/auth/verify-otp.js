// FREE360 - EMAIL OTP VERIFICATION API

import {
  json,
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
    const purpose = body?.purpose || "signup";

    const challengeId = String(
      body?.challengeId || ""
    ).trim();

    const allowedPurposes = [
      "signup",
      "login",
      "forgot_password",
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

    // RESERVE A VERIFICATION ATTEMPT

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
      RETURNING id, code_mac, attempts
    `).bind(
      challengeId,
      email,
      purpose,
      OTP_MAX_ATTEMPTS
    ).first();

    if (!record) {
      return json({
        error: "Invalid, expired or exhausted OTP. Request a new code."
      }, 400);
    }

    // CALCULATE OTP HMAC

    const calculatedMac = await hashOTP(
      env,
      email,
      purpose,
      otp,
      challengeId
    );

    // VERIFY OTP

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

    // CONSUME OTP ATOMICALLY

    const result = await env.DB.prepare(`
      UPDATE otp_verifications
      SET consumed_at = CURRENT_TIMESTAMP
      WHERE id = ?
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
    `).bind(challengeId).run();

    if (result.meta.changes !== 1) {
      return json({
        error: "Verification code expired or already used."
      }, 400);
    }

    // VERIFICATION SUCCESS

    return json({
      success: true,
      verified: true,
      message: "Email verification successful."
    });

  } catch {
    return json({
      error: "Something went wrong. Please try again."
    }, 500);
  }
}

export function onRequestGet() {
  return json({
    error: "Method not allowed."
  }, 405, {
    "Allow": "POST"
  });
}
