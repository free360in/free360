// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// SECURE CUSTOMER LOGOUT API
// File: functions/api/auth/logout.js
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
        error: "Logout service unavailable."
      }, 503);
    }

    // REQUEST SECURITY

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    // READ CURRENT SESSION

    const sessionToken = readSessionCookie(
      request
    );

    // ALREADY LOGGED OUT

    if (!sessionToken) {

      return json({

        success: true,
        authenticated: false,
        message: "You are logged out."

      }, 200, {

        "Set-Cookie": clearSessionCookie()

      });
    }

    // HASH SESSION TOKEN

    const tokenHash = await hashToken(
      sessionToken
    );

    // REVOKE SESSION AND SAVE SECURITY LOG

    await env.DB.batch([

      env.DB.prepare(`
        INSERT INTO user_security_logs (
          id,
          user_id,
          event_type
        )
        SELECT ?, user_id, 'logout'
        FROM user_sessions
        WHERE token_hash = ?
        AND revoked_at IS NULL
        AND datetime(expires_at) > datetime('now')
      `).bind(
        generateId(),
        tokenHash
      ),

      env.DB.prepare(`
        UPDATE user_sessions
        SET revoked_at = CURRENT_TIMESTAMP
        WHERE token_hash = ?
        AND revoked_at IS NULL
      `).bind(tokenHash)

    ]);

    // CLEAR SESSION COOKIE

    return json({

      success: true,

      authenticated: false,

      message: "You have been logged out successfully."

    }, 200, {

      "Set-Cookie": clearSessionCookie()

    });

  } catch {

    return json({

      success: false,

      error: "Unable to log out. Please try again."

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
