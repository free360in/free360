// ============================================
// FREE360 CUSTOMER ACCOUNT SYSTEM V1
// CHANGE MOBILE NUMBER OTP API
// STATUS: PROVIDER INTEGRATION PENDING
// ============================================

import {
  json,
  hashToken,
  readSessionCookie,
  clearSessionCookie,
  isSameOrigin
} from "./auth-utils.js";

export async function onRequestPost({ request, env }) {

  try {

    if (!env.DB) {
      return json({
        error: "Mobile verification service unavailable."
      }, 503);
    }

    if (!isSameOrigin(request)) {
      return json({
        error: "Invalid request origin."
      }, 403);
    }

    const sessionToken = readSessionCookie(request);

    if (!sessionToken) {
      return json({
        error: "Please log in first."
      }, 401);
    }

    const tokenHash = await hashToken(sessionToken);

    const user = await env.DB.prepare(`
      SELECT users.id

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

        success: false,
        error: "Session expired. Please log in again."

      }, 401, {

        "Set-Cookie": clearSessionCookie()

      });

    }

    // Mobile OTP remains disabled until
    // an approved provider is configured.

    return json({

      success: false,

      available: false,

      code: "MOBILE_OTP_UNAVAILABLE",

      error:
        "Mobile verification is currently unavailable."

    }, 503);

  } catch {

    return json({

      success: false,

      error: "Mobile verification service unavailable."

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
