// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// LOGOUT FROM ALL DEVICES
// File: functions/api/auth/logout-all.js
// ============================================

import {
  json,
  generateId,
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    // ========================================
    // DATABASE CONFIGURATION
    // ========================================

    if (!env.DB) {
      return json({
        success: false,
        error: "Account service unavailable."
      }, 503);
    }

    // ========================================
    // REQUEST SECURITY
    // ========================================

    if (!isSameOrigin(request)) {
      return json({
        success: false,
        error: "Invalid request origin."
      }, 403);
    }

    // ========================================
    // READ CURRENT SESSION
    // ========================================

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        success: false,
        authenticated: false,
        error: "Please log in first."
      }, 401);
    }

    const tokenHash = await hashToken(sessionToken);

    // ========================================
    // VALIDATE CURRENT SESSION
    // ========================================

    const session = await env.DB.prepare(`
      SELECT
        user_sessions.id,
        user_sessions.user_id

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

    if (!session) {

      return json({

        success: false,
        authenticated: false,
        error: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });

    }

    // ========================================
    // GENERATE UNIQUE SECURITY EVENT
    // ========================================

    const eventId = generateId();

    // ========================================
    // ATOMIC SESSION REVOCATION
    // ========================================

    const results = await env.DB.batch([

      // VALIDATE SESSION AND RECORD EVENT

      env.DB.prepare(`

        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )

        SELECT
          ?,
          user_sessions.user_id,
          'logout_all_devices'

        FROM user_sessions

        INNER JOIN users
          ON users.id = user_sessions.user_id

        WHERE user_sessions.id = ?

        AND user_sessions.token_hash = ?

        AND user_sessions.user_id = ?

        AND user_sessions.revoked_at IS NULL

        AND datetime(user_sessions.expires_at)
            > datetime('now')

        AND users.account_status = 'active'

      `).bind(
        eventId,
        session.id,
        tokenHash,
        session.user_id
      ),

      // REVOKE ALL EXISTING CUSTOMER SESSIONS

      env.DB.prepare(`

        UPDATE user_sessions

        SET revoked_at = CURRENT_TIMESTAMP

        WHERE user_id = ?

        AND revoked_at IS NULL

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?

          AND user_id = ?

          AND event_type = 'logout_all_devices'

        )

      `).bind(
        session.user_id,
        eventId,
        session.user_id
      ),

      // INVALIDATE SESSION-BOUND OTP CHALLENGES

      env.DB.prepare(`

        UPDATE otp_verifications

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?

        AND session_id IS NOT NULL

        AND consumed_at IS NULL

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?

          AND user_id = ?

          AND event_type = 'logout_all_devices'

        )

      `).bind(
        session.user_id,
        eventId,
        session.user_id
      ),

      // INVALIDATE SESSION-BOUND VERIFICATION TOKENS

      env.DB.prepare(`

        UPDATE auth_verification_tokens

        SET consumed_at = CURRENT_TIMESTAMP

        WHERE user_id = ?

        AND session_id IS NOT NULL

        AND consumed_at IS NULL

        AND EXISTS (

          SELECT 1

          FROM user_security_logs

          WHERE id = ?

          AND user_id = ?

          AND event_type = 'logout_all_devices'

        )

      `).bind(
        session.user_id,
        eventId,
        session.user_id
      )

    ]);

    // ========================================
    // VERIFY AUTHORIZATION
    // ========================================

    if (results[0].meta.changes !== 1) {

      return json({

        success: false,
        authenticated: false,
        error: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });

    }

    // ========================================
    // VERIFY SESSION REVOCATION
    // ========================================

    const sessionsRevoked =
      Number(results[1].meta.changes || 0);

    if (sessionsRevoked < 1) {

      return json({

        success: false,
        authenticated: false,
        error: "No active session was found."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });

    }

    // ========================================
    // CLEAR CURRENT SESSION COOKIE
    // ========================================

    return json({

      success: true,

      authenticated: false,

      sessionsRevoked,

      message:
        "You have been logged out from all devices."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error:
        "Unable to log out from all devices. Please try again."

    }, 500);

  }

}

// ============================================
// BLOCK GET REQUESTS
// ============================================

export function onRequestGet() {

  return json({

    success: false,

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}

// ============================================
// END OF FREE360 LOGOUT ALL DEVICES API
// ============================================
