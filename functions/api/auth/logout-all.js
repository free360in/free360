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
        success: false,
        authenticated: false,
        error: "Please log in first."
      }, 401);
    }

    // HASH SESSION TOKEN

    const tokenHash = await hashToken(sessionToken);

    // VALIDATE CURRENT SESSION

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

    // INVALID SESSION

    if (!session) {

      return json({

        success: false,
        authenticated: false,
        error: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });
    }

    // REVOKE ALL CUSTOMER SESSIONS
    // AND RECORD SECURITY EVENT

    const results = await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, user_id, 'logout_all_devices'
        FROM user_sessions
        WHERE id = ?
        AND token_hash = ?
        AND revoked_at IS NULL
        AND datetime(expires_at) > datetime('now')
        AND EXISTS (
          SELECT 1 FROM users
          WHERE users.id = user_sessions.user_id
          AND users.account_status = 'active'
        )
      `).bind(
        generateId(),
        session.id,
        tokenHash
      ),

      env.DB.prepare(`
        UPDATE user_sessions
        SET revoked_at = CURRENT_TIMESTAMP

        WHERE user_id = ?
        AND revoked_at IS NULL

        AND EXISTS (
          SELECT 1
          FROM user_sessions AS current_session
          INNER JOIN users
            ON users.id = current_session.user_id
          WHERE current_session.id = ?
          AND current_session.token_hash = ?
          AND current_session.user_id = ?
          AND current_session.revoked_at IS NULL
          AND datetime(current_session.expires_at)
              > datetime('now')
          AND users.account_status = 'active'
        )
      `).bind(
        session.user_id,
        session.id,
        tokenHash,
        session.user_id
      )

    ]);

    if (results[0].meta.changes !== 1) {

      return json({
        success: false,
        authenticated: false,
        error: "Session expired. Please log in again."
      }, 401, {
        "Set-Cookie": clearSessionCookie()
      });

    }

    // CLEAR CURRENT SESSION COOKIE

    return json({

      success: true,

      authenticated: false,

      sessionsRevoked:
        results[1].meta.changes,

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

// BLOCK GET REQUESTS

export function onRequestGet() {

  return json({

    error: "Method not allowed."

  }, 405, {

    "Allow": "POST"

  });

}
