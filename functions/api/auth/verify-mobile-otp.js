// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MOBILE OTP VERIFICATION - SIGNUP + LOGIN
// ============================================

import {
  json,
  generateToken,
  hashToken,
  isSameOrigin
} from "./auth-utils.js";

// Limit public provider verification calls using a keyed hash of the edge client IP.
// The D1 migration must be applied before this endpoint is made public.
async function reserveVerificationAttempt(request, env) {
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || ip.length > 64 || !env.MSG91_AUTH_KEY) return null;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(env.MSG91_AUTH_KEY),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC", key, encoder.encode("free360:mobile-verify:" + ip)
  );
  const keyHash = Array.from(new Uint8Array(signature),
    byte => byte.toString(16).padStart(2, "0")).join("");

  await env.DB.prepare(
    "DELETE FROM mobile_otp_rate_limits WHERE window_start < unixepoch('now') - 86400"
  ).run();

  return env.DB.prepare(
    "INSERT INTO mobile_otp_rate_limits (key_hash, window_start, hits) " +
    "VALUES (?, unixepoch('now'), 1) " +
    "ON CONFLICT(key_hash) DO UPDATE SET " +
    "hits = CASE WHEN window_start <= excluded.window_start - 600 THEN 1 ELSE hits + 1 END, " +
    "window_start = CASE WHEN window_start <= excluded.window_start - 600 " +
    "THEN excluded.window_start ELSE window_start END " +
    "WHERE window_start <= excluded.window_start - 600 OR hits < 30 " +
    "RETURNING hits"
  ).bind(keyHash).first();
}

export async function onRequestPost({ request, env }) {
  try {

    // CONFIGURATION

    if (!env.DB || !env.MSG91_AUTH_KEY) {
      return json({
        success: false,
        error: "Mobile verification is unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // Reserve a rate-limited attempt before contacting the OTP provider.
    // Fail closed if the edge IP or D1 rate-limit table is unavailable.
    if (!request.headers.get("CF-Connecting-IP")) {
      return json({ success: false, error: "Mobile verification is unavailable." }, 503);
    }

    let reservation;
    try {
      reservation = await reserveVerificationAttempt(request, env);
    } catch {
      return json({ success: false, error: "Mobile verification is unavailable." }, 503);
    }
    if (!reservation) {
      return json(
        { success: false, error: "Too many verification requests. Please try again later." },
        429, { "Retry-After": "600" }
      );
    }

    // READ REQUEST

    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        error: "Invalid verification request."
      }, 400);
    }

    const accessToken = String(
      body?.accessToken || ""
    ).trim();

    const purpose = String(
      body?.purpose || "signup"
    ).trim();

    // VALIDATE PURPOSE

    if (!["signup", "login"].includes(purpose)) {
      return json({
        success: false,
        error: "Invalid verification purpose."
      }, 400);
    }

    // VALIDATE ACCESS TOKEN

    if (
      !accessToken ||
      accessToken.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)
    ) {
      return json({
        success: false,
        error: "Invalid verification token."
      }, 400);
    }

    // PREVENT TOKEN REUSE

    const providerHash = await hashToken(
      accessToken
    );

    const providerId = "msg91_" + providerHash;

    const previousVerification =
      await env.DB.prepare(`
        SELECT id
        FROM auth_verification_tokens
        WHERE id = ?
        LIMIT 1
      `).bind(providerId).first();

    if (previousVerification) {
      return json({
        success: false,
        error: "Verification token already used."
      }, 409);
    }

    // VERIFY TOKEN WITH MSG91

    const response = await fetch(
      "https://api.msg91.com/api/v5/widget/verifyAccessToken",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "authkey": env.MSG91_AUTH_KEY
        },

        body: JSON.stringify({
          "access-token": accessToken
        }),

        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

    if (
      !response.ok ||
      result.type !== "success"
    ) {
      return json({
        success: false,
        error: "Mobile verification failed."
      }, 400);
    }

    // GET VERIFIED MOBILE NUMBER

    const identifier = String(
      result.message || ""
    ).trim();

    if (!/^91[6-9]\d{9}$/.test(identifier)) {
      return json({
        success: false,
        error: "Invalid verified mobile number."
      }, 400);
    }

    const phone = identifier.slice(2);

    // FIND EXISTING CUSTOMER

    const user = await env.DB.prepare(`
      SELECT
        id,
        phone_verified,
        account_status
      FROM users
      WHERE phone = ?
      LIMIT 1
    `).bind(phone).first();

    // VALIDATE SIGNUP

    if (purpose === "signup" && user) {
      return json({
        success: false,
        error: "An account already exists. Please log in."
      }, 409);
    }

    // VALIDATE LOGIN

    if (purpose === "login") {
      if (
        !user ||
        Number(user.phone_verified) !== 1 ||
        user.account_status !== "active"
      ) {
        return json({
          success: false,
          error: "Unable to complete mobile login."
        }, 401);
      }
    }

    // GENERATE FREE360 VERIFICATION TOKEN

    const verificationToken = generateToken();

    const tokenHash = await hashToken(
      verificationToken
    );

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    ).toISOString();

    const userId =
      purpose === "login" ? user.id : null;

    // SAVE SIGNUP OR LOGIN TOKEN

    const saved = await env.DB.prepare(`
      INSERT INTO auth_verification_tokens (
        id,
        token_hash,
        channel,
        destination,
        purpose,
        user_id,
        session_id,
        expires_at
      )
      SELECT ?, ?, 'mobile', ?, ?, ?, NULL, ?
      WHERE (
        (
          ? = 'signup'
          AND NOT EXISTS (
            SELECT 1
            FROM users
            WHERE phone = ?
          )
        )
        OR
        (
          ? = 'login'
          AND EXISTS (
            SELECT 1
            FROM users
            WHERE id = ?
            AND phone = ?
            AND phone_verified = 1
            AND account_status = 'active'
          )
        )
      )
      ON CONFLICT(id) DO NOTHING
    `).bind(
      providerId,
      tokenHash,
      phone,
      purpose,
      userId,
      expiresAt,
      purpose,
      phone,
      purpose,
      userId,
      phone
    ).run();

    if (saved.meta.changes !== 1) {
      return json({
        success: false,
        error: "Verification could not be completed. Please verify again."
      }, 409);
    }

    // SUCCESS RESPONSE

    return json({
      success: true,
      verified: true,
      phone,
      purpose,
      verificationToken,
      expiresIn: 600,
      message: "Mobile number verified successfully."
    });

  } catch {

    return json({
      success: false,
      error: "Unable to verify mobile number."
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
