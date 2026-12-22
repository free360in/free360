// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE DELETE ACCOUNT API
// File: functions/api/auth/delete-account.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  verifyPassword,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // DATABASE CONFIGURATION

    if (!env.DB) {
      return json({
        error: "Account service unavailable."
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

    const tokenHash = await hashToken(sessionToken);

    // VALIDATE CUSTOMER ACCOUNT

    const user = await env.DB.prepare(`
      SELECT
        users.id,
        users.email,
        users.phone,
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

    const password = body?.password;
    const confirmation = body?.confirmation;

    // EXPLICIT DELETE CONFIRMATION

    if (confirmation !== "DELETE") {
      return json({
        error: "Please type DELETE to confirm account deletion."
      }, 400);
    }

    // PASSWORD REQUIREMENT

    if (!user.password_hash) {
      return json({
        error: "Additional identity verification is required for this account."
      }, 400);
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return json({
        error: "Please enter your current password."
      }, 400);
    }

    // ATOMIC ATTEMPT LIMIT

    const attempt = await env.DB.prepare(`
      INSERT INTO user_security_logs (
        id,
        user_id,
        event_type
      )
      SELECT ?, ?, 'account_delete_attempt'

      WHERE (
        SELECT COUNT(*)
        FROM user_security_logs
        WHERE user_id = ?
        AND event_type = 'account_delete_attempt'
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
      password,
      user.password_hash
    );

    if (!passwordValid) {

      return json({
        error: "Current password is incorrect."
      }, 400);

    }

    // UNIQUE DELETION MARKER

    const deletionMarker =
      "deleting_" + generateId();

    // ATOMIC ACCOUNT DELETION

    const results = await env.DB.batch([

      // AUTHORIZE ACCOUNT DELETION

      env.DB.prepare(`
        UPDATE users
        SET account_status = ?,
            updated_at = CURRENT_TIMESTAMP

        WHERE id = ?
        AND password_hash = ?
        AND account_status = 'active'

        AND EXISTS (
          SELECT 1
          FROM user_sessions
          WHERE id = ?
          AND user_id = ?
          AND token_hash = ?
          AND revoked_at IS NULL
          AND datetime(expires_at) > datetime('now')
        )
      `).bind(
        deletionMarker,
        user.id,
        user.password_hash,
        user.session_id,
        user.id,
        tokenHash
      ),

      // DELETE EMAIL VERIFICATION TOKENS

      env.DB.prepare(`
        DELETE FROM auth_verification_tokens

        WHERE channel = 'email'
        AND destination = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.email,
        user.id,
        deletionMarker
      ),

      // DELETE MOBILE VERIFICATION TOKENS

      env.DB.prepare(`
        DELETE FROM auth_verification_tokens

        WHERE channel IN ('sms', 'mobile', 'whatsapp')
        AND destination = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.phone,
        user.id,
        deletionMarker
      ),

      // DELETE EMAIL OTP RECORDS

      env.DB.prepare(`
        DELETE FROM otp_verifications

        WHERE channel = 'email'
        AND destination = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.email,
        user.id,
        deletionMarker
      ),

      // DELETE MOBILE OTP RECORDS

      env.DB.prepare(`
        DELETE FROM otp_verifications

        WHERE channel IN ('sms', 'mobile', 'whatsapp')
        AND destination = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.phone,
        user.id,
        deletionMarker
      ),

      // DELETE CUSTOMER NOTIFICATION QUEUE

      env.DB.prepare(`
        DELETE FROM order_notifications

        WHERE user_id = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.id,
        user.id,
        deletionMarker
      ),

      // PRESERVE BUSINESS ORDER RECORDS
      // REMOVE CUSTOMER ACCOUNT ASSOCIATION

      env.DB.prepare(`
        UPDATE orders
        SET user_id = NULL

        WHERE user_id = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.id,
        user.id,
        deletionMarker
      ),

      // DELETE CUSTOMER SECURITY LOGS

      env.DB.prepare(`
        DELETE FROM user_security_logs

        WHERE user_id = ?

        AND EXISTS (
          SELECT 1 FROM users
          WHERE id = ?
          AND account_status = ?
        )
      `).bind(
        user.id,
        user.id,
        deletionMarker
      ),

      // PERMANENTLY DELETE CUSTOMER ACCOUNT
      // RELATED ACCOUNT DATA CASCADES

      env.DB.prepare(`
        DELETE FROM users

        WHERE id = ?
        AND account_status = ?
      `).bind(
        user.id,
        deletionMarker
      )

    ]);

    // CONFIRM ACCOUNT DELETION

    const deleted = results[results.length - 1];

    if (
      results[0].meta.changes !== 1 ||
      deleted.meta.changes !== 1
    ) {
      return json({
        error: "Account could not be deleted. Please log in again."
      }, 409);
    }

    // CLEAR SESSION COOKIE

    return json({

      success: true,

      authenticated: false,

      accountDeleted: true,

      message:
        "Your FREE360 account has been deleted successfully."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to delete account. Please try again."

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
