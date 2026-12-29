// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// MOBILE OTP LOGIN API
// ============================================

import {
  json,
  generateId,
  generateToken,
  hashToken,
  normalizePhone,
  isValidPhone,
  getSessionExpiry,
  createSessionCookie,
  isSameOrigin
} from "./auth-utils.js";
import { recordAdminActivity } from "./admin-events.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Login service unavailable."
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
        error: "Invalid login request."
      }, 400);
    }

    const phone = normalizePhone(
      body?.phone
    );

    const verificationToken = String(
      body?.verificationToken || ""
    ).trim();

    // VALIDATE MOBILE NUMBER

    if (!isValidPhone(phone)) {
      return json({
        error: "Please enter a valid mobile number."
      }, 400);
    }

    // VALIDATE VERIFICATION TOKEN

    if (!/^[a-f0-9]{64}$/.test(verificationToken)) {
      return json({
        error: "Please verify your mobile number first."
      }, 400);
    }

    const tokenHash = await hashToken(
      verificationToken
    );

    // CHECK LOGIN VERIFICATION TOKEN

    const verification = await env.DB.prepare(`
      SELECT id, user_id
      FROM auth_verification_tokens
      WHERE token_hash = ?
      AND channel = 'mobile'
      AND destination = ?
      AND purpose = 'login'
      AND user_id IS NOT NULL
      AND session_id IS NULL
      AND consumed_at IS NULL
      AND datetime(expires_at) > datetime('now')
      LIMIT 1
    `).bind(
      tokenHash,
      phone
    ).first();

    if (!verification) {
      return json({
        error: "Mobile login verification expired or invalid."
      }, 401);
    }

    // FIND VERIFIED CUSTOMER

    const user = await env.DB.prepare(`
      SELECT
        id,
        full_name,
        email,
        phone,
        email_verified,
        phone_verified,
        account_status
      FROM users
      WHERE id = ?
      AND phone_verified = 1
      AND account_status = 'active'
      LIMIT 1
    `).bind(
      verification.user_id
    ).first();

    // The token was created only after the verified provider number matched
    // this user. Normalize once more so legacy +91/spacing formats remain valid.
    if (
      !user ||
      normalizePhone(user.phone) !== phone
    ) {
      return json({
        error: "Unable to complete mobile login."
      }, 401);
    }

    // GENERATE SECURE SESSION

    const sessionId = generateId();

    const sessionToken = generateToken();

    const sessionHash = await hashToken(
      sessionToken
    );

    const expiresAt = getSessionExpiry();

    // CREATE SESSION AND CONSUME OTP TOKEN
    // USING ATOMIC DATABASE BATCH

    const results = await env.DB.batch([

      // CREATE SESSION

      env.DB.prepare(`
        INSERT INTO user_sessions (
          id,
          user_id,
          token_hash,
          expires_at
        )
        SELECT ?, id, ?, ?
        FROM users
        WHERE id = ?
        AND phone_verified = 1
        AND account_status = 'active'
        AND EXISTS (
          SELECT 1
          FROM auth_verification_tokens
          WHERE id = ?
          AND token_hash = ?
          AND channel = 'mobile'
          AND destination = ?
          AND purpose = 'login'
          AND user_id = ?
          AND session_id IS NULL
          AND consumed_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        sessionId,
        sessionHash,
        expiresAt,
        user.id,
        verification.id,
        tokenHash,
        phone,
        user.id
      ),

      // CONSUME SINGLE-USE TOKEN

      env.DB.prepare(`
        UPDATE auth_verification_tokens
        SET consumed_at = CURRENT_TIMESTAMP
        WHERE id = ?
        AND token_hash = ?
        AND user_id = ?
        AND consumed_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
          AND token_hash = ?
        )
      `).bind(
        verification.id,
        tokenHash,
        user.id,
        sessionId,
        user.id,
        sessionHash
      ),

      // CREATE SECURITY ACTIVITY LOG

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, ?, 'mobile_otp_login_success'
        WHERE EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
        )
      `).bind(
        generateId(),
        user.id,
        sessionId,
        user.id
      )

    ]);

    // CONFIRM LOGIN

    if (
      results[0].meta.changes !== 1 ||
      results[1].meta.changes !== 1
    ) {
      return json({
        error: "Login could not be completed. Please verify your mobile number again."
      }, 401);
    }

    await recordAdminActivity(env, user.id, "login");

    // SUCCESS RESPONSE

    return json({

      success: true,

      authenticated: true,

      message: "Welcome to FREE360!",

      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        emailVerified:
          Number(user.email_verified) === 1,
        phoneVerified:
          Number(user.phone_verified) === 1
      },

      session: {
        expiresAt
      }

    }, 200, {

      "Set-Cookie": createSessionCookie(
        sessionToken
      )

    });

  } catch {

    return json({
      error: "Unable to log in. Please try again."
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
